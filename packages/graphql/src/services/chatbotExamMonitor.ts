import * as DB from '@klicker-uzh/prisma/client'
import { Prisma } from '@klicker-uzh/prisma/client'
import {
  EXAM_ANSWER_ABANDONED_MS,
  EXAM_RETRY_GRACE_MS,
  resolveExamEnd,
} from '@klicker-uzh/util/exam-window'
import { GraphQLError } from 'graphql'
import type { ContextWithUser } from '../lib/context.js'
import type { ChatbotExamScheduleShape } from './chatbots.js'

/** The health line covers answers that started this recently. */
export const EXAM_HEALTH_WINDOW_MS = 5 * 60_000
/** A student without a question for this long is quiet. */
export const EXAM_QUIET_AFTER_MS = 5 * 60_000
export const EXAM_SLOW_ANSWER_SECONDS = 20
export const EXAM_DISRUPTED_PROBLEM_SHARE = 0.1

// In display order: problems first, finished students last.
export const EXAM_STUDENT_STATES = [
  'NEEDS_HELP',
  'NO_ACCESS',
  'NOT_OPENED',
  'QUIET',
  'READY',
  'WRITING',
  'FINISHED',
] as const
export type ExamStudentState = (typeof EXAM_STUDENT_STATES)[number]

export const EXAM_ANSWER_PROBLEMS = [
  'FAILED',
  'INTERRUPTED',
  'OVERDUE',
] as const
export type ExamAnswerProblem = (typeof EXAM_ANSWER_PROBLEMS)[number]

export const EXAM_HEALTH_STATES = [
  'NO_ANSWERS',
  'NORMAL',
  'SLOW',
  'DISRUPTED',
] as const
export type ExamHealthState = (typeof EXAM_HEALTH_STATES)[number]

export type LatestExamAnswer = {
  status: DB.ChatMessageLifecycleStatus
  interrupted: boolean
  createdAt: Date
}

export type ExamAnswerStats = {
  completed: number
  failed: number
  interrupted: number
  running: number
  overdue: number
  medianSeconds: number | null
  p95Seconds: number | null
}

export type ChatbotExamHealth = ExamAnswerStats & {
  state: ExamHealthState
  servedModels: { modelId: string | null; answers: number }[]
}

export type ChatbotExamStudent = {
  key: string
  participantId: string | null
  email: string | null
  matriculationNumber: string | null
  isTestAccount: boolean
  state: ExamStudentState
  problem: ExamAnswerProblem | null
  questionCount: number
  startedAt: Date | null
  lastQuestionAt: Date | null
  endsAt: Date | null
}

export type ChatbotExamMonitor = {
  id: string
  name: string
  courseName: string
  status: DB.ChatbotStatus
  generatedAt: Date
  schedule: ChatbotExamScheduleShape
  health: ChatbotExamHealth
  studentCount: number
  startedCount: number
  students: ChatbotExamStudent[]
  testAccounts: ChatbotExamStudent[]
  unusedInvitations: {
    key: string
    email: string
    matriculationNumber: string | null
  }[]
}

export function resolveAnswerProblem(
  answer: LatestExamAnswer | null,
  now: Date
): ExamAnswerProblem | null {
  if (!answer) return null
  if (answer.status === DB.ChatMessageLifecycleStatus.FAILED) return 'FAILED'
  if (answer.interrupted) return 'INTERRUPTED'
  if (
    answer.status === DB.ChatMessageLifecycleStatus.IN_PROGRESS &&
    now.getTime() - answer.createdAt.getTime() > EXAM_ANSWER_ABANDONED_MS
  ) {
    return 'OVERDUE'
  }
  return null
}

/**
 * The one state a student is shown in; the first matching rule wins. A problem
 * counts until the resend limit after the personal end, so an answer that
 * fails in the last minute is still seen.
 */
