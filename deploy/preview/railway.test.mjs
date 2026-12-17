import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateDispatchInputs } from '../../.github/scripts/preview-image-plan.cjs'
import { railwayPlan, railwayRequest } from './railway.mjs'
import { loadGatewayConfig } from './railway-gateway.mjs'
import {
  cleanupRailwayPreview,
  runRailwayPreview,
} from './railway-lifecycle.mjs'
import { expectedPhysicalTargets, parseEnvelope } from './resolve-images.mjs'

const input = {
  generation: 'a'.repeat(24),
  revision: 'b'.repeat(40),
  zone: 'preview.example.test',
  cutoff: new Date(Date.now() + 3 * 3600_000).toISOString(),
}
function resolution(envelope) {
  const { targets, platform, revision } = parseEnvelope(
    JSON.stringify(envelope)
  )
  const receipts = Array.from(
    expectedPhysicalTargets(targets).values(),
    ({ target, configurationDigest }) => ({
      ...envelope.producer,
      revision,
      platform,
      configurationDigest,
      target: target.id,
      runId: '12',
      attempt: 1,
      ciPassed: true,
      admissionPassed: true,
      inputFingerprint: `sha256:${'c'.repeat(64)}`,
      image:
        'ghcr.io/' +
        envelope.producer.repository +
        '/' +
        target.image +
        '@sha256:' +
        'd'.repeat(64),
    })
  )
  return { receipts, pending: false }
}

test('compiled origins match the isolated runtime and jobs use only their own bindings', () => {
  const envelope = railwayRequest(input)
  const { gateway, services, healthUrl } = railwayPlan(
    input,
    resolution(envelope)
  )
  const config = loadGatewayConfig(gateway.variables)
  assert.equal(config.mode, 'canary')
  assert.equal(new URL(healthUrl).hostname, `api.${config.domain}`)
  for (const { target, configuration } of envelope.request.targets) {
    if (!configuration.KLICKER_DEPLOYMENT_BUILD_ENV_JSON) continue
    const compiled = JSON.parse(configuration.KLICKER_DEPLOYMENT_BUILD_ENV_JSON)
    for (const [key, value] of Object.entries(compiled)) {
      assert.equal(services[target].variables[key], value)
      assert.equal(typeof value, 'string')
    }
  }
  const pwa = services.pwa.variables
  assert.equal(
    pwa.NEXT_PUBLIC_API_URL,
    `https://api.${config.domain}/api/graphql`
  )
  assert.equal(
    pwa.NEXT_PUBLIC_ADD_RESPONSE_URL,
    `https://response-api.${config.domain}/AddResponse`
  )
  assert.equal(
    pwa.API_URL_SSR,
    services['mcp-student'].variables.MCP_STUDENT_GRAPHQL_ENDPOINT
  )
  assert.equal(pwa.COOKIE_DOMAIN, config.domain)
  assert.equal(gateway.source.image, services.fixtures.source.image)
  for (const [name, spec] of Object.entries(services)) {
    assert.equal(spec.domain, undefined)
    if (spec.kind === 'job')
      assert.equal(spec.deploy.restartPolicyType, 'NEVER')
    for (const { binding } of Object.values(spec.variables ?? {})) {
      if (binding === 'postgres-admin-url') assert.equal(name, 'db-bootstrap')
      if (binding === 'openrouter') assert.equal(name, 'litellm')
      if (binding === 'scope-private-key') assert.equal(name, 'chat')
    }
  }
})

test('refuse incomplete, unscanned, wrong-source, wrong-platform or stale domain receipts', () => {
  const envelope = railwayRequest(input)
  for (const change of [
    { platform: 'linux/arm64' },
    { revision: 'a'.repeat(40) },
    { admissionPassed: false },
    { image: 'example.test/image:latest' },
  ]) {
    const result = resolution(envelope)
    Object.assign(result.receipts[0], change)
    assert.throws(() => railwayPlan(input, result))
  }
  assert.throws(
    () =>
      railwayPlan(
        { ...input, generation: 'b'.repeat(24) },
        resolution(envelope)
      ),
    /configurationDigest/
  )
  assert.throws(() => railwayPlan(input, { receipts: [] }), /Incomplete/)
})

function installation() {
  const events = []
  let lease
  const environments = []
  const controller = {
    projectId: 'isolated',
    resolve: resolution,
    async graphql(query, { input: env, id }) {
      if (query.includes('mutation environmentCreate')) {
        events.push('create')
        const node = { name: env.name, id: 'owned' }
        environments.push(node)
        return { environmentCreate: node }
      }
      if (query.includes('mutation environmentDelete')) {
        assert.equal(id, 'owned')
        events.push('delete')
        environments.pop()
        return { environmentDelete: true }
      }
      return {
        environments: {
          edges: environments.map((node) => ({ node })),
          pageInfo: { hasNextPage: false },
        },
      }
    },
    reserveAndSchedule(identity) {
      events.push('armed')
      lease = identity
      return true
    },
    bind(bound) {
      lease = bound
      return true
    },
    lease: () => lease,
    recordFailure() {
      lease.failed = true
    },
    verifyAbsent() {
      events.push('absence')
      return !environments.length
    },
    installPrivate({ environmentId }, name, spec) {
      events.push(name)
      return {
        environmentId,
        name,
        private: true,
        image: spec.source?.image,
        ready: true,
        exitCode: 0,
        attempts: 1,
      }
    },
    verifyIsolation: () => true,
    publishGateway(_, spec) {
      events.push(loadGatewayConfig(spec.variables).mode)
      return true
    },
    checkAccess(_, request) {
      const observedAt = new Date().toISOString()
      return {
        allowed: { request, observedAt, client: 'uzh', status: 200 },
        outside: {
          request,
          observedAt,
          client: 'independent-mobile',
          status: 403,
          replyId: 'test-reply',
        },
      }
    },
  }
  return { events, controller, environments }
}

