import { describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ chatMessageFindMany: vi.fn() }))

vi.mock('@klicker-uzh/prisma', () => ({
  prisma: { chatMessage: { findMany: mocks.chatMessageFindMany } },
}))

import {
  checkFairUse,
  evaluateFairUse,
  getFairUseLimits,
} from '../src/services/fairUse'

const now = new Date('2027-03-01T12:00:00Z')
const minutesAgo = (minutes: number) =>
  new Date(now.getTime() - minutes * 60 * 1000)

describe('fair-use throttle', () => {
  test('ignores unset or invalid limits', () => {
    expect(
      getFairUseLimits({
        CHAT_FAIR_USE_HOURLY_TURNS: '30',
        CHAT_FAIR_USE_DAILY_TURNS: 'none',
      })
    ).toEqual({ hourlyTurns: 30, dailyTurns: null })
  })

  test('allows a turn below both limits', () => {
    const decision = evaluateFairUse(
      { hourlyTurns: 3, dailyTurns: 5 },
      [minutesAgo(1), minutesAgo(90)],
      now
    )
    expect(decision).toEqual({ allowed: true })
  })

  test('blocks at the hourly limit until the oldest counted turn ages out', () => {
    const decision = evaluateFairUse(
      { hourlyTurns: 2, dailyTurns: null },
      [minutesAgo(5), minutesAgo(20), minutesAgo(70)],
      now
    )
    expect(decision).toEqual({
      allowed: false,
      window: 'hour',
      retryAfterMs: 40 * 60 * 1000,
    })
  })

  test('blocks at the daily limit when the hour is still free', () => {
    const decision = evaluateFairUse(
      { hourlyTurns: 10, dailyTurns: 2 },
      [minutesAgo(120), minutesAgo(600), minutesAgo(1500)],
      now
    )
    expect(decision).toMatchObject({ allowed: false, window: 'day' })
  })

  test('skips the database when no limit is configured', async () => {
    const decision = await checkFairUse('participant', now, {
      hourlyTurns: null,
      dailyTurns: null,
    })
    expect(decision).toEqual({ allowed: true })
    expect(mocks.chatMessageFindMany).not.toHaveBeenCalled()
  })
})
