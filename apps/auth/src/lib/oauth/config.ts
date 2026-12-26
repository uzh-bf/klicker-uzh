// Configuration of the OAuth 2.1 authorization server that issues tokens for
// the lecturer MCP server. Every URL comes from configuration, never from the
// request Host header, because the public hostname behind the gateway and
// WAF differs from the one inside the cluster.

import type { JWK } from 'oidc-provider'

// Path the provider routes are served under in this app
// (src/pages/api/oauth/[...oidc].ts). The issuer URL must end in it.
export const OAUTH_MOUNT_PATH = '/api/oauth'

export interface StaticClient {
  clientId: string
  clientName: string
  clientSecret: string
  redirectUris: string[]
  authMethod: 'client_secret_basic' | 'client_secret_post'
}

export interface OAuthServerConfig {
  // Issuer URL, also the mount point of the provider routes in this app.
  issuer: string
  // Canonical URL of the lecturer MCP server, the only resource tokens are
  // issued for (RFC 8707).
  mcpResource: string
  // Private ES256 key that signs MCP access tokens; its public half is
  // served on the JWKS endpoint.
  signingKey: JWK
  // Keys that sign the provider's own cookies; the first one signs.
  cookieKeys: string[]
  // Hosts whose Client ID Metadata Documents are accepted. Empty means that no
  // external client can connect.
  clientMetadataHosts: string[]
  // Clients registered by hand, for software that cannot identify itself with
  // a metadata document, such as an MCP gateway.
  staticClients: StaticClient[]
  // Confidential client the lecturer MCP server uses for token exchange.
  exchangeClient: { clientId: string; clientSecret: string }
  // Confidential client the Manage assistant (apps/chat) uses to exchange a
  // lecturer session for an MCP access token; absent when not configured.
  assistantClient?: { clientId: string; clientSecret: string }
  // Secret and issuer of the backend session tokens that token exchange
  // mints, matching the contract the backend verifies.
  backendTokenSecret: string
  backendTokenIssuer: string
}

export class OAuthServerConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OAuthServerConfigError'
  }
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim()
  if (!value) {
    throw new OAuthServerConfigError(`${name} is not set`)
  }
  return value
}

function httpsUrl(env: NodeJS.ProcessEnv, name: string): string {
  const value = required(env, name)
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new OAuthServerConfigError(`${name} is not a URL`)
  }
  const isLocalhost =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
  if (parsed.protocol !== 'https:' && !isLocalhost) {
    throw new OAuthServerConfigError(`${name} must use https`)
  }
  if (parsed.search || parsed.hash) {
    throw new OAuthServerConfigError(`${name} must not carry a query or hash`)
  }
  return parsed.href.replace(/\/$/, '')
}

// A comma-separated list of exact host names, without wildcards.
function hostList(env: NodeJS.ProcessEnv, name: string): string[] {
  const hosts = (env[name] ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean)
  for (const host of hosts) {
    if (!/^[a-z0-9.-]+(:\d+)?$/.test(host)) {
      throw new OAuthServerConfigError(`${name} must list host names only`)
    }
  }
  return hosts
}

function isStaticClientRedirect(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  const { hash, hostname, protocol } = new URL(value)
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1'
  return (
    !hash && (protocol === 'https:' || (protocol === 'http:' && isLocalhost))
  )
}

// OAUTH_STATIC_CLIENTS is a JSON array of client metadata with the field names
// of RFC 7591. Errors name the entry, never its content, which holds a secret.
function staticClients(
  env: NodeJS.ProcessEnv,
  reservedIds: string[]
): StaticClient[] {
  const name = 'OAUTH_STATIC_CLIENTS'
  const value = env[name]?.trim()
  if (!value) return []

  let entries: unknown
  try {
    entries = JSON.parse(value)
  } catch {
    throw new OAuthServerConfigError(`${name} is not valid JSON`)
  }
  if (!Array.isArray(entries)) {
    throw new OAuthServerConfigError(`${name} must be a JSON array`)
  }

  const usedIds = new Set(reservedIds)
  return entries.map((entry: Record<string, unknown> | null, index) => {
    const fail = (reason: string) =>
      new OAuthServerConfigError(`${name}[${index}]: ${reason}`)
    const {
      client_id: clientId,
      client_name: clientName,
      client_secret: clientSecret,
      redirect_uris: redirectUris,
      token_endpoint_auth_method: authMethod = 'client_secret_basic',
    } = entry ?? {}

    // A URL as id would be indistinguishable from a metadata document.
    if (typeof clientId !== 'string' || !/^[\w.-]+$/.test(clientId)) {
      throw fail('client_id must consist of letters, digits, ".", "_" and "-"')
    }
    if (usedIds.has(clientId)) throw fail('client_id is already in use')
    usedIds.add(clientId)
    if (typeof clientName !== 'string' || !clientName.trim()) {
      throw fail('client_name is missing')
    }
    if (typeof clientSecret !== 'string' || clientSecret.length < 32) {
      throw fail('client_secret needs at least 32 characters')
    }
    if (
      !Array.isArray(redirectUris) ||
      redirectUris.length === 0 ||
      !redirectUris.every(isStaticClientRedirect)
    ) {
      throw fail('redirect_uris must list https URLs without a fragment')
    }
    if (
      authMethod !== 'client_secret_basic' &&
      authMethod !== 'client_secret_post'
    ) {
      throw fail('token_endpoint_auth_method is not supported')
    }
    return { authMethod, clientId, clientName, clientSecret, redirectUris }
  })
}

