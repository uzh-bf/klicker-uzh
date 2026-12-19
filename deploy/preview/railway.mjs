import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { parse } from 'yaml'

import { PREVIEW_DEPLOYMENT_APPS } from '../../.github/scripts/preview-image-plan.cjs'
import {
  parseDeploymentBuildEnv,
  requiredDeploymentKeys,
} from '../../util/deployment-build-env.mjs'
import { ROUTES } from './railway-gateway.mjs'
import {
  expectedPhysicalTargets,
  parseEnvelope,
  REPOSITORY,
  validatePublicReceipt,
  WORKFLOW_PATH,
} from './resolve-images.mjs'

const { resources } = parse(
  readFileSync(new URL('../../.devrouter.preview.yml', import.meta.url), 'utf8')
)
const privateHost = (name) => `${name}.railway.internal`
const api = 'http://api.railway.internal:3000/api/graphql'
const blob = 'http://azurite.railway.internal:10000/klickerdev'
const digest = (value) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex')

function publicSettings(domain) {
  const origin = (name) => `https://${name}.${domain}`
  const origins = {}
  for (const name of [
    'api',
    'pwa',
    'auth',
    'manage',
    'control',
    'chat',
    'lti',
  ]) {
    origins[`APP_ORIGIN_${name.toUpperCase()}`] = origin(name)
  }
  origins.APP_ORIGIN_ASSESSMENT_API = origin('api')
  origins.APP_ORIGIN_ASSESSMENT_PWA = origin('pwa')
  const settings = {
    ...origins,
    NEXT_PUBLIC_ENV: 'test',
    EDUID_CLIENT_ID: 'preview',
    NEXT_PUBLIC_EDUID_ID: 'preview',
    EDUID_WELL_KNOWN: `${origin('oidc')}/default/.well-known/openid-configuration`,
    COOKIE_DOMAIN: domain,
    API_DOMAIN: domain,
    NEXTAUTH_URL: origin('auth'),
    AUTH_PWA_HOSTS: `pwa.${domain}`,
    AUTH_STUDENT_ALLOWED_HOSTS: `pwa.${domain}`,
    AUTH_LECTURER_ALLOWED_HOSTS: ['manage', 'control', 'chat']
      .map((name) => `${name}.${domain}`)
      .join(','),
    NEXT_PUBLIC_ASSESSMENT_URL: origin('pwa'),
    NEXT_PUBLIC_ASSESSMENT_API_URL: `${origin('api')}/api/graphql`,
    NEXT_PUBLIC_API_URL: `${origin('api')}/api/graphql`,
    API_URL_SSR: api,
    NEXT_PUBLIC_API_URL_SSR: api,
    NEXT_PUBLIC_ADD_RESPONSE_URL: `${origin('response-api')}/AddResponse`,
    BLOB_STORAGE_ACCOUNT_URL: `${origin('azurite')}/klickerdev`,
    NEXT_PUBLIC_AVATAR_BASE_PATH: `${origin('azurite')}/klickerdev/avatars`,
    NEXT_PUBLIC_IMAGE_BASE_PATH: `${origin('azurite')}/klickerdev/images`,
    NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY: 'disabled',
  }
  for (const name of ['pwa', 'auth', 'manage', 'control', 'chat', 'lti']) {
    settings[`NEXT_PUBLIC_${name.toUpperCase()}_URL`] = origin(name)
  }
  const frontends = {}
  for (const [target, app] of Object.entries(PREVIEW_DEPLOYMENT_APPS)) {
    const keys = [...requiredDeploymentKeys(app)].sort()
    const values = Object.fromEntries(keys.map((key) => [key, settings[key]]))
    parseDeploymentBuildEnv(JSON.stringify(values), app)
    frontends[target] = values
  }
  return { origins, frontends, origin }
}