export function resolveStudentState({
  enrolled,
  opened,
  problem,
  lastQuestionAt,
  endsAt,
  now,
}: {
  enrolled: boolean
  opened: boolean
  problem: ExamAnswerProblem | null
  lastQuestionAt: Date | null
  endsAt: Date | null
  now: Date
}): ExamStudentState {
  const nowMs = now.getTime()
  if (problem && (!endsAt || nowMs < endsAt.getTime() + EXAM_RETRY_GRACE_MS)) {
    return 'NEEDS_HELP'
  }
  if (!enrolled) return 'NO_ACCESS'
  if (endsAt && nowMs >= endsAt.getTime()) return 'FINISHED'
  if (!lastQuestionAt) return opened ? 'READY' : 'NOT_OPENED'
  return nowMs - lastQuestionAt.getTime() > EXAM_QUIET_AFTER_MS
    ? 'QUIET'
    : 'WRITING'
}

/**
 * A single failed answer reads as slow, not as disrupted, however few answers
 * there are: in a small group one failure is already a large share.
 */
export function resolveExamHealth(stats: ExamAnswerStats): ExamHealthState {
  const problems = stats.failed + stats.interrupted
  const finished = stats.completed + problems
  if (
    stats.overdue > 0 ||
    (problems > 1 && problems / finished > EXAM_DISRUPTED_PROBLEM_SHARE)
  ) {
    return 'DISRUPTED'
  }
  if (
    problems > 0 ||
    (stats.p95Seconds !== null && stats.p95Seconds > EXAM_SLOW_ANSWER_SECONDS)
  ) {
    return 'SLOW'
  }
  return finished === 0 ? 'NO_ANSWERS' : 'NORMAL'
}

// Message columns are UTC timestamps without time zone.
const utcTimestamp = (date: Date) =>
  Prisma.sql`(${date.toISOString()}::timestamptz AT TIME ZONE 'UTC')`

// The chat stores an answer that was cut off as completed, with this marker.
const interruptedAnswer = Prisma.sql`(m."content" @> '[{"type":"data","name":"chat-stopped"}]'::jsonb)`

async function readConversationActivity(
  prisma: ContextWithUser['prisma'],
  chatbotId: string
) {
  const [questions, answers] = await Promise.all([
    prisma.$queryRaw<
      {
        participantId: string
        questionCount: number
        startedAt: Date | null
        lastQuestionAt: Date | null
      }[]
    >(Prisma.sql`
      SELECT t."participantId",
             count(*)::int AS "questionCount",
             min(m."createdAt") FILTER (WHERE m."lifecycleStatus" = 'COMPLETED') AS "startedAt",
             max(m."createdAt") AS "lastQuestionAt"
      FROM "ChatThread" t
      JOIN "ChatMessage" m ON m."threadId" = t."id"
      WHERE t."chatbotId" = ${chatbotId}::uuid AND m."role" = 'user'
      GROUP BY t."participantId"`),
    prisma.$queryRaw<(LatestExamAnswer & { participantId: string })[]>(
      Prisma.sql`
      SELECT DISTINCT ON (t."participantId")
             t."participantId",
             m."lifecycleStatus"::text AS "status",
             ${interruptedAnswer} AS "interrupted",
             m."createdAt"
      FROM "ChatThread" t
      JOIN "ChatMessage" m ON m."threadId" = t."id"
      WHERE t."chatbotId" = ${chatbotId}::uuid AND m."role" = 'assistant'
      ORDER BY t."participantId", m."createdAt" DESC, m."id" DESC`
    ),
  ])

  const answerByParticipant = new Map(
    answers.map(({ participantId, ...answer }) => [participantId, answer])
  )
  return new Map(
    questions.map((row) => [
      row.participantId,
      {
        ...row,
        latestAnswer: answerByParticipant.get(row.participantId) ?? null,
      },
    ])
  )
}

