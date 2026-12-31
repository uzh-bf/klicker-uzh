import type { AddressInfo } from 'node:net'
import { createLogger } from '@klicker-uzh/logging/node'
import { COOKIE_NAMES, cookieName } from '@klicker-uzh/util'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
  vi.unstubAllEnvs()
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

async function submit(
  baseUrl: string,
  submissionId = SUBMISSION_ID,
  cookie = `next-auth.participant-session-token=${PARTICIPANT_TOKEN}`
) {
  return fetch(`${baseUrl}/AddResponse`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie,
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
  it('accepts only an unambiguous participant session from this deployment', async () => {
    vi.stubEnv('KLICKER_COOKIE_NAMESPACE', 'quiz-test')
    const deps = dependencies()
    const baseUrl = await startServer(deps)
    const raw = COOKIE_NAMES.NEXT_AUTH_PARTICIPANT_SESSION
    const name = cookieName(raw)
    const valid = `${name}=${PARTICIPANT_TOKEN}`
    for (const header of [
      `${raw}=${PARTICIPANT_TOKEN}`,
      `${valid}; ${name}=other`,
      `${name}=other; ${valid}`,
    ]) {
      const response = await submit(baseUrl, SUBMISSION_ID, header)
      expect(response.status).toBe(401)
    }
    expect(deps.pushEvent).not.toHaveBeenCalled()
    const accepted = await submit(baseUrl, SUBMISSION_ID, valid)
    expect(accepted.status).toBe(200)
    expect(deps.pushEvent).toHaveBeenCalledTimes(1)
  })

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
})

describe('regular response transport', () => {
  it('forwards only the scoped participant cookies to the authenticated worker', async () => {
    vi.stubEnv('KLICKER_COOKIE_NAMESPACE', 'quiz-test')
    const deps = dependencies({ assessmentMode: false })
    const baseUrl = await startServer(deps)
    const participant = `${cookieName(COOKIE_NAMES.PARTICIPANT_TOKEN)}=participant`
    const temporary = `${cookieName(COOKIE_NAMES.TEMPORARY_PARTICIPANT_TOKEN)}=temporary`
    const response = await submit(
      baseUrl,
      SUBMISSION_ID,
      `participant_token=unscoped; ${temporary}; unrelated=value; ${participant}`
    )
    expect(response.status).toBe(200)
    expect(deps.pushEvent).toHaveBeenCalledWith(
      'response-received:authenticated',
      expect.objectContaining({ cookie: `${participant}; ${temporary}` })
    )
  })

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
