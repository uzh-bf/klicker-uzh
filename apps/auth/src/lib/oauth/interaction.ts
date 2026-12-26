// Login and consent step of an authorization request. The lecturer signs in
// through the regular lecturer login of this app; the consent page then shows
// which client asks for which access, and the lecturer allows or denies it.

import type { IncomingMessage, ServerResponse } from 'node:http'
import { verifyJWT } from '@klicker-uzh/util'
import type Provider from 'oidc-provider'
import { MANAGER_COOKIE_NAME } from '../constants'
import type { OAuthServerConfig } from './config'
import { grantableMcpScopes, MCP_READ_SCOPE } from './scopes'

export interface LecturerSession {
  sub: string
  scope: string
}

function readCookie(header: string | undefined, name: string) {
  if (!header) return undefined
  for (const pair of header.split(';')) {
    const separator = pair.indexOf('=')
    if (separator === -1) continue
    if (pair.slice(0, separator).trim() !== name) continue
    try {
      return decodeURIComponent(pair.slice(separator + 1).trim())
    } catch {
      return undefined
    }
  }
  return undefined
}

/**
 * The lecturer a session token belongs to. Participants and sessions without
 * a working scope count as signed out.
 */
export async function verifyLecturerSessionToken(
  token: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<LecturerSession | null> {
  if (!env.APP_SECRET) return null
  try {
    const payload = await verifyJWT(token, env.APP_SECRET, {
      issuer: env.APP_ORIGIN_AUTH,
      logFailure: false,
    })
    if (payload.role !== 'USER' && payload.role !== 'ADMIN') return null
    if (typeof payload.sub !== 'string' || !payload.sub) return null
    if (grantableMcpScopes(payload.scope).length === 0) return null
    return { sub: payload.sub, scope: payload.scope as string }
  } catch {
    return null
  }
}

/** The signed-in lecturer of this browser, from the session cookie. */
export async function readLecturerSession(
  req: IncomingMessage,
  env: NodeJS.ProcessEnv = process.env
): Promise<LecturerSession | null> {
  const token = readCookie(req.headers.cookie, MANAGER_COOKIE_NAME)
  return token ? verifyLecturerSessionToken(token, env) : null
}

export interface ConsentView {
  uid: string
  clientId: string
  clientName: string | null
  clientUri: string | null
  // Scopes the lecturer is asked to grant, limited to what the session can
  // grant; manage:read is always among them.
  scopes: string[]
  // Whether the client can renew its access without asking again.
  keepsAccess: boolean
}

function requestedScopes(scope: unknown): string[] {
  if (typeof scope !== 'string') return []
  return scope.split(' ').filter(Boolean)
}

export function scopesToGrant(requested: string[], session: LecturerSession) {
  const grantable = new Set(grantableMcpScopes(session.scope))
  const scopes = requested.filter((scope) => grantable.has(scope))
  return scopes.includes(MCP_READ_SCOPE) ? scopes : [MCP_READ_SCOPE, ...scopes]
}

export async function loadConsentView(
  provider: Provider,
  req: IncomingMessage,
  res: ServerResponse,
  session: LecturerSession
): Promise<ConsentView> {
  const details = await provider.interactionDetails(req, res)
  const clientId = String(details.params.client_id)
  const client = await provider.Client.find(clientId)
  return {
    uid: details.uid,
    clientId,
    clientName: client?.clientName ?? null,
    clientUri: client?.clientUri ?? null,
    scopes: scopesToGrant(requestedScopes(details.params.scope), session),
    keepsAccess: client?.grantTypeAllowed('refresh_token') ?? false,
  }
}

/**
 * Finishes the authorization request with the lecturer's decision and
 * returns the URL the browser continues to. Allowing creates a grant for the
 * MCP resource with the scopes shown on the consent page.
 */
export async function finishConsent(
  provider: Provider,
  config: OAuthServerConfig,
  req: IncomingMessage,
  res: ServerResponse,
  session: LecturerSession,
  decision: 'allow' | 'deny'
): Promise<string> {
  const details = await provider.interactionDetails(req, res)

  if (decision === 'deny') {
    return provider.interactionResult(
      req,
      res,
      {
        error: 'access_denied',
        error_description: 'The lecturer declined the request.',
      },
      { mergeWithLastSubmission: false }
    )
  }

  const clientId = String(details.params.client_id)
  const grant = new provider.Grant({ accountId: session.sub, clientId })
  const scopes = scopesToGrant(requestedScopes(details.params.scope), session)
  grant.addResourceScope(config.mcpResource, scopes.join(' '))
  const grantId = await grant.save()

  return provider.interactionResult(
    req,
    res,
    { login: { accountId: session.sub }, consent: { grantId } },
    { mergeWithLastSubmission: false }
  )
}
