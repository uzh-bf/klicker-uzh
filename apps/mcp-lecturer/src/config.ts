import type { PublicEndpointSettings } from './oauth.js'

export type RuntimeSettings = {
  host: string
  jwtIssuer: string
  jwtSecret: string
  mcpEndpoint: `/${string}`
  port: number
  // Null keeps the server internal, reachable with chat-minted tokens only.
  publicEndpoint: PublicEndpointSettings | null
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

function publicEndpointSettings(
  env: NodeJS.ProcessEnv,
  authOrigin: string
): PublicEndpointSettings | null {
  const publicUrl = env.MCP_LECTURER_PUBLIC_URL
  if (!publicUrl) return null

  const { hash, pathname, search } = new URL(publicUrl)
  if (hash || search || pathname === '/') {
    throw new Error(
      'MCP_LECTURER_PUBLIC_URL must have a path and no query or fragment'
    )
  }

  const issuer = new URL(authOrigin).origin
  return {
    endpoint: pathname as `/${string}`,
    issuer,
    jwksUrl: env.MCP_LECTURER_OAUTH_JWKS_URL || `${issuer}/oauth/jwks`,
    port: intFromEnv(env, 'MCP_LECTURER_PUBLIC_PORT', 7082),
    resource: publicUrl,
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

  return {
    host: env.MCP_LECTURER_HOST ?? '0.0.0.0',
    jwtIssuer,
    jwtSecret,
    mcpEndpoint: endpointPath(env.MCP_LECTURER_PATH),
    port: intFromEnv(env, 'MCP_LECTURER_PORT', 7081),
    publicEndpoint: publicEndpointSettings(env, jwtIssuer),
  }
}
