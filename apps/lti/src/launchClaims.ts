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
  // OpenOLAT course (RepositoryEntry) key; stable for all LTI elements of an
  // OLAT course, but only sent when the element's "Additional attributes"
  // contain olat_course_id=$courseinfo_course_id. Custom values are free text,
  // so unlike context_id this can be set by any OLAT course author.
  olat_course_id?: string
}

const OLAT_COURSE_ID_CUSTOM_KEY = 'olat_course_id'

const MAX_CLAIM_LENGTH = 255
const MAX_ROLES = 20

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
    const roles = platformContext.roles
      .map((role) => boundedString(role))
      .filter((role): role is string => typeof role === 'string')
      .slice(0, MAX_ROLES)
    if (roles.length > 0) claims.roles = roles
  }

  const custom = platformContext.custom
  if (isRecord(custom)) {
    const rawCourseId = custom[OLAT_COURSE_ID_CUSTOM_KEY]
    const courseId =
      typeof rawCourseId === 'number' ? String(rawCourseId) : rawCourseId
    if (typeof courseId === 'string' && /^\d{1,20}$/.test(courseId.trim())) {
      claims.olat_course_id = courseId.trim()
    }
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