test('expiry worker reaps only the reserved environment after independent canary checks', async (t) => {
  const now = Date.parse(input.cutoff) - 3 * 3600_000
  t.mock.timers.enable({ apis: ['Date'], now })
  const { events, controller, environments } = installation()
  const lease = await runRailwayPreview(controller, input)
  assert.equal(Date.parse(lease.expiresAt) - now, 7200_000)
  assert.deepEqual(events.slice(0, 2), ['armed', 'create'])
  assert.deepEqual(
    events.filter((item) =>
      [
        'postgres',
        'db-bootstrap',
        'fixtures',
        'api',
        'canary',
        'active',
      ].includes(item)
    ),
    ['postgres', 'db-bootstrap', 'fixtures', 'api', 'canary', 'active']
  )
  await assert.rejects(
    cleanupRailwayPreview(controller, input.generation),
    /premature/
  )
  t.mock.timers.tick(7200_000)
  environments[0].id = 'unrelated'
  await assert.rejects(
    cleanupRailwayPreview(controller, input.generation),
    /identity changed/
  )
  environments[0].id = 'owned'
  await cleanupRailwayPreview(controller, input.generation)
  assert.deepEqual(events.slice(-2), ['delete', 'absence'])
})

test('a missing lease blocks allocation and failed startup never retries jobs', async () => {
  const { events, controller } = installation()
  controller.reserveAndSchedule = () => false
  await assert.rejects(runRailwayPreview(controller, input), /expiry not armed/)
  assert.deepEqual(events, [])
  const failed = installation()
  const start = failed.controller.installPrivate
  failed.controller.installPrivate = (lease, name, spec) => ({
    ...start(lease, name, spec),
    exitCode: 1,
  })
  await assert.rejects(
    runRailwayPreview(failed.controller, input),
    /private startup/
  )
  assert.deepEqual(
    failed.events.filter((id) =>
      ['fixtures', 'db-bootstrap', 'api', 'delete', 'absence'].includes(id)
    ),
    ['db-bootstrap', 'delete', 'absence']
  )
})

test('no wildcard before edge qualification and no apps on stale, missing or successful outside requests', async () => {
  for (const reason of [
    'isolation',
    'missing',
    'late',
    'other generation',
    200,
    503,
  ]) {
    const { events, controller } = installation()
    controller.verifyIsolation = () => reason !== 'isolation'
    const check = controller.checkAccess
    controller.checkAccess = (lease, request) => {
      const result = check(lease, request)
      if (reason === 'missing') return {}
      if (reason === 'late') result.outside.observedAt = '2000-01-01T00:00:00Z'
      if (reason === 'other generation')
        result.outside.request = { ...request, generation: 'x' }
      if (typeof reason === 'number') result.outside.status = reason
      return result
    }
    await assert.rejects(runRailwayPreview(controller, input))
    assert.equal(events.includes('active'), false)
    assert.equal(events.includes('canary'), reason !== 'isolation')
    assert.deepEqual(events.slice(-2), ['delete', 'absence'])
  }
})

test('the CI planner accepts each build input with the identical configuration digest', async () => {
  const envelope = railwayRequest(input)
  const { targets, platform } = envelope.request
  const plan = await validateDispatchInputs({
    controlRoot: new URL('../../', import.meta.url).pathname,
    controlRevision: input.revision,
    sourceRevision: input.revision,
    eventName: 'workflow_dispatch',
    correlationId: envelope.correlation,
    platform,
    targets: targets.map(({ target }) => target).join(','),
    buildConfigurationJson: JSON.stringify(
      Object.fromEntries(
        targets.map(({ target, configuration }) => [target, configuration])
      )
    ),
  })
  for (const { target, configurationDigest } of resolution(envelope).receipts) {
    assert.equal(plan.configurations.get(target).digest, configurationDigest)
  }
})

test('a shorter authorized cutoff cannot be extended by rendering or starting too late', () => {
  const cutoff = Date.parse(input.cutoff)
  const receipts = resolution(railwayRequest(input))
  const plan = railwayPlan(input, receipts, cutoff - 3600_000)
  assert.equal(Date.parse(plan.expiresAt), cutoff)
  assert.equal(Date.parse(plan.cleanupAt), cutoff - 180_000)
  assert.throws(() => railwayPlan(input, receipts, cutoff - 3599_999), /window/)
})

test('the preview cutoff must be a real UTC date', () => {
  const receipts = resolution(railwayRequest(input))
  const now = Date.parse('2026-03-03T11:00:00Z')
  assert.throws(
    () =>
      railwayPlan({ ...input, cutoff: '2026-02-31T12:00:00Z' }, receipts, now),
    /UTC cutoff/
  )
})
