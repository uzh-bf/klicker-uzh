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

export type RuntimeSettings = {
  host: string
  jwtIssuer: string
  jwtSecret: string
  mcpEndpoint: `/${string}`
  oauth?: OAuthResourceSettings
  port: number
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

function oauthSettings(
  env: NodeJS.ProcessEnv
): OAuthResourceSettings | undefined {
  if (!env.MCP_LECTURER_OAUTH_ISSUER && !env.MCP_LECTURER_OAUTH_RESOURCE) {
    return undefined
  }
  const issuer = httpsUrl(env, 'MCP_LECTURER_OAUTH_ISSUER')
  return {
    issuer,
    jwksUrl: env.MCP_LECTURER_OAUTH_JWKS_URL
      ? httpsUrl(env, 'MCP_LECTURER_OAUTH_JWKS_URL')
      : `${issuer}/jwks`,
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

  return {
    host: env.MCP_LECTURER_HOST ?? '0.0.0.0',
    jwtIssuer,
    jwtSecret,
    mcpEndpoint: endpointPath(env.MCP_LECTURER_PATH),
    ...(oauth ? { oauth } : {}),
    port: intFromEnv(env, 'MCP_LECTURER_PORT', 7081),
  }
}
