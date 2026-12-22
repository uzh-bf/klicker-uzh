import * as jose from 'jose'
import {
  LecturerMcpAuthError,
  type LecturerMcpSession,
  parseScopes,
} from './auth.js'

// Settings of the public endpoint, where the server is an OAuth 2.1 resource
// server for tokens issued by apps/auth.
export type PublicEndpointSettings = {
  endpoint: `/${string}`
  issuer: string
  jwksUrl: string
  port: number
  // Canonical address clients connect to; also the only accepted audience.
  resource: string
}

// Scopes a client needs to use the public endpoint. Draft tools stay internal
// because their proposals can only be confirmed in the Manage assistant.
export const PUBLIC_SCOPES = ['manage:read'] as const

export type OAuthSessionVerifier = (
  token: string
) => Promise<LecturerMcpSession>

export function createOAuthSessionVerifier(
  settings: Pick<PublicEndpointSettings, 'issuer' | 'jwksUrl' | 'resource'>
): OAuthSessionVerifier {
  const keys = jose.createRemoteJWKSet(new URL(settings.jwksUrl))

  return async (token) => {
    let payload: jose.JWTPayload
    try {
      ;({ payload } = await jose.jwtVerify(token, keys, {
        algorithms: ['ES256'],
        audience: settings.resource,
        clockTolerance: '5s',
        issuer: settings.issuer,
        requiredClaims: ['sub', 'exp', 'client_id'],
        typ: 'at+jwt',
      }))
    } catch (error) {
      if (isInvalidToken(error)) {
        throw new LecturerMcpAuthError('Authentication failed: invalid token')
      }
      // The keys could not be loaded. That says nothing about the token, so it
      // must not look like a rejected one, or clients would discard it.
      throw error
    }

    const scopes = parseScopes(payload.scope).filter((scope) =>
      (PUBLIC_SCOPES as readonly string[]).includes(scope)
    )
    if (!payload.sub || scopes.length === 0) {
      throw new LecturerMcpAuthError('Authentication failed: missing scope')
    }

    return {
      bearerToken: token,
      clientId: String(payload.client_id),
      scopes,
      userId: payload.sub,
    }
  }
}

// RFC 6750 challenge that also names the scope to request, which the MCP
// server framework leaves out of its own challenge.
export function unauthorizedResponse(
  settings: Pick<PublicEndpointSettings, 'endpoint' | 'resource'>,
  tokenPresented: boolean
): Response {
  const metadata = new URL(
    `/.well-known/oauth-protected-resource${settings.endpoint}`,
    settings.resource
  )
  const parameters = [
    ...(tokenPresented ? ['error="invalid_token"'] : []),
    `resource_metadata="${metadata.href}"`,
    `scope="${PUBLIC_SCOPES.join(' ')}"`,
  ]
  return Response.json(
    { error: tokenPresented ? 'invalid_token' : 'unauthorized' },
    {
      headers: { 'WWW-Authenticate': `Bearer ${parameters.join(', ')}` },
      status: 401,
    }
  )
}

function isInvalidToken(error: unknown): boolean {
  return (
    error instanceof jose.errors.JOSEError &&
    !(error instanceof jose.errors.JWKSTimeout) &&
    !(error instanceof jose.errors.JWKSInvalid) &&
    // jose reports a non-200 JWKS response with its base error class.
    error.code !== 'ERR_JOSE_GENERIC'
  )
}
