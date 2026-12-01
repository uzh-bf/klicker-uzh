import type { AppLogger } from '@klicker-uzh/logging/node'
import { prisma } from '@klicker-uzh/prisma'
import { type NextRequest, NextResponse } from 'next/server'
import {
  buildHistoryAttachmentDto,
  IMAGE_ROW_FILTER,
} from '@/src/lib/attachments/attachmentState'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import { withChatbotAuth } from '@/src/lib/server/apiGuards'
import { isParticipantReasoningVisible } from '@/src/lib/server/effectiveChatModes'
import {
  withEmptyResponseError,
  withoutReasoningParts,
} from '@/src/lib/server/persistedAssistantContent'
import { withRouteLogging } from '@/src/lib/server/requestLogging'

/**
 * Retrieves all messages for a specific thread in chronological order.
 * Used by the frontend to load conversation history when switching threads.
 */
async function handleGET(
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

  try {
    // Reasoning visibility follows the live approved mode config, so a mode
    // the lecturer switches to hidden also hides its earlier turns.
    const chatbot = await prisma.chatbot.findUnique({
      where: { id: chatbotId },
      select: { customModeConfig: true },
    })
    const messages = await prisma.chatMessage.findMany({
      where: {
        threadId,
        lifecycleStatus: 'COMPLETED',
        thread: {
          participantId,
          chatbotId,
        },
      },
      include: {
        attachments: {
          where: IMAGE_ROW_FILTER,
          orderBy: { position: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    })

    // An exam question retyped after a broken answer is stored under that
    // hidden answer. The client sees the thread as one chain, so a parent that
    // is not returned is replaced by its nearest returned ancestor.
    const hiddenParents = new Map<string, string | null>()
    if (isAssessmentMode()) {
      const hidden = await prisma.chatMessage.findMany({
        where: { threadId, lifecycleStatus: { not: 'COMPLETED' } },
        select: { id: true, parentId: true },
      })
      for (const row of hidden) hiddenParents.set(row.id, row.parentId)
    }
    const visibleParentId = (parentId: string | null) => {
      let current = parentId
      const seen = new Set<string>()
      while (current && hiddenParents.has(current) && !seen.has(current)) {
        seen.add(current)
        current = hiddenParents.get(current) ?? null
      }
      return current
    }

    // A thread uses few modes, so decide each mode once instead of
    // re-normalizing the whole mode config for every message.
    const reasoningVisibleByMode = new Map<string | null, boolean>()
    const isReasoningVisible = (mode: string | null) => {
      let visible = reasoningVisibleByMode.get(mode)
      if (visible === undefined) {
        visible = isParticipantReasoningVisible(chatbot?.customModeConfig, mode)
        reasoningVisibleByMode.set(mode, visible)
      }
      return visible
    }

    return NextResponse.json(
      messages.map((msg) => {
        const showReasoning = isReasoningVisible(msg.chatMode)
        const content =
          msg.role === 'assistant' && Array.isArray(msg.content)
            ? withEmptyResponseError(msg.content)
            : msg.content
        return {
          id: msg.id,
          threadId: msg.threadId,
          role: msg.role,
          content: showReasoning ? content : withoutReasoningParts(content),
          chatMode: msg.chatMode ?? null,
          modelId: msg.modelId ?? null,
          reasoningEffort: msg.reasoningEffort ?? null,
          reasoningContent: showReasoning
            ? (msg.reasoningContent ?? null)
            : null,
          // Persisted verified learning-context snapshot; null for turns
          // without eLearning provenance.
          learningContext: msg.learningContext ?? null,
          rating: msg.rating ?? null,
          creditsUsed:
            msg.creditsUsed != null
              ? (
                  msg.creditsUsed as unknown as { toNumber: () => number }
                ).toNumber()
              : null,
          imageAttachments: msg.attachments.map((att) =>
            buildHistoryAttachmentDto(att)
          ),
          parentId: visibleParentId(
            (msg as { parentId?: string | null }).parentId || null
          ),
          createdAt: msg.createdAt.toISOString(),
          updatedAt: msg.updatedAt.toISOString(),
        }
      })
    )
  } catch {
    return NextResponse.json(
      { error: 'Failed to fetch messages' },
      { status: 500 }
    )
  }
}

export function GET(
  req: NextRequest,
  context: {
    params: Promise<{ chatbotId: string; threadId: string }>
  }
) {
  return withRouteLogging(
    req,
    '/api/chatbots/:chatbotId/threads/:threadId/messages',
    (log) => handleGET(req, context, log)
  )
}
