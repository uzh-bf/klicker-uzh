import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getAuthenticatedManageUser: vi.fn(),
  getManageAssistantCapability: vi.fn(),
  rateLimitCheck: vi.fn(),
  suggestForQuestion: vi.fn(),
  suggestTalkingPoints: vi.fn(),
}))

vi.mock('@/src/lib/server/featureFlags', () => ({
  getManageAssistantCapability: mocks.getManageAssistantCapability,
}))
vi.mock('@/src/lib/server/manageAuth', () => ({
  getAuthenticatedManageUser: mocks.getAuthenticatedManageUser,
}))
vi.mock('@/src/services/rateLimiter', () => ({
  createRateLimiter: () => ({ check: mocks.rateLimitCheck }),
}))
vi.mock(
  '@/src/services/manageSuggestionGeneration',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@/src/services/manageSuggestionGeneration')
    >()),
    suggestForQuestion: mocks.suggestForQuestion,
    suggestTalkingPoints: mocks.suggestTalkingPoints,
  })
)

import { GET, OPTIONS, POST } from '@/src/app/api/manage/suggestions/route'

const MANAGE_ORIGIN = 'https://manage.test'
const body = {
  task: 'question',
  type: 'SC',
  content: 'What is 1 + 1?',
  explanation: null,
  options: [{ text: '2', correct: true }],
  instruction: null,
}

function request(payload: unknown = body, origin = MANAGE_ORIGIN) {
  return new NextRequest('https://chat.test/api/manage/suggestions', {
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    headers: { 'content-type': 'application/json', origin },
    method: 'POST',
  })
}

describe('POST /api/manage/suggestions', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.unstubAllEnvs()
    vi.stubEnv('APP_ORIGIN_MANAGE', MANAGE_ORIGIN)
    mocks.getAuthenticatedManageUser.mockResolvedValue({ sub: 'lecturer-1' })
    mocks.getManageAssistantCapability.mockResolvedValue('enabled')
    mocks.rateLimitCheck.mockReturnValue({ allowed: true })
    mocks.suggestForQuestion.mockResolvedValue({ distractors: [] })
  })

  test('allows credentialed requests from the Manage origin only', async () => {
    for (const response of [OPTIONS(), await POST(request())]) {
      expect(response.ok).toBe(true)
      expect(response.headers.get('access-control-allow-origin')).toBe(
        MANAGE_ORIGIN
      )
      expect(response.headers.get('access-control-allow-credentials')).toBe(
        'true'
      )
    }

    const foreign = await POST(request(body, 'https://evil.test'))
    expect(foreign.status).toBe(403)
    expect(mocks.suggestForQuestion).toHaveBeenCalledTimes(1)
  })

  test('selects the kind of suggestion by the task', async () => {
    mocks.suggestTalkingPoints.mockResolvedValue({ talkingPoints: ['A'] })
    const response = await POST(
      request({
        task: 'talkingPoints',
        type: 'SC',
        content: body.content,
        explanation: null,
        totalAnswers: 4,
        options: [{ text: '2', correct: null, count: 4 }],
      })
    )
    expect(await response.json()).toEqual({ talkingPoints: ['A'] })
    expect(mocks.suggestForQuestion).not.toHaveBeenCalled()
  })

  test('offers tag suggestions only with a configured model', async () => {
    vi.stubEnv('CHAT_DECISION_MODEL_ENDPOINT', '')
    vi.stubEnv('CHAT_DECISION_MODEL_API_KEY', '')
    expect(await GET().json()).toEqual({ tags: false })
    const tagRequest = {
      task: 'tags',
      name: '',
      content: body.content,
      options: [],
      tags: ['Maths'],
    }
    expect((await POST(request(tagRequest))).status).toBe(403)

    vi.stubEnv('CHAT_DECISION_MODEL_ENDPOINT', 'https://decision.test')
    vi.stubEnv('CHAT_DECISION_MODEL_API_KEY', 'key')
    expect(await GET().json()).toEqual({ tags: true })
  })

  test('does not exist in the assessment deployment', async () => {
    vi.stubEnv('CHAT_ASSESSMENT_MODE', 'true')
    expect(OPTIONS().status).toBe(404)
    expect(GET().status).toBe(404)
    expect((await POST(request())).status).toBe(404)
  })

  test.each([
    [
      'no session',
      401,
      () => mocks.getAuthenticatedManageUser.mockResolvedValue(null),
    ],
    [
      'no beta access',
      403,
      () => mocks.getManageAssistantCapability.mockResolvedValue('disabled'),
    ],
    [
      'a flag outage',
      503,
      () =>
        mocks.getManageAssistantCapability.mockResolvedValue(
          'temporarilyUnavailable'
        ),
    ],
    [
      'an exhausted rate limit',
      429,
      () =>
        mocks.rateLimitCheck.mockReturnValue({
          allowed: false,
          retryAfterMs: 1200,
        }),
    ],
  ])('refuses the request with %s', async (_, status, arrange) => {
    arrange()
    expect((await POST(request())).status).toBe(status)
    expect(mocks.suggestForQuestion).not.toHaveBeenCalled()
  })

  test('refuses invalid and oversized bodies', async () => {
    expect((await POST(request('{'))).status).toBe(400)
    expect((await POST(request({ ...body, options: [] }))).status).toBe(400)
    expect((await POST(request('x'.repeat(300 * 1024)))).status).toBe(413)
    expect(mocks.suggestForQuestion).not.toHaveBeenCalled()
  })

  test('logs no question content when the model call fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.suggestForQuestion.mockRejectedValue(new Error(body.content))

    expect((await POST(request())).status).toBe(502)
    expect(JSON.stringify(log.mock.calls)).not.toContain(body.content)
  })
})
