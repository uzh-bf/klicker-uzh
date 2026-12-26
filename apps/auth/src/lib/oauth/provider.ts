// The OAuth 2.1 authorization server for the lecturer MCP server, built on
// oidc-provider. It issues ES256 JWT access tokens for exactly one resource,
// the lecturer MCP server, requires PKCE, identifies public clients through
// Client ID Metadata Documents, and exchanges MCP tokens for restricted
// backend tokens. Lecturers sign in through the existing lecturer login of
// this app and confirm each client on a consent page.

import { prisma } from '@klicker-uzh/prisma'
import Provider, {
  type Configuration,
  errors,
  type KoaContextWithOIDC,
} from 'oidc-provider'
import { createPrismaAdapterClass } from './adapter'
import { writeAuditLog } from './auditLog'
import { isAllowedClient, type OAuthServerConfig } from './config'
import { INTERACTION_PATH } from './interactionPath'
import { MCP_SCOPES } from './scopes'
import {
  createTokenExchangeHandler,
  type ExchangeAccount,
  TOKEN_EXCHANGE_GRANT,
  TOKEN_EXCHANGE_PARAMS,
} from './tokenExchange'

// MCP access tokens are short-lived bearer tokens that a client renews with
// its refresh token.
export const MCP_ACCESS_TOKEN_TTL_SECONDS = 15 * 60

// How long a lecturer's approval of a client lasts. Refreshing does not extend
// it: every refresh needs the grant, which expires this long after the consent.
export const MCP_GRANT_TTL_SECONDS = 30 * 24 * 60 * 60

export interface OAuthProviderDeps {
  findAccount: (id: string) => Promise<ExchangeAccount | null>
  adapter?: Configuration['adapter']
  // Fetches a Client ID Metadata Document; tests replace the network.
  fetchClientMetadata?: typeof fetch
}

export async function findLecturerAccount(
  id: string
): Promise<ExchangeAccount | null> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true },
  })
  if (!user || (user.role !== 'USER' && user.role !== 'ADMIN')) return null
  return user
}

export function createOAuthProvider(
  config: OAuthServerConfig,
  deps: OAuthProviderDeps
): Provider {
  const configuration: Configuration = {
    adapter: deps.adapter ?? createPrismaAdapterClass(prisma),
    clients: [
      {
        client_id: config.exchangeClient.clientId,
        client_secret: config.exchangeClient.clientSecret,
        grant_types: [TOKEN_EXCHANGE_GRANT],
        response_types: [],
        redirect_uris: [],
        token_endpoint_auth_method: 'client_secret_basic',
      },
      ...(config.assistantClient
        ? [
            {
              client_id: config.assistantClient.clientId,
              client_secret: config.assistantClient.clientSecret,
              grant_types: [TOKEN_EXCHANGE_GRANT],
              response_types: [],
              redirect_uris: [],
              token_endpoint_auth_method: 'client_secret_basic' as const,
            },
          ]
        : []),
      ...config.staticClients.map((client) => ({
        client_id: client.clientId,
        client_name: client.clientName,
        client_secret: client.clientSecret,
        redirect_uris: client.redirectUris,
        token_endpoint_auth_method: client.authMethod,
      })),
    ],
    jwks: { keys: [config.signingKey] },
    cookies: { keys: config.cookieKeys },
    // The MCP scopes belong to the MCP resource (getResourceServerInfo
    // below), not to this server.
    scopes: [],
    // No OpenID Connect identity claims: clients get access to the MCP
    // resource, not an identity token about the lecturer.
    claims: {},
    responseTypes: ['code'],
    pkce: { required: () => true },
    clientDefaults: {
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      // The only signing key is an ES256 key.
      id_token_signed_response_alg: 'ES256',
    },
    clientAuthMethods: ['none', 'client_secret_basic', 'client_secret_post'],
    // Every client that supports refresh tokens gets one, so its access does
    // not depend on the provider's short-lived browser session. Each refresh
    // replaces the token, and a second use of an old one ends the connection.
    issueRefreshToken: (_ctx, client) =>
      client.grantTypeAllowed('refresh_token'),
    expiresWithSession: () => false,
    rotateRefreshToken: true,
    // Also runs on every refresh, so deleting an account or changing its role
    // ends the access of its clients.
    findAccount: async (_ctx, id) => {
      const account = await deps.findAccount(id)
      if (!account) return undefined
      return { accountId: account.id, claims: () => ({ sub: account.id }) }
    },
    features: {
      devInteractions: { enabled: false },
      introspection: { enabled: false },
      revocation: { enabled: true },
      registration: { enabled: false },
      userinfo: { enabled: false },
      // The library fetches documents over https only, refuses special-use
      // and private addresses, follows no redirects and caps the body size.
      clientIdMetadataDocument: {
        enabled: true,
        ack: 'draft-03',
        cacheDuration: { min: 300, max: 86400 },
        // Checked before the document is fetched and on every later use, so
        // taking a host off the list also ends its existing connections.
        allowFetch: (_ctx, clientId) => isAllowedClient(config, clientId),
        allowClient: (_ctx, client) => isAllowedClient(config, client.clientId),
      },
      resourceIndicators: {
        enabled: true,
        defaultResource: () => config.mcpResource,
        useGrantedResource: () => true,
        getResourceServerInfo: (_ctx, resourceIndicator) => {
          if (resourceIndicator !== config.mcpResource) {
            throw new errors.InvalidTarget()
          }
          return {
            scope: MCP_SCOPES.join(' '),
            audience: config.mcpResource,
            accessTokenTTL: MCP_ACCESS_TOKEN_TTL_SECONDS,
            accessTokenFormat: 'jwt',
            jwt: { sign: { alg: 'ES256' } },
          }
        },
      },
    },
    // The grant id lets the token exchange refuse tokens of a revoked grant.
    extraTokenClaims: (_ctx, token) =>
      'grantId' in token && typeof token.grantId === 'string'
        ? { gid: token.grantId }
        : undefined,
    interactions: {
      url: (_ctx, interaction) => `${INTERACTION_PATH}/${interaction.uid}`,
    },
    ttl: {
      AccessToken: MCP_ACCESS_TOKEN_TTL_SECONDS,
      AuthorizationCode: 60,
      Interaction: 10 * 60,
      Session: 60 * 60,
      Grant: MCP_GRANT_TTL_SECONDS,
      RefreshToken: MCP_GRANT_TTL_SECONDS,
    },
    renderError: async (ctx: KoaContextWithOIDC, out) => {
      ctx.type = 'html'
      const message = String(out.error_description ?? out.error ?? 'error')
        .replace(/[<>&"']/g, '')
        .slice(0, 200)
      ctx.body = `<!doctype html><html><head><title>Sign-in error</title></head><body><h1>Sign-in error</h1><p>${message}</p></body></html>`
    },
  }

  if (deps.fetchClientMetadata) {
    configuration.fetch = deps.fetchClientMetadata
  }

  const provider = new Provider(config.issuer, configuration)
  // Behind the ingress the original scheme and host arrive in forwarded
  // headers; the issuer itself always comes from configuration.
  provider.proxy = true
  writeAuditLog(provider)

  provider.registerGrantType(
    TOKEN_EXCHANGE_GRANT,
    createTokenExchangeHandler(provider, {
      config,
      findAccount: deps.findAccount,
    }),
    new Set(TOKEN_EXCHANGE_PARAMS)
  )

  return provider
}
