// The OAuth side of this server as a protected resource (RFC 9728): the
// metadata document that points clients at the Klicker authorization server,
// and the step-up challenge for a tool the token's scopes do not cover.

import type { LecturerMcpSession } from './auth.js'
import type { OAuthResourceSettings } from './config.js'
import {
  LECTURER_MCP_TOOL_NAMES,
  LECTURER_MCP_TOOL_POLICIES,
  type LecturerMcpToolName,
} from './toolPolicy.js'

export const LECTURER_MCP_SCOPES = ['manage:read', 'manage:draft'] as const

export function protectedResourceMetadata(settings: OAuthResourceSettings) {
  return {
    authorizationServers: [settings.issuer],
    bearerMethodsSupported: ['header'],
    resource: settings.resource,
    resourceName: 'KlickerUZH Lecturer MCP',
    scopesSupported: [...LECTURER_MCP_SCOPES],
  }
}

/** Where a client finds the metadata document (RFC 9728 section 3.1). */
export function protectedResourceMetadataUrl(resource: string) {
  const url = new URL(resource)
  const path = url.pathname === '/' ? '' : url.pathname
  return `${url.origin}/.well-known/oauth-protected-resource${path}`
}

function isToolName(value: unknown): value is LecturerMcpToolName {
  return (
    typeof value === 'string' &&
    (LECTURER_MCP_TOOL_NAMES as readonly string[]).includes(value)
  )
}

/** The tool a JSON-RPC `tools/call` request names, if it names a known one. */
async function calledTool(request: Request) {
  if (request.method !== 'POST') return null
  const body = (await request
    .clone()
    .json()
    .catch(() => null)) as {
    method?: unknown
    params?: { name?: unknown }
  } | null
  if (body?.method !== 'tools/call') return null
  const name = body.params?.name
  return isToolName(name) ? name : null
}

/**
 * The 403 that asks an OAuth client to obtain more scope (MCP authorization,
 * scope challenge handling) when it calls a tool its token does not cover,
 * typically a drafting tool under a read-only grant. Returns null when the
 * request may proceed.
 */
export async function insufficientScopeResponse(
  request: Request,
  session: LecturerMcpSession,
  settings: OAuthResourceSettings
): Promise<Response | null> {
  const tool = await calledTool(request)
  if (!tool) return null
  const required = LECTURER_MCP_TOOL_POLICIES[tool].rbacScope
  if (required.every((scope) => session.scopes.includes(scope as never))) {
    return null
  }

  const scope = [...new Set([...session.scopes, ...required])].join(' ')
  const challenge = [
    'Bearer error="insufficient_scope"',
    `scope="${scope}"`,
    `resource_metadata="${protectedResourceMetadataUrl(settings.resource)}"`,
    'error_description="This tool needs additional permission"',
  ].join(', ')
  return new Response(
    JSON.stringify({
      error: 'insufficient_scope',
      error_description: 'This tool needs additional permission',
    }),
    {
      headers: {
        'content-type': 'application/json',
        'www-authenticate': challenge,
      },
      status: 403,
    }
  )
}
