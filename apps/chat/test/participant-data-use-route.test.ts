import { PARTICIPANT_DATA_USE_DISCLOSURE_VERSION } from '@klicker-uzh/util/participant-account-data-use'
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { acknowledgedParticipantDataUse } from './participant-data-use-support'

const mocks = vi.hoisted(() => ({
  withChatbotAuth: vi.fn(),
  loadChatDataUseState: vi.fn(),
  completeParticipantDataUse: vi.fn(),
  updateParticipantDataUseChoice: vi.fn(),
  updateParticipantTutorPersonalizationChoice: vi.fn(),
}))

vi.mock('@klicker-uzh/prisma', () => ({ prisma: { participant: {} } }))

vi.mock('@klicker-uzh/graphql/dist/participant-data-use', () => ({
  completeParticipantDataUse: mocks.completeParticipantDataUse,
  updateParticipantDataUseChoice: mocks.updateParticipantDataUseChoice,
  updateParticipantTutorPersonalizationChoice:
    mocks.updateParticipantTutorPersonalizationChoice,
}))

vi.mock('@/src/lib/server/apiGuards', () => ({
  withChatbotAuth: mocks.withChatbotAuth,
  loadChatDataUseState: mocks.loadChatDataUseState,
}))

import {
  GET,
  PATCH,
  POST,
} from '../src/app/api/chatbots/[chatbotId]/data-use/route'

const CHATBOT_ID = '8f9c2e1d-4b7a-4c3e-9f5d-1a2b3c4d5e6f'
const participantId = 'participant-1'

const incompleteState = {
  complete: false,
  dataUseRevision: 0,
  researchConsent: false,
  researchChoiceRecorded: false,
  learningAnalyticsConsent: false,
  learningAnalyticsChoiceRecorded: false,
}

function request(method: string, body?: unknown) {
  return new NextRequest(
    `https://chat.test/api/chatbots/${CHATBOT_ID}/data-use`,
    {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }),
    }
  )
}

function params() {
  return Promise.resolve({ chatbotId: CHATBOT_ID })
}

function revisionError(code: string) {
  const error = new Error(code) as Error & {
    extensions?: { code: string }
  }
  error.extensions = { code }
  return error
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.withChatbotAuth.mockResolvedValue({
    participantId,
    authMode: 'account',
    chatbot: { courseId: 'course-1', knowledgeGraphVisible: true },
  })
  mocks.loadChatDataUseState.mockResolvedValue(incompleteState)
})

