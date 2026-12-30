// Claims forwarded from a verified LTI 1.3 launch into the short-lived
// participant JWT that apps/lti issues. Consumers (the PWA and external
// DF apps such as the Competency Navigator) rely on these names, so treat
// them as a contract: add new claims, but do not rename existing ones.

export interface LaunchContextClaims {
  // LTI 1.3 context id of the launching LMS course (OpenOLAT generates one
  // per LTI course element); used for per-course embedding allowlists
  context_id?: string
  context_title?: string
  // LTI 1.3 role URIs of the launching user, e.g.
  // http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor
  roles?: string[]
}

// limits count bytes as serialized in the token, because one character can
// take several bytes
const MAX_CLAIM_BYTES = 255
const MAX_ROLES = 20
// keeps the token, which is also set as the lti-token cookie, well below the
// browser's ~4 KB cookie limit: a dropped cookie would leave a stale one in
// place, and the PWA prefers the cookie over the fresh ?jwt= parameter
const MAX_ROLES_TOTAL_BYTES = 1024

export function extractLaunchContextClaims(
  token: unknown
): LaunchContextClaims {
  if (!isRecord(token)) return {}

  const platformContext = token.platformContext
  if (!isRecord(platformContext)) return {}

  const claims: LaunchContextClaims = {}

  const context = platformContext.context
  if (isRecord(context)) {
    const contextId = boundedString(context.id)
    if (contextId) claims.context_id = contextId

    const contextTitle =
      boundedString(context.title) ?? boundedString(context.label)
    if (contextTitle) claims.context_title = contextTitle
  }

  if (Array.isArray(platformContext.roles)) {
    const roles: string[] = []
    let totalBytes = 0
    for (const value of platformContext.roles) {
      const role = boundedString(value)
      if (!role) continue
      const roleBytes = serializedBytes(role)
      if (
        roles.length >= MAX_ROLES ||
        totalBytes + roleBytes > MAX_ROLES_TOTAL_BYTES
      ) {
        break
      }
      roles.push(role)
      totalBytes += roleBytes
    }
    if (roles.length > 0) claims.roles = roles
  }

  return claims
}

function boundedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed.length === 0 || serializedBytes(trimmed) > MAX_CLAIM_BYTES) {
    return undefined
  }
  return trimmed
}

// without the surrounding quotes
function serializedBytes(value: string): number {
  return Buffer.byteLength(JSON.stringify(value)) - 2
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
