import type { AddressInfo } from 'node:net'
import { createLogger } from '@klicker-uzh/logging/node'
import {
  SECRET_BALLOT_EVENT,
  SECRET_BALLOT_RECEIPT,
  secretVoteKeys,
} from '@klicker-uzh/util'
import { Redis } from 'ioredis'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import {
  createResponseServer,
  type ResponseServerDependencies,
  validateResponseServerConfig,
} from '../src/server.js'

const LIVE_QUIZ_ID = '11111111-1111-4111-8111-111111111111'
const PARTICIPANT_ID = '22222222-2222-4222-8222-222222222222'
const SUBMISSION_ID = '33333333-3333-4333-8333-333333333333'
const CORRELATION_TOKEN = 'correlation-token-sensitive'
const PARTICIPANT_TOKEN = 'participant-token-sensitive'
const RAW_ANSWER = 'answer-that-must-not-be-logged'

const servers: ReturnType<typeof createResponseServer>[] = []
const logRecords: Record<string, unknown>[] = []

afterEach(async () => {
  vi.restoreAllMocks()
  logRecords.length = 0
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve()))
          )
      )
  )
})

function dependencies(
  overrides: Partial<ResponseServerDependencies> = {}
): ResponseServerDependencies {
  return {
    assessmentMode: true,
    allowedOrigins: [],
    appSecret: 'test-secret',
    assessmentApiOrigin: 'https://assessment-api.example.org',
    authOrigin: 'https://auth.example.org',
    now: () => new Date('2026-08-12T12:00:00.000Z'),
    logger: createLogger(
      { service: 'response-api-test', environment: 'production' },
      {
        write(line) {
          logRecords.push(JSON.parse(line) as Record<string, unknown>)
        },
      }
    ),
    pushEvent: vi.fn().mockResolvedValue({ eventId: 'hatchet-event-1' }),
    verifyToken: vi.fn(async (token) => {
      if (token === CORRELATION_TOKEN) {
        return {
          sub: PARTICIPANT_ID,
          liveQuizId: LIVE_QUIZ_ID,
          instanceId: 7,
          execution: 1,
        }
      }
      if (token === PARTICIPANT_TOKEN) {
        return {
          sub: PARTICIPANT_ID,
          role: 'PARTICIPANT',
          scope: 'EDUID',
        }
      }
      throw new Error('invalid token')
    }),
    ...overrides,
  }
}

async function startServer(deps: ResponseServerDependencies) {
  const server = createResponseServer(deps)
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address() as AddressInfo
  return `http://127.0.0.1:${address.port}`
}

async function submit(baseUrl: string, submissionId = SUBMISSION_ID) {
  return fetch(`${baseUrl}/AddResponse`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: `next-auth.participant-session-token=${PARTICIPANT_TOKEN}`,
    },
    body: JSON.stringify({
      submissionId,
      correlationKey: CORRELATION_TOKEN,
      liveQuizId: LIVE_QUIZ_ID,
      instanceId: 7,
      response: { value: RAW_ANSWER },
    }),
  })
}