async function readExamHealth(
  prisma: ContextWithUser['prisma'],
  chatbotId: string,
  now: Date
): Promise<ChatbotExamHealth> {
  const recentAnswers = Prisma.sql`
    SELECT m."lifecycleStatus" AS "status",
           m."createdAt",
           m."servedModelId",
           extract(epoch FROM m."updatedAt" - m."createdAt") AS "seconds",
           ${interruptedAnswer} AS "interrupted"
    FROM "ChatThread" t
    JOIN "ChatMessage" m ON m."threadId" = t."id"
    WHERE t."chatbotId" = ${chatbotId}::uuid
      AND m."role" = 'assistant'
      AND m."createdAt" > ${utcTimestamp(new Date(now.getTime() - EXAM_HEALTH_WINDOW_MS))}`
  const succeeded = Prisma.sql`"status" = 'COMPLETED' AND NOT "interrupted"`

  const [[stats], servedModels] = await Promise.all([
    prisma.$queryRaw<ExamAnswerStats[]>(Prisma.sql`
      WITH answers AS (${recentAnswers})
      SELECT count(*) FILTER (WHERE ${succeeded})::int AS "completed",
             count(*) FILTER (WHERE "status" = 'FAILED')::int AS "failed",
             count(*) FILTER (WHERE "status" = 'COMPLETED' AND "interrupted")::int AS "interrupted",
             count(*) FILTER (WHERE "status" = 'IN_PROGRESS')::int AS "running",
             count(*) FILTER (
               WHERE "status" = 'IN_PROGRESS'
                 AND "createdAt" < ${utcTimestamp(new Date(now.getTime() - EXAM_ANSWER_ABANDONED_MS))}
             )::int AS "overdue",
             (percentile_cont(0.5) WITHIN GROUP (ORDER BY "seconds") FILTER (WHERE ${succeeded}))::float8 AS "medianSeconds",
             (percentile_cont(0.95) WITHIN GROUP (ORDER BY "seconds") FILTER (WHERE ${succeeded}))::float8 AS "p95Seconds"
      FROM answers`),
    prisma.$queryRaw<ChatbotExamHealth['servedModels']>(Prisma.sql`
      WITH answers AS (${recentAnswers})
      SELECT "servedModelId" AS "modelId", count(*)::int AS "answers"
      FROM answers
      WHERE ${succeeded}
      GROUP BY "servedModelId"
      ORDER BY count(*) DESC, "servedModelId"`),
  ])

  return { ...stats!, state: resolveExamHealth(stats!), servedModels }
}

