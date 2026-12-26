import { prisma } from '@klicker-uzh/prisma'
import {
  type ExamWindow,
  hasExamWindow,
  resolveExamRetryEnd,
  resolveExamWindow,
} from '@klicker-uzh/util/exam-window'
import { NextResponse } from 'next/server'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import type { ChatModeOptions } from '@/src/lib/config/modes'
import type { ExamWindowPayload } from '@/src/lib/examWindow'
import { storedMessageText } from '@/src/lib/server/storedMessageText'

export type LoadedExamWindow = {
  window: ExamWindow
  payload: ExamWindowPayload
  retryUntil: Date | null
  /** The question the latest answer belongs to. */
  lastQuestionId: string | null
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
  const [firstQuestion, lastAnswer] =
    threadIds.length > 0
      ? await Promise.all([
          prisma.chatMessage.findFirst({
            where: {
              threadId: { in: threadIds },
              role: 'user',
              lifecycleStatus: 'COMPLETED',
            },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          }),
          prisma.chatMessage.findFirst({
            where: { threadId: { in: threadIds }, role: 'assistant' },
            orderBy: { createdAt: 'desc' },
            select: { lifecycleStatus: true, createdAt: true, parentId: true },
          }),
        ])
      : [null, null]

  const extraTimeMinutes = invitation?.extraTimeMinutes ?? null
  const window = resolveExamWindow({
    settings,
    extraTimeMinutes,
    startedAt: firstQuestion?.createdAt ?? null,
    now,
  })
  const lastQuestionId = lastAnswer?.parentId ?? null
  const retryUntil = resolveExamRetryEnd(
    window.endsAt,
    lastAnswer?.lifecycleStatus === 'FAILED' ? lastAnswer.createdAt : null
  )

  return {
    window,
    retryUntil,
    lastQuestionId,
    payload: {
      phase: window.phase,
      opensAt: window.opensAt?.toISOString() ?? null,
      endsAt: window.endsAt?.toISOString() ?? null,
      durationMinutes:
        settings.durationMinutes === null
          ? null
          : settings.durationMinutes + Math.max(0, extraTimeMinutes ?? 0),
      started: firstQuestion !== null,
      retryUntil: retryUntil?.toISOString() ?? null,
      retryQuestionId: retryUntil ? lastQuestionId : null,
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
    loaded.retryUntil &&
    now < loaded.retryUntil &&
    (await isStoredQuestion(loaded.lastQuestionId, options.retryQuestion))
  ) {
    return { ok: true }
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

/**
 * The mode options a participant may receive now. Before the opening, the
 * welcome text, description and starters are withheld on the server, because
 * they can reveal the scenario and would be readable in the page source.
 */
export function withholdModeDetailsBeforeExam(
  modeOptions: ChatModeOptions,
  examWindow: LoadedExamWindow | null
): ChatModeOptions {
  if (examWindow?.window.phase !== 'NOT_OPEN') return modeOptions
  return Object.fromEntries(
    Object.entries(modeOptions).map(([mode, { name }]) => [
      mode,
      { description: '', ...(name ? { name } : {}) },
    ])
  )
}
