/**
 * External clients authenticate with access tokens from the Klicker
 * authorization server in apps/auth. Off unless both the issuer and this
 * server's resource identifier are set.
 */
export type OAuthResourceSettings = {
  issuer: string
  jwksUrl: string
  resource: string
}

/**
 * A second listener for external clients. It accepts only access tokens from
 * the authorization server, so an ingress that points at it can never expose
 * the internal address, which also takes the Manage assistant's HS256 tokens.
 */
export type PublicEndpointSettings = {
  endpoint: `/${string}`
  port: number
}

export type RuntimeSettings = {
  host: string
  jwtIssuer: string
  jwtSecret: string
  mcpEndpoint: `/${string}`
  oauth?: OAuthResourceSettings
  port: number
  publicEndpoint?: PublicEndpointSettings
}

function intFromEnv(
  env: NodeJS.ProcessEnv,
  key: string,
  fallback: number
): number {
  const value = env[key]
  if (!value) return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function endpointPath(value: string | undefined): `/${string}` {
  if (!value) return '/mcp'
  return value.startsWith('/') ? (value as `/${string}`) : `/${value}`
}

function httpsUrl(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]
  if (!value || !URL.canParse(value)) {
    throw new Error(`${key} must be an absolute URL`)
  }
  const url = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error(`${key} must use https`)
  }
  return value.replace(/\/+$/, '')
}

// Inside the cluster the keys are fetched from the auth service by its bare
// service name, over the same network the lecturers' requests already use.
function jwksUrl(env: NodeJS.ProcessEnv, issuer: string): string {
  const value = env.MCP_LECTURER_OAUTH_JWKS_URL
  if (!value) return `${issuer}/jwks`
  if (URL.canParse(value)) {
    const { hostname, protocol } = new URL(value)
    if (protocol === 'http:' && /^[a-z0-9-]+$/.test(hostname)) return value
  }
  return httpsUrl(env, 'MCP_LECTURER_OAUTH_JWKS_URL')
}

function publicEndpointSettings(
  env: NodeJS.ProcessEnv,
  oauth: OAuthResourceSettings | undefined
): PublicEndpointSettings | undefined {
  if (!env.MCP_LECTURER_PUBLIC_PORT) return undefined
  if (!oauth) {
    throw new Error(
      'MCP_LECTURER_PUBLIC_PORT needs MCP_LECTURER_OAUTH_ISSUER and MCP_LECTURER_OAUTH_RESOURCE'
    )
  }
  const port = Number(env.MCP_LECTURER_PUBLIC_PORT)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('MCP_LECTURER_PUBLIC_PORT must be a port number')
  }
  const { hash, pathname, search } = new URL(oauth.resource)
  if (pathname === '/' || search || hash) {
    throw new Error(
      'MCP_LECTURER_OAUTH_RESOURCE must have a path and no query or fragment'
    )
  }
  return { endpoint: pathname as `/${string}`, port }
}

function oauthSettings(
  env: NodeJS.ProcessEnv
): OAuthResourceSettings | undefined {
  if (!env.MCP_LECTURER_OAUTH_ISSUER && !env.MCP_LECTURER_OAUTH_RESOURCE) {
    return undefined
  }
  const issuer = httpsUrl(env, 'MCP_LECTURER_OAUTH_ISSUER')
  return {
    issuer,
    jwksUrl: jwksUrl(env, issuer),
    resource: httpsUrl(env, 'MCP_LECTURER_OAUTH_RESOURCE'),
  }
}

export function getRuntimeSettings(
  env: NodeJS.ProcessEnv = process.env
): RuntimeSettings {
  const jwtSecret = env.MCP_LECTURER_JWT_SECRET ?? env.APP_SECRET
  if (!jwtSecret) {
    throw new Error('APP_SECRET or MCP_LECTURER_JWT_SECRET is required')
  }

  const jwtIssuer = env.APP_ORIGIN_AUTH
  if (!jwtIssuer) {
    throw new Error('APP_ORIGIN_AUTH is required')
  }

  const oauth = oauthSettings(env)
  const publicEndpoint = publicEndpointSettings(env, oauth)

  return {
    host: env.MCP_LECTURER_HOST ?? '0.0.0.0',
    jwtIssuer,
    jwtSecret,
    mcpEndpoint: endpointPath(env.MCP_LECTURER_PATH),
    ...(oauth ? { oauth } : {}),
    port: intFromEnv(env, 'MCP_LECTURER_PORT', 7081),
    ...(publicEndpoint ? { publicEndpoint } : {}),
  }
}