/** The chatbots of an assessment course, for the links to their exam pages. */
export async function getAssessmentCourseChatbots(
  { courseId }: { courseId: string },
  ctx: ContextWithUser
) {
  return await ctx.prisma.chatbot.findMany({
    where: { courseId, course: { isAssessmentEnabled: true } },
    select: { id: true, name: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  })
}

/**
 * Live view of one exam chatbot: how answers are doing and where every student
 * stands. It returns states, counts and times, never message text.
 */
export async function getChatbotExamMonitor(
  {
    courseId,
    chatbotId,
    now = new Date(),
  }: { courseId: string; chatbotId: string; now?: Date },
  ctx: ContextWithUser
): Promise<ChatbotExamMonitor> {
  const chatbot = await ctx.prisma.chatbot.findFirst({
    where: { id: chatbotId, courseId },
    select: {
      id: true,
      name: true,
      status: true,
      disclaimerId: true,
      examOpensAt: true,
      examClosesAt: true,
      examDurationMinutes: true,
      course: { select: { name: true, isAssessmentEnabled: true } },
    },
  })
  if (!chatbot) {
    throw new GraphQLError('Chatbot not found', {
      extensions: { code: 'CHATBOT_NOT_FOUND' },
    })
  }
  if (!chatbot.course.isAssessmentEnabled) {
    throw new GraphQLError('Course is not assessment-enabled', {
      extensions: { code: 'COURSE_NOT_ASSESSMENT' },
    })
  }

  const [invitations, participations, credits, activity, health] =
    await Promise.all([
      ctx.prisma.participantInvitation.findMany({
        where: { courseId },
        select: {
          id: true,
          email: true,
          matriculationNumber: true,
          participantId: true,
          extraTimeMinutes: true,
          isTestAccount: true,
        },
        // Of several invitations of one student, the chat applies the longest
        // extra time, so that one comes first.
        orderBy: [
          { extraTimeMinutes: { sort: 'desc', nulls: 'last' } },
          { id: 'asc' },
        ],
      }),
      ctx.prisma.participation.findMany({
        where: { courseId },
        select: {
          participantId: true,
          participant: { select: { email: true, username: true } },
        },
      }),
      ctx.prisma.chatUsageCredits.findMany({
        where: { chatbotId },
        select: { participantId: true, disclaimerAcceptedAt: true },
      }),
      readConversationActivity(ctx.prisma, chatbotId),
      readExamHealth(ctx.prisma, chatbotId, now),
    ])

  const schedule = {
    opensAt: chatbot.examOpensAt,
    closesAt: chatbot.examClosesAt,
    durationMinutes: chatbot.examDurationMinutes,
  }
  // The chat creates the credits row on the first visit; the notice is
  // accepted there too, when the chatbot has one.
  const opened = new Set(
    credits
      .filter((row) => !chatbot.disclaimerId || row.disclaimerAcceptedAt)
      .map((row) => row.participantId)
  )
  const invitationByParticipant = new Map<
    string,
    (typeof invitations)[number]
  >()
  for (const invitation of invitations) {
    if (
      invitation.participantId &&
      !invitationByParticipant.has(invitation.participantId)
    ) {
      invitationByParticipant.set(invitation.participantId, invitation)
    }
  }
  const testParticipants = new Set(
    invitations.flatMap((invitation) =>
      invitation.isTestAccount && invitation.participantId
        ? [invitation.participantId]
        : []
    )
  )

  const toStudent = (
    participantId: string | null,
    enrolled: boolean,
    invitation: (typeof invitations)[number] | undefined,
    fallbackEmail: string | null
  ): ChatbotExamStudent => {
    const conversation = participantId ? activity.get(participantId) : undefined
    const startedAt = conversation?.startedAt ?? null
    const endsAt = resolveExamEnd(
      schedule,
      invitation?.extraTimeMinutes ?? null,
      startedAt
    )
    const problem = resolveAnswerProblem(
      conversation?.latestAnswer ?? null,
      now
    )
    const state = resolveStudentState({
      enrolled,
      opened: participantId !== null && opened.has(participantId),
      problem,
      lastQuestionAt: conversation?.lastQuestionAt ?? null,
      endsAt,
      now,
    })
    return {
      key: participantId ?? `invitation-${invitation?.id}`,
      participantId,
      email: invitation?.email ?? fallbackEmail,
      matriculationNumber: invitation?.matriculationNumber ?? null,
      isTestAccount:
        invitation?.isTestAccount === true ||
        (participantId !== null && testParticipants.has(participantId)),
      state,
      problem: state === 'NEEDS_HELP' ? problem : null,
      questionCount: conversation?.questionCount ?? 0,
      startedAt,
      lastQuestionAt: conversation?.lastQuestionAt ?? null,
      endsAt,
    }
  }

  const enrolledIds = new Set(participations.map((row) => row.participantId))
  const enrolledMatriculationNumbers = new Set(
    invitations.flatMap((invitation) =>
      invitation.matriculationNumber &&
      invitation.participantId &&
      enrolledIds.has(invitation.participantId)
        ? [invitation.matriculationNumber]
        : []
    )
  )
  const withoutAccess = invitations.filter(
    (invitation) =>
      !invitation.participantId || !enrolledIds.has(invitation.participantId)
  )
  const isUnused = (invitation: (typeof invitations)[number]) =>
    invitation.matriculationNumber !== null &&
    enrolledMatriculationNumbers.has(invitation.matriculationNumber)

  const rows = [
    ...participations.map(({ participantId, participant }) =>
      toStudent(
        participantId,
        true,
        invitationByParticipant.get(participantId),
        participant.email ?? participant.username
      )
    ),
    ...withoutAccess
      .filter((invitation) => !isUnused(invitation))
      .map((invitation) =>
        toStudent(invitation.participantId, false, invitation, null)
      ),
  ].sort(
    (a, b) =>
      EXAM_STUDENT_STATES.indexOf(a.state) -
        EXAM_STUDENT_STATES.indexOf(b.state) ||
      (a.email ?? '').localeCompare(b.email ?? '')
  )
  const students = rows.filter((row) => !row.isTestAccount)

  return {
    id: chatbot.id,
    name: chatbot.name,
    courseName: chatbot.course.name,
    status: chatbot.status,
    generatedAt: now,
    schedule: { id: chatbot.id, ...schedule },
    health,
    studentCount: students.length,
    startedCount: students.filter((row) => row.startedAt !== null).length,
    students,
    testAccounts: rows.filter((row) => row.isTestAccount),
    unusedInvitations: withoutAccess.filter(isUnused).map((invitation) => ({
      key: `invitation-${invitation.id}`,
      email: invitation.email,
      matriculationNumber: invitation.matriculationNumber,
    })),
  }
}
