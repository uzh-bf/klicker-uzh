import { createHash, randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import { publicRoutes, selectedRecipes } from './railway.mjs'
import { createExpiryStore } from './railway-expiry.mjs'
import { createRailwayController } from './railway-installer.mjs'
import { runRailwayPreview } from './railway-lifecycle.mjs'
import { REPOSITORY } from './resolve-images.mjs'

function requireProof(value, reason) {
  if (!value) throw new Error('Railway operator refused: ' + reason)
}

const hour = 3_600_000

// A single durable request owns any publication. A failed or lost dispatch
// never becomes another dispatch, including across command redelivery.
export async function prepareRailwayImages(
  envelope,
  { execute, allowBuild, guard, deadline, wait = delay }
) {
  const targets = envelope.request.targets.map((row) => row.target)
  const admitted = new Map()
  let dispatched = false
  let interval = 5_000
  for (;;) {
    requireProof(
      Date.now() < deadline && (await guard()),
      'image wait expired or fenced'
    )
    const result = await execute(envelope)
    requireProof(
      result && !result.error && Array.isArray(result.receipts),
      'image receipt'
    )
    if (!result.pending) {
      const have = new Set(result.receipts.map((r) => r.target))
      requireProof(
        have.size === result.receipts.length &&
          [...have].every((id) => targets.includes(id)),
        'image targets'
      )
      // Previously verified immutable receipts may disappear from the bounded
      // discovery page while a new, selective build is queued.
      for (const receipt of result.receipts)
        admitted.set(receipt.target, receipt)
      const missing = targets.filter((id) => !admitted.has(id))
      if (!missing.length) {
        requireProof(Date.now() < deadline, 'image wait expired')
        return { ...result, receipts: targets.map((id) => admitted.get(id)) }
      }
      if (!dispatched) {
        requireProof(allowBuild === true, 'image preparation not enabled')
        requireProof(
          Date.now() < deadline && (await guard()),
          'image publication fenced'
        )
        dispatched = true
        const response = await execute({
          ...envelope,
          action: 'dispatch',
          missing,
        })
        requireProof(response && !response.error, 'uncertain publication')
        continue
      }
    } else dispatched = true
    await wait(Math.max(0, Math.min(interval, deadline - Date.now())))
    interval = Math.min(60_000, interval * 2)
  }
}

// Only reviewed installation code imports this module. Its private hooks own
// workspace limits, TLS stores, identity, operator interaction and observations.
// Neither candidate code nor request arguments provide capabilities.
export function createKlickerRailwayOperator(provider, installation) {
  const {
    projectId,
    zone,
    repository,
    controlRevision,
    selection,
    graphql,
    services,
  } = provider
  requireProof(
    provider.version === 1 &&
      repository === REPOSITORY &&
      projectId &&
      zone &&
      controlRevision &&
      typeof selection === 'function',
    'installation'
  )
  const operator = { ...installation, projectId, services, graphql }
  const storeOptions = { directory: operator.directory, projectId }
  function validate(request) {
    requireProof(
      request.version === 1 &&
        request.repository === repository &&
        request.projectId === projectId,
      'request scope'
    )
  }
  function approvalDigest(chosen) {
    return createHash('sha256')
      .update(
        JSON.stringify([
          controlRevision,
          chosen.localConfigDigest,
          chosen.manifestDigest,
          chosen.resources.map((r) => r.id),
        ])
      )
      .digest('hex')
  }
  function report(store, target) {
    const row = store.request(target)
    if (row?.state !== 'running')
      return { target, state: row?.state ?? 'absent' }
    const lease = store.lease(row.generation)
    requireProof(
      lease?.environmentId &&
        lease.revision === row.revision &&
        lease.domain === '*.' + row.generation + '.' + zone,
      'lease identity'
    )
    const chosen = selection(row.alias)
    requireProof(
      row.approvalDigest === approvalDigest(chosen),
      'approval changed'
    )
    const routes = publicRoutes(
      selectedRecipes({ alias: row.alias, selection: chosen })
    )
    return {
      target,
      state: row.state,
      generation: row.generation,
      revision: row.revision,
      alias: row.alias,
      expiresAt: lease.expiresAt,
      urls: routes.map(
        (name) => 'https://' + name + '.' + row.generation + '.' + zone
      ),
    }
  }
  function inspect(request, stop) {
    validate(request)
    const store = createExpiryStore(storeOptions)
    try {
      const row = store.request(request.target)
      if (stop) {
        const active = row && row.state !== 'absent' && row.state !== 'stopping'
        requireProof(
          store.requestStop(
            request.target,
            active ? row.generation : undefined,
            request.requestId
          ),
          'stop replay or ownership changed'
        )
      }
      return report(store, request.target)
    } finally {
      store.close()
    }
  }
  return {
    status: async (request) => inspect(request, false),
    stop: async (request) => inspect(request, true),
    async start(request, recheck) {
      validate(request)
      requireProof(
        request.zone === zone &&
          request.controlRevision === controlRevision &&
          (request.hours === 1 || request.hours === 2) &&
          Number.isSafeInteger(request.quoteCents) &&
          request.quoteCents > 0 &&
          typeof recheck === 'function' &&
          typeof request.alias === 'string',
        'invalid request'
      )
      const chosen = selection(request.alias)
      requireProof(
        chosen.manifestDigest === request.manifestDigest &&
          chosen.localConfigDigest === request.localConfigDigest &&
          isDeepStrictEqual(
            chosen.resources.map((r) => r.id),
            request.resources
          ),
        'selection changed'
      )
      const input = Object.freeze({
        ...request,
        approvalDigest: approvalDigest(chosen),
        selection: chosen,
        cutoff: operator.cutoff,
        generation: randomBytes(12).toString('hex'),
      })
      selectedRecipes(input)
      const { generation, target } = input
      const latestStart = Date.parse(input.cutoff) - hour
      requireProof(Date.now() <= latestStart, 'insufficient window')
      const controller = await createRailwayController(operator, input)
      try {
        const deadline = Math.min(latestStart, Date.now() + 30 * 60_000)
        requireProof(
          controller.claimRequest(input, deadline),
          'replay, busy project or stale worker'
        )
        const guard = async () => {
          if (!controller.canProceed(generation)) return false
          await recheck()
          return controller.canProceed(generation)
        }
        const resolve = (envelope) =>
          prepareRailwayImages(envelope, {
            execute: controller.resolve,
            allowBuild: operator.allowImagePublication,
            deadline,
            guard,
          })
        await runRailwayPreview(
          {
            ...controller,
            resolve,
            recheck: async () =>
              requireProof(await guard(), 'source or lease changed'),
          },
          input
        )
        return report(controller, target)
      } catch (error) {
        controller.cancelPreparation(generation)
        throw error
      } finally {
        controller.close()
      }
    },
  }
}