/** Whether the client is identified by a document on an accepted host. */
export function isAllowedClient(
  config: Pick<OAuthServerConfig, 'clientMetadataHosts'>,
  clientId: string
): boolean {
  return (
    URL.canParse(clientId) &&
    config.clientMetadataHosts.includes(new URL(clientId).host)
  )
}

/**
 * Reads the authorization server configuration. Returns null while
 * OAUTH_SERVER_ENABLED is not "true", so an environment without the
 * configuration serves no OAuth routes at all. Throws on an enabled but
 * incomplete configuration, so a half-configured server fails loudly.
 */
export function readOAuthServerConfig(
  env: NodeJS.ProcessEnv = process.env
): OAuthServerConfig | null {
  if (env.OAUTH_SERVER_ENABLED !== 'true') return null

  let signingKey: JWK
  try {
    signingKey = JSON.parse(required(env, 'OAUTH_SIGNING_JWK')) as JWK
  } catch (error) {
    if (error instanceof OAuthServerConfigError) throw error
    throw new OAuthServerConfigError('OAUTH_SIGNING_JWK is not valid JSON')
  }
  if (
    signingKey.kty !== 'EC' ||
    signingKey.crv !== 'P-256' ||
    typeof signingKey.d !== 'string' ||
    typeof signingKey.kid !== 'string'
  ) {
    throw new OAuthServerConfigError(
      'OAUTH_SIGNING_JWK must be a private P-256 key with a kid'
    )
  }

  const cookieKeys = required(env, 'OAUTH_COOKIE_KEYS')
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean)
  if (cookieKeys.some((key) => key.length < 32)) {
    throw new OAuthServerConfigError(
      'each OAUTH_COOKIE_KEYS entry needs at least 32 characters'
    )
  }

  const clientSecret = required(env, 'OAUTH_MCP_LECTURER_CLIENT_SECRET')
  if (clientSecret.length < 32) {
    throw new OAuthServerConfigError(
      'OAUTH_MCP_LECTURER_CLIENT_SECRET needs at least 32 characters'
    )
  }

  const exchangeClientId =
    env.OAUTH_MCP_LECTURER_CLIENT_ID?.trim() || 'mcp-lecturer'

  let assistantClient: OAuthServerConfig['assistantClient']
  const assistantSecret = env.OAUTH_MANAGE_ASSISTANT_CLIENT_SECRET?.trim()
  if (assistantSecret) {
    if (assistantSecret.length < 32) {
      throw new OAuthServerConfigError(
        'OAUTH_MANAGE_ASSISTANT_CLIENT_SECRET needs at least 32 characters'
      )
    }
    const assistantClientId =
      env.OAUTH_MANAGE_ASSISTANT_CLIENT_ID?.trim() || 'manage-assistant'
    if (assistantClientId === exchangeClientId) {
      throw new OAuthServerConfigError(
        'the Manage assistant and the lecturer MCP server need distinct client ids'
      )
    }
    assistantClient = {
      clientId: assistantClientId,
      clientSecret: assistantSecret,
    }
  }

  const issuer = httpsUrl(env, 'OAUTH_ISSUER')
  if (new URL(issuer).pathname !== OAUTH_MOUNT_PATH) {
    throw new OAuthServerConfigError(
      `OAUTH_ISSUER must end in ${OAUTH_MOUNT_PATH}`
    )
  }

  return {
    issuer,
    mcpResource: httpsUrl(env, 'OAUTH_MCP_LECTURER_RESOURCE'),
    signingKey: { ...signingKey, alg: 'ES256', use: 'sig' },
    cookieKeys,
    clientMetadataHosts: hostList(env, 'OAUTH_CLIENT_METADATA_HOSTS'),
    staticClients: staticClients(env, [
      exchangeClientId,
      ...(assistantClient ? [assistantClient.clientId] : []),
    ]),
    exchangeClient: { clientId: exchangeClientId, clientSecret },
    ...(assistantClient ? { assistantClient } : {}),
    backendTokenSecret: required(env, 'APP_SECRET'),
    backendTokenIssuer: required(env, 'APP_ORIGIN_AUTH'),
  }
}
