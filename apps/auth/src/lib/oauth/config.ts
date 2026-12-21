// Runtime configuration of the OAuth authorization server.
//
// The server exists to let external MCP clients act for a lecturer. It stays
// off (every route answers 404) until both a protected resource and a signing
// key are configured, so a deployment opts in explicitly.

import type { ClientMetadata, JWKS } from 'oidc-provider'

// Scopes a client may request per protected resource. `manage:draft` is
// deliberately absent: draft proposals can only be confirmed inside the Manage
// assistant, so the scope would be useless to an external client.
export const LECTURER_RESOURCE_SCOPES = ['manage:read'] as const

export type OAuthServerConfig = {
  issuer: string
  cookieSecret: string
  jwks: JWKS
  lecturerResource: string
  // Hosts whose Client ID Metadata Documents are accepted; '*' accepts any.
  clientMetadataHosts: string[]
  staticClients: ClientMetadata[]
}

function parseJson(name: string, value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    // The value can hold key material, so it never reaches the message.
    throw new Error(`${name} is not valid JSON`)
  }
}

export function getOAuthServerConfig(
  env: NodeJS.ProcessEnv = process.env
): OAuthServerConfig | null {
  const lecturerResource = env.MCP_LECTURER_PUBLIC_URL
  const signingKeys = env.OAUTH_SIGNING_JWKS
  if (!lecturerResource || !signingKeys) return null

  const issuer = env.APP_ORIGIN_AUTH
  const cookieSecret = env.APP_SECRET
  if (!issuer || !cookieSecret) {
    throw new Error('APP_ORIGIN_AUTH and APP_SECRET are required')
  }

  const jwks = parseJson('OAUTH_SIGNING_JWKS', signingKeys) as JWKS
  if (!Array.isArray(jwks?.keys) || jwks.keys.length === 0) {
    throw new Error('OAUTH_SIGNING_JWKS must contain at least one key')
  }

  const staticClients = env.OAUTH_STATIC_CLIENTS
    ? parseJson('OAUTH_STATIC_CLIENTS', env.OAUTH_STATIC_CLIENTS)
    : []
  if (!Array.isArray(staticClients)) {
    throw new Error('OAUTH_STATIC_CLIENTS must be a JSON array')
  }

  return {
    issuer: new URL(issuer).origin,
    cookieSecret,
    jwks,
    lecturerResource,
    clientMetadataHosts: (env.OAUTH_CLIENT_METADATA_HOSTS ?? '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
    staticClients: staticClients as ClientMetadata[],
  }
}

export function isClientMetadataHostAllowed(
  clientId: string,
  allowedHosts: string[]
): boolean {
  if (allowedHosts.includes('*')) return true
  return (
    URL.canParse(clientId) &&
    allowedHosts.includes(new URL(clientId).host.toLowerCase())
  )
}
