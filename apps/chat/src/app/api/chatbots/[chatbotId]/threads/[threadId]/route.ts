import type { AppLogger } from '@klicker-uzh/logging/node'
import { type NextRequest, NextResponse } from 'next/server'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import { withChatbotAuth } from '@/src/lib/server/apiGuards'
import { withRouteLogging } from '@/src/lib/server/requestLogging'
import { ThreadService } from '@/src/services/threads'

/**
 * Deletes a specific thread and all its associated messages permanently for the authenticated participant.
 * Used when user wants to remove a conversation thread entirely.
 */
async function handleDELETE(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string; threadId: string }> },
  log: AppLogger
) {
  const { chatbotId, threadId } = await params
  const authResult = await withChatbotAuth(req, chatbotId, log)
  if ('response' in authResult) {
    return authResult.response
  }
  const { participantId } = authResult

  // The exam conversation is a record; students cannot delete it. 409 rather
  // than 403, which the client reads as a participation notice.
  if (isAssessmentMode()) {
    return NextResponse.json(
      { error: 'Conversations cannot be deleted' },
      { status: 409 }
    )
  }

  try {
    const deleted = await ThreadService.deleteThread(
      threadId,
      participantId,
      chatbotId
    )
    if (!deleted) {
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 })
    }

    return NextResponse.json({ message: 'Thread deleted' })
  } catch {
    return NextResponse.json(
      { error: 'Failed to delete thread' },
      { status: 500 }
    )
  }
}

export function DELETE(
  req: NextRequest,
  context: {
    params: Promise<{ chatbotId: string; threadId: string }>
  }
) {
  return withRouteLogging(
    req,
    '/api/chatbots/:chatbotId/threads/:threadId',
    (log) => handleDELETE(req, context, log)
  )
}
