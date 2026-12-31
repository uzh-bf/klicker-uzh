export const MAX_EXTRA_TIME_MINUTES = 240

const EXTRA_TIME_HEADERS = new Set(['extratimeminutes', 'extratime'])

/** Expects a header already lowercased and stripped of separators. */
export function isExtraTimeHeader(normalizedHeader: string) {
  return EXTRA_TIME_HEADERS.has(normalizedHeader)
}

/**
 * Parses an extra-time cell of the invitation CSV. An empty cell leaves the
 * stored value untouched (null) and zero clears it, so importing a file again
 * cannot drop a student's extra time by omission.
 */
export function parseExtraTimeCell(
  value: string
): { ok: true; minutes: number | null } | { ok: false } {
  const parsed = parseExtraTimeInput(value)
  if (!parsed.ok || value.trim() === '') return parsed
  return { ok: true, minutes: parsed.minutes ?? 0 }
}

/**
 * Parses the extra-time field of an invitation. An empty field and zero both
 * clear the extra time (null); anything else must be whole minutes within
 * the server's limit.
 */
export function parseExtraTimeInput(
  value: string
): { ok: true; minutes: number | null } | { ok: false } {
  const trimmed = value.trim()
  if (trimmed === '') return { ok: true, minutes: null }
  const minutes = Number(trimmed)
  if (
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    minutes > MAX_EXTRA_TIME_MINUTES
  ) {
    return { ok: false }
  }
  return { ok: true, minutes: minutes === 0 ? null : minutes }
}
