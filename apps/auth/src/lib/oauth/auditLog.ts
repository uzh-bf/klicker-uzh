// Audit log of the authorization server: which app got, renewed, was refused
// or lost access to which lecturer's account. One JSON line per event, with
// ids only: no names, email addresses, tokens, codes or request contents.
//
// The lecturer MCP server logs each tool call (apps/mcp-lecturer,
// auditLog.ts), and the backend logs a lecturer disconnecting an app.

import type { errors, KoaContextWithOIDC, Provider } from 'oidc-provider'

type AuditEvent =
  | 'oauth_access_allowed'
  | 'oauth_access_refused'
  | 'oauth_token_issued'
  | 'oauth_token_refused'
  | 'oauth_connection_revoked'

// The MCP server exchanges a token for every backend request, and its own log
// already names the call.
const LOGGED_GRANT_TYPES = new Set(['authorization_code', 'refresh_token'])

// Names a client that was refused because it is not allowed. The value is
// whatever the request carried, hence the length limit.
function requestedClient(ctx: KoaContextWithOIDC) {
  const value = ctx.oidc?.params?.client_id
  return typeof value === 'string' ? value.slice(0, 200) : null
}

function logEvent(
  event: AuditEvent,
  ctx: KoaContextWithOIDC,
  details: Record<string, string | undefined> = {}
) {
  // A request that fails early has no client or lecturer yet.
  const entities = ctx.oidc?.entities
  const account =
    entities?.Account ?? entities?.RefreshToken ?? entities?.AuthorizationCode
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      event,
      service: 'auth',
      subjectId: account?.accountId ?? null,
      clientId: entities?.Client?.clientId ?? requestedClient(ctx),
      ...details,
    })
  )
}

function grantType(ctx: KoaContextWithOIDC) {
  const value = ctx.oidc?.params?.grant_type
  return typeof value === 'string' && LOGGED_GRANT_TYPES.has(value)
    ? value
    : undefined
}

export function writeAuditLog(provider: Provider) {
  const refused =
    (event: AuditEvent) =>
    (ctx: KoaContextWithOIDC, error: errors.OIDCProviderError) =>
      logEvent(event, ctx, {
        errorCode: error.error,
        grantType: grantType(ctx),
      })

  provider.on('authorization.success', (ctx) =>
    logEvent('oauth_access_allowed', ctx)
  )
  provider.on('authorization.error', refused('oauth_access_refused'))
  provider.on('grant.success', (ctx) => {
    const type = grantType(ctx)
    if (type) logEvent('oauth_token_issued', ctx, { grantType: type })
  })
  provider.on('grant.error', refused('oauth_token_refused'))
  // The client ended the connection, or a used refresh token came back.
  provider.on('grant.revoked', (ctx) =>
    logEvent('oauth_connection_revoked', ctx)
  )
}
