const assert = require('node:assert/strict')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')

const revisions = {
  a: [
    '3e912f968e99a69634e6f7b36f5954c26e78e01c',
    '70824a8d5d49cd10649b2ae0eaba660e02e7e137',
  ],
  b: [
    '658b6e3529d3af2515424ba81cb002bb4d97f0b1',
    '959fb3de5ea024645c1bb6bb89d777ec5ec769f7',
  ],
}
const repository = 'uzh-bf/klicker-uzh'
const ref = 'refs/heads/rs/warpbuild-comparison'
const family = 'pwc-46e38970'
const digest = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex')

function route(env, now) {
  assert.equal(env.GITHUB_REPOSITORY, repository)
  assert.equal(env.GITHUB_REF, ref)
  assert.equal(env.GITHUB_EVENT_NAME, 'push')
  assert.equal(env.GITHUB_RUN_ATTEMPT, '1')
  const match =
    /^(hosted|owned|arm|standard|xfast|drive|persistent|checkout)-([ab]) ([a-f0-9]{40}) (\d{10})$/.exec(
      env.ADMISSION
    )
  assert(match, 'Unrecognized experiment')
  const [, lane, revision, before, expiry] = match
  assert.equal(env.PREVIOUS, before)
  assert(
    +expiry > now && +expiry <= now + 1800,
    'Expired or unbounded admission'
  )
  const [source, tree] = revisions[revision]
  const arm = ['owned', 'arm'].includes(lane)
  const storage = ['drive', 'persistent'].includes(lane)
  const probe = lane === 'checkout'
  const warm = revision === 'b'
  const runner = (role) => {
    if (lane === 'hosted') return 'ubuntu-24.04'
    if (lane === 'owned')
      return {
        group: 'public-pr-arm64',
        labels: [
          'linux',
          'arm64',
          'docker',
          'public-pr-arm64',
          'playwright',
          `playwright-${role}`,
        ],
      }
    let labels =
      'warp-ubuntu-2404-' +
      (arm ? 'arm64-' : 'x64-') +
      (role === 'build' ? '8x' : '4x')
    if (lane === 'xfast') labels += '-xfast'
    if (lane === 'persistent' && role === 'build') {
      labels +=
        ';persistent.key=' +
        family +
        '-vm;persistent.ref=' +
        ref +
        ';persistent.repo=' +
        repository +
        ';persistent.persist=' +
        !warm
    }
    if ((lane === 'drive' && role === 'build') || role === 'checkout') {
      const key = `${family}-${role}`
      labels +=
        ';warpdrive.key=' +
        key +
        ';warpdrive.ref=' +
        ref +
        ';warpdrive.repo=' +
        repository +
        ';warpdrive.path=/home/runner/' +
        key
    }
    assert(labels.length < 256)
    return { group: 'Default', labels }
  }
  return {
    source,
    tree,
    lane,
    warm,
    probe,
    storage,
    platform: arm ? 'aarch64' : 'x86_64',
    suite: arm ? 'public-pr' : 'hosted',
    timeout: ['owned', 'hosted'].includes(lane) ? 45 : 25,
    ...(probe
      ? { checkout: runner('checkout') }
      : { build: runner('build'), shard: runner('shard') }),
  }
}

