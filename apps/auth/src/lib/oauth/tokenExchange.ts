// RFC 8693 token exchange, for two confidential clients:
//
// - The lecturer MCP server never passes a client's access token on to the
//   backend. It exchanges it here for a short-lived backend token whose
//   MCP_AUTHOR scope the backend limits to authoring operations, and whose
//   `act` claim names the MCP server and the client acting for the lecturer.
// - The Manage assistant exchanges the lecturer's session token for an MCP
//   access token, so the lecturer MCP server verifies one token format for
//   the assistant and for external clients alike.

import { randomUUID } from 'node:crypto'
import { signJWT } from '@klicker-uzh/util'
import { createLocalJWKSet, importJWK, jwtVerify, SignJWT } from 'jose'
import type { JWK, KoaContextWithOIDC, Provider } from 'oidc-provider'
import { errors } from 'oidc-provider'
import type { OAuthServerConfig } from './config'
import { verifyLecturerSessionToken } from './interaction'
import { grantableMcpScopes, MCP_AUTHOR_SCOPE, MCP_READ_SCOPE } from './scopes'

export const TOKEN_EXCHANGE_GRANT =
  'urn:ietf:params:oauth:grant-type:token-exchange'
const ACCESS_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:access_token'
// A lecturer's Klicker session token (the next-auth.session-token cookie).
export const LECTURER_SESSION_TOKEN_TYPE =
  'urn:klicker:params:oauth:token-type:lecturer-session'

export const TOKEN_EXCHANGE_PARAMS = [
  'subject_token',
  'subject_token_type',
  'requested_token_type',
  'audience',
  'resource',
  'scope',
] as const

// Backend tokens live shortly: the MCP server exchanges again per request.
export const BACKEND_TOKEN_TTL_SECONDS = 300
// The assistant exchanges again for every chat turn.
export const ASSISTANT_TOKEN_TTL_SECONDS = 300

export interface ExchangeAccount {
  id: string
  role: string
}

export interface TokenExchangeDeps {
  config: OAuthServerConfig
  findAccount: (id: string) => Promise<ExchangeAccount | null>
  now?: () => number
}

function publicJwk(key: JWK): JWK {
  const { d: _d, ...rest } = key as JWK & { d?: string }
  return rest
}

class InvalidGrant extends errors.InvalidGrant {}

export function createTokenExchangeHandler(
  provider: Provider,
  deps: TokenExchangeDeps
) {
  const keySet = createLocalJWKSet({
    keys: [publicJwk(deps.config.signingKey)] as never,
  })

  const assistantExchange = deps.config.assistantClient
    ? createAssistantExchange(deps)
    : null

  return async function tokenExchangeHandler(ctx: KoaContextWithOIDC) {
    const { client, params } = ctx.oidc
    if (
      assistantExchange &&
      client?.clientId === deps.config.assistantClient?.clientId
    ) {
      await assistantExchange(ctx)
      return
    }
    if (!client || client.clientId !== deps.config.exchangeClient.clientId) {
      throw new errors.UnauthorizedClient(
        'only the lecturer MCP server may exchange tokens'
      )
    }

    const subjectToken = params?.subject_token
    if (typeof subjectToken !== 'string' || subjectToken.length === 0) {
      throw new errors.InvalidRequest('subject_token is required')
    }
    if (params?.subject_token_type !== ACCESS_TOKEN_TYPE) {
      throw new errors.InvalidRequest('unsupported subject_token_type')
    }
    if (
      params?.requested_token_type !== undefined &&
      params.requested_token_type !== ACCESS_TOKEN_TYPE
    ) {
      throw new errors.InvalidRequest('unsupported requested_token_type')
    }

    let claims: Record<string, unknown>
    try {
      const verified = await jwtVerify(subjectToken, keySet, {
        algorithms: ['ES256'],
        audience: deps.config.mcpResource,
        issuer: deps.config.issuer,
        typ: 'at+jwt',
        currentDate: deps.now ? new Date(deps.now()) : undefined,
      })
      claims = verified.payload as Record<string, unknown>
    } catch {
      throw new InvalidGrant('subject token is invalid')
    }

    const subject = claims.sub
    const clientId = claims.client_id
    const grantId = claims.gid
    const scope = typeof claims.scope === 'string' ? claims.scope : ''
    if (
      typeof subject !== 'string' ||
      typeof clientId !== 'string' ||
      typeof grantId !== 'string' ||
      !scope.split(' ').includes(MCP_READ_SCOPE)
    ) {
      throw new InvalidGrant('subject token is invalid')
    }

    // A grant the lecturer revoked ends every token issued under it, even
    // before the access token itself expires.
    const grant = await provider.Grant.find(grantId)
    if (!grant || grant.accountId !== subject || grant.clientId !== clientId) {
      throw new InvalidGrant('grant is no longer valid')
    }

    const account = await deps.findAccount(subject)
    if (!account) {
      throw new InvalidGrant('account is no longer valid')
    }

    const accessToken = await signJWT(
      {
        sub: account.id,
        role: account.role,
        scope: MCP_AUTHOR_SCOPE,
        mcp_scope: scope,
        act: { sub: deps.config.exchangeClient.clientId, client_id: clientId },
      },
      deps.config.backendTokenSecret,
      {
        issuer: deps.config.backendTokenIssuer,
        expiresIn: `${BACKEND_TOKEN_TTL_SECONDS}s`,
      }
    )

    ctx.body = {
      access_token: accessToken,
      issued_token_type: ACCESS_TOKEN_TYPE,
      token_type: 'Bearer',
      expires_in: BACKEND_TOKEN_TTL_SECONDS,
      scope,
    }
  }
}

