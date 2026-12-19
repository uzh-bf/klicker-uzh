import { COOKIE_NAMES, cookieName } from '@klicker-uzh/util'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  chatbotFindUnique: vi.fn(),
  participationFindUnique: vi.fn(),
}))

vi.mock('@klicker-uzh/prisma', () => ({
  prisma: {
    chatbot: { findUnique: mocks.chatbotFindUnique },
    participation: { findUnique: mocks.participationFindUnique },
    participant: { findUnique: vi.fn() },
  },
}))

import { GET } from '../src/app/auth/handoff/route'
import { signChatTabHandoffToken } from '../src/lib/server/pwaEmbed'

const CHATBOT_ID = '8f9c2e1d-4b7a-4c3e-9f5d-1a2b3c4d5e6f'
const COURSE_ID = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'

async function handoffRequest(kind: 'guest' | 'account') {
  const token = await signChatTabHandoffToken({
    participantId: 'participant-1',
    kind,
    chatbotId: CHATBOT_ID,
    courseId: COURSE_ID,
  })
  return new NextRequest(
    `https://chat.test/auth/handoff?token=${encodeURIComponent(token)}`
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('APP_SECRET', 'handoff-test-secret')
  vi.stubEnv('APP_CHAT_GUEST_SECRET', 'guest-test-secret')
  mocks.chatbotFindUnique.mockResolvedValue({
    courseId: COURSE_ID,
    knowledgeGraphVisible: false,
    status: 'PUBLISHED',
  })
  mocks.participationFindUnique.mockResolvedValue({ id: 'participation-1' })
})

afterEach(() => vi.unstubAllEnvs())

describe.each(['', 'preview'])('new-tab handoff namespace %s', (namespace) => {
  test.each([
    'guest',
    'account',
  ] as const)('sets the %s session and clears the other one', async (kind) => {
    vi.stubEnv('KLICKER_COOKIE_NAMESPACE', namespace)
    const response = await GET(await handoffRequest(kind))
    expect(response.status).toBe(200)
    const guest = cookieName(COOKIE_NAMES.CHAT_PARTICIPANT_TOKEN, namespace)
    const embed = cookieName(COOKIE_NAMES.PWA_CHAT_EMBED_SESSION, namespace)
    const [issued, cleared] = kind === 'guest' ? [guest, embed] : [embed, guest]
    expect(
      response.cookies
        .getAll()
        .map((cookie) => cookie.name)
        .sort()
    ).toEqual([issued, cleared].sort())
    expect(response.cookies.get(issued)?.maxAge).toBeGreaterThan(0)
    expect(response.cookies.get(cleared)?.maxAge).toBe(0)
  })
})
