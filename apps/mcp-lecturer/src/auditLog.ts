// One JSON line per tool call or refused request, with ids only: no arguments,
// results or tokens. Every line names the lecturer and, for an external
// client, the client that acted for them.

import type { LecturerMcpSession } from './auth.js'

type AuditEntry = {
  event: 'mcp_request_refused' | 'mcp_tool_call'
  outcome: 'error' | 'ok'
  errorCode?: string
  latencyMs?: number
  tool?: string
}

export function writeAuditLog(
  session: LecturerMcpSession | undefined,
  { outcome, ...entry }: AuditEntry
) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    service: 'mcp-lecturer',
    role: 'lecturer',
    subjectId: session?.userId ?? null,
    clientId: session?.clientId ?? null,
    scopes: session?.scopes ?? [],
    outcome,
    ...entry,
  })
  if (outcome === 'ok') {
    console.info(line)
  } else {
    console.warn(line)
  }
}
