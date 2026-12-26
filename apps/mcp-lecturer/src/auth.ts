import type { IncomingHttpHeaders } from 'node:http'
import { extractBearerToken } from '@klicker-uzh/util/auth'
import * as jose from 'jose'
import type { OAuthResourceSettings, RuntimeSettings } from './config.js'
import { verifyLecturerJwt } from './jwt.js'

export const LECTURER_MCP_TOKEN_PURPOSE = 'lecturer-mcp'

export type LecturerMcpScope = 'manage:read' | 'manage:draft'

export type LecturerMcpSession = {
  bearerToken: string
  /** OAuth client the lecturer authorized; absent for the Manage assistant. */
  clientId?: string
  scopes: LecturerMcpScope[]
  userId: string
}

export class LecturerMcpAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LecturerMcpAuthError'
  }
}

export function bearerTokenFromHeaders(
  headers: Headers | IncomingHttpHeaders
): string | null {
  if (headers instanceof Headers) {
    return extractBearerToken(headers.get('authorization'))
  }
  const header = headers.authorization
  const raw = Array.isArray(header) ? header[0] : header
  return extractBearerToken(raw ?? null)
}

function parseScopes(value: unknown): LecturerMcpScope[] {
  if (typeof value !== 'string') return []

  return value
    .split(/\s+/)
    .filter((scope): scope is LecturerMcpScope =>
      ['manage:read', 'manage:draft'].includes(scope)
    )
}

export async function verifyLecturerSession(
  token: string,
  settings: Pick<RuntimeSettings, 'jwtIssuer' | 'jwtSecret'>
): Promise<LecturerMcpSession> {
  const payload = await verifyLecturerJwt(token, settings.jwtSecret, {
    issuer: settings.jwtIssuer,
  }).catch(() => {
    throw new LecturerMcpAuthError(
      'Authentication failed: invalid lecturer MCP token'
    )
  })

  if (
    !payload.sub ||
    payload.role !== 'USER' ||
    payload.purpose !== LECTURER_MCP_TOKEN_PURPOSE
  ) {
    throw new LecturerMcpAuthError(
      'Authentication failed: MCP token must identify a lecturer'
    )
  }

  // Per-tool scope requirements are enforced by each tool's canAccess check
  // (see toolPolicy), which never sees a session without a usable scope.
  const scopes = parseScopes(payload.scope)
  if (scopes.length === 0) {
    throw new LecturerMcpAuthError(
      'Authentication failed: MCP token carries no lecturer scope'
    )
  }

  return {
    bearerToken: token,
    scopes,
    userId: payload.sub,
  }
}

export type AccessTokenKeys = Parameters<typeof jose.jwtVerify>[1]

/**
 * Verifies access tokens that the Klicker authorization server issued for
 * this server: ES256 JWT access tokens (RFC 9068) whose audience is this
 * server's resource identifier, so a token meant for another resource is
 * refused. The keys come from the authorization server's JWKS.
 */
export function createAccessTokenVerifier(
  settings: OAuthResourceSettings,
  keys: AccessTokenKeys = jose.createRemoteJWKSet(new URL(settings.jwksUrl))
) {
  return async (token: string): Promise<LecturerMcpSession> => {
    const { payload } = await jose
      .jwtVerify(token, keys as jose.JWTVerifyGetKey, {
        algorithms: ['ES256'],
        audience: settings.resource,
        clockTolerance: '5s',
        issuer: settings.issuer,
        typ: 'at+jwt',
      })
      .catch((error) => {
        // When the keys cannot be loaded, that says nothing about the token.
        // It must not look like a rejected one, or clients would discard it.
        if (!isTokenError(error)) throw error
        throw new LecturerMcpAuthError(
          'Authentication failed: invalid access token'
        )
      })

    const scopes = parseScopes(payload.scope)
    if (!payload.sub || scopes.length === 0) {
      throw new LecturerMcpAuthError(
        'Authentication failed: access token carries no lecturer scope'
      )
    }

    return {
      bearerToken: token,
      clientId:
        typeof payload.client_id === 'string' ? payload.client_id : undefined,
      scopes,
      userId: payload.sub,
    }
  }
}

function isTokenError(error: unknown) {
  return (
    error instanceof jose.errors.JOSEError &&
    !(error instanceof jose.errors.JWKSTimeout) &&
    !(error instanceof jose.errors.JWKSInvalid) &&
    // jose reports a failed JWKS response with its base error class.
    error.code !== 'ERR_JOSE_GENERIC'
  )
}

/**
 * True when the token is signed with an asymmetric key, which only the
 * authorization server does; the Manage assistant's tokens are HS256.
 */
export function isAccessTokenFormat(token: string) {
  try {
    return jose.decodeProtectedHeader(token).alg === 'ES256'
  } catch {
    return false
  }
}
