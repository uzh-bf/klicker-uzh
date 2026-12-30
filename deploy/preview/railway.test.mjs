import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { validateDispatchInputs } from '../../.github/scripts/preview-image-plan.cjs'
import { validateFrontendEnvironment } from '../../packages/shared-components/src/deployment/server.mjs'
import { railwayPlan, railwayRequest, selectedRecipes } from './railway.mjs'
import { loadGatewayConfig } from './railway-gateway.mjs'
import {
  createRailwayController,
  railwayTransport,
  runExpiryWorker,
} from './railway-installer.mjs'
import {
  cleanupRailwayPreview,
  DELETION_CLAIM_MS,
  runRailwayPreview,
} from './railway-lifecycle.mjs'
import {
  createKlickerRailwayOperator,
  prepareRailwayImages,
} from './railway-operator.mjs'
import {
  CONTROL_REF_NAME,
  createAdapter,
  expectedPhysicalTargets,
  parseEnvelope,
  TOKEN_NAME,
} from './resolve-images.mjs'
import { imageTransport } from './test/railway-images.mjs'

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

test('two isolated deployments share image receipts while settings and launch intents stay separate', () => {
  const envelope = railwayRequest(input)
  const other = {
    ...input,
    generation: 'b'.repeat(24),
    zone: 'second.example.org',
  }
  const second = railwayRequest(other)
  assert.deepEqual(envelope.request, second.request)
  assert.notEqual(envelope.correlation, second.correlation)
  const admitted = resolution(envelope)
  const firstPlan = railwayPlan(input, admitted)
  const secondPlan = railwayPlan(other, admitted)
  for (const { target, configuration } of envelope.request.targets) {
    if (!configuration.KLICKER_DEPLOYMENT_BUILD_ENV_JSON) continue
    assert.deepEqual(
      firstPlan.services[target].source,
      secondPlan.services[target].source
    )
    for (const [plan, settings] of [
      [firstPlan, input],
      [secondPlan, other],
    ]) {
      const domain = settings.generation + '.' + settings.zone
      const env = plan.services[target].variables
      validateFrontendEnvironment(target, env)
      assert.equal(env.COOKIE_DOMAIN, domain)
      assert.equal(env.APP_ORIGIN_API, 'https://api.' + domain)
      assert.equal(env.APP_ORIGIN_AUTH, 'https://auth.' + domain)
    }
  }
  assert.notEqual(firstPlan.healthUrl, secondPlan.healthUrl)
})

test('the real resolver accepts a previous generation only with verified images and scans', async () => {
  const first = railwayRequest(input)
  const next = railwayRequest({ ...input, generation: 'b'.repeat(24) })
  for (const badScan of [false, true]) {
    const transport = imageTransport({ badScan })
    transport.configure(first)
    const config = {
      transport,
      environment: {
        PATH: process.env.PATH,
        [CONTROL_REF_NAME]: 'control',
        [TOKEN_NAME]: 'synthetic',
      },
    }
    const admit = (request) =>
      prepareRailwayImages(request, {
        execute: (action) =>
          createAdapter(config).execute(JSON.stringify(action)),
        guard: () => true,
        allowBuild: false,
        deadline: Date.now() + 600_000,
      })
    if (badScan) {
      await assert.rejects(admit(next), { code: 'scan_admission_missing' })
    } else {
      const previous = await admit(first)
      assert.equal(previous.receipts.length, first.request.targets.length)
      assert.deepEqual((await admit(next)).receipts, previous.receipts)
    }
    assert.equal(transport.dispatches, 0)
  }
})

test('invalid private listeners stop the preview before image resolution', async (t) => {
  const recipes = selectedRecipes(input)
  const resolve = t.mock.fn()
  const [proxy] = recipes.litellm.ports
  for (const [service, ports] of [
    ['litellm', []],
    ['litellm', [proxy, proxy]],
    ['litellm', [{ ...proxy, port: 4001 }]],
    ['mcp-student', [{ ...proxy, port: 7080, public: true }]],
    ['hatchet', recipes.hatchet.ports.filter((p) => p.name !== 'http')],
    ['hatchet', recipes.hatchet.ports.filter((p) => p.name !== 'grpc')],
    ['azurite', [{ name: 'http', port: 10000, public: true }]],
  ]) {
    t.mock.property(recipes[service], 'ports', ports)
    await assert.rejects(runRailwayPreview({ resolve }, input), /listener/)
    t.mock.restoreAll()
  }
  assert.equal(resolve.mock.callCount(), 0)
})

