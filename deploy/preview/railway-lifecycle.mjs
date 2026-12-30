import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { railwayPlan, railwayRequest } from './railway.mjs'

const create = `mutation environmentCreate($input: EnvironmentCreateInput!) {
  environmentCreate(input: $input) { id name }
}`
const list = `query environments($projectId: String!) {
  environments(projectId: $projectId) {
    edges { node { id name } }
    pageInfo { hasNextPage }
  }
}`
const remove = `mutation environmentDelete($id: String!) { environmentDelete(id: $id) }`

export const DELETION_CLAIM_MS = 60_000

function requireProof(ok, step) {
  if (!ok) throw new Error(`Railway preview refused: ${step}`)
}

async function inventory(controller, projectId) {
  const { environments } = await controller.graphql(list, { projectId })
  requireProof(
    Array.isArray(environments?.edges) &&
      environments.pageInfo?.hasNextPage === false,
    'incomplete environment inventory'
  )
  return environments.edges.map(({ node }) => node)
}

// Called by the installation's independent expiry worker as well as on early
// failure. Never delete a match by name alone or trust a caller-supplied ID.
export async function cleanupRailwayPreview(controller, generation) {
  requireProof(/^[a-f0-9]{24}$/.test(generation), 'invalid generation')
  const lease = await controller.lease(generation)
  const name = `klicker-${generation}`
  requireProof(
    !lease?.absent &&
      lease?.projectId === controller.projectId &&
      lease?.generation === generation &&
      lease?.name === name &&
      lease?.environmentId &&
      (lease.failed === true ||
        lease.stopRequested === true ||
        Date.now() >= Date.parse(lease.cleanupAt)),
    'unowned or premature cleanup'
  )
  const { projectId, environmentId: id } = lease
  const matches = (env) => env.id === id || env.name === name
  const existing = (await inventory(controller, projectId)).filter(matches)
  if (existing.length) {
    requireProof(
      existing.length === 1 &&
        existing[0].id === id &&
        existing[0].name === name,
      'environment identity changed'
    )
    const claimedAt = Date.now()
    if (controller.claimDeletion)
      requireProof(
        controller.claimDeletion(generation, id) === true,
        'cleanup in progress'
      )
    const result = await controller.graphql(remove, { id }, () => {
      const age = Date.now() - claimedAt
      requireProof(age >= 0 && age < DELETION_CLAIM_MS, 'cleanup claim expired')
    })
    requireProof(
      result.environmentDelete === true,
      'environment deletion unconfirmed'
    )
  }
  requireProof(
    !(await inventory(controller, projectId)).some(matches) &&
      (await controller.verifyAbsent(lease)) === true,
    'environment, volume or route still present'
  )
}

