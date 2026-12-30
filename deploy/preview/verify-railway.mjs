// Offline end-to-end qualification against a built Devrouter CLI. All network
// activity in child processes is intercepted by the test transport.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalogNames, railwayRequest } from './railway.mjs'

assert.equal(
  process.argv.length,
  3,
  'Supply the trusted Devrouter CLI build path'
)
const cli = realpathSync(resolve(process.argv[2]))
const directory = realpathSync(mkdtempSync(join(tmpdir(), 'klicker-railway-')))
const fixture = new URL('./test/railway-simulator.mjs', import.meta.url)
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const launch = (args, allowFailure = false) => {
  const result = spawnSync(
    process.execPath,
    ['--import', fixture.href, ...args],
    {
      encoding: 'utf8',
      cwd: directory,
      // The full profile exercises more than 250 paced provider calls.
      timeout: 90_000,
      env: {
        PATH: process.env.PATH,
        DEVROUTER_PREVIEW_GITHUB_TOKEN: 'synthetic',
        RAILWAY_WORKSPACE_TOKEN: 'synthetic',
        DEVROUTER_RAILWAY_INSTALLATION: join(directory, 'railway.json'),
      },
    }
  )
  assert.ifError(result.error)
  if (allowFailure) {
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    return
  }
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}
const run = (...args) => launch([cli, 'preview', ...args, '--json'])
const sweep = () => launch([fileURLToPath(fixture), 'sweep'])
try {
  for (const file of ['.devrouter.yml', '.devrouter.preview.yml']) {
    writeFileSync(
      join(directory, file),
      readFileSync(new URL('../../' + file, import.meta.url)),
      { mode: 0o600 }
    )
  }
  const moduleSource = 'export {default} from ' + JSON.stringify(fixture.href)
  writeFileSync(join(directory, 'operator.mjs'), moduleSource, { mode: 0o600 })
  const rates = Object.fromEntries(
    [...catalogNames, 'hatchet-config'].map((name) => [name, 1])
  )
  const limits = Object.fromEntries(
    catalogNames.map((name) => [name, { cpu: 1, memoryBytes: 536870912 }])
  )
  writeFileSync(
    join(directory, 'railway.json'),
    JSON.stringify({
      version: 1,
      provider: 'railway',
      operatorSha256: digest(moduleSource),
      repository: 'uzh-bf/klicker-uzh',
      repositoryId: '123',
      projectId: 'isolated',
      zone: 'preview.example.org',
      branches: ['v3', 'v3-ai'],
      controlRevision: 'c'.repeat(40),
      controls: ['deploy/preview'],
      region: 'eu-test',
      omissions: [
        'bindings.processes.klicker-dev',
        'bindings.services.mcp_postgres',
      ],
      prices: {
        maxCents: 100,
        reserveCents: 1,
        hourlyCents: rates,
        validUntil: new Date(Date.now() + 86400000).toISOString(),
      },
      limits,
    }),
    { mode: 0o600 }
  )
  const profiles = run('profiles').aliases
  assert.deepEqual(
    [...profiles].sort((a, b) => a.localeCompare(b, 'en')),
    ['chat', 'full', 'live-quiz', 'manage', 'pwa']
  )
  const plan = (path, complete = true) => {
    writeFileSync(
      join(directory, 'source.json'),
      JSON.stringify({
        head: 'a'.repeat(40),
        target: 'b'.repeat(40),
        mergeBase: 'b'.repeat(40),
        complete,
        changes: [{ status: 'M', path }],
      })
    )
    return run('plan', '--repo', directory, '--source', 'source.json')
  }
  for (const [path, alias] of [
    ['apps/chat/src/index.ts', 'chat'],
    ['apps/frontend-manage/src/index.ts', 'manage'],
    ['apps/frontend-pwa/src/index.ts', 'pwa'],
    ['apps/frontend-control/src/index.ts', 'live-quiz'],
    ['apps/response-api/src/main.ts', 'live-quiz'],
    ['apps/hatchet-worker-response-processor/src/index.ts', 'live-quiz'],
    ['packages/graphql/src/main.ts', 'full'],
    ['packages/prisma/src/schema.prisma', 'full'],
  ]) {
    const selected = plan(path)
    assert.equal(selected.status, 'planned')
    assert.deepEqual(selected.aliases, [alias])
    const names = selected.resources.map((resource) => resource.id)
    const fixture = selected.resources.find(
      (resource) => resource.id === 'fixtures'
    )
    assert.equal(
      fixture.dependsOn.includes('local-mcp'),
      ['chat', 'full'].includes(alias)
    )
    if (names.includes('local-mcp'))
      assert.ok(names.indexOf('local-mcp') < names.indexOf('fixtures'))
    const first = {
      selection: selected,
      zone: 'preview.example.org',
      generation: 'e'.repeat(24),
      revision: selected.source.head,
    }
    const request = railwayRequest(first)
    const second = railwayRequest({
      ...first,
      generation: 'f'.repeat(24),
      zone: 'other.example.org',
    })
    assert.deepEqual(request.request, second.request)
    assert.notEqual(request.correlation, second.correlation)
    const targets = request.request.targets.map((row) => row.target)
    assert.equal(
      targets.includes('response-api'),
      ['live-quiz', 'full'].includes(alias)
    )
    assert.equal(
      targets.includes('worker-response'),
      ['live-quiz', 'full'].includes(alias)
    )
    assert.equal(targets.includes('litellm'), ['chat', 'full'].includes(alias))
    assert.equal(
      targets.includes('mcp-student'),
      ['chat', 'full'].includes(alias)
    )
  }
  assert.equal(plan('docs/guide.md').status, 'no-runtime')
  assert.equal(plan('apps/chat/src/index.ts', false).status, 'unknown')
  assert.equal(plan('deploy/preview/runtime.mjs').status, 'review-required')
  assert.equal(
    plan('packages/shared-components/src/deployment/server.mjs').status,
    'review-required'
  )
  assert.equal(plan('packages/next-config/index.js').status, 'review-required')
  assert.equal(plan('.github/workflows/check.yml').status, 'review-required')
  console.log(
    'Automatic profile and resource selection, docs skip and control review passed'
  )
  assert.equal(sweep().heartbeatUpdated, true)
  for (const [alias, target, start, stop] of [
    [
      'chat',
      ['--pr', '42'],
      ['comment', '--pr', '42', '--comment', '17'],
      ['comment', '--pr', '42', '--comment', '18'],
    ],
    ...['manage', 'pwa', 'live-quiz'].map((name) => [
      name,
      ['--branch', 'v3'],
      [
        'start',
        '--branch',
        'v3',
        '--alias',
        name,
        '--hours',
        '1',
        '--request-id',
        'v3-' + name,
      ],
      ['stop', '--branch', 'v3', '--request-id', 'stop-' + name],
    ]),
    [
      'full',
      ['--branch', 'v3-ai'],
      ['start', '--branch', 'v3-ai', '--alias', 'full', '--request-id', 'ai-1'],
      ['stop', '--branch', 'v3-ai', '--request-id', 'stop-ai-1'],
    ],
  ]) {
    const started = run(...start)
    assert.equal(started.state, 'running')
    assert.equal(started.alias, alias)
    assert.equal(started.revision, 'a'.repeat(40))
    const exposes = (name) =>
      started.urls.some((url) => url.startsWith('https://' + name + '.'))
    assert.equal(exposes('pwa'), alias !== 'manage')
    assert.equal(
      exposes('manage'),
      ['manage', 'live-quiz', 'full'].includes(alias)
    )
    assert.equal(exposes('control'), ['live-quiz', 'full'].includes(alias))
    assert.equal(exposes('chat'), ['chat', 'full'].includes(alias))
    assert.equal(run('status', ...target).generation, started.generation)
    launch(
      [
        cli,
        'preview',
        'start',
        '--branch',
        'v3',
        '--alias',
        'chat',
        '--request-id',
        'other',
      ],
      true
    )
    assert.equal(run(...stop).state, 'stopping')
    assert.deepEqual(sweep().cleaned, [started.generation])
    assert.equal(run('status', ...target).state, 'absent')
    launch([cli, 'preview', ...start], true)
    console.log(
      alias,
      started.urls.length,
      'routes, start, status, exclusive reservation, stop, cleanup and replay refusal passed'
    )
  }
  console.log('Built CLI SHA256', digest(readFileSync(cli)))
} finally {
  rmSync(directory, { recursive: true, force: true })
}