test('isolated runtime and jobs use only their own bindings', () => {
  const envelope = railwayRequest(input)
  const { gateway, services, healthUrl } = railwayPlan(
    input,
    resolution(envelope)
  )
  const config = loadGatewayConfig(gateway.variables)
  assert.equal(config.mode, 'canary')
  assert.equal(new URL(healthUrl).hostname, `api.${config.domain}`)
  const pwa = services.pwa.variables
  assert.equal(pwa.NEXT_PUBLIC_API_URL_SSR, undefined)
  assert.equal(
    pwa.API_URL_SSR,
    services['mcp-student'].variables.MCP_STUDENT_GRAPHQL_ENDPOINT
  )
  assert.equal(pwa.COOKIE_DOMAIN, config.domain)
  assert.equal(
    services.api.variables.HATCHET_API_URL,
    'http://hatchet.railway.internal:8888'
  )
  assert.equal(
    services.hatchet.variables.SERVER_URL,
    services.api.variables.HATCHET_API_URL
  )
  assert.equal(
    services.api.variables.HATCHET_CLIENT_HOST_PORT,
    'hatchet.railway.internal:7077'
  )
  assert.equal(
    services.fixtures.variables.BLOB_STORAGE_INTERNAL_ACCOUNT_URL,
    'http://azurite.railway.internal:10000/klickerdev'
  )
  assert.equal(
    services.chat.variables.OPENAI_BASE_URL,
    'http://litellm.railway.internal:4000/v1'
  )
  assert.equal(
    services.chat.variables.MCP_STUDENT_URL,
    'http://mcp-student.railway.internal:7080/mcp'
  )
  assert.equal(
    services.chat.variables.MCP_LECTURER_URL,
    'http://mcp-lecturer.railway.internal:7081/mcp'
  )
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

test('refuse incomplete, unscanned, wrong-source, wrong-platform and incompatible build receipts', () => {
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
  const wrongBuild = resolution(envelope)
  wrongBuild.receipts.find((r) => r.target === 'pwa').configurationDigest =
    'sha256:' + '0'.repeat(64)
  assert.throws(() => railwayPlan(input, wrongBuild), /configurationDigest/)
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
    canProceed: () => true,
    verifyActive: () => true,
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

test('an expired deletion claim cannot send a queued request', async (t) => {
  t.mock.timers.enable({
    apis: ['Date'],
    now: Date.parse(input.cutoff) - 3 * 3600_000,
  })
  const { controller, events } = installation()
  const lease = await runRailwayPreview(controller, input)
  controller.recordFailure()
  controller.claimDeletion = () => true
  const send = controller.graphql
  controller.graphql = async (query, variables, beforeSend) => {
    if (query.startsWith('mutation environmentDelete'))
      t.mock.timers.tick(DELETION_CLAIM_MS)
    beforeSend?.()
    return send(query, variables)
  }
  await assert.rejects(
    cleanupRailwayPreview(controller, lease.generation),
    /cleanup claim expired/
  )
  assert.ok(!events.includes('delete'))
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
async function simulate(operator, request = input) {
  const controller = await createRailwayController(operator, request)
  try {
    return await runRailwayPreview(
      { ...controller, resolve: resolution },
      request
    )
  } finally {
    controller.close()
  }
}

function fakeOperator(t) {
  const directory = mkdtempSync(join(tmpdir(), 'klicker-install-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const plan = railwayPlan(input, resolution(railwayRequest(input)))
  const names = [...Object.keys(plan.services), 'gateway']
  const instances = new Map()
  const events = []
  let environments = []
  let gateway
  let seq = 0
  const projectId = 'preview-project'
  const observe = (_, request) => ({
    ...request,
    deploymentId: request.id,
    private: true,
    ready: true,
    exitCode: 0,
    attempts: 1,
    platform: 'linux/amd64',
    ...gateway,
  })
  const operator = {
    directory,
    projectId,
    authorize: () => true,
    services: {
      async prepare(lease, selected, guard) {
        guard()
        for (const { name, id, image, startCommand } of selected) {
          instances.set(id, {
            serviceId: id,
            serviceName: name,
            environmentId: lease.environmentId,
            source: image ? { image } : null,
            restartPolicyType: 'NEVER',
            startCommand,
            domains: { customDomains: [], serviceDomains: [] },
          })
        }
        return true
      },
      async verify(_lease, selected) {
        assert.deepEqual(
          [...instances.keys()].sort(),
          selected.map((row) => row.id).sort()
        )
        return true
      },
    },
    verifyActive: () => true,
    verifyAbsent: () => environments.length === 0,
    async graphql(query, args) {
      const op = query.split(' ')[1].split('(')[0]
      const payload = args.input ?? args
      const name = args.serviceId ?? payload.serviceId
      const instance = instances.get(name)
      switch (op) {
        case 'owner':
        case 'catalog':
          return {
            project: {
              id: projectId,
              isPublic: false,
              services: {
                edges: names.map((name) => ({ node: { id: name, name } })),
                pageInfo: { hasNextPage: false },
              },
            },
          }
        case 'environments':
          return {
            environments: {
              edges: environments.map((node) => ({ node })),
              pageInfo: { hasNextPage: false },
            },
          }
        case 'environmentCreate': {
          events.push('created')
          const node = { id: 'new', name: payload.name }
          environments = [node]
          return { environmentCreate: node }
        }
        case 'inspect':
          return { serviceInstance: instance, tcpProxies: [] }
        case 'mount':
          return { volumeCreate: { id: 'volume' } }
        case 'variables': {
          assert.equal(payload.environmentId, 'new')
          assert.equal(payload.skipDeploys, true)
          const vars = payload.variables
          assert.equal('UPSTREAM_OPENAI_API_KEY' in vars, name === 'litellm')
          assert.equal('APP_CHAT_GUEST_SECRET' in vars, name === 'chat')
          assert.equal(
            'KLICKER_PREVIEW_BOOTSTRAP_DATABASE_URL' in vars,
            name === 'db-bootstrap'
          )
          assert.ok(Object.values(vars).every((v) => typeof v === 'string'))
          if (name === 'gateway') {
            gateway = {
              mode: vars.KLICKER_PREVIEW_GATEWAY_MODE,
              expiresAt: vars.KLICKER_PREVIEW_EXPIRES_AT,
            }
            events.push(gateway.mode)
          }
          return { variableCollectionUpsert: true }
        }
        case 'deploy': {
          const id = String(++seq)
          instance.latestDeployment = { id }
          if (plan.services[name]?.kind === 'job') events.push(name)
          return { serviceInstanceDeployV2: id }
        }
        case 'publish': {
          const route = {
            domain: payload.domain,
            targetPort: payload.targetPort,
          }
          instance.domains.customDomains = [route]
          return { customDomainCreate: route }
        }
        case 'environmentDelete':
          assert.equal(args.id, 'new')
          events.push('deleted')
          environments = []
          return { environmentDelete: true }
        default:
          throw new Error('Unexpected operation')
      }
    },
    observe,
    verifyEdge: () => true,
    installStore: (_, spec) => ({
      ...spec,
      private: true,
      fresh: true,
      ready: true,
    }),
    checkAccess: (_, request) => {
      events.push('access')
      const observedAt = new Date().toISOString()
      return {
        allowed: { request, client: 'uzh', status: 200, observedAt },
        outside: {
          request,
          client: 'independent-mobile',
          status: 401,
          observedAt,
          replyId: 'test',
        },
      }
    },
    readBinding: (_, key) => 'test-' + key,
  }
  return { operator, events }
}

test('installed controller waits for a separate worker and hands it the bound environment', async (t) => {
  t.mock.timers.enable({
    apis: ['Date'],
    now: Date.parse(input.cutoff) - 3 * 3600_000,
  })
  const { operator, events } = fakeOperator(t)
  const start = () => simulate(operator)
  await assert.rejects(start(), /expiry not armed/)
  assert.deepEqual(events, [])
  await runExpiryWorker(operator)
  const lease = await start()
  assert.deepEqual(events, [
    'created',
    'db-bootstrap',
    'hatchet-init',
    'fixtures',
    'canary',
    'access',
    'active',
  ])
  assert.equal(lease.environmentId, 'new')
  t.mock.timers.tick(117 * 60_000)
  assert.deepEqual((await runExpiryWorker(operator)).cleaned, [
    input.generation,
  ])
  assert.equal(events.at(-1), 'deleted')
  await assert.rejects(start(), /expiry not armed/)
})

test('unexpected public route aborts before delivering any runtime binding', async (t) => {
  const { operator, events } = fakeOperator(t)
  const transport = operator.graphql
  operator.graphql = async (...args) => {
    const result = await transport(...args)
    if (result.serviceInstance) result.tcpProxies = [{ id: 'unexpected' }]
    return result
  }
  await runExpiryWorker(operator)
  await assert.rejects(simulate(operator), /unexpected ingress/)
  assert.deepEqual(events, ['created', 'deleted'])
  assert.deepEqual((await runExpiryWorker(operator)).cleaned, [])
})

test('the standalone transport never sends a write without a synchronous guard', async (t) => {
  const send = t.mock.fn(async () => ({
    ok: true,
    json: async () => ({ data: { accepted: true } }),
  }))
  const graphql = railwayTransport('test', send)
  const write = (guard) => graphql('mutation update', {}, guard)
  await assert.rejects(write(), /operation unconfirmed/)
  await assert.rejects(
    write(async () => {
      throw new Error('private')
    }),
    { message: 'Railway operation unconfirmed' }
  )
  assert.equal(send.mock.callCount(), 0)
  await write(() => {})
  assert.equal(send.mock.callCount(), 1)
})

test('transport suppresses partial responses and sensitive provider errors', async () => {
  const graphql = railwayTransport('test', async () => ({
    ok: true,
    json: async () => ({
      data: { id: 'partial' },
      errors: [{ message: 'sensitive' }],
    }),
  }))
  await assert.rejects(graphql('query', {}), {
    message: 'Railway operation unconfirmed',
  })
})
test('a lost create response leaves a durable hold and never deletes by name', async (t) => {
  const { operator, events } = fakeOperator(t)
  const transport = operator.graphql
  operator.graphql = async (...args) => {
    const result = await transport(...args)
    if (result.environmentCreate) throw new Error('response lost')
    return result
  }
  await runExpiryWorker(operator)
  await assert.rejects(simulate(operator), /response lost/)
  assert.deepEqual((await runExpiryWorker(operator)).unbound, [
    input.generation,
  ])
  assert.deepEqual(events, ['created'])
})

test('a service settings change cannot trigger a second bootstrap deployment', async (t) => {
  const { operator, events } = fakeOperator(t)
  const transport = operator.graphql
  let changed = false
  operator.graphql = async (query, args) => {
    const result = await transport(query, args)
    if (
      args.input?.serviceId === 'db-bootstrap' &&
      result.variableCollectionUpsert
    )
      changed = true
    if (args.serviceId === 'db-bootstrap') {
      if (result.serviceInstance && changed) {
        return {
          ...result,
          serviceInstance: {
            ...result.serviceInstance,
            latestDeployment: { id: 'auto' },
          },
        }
      }
    }
    return result
  }
  await runExpiryWorker(operator)
  await assert.rejects(simulate(operator), /private startup/)
  assert.ok(!events.includes('db-bootstrap'))
  assert.equal(events.at(-1), 'deleted')
})

function selected(alias, ids) {
  const hash = (file) =>
    createHash('sha256')
      .update(readFileSync(new URL('../../' + file, import.meta.url)))
      .digest('hex')
  return {
    status: 'planned',
    schemaVersion: 1,
    aliases: [alias],
    manifestDigest: hash('.devrouter.preview.yml'),
    localConfigDigest: hash('.devrouter.yml'),
    resources: ids.map((id) => ({ id })),
  }
}

const chatResources = [
  'azurite',
  'postgres',
  'db-bootstrap',
  'hatchet-db',
  'hatchet-init',
  'hatchet',
  'local-mcp',
  'fixtures',
  'redis-assessment',
  'redis-cache',
  'redis-exec',
  'api',
  'auth',
  'litellm',
  'mcp-student',
  'chat',
  'hatchet-config',
  'pwa',
]
test('the Chat selection compiles only its dependencies and binds the trusted producer independently', () => {
  const choice = {
    ...input,
    selection: selected('chat', chatResources),
    controlRevision: 'c'.repeat(40),
    hours: 1,
  }
  const request = railwayRequest(choice)
  assert.equal(request.producer.controlRevision, choice.controlRevision)
  assert.equal(request.request.revision, choice.revision)
  assert.deepEqual(
    request.request.targets.map((t) => t.target),
    [
      'api',
      'auth',
      'azurite',
      'chat',
      'fixtures',
      'litellm',
      'mcp-student',
      'pwa',
    ]
  )
  const receipts = resolution(request)
  const now = Date.now()
  const { services, gateway, expiresAt } = railwayPlan(choice, receipts, now)
  assert.equal(Date.parse(expiresAt), now + 3600_000)
  assert.deepEqual(
    Object.keys(services).sort(),
    chatResources.filter((id) => id !== 'hatchet-config').sort()
  )
  const config = loadGatewayConfig(gateway.variables)
  assert.deepEqual(Object.values(config.serviceHosts).sort(), [
    'api',
    'auth',
    'azurite',
    'chat',
    'pwa',
  ])
  assert.equal(
    services.chat.variables.ALLOWED_FRAME_ANCESTORS,
    'https://pwa.' + config.domain
  )
  assert.equal(
    services.chat.variables.CHAT_GRAPHQL_ENDPOINT,
    'http://api.railway.internal:3000/api/graphql'
  )
  assert.equal(services.chat.variables.MCP_LECTURER_URL, undefined)
  assert.equal(
    services.chat.variables.APP_ORIGIN_API,
    'https://api.' + config.domain
  )
  assert.equal(
    services.fixtures.variables.KLICKER_PREVIEW_MANAGE_ORIGIN,
    undefined
  )
  assert.throws(
    () => railwayPlan({ ...choice, controlRevision: input.revision }, receipts),
    /controlRevision/
  )
  for (const resources of [
    chatResources.slice(1),
    [...chatResources, 'chat'],
    [...chatResources, 'unexpected'],
  ]) {
    assert.throws(() =>
      railwayRequest({ ...choice, selection: selected('chat', resources) })
    )
  }
  assert.throws(() =>
    railwayRequest({
      ...choice,
      selection: { ...choice.selection, manifestDigest: 'stale' },
    })
  )
})

test('a Chat run uses only the selected services in the full private catalog', async (t) => {
  const { operator, events } = fakeOperator(t)
  let instances
  const setup = operator.services.prepare
  operator.services.prepare = (lease, selected, guard) => {
    instances = selected.map((row) => row.name)
    return setup(lease, selected, guard)
  }
  await runExpiryWorker(operator)
  await simulate(operator, {
    ...input,
    selection: selected('chat', chatResources),
  })
  assert.deepEqual(
    instances.sort(),
    [...chatResources.filter((id) => id !== 'hatchet-config'), 'gateway'].sort()
  )
  assert.equal(events.at(-1), 'active')
})
test('catalog drift is rejected before environment creation', async (t) => {
  const { operator, events } = fakeOperator(t)
  const transport = operator.graphql
  operator.graphql = async (...args) => {
    const result = await transport(...args)
    result.project?.services.edges.push({
      node: { id: 'unexpected', name: 'unexpected' },
    })
    return result
  }
  await runExpiryWorker(operator)
  await assert.rejects(simulate(operator), /project inventory/)
  assert.deepEqual(events, [])
})
test('a durable stop while waiting for mobile denial fences activation', async () => {
  const { controller, events } = installation()
  let stopped = false
  const challenge = controller.checkAccess
  controller.canProceed = () => !stopped
  controller.checkAccess = (...args) => {
    const proof = challenge(...args)
    stopped = true
    return proof
  }
  await assert.rejects(runRailwayPreview(controller, input), /fenced/)
  assert.ok(!events.includes('active'))
  assert.ok(events.includes('delete'))
})
test('a failed post-activation probe deletes the owned environment', async () => {
  const { controller, events } = installation()
  controller.verifyActive = () => false
  await assert.rejects(runRailwayPreview(controller, input), /active probe/)
  assert.deepEqual(events.slice(-3), ['active', 'delete', 'absence'])
})

function installed(t, alias = 'chat', options = {}) {
  const { operator, events } = fakeOperator(t)
  const selection = selected(alias, chatResources)
  const provider = {
    version: 1,
    repository: 'uzh-bf/klicker-uzh',
    projectId: operator.projectId,
    controlRevision: 'd'.repeat(40),
    zone: input.zone,
    graphql: operator.graphql,
    services: operator.services,
    selection: () => selection,
  }
  const request = {
    version: 1,
    requestId: 'f'.repeat(64),
    revision: input.revision,
    target: 'branch:v3-ai',
    projectId: provider.projectId,
    repository: provider.repository,
    controlRevision: provider.controlRevision,
    alias,
    zone: input.zone,
    quoteCents: 10,
    hours: 1,
    resources: chatResources,
    manifestDigest: selection.manifestDigest,
    localConfigDigest: selection.localConfigDigest,
  }
  const transport = imageTransport(options)
  const installation = {
    ...operator,
    imageTransport: transport,
    controlRef: 'control',
    githubToken: 'synthetic',
    cutoff: input.cutoff,
    authorize: async (source, projectId) => {
      transport.configure(railwayRequest(source))
      return operator.authorize(source, projectId)
    },
  }
  return { provider, installation, request, events }
}

test('stopping a queued create prevents dispatch and retains the unbound reservation', async (t) => {
  const { provider, installation: hooks, request, events } = installed(t)
  const send = provider.graphql
  provider.graphql = async (query, variables, beforeSend) => {
    if (query.startsWith('mutation environmentCreate')) {
      await app.stop({ ...request, requestId: 'b'.repeat(64) })
    }
    beforeSend?.()
    return send(query, variables)
  }
  const app = createKlickerRailwayOperator(provider, hooks)
  await runExpiryWorker(hooks)
  await assert.rejects(
    app.start(request, async () => {}),
    /fenced/
  )
  assert.equal((await runExpiryWorker(hooks)).unbound.length, 1)
  await assert.rejects(
    app.start({ ...request, requestId: 'c'.repeat(64) }, async () => {})
  )
  assert.deepEqual(events, [])
})

test('a queued database write rechecks the durable stop before sending', async (t) => {
  const { provider, installation: hooks, request, events } = installed(t)
  const install = hooks.installStore
  let writes = 0
  let stopping
  hooks.installStore = async (lease, spec, beforeSend) => {
    stopping ??= app.stop({ ...request, requestId: 'b'.repeat(64) })
    await stopping
    beforeSend?.()
    writes++
    return install(lease, spec)
  }
  const app = createKlickerRailwayOperator(provider, hooks)
  await runExpiryWorker(hooks)
  await assert.rejects(
    app.start(request, async () => {}),
    /private startup/
  )
  assert.ok(stopping)
  assert.equal(writes, 0)
  assert.deepEqual(events, ['created', 'deleted'])
})

test('a queued switch to active cannot outlive the canary deadline', async (t) => {
  t.mock.timers.enable({
    apis: ['Date'],
    now: Date.parse(input.cutoff) - 3 * 3600_000,
  })
  const { operator, events } = fakeOperator(t)
  const send = operator.graphql
  const observe = operator.checkAccess
  operator.checkAccess = async (...args) => {
    t.mock.timers.tick(299_990)
    await runExpiryWorker(operator)
    return observe(...args)
  }
  operator.graphql = async (query, variables, beforeSend) => {
    if (variables.input?.variables?.KLICKER_PREVIEW_GATEWAY_MODE === 'active')
      t.mock.timers.tick(10)
    beforeSend?.()
    return send(query, variables)
  }
  await runExpiryWorker(operator)
  await assert.rejects(simulate(operator), /gateway expired/)
  assert.deepEqual(events.slice(-3), ['canary', 'access', 'deleted'])
})

test('a complete CLI request owns the only slot through stop and proven deletion', async (t) => {
  const { provider, installation: hooks, request, events } = installed(t)
  const app = createKlickerRailwayOperator(provider, hooks)
  await runExpiryWorker(hooks)
  const ready = await app.start(request, async () => {})
  assert.equal(ready.state, 'running')
  assert.deepEqual(
    ready.urls.map((url) => new URL(url).hostname.split('.')[0]),
    ['api', 'auth', 'azurite', 'chat', 'pwa']
  )
  assert.equal((await app.status(request)).generation, ready.generation)
  assert.equal(
    (await app.status({ ...request, target: 'branch:v3' })).state,
    'absent'
  )
  await assert.rejects(
    app.start({ ...request, requestId: 'c'.repeat(64) }, async () => {})
  )
  const stop = { ...request, requestId: 'b'.repeat(64) }
  assert.equal((await app.stop(stop)).state, 'stopping')
  assert.deepEqual((await runExpiryWorker(hooks)).cleaned, [ready.generation])
  assert.equal((await app.status(request)).state, 'absent')
  await assert.rejects(app.start(request, async () => {}))
  assert.equal(events.filter((ev) => ev === 'created').length, 1)
})
test('a stale, missing or tampered controller selection cannot reach a provider', async (t) => {
  const { provider, installation: hooks, request, events } = installed(t)
  const app = createKlickerRailwayOperator(provider, hooks)
  await runExpiryWorker(hooks)
  for (const delta of [
    { manifestDigest: 'stale' },
    { resources: [...request.resources, 'manage'] },
    { repository: 'external/other' },
    { controlRevision: request.revision },
    { quoteCents: 0 },
    { hours: 3 },
  ]) {
    await assert.rejects(app.start({ ...request, ...delta }, async () => {}))
  }
  assert.deepEqual(events, [])
})
test('resolve first, request only missing targets once, then wait without redispatching', async () => {
  const envelope = railwayRequest(input)
  const all = resolution(envelope)
  const few = { ...all, receipts: all.receipts.slice(1) }
  const calls = []
  const operation = async (current) => {
    calls.push(current)
    if (calls.length === 1) return few
    if (calls.length === 2) return {}
    if (calls.length === 3) return { pending: true, receipts: [] }
    return all
  }
  const result = await prepareRailwayImages(envelope, {
    execute: operation,
    allowBuild: true,
    guard: () => true,
    deadline: Date.now() + 600_000,
    wait: async () => {},
  })
  assert.deepEqual(result, all)
  assert.deepEqual(
    calls.map((c) => c.action),
    ['resolve', 'dispatch', 'resolve', 'resolve']
  )
  assert.deepEqual(calls[1].missing, [all.receipts[0].target])
  await assert.rejects(
    prepareRailwayImages(envelope, {
      execute: async () => few,
      guard: () => true,
      deadline: Date.now() + 600000,
    }),
    /image preparation/
  )
})

test('a fixable high raw finding blocks the installed operator before allocation', async (t) => {
  const {
    provider,
    installation: hooks,
    request,
    events,
  } = installed(t, 'chat', { badScan: true })
  const app = createKlickerRailwayOperator(provider, hooks)
  await runExpiryWorker(hooks)
  await assert.rejects(
    app.start(request, async () => {}),
    /findings or exception annotation differ/
  )
  assert.deepEqual(events, [])
  assert.equal((await app.status(request)).state, 'absent')
})

test('status never reconstructs another selection after a control change', async (t) => {
  const { provider, installation: hooks, request } = installed(t)
  await runExpiryWorker(hooks)
  const op = createKlickerRailwayOperator(provider, hooks)
  await op.start(request, async () => {})
  const updated = createKlickerRailwayOperator(
    { ...provider, controlRevision: '7'.repeat(40) },
    hooks
  )
  await assert.rejects(updated.status(request), /approval changed/)
  assert.equal(
    (await updated.stop({ ...request, requestId: '4'.repeat(64) })).state,
    'stopping'
  )
  assert.equal((await runExpiryWorker(hooks)).cleaned.length, 1)
})
test('previously admitted unchanged targets survive a moving CI discovery window', async () => {
  const envelope = railwayRequest(input)
  const all = resolution(envelope)
  const [published, ...retained] = all.receipts
  let dispatched = false,
    waits = 0
  const result = await prepareRailwayImages(envelope, {
    execute: async (current) => {
      if (current.action === 'dispatch') {
        assert.equal(dispatched, false)
        assert.deepEqual(current.missing, [published.target])
        dispatched = true
        return {}
      }
      return { pending: false, receipts: dispatched ? [published] : retained }
    },
    guard: () => true,
    allowBuild: true,
    deadline: Date.now() + 600_000,
    wait: async () => {
      assert.ok(dispatched && ++waits <= 1)
    },
  })
  assert.deepEqual(result, all)
})

test('missing images need explicit publication and a single matching workflow', async (t) => {
  for (const permit of [false, true]) {
    const {
      provider,
      installation: hooks,
      request,
      events,
    } = installed(t, 'chat', { cold: true })
    hooks.allowImagePublication = permit
    const op = createKlickerRailwayOperator(provider, hooks)
    await runExpiryWorker(hooks)
    const run = op.start(request, async () => {})
    if (!permit) {
      await assert.rejects(run, /image preparation not enabled/)
      assert.deepEqual(events, [])
      assert.equal(hooks.imageTransport.dispatches, 0)
      continue
    }
    assert.equal((await run).state, 'running')
    assert.equal(hooks.imageTransport.dispatches, 1)
    assert.equal(events.filter((event) => event === 'created').length, 1)
    await op.stop({ ...request, requestId: '7'.repeat(64) })
    assert.equal((await runExpiryWorker(hooks)).cleaned.length, 1)
  }
})
