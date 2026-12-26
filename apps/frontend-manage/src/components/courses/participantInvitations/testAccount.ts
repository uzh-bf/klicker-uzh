const TEST_ACCOUNT_HEADERS = new Set(['istestaccount', 'testaccount'])
const YES = new Set(['true', 'yes', 'ja', '1', 'x'])
const NO = new Set(['false', 'no', 'nein', '0'])

/** Expects a header already lowercased and stripped of separators. */
export function isTestAccountHeader(normalizedHeader: string) {
  return TEST_ACCOUNT_HEADERS.has(normalizedHeader)
}

/**
 * Parses a test-account cell of the invitation CSV. An empty cell leaves the
 * stored mark untouched (null). Anything unclear is refused, because a student
 * marked by mistake would vanish from the exam counts.
 */
export function parseTestAccountCell(
  value: string
): { ok: true; isTestAccount: boolean | null } | { ok: false } {
  const normalized = value.trim().toLowerCase()
  if (normalized === '') return { ok: true, isTestAccount: null }
  if (YES.has(normalized)) return { ok: true, isTestAccount: true }
  if (NO.has(normalized)) return { ok: true, isTestAccount: false }
  return { ok: false }
}
