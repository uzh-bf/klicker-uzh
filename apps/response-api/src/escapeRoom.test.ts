import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  grade: vi.fn(),
  verifyJWT: vi.fn(),
  push: vi.fn(),
  findInstance: vi.fn(),
  findInstances: vi.fn(),
  findAttempt: vi.fn(),
  updateAttempt: vi.fn(),
  updateAttempts: vi.fn(),
}))

vi.mock('@klicker-uzh/grading', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@klicker-uzh/grading')>()),
  gradeQuestionSC: mocks.grade,
  gradeQuestionMC: mocks.grade,
  gradeQuestionKPRIM: mocks.grade,
  gradeQuestionNumerical: mocks.grade,
  gradeQuestionFreeText: mocks.grade,
}))
vi.mock('@klicker-uzh/hatchet', () => ({
  hatchetClient: { events: { push: mocks.push } },
}))
vi.mock('@klicker-uzh/prisma', () => ({
  prisma: {
    elementInstance: {
      findUnique: mocks.findInstance,
      findMany: mocks.findInstances,
    },
    escapeRoomAttempt: {
      findUnique: mocks.findAttempt,
      update: mocks.updateAttempt,
      updateMany: mocks.updateAttempts,
    },
  },
}))
vi.mock('@klicker-uzh/util', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@klicker-uzh/util')>()),
  verifyJWT: mocks.verifyJWT,
}))

import { setCorsHeaders } from './cors.js'
import { handleEscapeRoomValidation } from './escapeRoom.js'

function responseRecorder() {
  const result = {
    statusCode: 0,
    body: '',
    headers: new Map<string, unknown>(),
  }
  return {
    result,
    response: {
      setHeader: (key: string, value: unknown) =>
        result.headers.set(key, value),
      end: (body: string) => {
        result.body = body
      },
      get statusCode() {
        return result.statusCode
      },
      set statusCode(value: number) {
        result.statusCode = value
      },
    } as any,
  }
}

function redisMock() {
  const sets = new Map<string, Set<string>>()
  const claims = new Map<string, string>()
  const sortedSets = new Map<string, Set<string>>()
  const transaction = {
    incr: vi.fn().mockReturnThis(),
    expire: vi.fn().mockReturnThis(),
    zadd: vi.fn((key: string, _score: number, value: string) => {
      const values = sortedSets.get(key) ?? new Set<string>()
      values.add(value)
      sortedSets.set(key, values)
      return transaction
    }),
    exec: vi.fn().mockResolvedValue([
      [null, 1],
      [null, 1],
    ]),
  }
  return {
    hgetall: vi.fn().mockResolvedValue({}),
    get: vi.fn().mockResolvedValue(null),
    del: vi.fn(async (key: string) => {
      const removed =
        claims.delete(key) || sets.delete(key) || sortedSets.delete(key)
      return removed ? 1 : 0
    }),
    eval: vi.fn(
      async (
        script: string,
        _keys: number,
        key: string,
        token: string,
        ...args: string[]
      ) => {
        if (script.includes('escape-room-response-acquire')) {
          const gateKey = key
          const inFlightKey = token
          const responseSlotToken = args[2]!
          if (claims.has(gateKey)) return 0
          const values = sortedSets.get(inFlightKey) ?? new Set<string>()
          values.add(responseSlotToken)
          sortedSets.set(inFlightKey, values)
          return 1
        }
        if (claims.get(key) !== token) return 0
        claims.delete(key)
        return 1
      }
    ),
    incr: vi.fn().mockResolvedValue(1),
    set: vi.fn(async (key: string, value: string) => {
      if (claims.has(key)) return null
      claims.set(key, value)
      return 'OK'
    }),
    sismember: vi.fn(async (key: string, value: string) =>
      sets.get(key)?.has(value) ? 1 : 0
    ),
    sadd: vi.fn(async (key: string, value: string) => {
      const values = sets.get(key) ?? new Set<string>()
      const size = values.size
      values.add(value)
      sets.set(key, values)
      return values.size - size
    }),
    smembers: vi.fn(async (key: string) => [...(sets.get(key) ?? [])]),
    zrem: vi.fn(async (key: string, value: string) =>
      sortedSets.get(key)?.delete(value) ? 1 : 0
    ),
    multi: vi.fn(() => transaction),
    transaction,
    expire: vi.fn().mockResolvedValue(1),
  } as any
}

const info = {
  isEscapeRoom: 'true',
  sessionBlockId: '7',
  type: 'SC',
  choiceCount: '2',
  solutions: '[0]',
  escapeRoomLockoutSeconds: '5',
}

