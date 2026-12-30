import {
  type AdaptiveCertaintyLevel,
  type AdaptiveResultEstimate,
  getAdaptiveResultCertainty,
  getAdaptiveResultState,
} from '@klicker-uzh/adaptive-contract'
import type { ContextWithUser } from '@klicker-uzh/graphql/adaptive-context-types'
import * as DB from '@klicker-uzh/prisma/client'
import { serializeAdaptiveStudentResult } from './adaptivePracticeQuizParticipantViews.js'
import { withAdaptiveAttemptTransaction } from './adaptivePracticeQuizRepository.js'
import {
  type AdaptiveAttemptRuntimeRecord,
  adaptiveAttemptRuntimeInclude,
  type LoadedAdaptiveRuntime,
  loadAdaptiveRuntime,
  lockAdaptiveAttemptLifecycle,
  requireParticipantAdaptiveAttempt,
} from './adaptivePracticeQuizRuntimeData.js'
import {
  completeAdaptiveAttemptForTimeLimit,
  isAdaptiveAttemptExpired,
} from './adaptivePracticeQuizTimeLimit.js'

// Affiliation whose account email identifies a student in assessment results,
// as in the live quiz results.
const PREFERRED_AFFILIATION = 'uzh'

export type AdaptivePracticeQuizAssessmentResultStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  /** Time is up, but the student has not returned to close the attempt. */
  | 'EXPIRED'
  | 'COMPLETED'

export type AdaptivePracticeQuizAssessmentCompetenceLevel = {
  competenceId: number
  levelLabel: string | null
  /** Best guess when there is too little evidence to report a level. */
  roughLevelLabel: string | null
  /** Estimate of a finished attempt that is not certain enough. */
  estimatedLevelLabel: string | null
}

export type AdaptivePracticeQuizAssessmentStudentResult = {
  participantId: string
  email: string | null
  givenName: string | null
  surname: string | null
  matriculationNumber: string | null
  status: AdaptivePracticeQuizAssessmentResultStatus
  /** Completed because the time limit was reached. */
  timeRanOut: boolean
  levelLabel: string | null
  /** Estimate of a finished attempt that is not certain enough. */
  estimatedLevelLabel: string | null
  /** The certainty the student sees. */
  certainty: AdaptiveCertaintyLevel | null
  competenceLevels: AdaptivePracticeQuizAssessmentCompetenceLevel[]
  answeredQuestions: number | null
  durationSeconds: number | null
  completedAt: Date | null
}

export type AdaptivePracticeQuizAssessmentResults = {
  practiceQuizId: string
  name: string
  competences: Array<{ id: number; name: string }>
  students: AdaptivePracticeQuizAssessmentStudentResult[]
}

/**
 * Named results of an adaptive quiz in assessment mode. Returns null unless
 * the quiz is in assessment mode and the user administers its assessment
 * course; access to the quiz alone is not enough.
 */
export async function getAdaptivePracticeQuizAssessmentResults(
  { practiceQuizId }: { practiceQuizId: string },
  ctx: ContextWithUser
): Promise<AdaptivePracticeQuizAssessmentResults | null> {
  const quiz = await findAdministeredAssessmentQuiz(practiceQuizId, ctx)
  if (!quiz) return null

  const [participations, attempts] = await Promise.all([
    ctx.prisma.participation.findMany({
      where: { courseId: quiz.courseId },
      select: {
        participantId: true,
        assessmentGivenName: true,
        assessmentSurname: true,
        assessmentMatriculationNumber: true,
        participant: {
          select: {
            email: true,
            accounts: {
              where: { ssoType: PREFERRED_AFFILIATION },
              select: { ssoEmail: true },
            },
          },
        },
      },
      orderBy: { id: 'asc' },
    }),
    ctx.prisma.adaptivePracticeQuizAttempt.findMany({
      where: { practiceQuizId },
      include: adaptiveAttemptRuntimeInclude,
    }),
  ])

  const attemptByParticipant = new Map(
    attempts.map((attempt) => [attempt.participantId, attempt])
  )
  const loadRuntime = createRuntimeLoader(practiceQuizId, ctx.prisma)
  const competences = new Map<number, string>()
  const students: AdaptivePracticeQuizAssessmentStudentResult[] = []

  for (const participation of participations) {
    const { participant } = participation
    const student: AdaptivePracticeQuizAssessmentStudentResult = {
      participantId: participation.participantId,
      email: participant.accounts[0]?.ssoEmail ?? participant.email,
      givenName: participation.assessmentGivenName,
      surname: participation.assessmentSurname,
      matriculationNumber: participation.assessmentMatriculationNumber,
      status: 'NOT_STARTED',
      timeRanOut: false,
      levelLabel: null,
      estimatedLevelLabel: null,
      certainty: null,
      competenceLevels: [],
      answeredQuestions: null,
      durationSeconds: null,
      completedAt: null,
    }
    students.push(student)

    const attempt = attemptByParticipant.get(participation.participantId)
    if (!attempt) continue

    // The publication the attempt was taken on, not the current one.
    const runtime = await loadRuntime(attempt.publicationId)
    const { competenceNames, ...result } = describeAssessmentAttempt(
      runtime,
      attempt
    )
    Object.assign(student, result)
    for (const [id, name] of competenceNames) competences.set(id, name)
  }

  return {
    practiceQuizId,
    name: quiz.name,
    competences: [...competences].map(([id, name]) => ({ id, name })),
    students,
  }
}

