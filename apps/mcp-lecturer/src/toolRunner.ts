import { writeAuditLog } from './auditLog.js'
import type { LecturerMcpSession } from './auth.js'
import { toLecturerToolError } from './toolErrors.js'
import type { LecturerMcpToolName } from './toolPolicy.js'

type RunLecturerToolOptions = {
  execute: (session: LecturerMcpSession) => unknown
  session: LecturerMcpSession | undefined
  toolName: LecturerMcpToolName
}

function json(value: unknown): string {
  return JSON.stringify(value ?? null, null, 2)
}

function requireSession(session: LecturerMcpSession | undefined) {
  if (!session) {
    throw new Error('Authentication failed: missing lecturer session')
  }
  return session
}

export async function runLecturerTool({
  execute,
  session,
  toolName,
}: RunLecturerToolOptions) {
  const startedAt = Date.now()
  const log = (outcome: 'error' | 'ok', errorCode?: string) =>
    writeAuditLog(session, {
      event: 'mcp_tool_call',
      outcome,
      tool: toolName,
      latencyMs: Date.now() - startedAt,
      errorCode,
    })

  try {
    const output = json(await execute(requireSession(session)))
    log('ok')
    return output
  } catch (error) {
    const safeError = toLecturerToolError(error)
    log('error', safeError.error.code)
    return json(safeError)
  }
}
