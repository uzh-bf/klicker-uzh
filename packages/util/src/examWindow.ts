// The exam window of an assessment chatbot, shared by the exam chat, which
// admits turns with it, and the lecturer's exam monitor, so both reach the same
// phase and personal end. Free of runtime dependencies: browser bundles import
// it through its own package entry.

/** The exam chat aborts an answer that has not finished after this time. */
export const EXAM_ANSWER_DEADLINE_SECONDS = 120

/**
 * An answer still in progress after this time is abandoned. The margin over
 * the deadline covers storing the final state.
 */
export const EXAM_ANSWER_ABANDONED_MS =
  (EXAM_ANSWER_DEADLINE_SECONDS + 30) * 1000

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