const payload = {
  response: { choices: [{ ix: 0, selected: true }] },
  liveQuizId: 'quiz-1',
  instanceId: 11,
}

interface TestRules {
  hintPenalty: number
  hintPenalties: number[]
  wrongAnswerPenalty: number
  maxWrongAttempts: number | null
  revealPenalty: number
  skipPenalty: number | null
  bonusSeconds: number | null
  lockoutSeconds: number
}

const rulesOff: TestRules = {
  hintPenalty: 0,
  hintPenalties: [],
  wrongAnswerPenalty: 0,
  maxWrongAttempts: null,
  revealPenalty: 0,
  skipPenalty: null,
  bonusSeconds: null,
  lockoutSeconds: 5,
}

function activeInstanceState(rules: Partial<TestRules> | null = null) {
  return {
    elementBlockId: 7,
    elementBlock: {
      liveQuizId: 'quiz-1',
      status: 'ACTIVE',
      liveQuiz: { activeBlockId: 7 },
      escapeRoomConfig: rules ? { ...rulesOff, ...rules } : null,
    },
    element: { qrScanCode: null },
  }
}

function attempt(overrides: Record<string, unknown> = {}) {
  return {
    id: 'attempt-1',
    status: 'IN_PROGRESS',
    startedAt: new Date(),
    timeLimit: 300,
    penaltySeconds: 0,
    lockoutUntil: null,
    ...overrides,
  }
}

