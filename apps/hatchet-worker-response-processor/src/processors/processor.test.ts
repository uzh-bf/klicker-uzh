import { signJWT } from '@klicker-uzh/util'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { redis, transaction } = vi.hoisted(() => {
  const transaction = {
    hset: vi.fn(),
    hincrby: vi.fn(),
    set: vi.fn(),
    zrem: vi.fn(),
    discard: vi.fn(),
    exec: vi.fn(async () => []),
  }
  return {
    transaction,
    redis: {
      get: vi.fn(async () => null),
      set: vi.fn(async () => 'OK'),
      eval: vi.fn(async () => ''),
      zrem: vi.fn(async () => 1),
      hexists: vi.fn(async () => 0),
      hgetall: vi.fn(async () => ({
        type: 'QR_SCAN',
        sessionBlockId: '7',
        basePoints: 'true',
        pointsMultiplier: '1',
      })),
      multi: () => transaction,
      pipeline: () => transaction,
    },
  }
})

vi.mock('../redis.js', () => ({ getRedis: () => redis }))

import { processResponseMessage } from './processor.js'

const APP_SECRET = 'response-processor-test-secret'
const code = 'AbCdEf12_-34'
const ctx = {
  logger: { info: vi.fn(), error: vi.fn() },
  cancel: vi.fn(),
} as any

async function scanMessage(messageId: string) {
  const token = await signJWT(
    { sub: 'participant-1', role: 'PARTICIPANT' } as any,
    APP_SECRET
  )
  return {
    messageId,
    sessionId: 'quiz-1',
    blockId: 7,
    instanceId: '11',
    response: { value: code } as any,
    cookie: `participant_token=${token}`,
    responseTimestamp: 1_000,
  }
}

describe('QR scan responses of live quiz escape rooms', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.APP_SECRET = APP_SECRET
  })

  it('records a verified scan with points and without storing the code', async () => {
    const message = await scanMessage('escape:attempt-1:11')

    await expect(processResponseMessage(message, ctx)).resolves.toEqual({
      status: 200,
    })

    expect(transaction.hincrby).toHaveBeenCalledWith(
      'lq:quiz-1:i:11:results',
      'participants',
      1
    )
    const points = transaction.hincrby.mock.calls.find(
      ([key]) => key === 'lq:quiz-1:lb'
    )
    expect(points?.[1]).toBe('participant-1')
    expect(points?.[2]).toBeGreaterThan(0)
    expect(JSON.stringify(transaction.hset.mock.calls)).not.toContain(code)
  })

  it('does not award points for a scan outside the verified path', async () => {
    const message = await scanMessage('unverified')

    await expect(processResponseMessage(message, ctx)).resolves.toEqual({
      status: 400,
    })
    expect(transaction.exec).not.toHaveBeenCalled()
  })
})
