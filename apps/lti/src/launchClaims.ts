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

const MAX_CLAIM_LENGTH = 255
const MAX_ROLES = 20
// keeps the token, which is also set as the lti-token cookie, well below the
// browser's ~4 KB cookie limit: a dropped cookie would leave a stale one in
// place, and the PWA prefers the cookie over the fresh ?jwt= parameter
const MAX_ROLES_TOTAL_LENGTH = 1024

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
    let totalLength = 0
    for (const value of platformContext.roles) {
      const role = boundedString(value)
      if (!role) continue
      if (
        roles.length >= MAX_ROLES ||
        totalLength + role.length > MAX_ROLES_TOTAL_LENGTH
      ) {
        break
      }
      roles.push(role)
      totalLength += role.length
    }
    if (roles.length > 0) claims.roles = roles
  }

  return claims
}

function boundedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_CLAIM_LENGTH) {
    return undefined
  }
  return trimmed
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
