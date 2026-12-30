import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { createExpiryStore, sweepExpired } from './railway-expiry.mjs'

const PROJECT = 'synthetic-preview-project'
const NOW = Date.parse('2030-01-01T12:00:00.000Z')
const GENERATION = '0123456789abcdef01234567'
const OTHER_GENERATION = '89abcdef0123456789abcdef'
const ZONE = 'preview.example.test'
const START = {
  requestId: '1'.repeat(64),
  target: 'branch:rs/preview-v3.1_ai',
  revision: 'b'.repeat(40),
  alias: 'live-quiz',
  approvalDigest: 'd'.repeat(64),
  quoteCents: 55,
  generation: GENERATION,
  hours: 2,
}
const NEXT = {
  ...START,
  target: 'pr:123',
  generation: OTHER_GENERATION,
  requestId: '2'.repeat(64),
}
const STOP_ID = '3'.repeat(64)

function identity(generation = GENERATION, overrides = {}) {
  const expiresAt = new Date(Date.now() + 2 * 60 * 60_000).toISOString()
  return {
    generation,
    revision: 'b'.repeat(40),
    projectId: PROJECT,
    name: `klicker-${generation}`,
    expiresAt,
    cleanupAt: new Date(Date.parse(expiresAt) - 180_000).toISOString(),
    domain: `*.${generation}.${ZONE}`,
    ...overrides,
  }
}

function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'railway-expiry-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const store = createExpiryStore({ directory, projectId: PROJECT })
  t.after(store.close)
  const environments = []
  const controller = Object.assign(store, {
    async graphql(query, variables) {
      if (query.includes('query environments')) {
        return {
          environments: {
            edges: environments.map((node) => ({ node })),
            pageInfo: { hasNextPage: false },
          },
        }
      }
      assert.match(query, /environmentDelete/)
      const index = environments.findIndex(({ id }) => id === variables.id)
      assert.notEqual(index, -1)
      environments.splice(index, 1)
      return { environmentDelete: true }
    },
    verifyAbsent: () => environments.length === 0,
  })
  return { directory, store, controller, environments }
}

async function healthy(controller) {
  const result = await sweepExpired(controller)
  assert.deepEqual(result, {
    cleaned: [],
    retained: [],
    unbound: [],
    heartbeatUpdated: true,
  })
}

test('sweep owns heartbeat and early absence releases lease', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller } = setup(t)
  const reserved = identity()

  assert.equal(store.reserveAndSchedule(reserved), false)
  await healthy(controller)
  assert.equal(store.reserveAndSchedule(reserved), true)
  assert.equal(store.canProceed(GENERATION), true)
  assert.equal(store.claimRequest(NEXT), false)
  assert.equal(store.reserveAndSchedule(reserved), false)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), false)
  assert.deepEqual(store.lease(GENERATION), reserved)
  assert.equal(store.markAbsent(reserved), false)
  const bound = { ...reserved, environmentId: 'owned' }
  assert.equal(store.bind(bound), true)
  assert.equal(store.markAbsent(bound), false)
  assert.equal(store.recordFailure(reserved), true)
  assert.equal(store.canProceed(GENERATION), false)
  assert.equal(store.markAbsent(bound), true)
  assert.equal(store.lease(GENERATION).absent, true)

  t.mock.timers.tick(61_000)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), false)
  await healthy(controller)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), true)
})

test('identity uses the wildcard and deadlines are strict', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller } = setup(t)
  await healthy(controller)
  const valid = identity()
  const expiresAt = valid.expiresAt

  for (const invalid of [
    identity(GENERATION, { projectId: 'other-project' }),
    identity(GENERATION, { name: 'klicker-other' }),
    identity(GENERATION, { domain: `${GENERATION}.${ZONE}` }),
    identity(GENERATION, { domain: `*.other.${ZONE}` }),
    identity(GENERATION, { cleanupAt: expiresAt }),
    identity(GENERATION, { cleanupAt: '2030-01-01T00:00:00Z' }),
    { ...valid, generation: '../escape' },
  ]) {
    assert.throws(() => store.reserveAndSchedule(invalid), /refused/)
  }

  assert.equal(store.reserveAndSchedule(valid), true)
  const lease = { ...valid, environmentId: 'environment-owned' }
  assert.equal(store.bind(lease), true)
  assert.equal(store.bind(lease), true)
  assert.equal(
    store.bind({ ...lease, environmentId: 'environment-other' }),
    false
  )
  assert.equal(
    store.markAbsent({ ...lease, environmentId: 'environment-other' }),
    false
  )
  assert.equal(store.lease(GENERATION).domain, valid.domain)
})