describe('response-api escape-room validation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.verifyJWT.mockResolvedValue({
      sub: 'participant-1',
      role: 'PARTICIPANT',
    })
    mocks.findInstance.mockResolvedValue(activeInstanceState())
    mocks.findAttempt.mockResolvedValue(attempt())
    mocks.findInstances.mockResolvedValue([{ id: 11 }])
    mocks.updateAttempt.mockResolvedValue(attempt())
    mocks.updateAttempts.mockResolvedValue({ count: 1 })
    mocks.grade.mockReturnValue(0)
    mocks.push.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('returns credentialed CORS headers for an allowed participant origin', async () => {
    const origin = 'https://pwa.klicker.localhost'
    vi.stubEnv('CORS_ALLOWED_ORIGINS', origin)
    const { response, result } = responseRecorder()

    setCorsHeaders({ headers: { origin } } as any, response)

    expect(result.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(result.headers.get('Access-Control-Allow-Credentials')).toBe('true')
    expect(result.headers.get('Vary')).toBe('Origin')
  })

  it('rejects temporary participants before reading escape-room state', async () => {
    mocks.verifyJWT.mockResolvedValue({
      sub: 'temporary-1',
      role: 'TEMPORARY_PARTICIPANT',
    })
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'temporary_participant_token=token',
      info,
      redisMock()
    )

    expect(result.statusCode).toBe(401)
    expect(JSON.parse(result.body)).toEqual({
      error: 'unauthorized_participant',
    })
    expect(mocks.findAttempt).not.toHaveBeenCalled()
  })

  it('requires an explicitly started attempt', async () => {
    mocks.findAttempt.mockResolvedValue(null)
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redisMock()
    )

    expect(result.statusCode).toBe(400)
    expect(JSON.parse(result.body)).toEqual({
      error: 'escape_room_attempt_not_started',
    })
  })

  it('rejects an instance outside the declared block and quiz', async () => {
    mocks.findInstance.mockResolvedValue({
      elementBlockId: 8,
      elementBlock: { liveQuizId: 'quiz-2' },
    })
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redisMock()
    )

    expect(result.statusCode).toBe(400)
    expect(JSON.parse(result.body)).toEqual({
      error: 'escape_room_instance_block_mismatch',
    })
    expect(mocks.findAttempt).not.toHaveBeenCalled()
  })

  it('rejects a response when the block closes before the claimed recheck', async () => {
    mocks.findInstance
      .mockResolvedValueOnce(activeInstanceState())
      .mockResolvedValueOnce({
        ...activeInstanceState(),
        elementBlock: {
          ...activeInstanceState().elementBlock,
          status: 'INACTIVE',
          liveQuiz: { activeBlockId: null },
        },
      })
    mocks.grade.mockReturnValue(1)
    const redis = redisMock()
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redis
    )

    expect(result.statusCode).toBe(409)
    expect(JSON.parse(result.body)).toEqual({
      error: 'escape_room_block_closed',
    })
    expect(mocks.grade).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
    expect(redis.sadd).not.toHaveBeenCalled()
    expect(mocks.updateAttempts).not.toHaveBeenCalled()
    expect(redis.eval).toHaveBeenCalledTimes(2)
  })

  it('rejects a response when block closure wins the response-slot race', async () => {
    const redis = redisMock()
    redis.eval.mockResolvedValueOnce(0)
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redis
    )

    expect(result.statusCode).toBe(409)
    expect(JSON.parse(result.body)).toEqual({
      error: 'escape_room_block_closed',
    })
    expect(mocks.grade).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('releases the participant claim when response-slot acquisition fails', async () => {
    const redis = redisMock()
    redis.eval.mockRejectedValueOnce(new Error('redis unavailable'))

    await expect(
      handleEscapeRoomValidation(
        responseRecorder().response,
        payload,
        'participant_token=token',
        info,
        redis
      )
    ).rejects.toThrow('redis unavailable')

    const retry = responseRecorder()
    await handleEscapeRoomValidation(
      retry.response,
      payload,
      'participant_token=token',
      info,
      redis
    )
    expect(retry.result.statusCode).toBe(200)
  })

  it('rejects cached instance metadata already marked as closed', async () => {
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      { ...info, blockClosedAt: String(Date.now()) },
      redisMock()
    )

    expect(result.statusCode).toBe(409)
    expect(JSON.parse(result.body)).toEqual({
      error: 'escape_room_block_closed',
    })
    expect(mocks.findInstance).not.toHaveBeenCalled()
    expect(mocks.grade).not.toHaveBeenCalled()
  })

  it('returns the active lockout without grading', async () => {
    const lockoutUntil = new Date(Date.now() + 5_000)
    mocks.findAttempt.mockResolvedValue(attempt({ lockoutUntil }))
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redisMock()
    )

    expect(result.statusCode).toBe(429)
    expect(JSON.parse(result.body).status).toBe('lockout')
    expect(mocks.grade).not.toHaveBeenCalled()
  })

  it('rechecks lockout after acquiring the submission claim', async () => {
    const lockoutUntil = new Date(Date.now() + 5_000)
    mocks.findAttempt
      .mockResolvedValueOnce(attempt())
      .mockResolvedValueOnce(attempt({ lockoutUntil }))
    const redis = redisMock()
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redis
    )

    expect(result.statusCode).toBe(429)
    expect(JSON.parse(result.body).status).toBe('lockout')
    expect(mocks.grade).not.toHaveBeenCalled()
    expect(redis.eval).toHaveBeenCalledTimes(2)
  })

  it('accepts the five-second grace boundary and expires beyond it', async () => {
    mocks.findAttempt.mockResolvedValue(
      attempt({ startedAt: new Date(Date.now() - 4_000), timeLimit: 0 })
    )
    const within = responseRecorder()
    await handleEscapeRoomValidation(
      within.response,
      payload,
      'participant_token=token',
      info,
      redisMock()
    )
    expect(within.result.statusCode).toBe(200)
    expect(JSON.parse(within.result.body).status).toBe('incorrect')

    mocks.findAttempt.mockResolvedValue(
      attempt({ startedAt: new Date(Date.now() - 6_000), timeLimit: 0 })
    )
    const beyond = responseRecorder()
    await handleEscapeRoomValidation(
      beyond.response,
      payload,
      'participant_token=token',
      info,
      redisMock()
    )
    expect(beyond.result.statusCode).toBe(400)
    expect(JSON.parse(beyond.result.body)).toEqual({
      error: 'escape_room_expired',
    })
    expect(mocks.updateAttempts).toHaveBeenCalledWith({
      where: { id: 'attempt-1', status: 'IN_PROGRESS' },
      data: { status: 'EXPIRED' },
    })
  })

  it('expires incorrect-response attempt counters', async () => {
    const redis = redisMock()
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redis
    )

    const triesKey = 'lq:quiz-1:i:11:tries:participant-1'
    expect(result.statusCode).toBe(200)
    expect(redis.multi).toHaveBeenCalledOnce()
    expect(redis.transaction.incr).toHaveBeenCalledWith(triesKey)
    expect(redis.transaction.expire).toHaveBeenCalledWith(
      triesKey,
      60 * 60 * 24 * 30
    )
    expect(redis.transaction.exec).toHaveBeenCalledOnce()
    expect(redis.incr).not.toHaveBeenCalled()
    expect(redis.expire).not.toHaveBeenCalled()
  })

  it('publishes a regular participant response and completes the block attempt', async () => {
    mocks.grade.mockReturnValue(1)
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      payload,
      'participant_token=token',
      info,
      redisMock()
    )

    expect(result.statusCode).toBe(200)
    expect(JSON.parse(result.body)).toEqual(
      expect.objectContaining({ status: 'correct', completed: true })
    )
    expect(mocks.push).toHaveBeenCalledWith(
      'response-received:authenticated',
      expect.objectContaining({ sessionId: 'quiz-1', instanceId: '11' })
    )
    expect(mocks.updateAttempts).toHaveBeenCalledWith({
      where: { id: 'attempt-1', status: 'IN_PROGRESS' },
      data: {
        status: 'COMPLETED',
        completedAt: expect.any(Date),
        lockoutUntil: null,
      },
    })
  })

  it('accepts an exact QR code and rejects a well-formed decoy', async () => {
    mocks.findInstance.mockResolvedValue({
      ...activeInstanceState(),
      element: { qrScanCode: 'AbCdEf12_-34' },
    })
    const qrInfo = { ...info, type: 'QR_SCAN', solutions: '' }

    const correct = responseRecorder()
    await handleEscapeRoomValidation(
      correct.response,
      { ...payload, response: { value: 'AbCdEf12_-34' } },
      'participant_token=token',
      qrInfo,
      redisMock()
    )
    expect(JSON.parse(correct.result.body)).toEqual(
      expect.objectContaining({ status: 'correct', completed: true })
    )

    mocks.findAttempt.mockResolvedValue(attempt({ id: 'attempt-2' }))
    const decoy = responseRecorder()
    await handleEscapeRoomValidation(
      decoy.response,
      { ...payload, response: { value: 'ZbCdEf12_-34' } },
      'participant_token=token',
      qrInfo,
      redisMock()
    )
    expect(JSON.parse(decoy.result.body).status).toBe('incorrect')
  })

  it('rejects malformed QR codes before publishing a response', async () => {
    mocks.findInstance.mockResolvedValue({
      ...activeInstanceState(),
      element: { qrScanCode: 'AbCdEf12_-34' },
    })
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      { ...payload, response: { value: 'not-a-code' } },
      'participant_token=token',
      { ...info, type: 'QR_SCAN', solutions: '' },
      redisMock()
    )

    expect(result.statusCode).toBe(400)
    expect(JSON.parse(result.body)).toEqual({ error: 'invalid_qr_code' })
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it.each([
    ['choice', 'SC', { choices: '0' }],
    ['empty choice', 'SC', { choices: [] }],
    ['incomplete KPRIM', 'KPRIM', { choices: [{ ix: 0, selected: true }] }],
    ['blank numerical', 'NUMERICAL', { value: ' ' }],
    ['choice entry', 'SC', { choices: [{ ix: '0', selected: true }] }],
    ['numerical', 'NUMERICAL', { value: 1 }],
    ['free-text', 'FREE_TEXT', { value: 1 }],
  ])('rejects a malformed %s response before grading', async (_label, type, responseValue) => {
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      { ...payload, response: responseValue },
      'participant_token=token',
      { ...info, type },
      redisMock()
    )

    expect(result.statusCode).toBe(400)
    expect(JSON.parse(result.body)).toEqual({
      error: 'invalid_escape_room_response',
    })
    expect(mocks.grade).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('completes only after every answerable block instance is cleared', async () => {
    mocks.grade.mockReturnValue(1)
    mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
    const redis = redisMock()

    const first = responseRecorder()
    await handleEscapeRoomValidation(
      first.response,
      payload,
      'participant_token=token',
      info,
      redis
    )
    expect(JSON.parse(first.result.body).completed).toBe(false)
    expect(mocks.updateAttempts).not.toHaveBeenCalled()

    const second = responseRecorder()
    await handleEscapeRoomValidation(
      second.response,
      { ...payload, instanceId: 12 },
      'participant_token=token',
      info,
      redis
    )
    expect(JSON.parse(second.result.body).completed).toBe(true)
    expect(mocks.updateAttempts).toHaveBeenCalledTimes(1)
    expect(mocks.push).toHaveBeenCalledTimes(2)
  })

  it('rejects a future escape-room stage before grading or publishing it', async () => {
    mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
    const { response, result } = responseRecorder()

    await handleEscapeRoomValidation(
      response,
      { ...payload, instanceId: 12 },
      'participant_token=token',
      info,
      redisMock()
    )

    expect(result.statusCode).toBe(409)
    expect(JSON.parse(result.body)).toEqual({
      error: 'escape_room_stage_locked',
    })
    expect(mocks.grade).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('retries final persistence without republishing an accepted response', async () => {
    mocks.grade.mockReturnValue(1)
    mocks.updateAttempts.mockRejectedValueOnce(
      new Error('database unavailable')
    )
    const redis = redisMock()
    const first = responseRecorder()

    await expect(
      handleEscapeRoomValidation(
        first.response,
        payload,
        'participant_token=token',
        info,
        redis
      )
    ).rejects.toThrow('database unavailable')

    const retry = responseRecorder()
    await handleEscapeRoomValidation(
      retry.response,
      payload,
      'participant_token=token',
      info,
      redis
    )
    expect(JSON.parse(retry.result.body).completed).toBe(true)
    expect(mocks.push).toHaveBeenCalledTimes(1)
    expect(mocks.updateAttempts).toHaveBeenCalledTimes(2)
  })

  it('does not inherit cleared instances after a reset starts a new attempt', async () => {
    mocks.grade.mockReturnValue(1)
    mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
    const redis = redisMock()
    const first = responseRecorder()
    await handleEscapeRoomValidation(
      first.response,
      payload,
      'participant_token=token',
      info,
      redis
    )
    expect(JSON.parse(first.result.body).completed).toBe(false)

    mocks.findAttempt.mockResolvedValue(attempt({ id: 'attempt-2' }))
    const afterReset = responseRecorder()
    await handleEscapeRoomValidation(
      afterReset.response,
      { ...payload, instanceId: 12 },
      'participant_token=token',
      info,
      redis
    )
    expect(afterReset.result.statusCode).toBe(409)
    expect(JSON.parse(afterReset.result.body)).toEqual({
      error: 'escape_room_stage_locked',
    })
    expect(mocks.updateAttempts).not.toHaveBeenCalled()
  })

  it('publishes only once for concurrent correct responses to one instance', async () => {
    mocks.grade.mockReturnValue(1)
    const redis = redisMock()
    const responses = [responseRecorder(), responseRecorder()]

    await Promise.all(
      responses.map(({ response }) =>
        handleEscapeRoomValidation(
          response,
          payload,
          'participant_token=token',
          info,
          redis
        )
      )
    )

    expect(mocks.push).toHaveBeenCalledTimes(1)
    expect(responses.map(({ result }) => result.statusCode).sort()).toEqual([
      200, 409,
    ])
  })

  it('grades only one of concurrent correct and incorrect responses', async () => {
    mocks.grade.mockImplementation(({ response }) =>
      response[0]?.ix === 0 ? 1 : 0
    )
    const redis = redisMock()
    const responses = [responseRecorder(), responseRecorder()]

    await Promise.all([
      handleEscapeRoomValidation(
        responses[0]!.response,
        {
          ...payload,
          response: { choices: [{ ix: 0, selected: true }] },
        },
        'participant_token=token',
        info,
        redis
      ),
      handleEscapeRoomValidation(
        responses[1]!.response,
        {
          ...payload,
          response: { choices: [{ ix: 1, selected: true }] },
        },
        'participant_token=token',
        info,
        redis
      ),
    ])

    expect(mocks.grade).toHaveBeenCalledTimes(1)
    expect(responses.map(({ result }) => result.statusCode).sort()).toEqual([
      200, 409,
    ])
  })

  it('releases the response claim when event publication fails', async () => {
    mocks.grade.mockReturnValue(1)
    mocks.push.mockRejectedValueOnce(new Error('hatchet unavailable'))
    const redis = redisMock()
    const first = responseRecorder()

    await expect(
      handleEscapeRoomValidation(
        first.response,
        payload,
        'participant_token=token',
        info,
        redis
      )
    ).rejects.toThrow('hatchet unavailable')

    mocks.push.mockResolvedValue(undefined)
    const retry = responseRecorder()
    await handleEscapeRoomValidation(
      retry.response,
      payload,
      'participant_token=token',
      info,
      redis
    )
    expect(JSON.parse(retry.result.body).completed).toBe(true)
    expect(mocks.push).toHaveBeenCalledTimes(2)
  })

  it('reuses the deterministic event identity when acceptance marking fails', async () => {
    mocks.grade.mockReturnValue(1)
    const redis = redisMock()
    redis.sadd.mockRejectedValueOnce(new Error('redis marker unavailable'))
    const first = responseRecorder()

    await expect(
      handleEscapeRoomValidation(
        first.response,
        payload,
        'participant_token=token',
        info,
        redis
      )
    ).rejects.toThrow('redis marker unavailable')

    const retry = responseRecorder()
    await handleEscapeRoomValidation(
      retry.response,
      payload,
      'participant_token=token',
      info,
      redis
    )
    expect(mocks.push).toHaveBeenCalledTimes(2)
    expect(mocks.push.mock.calls.map((call) => call[1].messageId)).toEqual([
      'escape:attempt-1:11',
      'escape:attempt-1:11',
    ])
  })

  describe('shared scoring rules', () => {
    const rules = {
      wrongAnswerPenalty: 10,
      maxWrongAttempts: 2,
      revealPenalty: 30,
    }
    const triesKey = 'lq:quiz-1:i:11:tries:participant-1'

    async function submit(
      redis: any,
      overrides: { instanceId?: number; info?: Record<string, string> } = {}
    ) {
      const { response, result } = responseRecorder()
      await handleEscapeRoomValidation(
        response,
        { ...payload, instanceId: overrides.instanceId ?? 11 },
        'participant_token=token',
        overrides.info ?? info,
        redis
      )
      return { status: result.statusCode, body: JSON.parse(result.body) }
    }

    function outcomesWritten() {
      const call = mocks.updateAttempt.mock.calls.at(-1)![0]
      return call.data.stageOutcomes as Array<Record<string, unknown>>
    }

    it('charges the wrong-answer penalty and reports the attempts left', async () => {
      mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
      mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
      mocks.findAttempt.mockResolvedValue(attempt({ penaltySeconds: 5 }))

      const { status, body } = await submit(redisMock())

      expect(status).toBe(200)
      expect(body).toEqual(
        expect.objectContaining({
          status: 'incorrect',
          attemptsLeft: 1,
          revealed: false,
          revealedSolution: null,
          penaltySeconds: 15,
          lockoutUntil: expect.any(String),
        })
      )
      expect(mocks.updateAttempt.mock.calls[0]![0].data.penaltySeconds).toEqual(
        { increment: 10 }
      )
      expect(outcomesWritten()).toEqual([
        expect.objectContaining({
          stageKey: '11',
          wrongAttempts: 1,
          outcome: null,
        }),
      ])
    })

    describe('typical mistakes on numerical stages', () => {
      const numericalInfo = {
        ...info,
        type: 'NUMERICAL',
        solutions: JSON.stringify([{ min: 99, max: 101 }]),
        mistakes: JSON.stringify([
          {
            key: 'whole',
            min: 9,
            max: 11,
            label: 'Whole requirement',
            feedback: 'Subtract what the bank already holds.',
          },
        ]),
      }

      async function submitNumerical(redis: any, value: number) {
        const { response, result } = responseRecorder()
        await handleEscapeRoomValidation(
          response,
          { ...payload, response: { value: String(value) } } as any,
          'participant_token=token',
          numericalInfo,
          redis
        )
        return JSON.parse(result.body)
      }

      it('returns the matched feedback and records the mistake key', async () => {
        mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
        mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
        mocks.findAttempt.mockResolvedValue(attempt())

        const body = await submitNumerical(redisMock(), 10)

        expect(body).toEqual(
          expect.objectContaining({
            status: 'incorrect',
            mistake: {
              label: 'Whole requirement',
              feedback: 'Subtract what the bank already holds.',
            },
          })
        )
        expect(outcomesWritten()).toEqual([
          expect.objectContaining({ stageKey: '11', mistakes: ['11:whole'] }),
        ])
      })

      it('keeps earlier mistake keys and reports the mistake on reveal', async () => {
        mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
        mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
        mocks.findAttempt.mockResolvedValue(
          attempt({
            stageOutcomes: [
              {
                stageKey: '11',
                wrongAttempts: 1,
                outcome: null,
                at: null,
                mistakes: ['11:whole'],
              },
            ],
          })
        )

        const body = await submitNumerical(redisMock(), 10.5)

        expect(body.revealed).toBe(true)
        expect(body.mistake?.label).toBe('Whole requirement')
        expect(outcomesWritten()).toEqual([
          expect.objectContaining({
            outcome: 'REVEALED',
            mistakes: ['11:whole', '11:whole'],
          }),
        ])
      })

      it('keeps earlier mistake keys when the stage is solved', async () => {
        mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
        mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
        mocks.findAttempt.mockResolvedValue(
          attempt({
            stageOutcomes: [
              {
                stageKey: '11',
                wrongAttempts: 1,
                outcome: null,
                at: null,
                mistakes: ['11:whole'],
              },
            ],
          })
        )
        mocks.grade.mockReturnValue(1)

        const body = await submitNumerical(redisMock(), 100)

        expect(body.status).toBe('correct')
        expect(outcomesWritten()).toEqual([
          expect.objectContaining({
            outcome: 'SOLVED',
            mistakes: ['11:whole'],
          }),
        ])
      })

      it('returns no feedback for an unmatched wrong answer', async () => {
        mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
        mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
        mocks.findAttempt.mockResolvedValue(attempt())

        const body = await submitNumerical(redisMock(), 50)

        expect(body.mistake).toBeNull()
        expect(outcomesWritten()[0]).not.toHaveProperty('mistakes')
      })
    })

    it('reveals the solution after the last wrong attempt without event or lockout', async () => {
      mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
      mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
      mocks.findAttempt.mockResolvedValue(
        attempt({
          stageOutcomes: [
            { stageKey: '11', wrongAttempts: 1, outcome: null, at: null },
          ],
        })
      )
      const redis = redisMock()
      const calls: string[] = []
      mocks.updateAttempt.mockImplementation(async () => {
        calls.push('prisma')
        return attempt()
      })
      redis.sadd.mockImplementation(async () => {
        calls.push('sadd')
        return 1
      })

      const { body } = await submit(redis, {
        info: { ...info, solutions: '[1]' },
      })

      expect(body).toEqual(
        expect.objectContaining({
          status: 'incorrect',
          revealed: true,
          revealedSolution: [1],
          attemptsLeft: 0,
          penaltySeconds: 40,
          lockoutUntil: null,
          completed: false,
        })
      )
      expect(calls).toEqual(['prisma', 'sadd'])
      expect(redis.sadd).toHaveBeenCalledWith(
        'escape-attempt:attempt-1:cleared',
        '11'
      )
      expect(redis.del).toHaveBeenCalledWith(triesKey)
      expect(mocks.push).not.toHaveBeenCalled()
      expect(
        redis.eval.mock.calls.some((c: any[]) =>
          String(c[0]).includes('escape-room-response-track')
        )
      ).toBe(false)
      expect(mocks.updateAttempt.mock.calls[0]![0].data).not.toHaveProperty(
        'lockoutUntil'
      )
      expect(outcomesWritten()).toEqual([
        expect.objectContaining({ stageKey: '11', outcome: 'REVEALED' }),
      ])
    })

    it('completes the attempt when the revealed stage was the last one', async () => {
      mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
      mocks.findAttempt.mockResolvedValue(
        attempt({
          stageOutcomes: [
            { stageKey: '11', wrongAttempts: 1, outcome: null, at: null },
          ],
        })
      )

      const { body } = await submit(redisMock())

      expect(body.completed).toBe(true)
      expect(mocks.updateAttempts).toHaveBeenCalledWith({
        where: { id: 'attempt-1', status: 'IN_PROGRESS' },
        data: expect.objectContaining({ status: 'COMPLETED' }),
      })
    })

    it('does not answer a resubmitted revealed stage as correct', async () => {
      mocks.findInstance.mockResolvedValue(activeInstanceState(rules))
      mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
      mocks.findAttempt.mockResolvedValue(
        attempt({
          stageOutcomes: [
            {
              stageKey: '11',
              wrongAttempts: 2,
              outcome: 'REVEALED',
              at: new Date().toISOString(),
            },
          ],
        })
      )
      mocks.grade.mockReturnValue(1)
      const redis = redisMock()

      const { status, body } = await submit(redis)

      expect(status).toBe(409)
      expect(body.status).toBeUndefined()
      expect(body.error).toBe('escape_room_stage_cleared')
      expect(mocks.push).not.toHaveBeenCalled()
      // The cleared set is repaired from the stored outcome.
      expect(redis.sadd).toHaveBeenCalledWith(
        'escape-attempt:attempt-1:cleared',
        '11'
      )
    })

    describe('with a bonus stage', () => {
      const bonusRules = { bonusSeconds: 60 }
      const bonusInfo = { ...info }

      it('completes on the regular stages and reports the pending bonus', async () => {
        mocks.findInstance.mockResolvedValue(activeInstanceState(bonusRules))
        mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
        mocks.grade.mockReturnValue(1)

        const { body } = await submit(redisMock())

        expect(body).toEqual(
          expect.objectContaining({
            status: 'correct',
            completed: true,
            bonusPending: true,
            bonus: null,
          })
        )
        expect(mocks.updateAttempts).toHaveBeenCalledWith({
          where: { id: 'attempt-1', status: 'IN_PROGRESS' },
          data: expect.objectContaining({ status: 'COMPLETED' }),
        })
        expect(outcomesWritten()).toEqual([
          expect.objectContaining({ stageKey: '11', outcome: 'SOLVED' }),
        ])
      })

      it('does not offer the bonus stage while the attempt is running', async () => {
        mocks.findInstance.mockResolvedValue(activeInstanceState(bonusRules))
        mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
        const { status, body } = await submit(redisMock(), { instanceId: 12 })
        expect(status).toBe(409)
        expect(body.error).toBe('escape_room_stage_locked')
      })

      function completedAttempt(overrides: Record<string, unknown> = {}) {
        return attempt({
          status: 'COMPLETED',
          completedAt: new Date(),
          stageOutcomes: [
            { stageKey: '11', wrongAttempts: 0, outcome: 'SOLVED', at: 'x' },
          ],
          ...overrides,
        })
      }

      function bonusSetup(attemptRow = completedAttempt()) {
        mocks.findInstance.mockResolvedValue(activeInstanceState(bonusRules))
        mocks.findInstances.mockResolvedValue([{ id: 11 }, { id: 12 }])
        mocks.findAttempt.mockResolvedValue(attemptRow)
        const redis = redisMock()
        redis.sadd('escape-attempt:attempt-1:cleared', '11')
        return redis
      }

      it('credits a correct bonus answer and emits the solved response', async () => {
        const redis = bonusSetup()
        mocks.grade.mockReturnValue(1)

        const { status, body } = await submit(redis, {
          instanceId: 12,
          info: bonusInfo,
        })

        expect(status).toBe(200)
        expect(body).toEqual(
          expect.objectContaining({
            status: 'correct',
            completed: true,
            bonus: 'correct',
            bonusPending: false,
          })
        )
        expect(mocks.push).toHaveBeenCalledWith(
          'response-received:authenticated',
          expect.objectContaining({ instanceId: '12' })
        )
        expect(outcomesWritten()).toContainEqual(
          expect.objectContaining({
            stageKey: '12',
            outcome: 'BONUS_CORRECT',
            creditSeconds: 60,
          })
        )
        expect(redis.sadd).toHaveBeenCalledWith(
          'escape-attempt:attempt-1:cleared',
          '12'
        )
        expect(mocks.updateAttempts).not.toHaveBeenCalled()
      })

      it('records a wrong bonus answer without penalty, lockout or event', async () => {
        const redis = bonusSetup()
        mocks.grade.mockReturnValue(0)

        const { body } = await submit(redis, { instanceId: 12 })

        expect(body).toEqual(
          expect.objectContaining({
            status: 'incorrect',
            bonus: 'wrong',
            lockoutUntil: null,
            completed: true,
          })
        )
        const data = mocks.updateAttempt.mock.calls[0]![0].data
        expect(data).not.toHaveProperty('penaltySeconds')
        expect(data).not.toHaveProperty('lockoutUntil')
        expect(outcomesWritten()).toContainEqual(
          expect.objectContaining({ stageKey: '12', outcome: 'BONUS_WRONG' })
        )
        expect(mocks.push).not.toHaveBeenCalled()
        expect(redis.sadd).toHaveBeenCalledWith(
          'escape-attempt:attempt-1:cleared',
          '12'
        )
      })

      it('rejects a second bonus answer', async () => {
        const redis = bonusSetup(
          completedAttempt({
            stageOutcomes: [
              {
                stageKey: '12',
                wrongAttempts: 0,
                outcome: 'BONUS_WRONG',
                at: 'x',
                creditSeconds: 0,
              },
            ],
          })
        )
        mocks.grade.mockReturnValue(1)

        const { status, body } = await submit(redis, { instanceId: 12 })

        expect(status).toBe(400)
        expect(body.error).toBe('escape_room_bonus_answered')
        expect(mocks.push).not.toHaveBeenCalled()
      })

      it('rejects a late bonus answer and keeps the attempt completed', async () => {
        const redis = bonusSetup(
          completedAttempt({ startedAt: new Date(Date.now() - 400_000) })
        )

        const { status, body } = await submit(redis, { instanceId: 12 })

        expect(status).toBe(400)
        expect(body.error).toBe('escape_room_expired')
        expect(mocks.updateAttempt).not.toHaveBeenCalled()
        expect(mocks.updateAttempts).not.toHaveBeenCalled()
        expect(mocks.push).not.toHaveBeenCalled()
      })
    })

    it('behaves as before when every rule is off', async () => {
      mocks.findInstance.mockResolvedValue(activeInstanceState(rulesOff))
      const first = await submit(redisMock())
      expect(first.body).toEqual(
        expect.objectContaining({
          status: 'incorrect',
          revealed: false,
          attemptsLeft: null,
          penaltySeconds: 0,
          bonusPending: false,
        })
      )
      expect(mocks.updateAttempt.mock.calls[0]![0].data).not.toHaveProperty(
        'penaltySeconds'
      )
    })
  })
})
