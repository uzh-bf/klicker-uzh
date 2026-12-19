import { randomBytes } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createExpiryStore, sweepExpired } from './railway-expiry.mjs'
import { runRailwayPreview } from './railway-lifecycle.mjs'
import {
  CONTROL_REF_NAME,
  createAdapter,
  TOKEN_NAME,
} from './resolve-images.mjs'

function check(condition, operation) {
  if (!condition) throw new Error('Railway refused: ' + operation)
}

// Never interpolate values into documents or propagate provider errors that
// could include submitted variables. Mutations have no automatic retries.
export function railwayTransport(token, send = fetch) {
  check(typeof token === 'string' && token.trim(), 'workspace credential')
  return async (query, variables) => {
    try {
      const response = await send('https://backboard.railway.com/graphql/v2', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(20_000),
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query, variables }),
      })
      const { errors, data } = await response.json()
      if (response.ok && !errors?.length && data) return data
    } catch {
      // Treat transport failures and partial GraphQL results as uncertain.
    }
    throw new Error('Railway operation unconfirmed')
  }
}

const catalog = `query catalog($id: String!) {
  project(id:$id) {id isPublic services(first:50) {
    edges {node {id name}} pageInfo {hasNextPage}
  }}
}`
const inspect = `query inspect($environmentId:String!, $serviceId:String!) {
  serviceInstance(environmentId:$environmentId,serviceId:$serviceId) {
    environmentId serviceId serviceName source { image repo } restartPolicyType startCommand
    domains { serviceDomains {id} customDomains {domain targetPort} }
    latestDeployment { id }
  }
  tcpProxies(environmentId:$environmentId,serviceId:$serviceId) { id }
}`
const writeVariables = `mutation variables($input:VariableCollectionUpsertInput!) {
  variableCollectionUpsert(input:$input)
}`
const update = `mutation settings($environmentId:String!, $serviceId:String!, $input:ServiceInstanceUpdateInput!) {
  serviceInstanceUpdate(environmentId:$environmentId, serviceId:$serviceId,input:$input)
}`
const deploy = `mutation deploy($environmentId:String!, $serviceId:String!) {
  serviceInstanceDeployV2(environmentId:$environmentId,serviceId:$serviceId)
}`
const volume = `mutation mount($input:VolumeCreateInput!){volumeCreate(input:$input){id}}`
const domain = `mutation publish($input:CustomDomainCreateInput!){customDomainCreate(input:$input){domain targetPort}}`

async function serviceIds(graphql, projectId) {
  const { project } = await graphql(catalog, { id: projectId })
  check(
    project?.id === projectId &&
      project.isPublic === false &&
      project.services.pageInfo.hasNextPage === false,
    'dedicated project'
  )
  const ids = new Map()
  for (const { node } of project.services.edges) {
    check(node.id && !ids.has(node.name), 'ambiguous project services')
    ids.set(node.name, node.id)
  }
  return ids
}

// Construct these once per invocation. No generated credentials go into the
// public plan, SQLite journal, gateway, worker or command arguments.
function bindings(operator) {
  const values = new Map()
  for (const name of [
    'app-password',
    'app-secret',
    'blob-key',
    'cron-token',
    'hatchet-password',
    'litellm-key',
    'lti-key',
    'mcp-token',
    'olat-key',
    'chat-guest-secret',
  ]) {
    values.set(name, randomBytes(32).toString('hex'))
  }
  values.set(
    'app-database-url',
    'postgresql://klicker_test:' +
      values.get('app-password') +
      '@postgres.railway.internal:5432/klicker_test?sslmode=require'
  )
  return async (lease, variables) => {
    const result = {}
    for (const [key, definition] of Object.entries(variables)) {
      if (typeof definition === 'string') {
        result[key] = definition
        continue
      }
      const { binding } = definition
      if (!values.has(binding)) {
        check(
          [
            'postgres-admin-url',
            'hatchet-admin-user',
            'hatchet-admin-password',
            'hatchet-token',
            'scope-public-key',
            'scope-private-key',
            'redis-exec-password',
            'redis-cache-password',
            'redis-assessment-password',
            'openrouter',
          ].includes(binding),
          'unknown binding'
        )
        values.set(
          binding,
          Promise.resolve(operator.readBinding(lease, binding))
        )
      }
      const value = await values.get(binding)
      check(
        typeof value === 'string' && value.length > 0 && !value.includes('${{'),
        'invalid runtime binding'
      )
      result[key] = value
    }
    return result
  }
}