test('failure fences bind and the next generation', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller } = setup(t)
  await healthy(controller)
  const reserved = identity()
  assert.equal(store.reserveAndSchedule(reserved), true)
  assert.equal(store.recordFailure(reserved), true)
  assert.equal(
    store.bind({ ...reserved, environmentId: 'environment-owned' }),
    false
  )
  assert.equal(store.lease(GENERATION).failed, true)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), false)
})

test('healthy sweep cleans due lease and refreshes heartbeat', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller, environments } = setup(t)
  await healthy(controller)
  const reserved = identity()
  assert.equal(store.reserveAndSchedule(reserved), true)
  assert.equal(
    store.bind({ ...reserved, environmentId: 'environment-owned' }),
    true
  )
  environments.push({ id: 'environment-owned', name: reserved.name })
  t.mock.timers.tick(2 * 60 * 60_000)

  assert.deepEqual(await sweepExpired(controller), {
    cleaned: [GENERATION],
    retained: [],
    unbound: [],
    heartbeatUpdated: true,
  })
  assert.equal(store.lease(GENERATION).absent, true)
})

test('name collision is retained until its ID is reconciled', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller, environments } = setup(t)
  await healthy(controller)
  const reserved = identity()
  assert.equal(store.reserveAndSchedule(reserved), true)
  assert.equal(
    store.bind({ ...reserved, environmentId: 'environment-owned' }),
    true
  )
  environments.push({ id: 'environment-replaced', name: reserved.name })
  t.mock.timers.tick(2 * 60 * 60_000)

  const retained = await sweepExpired(controller)
  assert.deepEqual(retained.cleaned, [])
  assert.match(retained.retained[0].reason, /identity changed/)
  assert.equal(retained.heartbeatUpdated, false)
  assert.equal(store.lease(GENERATION).failed, true)

  environments[0].id = 'environment-owned'
  const recovered = await sweepExpired(controller)
  assert.deepEqual(recovered.cleaned, [GENERATION])
  assert.equal(recovered.heartbeatUpdated, true)
  assert.equal(store.lease(GENERATION).absent, true)
})

test('due reservation without an environment is unbound', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller } = setup(t)
  await healthy(controller)
  assert.equal(store.reserveAndSchedule(identity()), true)
  t.mock.timers.tick(2 * 60 * 60_000)

  assert.deepEqual(await sweepExpired(controller), {
    cleaned: [],
    retained: [],
    unbound: [GENERATION],
    heartbeatUpdated: false,
  })
  assert.equal(store.lease(GENERATION).failed, true)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), false)
})

test('a claim needs a fresh worker and binds a single source and duration', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { controller, store } = setup(t)
  assert.equal(store.claimRequest(START), false)
  await healthy(controller)
  for (const invalid of [
    { requestId: 'A'.repeat(64) },
    { target: 'pr:0' },
    { target: 'branch:rs/../main' },
    { generation: 'a'.repeat(23) },
    { revision: 'B'.repeat(40) },
    { alias: 'chat,full' },
    { hours: 3 },
  ]) {
    assert.equal(store.claimRequest({ ...START, ...invalid }), false)
  }
  const claim = { ...START, hours: 1 }
  assert.equal(store.claimRequest(claim), true)
  assert.deepEqual(store.request(claim.target), {
    ...claim,
    state: 'preparing',
  })
  assert.equal(store.request(NEXT.target), undefined)
  assert.equal(store.canProceed(GENERATION), true)
  assert.equal(store.claimRequest(NEXT), false)
  t.mock.timers.tick(61_000)
  assert.equal(store.canProceed(GENERATION), false)
  await healthy(controller)
  const expiresAt = new Date(Date.now() + 3_600_000).toISOString()
  const reserved = identity(GENERATION, {
    expiresAt,
    cleanupAt: new Date(Date.parse(expiresAt) - 180_000).toISOString(),
  })
  assert.equal(store.reserveAndSchedule(identity()), false)
  assert.equal(
    store.reserveAndSchedule({ ...reserved, revision: 'c'.repeat(40) }),
    false
  )
  assert.equal(store.reserveAndSchedule(reserved), true)
  assert.equal(store.request(claim.target).state, 'reserved')
  assert.equal(store.markReady(GENERATION), false)
  assert.equal(store.bind({ ...reserved, environmentId: 'owned' }), true)
  t.mock.timers.tick(61_000)
  assert.equal(store.markReady(GENERATION), false)
  await healthy(controller)
  assert.equal(store.markReady(GENERATION), true)
  assert.equal(store.request(claim.target).state, 'running')

  t.mock.timers.setTime(Date.parse(reserved.cleanupAt) - 1)
  await healthy(controller)
  assert.equal(store.canProceed(GENERATION), true)
  t.mock.timers.tick(1)
  assert.equal(store.canProceed(GENERATION), false)
  assert.equal(store.markReady(GENERATION), false)
  assert.deepEqual((await sweepExpired(controller)).cleaned, [GENERATION])
  assert.equal(store.request(claim.target).state, 'absent')
  assert.equal(
    store.claimRequest({ ...NEXT, requestId: claim.requestId }),
    false
  )
  assert.equal(store.claimRequest(NEXT), true)
})

