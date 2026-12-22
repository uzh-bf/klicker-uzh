// Scopes of the lecturer MCP resource. The names match what the lecturer MCP
// server already checks per tool.
export const MCP_READ_SCOPE = 'manage:read'
export const MCP_DRAFT_SCOPE = 'manage:draft'
export const MCP_SCOPES = [MCP_READ_SCOPE, MCP_DRAFT_SCOPE] as const

// Login scope of the backend token that token exchange mints. The backend
// limits it to authoring operations (packages/graphql/src/lib/mcpAuthorGate.ts).
export const MCP_AUTHOR_SCOPE = 'MCP_AUTHOR'

const DRAFT_SESSION_SCOPES = new Set(['ACCOUNT_OWNER', 'FULL_ACCESS'])
const READ_SESSION_SCOPES = new Set(['SESSION_EXEC', 'READ_ONLY'])

/**
 * The MCP scopes a lecturer session may grant to a client. A client never
 * gets more than the session itself could do in Manage: a delegated
 * read-only login can grant reading only, and activation or one-time logins
 * grant nothing.
 */
export function grantableMcpScopes(sessionScope: unknown): string[] {
  if (typeof sessionScope !== 'string') return []
  if (DRAFT_SESSION_SCOPES.has(sessionScope)) return [...MCP_SCOPES]
  if (READ_SESSION_SCOPES.has(sessionScope)) return [MCP_READ_SCOPE]
  return []
}
