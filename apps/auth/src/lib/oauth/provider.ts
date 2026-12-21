import crypto from 'node:crypto'
import { prisma } from '@klicker-uzh/prisma'
import { UserRole } from '@klicker-uzh/prisma/client'
import Provider, { type Configuration, errors } from 'oidc-provider'
import { PrismaOAuthAdapter } from './adapter'
import { fetchClientDocument } from './clientMetadata'
import {
  getOAuthServerConfig,
  isClientMetadataHostAllowed,
  LECTURER_RESOURCE_SCOPES,
  type OAuthServerConfig,
} from './config'

const MINUTE = 60
const DAY = 24 * 60 * MINUTE

// Access tokens are self-contained and cannot be revoked individually, so
// their lifetime bounds how long access survives a revoked grant.
const ACCESS_TOKEN_TTL = 10 * MINUTE
const REFRESH_TOKEN_TTL = 30 * DAY

export async function findLecturer(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  })
  return user && (user.role === UserRole.USER || user.role === UserRole.ADMIN)
    ? user
    : null
}

function deriveCookieKey(secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update('klicker-oauth-cookies')
    .digest('base64url')
}

export function createOAuthProvider(config: OAuthServerConfig): Provider {
  const secure = config.issuer.startsWith('https://')
  const cookieOptions = {
    httpOnly: true,
    overwrite: true,
    sameSite: 'lax' as const,
    secure,
    signed: true,
  }

  const configuration: Configuration = {
    adapter: PrismaOAuthAdapter,
    clients: config.staticClients,
    jwks: config.jwks,
    fetch: fetchClientDocument,

    clientDefaults: {
      grant_types: ['authorization_code', 'refresh_token'],
      id_token_signed_response_alg: 'ES256',
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    enabledJWA: { idTokenSigningAlgValues: ['ES256'] },
    responseTypes: ['code'],
    scopes: ['openid', 'offline_access'],
    pkce: { required: () => true },
    clientAuthMethods: [
      'none',
      'private_key_jwt',
      'client_secret_basic',
      'client_secret_post',
    ],

    cookies: {
      keys: [deriveCookieKey(config.cookieSecret)],
      long: cookieOptions,
      short: cookieOptions,
      names: {
        session: 'klicker-oauth.session',
        interaction: 'klicker-oauth.interaction',
        resume: 'klicker-oauth.resume',
      },
    },

    // Discovery is served at the issuer's root by next.config.mjs rewrites.
    routes: {
      authorization: '/oauth/authorize',
      token: '/oauth/token',
      jwks: '/oauth/jwks',
      revocation: '/oauth/revoke',
    },

    features: {
      devInteractions: { enabled: false },
      rpInitiatedLogout: { enabled: false },
      userinfo: { enabled: false },
      pushedAuthorizationRequests: { enabled: false },
      // The MCP server checks plain bearer tokens. Issuing sender-constrained
      // ones would promise a protection that nothing enforces.
      dPoP: { enabled: false },
      revocation: { enabled: true },
      // Dynamic registration stays off: MCP 2026-07-28 deprecates it in favour
      // of Client ID Metadata Documents.
      registration: { enabled: false },
      clientIdMetadataDocument: {
        enabled: true,
        ack: 'draft-03',
        allowFetch: (_ctx, clientId) =>
          isClientMetadataHostAllowed(clientId, config.clientMetadataHosts),
        allowClient: (_ctx, client) =>
          isClientMetadataHostAllowed(
            client.clientId,
            config.clientMetadataHosts
          ),
      },
      resourceIndicators: {
        enabled: true,
        // Every token is bound to one MCP server, so a request that names
        // none is refused rather than given a default.
        defaultResource: (_ctx, _client, oneOf) => {
          if (oneOf) return oneOf
          throw new errors.InvalidTarget('resource is required')
        },
        useGrantedResource: () => true,
        getResourceServerInfo: (_ctx, resource) => {
          if (resource !== config.lecturerResource) {
            throw new errors.InvalidTarget()
          }
          return {
            accessTokenFormat: 'jwt',
            accessTokenTTL: ACCESS_TOKEN_TTL,
            audience: config.lecturerResource,
            jwt: { sign: { alg: 'ES256' } },
            scope: LECTURER_RESOURCE_SCOPES.join(' '),
          }
        },
      },
    },

    interactions: {
      url: (_ctx, interaction) => `/oauth/interaction/${interaction.uid}`,
    },

    // Runs on code exchange and on every refresh, so a deleted account or a
    // changed role ends access with the next refresh.
    findAccount: async (_ctx, sub) => {
      const lecturer = await findLecturer(sub)
      if (!lecturer) return undefined
      return { accountId: lecturer.id, claims: () => ({ sub: lecturer.id }) }
    },

    // Klicker's own login session ends independently of a client's access.
    expiresWithSession: () => false,
    issueRefreshToken: (_ctx, client) =>
      client.grantTypeAllowed('refresh_token'),
    rotateRefreshToken: true,

    ttl: {
      AccessToken: ACCESS_TOKEN_TTL,
      AuthorizationCode: MINUTE,
      Grant: REFRESH_TOKEN_TTL,
      IdToken: ACCESS_TOKEN_TTL,
      Interaction: 15 * MINUTE,
      RefreshToken: REFRESH_TOKEN_TTL,
      Session: 15 * MINUTE,
    },

    renderError: (ctx, out) => {
      ctx.type = 'text/plain'
      ctx.body = [out.error, out.error_description].filter(Boolean).join(': ')
    },
  }

  const provider = new Provider(config.issuer, configuration)
  // TLS ends at the ingress; see handleProviderRequest for the headers.
  provider.proxy = true
  provider.on('server_error', (_ctx, error) => {
    console.error('OAuth server error:', error)
  })
  return provider
}

const globalStore = globalThis as typeof globalThis & {
  klickerOAuthProvider?: Provider
}

export function getOAuthProvider(): Provider | null {
  if (globalStore.klickerOAuthProvider) return globalStore.klickerOAuthProvider
  const config = getOAuthServerConfig()
  if (!config) return null
  globalStore.klickerOAuthProvider = createOAuthProvider(config)
  return globalStore.klickerOAuthProvider
}
