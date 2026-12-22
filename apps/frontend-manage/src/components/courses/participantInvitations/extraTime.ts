export const MAX_EXTRA_TIME_MINUTES = 240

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
