import type { ContextWithUser } from '@klicker-uzh/graphql/adaptive-context-types'
import * as DB from '@klicker-uzh/prisma/client'
import type { HatchetHandlerGlobalContext } from '@klicker-uzh/types'
import {
  type AdaptiveResultConfidence,
  serializeAdaptiveStudentResult,
} from './adaptivePracticeQuizParticipantViews.js'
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
}

export type AdaptivePracticeQuizAssessmentStudentResult = {
  participantId: string
  attemptId: string | null
  publicationId: string | null
  email: string | null
  givenName: string | null
  surname: string | null
  matriculationNumber: string | null
  status: AdaptivePracticeQuizAssessmentResultStatus
  /** Completed because the time limit was reached. */
  timeRanOut: boolean
  levelLabel: string | null
  confidence: AdaptiveResultConfidence | null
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
      attemptId: null,
      publicationId: null,
      email: participant.accounts[0]?.ssoEmail ?? participant.email,
      givenName: participation.assessmentGivenName,
      surname: participation.assessmentSurname,
      matriculationNumber: participation.assessmentMatriculationNumber,
      status: 'NOT_STARTED',
      timeRanOut: false,
      levelLabel: null,
      confidence: null,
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
    Object.assign(student, result, {
      attemptId: attempt.id,
      publicationId: attempt.publicationId,
    })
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
  | 'confidence'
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
      confidence: null,
      competenceLevels: [],
      competenceNames: [],
      answeredQuestions,
      durationSeconds: null,
      completedAt: null,
    }
  }

  // The same view the student sees, so both always read the same level.
  const result = serializeAdaptiveStudentResult(runtime, attempt, 'false')
  return {
    status: 'COMPLETED',
    timeRanOut:
      attempt.stopReason === DB.AdaptivePracticeQuizStopReason.TIME_LIMIT,
    levelLabel: result.levelLabel,
    confidence: result.confidence,
    competenceLevels: result.competenceProfile.map((node) => ({
      competenceId: node.id,
      levelLabel: node.levelLabel,
      roughLevelLabel: node.roughLevelLabel,
    })),
    competenceNames: result.competenceProfile.map(({ id, name }) => [id, name]),
    answeredQuestions,
    durationSeconds: Math.round(
      (result.completedAt.getTime() - attempt.startedAt.getTime()) / 1_000
    ),
    completedAt: result.completedAt,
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

  const result = await sweepExpiredAdaptiveAssessmentAttempts(
    ctx.prisma,
    practiceQuizId
  )
  if (result.failed > 0)
    throw new Error(
      'Some expired adaptive assessment attempts could not be finalized. Retry shortly.'
    )
  return result.finalized
}

/** Bound each sweep, isolate errors, and keep expiry based on the sealed
 * publication deadline. The same task is safe to retry after partial success.
 * No instructor, student browser, or personal data in the task payload. */
export async function sweepExpiredAdaptiveAssessmentAttempts(
  prisma: ContextWithUser['prisma'],
  practiceQuizId?: string
) {
  const candidates = await prisma.$queryRaw<
    Array<{
      id: string
      courseId: string
      practiceQuizId: string
      configId: string
      publicationId: string
      participantId: string
    }>
  >`
    SELECT a."id", a."courseId", a."practiceQuizId", a."configId", a."publicationId", a."participantId"
    FROM "AdaptivePracticeQuizAttempt" a
    JOIN "PracticeQuiz" q ON q."id" = a."practiceQuizId"
    JOIN "PracticeQuizAdaptivePublication" p ON p."id" = a."publicationId"
    JOIN "Course" c ON c."id" = a."courseId"
    WHERE a."status" = 'IN_PROGRESS' AND q."mode" = 'ADAPTIVE'
      AND q."isAssessmentEnabled" AND NOT q."isDeleted" AND c."deletionRequestedAt" IS NULL
      AND p."timeLimitSeconds" IS NOT NULL
      AND a."startedAt" + p."timeLimitSeconds" * interval '1 second' <= ${new Date()}
      ${practiceQuizId ? DB.Prisma.sql`AND q."id" = ${practiceQuizId}::uuid` : DB.Prisma.empty}
    ORDER BY a."startedAt", a."id" LIMIT 32
  `
  let finalized = 0
  let failed = 0
  const loaders = new Map<string, ReturnType<typeof createRuntimeLoader>>()
  // Bounded concurrency across independent participant locks, without one bad
  // attempt blocking the rest of this batch.
  for (let offset = 0; offset < candidates.length; offset += 4) {
    const outcomes = await Promise.allSettled(
      candidates
        .slice(offset, offset + 4)
        .map(async ({ participantId, ...identity }) => {
          let loader = loaders.get(identity.practiceQuizId)
          if (!loader) {
            loader = createRuntimeLoader(identity.practiceQuizId, prisma)
            loaders.set(identity.practiceQuizId, loader)
          }
          const runtime = await loader(identity.publicationId)
          return withAdaptiveAttemptTransaction({ prisma }, async (tx) => {
            await lockAdaptiveAttemptLifecycle({
              prisma: tx,
              identity,
              participantId,
              requireCourseEnabled: false,
            })
            const attempt = await requireParticipantAdaptiveAttempt(
              tx,
              identity.id,
              participantId
            )
            if (
              attempt.status !==
                DB.AdaptivePracticeQuizAttemptStatus.IN_PROGRESS ||
              !isAdaptiveAttemptExpired(runtime, attempt)
            )
              return false
            await completeAdaptiveAttemptForTimeLimit({
              prisma: tx,
              runtime,
              attempt,
            })
            return true
          })
        })
    )
    for (const outcome of outcomes) {
      if (outcome.status === 'rejected') failed++
      else if (outcome.value) finalized++
    }
  }
  return { finalized, failed }
}

export async function handleSweepExpiredAdaptiveAssessmentAttempts(
  _input: Record<string, never>,
  ctx: HatchetHandlerGlobalContext
) {
  const { failed } = await sweepExpiredAdaptiveAssessmentAttempts(ctx.prisma)
  if (failed)
    throw new Error(
      `Adaptive assessment expiry sweep: ${failed} attempts failed; retrying.`
    )
  return true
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
