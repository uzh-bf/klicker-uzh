import { createHash } from 'node:crypto'
import * as DB from '@klicker-uzh/prisma/client'
import { Prisma } from '@klicker-uzh/prisma/client'
import { EXAM_ANSWER_ABANDONED_MS } from '@klicker-uzh/util/exam-window'
import { GraphQLError } from 'graphql'
import type { ContextWithUser } from '../lib/context.js'
import {
  EXAM_ANSWER_PROBLEMS,
  resolveAnswerProblem,
} from './chatbotExamMonitor.js'
import { MAX_EXTRA_TIME_MINUTES } from './participantInvitations.js'

const PREVIEW_LENGTH = 60
export const EXAM_RESET_REASON_MAX_LENGTH = 500

export const EXAM_QUESTION_OUTCOMES = [
  'ANSWERED',
  'RUNNING',
  'NONE',
  ...EXAM_ANSWER_PROBLEMS,
] as const
export type ExamQuestionOutcome = (typeof EXAM_QUESTION_OUTCOMES)[number]

export type ConversationRow = Pick<
  DB.ChatMessage,
  | 'id'
  | 'parentId'
  | 'role'
  | 'lifecycleStatus'
  | 'content'
  | 'createdAt'
  | 'updatedAt'
>

type Turn<Row extends ConversationRow> = { question: Row; answers: Row[] }

export type ExamQuestion = {
  id: string
  askedAt: Date
  outcome: ExamQuestionOutcome
  preview: string
}

export type ChatbotExamConversation = {
  /** Identifies this exact state; a reset names the state it was chosen for. */
  version: string
  answerRunning: boolean
  startedAt: Date | null
  extraTimeMinutes: number
  /** How many minutes can still be added; 0 without an invitation. */
  maxExtraMinutes: number
  questions: ExamQuestion[]
}

export type ExamResetPlan = {
  deleteIds: string[]
  removedQuestions: number
  startedAtBefore: Date | null
  startedAtAfter: Date | null
}

function resetError(message: string, code: string) {
  return new GraphQLError(message, { extensions: { code } })
}