test('stop before reservation retires the generation and both command IDs', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, directory } = setup(t)
  await healthy(store)
  assert.equal(store.claimRequest(START), true)
  const cli = createExpiryStore({ directory, projectId: PROJECT })
  try {
    assert.equal(cli.requestStop(NEXT.target, GENERATION, STOP_ID), false)
    assert.equal(
      cli.requestStop(START.target, OTHER_GENERATION, STOP_ID),
      false
    )
    assert.equal(cli.requestStop(START.target, GENERATION, 'bad'), false)
    assert.equal(
      cli.requestStop(START.target, GENERATION, START.requestId),
      false
    )
    assert.equal(cli.requestStop(START.target, GENERATION, STOP_ID), true)
  } finally {
    cli.close()
  }
  assert.equal(store.request(START.target).state, 'absent')
  assert.equal(store.lease(GENERATION), undefined)
  assert.equal(store.canProceed(GENERATION), false)
  assert.equal(store.reserveAndSchedule(identity()), false)
  assert.equal(
    store.claimRequest({ ...NEXT, requestId: START.requestId }),
    false
  )
  assert.equal(store.claimRequest({ ...NEXT, requestId: STOP_ID }), false)
  assert.equal(store.claimRequest({ ...NEXT, generation: GENERATION }), false)
  assert.equal(store.claimRequest(NEXT), true)
  assert.equal(store.requestStop(NEXT.target, OTHER_GENERATION, STOP_ID), false)
})

test('cancellation releases only a preparation and never forgets its ID', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store } = setup(t)
  await healthy(store)
  assert.equal(store.claimRequest(START), true)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), false)
  assert.equal(store.cancelPreparation(OTHER_GENERATION), false)
  assert.equal(store.cancelPreparation(GENERATION), true)
  assert.equal(store.reserveAndSchedule(identity()), false)
  assert.equal(
    store.claimRequest({ ...NEXT, requestId: START.requestId }),
    false
  )
  const next = { ...NEXT, target: START.target }
  assert.equal(store.claimRequest(next), true)
  assert.deepEqual(store.request(START.target), { ...next, state: 'preparing' })
  assert.equal(store.requestStop(START.target, GENERATION, STOP_ID), false)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), true)
  assert.equal(store.cancelPreparation(OTHER_GENERATION), false)
})

test('stop during create retains the slot and permits only cleanup after bind', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, environments } = setup(t)
  await healthy(store)
  const reserved = identity()
  assert.equal(store.claimRequest(START), true)
  assert.equal(store.reserveAndSchedule(reserved), true)
  assert.equal(store.requestStop(START.target, GENERATION, STOP_ID), true)
  assert.equal(store.request(START.target).state, 'stopping')
  assert.equal(store.canProceed(GENERATION), false)
  assert.equal(store.lease(GENERATION).stopRequested, true)
  environments.push({ id: 'owned', name: reserved.name })
  assert.deepEqual((await sweepExpired(store)).unbound, [GENERATION])
  assert.equal(environments.length, 1)
  assert.equal(store.claimRequest(NEXT), false)
  assert.equal(store.cancelPreparation(GENERATION), false)
  const bound = { ...reserved, environmentId: 'owned' }
  assert.equal(store.bind(bound), true)
  assert.equal(store.canProceed(GENERATION), false)
  assert.equal(store.markReady(GENERATION), false)
  assert.equal(store.markAbsent({ ...bound, environmentId: 'wrong' }), false)
  environments.pop()
  assert.equal(store.markAbsent(bound), true)
  assert.equal(store.request(START.target).state, 'absent')
  assert.equal(store.claimRequest(NEXT), true)
})

