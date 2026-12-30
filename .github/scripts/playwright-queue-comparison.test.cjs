const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { test } = require('node:test')
const {
  authorize,
  bundle,
  fullPlan,
  isolateNames,
} = require('./playwright-queue-comparison.cjs')

const root = path.join(__dirname, '../..')
const now = 1800000000
const parent = 'a'.repeat(40)
const env = {
  PREVIOUS: parent,
  ADMISSION: `${parent}.${now + 1800}`,
  GITHUB_REPOSITORY: 'uzh-bf/klicker-uzh',
  GITHUB_REF: 'refs/heads/rs/playwright-queue-comparison',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_RUN_ATTEMPT: '1',
  SOURCE: '4d7cfd4eff06a5e10ad9a0d554c19e3fd08e07b7',
}

test('admission expires before late or repeated dispatch', () => {
  authorize(env, now)
  authorize(env, now + 1799)
  assert.throws(() => authorize(env, now + 1800))
  assert.throws(() => authorize(env, now - 1))
  for (const patch of [
    { GITHUB_REPOSITORY: 'fork/klicker-uzh' },
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_REF: 'refs/heads/v3' },
    { GITHUB_RUN_ATTEMPT: '2' },
    { PREVIOUS: 'b'.repeat(40) },
    { SOURCE: 'b'.repeat(40) },
    { ADMISSION: 'disabled' },
    { ADMISSION: `${env.ADMISSION}0` },
  ])
    assert.throws(() => authorize({ ...env, ...patch }, now))
})

test('both groups share inputs but own distinct upload names on every shard', () => {
  const original = fs.readFileSync(
    path.join(root, '.github/actions/playwright-shard/action.yml'),
    'utf8'
  )
  const outputs = new Set()
  for (const group of ['hosted', 'cloud']) {
    const copy = isolateNames(original, group)
    assert.equal(
      copy.replaceAll(`${group}-playwright-`, 'playwright-'),
      original
    )
    for (const line of copy.split('\n')) {
      if (!line.includes(`name: ${group}-playwright-`)) continue
      for (let shard = 1; shard <= 8; shard++) {
        outputs.add(
          line
            .replace(/\$\{\{ inputs\.shard-index \}\}/, String(shard))
            .replace(/\$\{\{ inputs\.shard-total \}\}/, '8')
        )
      }
    }
  }
  assert.equal(outputs.size, 48)
  assert.throws(() => isolateNames(original, 'external'))
  assert.throws(() => isolateNames(`${original}\n`, 'hosted'))
})

test('a missing build or an incomplete partition cannot match the shared inputs', async (t) => {
  const sub = fs.mkdtempSync(path.join(os.tmpdir(), 'playwright-comparison-'))
  t.after(() => fs.rmSync(sub, { recursive: true, force: true }))
  const plan = fullPlan(root)
  const output = path.join(sub, 'playwright-execution-plan.json')
  fs.writeFileSync(output, JSON.stringify(plan))
  const archive = path.join(sub, 'playwright-next-builds.tar')
  fs.writeFileSync(archive, 'original')
  await assert.rejects(bundle(sub))
  fs.mkdirSync(path.join(sub, 'packages/graphql/dist'), { recursive: true })
  fs.writeFileSync(path.join(sub, 'packages/graphql/dist/client.json'), '{}')
  const fingerprint = await bundle(sub)
  fs.writeFileSync(archive, 'changed')
  assert.notEqual(await bundle(sub), fingerprint)
  fs.writeFileSync(archive, '')
  await assert.rejects(bundle(sub))
  fs.writeFileSync(archive, 'original')
  plan.shards.pop()
  fs.writeFileSync(output, JSON.stringify(plan))
  await assert.rejects(bundle(sub))
})