function compareRows(a: ConversationRow, b: ConversationRow) {
  return (
    a.createdAt.getTime() - b.createdAt.getTime() ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}

/**
 * The conversation the student sees, chosen like the exam chat chooses it when
 * it stores a question: the last leaf whose parent exists, up to the root.
 */
function activePath<Row extends ConversationRow>(rows: Row[]): Row[] {
  const byId = new Map(rows.map((row) => [row.id, row]))
  const parents = new Set(rows.map((row) => row.parentId))
  const path: Row[] = []
  let node = rows
    .filter(
      (row) =>
        !parents.has(row.id) &&
        (row.parentId === null || byId.has(row.parentId))
    )
    .sort(compareRows)
    .at(-1)
  while (node && !path.includes(node)) {
    path.unshift(node)
    node = node.parentId ? byId.get(node.parentId) : undefined
  }
  return path
}

/** Each question with everything up to the next one. */
function turnsOf<Row extends ConversationRow>(rows: Row[]): Turn<Row>[] {
  const turns: Turn<Row>[] = []
  for (const row of activePath(rows)) {
    if (row.role === 'user') turns.push({ question: row, answers: [] })
    else turns.at(-1)?.answers.push(row)
  }
  return turns
}

function withDescendants(rows: ConversationRow[], rootId: string) {
  const ids = new Set([rootId])
  let size: number
  do {
    size = ids.size
    for (const row of rows) {
      if (row.parentId && ids.has(row.parentId)) ids.add(row.id)
    }
  } while (ids.size > size)
  return ids
}

/** The first completed question, from which the exam chat counts the time. */
function startOf(rows: ConversationRow[]): Date | null {
  return (
    rows
      .filter(
        (row) =>
          row.role === 'user' &&
          row.lifecycleStatus === DB.ChatMessageLifecycleStatus.COMPLETED
      )
      .sort(compareRows)[0]?.createdAt ?? null
  )
}

export function conversationVersion(
  threadId: string,
  rows: ConversationRow[]
): string {
  const state = [...rows]
    .sort(compareRows)
    .map((row) => [
      row.id,
      row.parentId,
      row.role,
      row.lifecycleStatus,
      row.updatedAt.toISOString(),
    ])
  return createHash('sha256')
    .update(JSON.stringify([threadId, state]))
    .digest('hex')
}

/**
 * Whether an answer may still be written. After the shared limit the exam chat
 * itself treats the answer as abandoned.
 */
function isAnswerRunning(rows: ConversationRow[], now: Date) {
  return rows.some(
    (row) =>
      row.role === 'assistant' &&
      row.lifecycleStatus === DB.ChatMessageLifecycleStatus.IN_PROGRESS &&
      now.getTime() - row.createdAt.getTime() <= EXAM_ANSWER_ABANDONED_MS
  )
}

/** Which messages a reset removes and where the student's time starts then. */
export function planExamReset({
  rows,
  mode,
  questions,
  now,
}: {
  rows: ConversationRow[]
  mode: DB.ChatConversationResetMode
  /** How many questions to remove; only for LAST_QUESTIONS. */
  questions?: number | null
  now: Date
}): ExamResetPlan {
  if (isAnswerRunning(rows, now)) {
    throw resetError('An answer is still being written', 'ANSWER_IN_PROGRESS')
  }

  const turns = turnsOf(rows)
  let deleteIds: Set<string>
  let removedQuestions: number
  if (mode === DB.ChatConversationResetMode.START_OVER) {
    deleteIds = new Set(rows.map((row) => row.id))
    removedQuestions = turns.length
  } else {
    removedQuestions = questions ?? 0
    if (
      !Number.isInteger(removedQuestions) ||
      removedQuestions < 1 ||
      removedQuestions > turns.length
    ) {
      throw resetError(
        'The number of questions does not fit the conversation',
        'BAD_USER_INPUT'
      )
    }
    deleteIds = withDescendants(
      rows,
      turns[turns.length - removedQuestions]!.question.id
    )
  }

  return {
    deleteIds: [...deleteIds],
    removedQuestions,
    startedAtBefore: startOf(rows),
    startedAtAfter: startOf(rows.filter((row) => !deleteIds.has(row.id))),
  }
}

type ContentPart = { type?: unknown; name?: unknown; text?: unknown }

function contentParts(content: unknown): ContentPart[] {
  return Array.isArray(content)
    ? content.filter((part) => typeof part === 'object' && part !== null)
    : []
}

function describeTurn(
  { question, answers }: Turn<ConversationRow>,
  now: Date
): ExamQuestion {
  const answer = answers.at(-1)
  const problem = answer
    ? resolveAnswerProblem(
        {
          status: answer.lifecycleStatus,
          interrupted: contentParts(answer.content).some(
            (part) => part.type === 'data' && part.name === 'chat-stopped'
          ),
          createdAt: answer.createdAt,
        },
        now
      )
    : null
  const text = contentParts(question.content)
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  return {
    id: question.id,
    askedAt: question.createdAt,
    outcome: !answer
      ? 'NONE'
      : (problem ??
        (answer.lifecycleStatus === DB.ChatMessageLifecycleStatus.IN_PROGRESS
          ? 'RUNNING'
          : 'ANSWERED')),
    preview: [...text].slice(0, PREVIEW_LENGTH).join(''),
  }
}

type ExamConversationArgs = {
  courseId: string
  chatbotId: string
  participantId: string
}

type Client = ContextWithUser['prisma'] | Prisma.TransactionClient

async function findExamThread(
  prisma: Client,
  { courseId, chatbotId, participantId }: ExamConversationArgs
): Promise<string> {
  const chatbot = await prisma.chatbot.findFirst({
    where: { id: chatbotId, courseId },
    select: { course: { select: { isAssessmentEnabled: true } } },
  })
  if (!chatbot) throw resetError('Chatbot not found', 'CHATBOT_NOT_FOUND')
  if (!chatbot.course.isAssessmentEnabled) {
    throw resetError(
      'Course is not assessment-enabled',
      'COURSE_NOT_ASSESSMENT'
    )
  }
  const threads = await prisma.chatThread.findMany({
    where: { chatbotId, participantId },
    select: { id: true },
    take: 2,
  })
  if (threads.length !== 1) {
    throw resetError(
      'The student does not have exactly one conversation',
      'CONVERSATION_NOT_FOUND'
    )
  }
  return threads[0]!.id
}

/** The invitation whose extra time the exam chat applies: the longest one. */
async function findAppliedInvitation(
  prisma: Client,
  { courseId, participantId }: ExamConversationArgs
) {
  return await prisma.participantInvitation.findFirst({
    where: { courseId, participantId },
    orderBy: [
      { extraTimeMinutes: { sort: 'desc', nulls: 'last' } },
      { id: 'asc' },
    ],
    select: { id: true, extraTimeMinutes: true },
  })
}

/**
 * What a lecturer needs to choose a reset: the questions with their outcome and
 * the beginning of their text. This is the only place where the exam page shows
 * message text.
 */
export async function getChatbotExamConversation(
  { now = new Date(), ...args }: ExamConversationArgs & { now?: Date },
  ctx: ContextWithUser
): Promise<ChatbotExamConversation> {
  const threadId = await findExamThread(ctx.prisma, args)
  const [rows, invitation] = await Promise.all([
    ctx.prisma.chatMessage.findMany({ where: { threadId } }),
    findAppliedInvitation(ctx.prisma, args),
  ])
  const extraTimeMinutes = invitation?.extraTimeMinutes ?? 0
  return {
    version: conversationVersion(threadId, rows),
    answerRunning: isAnswerRunning(rows, now),
    startedAt: startOf(rows),
    extraTimeMinutes,
    maxExtraMinutes: invitation ? MAX_EXTRA_TIME_MINUTES - extraTimeMinutes : 0,
    questions: turnsOf(rows).map((turn) => describeTurn(turn, now)),
  }
}

/**
 * Removes the last questions or the whole conversation of one student, so the
 * student can continue after a problem that a reload does not solve. The
 * removed messages are copied into the reset record in the same transaction.
 * The thread itself stays, because a student has one conversation per exam.
 */
export async function resetChatbotExamConversation(
  {
    mode,
    questions,
    version,
    reason,
    extraMinutes,
    now = new Date(),
    ...args
  }: ExamConversationArgs & {
    mode: DB.ChatConversationResetMode
    questions?: number | null
    version: string
    reason: string
    extraMinutes?: number | null
    now?: Date
  },
  ctx: ContextWithUser
): Promise<{ id: string }> {
  const trimmedReason = reason.trim()
  if (!trimmedReason || trimmedReason.length > EXAM_RESET_REASON_MAX_LENGTH) {
    throw resetError('A reason is required', 'BAD_USER_INPUT')
  }
  const addedMinutes = extraMinutes ?? 0
  if (!Number.isInteger(addedMinutes) || addedMinutes < 0) {
    throw resetError('Extra minutes must not be negative', 'BAD_USER_INPUT')
  }

  return await ctx.prisma.$transaction(async (tx) => {
    const threadId = await findExamThread(tx, args)
    // The exam chat takes the same lock before it stores a question, so no
    // question can arrive between the check and the deletion.
    await tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`chat-thread:${threadId}`}))`
    )
    // Answers are finished without that lock. The row locks keep one from
    // changing after it was copied.
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "ChatMessage" WHERE "threadId" = ${threadId}::uuid FOR UPDATE`
    )
    const rows = await tx.chatMessage.findMany({
      where: { threadId },
      include: { attachments: { orderBy: { position: 'asc' } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })
    if (conversationVersion(threadId, rows) !== version) {
      throw resetError(
        'The conversation changed in the meantime',
        'CONVERSATION_CHANGED'
      )
    }
    const plan = planExamReset({ rows, mode, questions, now })
    if (plan.deleteIds.length === 0) {
      throw resetError('The conversation is empty', 'CONVERSATION_NOT_FOUND')
    }

    if (addedMinutes > 0) {
      // Another reset or the invitations table may change the same minutes.
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "ParticipantInvitation" WHERE "courseId" = ${args.courseId}::uuid AND "participantId" = ${args.participantId}::uuid FOR UPDATE`
      )
      const invitation = await findAppliedInvitation(tx, args)
      const extraTimeMinutes =
        (invitation?.extraTimeMinutes ?? 0) + addedMinutes
      if (!invitation || extraTimeMinutes > MAX_EXTRA_TIME_MINUTES) {
        throw resetError('The extra minutes cannot be added', 'BAD_USER_INPUT')
      }
      await tx.participantInvitation.update({
        where: { id: invitation.id },
        data: { extraTimeMinutes },
      })
    }

    const removed = new Set(plan.deleteIds)
    const reset = await tx.chatConversationReset.create({
      data: {
        chatbotId: args.chatbotId,
        participantId: args.participantId,
        userId: ctx.user.sub,
        threadId,
        mode,
        removedQuestions: plan.removedQuestions,
        reason: trimmedReason,
        extraMinutes: addedMinutes,
        startedAtBefore: plan.startedAtBefore,
        startedAtAfter: plan.startedAtAfter,
        // Dates and decimals become strings.
        removedMessages: JSON.parse(
          JSON.stringify(rows.filter((row) => removed.has(row.id)))
        ),
      },
      select: { id: true },
    })

    const { count } = await tx.chatMessage.deleteMany({
      where: { threadId, id: { in: plan.deleteIds } },
    })
    if (count !== plan.deleteIds.length) {
      throw resetError(
        'The conversation changed in the meantime',
        'CONVERSATION_CHANGED'
      )
    }
    return reset
  })
}