// Emit the resolve-only protocol. Changing the cookie zone invalidates the
// compiled browser origins even when the application revision is identical.
export function railwayRequest({ revision, generation, zone }) {
  if (
    !/^[0-9a-f]{24}$/.test(generation) ||
    !/^[0-9a-f]{40}$/.test(revision) ||
    typeof zone !== 'string' ||
    zone.length > 210 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(zone)
  ) {
    throw new Error(
      'Expected a commit, generation and dedicated Railway DNS zone'
    )
  }
  const { frontends } = publicSettings(`${generation}.${zone}`)
  const targets = [
    ...new Set(
      Object.values(resources)
        .map((r) => r.imageTarget)
        .filter(Boolean)
    ),
  ]
    .sort()
    .map((target) => ({
      target,
      configuration: frontends[target]
        ? {
            KLICKER_DEPLOYMENT_BUILD_ENV_JSON: JSON.stringify(
              frontends[target]
            ),
          }
        : {},
    }))
  const request = { revision, platform: 'linux/amd64', targets }
  const envelope = {
    action: 'resolve',
    request,
    correlation: digest(request),
    producer: {
      repository: REPOSITORY,
      workflow: WORKFLOW_PATH,
      controlRevision: revision,
    },
    missing: [],
    pinnedImages: Object.values(resources)
      .map((r) => r.image)
      .filter(Boolean),
  }
  parseEnvelope(JSON.stringify(envelope))
  return envelope
}

// Only consume the trusted resolver's successful result. It owns provenance,
// the raw scan decision and inspection of the published registry manifests.
function imagesFor(envelope, resolution) {
  const { targets, revision, platform } = envelope.request
  if (
    resolution?.pending ||
    resolution?.error ||
    !Array.isArray(resolution?.receipts) ||
    resolution.receipts.length !== targets.length
  )
    throw new Error('Incomplete image admission')
  const images = {}
  for (const { target, configurationDigest } of expectedPhysicalTargets(
    targets
  ).values()) {
    const matches = resolution.receipts.filter(
      (receipt) => receipt.target === target.id
    )
    if (
      matches.length !== 1 ||
      !/^[1-9]\d*$/.test(matches[0].runId) ||
      !Number.isSafeInteger(matches[0].attempt) ||
      matches[0].attempt < 1
    )
      throw new Error(`Ambiguous image admission for ${target.id}`)
    const [receipt] = matches
    images[target.id] = validatePublicReceipt(receipt, {
      revision,
      platform,
      configurationDigest,
      controlRevision: revision,
      target: target.id,
      runId: receipt.runId,
      attempt: receipt.attempt,
      imageRepository: `ghcr.io/${REPOSITORY}/${target.image}`,
    }).image
  }
  return images
}