describe('assessment response receipt', () => {
  it('fails startup when required assessment configuration is missing', () => {
    expect(() =>
      validateResponseServerConfig(
        dependencies({
          allowedOrigins: [],
          appSecret: '',
          assessmentApiOrigin: undefined,
          authOrigin: undefined,
        })
      )
    ).toThrow(
      'Assessment response API configuration is incomplete: APP_SECRET, APP_ORIGIN_ASSESSMENT_API, APP_ORIGIN_AUTH, CORS_ALLOWED_ORIGINS'
    )
  })

  it('acknowledges only after Hatchet returns an event ID', async () => {
    const deps = dependencies()
    const baseUrl = await startServer(deps)

    const response = await submit(baseUrl)
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({
      status: 'response_submitted',
      submissionId: SUBMISSION_ID,
      responseTimestamp: Date.parse('2026-08-12T12:00:00.000Z'),
      hatchetEventId: 'hatchet-event-1',
    })
    expect(deps.pushEvent).toHaveBeenCalledWith(
      'response-received:assessment',
      expect.objectContaining({
        submissionId: SUBMISSION_ID,
        correlationId: SUBMISSION_ID,
        participantId: PARTICIPANT_ID,
        receivedAt: '2026-08-12T12:00:00.000Z',
        blockExecution: 1,
        transportAttemptedAt: '2026-08-12T12:00:00.000Z',
      }),
      { additionalMetadata: { submissionId: SUBMISSION_ID } }
    )
  })

  it('reuses the caller submission ID across a lost-response resend', async () => {
    const pushEvent = vi
      .fn()
      .mockResolvedValueOnce({ eventId: 'hatchet-event-1' })
      .mockResolvedValueOnce({ eventId: 'hatchet-event-2' })
    const deps = dependencies({ pushEvent })
    const baseUrl = await startServer(deps)

    const first = await submit(baseUrl)
    const second = await submit(baseUrl)

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(pushEvent).toHaveBeenCalledTimes(2)
    expect(pushEvent.mock.calls.map((call) => call[1])).toEqual([
      expect.objectContaining({ submissionId: SUBMISSION_ID }),
      expect.objectContaining({ submissionId: SUBMISSION_ID }),
    ])
    expect(await second.json()).toEqual(
      expect.objectContaining({
        submissionId: SUBMISSION_ID,
        hatchetEventId: 'hatchet-event-2',
      })
    )
  })

  it('answers 208 without transport when the participant already has a recorded answer', async () => {
    const otherSubmissionId = '0d1f7a8e-5b2c-4d3e-9f40-112233445566'
    const findRecordedSubmission = vi.fn().mockResolvedValue(otherSubmissionId)
    const deps = dependencies({ findRecordedSubmission })
    const baseUrl = await startServer(deps)

    const response = await submit(baseUrl)

    expect(response.status).toBe(208)
    expect(findRecordedSubmission).toHaveBeenCalledWith(
      `lq:${LIVE_QUIZ_ID}:i:7:participants`,
      `1:${PARTICIPANT_ID}`
    )
    expect(deps.pushEvent).not.toHaveBeenCalled()
  })

  it('still transports a retry of the recorded submission and fails open on lookup errors', async () => {
    const retry = dependencies({
      findRecordedSubmission: vi.fn().mockResolvedValue(SUBMISSION_ID),
    })
    const unavailable = dependencies({
      findRecordedSubmission: vi
        .fn()
        .mockRejectedValue(new Error('synthetic cache outage')),
    })

    const retryResponse = await submit(await startServer(retry))
    const unavailableResponse = await submit(await startServer(unavailable))

    expect(retryResponse.status).toBe(200)
    expect(unavailableResponse.status).toBe(200)
    expect(retry.pushEvent).toHaveBeenCalledTimes(1)
    expect(unavailable.pushEvent).toHaveBeenCalledTimes(1)
  })

  it('returns a retryable 503 and does not report success on Hatchet failure', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    const deps = dependencies({
      pushEvent: vi.fn().mockRejectedValue(new Error('transport details')),
    })
    const baseUrl = await startServer(deps)

    const response = await submit(baseUrl)
    const body = await response.json()

    expect(response.status).toBe(503)
    expect(body).toEqual({
      error: 'submission_transport_unavailable',
      submissionId: SUBMISSION_ID,
    })
    const serializedLogs = JSON.stringify(errorLog.mock.calls)
    expect(serializedLogs).not.toContain(RAW_ANSWER)
    expect(serializedLogs).not.toContain(CORRELATION_TOKEN)
    expect(serializedLogs).not.toContain(PARTICIPANT_TOKEN)
    expect(serializedLogs).not.toContain('transport details')
  })

  it.each([
    undefined,
    -1,
    1.5,
    '1',
  ])('rejects an invalid signed execution claim %s before transport', async (execution) => {
    const deps = dependencies({
      verifyToken: vi.fn().mockResolvedValue({
        instanceId: 7,
        liveQuizId: LIVE_QUIZ_ID,
        execution,
      }),
    })
    const response = await submit(await startServer(deps))
    expect(response.status).toBe(400)
    expect(deps.pushEvent).not.toHaveBeenCalled()
  })

  it('rejects invalid submission IDs before transport', async () => {
    const deps = dependencies()
    const baseUrl = await startServer(deps)

    const response = await submit(baseUrl, 'not-a-uuid')

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'invalid_submission_id' })
    expect(deps.pushEvent).not.toHaveBeenCalled()
  })

  it('rejects malformed assessment scope before token verification', async () => {
    const deps = dependencies()
    const baseUrl = await startServer(deps)
    const response = await fetch(`${baseUrl}/AddResponse`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: `next-auth.participant-session-token=${PARTICIPANT_TOKEN}`,
      },
      body: JSON.stringify({
        submissionId: SUBMISSION_ID,
        correlationKey: CORRELATION_TOKEN,
        liveQuizId: 'not-a-uuid',
        instanceId: '7',
        response: { value: RAW_ANSWER },
      }),
    })

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'missing_response' })
    expect(deps.verifyToken).not.toHaveBeenCalled()
    expect(deps.pushEvent).not.toHaveBeenCalled()
  })

  it('rejects a missing participant session before transport', async () => {
    const deps = dependencies()
    const baseUrl = await startServer(deps)
    const response = await fetch(`${baseUrl}/AddResponse`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        submissionId: SUBMISSION_ID,
        correlationKey: CORRELATION_TOKEN,
        liveQuizId: LIVE_QUIZ_ID,
        instanceId: 7,
        response: { value: RAW_ANSWER },
      }),
    })

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      error: 'missing_invalid_assessment_cookie',
    })
    expect(deps.pushEvent).not.toHaveBeenCalled()
  })

  it('rejects a secret-vote submission without the assessment Redis and never sends it down the assessment path', async () => {
    const verifyToken = dependencies().verifyToken
    const deps = dependencies({
      verifyToken: vi.fn(async (token, secret, options) => {
        const payload = await verifyToken(token, secret, options)
        return token === CORRELATION_TOKEN
          ? { ...payload, secret: true }
          : payload
      }),
    })
    const baseUrl = await startServer(deps)

    const response = await submit(baseUrl)

    expect(response.status).toBe(503)
    expect(deps.pushEvent).not.toHaveBeenCalled()
  })
})