/** Status and levels of one attempt, as shown to course admins. */
export function describeAssessmentAttempt(
  runtime: LoadedAdaptiveRuntime,
  attempt: AdaptiveAttemptRuntimeRecord
): Pick<
  AdaptivePracticeQuizAssessmentStudentResult,
  | 'status'
  | 'timeRanOut'
  | 'levelLabel'
  | 'estimatedLevelLabel'
  | 'certainty'
  | 'competenceLevels'
  | 'answeredQuestions'
  | 'durationSeconds'
  | 'completedAt'
> & { competenceNames: Array<[number, string]> } {
  const answeredQuestions = attempt.responses.length
  if (attempt.status !== DB.AdaptivePracticeQuizAttemptStatus.COMPLETED) {
    return {
      status: isAdaptiveAttemptExpired(runtime, attempt)
        ? 'EXPIRED'
        : 'IN_PROGRESS',
      timeRanOut: false,
      levelLabel: null,
      estimatedLevelLabel: null,
      certainty: null,
      competenceLevels: [],
      competenceNames: [],
      answeredQuestions,
      durationSeconds: null,
      completedAt: null,
    }
  }

  // The same view and display rules as the student's result page, so both
  // always read the same level and certainty.
  const result = serializeAdaptiveStudentResult(runtime, attempt, 'false')
  const overall = { ...result, responseCount: result.answeredQuestions }
  return {
    status: 'COMPLETED',
    timeRanOut:
      attempt.stopReason === DB.AdaptivePracticeQuizStopReason.TIME_LIMIT,
    ...displayedLevel(overall),
    certainty: getAdaptiveResultCertainty(overall),
    competenceLevels: result.competenceProfile.map((node) => ({
      competenceId: node.id,
      roughLevelLabel: null,
      ...displayedLevel({ ...node, levelBands: result.levelBands }),
    })),
    competenceNames: result.competenceProfile.map(({ id, name }) => [id, name]),
    answeredQuestions,
    durationSeconds: Math.round(
      (result.completedAt.getTime() - attempt.startedAt.getTime()) / 1_000
    ),
    completedAt: result.completedAt,
  }
}

/** The level as the student reads it: reported, estimated or rough. */
function displayedLevel(estimate: AdaptiveResultEstimate) {
  const state = getAdaptiveResultState(estimate)
  const estimated = state.kind === 'ESTIMATED' ? state.levelLabel : null
  return {
    levelLabel: state.kind === 'DETERMINED' ? state.levelLabel : null,
    estimatedLevelLabel: estimate.roughLevelLabel ? null : estimated,
    ...(estimate.roughLevelLabel ? { roughLevelLabel: estimated } : {}),
  }
}

/**
 * Closes attempts whose time is up. This normally happens when the student
 * returns; a student who closed the tab would otherwise have no result.
 */
export async function finalizeExpiredAdaptivePracticeQuizAttempts(
  { practiceQuizId }: { practiceQuizId: string },
  ctx: ContextWithUser
): Promise<number | null> {
  const quiz = await findAdministeredAssessmentQuiz(practiceQuizId, ctx)
  if (!quiz) return null

  const openAttempts = await ctx.prisma.adaptivePracticeQuizAttempt.findMany({
    where: {
      practiceQuizId,
      status: DB.AdaptivePracticeQuizAttemptStatus.IN_PROGRESS,
    },
    select: {
      id: true,
      courseId: true,
      practiceQuizId: true,
      configId: true,
      publicationId: true,
      participantId: true,
      startedAt: true,
    },
  })
  const loadRuntime = createRuntimeLoader(practiceQuizId, ctx.prisma)
  let finalized = 0
  for (const { participantId, startedAt, ...identity } of openAttempts) {
    const runtime = await loadRuntime(identity.publicationId)
    if (!isAdaptiveAttemptExpired(runtime, { startedAt })) continue

    const closed = await withAdaptiveAttemptTransaction(ctx, async (prisma) => {
      await lockAdaptiveAttemptLifecycle({
        prisma,
        identity,
        participantId,
        requireCourseEnabled: false,
      })
      const attempt = await requireParticipantAdaptiveAttempt(
        prisma,
        identity.id,
        participantId
      )
      // The student may have returned in the meantime.
      if (attempt.status !== DB.AdaptivePracticeQuizAttemptStatus.IN_PROGRESS) {
        return false
      }
      await completeAdaptiveAttemptForTimeLimit({ prisma, runtime, attempt })
      return true
    })
    if (closed) finalized += 1
  }
  return finalized
}

/** Results by name need OWNER or ADMIN on the assessment course itself. */
export function administeredAssessmentCourseWhere(ctx: ContextWithUser) {
  return {
    isAssessmentEnabled: true,
    permissions: {
      some: {
        userId: ctx.user.sub,
        permissionLevel: {
          in: [DB.PermissionLevel.OWNER, DB.PermissionLevel.ADMIN],
        },
      },
    },
  } satisfies DB.Prisma.CourseWhereInput
}

async function findAdministeredAssessmentQuiz(
  practiceQuizId: string,
  ctx: ContextWithUser
) {
  return await ctx.prisma.practiceQuiz.findFirst({
    where: {
      id: practiceQuizId,
      isDeleted: false,
      mode: DB.PracticeQuizMode.ADAPTIVE,
      isAssessmentEnabled: true,
      course: administeredAssessmentCourseWhere(ctx),
    },
    select: { name: true, courseId: true },
  })
}

function createRuntimeLoader(
  practiceQuizId: string,
  prisma: ContextWithUser['prisma']
) {
  const runtimes = new Map<string, Promise<LoadedAdaptiveRuntime>>()
  return (publicationId: string) => {
    const existing = runtimes.get(publicationId)
    if (existing) return existing
    const runtime = loadAdaptiveRuntime(prisma, practiceQuizId, {
      includeAlgorithmData: true,
      publicationId,
    })
    runtimes.set(publicationId, runtime)
    return runtime
  }
}
