import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  extractCourseProfile: vi.fn(),
  findUniqueUser: vi.fn(),
  getAuthenticatedManageUser: vi.fn(),
  getManageAssistantCapability: vi.fn(),
  rateLimitCheck: vi.fn(),
}))

vi.mock('@klicker-uzh/prisma', () => ({
  prisma: { user: { findUnique: mocks.findUniqueUser } },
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
vi.mock('@/src/services/courseProfileExtraction', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/src/services/courseProfileExtraction')
  >()),
  extractCourseProfile: mocks.extractCourseProfile,
}))

import {
  OPTIONS,
  POST,
} from '@/src/app/api/manage/course-profile/extract/route'

const MANAGE_ORIGIN = 'https://manage.test'

function request(
  headers: Record<string, string> = {},
  body = 'Learning goals'
) {
  return new NextRequest(
    'https://chat.test/api/manage/course-profile/extract',
    {
      body,
      headers: {
        'content-length': String(body.length),
        'content-type': 'text/plain',
        origin: MANAGE_ORIGIN,
        ...headers,
      },
      method: 'POST',
    }
  )
}

describe('POST /api/manage/course-profile/extract', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.unstubAllEnvs()
    vi.stubEnv('APP_ORIGIN_MANAGE', MANAGE_ORIGIN)
    mocks.getAuthenticatedManageUser.mockResolvedValue({ sub: 'lecturer-1' })
    mocks.findUniqueUser.mockResolvedValue({ aiFeaturesEnabled: true })
    mocks.getManageAssistantCapability.mockResolvedValue('enabled')
    mocks.rateLimitCheck.mockReturnValue({ allowed: true })
    mocks.extractCourseProfile.mockResolvedValue({ unsupported: [] })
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

    const foreign = await POST(request({ origin: 'https://evil.test' }))
    expect(foreign.status).toBe(403)
    expect(mocks.extractCourseProfile).toHaveBeenCalledTimes(1)
  })

  test.each([
    [
      'no session',
      401,
      () => mocks.getAuthenticatedManageUser.mockResolvedValue(null),
    ],
    [
      'no AI approval',
      403,
      () =>
        mocks.findUniqueUser.mockResolvedValue({ aiFeaturesEnabled: false }),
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
    expect(mocks.extractCourseProfile).not.toHaveBeenCalled()
  })

  test.each([
    ['an unsupported type', 415, { 'content-type': 'image/png' }],
    ['a large file', 413, { 'content-length': String(6 * 1024 * 1024) }],
    ['an undeclared length', 411, { 'content-length': '' }],
  ])('refuses %s', async (_, status, headers) => {
    expect((await POST(request(headers))).status).toBe(status)
    expect(mocks.extractCourseProfile).not.toHaveBeenCalled()
  })

  test('does not expose or log provider error details', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.extractCourseProfile.mockRejectedValue(new Error('secret syllabus'))

    const response = await POST(request())

    expect(response.status).toBe(502)
    await expect(response.json()).resolves.toEqual({
      error: 'EXTRACTION_FAILED',
    })
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret syllabus')
  })
})
