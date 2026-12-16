import { prisma } from '@klicker-uzh/prisma'
import { NextResponse } from 'next/server'

// Fair-use throttle for the free base lane of participant chat. The base lane
// (GPT-6 Luna, also served when participant credits run out) has no credit
// limit, so this caps how many turns one participant can send across all
// chatbots per hour and per day. Counting persisted user messages keeps the
// limit shared across pods without extra infrastructure.

export const CHAT_FAIR_USE_LIMIT_REACHED = 'CHAT_FAIR_USE_LIMIT_REACHED'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

export type FairUseLimits = {
  hourlyTurns: number | null
  dailyTurns: number | null
}

export type FairUseDecision =
  | { allowed: true }
  | { allowed: false; window: 'hour' | 'day'; retryAfterMs: number }

function parseLimit(value: string | undefined): number | null {
  if (!value) return null
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

/** Limits from the environment; an unset or invalid value disables that window. */
export function getFairUseLimits(
  env: Record<string, string | undefined> = process.env
): FairUseLimits {
  return {
    hourlyTurns: parseLimit(env.CHAT_FAIR_USE_HOURLY_TURNS),
    dailyTurns: parseLimit(env.CHAT_FAIR_USE_DAILY_TURNS),
  }
}

/**
 * Decides whether one more turn fits, given the creation times of the
 * participant's recent user messages (any order, at most one day old).
 */
export function evaluateFairUse(
  limits: FairUseLimits,
  recentTurnTimes: Date[],
  now: Date
): FairUseDecision {
  const newestFirst = recentTurnTimes
    .map((time) => time.getTime())
    .filter((time) => now.getTime() - time < DAY_MS)
    .sort((a, b) => b - a)

  const check = (limit: number | null, windowMs: number) => {
    if (limit === null) return null
    const inWindow = newestFirst.filter(
      (time) => now.getTime() - time < windowMs
    )
    if (inWindow.length < limit) return null
    // The turn that leaves the window first is the limit-th newest one.
    const freeingTurn = inWindow[limit - 1] as number
    return Math.max(freeingTurn + windowMs - now.getTime(), 0)
  }

  const hourly = check(limits.hourlyTurns, HOUR_MS)
  if (hourly !== null) {
    return { allowed: false, window: 'hour', retryAfterMs: hourly }
  }
  const daily = check(limits.dailyTurns, DAY_MS)
  if (daily !== null) {
    return { allowed: false, window: 'day', retryAfterMs: daily }
  }
  return { allowed: true }
}

/** Checks the participant's fair-use budget; always allows when no limit is set. */
export async function checkFairUse(
  participantId: string,
  now = new Date(),
  limits = getFairUseLimits()
): Promise<FairUseDecision> {
  const take = Math.max(limits.hourlyTurns ?? 0, limits.dailyTurns ?? 0)
  if (take === 0) return { allowed: true }

  const recent = await prisma.chatMessage.findMany({
    where: {
      role: 'user',
      createdAt: { gte: new Date(now.getTime() - DAY_MS) },
      thread: { participantId },
    },
    orderBy: { createdAt: 'desc' },
    take,
    select: { createdAt: true },
  })

  return evaluateFairUse(
    limits,
    recent.map((message) => message.createdAt),
    now
  )
}

export function fairUseLimitResponse(
  decision: Extract<FairUseDecision, { allowed: false }>
) {
  const retryAfterSeconds = Math.ceil(decision.retryAfterMs / 1000)
  return NextResponse.json(
    {
      error: 'Fair-use limit reached',
      code: CHAT_FAIR_USE_LIMIT_REACHED,
      window: decision.window,
      retryAfterSeconds,
    },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
  )
}