// A non-string value is an installation binding, never a literal Railway
// variable. Resolve only for this generation and only for the named service.
const secret = (binding) => ({ binding })
function serviceVariables(domain, generation) {
  const { origins, frontends, origin } = publicSettings(domain)
  const variables = {}
  function add(names, values) {
    for (const name of names)
      variables[name] = { ...variables[name], ...values }
  }
  const appSecret = secret('app-secret')
  const appDatabase = secret('app-database-url')
  const blobAccess = {
    BLOB_STORAGE_INTERNAL_ACCOUNT_URL: blob,
    BLOB_STORAGE_ACCOUNT_NAME: 'klickerdev',
    BLOB_STORAGE_ACCESS_KEY: secret('blob-key'),
  }
  add(['db-bootstrap'], {
    KLICKER_PREVIEW_DISPOSABLE: '1',
    DRY_RUN: 'false',
    KLICKER_PREVIEW_POSTGRES_HOST: privateHost('postgres'),
    KLICKER_PREVIEW_BOOTSTRAP_DATABASE_URL: secret('postgres-admin-url'),
    KLICKER_PREVIEW_APP_PASSWORD: secret('app-password'),
  })
  add(['hatchet-init'], {
    PGHOST: privateHost('hatchet-db'),
    PGPORT: '5432',
    PGDATABASE: 'hatchet',
    PGUSER: secret('hatchet-admin-user'),
    PGPASSWORD: secret('hatchet-admin-password'),
    PGSSLMODE: 'require',
    PGCONNECT_TIMEOUT: '3',
    RUNTIME_PASSWORD: secret('hatchet-password'),
  })
  add(['hatchet'], {
    PASSWORD: secret('hatchet-password'),
    DB_HOST: privateHost('hatchet-db'),
    DB_PORT: '5432',
    SERVER_GRPC_BIND_ADDRESS: '0.0.0.0',
    SERVER_GRPC_PORT: '7077',
    SERVER_GRPC_INSECURE: 't',
    SERVER_GRPC_BROADCAST_ADDRESS: 'hatchet.railway.internal:7077',
    SERVER_URL: 'http://hatchet.railway.internal:8888',
    SERVER_DEFAULT_ENGINE_VERSION: 'V1',
    SERVER_AUTH_COOKIE_DOMAIN: 'localhost',
    SERVER_AUTH_COOKIE_INSECURE: 't',
    SERVER_AUTH_SET_EMAIL_VERIFIED: 't',
  })
  add(['azurite'], {
    AZURITE_ACCOUNT_NAME: 'klickerdev',
    AZURITE_ACCOUNT_KEY: secret('blob-key'),
  })
  add(['fixtures', 'local-mcp'], {
    KLICKER_PREVIEW_MCP_HOST: privateHost('local-mcp'),
    LOCAL_MCP_TRANSPORT_TOKEN: secret('mcp-token'),
  })
  add(['fixtures'], {
    ...blobAccess,
    KLICKER_PREVIEW_DISPOSABLE: '1',
    DRY_RUN: 'false',
    NODE_ENV: 'development',
    KLICKER_PREVIEW_GENERATION: generation,
    KLICKER_PREVIEW_DOMAIN: domain,
    KLICKER_PREVIEW_BLOB_HOST: privateHost('azurite'),
    DATABASE_URL: appDatabase,
    APP_SECRET: appSecret,
    KLICKER_PREVIEW_PWA_ORIGIN: origin('pwa'),
    KLICKER_PREVIEW_MANAGE_ORIGIN: origin('manage'),
    KLICKER_PREVIEW_CHAT_ORIGIN: origin('chat'),
  })
  add(
    [
      'api',
      'auth',
      'pwa',
      'manage',
      'control',
      'chat',
      'lti',
      'response-api',
      'mcp-lecturer',
      'mcp-student',
    ],
    origins
  )
  add(
    [
      'api',
      'auth',
      'pwa',
      'manage',
      'control',
      'chat',
      'lti',
      'response-api',
      'mcp-lecturer',
      'mcp-student',
      'worker-general',
      'worker-response',
      'olat-api',
    ],
    {
      APP_SECRET: appSecret,
      COOKIE_DOMAIN: domain,
      NODE_ENV: 'production',
    }
  )
  add(
    ['auth', 'api', 'pwa', 'chat', 'lti', 'response-api', 'worker-response'],
    { KLICKER_COOKIE_NAMESPACE: generation }
  )
  add(
    [
      'api',
      'auth',
      'chat',
      'olat-api',
      'mcp-lecturer',
      'worker-general',
      'worker-response',
    ],
    { DATABASE_URL: appDatabase }
  )
  const workers = ['api', 'worker-general', 'worker-response', 'response-api']
  add(workers, {
    HATCHET_CLIENT_TOKEN: secret('hatchet-token'),
    HATCHET_API_URL: 'http://hatchet.railway.internal:8888',
    HATCHET_CLIENT_HOST_PORT: 'hatchet.railway.internal:7077',
    HATCHET_CLIENT_TLS_STRATEGY: 'none',
  })
  for (const [key, id] of [
    ['REDIS', 'redis-exec'],
    ['REDIS_CACHE', 'redis-cache'],
    ['REDIS_ASSESSMENT', 'redis-assessment'],
  ]) {
    add(workers, {
      [`${key}_HOST`]: privateHost(id),
      [`${key}_PORT`]: '6379',
      [`${key}_PASS`]: secret(`${id}-password`),
      [`${key}_TLS`]: '1',
    })
  }
  add(['api'], {
    ...blobAccess,
    CRON_TOKEN: secret('cron-token'),
    BLOB_STORAGE_ACCOUNT_URL: `${origin('azurite')}/klickerdev`,
  })
  add(['api', 'worker-general'], {
    EMAIL_HOST: privateHost('mailhog'),
    EMAIL_PORT: '1025',
    EMAIL_FROM: 'noreply@klicker.test',
  })
  add(['worker-general'], {
    KB_INGESTION_WORKER_DISABLED: 'true',
    KB_GRAPH_DISABLED: 'true',
  })
  add(['response-api'], { PORT: '7078', CORS_ALLOWED_ORIGINS: origin('pwa') })
  add(['olat-api'], { OLAT_API_KEY: secret('olat-key') })
  add(['oidc'], { SERVER_PORT: '8080' })
  add(['lti'], {
    LTI_PORT: '4000',
    LTI_DB_HOST: privateHost('postgres'),
    LTI_DB_PORT: '5432',
    LTI_DB_NAME: 'klicker_test',
    LTI_DB_USER: 'klicker_test',
    LTI_DB_PASS: secret('app-password'),
    LTI_ENCRYPTION_KEY: secret('lti-key'),
    LTI_URL: origin('oidc'),
    LTI_NAME: 'Klicker synthetic preview',
    LTI_CLIENT_ID: 'klicker-preview',
    LTI_AUTH_ENDPOINT: `${origin('oidc')}/default/authorize`,
    LTI_TOKEN_ENDPOINT: `${origin('oidc')}/default/token`,
    LTI_KEYS_ENDPOINT: `${origin('oidc')}/default/jwks`,
  })
  for (const [id, values] of Object.entries(frontends))
    add([id], { ...values, HOSTNAME: '0.0.0.0', PORT: '3000' })
  add(['auth'], {
    AUTH_SECURE_COOKIES: 'true',
    AUTH_TRUST_HOST: 'true',
    EDUID_FETCH_USERINFO: 'false',
  })
  add(['chat', 'local-mcp'], {
    DOC_QUERY_SCOPE_KID: generation,
    DOC_QUERY_SCOPE_ISSUER: 'klicker-preview-chat',
    DOC_QUERY_SCOPE_AUDIENCE: 'klicker-preview-doc-query',
  })
  add(['local-mcp'], {
    LOCAL_MCP_GENERATION: generation,
    KLICKER_PREVIEW_SCOPE_PUBLIC_KEY: secret('scope-public-key'),
    LOCAL_MCP_FIXTURE_FILE: '/app/deploy/preview/mcp-fixture.json',
  })
  add(['chat'], {
    KLICKER_PREVIEW_SCOPE_PRIVATE_KEY: secret('scope-private-key'),
    APP_CHAT_GUEST_SECRET: secret('chat-guest-secret'),
    OPENAI_BASE_URL: 'http://litellm.railway.internal:4000/v1',
    OPENAI_API_KEY: secret('litellm-key'),
    CHAT_PRIMARY_MODEL_ID: 'auto',
    ALLOWED_FRAME_ANCESTORS: "'self'",
    MCP_STUDENT_URL: 'http://mcp-student.railway.internal:7080/mcp',
    MCP_LECTURER_URL: 'http://mcp-lecturer.railway.internal:7081/mcp',
  })
  add(['mcp-student'], {
    MCP_STUDENT_HOST: '0.0.0.0',
    MCP_STUDENT_PORT: '7080',
    MCP_STUDENT_GRAPHQL_ENDPOINT: api,
  })
  add(['mcp-lecturer'], {
    MCP_LECTURER_HOST: '0.0.0.0',
    MCP_LECTURER_PORT: '7081',
  })
  add(['litellm'], {
    LITELLM_MASTER_KEY: secret('litellm-key'),
    UPSTREAM_OPENAI_BASE_URL: 'https://openrouter.ai/api/v1',
    UPSTREAM_OPENAI_API_KEY: secret('openrouter'),
  })
  return variables
}

