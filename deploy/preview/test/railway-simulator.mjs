// Test-only, synthetic GitHub / Railway HTTP boundary. Requests stay in the
// child process. Only provider IDs survive its exit, never submitted variables.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { catalogNames, railwayRequest } from '../railway.mjs'
import { runExpiryWorker } from '../railway-installer.mjs'
import { createKlickerRailwayOperator } from '../railway-operator.mjs'
import { imageTransport } from './railway-images.mjs'

const directory = process.cwd()
const state = join(directory, 'simulated-environments.json')
const head = 'a'.repeat(40)
const target = 'b'.repeat(40)
const projectId = 'isolated'
const repository = 'uzh-bf/klicker-uzh'
const instances = new Map()
const createdAt = new Date(Date.now() - 5000).toISOString()
const stop = process.argv.includes('18')
const comment = (id) => ({
  id,
  node_id: 'IC' + id,
  author_association: 'MEMBER',
  body: id === 17 ? '/preview start' : '/preview stop',
  user: { id: 7, type: 'User', login: 'maintainer' },
  issue_url: 'https://api.github.com/repos/' + repository + '/issues/42',
  created_at: createdAt,
  updated_at: createdAt,
})
const edges = (nodes) => ({
  pageInfo: { hasNextPage: false },
  edges: nodes.map((node) => ({ node })),
})
const environments = () =>
  existsSync(state) ? JSON.parse(readFileSync(state, 'utf8')) : []
const source = () => ({ id: 123, full_name: repository })
function github(path, init) {
  const api = '/repos/' + repository
  if (path === api) return source()
  if (path.startsWith(api + '/git/ref/'))
    return {
      ref: 'refs/heads/' + path.split('/').at(-1),
      object: { type: 'commit', sha: head },
    }
  if (path.startsWith(api + '/contents/')) {
    const file = path.split('/').at(-1)
    assert.ok(['.devrouter.yml', '.devrouter.preview.yml'].includes(file))
    const contents = readFileSync(join(directory, file))
    return {
      type: 'file',
      path: file,
      encoding: 'base64',
      content: contents.toString('base64'),
      size: contents.length,
    }
  }
  if (path.startsWith(api + '/git/trees/'))
    return {
      truncated: false,
      tree: [
        '.devrouter.yml',
        '.devrouter.preview.yml',
        '.github/workflows',
        'deploy/preview',
      ].map((name, i) => ({
        path: name,
        sha: target,
        type: i < 2 ? 'blob' : 'tree',
        mode: i < 2 ? '100644' : '040000',
      })),
    }
  if (path === api + '/pulls/42')
    return {
      number: 42,
      state: 'open',
      merged: false,
      changed_files: 1,
      base: { repo: source(), sha: target },
      head: { repo: source(), sha: head },
    }
  if (path === api + '/pulls/42/files')
    return [{ status: 'modified', filename: 'apps/chat/src/page.tsx' }]
  if (path.startsWith(api + '/compare/'))
    return { merge_base_commit: { sha: target } }
  if (path === api + '/issues/42/events') return []
  if (path === api + '/issues/42/comments')
    return stop ? [comment(17), comment(18)] : [comment(17)]
  if (path.startsWith(api + '/issues/comments/'))
    return comment(Number(path.split('/').at(-1)))
  if (path.endsWith('/permission'))
    return { permission: 'write', user: { id: 7 } }
  if (path === '/graphql') {
    const { variables } = JSON.parse(init.body)
    const row = comment(Number(variables.id.slice(2)))
    return {
      data: {
        node: {
          id: row.node_id,
          body: row.body,
          lastEditedAt: null,
          createdAt,
          author: { __typename: 'User', login: 'maintainer' },
        },
      },
    }
  }
  throw new Error('Unexpected synthetic GitHub read')
}

