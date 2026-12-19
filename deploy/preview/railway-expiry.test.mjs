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
  return { store, controller, environments }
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
  assert.equal(store.reserveAndSchedule(reserved), false)
  assert.equal(store.reserveAndSchedule(identity(OTHER_GENERATION)), false)
  assert.deepEqual(store.lease(GENERATION), reserved)
  assert.equal(store.markAbsent(reserved), false)
  const bound = { ...reserved, environmentId: 'owned' }
  assert.equal(store.bind(bound), true)
  assert.equal(store.markAbsent(bound), false)
  assert.equal(store.recordFailure(reserved), true)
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
