// Keep launch-target parsing and validation centralized so a future
// Provider.onDeepLinking(...) implementation can reuse the same contract.

const CUSTOM_REDIRECT_CLAIM_KEY = 'klicker_redirect_to'

export type LaunchTargetSource = 'custom' | 'query'

export type LaunchTargetFailureReason =
  | 'missing_target'
  | 'invalid_type'
  | 'invalid_url'
  | 'disallowed_host'

export type ResolveLaunchTargetResult =
  | { ok: true; source: LaunchTargetSource; target: URL }
  | {
      ok: false
      source: LaunchTargetSource | null
      reason: LaunchTargetFailureReason
      rawValue?: unknown
    }

export function resolveLaunchTarget(
  token: unknown,
  req: { query: Record<string, unknown> }
): ResolveLaunchTargetResult {
  const candidates: Array<{ source: LaunchTargetSource; value: unknown }> = [
    {
      source: 'custom',
      value: extractCustomRedirectTarget(token),
    },
    {
      source: 'query',
      value: req.query.redirectTo,
    },
  ]

  for (const candidate of candidates) {
    if (candidate.value == null) continue
    return validateLaunchTarget(candidate.value, candidate.source)
  }

  return {
    ok: false,
    source: null,
    reason: 'missing_target',
  }
}

export function validateLaunchTarget(
  rawValue: unknown,
  source: LaunchTargetSource
): ResolveLaunchTargetResult {
  if (typeof rawValue !== 'string') {
    return {
      ok: false,
      source,
      reason: 'invalid_type',
      rawValue,
    }
  }

  let target: URL
  try {
    target = new URL(rawValue)
  } catch {
    return {
      ok: false,
      source,
      reason: 'invalid_url',
      rawValue,
    }
  }

  // launch targets receive a bearer token in the URL, so only HTTPS is
  // accepted, independent of LTI_DEV_MODE (which controls ltijs cookie
  // validation, not the redirect target)
  if (target.protocol !== 'https:') {
    return {
      ok: false,
      source,
      reason: 'invalid_url',
      rawValue,
    }
  }

  const allowedDomains = getAllowedDomains()
  if (!isAllowedHost(target.hostname, allowedDomains)) {
    return {
      ok: false,
      source,
      reason: 'disallowed_host',
      rawValue,
    }
  }

  // "host." and "host" are the same server, but different origins: with the
  // dot, the audience secret lookup would miss and fall back to APP_SECRET
  target.hostname = normalizeHost(target.hostname)

  return {
    ok: true,
    source,
    target,
  }
}

export function appendJwt(target: URL, jwt: string): string {
  const url = new URL(target.toString())
  url.searchParams.set('jwt', jwt)
  return url.toString()
}

function extractCustomRedirectTarget(token: unknown): unknown {
  if (!isRecord(token)) return undefined

  const platformContext = token.platformContext
  if (!isRecord(platformContext)) return undefined

  const custom = platformContext.custom
  if (!isRecord(custom)) return undefined

  return custom[CUSTOM_REDIRECT_CLAIM_KEY]
}

export function isAllowedLaunchHost(host: string): boolean {
  return isAllowedHost(host, getAllowedDomains())
}

function getAllowedDomains(): string[] {
  const allowedDomains = [process.env.COOKIE_DOMAIN, process.env.DF_DOMAIN]
    .filter((domain): domain is string => typeof domain === 'string')
    .map((domain) => normalizeDomain(domain))
    .filter((domain) => domain.length > 0)

  if (allowedDomains.length === 0) {
    throw new Error(
      'No allowed LTI redirect domains configured. Please set at least one of COOKIE_DOMAIN or DF_DOMAIN environment variables.'
    )
  }

  return allowedDomains
}

function normalizeDomain(domain: string): string {
  let normalized = domain.trim().toLowerCase()

  while (normalized.startsWith('.')) {
    normalized = normalized.slice(1)
  }

  while (normalized.endsWith('.')) {
    normalized = normalized.slice(0, -1)
  }

  return normalized
}

function normalizeHost(host: string): string {
  let normalized = host.trim().toLowerCase()

  while (normalized.startsWith('.')) {
    normalized = normalized.slice(1)
  }

  while (normalized.endsWith('.')) {
    normalized = normalized.slice(0, -1)
  }

  return normalized
}

function isAllowedHost(host: string, allowedDomains: string[]): boolean {
  const normalizedHost = normalizeHost(host)
  return allowedDomains.some(
    (domain) =>
      normalizedHost === domain || normalizedHost.endsWith(`.${domain}`)
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// Bind chatbot handoffs to the activity selected by the verified LMS launch.
export function getChatbotLaunchBinding(
  target: URL
): { courseId: string; chatbotId: string } | undefined {
  const legacy = target.pathname.match(
    /^\/(?:[a-z]{2}\/)?course\/([0-9a-f-]{36})\/chatbot\/([0-9a-f-]{36})\/?$/i
  )
  if (legacy) return { courseId: legacy[1]!, chatbotId: legacy[2]! }
  if (target.pathname !== '/auth/lti') return undefined
  const courseId = target.searchParams.get('courseId')
  const chatbotId = target.searchParams.get('chatbotId')
  if (!courseId || !chatbotId) return undefined
  return { courseId, chatbotId }
}
