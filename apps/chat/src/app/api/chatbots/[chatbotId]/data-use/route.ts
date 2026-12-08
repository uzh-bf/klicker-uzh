import {
  completeParticipantDataUse,
  updateParticipantDataUseChoice,
  updateParticipantTutorPersonalizationChoice,
} from '@klicker-uzh/graphql/dist/participant-data-use'
import { prisma } from '@klicker-uzh/prisma'
import { UserRole } from '@klicker-uzh/prisma/client'
import { PARTICIPANT_DATA_USE_DISCLOSURE_VERSION } from '@klicker-uzh/util'
import { type NextRequest, NextResponse } from 'next/server'
import {
  PARTICIPANT_DATA_USE_DISCLOSURE_CHANGED,
  toChatDataUseState,
} from '@/src/lib/dataUse'
import {
  loadChatDataUseState,
  withChatbotAuth,
} from '@/src/lib/server/apiGuards'

import { getChatBaseUrl } from '@/src/lib/server/publicUrls'

export const maxDuration = 60

/**
 * The shared writer checks the page's bundled disclosure version against the
 * current required version before recording either acknowledgement or choices.
 */
function dataUseErrorCode(error: unknown) {
  return error && typeof error === 'object'
    ? (error as { extensions?: { code?: unknown } }).extensions?.code
    : undefined
}

function dataUseErrorStatus(error: unknown): number {
  switch (dataUseErrorCode(error)) {
    case 'PARTICIPANT_DATA_USE_STALE_REVISION':
      return 409
    case 'PARTICIPANT_DATA_USE_INVALID_INPUT':
      return 400
    case 'PARTICIPANT_DATA_USE_FORBIDDEN':
    case 'PARTICIPANT_DATA_USE_COMPLETION_REQUIRED':
      return 403
    case 'PARTICIPANT_DATA_USE_LOCK_TIMEOUT':
      return 503
    default:
      return 500
  }
}

function dataUseErrorBody(error: unknown) {
  const code = dataUseErrorCode(error)
  return {
    error:
      dataUseErrorStatus(error) !== 500 && typeof code === 'string'
        ? code
        : 'PARTICIPANT_DATA_USE_WRITE_FAILED',
  }
}

/** A body the writer cannot accept is a client error, not a writer failure. */
function invalidInputResponse() {
  return NextResponse.json(
    { error: 'PARTICIPANT_DATA_USE_INVALID_INPUT' },
    { status: 400 }
  )
}

// Embedded chat submits from the chat frame's origin. Non-browser JSON clients
// may omit browser headers; a cross-origin browser JSON request needs preflight.
function rejectUnsafeWrite(req: NextRequest) {
  const origin = req.headers.get('origin')
  const site = req.headers.get('sec-fetch-site')
  if (
    (origin !== null && origin !== new URL(getChatBaseUrl()).origin) ||
    (site !== null && site !== 'same-origin')
  ) {
    return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 })
  }
  if (
    req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !==
    'application/json'
  ) {
    return NextResponse.json({ error: 'JSON required' }, { status: 415 })
  }
}

function disclosureChanged(version: unknown) {
  if (
    typeof version === 'string' &&
    version !== PARTICIPANT_DATA_USE_DISCLOSURE_VERSION
  ) {
    return NextResponse.json(
      { error: PARTICIPANT_DATA_USE_DISCLOSURE_CHANGED },
      { status: 412 }
    )
  }
}

/** Both writers answer a failed write the same way; only the log differs. */
function dataUseWriteErrorResponse(error: unknown, failureMessage: string) {
  const status = dataUseErrorStatus(error)
  if (status === 500) {
    console.error(failureMessage)
  }
  return NextResponse.json(dataUseErrorBody(error), { status })
}

/**
 * Read the participant's data-use state. This route stays reachable while the
 * account is incomplete, because it is the surface that completes it.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string }> }
) {
  const { chatbotId } = await params
  const authResult = await withChatbotAuth(req, chatbotId, {
    allowIncompleteDataUse: true,
  })
  if ('response' in authResult) {
    return authResult.response
  }

  let state: Awaited<ReturnType<typeof loadChatDataUseState>>
  try {
    state = await loadChatDataUseState(authResult.participantId)
  } catch (error) {
    return dataUseWriteErrorResponse(
      error,
      'Failed to read participant data use in chat'
    )
  }
  if (!state) {
    return NextResponse.json(
      { error: 'Participant account not found' },
      { status: 404 }
    )
  }

  return NextResponse.json({
    state,
    currentDisclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
    authMode: authResult.authMode,
  })
}

/** Record the acknowledgement together with both purpose choices. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string }> }
) {
  const rejected = rejectUnsafeWrite(req)
  if (rejected) return rejected
  const { chatbotId } = await params
  const authResult = await withChatbotAuth(req, chatbotId, {
    allowIncompleteDataUse: true,
  })
  if ('response' in authResult) {
    return authResult.response
  }

  let payload: unknown
  try {
    payload = await req.json()
  } catch {
    return invalidInputResponse()
  }

  const body: Record<string, unknown> =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {}

  const stale = disclosureChanged(body.disclosureVersion)
  if (stale) return stale

  try {
    const saved = await completeParticipantDataUse(
      {
        expectedRevision: body.expectedRevision,
        disclosureVersion: body.disclosureVersion,
        researchConsent: body.researchConsent,
        learningAnalyticsConsent: body.learningAnalyticsConsent,
        acknowledged: body.acknowledged,
      },
      {
        prisma,
        user: { sub: authResult.participantId, role: UserRole.PARTICIPANT },
      }
    )

    return NextResponse.json({
      state: toChatDataUseState(saved),
    })
  } catch (error) {
    return dataUseWriteErrorResponse(
      error,
      'Failed to complete participant data use in chat:'
    )
  }
}

/** Change a single purpose decision once the account is complete. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string }> }
) {
  const rejected = rejectUnsafeWrite(req)
  if (rejected) return rejected
  const { chatbotId } = await params
  const authResult = await withChatbotAuth(req, chatbotId, {
    allowIncompleteDataUse: true,
  })
  if ('response' in authResult) {
    return authResult.response
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    // A truncated or non-JSON body is a client error, not a writer failure.
    return invalidInputResponse()
  }

  const stale = disclosureChanged(body?.disclosureVersion)
  if (stale) return stale

  const purpose = body?.purpose
  if (
    purpose !== 'research' &&
    purpose !== 'analytics' &&
    purpose !== 'personalization'
  ) {
    return invalidInputResponse()
  }

  try {
    const input = {
      expectedRevision: body?.expectedRevision,
      disclosureVersion: body?.disclosureVersion,
      consent: body?.consent,
    }
    const saved =
      purpose === 'personalization'
        ? await updateParticipantTutorPersonalizationChoice(input, {
            prisma,
            user: { sub: authResult.participantId, role: UserRole.PARTICIPANT },
          })
        : await updateParticipantDataUseChoice(purpose, input, {
            prisma,
            user: { sub: authResult.participantId, role: UserRole.PARTICIPANT },
          })

    return NextResponse.json({
      state: toChatDataUseState(saved),
    })
  } catch (error) {
    return dataUseWriteErrorResponse(
      error,
      'Failed to update participant data use in chat:'
    )
  }
}
