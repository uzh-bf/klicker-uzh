import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(
  new URL('./prisma8-contract-preflight.mjs', import.meta.url)
)

// Stub only the external CLI. Actual Prisma diagnostics are established by the
// independent manual qualification, not by this fixture.
function createToolchain(t, version = '8.0.1') {
  const dir = mkdtempSync(join(tmpdir(), 'klicker-prisma8-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of [
    'prisma',
    '@prisma/orm-postgres',
    '@prisma/orm-framework',
    '@prisma/orm-family-sql',
    '@prisma/orm-target-postgres',
    '@prisma/orm-toolchain',
  ]) {
    const pkg = join(dir, 'node_modules', name)
    mkdirSync(pkg, { recursive: true })
    writeFileSync(join(pkg, 'package.json'), JSON.stringify({ version }))
  }
  const cli = join(dir, 'node_modules', 'prisma', 'dist')
  mkdirSync(cli)
  writeFileSync(
    join(cli, 'prisma.js'),
    `
    const assert = require('node:assert/strict')
    const fs = require('node:fs')
    assert.deepEqual(process.argv.slice(2), ['contract', 'emit', '--output-path', 'output'])
    assert.equal(process.env.DATABASE_URL, undefined)
    assert.equal(process.env.SHADOW_DATABASE_URL, undefined)
    assert.equal(process.env.PGPASSWORD, undefined)
    assert.equal(process.env.PRISMA_DISABLE_TELEMETRY, '1')
    assert.ok(!fs.existsSync('schema/migrations'))
    const schema = fs.readFileSync('schema/quiz.prisma', 'utf8')
    process.exitCode = schema.includes('view UserActivities {') ? 2 : 0
  `
  )
  return dir
}

function run(dir, ...flags) {
  return spawnSync(process.execPath, [script, dir, ...flags], {
    env: {
      ...process.env,
      DATABASE_URL: 'synthetic-must-not-pass',
      SHADOW_DATABASE_URL: 'synthetic-must-not-pass',
      PGPASSWORD: 'synthetic-must-not-pass',
    },
    encoding: 'utf8',
  })
}

test('full schema retains the view and preserves the CLI exit code', (t) => {
  const result = run(createToolchain(t))
  assert.equal(result.status, 2, result.stderr)
  assert.doesNotMatch(result.stderr, /Partial contract emitted/)
})

test('explicit view omission is labeled as partial, never full qualification', (t) => {
  const result = run(createToolchain(t), '--omit-user-activities-view')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stderr, /DIAGNOSTIC ONLY/)
  assert.match(result.stderr, /full Klicker schema is not qualified/)
})

test('rejects an unpinned toolchain before invoking it', (t) => {
  const result = run(createToolchain(t, '8.0.2'))
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /expected 8\.0\.1, found 8\.0\.2/)
})