describe('regular response transport', () => {
  it('answers 500 instead of crashing when Hatchet publication fails', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      const deps = dependencies({
        assessmentMode: false,
        pushEvent: vi.fn().mockRejectedValue(new Error('transport details')),
      })
      const baseUrl = await startServer(deps)

      const response = await fetch(`${baseUrl}/AddResponse`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          liveQuizId: LIVE_QUIZ_ID,
          instanceId: 7,
          response: { value: RAW_ANSWER },
        }),
      })

      expect(response.status).toBe(500)
      expect(await response.json()).toEqual({ error: 'Internal server error' })
      await new Promise((resolve) => setImmediate(resolve))
      expect(unhandled).not.toHaveBeenCalled()
      expect(JSON.stringify(logRecords)).not.toContain(RAW_ANSWER)
    } finally {
      process.off('unhandledRejection', unhandled)
    }
  })
})

// Runs against a real assessment Redis (CI provides one); ADR 0058
describe.runIf(Boolean(process.env.REDIS_ASSESSMENT_HOST))(
  'secret-vote ballots',
  () => {
    const OTHER_PARTICIPANT_ID = '44444444-4444-4444-8444-444444444444'
    const SECOND_SUBMISSION_ID = '55555555-5555-4555-8555-555555555555'
    const redis = new Redis({
      host: process.env.REDIS_ASSESSMENT_HOST,
      port: Number(process.env.REDIS_ASSESSMENT_PORT ?? 6381),
    })
    const keys = secretVoteKeys({
      liveQuizId: LIVE_QUIZ_ID,
      instanceId: 7,
      execution: 1,
    })

    afterEach(async () => {
      await redis.del(
        keys.meta,
        keys.eligible,
        keys.voted,
        keys.accepted,
        keys.closed,
        keys.lock(PARTICIPANT_ID)
      )
    })

    afterAll(async () => {
      await redis.quit()
    })

    async function openRound(electorate = [PARTICIPANT_ID]) {
      await redis.hset(keys.meta, 'choiceCount', 3)
      await redis.zadd(keys.eligible, ...electorate.flatMap((id) => [0, id]))
    }

    function secretDependencies(
      overrides: Partial<ResponseServerDependencies> = {}
    ) {
      const base = dependencies()
      return dependencies({
        secretVoteRedis: redis,
        verifyToken: vi.fn(async (token, secret, options) => {
          const payload = await base.verifyToken(token, secret, options)
          return token === CORRELATION_TOKEN
            ? { ...payload, secret: true }
            : payload
        }),
        ...overrides,
      })
    }

    // the PWA sends every displayed choice and flags the selected one
    function selection(...selected: number[]) {
      return [0, 1, 2].map((ix) => ({ ix, selected: selected.includes(ix) }))
    }

    async function vote(
      baseUrl: string,
      {
        choices = selection(1) as unknown,
        submissionId = SUBMISSION_ID,
      }: { choices?: unknown; submissionId?: string } = {}
    ) {
      return fetch(`${baseUrl}/AddResponse`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: `next-auth.participant-session-token=${PARTICIPANT_TOKEN}`,
        },
        body: JSON.stringify({
          submissionId,
          correlationKey: CORRELATION_TOKEN,
          liveQuizId: LIVE_QUIZ_ID,
          instanceId: 7,
          response: { choices },
        }),
      })
    }

    it('accepts one ballot without identity and marks the voter', async () => {
      await openRound()
      const deps = secretDependencies()
      const response = await vote(await startServer(deps))

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        status: 'response_submitted',
        submissionId: SUBMISSION_ID,
        responseTimestamp: Date.parse('2026-08-12T12:00:00.000Z'),
        hatchetEventId: SECRET_BALLOT_RECEIPT,
      })
      expect(deps.pushEvent).toHaveBeenCalledTimes(1)
      expect(vi.mocked(deps.pushEvent).mock.calls[0]).toEqual([
        SECRET_BALLOT_EVENT,
        {
          liveQuizId: LIVE_QUIZ_ID,
          instanceId: 7,
          blockExecution: 1,
          choice: 1,
          submissionId: SUBMISSION_ID,
        },
      ])
      expect(await redis.zrange(keys.voted, 0, -1)).toEqual([PARTICIPANT_ID])
      expect(await redis.get(keys.accepted)).toBe('1')
      expect(await redis.exists(keys.lock(PARTICIPANT_ID))).toBe(0)
      const serializedLogs = JSON.stringify(logRecords)
      expect(serializedLogs).not.toContain(PARTICIPANT_ID)
      expect(serializedLogs).not.toContain(SUBMISSION_ID)
    })

    it('answers a second vote with 208 and does not push it', async () => {
      await openRound()
      const deps = secretDependencies()
      const baseUrl = await startServer(deps)
      await vote(baseUrl)

      const second = await vote(baseUrl, {
        choices: selection(2),
        submissionId: SECOND_SUBMISSION_ID,
      })

      expect(second.status).toBe(208)
      expect(await second.json()).toEqual({
        status: 'response_recorded_before',
        submissionId: SECOND_SUBMISSION_ID,
      })
      expect(deps.pushEvent).toHaveBeenCalledTimes(1)
      expect(await redis.get(keys.accepted)).toBe('1')
    })

    it.each([
      ['an ineligible participant', [OTHER_PARTICIPANT_ID], false],
      ['a closed round', [PARTICIPANT_ID], true],
    ])('rejects %s with 401', async (_label, electorate, closed) => {
      await openRound(electorate)
      if (closed) await redis.set(keys.closed, '1')
      const deps = secretDependencies()

      const response = await vote(await startServer(deps))

      expect(response.status).toBe(401)
      expect(deps.pushEvent).not.toHaveBeenCalled()
      expect(await redis.exists(keys.voted)).toBe(0)
    })

    it('rejects a round without Redis state with 401', async () => {
      const deps = secretDependencies()
      const response = await vote(await startServer(deps))
      expect(response.status).toBe(401)
      expect(deps.pushEvent).not.toHaveBeenCalled()
    })

    it.each([
      [[{ ix: 3, selected: true }]],
      [selection(0, 1)],
      [selection()],
      [[]],
      [[{ ix: 1.5, selected: true }]],
      [[{ ix: '1', selected: true }]],
      [[{ ix: 1, selected: 'true' }]],
      [
        [
          { ix: 1, selected: true },
          { ix: 1, selected: false },
        ],
      ],
      [[1]],
    ])('rejects the choice %j before transport', async (choices) => {
      await openRound()
      const deps = secretDependencies()
      const response = await vote(await startServer(deps), { choices })
      expect(response.status).toBe(400)
      expect(deps.pushEvent).not.toHaveBeenCalled()
      expect(await redis.exists(keys.lock(PARTICIPANT_ID))).toBe(0)
    })

    it('releases the voter after a failed push so the retry counts once', async () => {
      await openRound()
      const pushEvent = vi
        .fn()
        .mockRejectedValueOnce(new Error('transport details'))
        .mockResolvedValueOnce({ eventId: 'hatchet-event-1' })
      const baseUrl = await startServer(secretDependencies({ pushEvent }))

      const failed = await vote(baseUrl)
      expect(failed.status).toBe(503)
      expect(await failed.json()).toEqual({
        error: 'submission_transport_unavailable',
        submissionId: SUBMISSION_ID,
      })
      expect(await redis.exists(keys.voted)).toBe(0)

      const retried = await vote(baseUrl)
      expect(retried.status).toBe(200)
      expect(pushEvent).toHaveBeenCalledTimes(2)
      expect(await redis.zrange(keys.voted, 0, -1)).toEqual([PARTICIPANT_ID])
      expect(await redis.get(keys.accepted)).toBe('1')
      expect(JSON.stringify(logRecords)).not.toContain('transport details')
    })

    it('leaves no Redis state behind when the push outlasts the finalisation', async () => {
      await openRound()
      let release!: () => void
      const held = new Promise<void>((resolve) => {
        release = resolve
      })
      const pushEvent = vi.fn(async () => {
        await held
        return { eventId: 'hatchet-event-1' }
      })
      const baseUrl = await startServer(secretDependencies({ pushEvent }))

      const pending = vote(baseUrl)
      await vi.waitFor(() => expect(pushEvent).toHaveBeenCalledTimes(1))
      // the finalisation deletes the round's keys while the push is in flight
      await redis.del(keys.meta, keys.eligible, keys.voted, keys.accepted)
      release()

      expect((await pending).status).toBe(200)
      expect(await redis.exists(keys.voted, keys.accepted)).toBe(0)
      expect(await redis.exists(keys.lock(PARTICIPANT_ID))).toBe(0)
    })

    it('lets only one of two concurrent submissions through', async () => {
      await openRound()
      let release!: () => void
      const held = new Promise<void>((resolve) => {
        release = resolve
      })
      const pushEvent = vi.fn(async () => {
        await held
        return { eventId: 'hatchet-event-1' }
      })
      const baseUrl = await startServer(secretDependencies({ pushEvent }))

      const first = vote(baseUrl)
      await vi.waitFor(() => expect(pushEvent).toHaveBeenCalledTimes(1))
      const second = await vote(baseUrl, {
        submissionId: SECOND_SUBMISSION_ID,
      })
      release()

      expect(second.status).toBe(503)
      expect((await first).status).toBe(200)
      expect(pushEvent).toHaveBeenCalledTimes(1)
      expect(await redis.get(keys.accepted)).toBe('1')
    })
  }
)