// Provider credentials, durable lease storage and network observations belong
// to the trusted installation. No CLI command in this checkout can start it.
export async function runRailwayPreview(controller, input) {
  const resolution = await controller.resolve(railwayRequest(input))
  await controller.recheck?.()
  const plan = railwayPlan(input, resolution)
  const {
    generation,
    revision,
    environment,
    services,
    gateway,
    healthUrl,
    expiresAt,
    cleanupAt,
  } = plan
  const { projectId } = controller
  const identity = {
    generation,
    revision,
    projectId,
    name: environment.name,
    expiresAt,
    cleanupAt,
    domain: gateway.domain,
  }
  const beforeDeadline = () => {
    requireProof(Date.now() < Date.parse(cleanupAt), 'expired')
    requireProof(controller.canProceed(generation) === true, 'fenced')
  }
  requireProof(
    typeof projectId === 'string' &&
      projectId.length > 0 &&
      !(await inventory(controller, projectId)).some(
        (env) => env.name === environment.name
      ),
    'environment already exists'
  )
  // This atomic, exclusive reservation must survive the caller disappearing
  // between the create mutation and persistence of the returned environment ID.
  requireProof(
    (await controller.reserveAndSchedule(identity, plan)) === true,
    'expiry not armed'
  )
  try {
    beforeDeadline()
    const { environmentCreate: created } = await controller.graphql(
      create,
      { input: { projectId, ...environment } },
      beforeDeadline
    )
    requireProof(
      created?.name === environment.name &&
        typeof created.id === 'string' &&
        created.id.length > 0,
      'environment creation ambiguous'
    )
    const lease = { ...identity, environmentId: created.id }
    requireProof(
      (await controller.bind(lease, plan)) === true,
      'environment ownership unconfirmed'
    )
    beforeDeadline()
    const ready = new Set()
    while (ready.size < Object.keys(services).length) {
      const batch = Object.entries(services).filter(
        ([name, spec]) =>
          !ready.has(name) && spec.dependsOn.every((id) => ready.has(id))
      )
      requireProof(batch.length > 0, 'unresolved dependencies')
      // Wait for all in-flight starts before tearing down a failed batch.
      beforeDeadline()
      const results = await Promise.allSettled(
        batch.map(async ([name, spec]) => {
          beforeDeadline()
          const result = await controller.installPrivate(lease, name, spec)
          requireProof(
            result?.environmentId === created.id &&
              result.private === true &&
              result.name === name &&
              result.image === spec.source?.image &&
              (spec.kind === 'job'
                ? result.exitCode === 0 && result.attempts === 1
                : result.ready === true),
            name
          )
          ready.add(name)
        })
      )
      requireProof(
        results.every((result) => result.status === 'fulfilled'),
        'private startup'
      )
    }

    beforeDeadline()
    requireProof(
      (await controller.verifyIsolation(lease, gateway)) === true,
      'unverified edge or private access'
    )
    beforeDeadline()
    const deadline = Math.min(Date.now() + 300_000, Date.parse(cleanupAt))
    const canary = {
      ...gateway,
      variables: {
        ...gateway.variables,
        KLICKER_PREVIEW_EXPIRES_AT: new Date(deadline).toISOString(),
      },
    }
    requireProof(
      (await controller.publishGateway(lease, canary, deadline)) === true,
      'gateway readback'
    )
    const opened = Date.now()
    requireProof(opened < deadline, 'canary expired')
    const policy = createHash('sha256')
      .update(JSON.stringify(canary))
      .digest('hex')
    const request = Object.freeze({ generation, revision, policy, healthUrl })
    const { allowed, outside } = await controller.checkAccess(
      lease,
      request,
      deadline
    )
    const now = Date.now()
    for (const observation of [allowed, outside]) {
      requireProof(
        now < deadline &&
          isDeepStrictEqual(observation?.request, request) &&
          Date.parse(observation.observedAt) >= opened &&
          Date.parse(observation.observedAt) <= now,
        'stale network proof'
      )
    }
    requireProof(
      allowed.client === 'uzh' &&
        allowed.status === 200 &&
        outside.client === 'independent-mobile' &&
        [401, 403].includes(outside.status) &&
        typeof outside.replyId === 'string' &&
        outside.replyId.trim(),
      'network access'
    )
    await controller.recheck?.()
    beforeDeadline()
    requireProof(Date.now() < deadline, 'canary expired')
    const active = {
      ...gateway,
      variables: {
        ...gateway.variables,
        KLICKER_PREVIEW_GATEWAY_MODE: 'active',
      },
    }
    requireProof(
      (await controller.publishGateway(lease, active, deadline)) === true,
      'active gateway readback'
    )
    beforeDeadline()
    requireProof(
      (await controller.verifyActive(lease, plan)) === true,
      'active probe'
    )
    beforeDeadline()
    if (input.requestId)
      requireProof(
        controller.markReady(generation) === true,
        'readiness fenced'
      )
    return lease
  } catch (failure) {
    if (!(await controller.lease(generation))?.stopRequested)
      await controller.recordFailure(identity)
    const bound = await controller.lease(generation)
    if (bound?.environmentId && !bound.absent) {
      await cleanupRailwayPreview(controller, generation)
      if (controller.markAbsent)
        requireProof(
          (await controller.markAbsent(bound)) === true,
          'absence journal'
        )
    }
    throw failure
  }
}