function installer(operator, store, ids) {
  const { graphql, projectId } = operator
  const materialize = bindings(operator)
  const live = (lease) => {
    const current = store.lease(lease.generation)
    check(
      current?.environmentId === lease.environmentId &&
        !current.failed &&
        !current.absent &&
        Date.now() < Date.parse(current.cleanupAt),
      'lease expired or fenced'
    )
  }
  async function read(lease, name, expected = []) {
    const serviceId = ids.get(name)
    const { serviceInstance: instance, tcpProxies } = await graphql(inspect, {
      serviceId,
      environmentId: lease.environmentId,
    })
    check(
      instance?.serviceId === serviceId &&
        instance.serviceName === name &&
        instance.environmentId === lease.environmentId &&
        tcpProxies?.length === 0 &&
        instance.domains.serviceDomains.length === 0 &&
        isDeepStrictEqual(instance.domains.customDomains, expected),
      'unexpected ingress for ' + name
    )
    return instance
  }

  async function install(lease, name, spec) {
    const serviceId = ids.get(name)
    const target = { environmentId: lease.environmentId, serviceId }
    const active =
      name === 'gateway' &&
      spec.variables.KLICKER_PREVIEW_GATEWAY_MODE === 'active'
    const route = { domain: lease.domain, targetPort: 8080 }
    const before = await read(lease, name, active ? [route] : [])
    check(
      active
        ? before.source?.image === spec.source.image
        : !before.latestDeployment &&
            !before.source?.image &&
            !before.source?.repo,
      'unexpected existing deployment'
    )
    const apply = async (query, variables) => {
      if (name === 'gateway')
        check(
          Date.now() < Date.parse(spec.variables.KLICKER_PREVIEW_EXPIRES_AT),
          'gateway expired'
        )
      live(lease)
      return graphql(query, variables)
    }
    if (spec.kind === 'redis' || spec.kind === 'postgres') {
      // The installation owns the reviewed TLS data templates and their
      // initial credentials. The app bootstrap must never use a shared DB.
      live(lease)
      const result = await operator.installStore(lease, {
        ...target,
        name,
        ...spec,
      })
      check(
        result?.tls === true &&
          result.host === spec.host &&
          result.fresh === true &&
          result.major === spec.major &&
          result.database === spec.database,
        'data service mismatch'
      )
      await read(lease, name)
      return result
    }
    if (spec.volume) {
      const { volumeCreate } = await apply(volume, {
        input: { ...target, projectId, mountPath: spec.volume.mountPath },
      })
      check(volumeCreate?.id, 'Hatchet volume')
    }
    const variables = await materialize(lease, spec.variables)
    const write = await apply(writeVariables, {
      input: {
        ...target,
        projectId,
        variables,
        replace: true,
        skipDeploys: true,
      },
    })
    check(write.variableCollectionUpsert === true, 'variables')
    const settings = {
      ...spec.deploy,
      source: spec.source,
      numReplicas: 1,
      sleepApplication: false,
    }
    if (!active) {
      const result = await apply(update, { ...target, input: settings })
      check(result.serviceInstanceUpdate === true, 'service settings')
    }
    // An automatic deploy would otherwise execute a bootstrap job twice.
    const configured = await read(lease, name, active ? [route] : [])
    check(
      configured.source?.image === spec.source.image &&
        !configured.source.repo &&
        configured.latestDeployment?.id === before.latestDeployment?.id &&
        configured.restartPolicyType === 'NEVER' &&
        (configured.startCommand ?? null) ===
          (spec.deploy.startCommand ?? null),
      'deployment changed during setup'
    )
    const { serviceInstanceDeployV2: id } = await apply(deploy, target)
    check(typeof id === 'string' && id.length > 0, 'deployment identity')
    const result = await operator.observe(lease, {
      ...target,
      name,
      id,
      kind: spec.kind ?? 'service',
      image: spec.source.image,
    })
    const instance = await read(lease, name, active ? [route] : [])
    check(
      instance.latestDeployment?.id === id &&
        instance.source?.image === spec.source.image &&
        !instance.source.repo &&
        instance.restartPolicyType === 'NEVER' &&
        (instance.startCommand ?? null) ===
          (spec.deploy.startCommand ?? null) &&
        result?.deploymentId === id &&
        result.platform === 'linux/amd64' &&
        result.image === spec.source.image,
      'deployment readback for ' + name
    )
    if (name !== 'gateway') return result
    check(
      result.ready === true &&
        result.environmentId === target.environmentId &&
        result.mode === spec.variables.KLICKER_PREVIEW_GATEWAY_MODE &&
        result.expiresAt === spec.variables.KLICKER_PREVIEW_EXPIRES_AT,
      'gateway identity'
    )
    if (!active) {
      const response = await apply(domain, {
        input: { ...target, projectId, ...route },
      })
      check(isDeepStrictEqual(response.customDomainCreate, route), 'wildcard')
    }
    await read(lease, name, [route])
    return true
  }

  return {
    ...store,
    graphql,
    async bind(lease) {
      if (!store.bind(lease)) return false
      // Inspect the whole environment before even the first bootstrap secret.
      for (const name of ids.keys()) {
        const instance = await read(lease, name)
        check(
          !instance.latestDeployment &&
            !instance.source?.image &&
            !instance.source?.repo,
          'environment is not empty'
        )
      }
      return true
    },
    installPrivate: install,
    publishGateway: (lease, spec) => install(lease, 'gateway', spec),
    verifyIsolation: async (lease, gateway) => {
      for (const name of ids.keys()) await read(lease, name)
      return operator.verifyEdge(lease, gateway)
    },
    checkAccess: (...args) => operator.checkAccess(...args),
    verifyAbsent: (lease) => operator.verifyAbsent(lease),
  }
}

