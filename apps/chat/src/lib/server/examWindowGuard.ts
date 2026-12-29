import { prisma } from '@klicker-uzh/prisma'
import { NextResponse } from 'next/server'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import {
  type ExamWindow,
  type ExamWindowPayload,
  hasExamWindow,
  isExamRetryAdmissible,
  resolveExamWindow,
} from '@/src/lib/examWindow'
import { storedMessageText } from '@/src/lib/server/storedMessageText'

export type LoadedExamWindow = {
  window: ExamWindow
  payload: ExamWindowPayload
  threadIds: string[]
}

/**
 * The participant's exam window for one chatbot, or null when the deployment
 * is not the exam chat or the chatbot has no window. The start is the first
 * completed question, the same moment the meeting clock counts from.
 */
export async function loadExamWindow(
  chatbotId: string,
  participantId: string,
  now: Date = new Date()
): Promise<LoadedExamWindow | null> {
  if (!isAssessmentMode()) return null

  const chatbot = await prisma.chatbot.findUnique({
    where: { id: chatbotId },
    select: {
      courseId: true,
      examOpensAt: true,
      examClosesAt: true,
      examDurationMinutes: true,
    },
  })
  if (!chatbot) return null
  const settings = {
    opensAt: chatbot.examOpensAt ?? null,
    closesAt: chatbot.examClosesAt ?? null,
    durationMinutes: chatbot.examDurationMinutes ?? null,
  }
  if (!hasExamWindow(settings)) return null

  const [invitation, threads] = await Promise.all([
    prisma.participantInvitation.findFirst({
      where: { courseId: chatbot.courseId, participantId },
      // A student can have accepted invitations for several email addresses;
      // the longest allowance counts.
      orderBy: { extraTimeMinutes: { sort: 'desc', nulls: 'last' } },
      select: { extraTimeMinutes: true },
    }),
    prisma.chatThread.findMany({
      where: { chatbotId, participantId },
      select: { id: true },
    }),
  ])
  const threadIds = threads.map((thread) => thread.id)
  const firstQuestion =
    threadIds.length > 0
      ? await prisma.chatMessage.findFirst({
          where: {
            threadId: { in: threadIds },
            role: 'user',
            lifecycleStatus: 'COMPLETED',
          },
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        })
      : null

  const extraTimeMinutes = invitation?.extraTimeMinutes ?? null
  const window = resolveExamWindow({
    settings,
    extraTimeMinutes,
    startedAt: firstQuestion?.createdAt ?? null,
    now,
  })

  return {
    window,
    threadIds,
    payload: {
      phase: window.phase,
      opensAt: window.opensAt?.toISOString() ?? null,
      endsAt: window.endsAt?.toISOString() ?? null,
      durationMinutes:
        settings.durationMinutes === null
          ? null
          : settings.durationMinutes + Math.max(0, extraTimeMinutes ?? 0),
      serverNow: now.toISOString(),
    },
  }
}

async function isStoredQuestion(
  messageId: string | null | undefined,
  text: string
): Promise<boolean> {
  if (!messageId) return false
  const question = await prisma.chatMessage.findFirst({
    where: { id: messageId, role: 'user' },
    select: { content: true },
  })
  return (
    question !== null &&
    storedMessageText(question.content).trim() === text.trim()
  )
}

/**
 * Admission check for every participant write in the exam chat. Outside the
 * window it returns a 403 carrying the window, so the client can show it.
 * `retryQuestion` is the text of the submitted question: shortly after the end
 * the question of a failed last answer may be sent again, but no other one.
 * Only the chat turn passes it.
 */
export async function requireExamWindowOpen(
  chatbotId: string,
  participantId: string,
  options: { retryQuestion?: string; now?: Date } = {}
): Promise<{ ok: true } | { response: NextResponse }> {
  const now = options.now ?? new Date()
  const loaded = await loadExamWindow(chatbotId, participantId, now)
  if (!loaded || loaded.window.phase === 'OPEN') return { ok: true }

  if (
    options.retryQuestion !== undefined &&
    loaded.window.phase === 'CLOSED' &&
    loaded.threadIds.length > 0
  ) {
    const lastAnswer = await prisma.chatMessage.findFirst({
      where: { threadId: { in: loaded.threadIds }, role: 'assistant' },
      orderBy: { createdAt: 'desc' },
      select: { lifecycleStatus: true, createdAt: true, parentId: true },
    })
    const admissible = isExamRetryAdmissible({
      window: loaded.window,
      lastAnswerFailedAt:
        lastAnswer?.lifecycleStatus === 'FAILED' ? lastAnswer.createdAt : null,
      now,
    })
    if (
      admissible &&
      (await isStoredQuestion(lastAnswer?.parentId, options.retryQuestion))
    ) {
      return { ok: true }
    }
  }

  const closed = loaded.window.phase === 'CLOSED'
  return {
    response: NextResponse.json(
      {
        error: closed ? 'The exam has ended' : 'The exam has not started yet',
        code: closed ? 'EXAM_CLOSED' : 'EXAM_NOT_OPEN',
        examWindow: loaded.payload,
      },
      { status: 403 }
    ),
  }
}
