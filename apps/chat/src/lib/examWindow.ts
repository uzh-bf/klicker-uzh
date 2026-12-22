// The exam window of an assessment chatbot, shared by the server guard that
// admits exam turns and the participant countdown, so both reach the same
// phase and end time.

/** A failed last answer may be resent this long after the personal end. */
export const EXAM_RETRY_GRACE_MS = 2 * 60_000

export type ExamWindowSettings = {
  opensAt: Date | null
  closesAt: Date | null
  /** Minutes from the student's first message until their personal end. */
  durationMinutes: number | null
}

export type ExamWindowPhase = 'NOT_OPEN' | 'OPEN' | 'CLOSED'

export type ExamWindow = {
  phase: ExamWindowPhase
  opensAt: Date | null
  /** The student's personal end; null while nothing bounds it yet. */
  endsAt: Date | null
}

/** Whether any setting bounds the window; without one the bot is open. */
export function hasExamWindow(settings: ExamWindowSettings): boolean {
  return (
    settings.opensAt !== null ||
    settings.closesAt !== null ||
    settings.durationMinutes !== null
  )
}

/**
 * The student's personal end: the earlier of the closing time and their first
 * message plus the duration, each extended by their extra time. A setting
 * that is null, or a duration before the first message, adds no bound.
 */
export function resolveExamEnd(
  settings: ExamWindowSettings,
  extraTimeMinutes: number | null,
  startedAt: Date | null
): Date | null {
  const extraMs = Math.max(0, extraTimeMinutes ?? 0) * 60_000
  const bounds: number[] = []
  if (settings.closesAt) bounds.push(settings.closesAt.getTime() + extraMs)
  if (settings.durationMinutes !== null && startedAt) {
    bounds.push(
      startedAt.getTime() + settings.durationMinutes * 60_000 + extraMs
    )
  }
  return bounds.length > 0 ? new Date(Math.min(...bounds)) : null
}

export function resolveExamWindow({
  settings,
  extraTimeMinutes,
  startedAt,
  now,
}: {
  settings: ExamWindowSettings
  extraTimeMinutes: number | null
  startedAt: Date | null
  now: Date
}): ExamWindow {
  const endsAt = resolveExamEnd(settings, extraTimeMinutes, startedAt)
  const phase: ExamWindowPhase =
    settings.opensAt && now.getTime() < settings.opensAt.getTime()
      ? 'NOT_OPEN'
      : endsAt && now.getTime() >= endsAt.getTime()
        ? 'CLOSED'
        : 'OPEN'
  return { phase, opensAt: settings.opensAt, endsAt }
}

/**
 * After the personal end, a student whose last answer failed before that end
 * may resend it for a short while. New questions after a completed answer are
 * never admitted.
 */
export function isExamRetryAdmissible({
  window,
  lastAnswerFailedAt,
  now,
}: {
  window: ExamWindow
  lastAnswerFailedAt: Date | null
  now: Date
}): boolean {
  if (window.phase !== 'CLOSED' || !window.endsAt || !lastAnswerFailedAt) {
    return false
  }
  const endMs = window.endsAt.getTime()
  return (
    lastAnswerFailedAt.getTime() < endMs &&
    now.getTime() < endMs + EXAM_RETRY_GRACE_MS
  )
}

/** The window as the participant API sends it. */
export type ExamWindowPayload = {
  phase: ExamWindowPhase
  opensAt: string | null
  endsAt: string | null
  /** Duration including extra time, for a countdown before the first message. */
  durationMinutes: number | null
  /** Whether the first message already started the duration. */
  started: boolean
  serverNow: string
}

/** Remaining time at which the participant sees an ending-soon notice. */
export const EXAM_ENDING_SOON_MINUTES = 5

/**
 * The phase a participant sees now, from the window the server last sent.
 * `skewMs` is the server clock's offset from this browser, so the opening and
 * the end switch at the moments the server applies them. A window the server
 * already reported closed stays closed.
 */
export function readExamPhase(
  payload: ExamWindowPayload,
  skewMs: number,
  clientNow: Date
): { phase: ExamWindowPhase; serverNow: Date } {
  const serverNow = new Date(clientNow.getTime() + skewMs)
  const now = serverNow.getTime()
  if (payload.opensAt && now < Date.parse(payload.opensAt)) {
    return { phase: 'NOT_OPEN', serverNow }
  }
  if (
    payload.phase === 'CLOSED' ||
    (payload.endsAt && now >= Date.parse(payload.endsAt))
  ) {
    return { phase: 'CLOSED', serverNow }
  }
  return { phase: 'OPEN', serverNow }
}

/** Whole minutes until `target`, rounded up; never negative. */
export function minutesUntil(target: string, serverNow: Date): number {
  return Math.max(
    0,
    Math.ceil((Date.parse(target) - serverNow.getTime()) / 60_000)
  )
}

/** Reads the window from an API payload; null when it is absent or invalid. */
export function parseExamWindowPayload(
  value: unknown
): ExamWindowPayload | null {
  if (!value || typeof value !== 'object') return null
  const candidate = value as Record<string, unknown>
  const isTime = (field: unknown) =>
    field === null ||
    (typeof field === 'string' && !Number.isNaN(Date.parse(field)))
  if (
    (candidate.phase !== 'NOT_OPEN' &&
      candidate.phase !== 'OPEN' &&
      candidate.phase !== 'CLOSED') ||
    !isTime(candidate.opensAt) ||
    !isTime(candidate.endsAt) ||
    typeof candidate.serverNow !== 'string' ||
    Number.isNaN(Date.parse(candidate.serverNow)) ||
    typeof candidate.started !== 'boolean' ||
    (candidate.durationMinutes !== null &&
      typeof candidate.durationMinutes !== 'number')
  ) {
    return null
  }
  return candidate as ExamWindowPayload
}
