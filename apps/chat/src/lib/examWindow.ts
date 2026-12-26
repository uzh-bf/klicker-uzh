// The exam window as the participant sees it. The calculation itself lives in
// `@klicker-uzh/util/exam-window`, shared with the lecturer's exam monitor.

import type { ExamWindowPhase } from '@klicker-uzh/util/exam-window'

/** The window as the participant API sends it. */
export type ExamWindowPayload = {
  phase: ExamWindowPhase
  opensAt: string | null
  endsAt: string | null
  /** Duration including extra time, for a countdown before the first message. */
  durationMinutes: number | null
  /** Whether the first message already started the duration. */
  started: boolean
  /** Until when a failed last answer may be resent after the end. */
  retryUntil: string | null
  /** The question that may be resent then. */
  retryQuestionId: string | null
  serverNow: string
}

/** Remaining time at which the participant sees an ending-soon notice. */
export const EXAM_ENDING_SOON_MINUTES = 5

/**
 * The phase a participant sees now, from the window the server last sent.
 * `skewMs` is the server clock's offset from this browser, so the opening and
 * the end switch at the moments the server applies them. A window the server
 * already reported closed stays closed; `canResend` tells whether a failed last
 * answer may still be sent again then.
 */
export function readExamPhase(
  payload: ExamWindowPayload,
  skewMs: number,
  clientNow: Date
): { phase: ExamWindowPhase; canResend: boolean; serverNow: Date } {
  const serverNow = new Date(clientNow.getTime() + skewMs)
  const now = serverNow.getTime()
  if (payload.opensAt && now < Date.parse(payload.opensAt)) {
    return { phase: 'NOT_OPEN', canResend: false, serverNow }
  }
  if (
    payload.phase === 'CLOSED' ||
    (payload.endsAt && now >= Date.parse(payload.endsAt))
  ) {
    const canResend =
      payload.retryUntil !== null && now < Date.parse(payload.retryUntil)
    return { phase: 'CLOSED', canResend, serverNow }
  }
  return { phase: 'OPEN', canResend: false, serverNow }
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
    !isTime(candidate.retryUntil) ||
    (candidate.retryQuestionId !== null &&
      typeof candidate.retryQuestionId !== 'string') ||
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