/**
 * Exchange of a lecturer session for an MCP access token, for the Manage
 * assistant. The token has the same form as one from the authorization code
 * flow (ES256, `typ: at+jwt`, the MCP resource as audience), names the
 * assistant as client, and carries the MCP scopes the session scope allows,
 * narrowed by a requested `scope`. It has no grant, so it cannot be exchanged
 * for a backend token.
 */
function createAssistantExchange(deps: TokenExchangeDeps) {
  const { config } = deps
  const clientId = config.assistantClient?.clientId as string
  const signingKey = importJWK(config.signingKey as never, 'ES256')

  return async (ctx: KoaContextWithOIDC) => {
    const params = ctx.oidc.params
    const subjectToken = params?.subject_token
    if (typeof subjectToken !== 'string' || subjectToken.length === 0) {
      throw new errors.InvalidRequest('subject_token is required')
    }
    if (params?.subject_token_type !== LECTURER_SESSION_TOKEN_TYPE) {
      throw new errors.InvalidRequest('unsupported subject_token_type')
    }
    if (
      params?.requested_token_type !== undefined &&
      params.requested_token_type !== ACCESS_TOKEN_TYPE
    ) {
      throw new errors.InvalidRequest('unsupported requested_token_type')
    }
    if (
      params?.resource !== undefined &&
      params.resource !== config.mcpResource
    ) {
      throw new errors.InvalidTarget()
    }

    const session = await verifyLecturerSessionToken(subjectToken, {
      ...process.env,
      APP_SECRET: config.backendTokenSecret,
      APP_ORIGIN_AUTH: config.backendTokenIssuer,
    })
    if (!session) throw new InvalidGrant('subject token is invalid')
    const account = await deps.findAccount(session.sub)
    if (!account) throw new InvalidGrant('account is no longer valid')

    const grantable = grantableMcpScopes(session.scope)
    const requested =
      typeof params?.scope === 'string'
        ? params.scope.split(' ').filter(Boolean)
        : grantable
    const scopes = grantable.filter((scope) => requested.includes(scope))
    if (!scopes.includes(MCP_READ_SCOPE)) {
      throw new errors.InvalidScope('manage:read is required', MCP_READ_SCOPE)
    }
    const scope = scopes.join(' ')

    const nowSeconds = Math.floor((deps.now?.() ?? Date.now()) / 1000)
    const accessToken = await new SignJWT({ client_id: clientId, scope })
      .setProtectedHeader({
        alg: 'ES256',
        kid: config.signingKey.kid as string,
        typ: 'at+jwt',
      })
      .setIssuer(config.issuer)
      .setAudience(config.mcpResource)
      .setSubject(account.id)
      .setJti(randomUUID())
      .setIssuedAt(nowSeconds)
      .setExpirationTime(nowSeconds + ASSISTANT_TOKEN_TTL_SECONDS)
      .sign(await signingKey)

    ctx.body = {
      access_token: accessToken,
      issued_token_type: ACCESS_TOKEN_TYPE,
      token_type: 'Bearer',
      expires_in: ASSISTANT_TOKEN_TTL_SECONDS,
      scope,
    }
  }
}