let patch
let gateway
let seq = 0
function railway(query, args) {
  const op = query.split(' ')[1].split('(')[0]
  const name = args.serviceId ?? args.input?.serviceId
  const instance = instances.get(name)
  switch (op) {
    case 'owner':
    case 'catalog':
      return {
        project: {
          id: projectId,
          isPublic: false,
          services: edges(catalogNames.map((name) => ({ name, id: name }))),
        },
      }
    case 'environments':
      return { environments: edges(environments()) }
    case 'environmentCreate': {
      assert.equal(environments().length, 0)
      assert.equal(args.input.skipInitialDeploys, true)
      const env = { id: 'new', name: args.input.name }
      writeFileSync(state, JSON.stringify([env]))
      return { environmentCreate: env }
    }
    case 'scope':
      return {
        environment: {
          ...environments()[0],
          projectId,
          isEphemeral: true,
          sourceEnvironment: null,
          unmergedChangesCount: 0,
          serviceInstances: edges([...instances.values()]),
        },
      }
    case 'stagePrivate':
      assert.equal(args.environmentId, 'new')
      patch = args.input.services
      return {
        environmentStageChanges: {
          id: 'patch',
          status: 'STAGED',
          environmentId: 'new',
        },
      }
    case 'commitPrivate':
      assert.equal(args.skipDeploys, true)
      for (const [id, spec] of Object.entries(patch)) {
        instances.set(id, {
          environmentId: 'new',
          serviceId: id,
          serviceName: id,
          source: spec.source,
          domains: { serviceDomains: [], customDomains: [] },
          latestDeployment: null,
          numReplicas: 1,
          ...spec.deploy,
        })
      }
      return { environmentPatchCommitStaged: 'patch' }
    case 'limits':
      return { serviceInstanceLimits: instance.limitOverride }
    case 'inspect':
      return { serviceInstance: instance, tcpProxies: [] }
    case 'mount':
      return { volumeCreate: { id: 'owned-volume' } }
    case 'variables': {
      assert.equal(args.input.skipDeploys, true)
      if (name === 'fixtures') {
        assert.equal(
          Object.hasOwn(args.input.variables, 'LOCAL_MCP_TRANSPORT_TOKEN'),
          instances.has('chat')
        )
        assert.equal(instances.has('chat'), instances.has('local-mcp'))
        assert.equal(instances.has('chat'), instances.has('litellm'))
      }
      const variables = args.input.variables
      assert.equal(
        Object.hasOwn(variables, 'UPSTREAM_OPENAI_API_KEY'),
        name === 'litellm'
      )
      if (name === 'gateway')
        gateway = {
          mode: variables.KLICKER_PREVIEW_GATEWAY_MODE,
          expiresAt: variables.KLICKER_PREVIEW_EXPIRES_AT,
        }
      return { variableCollectionUpsert: true }
    }
    case 'deploy':
      instance.latestDeployment = { id: String(++seq) }
      return { serviceInstanceDeployV2: instance.latestDeployment.id }
    case 'publish': {
      const { domain, targetPort } = args.input
      instance.domains.customDomains = [{ domain, targetPort }]
      return { customDomainCreate: { domain, targetPort } }
    }
    case 'environmentDelete':
      assert.equal(args.id, 'new')
      writeFileSync(state, '[]')
      return { environmentDelete: true }
    default:
      throw new Error('Unexpected synthetic Railway operation')
  }
}
// Observe the built CLI at the HTTP boundary so separate clients for
// service preparation and the operator cannot silently double the rate.
const recentStarts = []
globalThis.fetch = async (url, init) => {
  const { hostname, pathname } = new URL(url)
  if (hostname === 'api.github.com')
    return Response.json(github(pathname, init))
  assert.equal(hostname, 'backboard.railway.com')
  assert.equal(init.redirect, 'error')
  const now = performance.now()
  if (recentStarts.length === 5)
    assert.ok(now - recentStarts.shift() >= 1000, 'Railway burst exceeded')
  recentStarts.push(now)
  const { query, variables } = JSON.parse(init.body)
  return Response.json({ data: railway(query, variables) })
}
const verifyAbsent = () => environments().length === 0
export default function simulated(provider) {
  const transport = imageTransport({ cold: true })
  return createKlickerRailwayOperator(provider, {
    directory,
    cutoff: new Date(Date.now() + 3 * 3600_000).toISOString(),
    controlRef: 'control',
    githubToken: 'synthetic',
    imageTransport: transport,
    allowImagePublication: true,
    authorize: (input) => {
      transport.configure(railwayRequest(input))
      return true
    },
    verifyAbsent,
    verifyEdge: () => true,
    readBinding: async () => 'synthetic',
    installStore: (_, spec) => ({
      ...spec,
      private: true,
      ready: true,
      fresh: true,
    }),
    observe: (_, req) => ({
      ...req,
      private: true,
      ready: true,
      deploymentId: req.id,
      attempts: 1,
      exitCode: 0,
      platform: 'linux/amd64',
      ...gateway,
    }),
    checkAccess: (_, request) => {
      const observedAt = new Date().toISOString()
      return {
        allowed: { request, client: 'uzh', status: 200, observedAt },
        outside: {
          request,
          client: 'independent-mobile',
          status: 403,
          observedAt,
          replyId: 'simulated',
        },
      }
    },
    verifyActive: () => gateway.mode === 'active' && transport.dispatches === 1,
  })
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href &&
  process.argv[2] === 'sweep'
) {
  console.log(
    JSON.stringify(
      await runExpiryWorker({
        projectId,
        directory,
        graphql: railway,
        verifyAbsent,
      })
    )
  )
}