// Railway image services accept a single exec-form startCommand. Keep the
// reviewed multi-line SQL and shell programs intact through argument splitting.
function startCommand(command) {
  if (!command) return undefined
  const [shell, flag, script] = command
  if (flag === '-c') {
    const encoded = Buffer.from(script).toString('base64')
    return `${shell} -c "echo ${encoded} | base64 -d | ${shell}"`
  }
  if (!command.every((arg) => /^[\w./-]+$/.test(arg)))
    throw new Error('Unsafe start argument')
  return command.join(' ')
}

function privateServices(variables, images) {
  const services = {}
  const routes = {}
  for (const [name, resource] of Object.entries(resources)) {
    if (resource.kind === 'volume') continue
    const dependsOn = resource.dependsOn ?? []
    if (['postgres', 'redis'].includes(resource.kind)) {
      services[name] = {
        kind: resource.kind,
        dependsOn,
        tls: true,
        host: privateHost(name),
        ...(resource.kind === 'postgres'
          ? {
              major: 17,
              database: name === 'postgres' ? 'klicker_bootstrap' : 'hatchet',
            }
          : { major: 7 }),
      }
      continue
    }
    for (const port of resource.ports ?? []) {
      if (port.public) routes[name] = port.port
    }
    const image = resource.imageTarget
      ? images[resource.imageTarget]
      : resource.image
    if (!image || !['service', 'job'].includes(resource.kind))
      throw new Error(`Unbound Railway service ${name}`)
    services[name] = {
      kind: resource.kind,
      dependsOn,
      source: { image },
      variables: variables[name] ?? {},
      deploy: {
        restartPolicyType: 'NEVER',
        startCommand: startCommand(resource.command),
      },
      ...(name === 'hatchet'
        ? { volume: { name: 'hatchet-config', mountPath: '/config' } }
        : {}),
    }
  }
  if (
    Object.keys(routes).length !== Object.keys(ROUTES).length ||
    Object.entries(ROUTES).some(([name, port]) => routes[name] !== port)
  ) {
    throw new Error('Gateway routes differ from the preview manifest')
  }
  return services
}

