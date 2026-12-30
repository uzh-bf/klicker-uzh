const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const source = '4d7cfd4eff06a5e10ad9a0d554c19e3fd08e07b7'
const tree = '841a7604ab41f42a7236c008339ff289dd605363'
const planHash =
  'c226ea26165aa8cdbe979f92a61aacf2b39da2e16c9f23960cf6e5511376bbbe'
const actionHash =
  '6a7e2a663406ecc74fd72e8c3267ed1d91574865d1c70d0edc0dbdb88d8d4a80'
const planFile = 'playwright-execution-plan.json'
const workflow = '.github/workflows/playwright-queue-comparison.yml'
const hash = (data) => createHash('sha256').update(data).digest('hex')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const output = (env, name, value) =>
  fs.appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`)

function authorize(env, now) {
  assert.equal(env.GITHUB_REPOSITORY, 'uzh-bf/klicker-uzh')
  assert.equal(env.GITHUB_REF, 'refs/heads/rs/playwright-queue-comparison')
  assert.equal(env.GITHUB_EVENT_NAME, 'push')
  assert.equal(env.GITHUB_RUN_ATTEMPT, '1')
  assert.equal(env.SOURCE, source)
  const ticket = /^([a-f0-9]{40})\.(\d{10})$/.exec(env.ADMISSION)
  assert(ticket && ticket[1] === env.PREVIOUS, 'wrong admission parent')
  const remaining = Number(ticket[2]) - now
  assert(remaining > 0 && remaining <= 1800, 'invalid admission window')
}

function fullPlan(root) {
  const { buildSelectionPlan, listCandidateSpecs } = require(
    path.resolve(root, '.github/scripts/playwright-selector.cjs')
  )
  const plan = buildSelectionPlan({
    controlRoot: root,
    candidateSpecs: listCandidateSpecs(root),
    changes: [],
    baseSha: source,
    headSha: source,
    mergeBase: source,
    prState: 'ready',
  })
  assert.equal(plan.mode, 'full')
  assert.deepEqual(
    plan.shards.map((s) => s.shardIndex),
    [1, 2, 3, 4, 5, 6, 7, 8]
  )
  assert(plan.shards.every((s) => s.files.length > 0 && s.shardTotal === 8))
  assert.deepEqual(
    plan.shards.flatMap((s) => s.files).sort(),
    [...plan.candidateSpecs].sort()
  )
  assert.equal(hash(JSON.stringify(plan)), planHash)
  return plan
}

function prepare(env) {
  authorize(env, Math.floor(Date.now() / 1000))
  assert.equal(git('rev-parse', 'HEAD'), env.GITHUB_SHA)
  assert.equal(git('show', '-s', '--format=%P', 'HEAD'), env.PREVIOUS)
  assert.equal(git('diff', '--name-only', 'HEAD^', 'HEAD'), workflow)
  const disabled = git('show', `HEAD^:${workflow}`)
  assert.equal(
    git('show', `HEAD:${workflow}`),
    disabled.replace('  ADMISSION: disabled', `  ADMISSION: ${env.ADMISSION}`)
  )
  assert.deepEqual(git('diff', '--name-only', source, 'HEAD').split('\n'), [
    '.github/scripts/playwright-queue-comparison.cjs',
    '.github/scripts/playwright-queue-comparison.test.cjs',
    workflow,
    'project/2026-12-30-playwright-queue-comparison-plan.md',
  ])
  assert.equal(git('-C', '.candidate', 'rev-parse', 'HEAD'), source)
  assert.equal(git('-C', '.candidate', 'rev-parse', 'HEAD^{tree}'), tree)
  fs.writeFileSync(planFile, JSON.stringify(fullPlan('.candidate')))
  output(env, 'ready', 'true')
}

function isolateNames(text, group) {
  assert(['hosted', 'cloud'].includes(group))
  assert.equal(hash(text), actionHash)
  const names = /^ {8}name: playwright-(results|diagnostics|telemetry)-/gm
  assert.equal([...text.matchAll(names)].length, 3)
  const renamed = text.replace(names, `        name: ${group}-playwright-$1-`)
  assert.equal(renamed.replaceAll(`${group}-playwright-`, 'playwright-'), text)
  return renamed
}

function isolate(group) {
  // The shared action replaces the workspace's top-level .ci-control directory.
  // Keep its private copy and the adjacent database provisioner outside that path.
  const src = '.github/actions/playwright-shard'
  const dest = '.ci-action/.ci-control/playwright-shard'
  const renamed = isolateNames(
    fs.readFileSync(`${src}/action.yml`, 'utf8'),
    group
  )
  fs.cpSync(src, dest, { recursive: true, force: false, errorOnExist: true })
  fs.writeFileSync(`${dest}/action.yml`, renamed)
}

async function bundle(root) {
  assert.equal(hash(fs.readFileSync(path.join(root, planFile))), planHash)
  const hashes = []
  for (const file of [
    'playwright-next-builds.tar',
    'packages/graphql/dist/client.json',
  ]) {
    const filename = path.join(root, file)
    assert(fs.statSync(filename).size > 0)
    const sha = createHash('sha256')
    for await (const chunk of fs.createReadStream(filename)) sha.update(chunk)
    hashes.push(sha.digest('hex'))
  }
  return hash(hashes.join(':'))
}

async function main(command, env) {
  if (command === 'prepare') return prepare(env)
  if (command === 'isolate') return isolate(env.GITHUB_JOB)
  const fingerprint = await bundle('.')
  if (command === 'admit') {
    const stats = JSON.parse(fs.readFileSync('playwright-build-telemetry.json'))
    assert(
      stats.cacheContract &&
        stats.conclusion === 'success' &&
        stats.mode === 'full'
    )
    assert(
      stats.turboTasksTotal > 0 &&
        stats.turboTasksTotal === stats.turboTasksSuccessful
    )
    assert.equal(stats.turboCachedTotal, stats.turboTasksTotal)
    assert(
      Number.isInteger(stats.turboTasksCached) &&
        stats.turboTasksCached >= 0 &&
        stats.turboTasksCached <= stats.turboTasksTotal
    )
    authorize(env, Math.floor(Date.now() / 1000))
    output(env, 'bundle', fingerprint)
    output(env, 'admitted', 'true')
    return
  }
  assert.equal(command, 'verify')
  assert.equal(fingerprint, env.EXPECTED_BUNDLE)
  const report = JSON.parse(
    fs.readFileSync('playwright/test-results/results.json')
  )
  assert(report.stats.expected > 0 && report.stats.unexpected === 0)
  assert.equal(report.config.workers, 1)
  console.log(
    'Verified common inputs and one worker',
    fingerprint,
    report.stats
  )
}

if (require.main === module) {
  main(process.argv[2], process.env).catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
module.exports = { authorize, fullPlan, isolateNames, bundle }