// This entry point is for the separately installed operator. There is no
// trigger in a PR checkout and no inherited process environment for gh.
export async function createRailwayController(operator, input) {
  const { projectId, directory, graphql } = operator
  for (const field of [
    'graphql',
    'authorize',
    'readBinding',
    'installStore',
    'observe',
    'verifyEdge',
    'checkAccess',
    'verifyAbsent',
  ]) {
    check(typeof operator[field] === 'function', field)
  }
  const request = Object.freeze({ ...input })
  check(
    (await operator.authorize(request, projectId)) === true,
    'authorization'
  )
  const ids = await serviceIds(graphql, projectId)
  const store = createExpiryStore({ directory, projectId })
  const controller = installer(operator, store, ids)
  return {
    ...controller,
    resolve: async (envelope) => {
      const environment = {
        PATH: process.env.PATH,
        [CONTROL_REF_NAME]: operator.controlRef,
        [TOKEN_NAME]: operator.githubToken,
      }
      const resolved = await createAdapter({ environment }).execute(
        JSON.stringify(envelope)
      )
      return resolved
    },
    reserveAndSchedule: (identity, plan) => {
      check(
        identity.revision === request.revision &&
          identity.generation === request.generation &&
          identity.domain === '*.' + request.generation + '.' + request.zone &&
          Date.parse(identity.expiresAt) <= Date.parse(request.cutoff),
        'approval changed'
      )
      const names = [...Object.keys(plan.services), 'gateway']
      check(
        ids.size === names.length && names.every((name) => ids.has(name)),
        'project inventory'
      )
      return store.reserveAndSchedule(identity)
    },
  }
}

export async function installRailwayPreview(operator, input) {
  const request = Object.freeze({ ...input })
  const controller = await createRailwayController(operator, request)
  try {
    return await runRailwayPreview(controller, request)
  } finally {
    controller.close()
  }
}

// A separately supervised process calls this even when the launcher exits.
// It requires neither CI credentials nor access to application keys.
export async function runExpiryWorker({
  directory,
  projectId,
  graphql,
  verifyAbsent,
}) {
  check(typeof verifyAbsent === 'function', 'independent inventory')
  const store = createExpiryStore({ directory, projectId })
  try {
    // Cleanup must still work after unrelated service-catalog drift.
    const { project } = await graphql(
      'query owner($id:String!){project(id:$id){id}}',
      { id: projectId }
    )
    check(project?.id === projectId, 'worker project')
    return await sweepExpired({ ...store, graphql, verifyAbsent })
  } finally {
    store.close()
  }
}