describe('chat participant data-use route', () => {
  test('reads the stored state while the account is still incomplete', async () => {
    const response = await GET(request('GET'), { params: params() })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(mocks.withChatbotAuth).toHaveBeenCalledWith(
      expect.anything(),
      CHATBOT_ID,
      { allowIncompleteDataUse: true }
    )
    expect(mocks.loadChatDataUseState).toHaveBeenCalledWith(participantId)
    expect(body).toMatchObject({
      state: incompleteState,
      authMode: 'account',
    })
    expect(typeof body.currentDisclosureVersion).toBe('string')
  })

  test('short-circuits when the shared guard rejects the request', async () => {
    mocks.withChatbotAuth.mockResolvedValue({
      response: Response.json({ error: 'No participation' }, { status: 403 }),
    })

    const response = await GET(request('GET'), { params: params() })

    expect(response.status).toBe(403)
    expect(mocks.loadChatDataUseState).not.toHaveBeenCalled()
  })

  test.each([
    'GET',
    'POST',
    'PATCH',
  ] as const)('keeps unexpected %s failures out of the response and diagnostic', async (method) => {
    const error = revisionError('SYNTHETIC_PRIVATE_DATABASE_DETAIL')
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failingOperation = {
      GET: mocks.loadChatDataUseState,
      POST: mocks.completeParticipantDataUse,
      PATCH: mocks.updateParticipantDataUseChoice,
    }[method]
    failingOperation.mockRejectedValueOnce(error)

    try {
      const handler = { GET, POST, PATCH }[method]!
      const response = await handler(
        request(
          method,
          method === 'GET' ? undefined : { purpose: 'analytics' }
        ),
        { params: params() }
      )
      expect(response.status).toBe(500)
      expect(await response.json()).toEqual({
        error: 'PARTICIPANT_DATA_USE_WRITE_FAILED',
      })
      expect(logger).toHaveBeenCalledWith(expect.any(String))
      expect(JSON.stringify(logger.mock.calls)).not.toContain(error.message)
    } finally {
      logger.mockRestore()
    }
  })

  test.each([
    POST,
    PATCH,
  ])('requires same-origin JSON and the displayed disclosure before writing', async (handler) => {
    const req = () =>
      request(handler === POST ? 'POST' : 'PATCH', {
        disclosureVersion: 'previous',
        purpose: 'research',
      })
    const foreign = req()
    foreign.headers.set('Origin', 'https://other.example')
    expect((await handler(foreign, { params: params() })).status).toBe(403)
    const wrongType = req()
    wrongType.headers.set('Content-Type', 'text/plain')
    expect((await handler(wrongType, { params: params() })).status).toBe(415)
    expect((await handler(req(), { params: params() })).status).toBe(412)
    expect(mocks.completeParticipantDataUse).not.toHaveBeenCalled()
    expect(mocks.updateParticipantDataUseChoice).not.toHaveBeenCalled()
  })

  test('passes the displayed version and both choices to the canonical writer', async () => {
    mocks.completeParticipantDataUse.mockResolvedValue({
      id: participantId,
      ...acknowledgedParticipantDataUse,
      researchConsent: true,
    })
    mocks.loadChatDataUseState.mockRejectedValue(
      new Error('Synthetic read failure')
    )

    const response = await POST(
      request('POST', {
        expectedRevision: 0,
        disclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
        researchConsent: true,
        learningAnalyticsConsent: false,
        acknowledged: true,
      }),
      { params: params() }
    )

    expect(response.status).toBe(200)
    const [input, context] = mocks.completeParticipantDataUse.mock.calls[0]
    expect(input).toMatchObject({
      expectedRevision: 0,
      researchConsent: true,
      learningAnalyticsConsent: false,
      acknowledged: true,
    })
    expect(input.disclosureVersion).toBe(
      PARTICIPANT_DATA_USE_DISCLOSURE_VERSION
    )
    expect(context.user).toEqual({
      sub: participantId,
      role: 'PARTICIPANT',
    })
    expect((await response.json()).state.complete).toBe(true)
    expect(mocks.loadChatDataUseState).not.toHaveBeenCalled()
  })

  test('reports a conflicting revision instead of overwriting it', async () => {
    mocks.completeParticipantDataUse.mockRejectedValue(
      revisionError('PARTICIPANT_DATA_USE_STALE_REVISION')
    )

    const response = await POST(
      request('POST', {
        expectedRevision: 0,
        researchConsent: true,
        learningAnalyticsConsent: false,
        acknowledged: true,
      }),
      { params: params() }
    )

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({
      error: 'PARTICIPANT_DATA_USE_STALE_REVISION',
    })
  })

  test('updates a single purpose and rejects an unknown purpose', async () => {
    mocks.updateParticipantDataUseChoice.mockResolvedValue({
      id: participantId,
      ...acknowledgedParticipantDataUse,
      learningAnalyticsConsent: true,
    })
    mocks.loadChatDataUseState.mockRejectedValue(
      new Error('Synthetic read failure')
    )

    const accepted = await PATCH(
      request('PATCH', {
        purpose: 'analytics',
        consent: true,
        expectedRevision: 1,
        disclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
      }),
      { params: params() }
    )
    expect(accepted.status).toBe(200)
    expect((await accepted.json()).state).toMatchObject({
      complete: true,
      learningAnalyticsConsent: true,
      dataUseRevision: acknowledgedParticipantDataUse.dataUseRevision,
    })
    expect(mocks.loadChatDataUseState).not.toHaveBeenCalled()
    expect(mocks.updateParticipantDataUseChoice).toHaveBeenCalledWith(
      'analytics',
      expect.objectContaining({
        consent: true,
        expectedRevision: 1,
        disclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
      }),
      expect.objectContaining({
        user: { sub: participantId, role: 'PARTICIPANT' },
      })
    )

    const rejected = await PATCH(
      request('PATCH', { purpose: 'marketing', consent: true }),
      { params: params() }
    )
    expect(rejected.status).toBe(400)
    expect(
      mocks.updateParticipantTutorPersonalizationChoice
    ).not.toHaveBeenCalled()
  })

  test('routes the personalization purpose to its own writer', async () => {
    mocks.updateParticipantTutorPersonalizationChoice.mockResolvedValue({
      id: participantId,
      ...acknowledgedParticipantDataUse,
      tutorPersonalizationConsent: true,
    })

    const response = await PATCH(
      request('PATCH', {
        purpose: 'personalization',
        consent: true,
        expectedRevision: 1,
        disclosureVersion: '1999-01-01',
        unexpected: 'ignored',
      }),
      { params: params() }
    )

    expect(response.status).toBe(200)
    expect((await response.json()).state).toMatchObject({
      tutorPersonalizationConsent: true,
    })
    expect(mocks.updateParticipantDataUseChoice).not.toHaveBeenCalled()
    expect(
      mocks.updateParticipantTutorPersonalizationChoice
    ).toHaveBeenCalledWith(
      {
        expectedRevision: 1,
        disclosureVersion: '1999-01-01',
        consent: true,
      },
      expect.objectContaining({
        user: { sub: participantId, role: 'PARTICIPANT' },
      })
    )
  })

  test('rejects a malformed body as invalid input on both writes', async () => {
    const malformed = (method: string) =>
      new NextRequest(`https://chat.test/api/chatbots/${CHATBOT_ID}/data-use`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: '{not json',
      })

    const patchResponse = await PATCH(malformed('PATCH'), { params: params() })
    expect(patchResponse.status).toBe(400)
    expect(await patchResponse.json()).toEqual({
      error: 'PARTICIPANT_DATA_USE_INVALID_INPUT',
    })
    expect(mocks.updateParticipantDataUseChoice).not.toHaveBeenCalled()

    // The completion write has to answer the same way; a body that never was
    // JSON is not a writer failure.
    const postResponse = await POST(malformed('POST'), { params: params() })
    expect(postResponse.status).toBe(400)
    expect(await postResponse.json()).toEqual({
      error: 'PARTICIPANT_DATA_USE_INVALID_INPUT',
    })
    expect(mocks.completeParticipantDataUse).not.toHaveBeenCalled()
  })
})