test('failed bound requests are swept immediately and stay fenced', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, environments } = setup(t)
  await healthy(store)
  const reserved = identity()
  assert.equal(store.claimRequest(START), true)
  assert.equal(store.reserveAndSchedule(reserved), true)
  assert.equal(store.bind({ ...reserved, environmentId: 'owned' }), true)
  environments.push({ id: 'owned', name: reserved.name })
  assert.equal(store.recordFailure(reserved), true)
  assert.equal(store.request(START.target).state, 'failed')
  assert.equal(store.markReady(GENERATION), false)
  assert.deepEqual((await sweepExpired(store)).cleaned, [GENERATION])
  assert.equal(environments.length, 0)
  assert.equal(store.canProceed(GENERATION), false)
})

test('a late create after an unbound sweep can only supply the cleanup ID', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, environments } = setup(t)
  await healthy(store)
  const reserved = identity()
  assert.equal(store.claimRequest(START), true)
  assert.equal(store.reserveAndSchedule(reserved), true)
  t.mock.timers.setTime(Date.parse(reserved.cleanupAt))
  assert.deepEqual((await sweepExpired(store)).unbound, [GENERATION])
  assert.equal(store.request(START.target).state, 'failed')
  assert.equal(store.cancelPreparation(GENERATION), false)
  environments.push({ id: 'late', name: reserved.name })
  assert.equal(store.bind({ ...reserved, environmentId: 'late' }), true)
  assert.equal(store.lease(GENERATION).failed, true)
  assert.deepEqual((await sweepExpired(store)).cleaned, [GENERATION])
  assert.equal(environments.length, 0)
})

test('stop redelivery against an initially empty slot cannot affect the next start', async (t) => {
  const { store } = setup(t)
  store.heartbeat()
  assert.equal(store.requestStop(START.target, undefined, STOP_ID), true)
  assert.equal(store.claimRequest({ ...START, requestId: STOP_ID }), false)
  assert.equal(store.claimRequest(START), true)
  assert.equal(store.requestStop(START.target, GENERATION, STOP_ID), false)
  assert.equal(store.canProceed(GENERATION), true)
})
test('failed launcher and worker never submit concurrent deletes for a bound environment', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller, environments } = setup(t)
  await healthy(controller)
  const reserved = identity()
  const bound = { ...reserved, environmentId: 'environment-owned' }
  assert.ok(store.reserveAndSchedule(reserved))
  assert.ok(store.bind(bound))
  environments.push({ id: bound.environmentId, name: reserved.name })
  store.recordFailure(reserved)
  let deletes = 0
  const run = controller.graphql
  controller.graphql = async (query, args) => {
    if (query.includes('mutation environmentDelete')) deletes++
    return run(query, args)
  }
  const [one, two] = await Promise.all([
    sweepExpired(controller),
    sweepExpired(controller),
  ])
  assert.equal(deletes, 1)
  assert.equal(one.cleaned.length + two.cleaned.length, 1)
  assert.equal(store.lease(GENERATION).absent, true)
})

test('a launcher lost before reservation frees its slot only after its preparation deadline', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW })
  const { store, controller } = setup(t)
  await healthy(controller)
  assert.equal(store.claimRequest(START, NOW + 40_000), true)
  t.mock.timers.tick(39_999)
  assert.equal((await sweepExpired(controller)).expiredPreparation, undefined)
  assert.equal(store.canProceed(GENERATION), true)
  t.mock.timers.tick(1)
  assert.equal(store.canProceed(GENERATION), false)
  assert.equal(store.reserveAndSchedule(identity()), false)
  const sweep = await sweepExpired(controller)
  assert.deepEqual(sweep.expiredPreparation, {
    target: START.target,
    generation: GENERATION,
  })
  assert.equal(sweep.heartbeatUpdated, true)
  assert.equal(store.request(START.target).state, 'absent')
  assert.equal(store.claimRequest(START), false)
  assert.equal(store.claimRequest(NEXT), true)
  assert.equal(store.reserveAndSchedule(identity()), false)
})
