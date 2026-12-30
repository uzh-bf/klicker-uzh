import type { ContextWithUser } from '@klicker-uzh/graphql/adaptive-context-types'
import * as DB from '@klicker-uzh/prisma/client'
import { assertAdaptiveAssessmentAccess } from './adaptivePracticeQuizAssessmentMode.js'
import {
  type AdaptivePracticeQuizAssessmentStudentResult,
  administeredAssessmentCourseWhere,
  describeAssessmentAttempt,
} from './adaptivePracticeQuizAssessmentResults.js'
import {
  adaptiveAttemptRuntimeInclude,
  loadAdaptiveRuntime,
} from './adaptivePracticeQuizRuntimeData.js'

export type AdaptivePracticeQuizCourseAssessmentQuiz = {
  practiceQuizId: string
  displayName: string
  completedCount: number
  /** Started and not completed; some may have run out of time. */
  openCount: number
  participantCount: number
}

export type AdaptivePracticeQuizCourseAssessmentStudentQuiz = {
  practiceQuizId: string
  displayName: string
} & Pick<
  AdaptivePracticeQuizAssessmentStudentResult,
  'status' | 'timeRanOut' | 'levelLabel' | 'confidence' | 'completedAt'
>

/**
 * Adaptive quizzes for the course's assessment results page. They have levels
 * instead of points, so they are listed next to the course points and never
 * added to them. Returns null unless the user administers the course.
 */
export async function getAdaptivePracticeQuizCourseAssessment(
  { courseId }: { courseId: string },
  ctx: ContextWithUser
): Promise<AdaptivePracticeQuizCourseAssessmentQuiz[] | null> {
  const course = await ctx.prisma.course.findFirst({
    where: { id: courseId, ...administeredAssessmentCourseWhere(ctx) },
    select: {
      _count: { select: { participations: true } },
      practiceQuizzes: courseAssessmentQuizzes,
    },
  })
  if (!course) return null

  const attempts = await ctx.prisma.adaptivePracticeQuizAttempt.groupBy({
    by: ['practiceQuizId', 'status'],
    where: {
      practiceQuizId: { in: course.practiceQuizzes.map(({ id }) => id) },
    },
    // One attempt per student, so attempts count students.
    _count: { _all: true },
  })
  const count = (
    quizId: string,
    status: DB.AdaptivePracticeQuizAttemptStatus
  ) =>
    attempts.find(
      (group) => group.practiceQuizId === quizId && group.status === status
    )?._count._all ?? 0
  return course.practiceQuizzes.map(({ id, displayName }) => ({
    practiceQuizId: id,
    displayName,
    completedCount: count(id, DB.AdaptivePracticeQuizAttemptStatus.COMPLETED),
    openCount: count(id, DB.AdaptivePracticeQuizAttemptStatus.IN_PROGRESS),
    participantCount: course._count.participations,
  }))
}

/** The same quizzes with the result of one course participant. */
export async function getAdaptivePracticeQuizCourseAssessmentStudent(
  { courseId, participantId }: { courseId: string; participantId: string },
  ctx: ContextWithUser
): Promise<AdaptivePracticeQuizCourseAssessmentStudentQuiz[] | null> {
  const course = await ctx.prisma.course.findFirst({
    where: {
      id: courseId,
      ...administeredAssessmentCourseWhere(ctx),
      participations: { some: { participantId } },
    },
    select: { practiceQuizzes: courseAssessmentQuizzes },
  })
  if (!course) return null
  return describeStudentQuizzes(course.practiceQuizzes, participantId, ctx)
}

/** The student's own named diagnostic assessments; never exposes another participant. */
export async function getStudentAdaptiveAssessmentQuizzes(
  { courseId }: { courseId: string },
  ctx: ContextWithUser
): Promise<AdaptivePracticeQuizCourseAssessmentStudentQuiz[] | null> {
  await assertAdaptiveAssessmentAccess({
    prisma: ctx.prisma,
    quiz: { courseId, isAssessmentEnabled: true },
    user: ctx.user,
  })
  const course = await ctx.prisma.course.findFirst({
    where: {
      id: courseId,
      isAssessmentEnabled: true,
      isAdaptiveLearningEnabled: true,
      deletionRequestedAt: null,
    },
    select: {
      practiceQuizzes: {
        ...courseAssessmentQuizzes,
        where: {
          isDeleted: false,
          mode: DB.PracticeQuizMode.ADAPTIVE,
          isAssessmentEnabled: true,
          OR: [
            { status: DB.PublicationStatus.PUBLISHED },
            {
              adaptiveAttempts: {
                some: {
                  participantId: ctx.user.sub,
                  status: DB.AdaptivePracticeQuizAttemptStatus.COMPLETED,
                },
              },
            },
          ],
        },
      },
    },
  })
  if (!course) return null
  return describeStudentQuizzes(course.practiceQuizzes, ctx.user.sub, ctx)
}

async function describeStudentQuizzes(
  quizzes: Array<{ id: string; displayName: string }>,
  participantId: string,
  ctx: ContextWithUser
): Promise<AdaptivePracticeQuizCourseAssessmentStudentQuiz[]> {
  const attempts = await ctx.prisma.adaptivePracticeQuizAttempt.findMany({
    where: {
      participantId,
      practiceQuizId: { in: quizzes.map(({ id }) => id) },
    },
    include: adaptiveAttemptRuntimeInclude,
  })
  const attemptByQuiz = new Map(
    attempts.map((attempt) => [attempt.practiceQuizId, attempt])
  )

  return await Promise.all(
    quizzes.map(async ({ id, displayName }) => {
      const quiz = { practiceQuizId: id, displayName }
      const attempt = attemptByQuiz.get(id)
      if (!attempt) {
        return {
          ...quiz,
          status: 'NOT_STARTED' as const,
          timeRanOut: false,
          levelLabel: null,
          confidence: null,
          completedAt: null,
        }
      }
      const runtime = await loadAdaptiveRuntime(ctx.prisma, id, {
        includeAlgorithmData: true,
        publicationId: attempt.publicationId,
      })
      const { status, timeRanOut, levelLabel, confidence, completedAt } =
        describeAssessmentAttempt(runtime, attempt)
      return {
        ...quiz,
        status,
        timeRanOut,
        levelLabel,
        confidence,
        completedAt,
      }
    })
  )
}

// Drafts are left out unless students already have results in them, which
// happens when a quiz is unpublished.
const courseAssessmentQuizzes = {
  where: {
    isDeleted: false,
    mode: DB.PracticeQuizMode.ADAPTIVE,
    isAssessmentEnabled: true,
    OR: [
      { status: DB.PublicationStatus.PUBLISHED },
      { adaptiveAttempts: { some: {} } },
    ],
  },
  select: { id: true, displayName: true },
  orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
} satisfies DB.Prisma.Course$practiceQuizzesArgs