export function railwayPlan(input, resolution, now = Date.now()) {
  const envelope = railwayRequest(input)
  const images = imagesFor(envelope, resolution)
  const { generation, revision, zone, cutoff } = input
  const domain = `${generation}.${zone}`
  const end = typeof cutoff === 'string' ? Date.parse(cutoff) : NaN
  const utc = Number.isFinite(end) ? new Date(end).toISOString() : ''
  if (!utc || (cutoff !== utc && cutoff !== utc.replace('.000Z', 'Z'))) {
    throw new Error('Expected a UTC cutoff')
  }
  const expires = Math.min(now + 2 * 60 * 60_000, end)
  if (!Number.isFinite(expires) || expires - now < 60 * 60_000)
    throw new Error('Insufficient preview window')
  const expiresAt = new Date(expires).toISOString()
  const services = privateServices(serviceVariables(domain, generation), images)
  const gateway = {
    source: { image: images.fixtures },
    domain: `*.${domain}`,
    targetPort: 8080,
    deploy: {
      startCommand: 'node /app/deploy/preview/railway-gateway.mjs',
      restartPolicyType: 'NEVER',
    },
    variables: {
      PORT: '8080',
      KLICKER_PREVIEW_DOMAIN: domain,
      KLICKER_PREVIEW_GENERATION: generation,
      KLICKER_PREVIEW_EXPIRES_AT: expiresAt,
      KLICKER_PREVIEW_GATEWAY_MODE: 'canary',
    },
  }
  return {
    environment: {
      name: `klicker-${generation}`,
      ephemeral: true,
      skipInitialDeploys: true,
    },
    generation,
    revision,
    expiresAt,
    cleanupAt: new Date(expires - 180_000).toISOString(),
    services,
    gateway,
    healthUrl: `https://api.${domain}/healthz?previewAccessCheck=${generation}`,
  }
}

// The CLI is deliberately offline. It has no provider transport or apply mode.
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const [action, revision, generation, zone, cutoff, ...extra] =
    process.argv.slice(2)
  const input = { revision, generation, zone, cutoff }
  if (
    extra.length ||
    !['request', 'render'].includes(action) ||
    Boolean(cutoff) !== (action === 'render')
  ) {
    throw new Error(
      'Expected request REVISION GENERATION ZONE or render REVISION GENERATION ZONE CUTOFF'
    )
  }
  const output =
    action === 'request'
      ? railwayRequest(input)
      : railwayPlan(input, JSON.parse(readFileSync(0, 'utf8')))
  console.log(JSON.stringify(output))
}