function prepare(env) {
  const selected = route(env, Math.floor(Date.now() / 1000))
  const { source, tree } = selected
  const git = (...args) =>
    execFileSync('git', ['-C', '.candidate', ...args], {
      encoding: 'utf8',
    }).trim()
  assert.equal(git('rev-parse', 'HEAD'), source)
  assert.equal(git('rev-parse', 'HEAD^{tree}'), tree)
  const { selectPlaywrightPlan } = require('./playwright-selector.cjs')
  const plan = selectPlaywrightPlan({
    controlRoot: process.cwd(),
    candidateRoot: '.candidate',
    headSha: source,
    baseSha: source,
    prState: 'ready',
  })
  assert.equal(plan.mergeBase, source)
  assert.equal(plan.mode, 'full')
  assert.equal(plan.shardCount, 8)
  assert.equal(new Set(plan.candidateSpecs).size, plan.candidateSpecs.length)
  assert.deepEqual(plan.selectedSpecs, plan.candidateSpecs)
  assert.deepEqual(
    plan.shards.flatMap((s) => s.files).sort(),
    [...plan.candidateSpecs].sort()
  )
  assert.equal(
    digest(plan.shards),
    '56f5d9329d99c2827c274034ed0f001b60c36b30da75a299969071dd43d5679f'
  )
  fs.writeFileSync('playwright-execution-plan.json', JSON.stringify(plan))
  selected.matrix = {
    include: plan.shards.map(({ shardIndex, shardTotal }) => ({
      shardIndex,
      shardTotal,
    })),
  }
  for (const [key, value] of Object.entries(selected)) {
    const json = ['matrix', 'build', 'shard', 'checkout'].includes(key)
    fs.appendFileSync(
      env.GITHUB_OUTPUT,
      `${key}=${json ? JSON.stringify(value) : value}\n`
    )
  }
}

function summarize(report, plan, index) {
  const shard = plan.shards.find((item) => item.shardIndex === index)
  assert(shard && shard.shardTotal === 8)
  const clean = (f) => f.replace(/^(?:.*\/)?tests\//, '')
  const files = new Set()
  const entries = []
  const visit = (suite) => {
    for (const spec of suite.specs || []) {
      assert(spec.id && spec.file && spec.tests.length)
      const file = clean(spec.file)
      files.add(file)
      for (const test of spec.tests) {
        assert.equal(test.projectName, 'chromium')
        assert(['expected', 'skipped', 'flaky'].includes(test.status))
        assert(test.results.length > 0 && test.results.length <= 2)
        const last = test.results.at(-1)
        const skipped = test.status === 'skipped'
        if (skipped) assert.equal(last.status, 'skipped')
        else {
          assert.equal(test.expectedStatus, 'passed')
          assert.equal(last.status, 'passed')
          if (test.status === 'flaky') assert.equal(test.results.length, 2)
        }
        const email =
          file === 'A-login.spec.ts' &&
          spec.title ===
            'Sign in with a one-time login link from the delivered email'
        entries.push({
          id: spec.id,
          file,
          status: test.status,
          tries: test.results.length,
          email,
        })
      }
    }
    for (const child of suite.suites || []) visit(child)
  }
  assert.deepEqual(report.errors, [])
  report.suites.forEach(visit)
  assert.equal(new Set(entries.map((e) => e.id)).size, entries.length)
  assert.deepEqual([...files].sort(), shard.files.map(clean).sort())
  assert.equal(report.stats.unexpected, 0)
  for (const status of ['expected', 'skipped', 'flaky']) {
    assert.equal(
      entries.filter((e) => e.status === status).length,
      report.stats[status]
    )
  }
  assert(entries.some((e) => e.status !== 'skipped'))
  return entries.sort((a, b) => a.id.localeCompare(b.id))
}

function recordShard(env) {
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
  const plan = read('playwright-execution-plan.json')
  assert.equal(plan.headSha, env.SOURCE)
  const index = Number(env.SHARD_INDEX)
  const entries = summarize(
    read('playwright/test-results/results.json'),
    plan,
    index
  )
  const hash = digest(plan)
  fs.writeFileSync(
    'comparison.json',
    JSON.stringify({
      run: env.GITHUB_RUN_ID,
      attempt: env.GITHUB_RUN_ATTEMPT,
      source: plan.headSha,
      planDigest: hash,
      index,
      arch: process.arch,
      entries,
    })
  )
}

if (require.main === module) {
  if (process.argv[2] === 'prepare') prepare(process.env)
  else if (process.argv[2] === 'shard') recordShard(process.env)
  else throw new Error('Expected prepare or shard')
}
module.exports = { route, summarize }
