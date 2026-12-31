import type { ContextWithUser } from '@klicker-uzh/graphql/adaptive-context-types'
import * as DB from '@klicker-uzh/prisma/client'
import {
  type AdaptiveAttemptReviewAccuracy,
  summarizeAdaptiveReviewAccuracy,
} from './adaptivePracticeQuizAttemptAccuracy.js'
import {
  type AdaptiveDiagnosticNodeResult,
  type AdaptiveDiagnosticSummary,
  adaptivePseudonymCode,
  buildAdaptiveAttemptDiagnostic,
} from './adaptivePracticeQuizAttemptDiagnosticsModel.js'
import { adaptivePracticeQuizError } from './adaptivePracticeQuizErrors.js'
import { getEffectivelyEnabledRuntimeNodes } from './adaptivePracticeQuizEstimatePersistence.js'
import { createAdaptiveV1LevelDetermination } from './adaptivePracticeQuizLevelDetermination.js'
import {
  type LoadedAdaptiveRuntime,
  loadAdaptiveRuntime,
} from './adaptivePracticeQuizRuntimeData.js'
import { isAdaptiveTestingInfoEnabled } from './adaptivePracticeQuizTestingInfo.js'
import { serializeMasteryView } from './adaptivePracticeQuizV1EstimateView.js'
import { getAdaptiveRootWeightShares } from './adaptivePracticeQuizWeightShares.js'

/**
 * Lecturer attempt diagnostics. Only where ADAPTIVE_QUIZ_SHOW_SOLUTIONS=true
 * (staging, local): students are told that instructors see only anonymous
 * group results, so production never exposes per-attempt data. Callers are
 * authorized by the GraphQL field (asUser + ADMIN permission on the quiz).
 * Only completed attempts of the current publication are listed; attempts of
 * earlier publications are counted.
 */

const attemptSelect = (reviewerId: string) =>
  ({
    id: true,
    participationId: true,
    measurementVersion: true,
    stopReason: true,
    startedAt: true,
    completedAt: true,
    elapsedSeconds: true,
    engineRevision: true,
    estimates: {
      select: {
        nodeKind: true,
        nodeId: true,
        theta: true,
        standardError: true,
        responseCount: true,
        stopReason: true,
        coverageStatus: true,
      },
    },
    responses: {
      select: {
        order: true,
        poolItemId: true,
        elementId: true,
        correct: true,
        score: true,
        overallThetaAfter: true,
        competenceThetaBefore: true,
        competenceStandardErrorBefore: true,
        competenceThetaAfter: true,
        competenceStandardErrorAfter: true,
      },
      orderBy: { order: 'asc' },
    },
    // Only the requesting lecturer's own review.
    reviews: {
      where: { reviewerId },
      select: {
        verdict: true,
        expectedOverallLevelLabel: true,
        expectedCompetenceLevels: true,
        comment: true,
        updatedAt: true,
      },
    },
  }) satisfies DB.Prisma.AdaptivePracticeQuizAttemptSelect

/**
 * Completed attempts of one algorithm version: the publication (with its
 * frozen stop settings), the engine build and the estimator implementation
 * they ran on, and when the first and last of them started.
 */
export type AdaptiveAttemptVersion = {
  publicationVersion: number | null
  publishedAt: Date | null
  current: boolean
  engineRevision: string | null
  estimatorImplementationVersion: string | null
  measurementVersion: string
  attemptCount: number
  firstStartedAt: Date
  lastStartedAt: Date
  totalQuestionCap: number | null
  minQuestionsPerLeaf: number | null
  classificationZ: number | null
  classificationToleranceBands: number | null
  levelReachedFrom: number | null
  /** IRT_V1 randomized routing; null for IRT v2 and unpublished groups. */
  randomizedRouting: boolean | null
}

export type AdaptiveAttemptDiagnosticsList = {
  levelLabels: string[]
  attempts: AdaptiveDiagnosticSummary[]
  /** Every algorithm version completed attempts ran on, newest first. */
  versions: AdaptiveAttemptVersion[]
  earlierPublicationAttemptCount: number
  /** Attempts whose answers still lack stored competence estimates. */
  incompleteEstimateAttemptCount: number
  accuracy: AdaptiveAttemptReviewAccuracy
}

export type AdaptiveAttemptDiagnosticDetail = {
  levelLabels: string[]
  summary: AdaptiveDiagnosticSummary
  nodes: AdaptiveDiagnosticNodeResult[]
}

async function loadDiagnosticsInput(
  practiceQuizId: string,
  ctx: ContextWithUser
) {
  const runtime = await loadAdaptiveRuntime(ctx.prisma, practiceQuizId, {
    includeAlgorithmData: true,
  })
  const [attempts, earlierPublicationAttemptCount] = await Promise.all([
    ctx.prisma.adaptivePracticeQuizAttempt.findMany({
      where: {
        practiceQuizId,
        publicationId: runtime.publication.id,
        status: DB.AdaptivePracticeQuizAttemptStatus.COMPLETED,
      },
      select: attemptSelect(ctx.user.sub),
      orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
    }),
    ctx.prisma.adaptivePracticeQuizAttempt.count({
      where: {
        practiceQuizId,
        publicationId: { not: runtime.publication.id },
        status: DB.AdaptivePracticeQuizAttemptStatus.COMPLETED,
      },
    }),
  ])
  return { runtime, attempts, earlierPublicationAttemptCount }
}

type LoadedDiagnosticAttempt = Awaited<
  ReturnType<typeof loadDiagnosticsInput>
>['attempts'][number]

function buildDiagnostics(
  runtime: LoadedAdaptiveRuntime,
  attempts: LoadedDiagnosticAttempt[]
) {
  const nodes = getEffectivelyEnabledRuntimeNodes(runtime.algorithm.nodes)
  const nodeNames = new Map(
    runtime.publication.hierarchicalWeightSnapshot.map(({ nodeId, name }) => [
      nodeId,
      name,
    ])
  )
  const levels = runtime.algorithm.levels
  const levelsById = new Map(levels.map((level) => [level.id, level]))
  const levelIdsWithElements = new Set(
    runtime.pool.map(({ levelId }) => levelId)
  )
  const weightShares = getAdaptiveRootWeightShares(runtime.algorithm.nodes)
  const attemptNumbers = new Map<number, number>()

  // Attempts arrive in start order, so the counter numbers each
  // participation's retakes from 1.
  return attempts.map((attempt) => {
    const attemptNumber = (attemptNumbers.get(attempt.participationId) ?? 0) + 1
    attemptNumbers.set(attempt.participationId, attemptNumber)
    const determination = createAdaptiveV1LevelDetermination({
      runtime,
      answeredPoolItemIds: attempt.responses.map(
        ({ poolItemId }) => poolItemId
      ),
      coverageStatusByLeaf: new Map(
        attempt.estimates.flatMap((estimate) =>
          estimate.nodeKind === DB.AdaptiveEstimateNodeKind.SUBCOMPETENCE &&
          estimate.nodeId !== null
            ? [[estimate.nodeId, estimate.coverageStatus] as const]
            : []
        )
      ),
    })
    return buildAdaptiveAttemptDiagnostic(
      {
        nodes,
        nodeNames,
        levels,
        settings: runtime.algorithm.settings,
        poolById: runtime.poolById,
        levelIdsWithElements,
        weightShares,
        isDetermined: (nodeId, estimate) =>
          determination.isDetermined(nodeId, estimate),
        abstractLevelOf: (estimate) =>
          serializeMasteryView({
            estimate,
            levelsById,
            settings: runtime.algorithm.settings,
            masteryFrom: runtime.masteryFrom,
            levelGroups: runtime.levelGroups,
            masteryTier: runtime.masteryTier,
          }),
      },
      { ...attempt, review: attempt.reviews[0] ?? null },
      attemptNumber
    )
  })
}

/** Groups all completed attempts of the quiz by algorithm version. */
export async function loadAdaptiveAttemptVersions(
  practiceQuizId: string,
  currentPublicationId: string,
  prisma: ContextWithUser['prisma']
): Promise<AdaptiveAttemptVersion[]> {
  const groups = await prisma.adaptivePracticeQuizAttempt.groupBy({
    by: [
      'publicationId',
      'engineRevision',
      'estimatorImplementationVersion',
      'measurementVersion',
    ],
    where: {
      practiceQuizId,
      status: DB.AdaptivePracticeQuizAttemptStatus.COMPLETED,
    },
    _count: { _all: true },
    _min: { startedAt: true },
    _max: { startedAt: true },
  })
  const publicationIds = [
    ...new Set(groups.flatMap(({ publicationId }) => publicationId ?? [])),
  ]
  const publications = new Map(
    (
      await prisma.practiceQuizAdaptivePublication.findMany({
        where: { id: { in: publicationIds } },
        select: {
          id: true,
          version: true,
          publishedAt: true,
          totalQuestionCap: true,
          evidenceMinimumSnapshot: true,
        },
      })
    ).map((publication) => [publication.id, publication])
  )
  return groups
    .map((group) => {
      const publication = group.publicationId
        ? publications.get(group.publicationId)
        : undefined
      const evidence = publication?.evidenceMinimumSnapshot
      return {
        publicationVersion: publication?.version ?? null,
        publishedAt: publication?.publishedAt ?? null,
        current: group.publicationId === currentPublicationId,
        engineRevision: group.engineRevision,
        estimatorImplementationVersion: group.estimatorImplementationVersion,
        measurementVersion: group.measurementVersion,
        attemptCount: group._count._all,
        firstStartedAt: group._min.startedAt!,
        lastStartedAt: group._max.startedAt!,
        totalQuestionCap: publication?.totalQuestionCap ?? null,
        minQuestionsPerLeaf: evidence?.minimumResponsesPerLeaf ?? null,
        classificationZ: evidence?.classificationZ ?? null,
        classificationToleranceBands:
          evidence?.classificationToleranceBands ?? null,
        levelReachedFrom: evidence?.levelReachedFrom ?? null,
        randomizedRouting:
          evidence && group.measurementVersion === 'IRT_V1'
            ? evidence.randomizedRouting !== false
            : null,
      }
    })
    .sort((a, b) => b.lastStartedAt.getTime() - a.lastStartedAt.getTime())
}

const levelLabelsOf = (runtime: LoadedAdaptiveRuntime) =>
  runtime.algorithm.levels
    .slice()
    .sort((a, b) => a.order - b.order)
    .map(({ label }) => label)

export async function getAdaptivePracticeQuizAttemptDiagnostics(
  { practiceQuizId }: { practiceQuizId: string },
  ctx: ContextWithUser,
  showSolutions: string | undefined = process.env.ADAPTIVE_QUIZ_SHOW_SOLUTIONS
): Promise<AdaptiveAttemptDiagnosticsList | null> {
  if (!isAdaptiveTestingInfoEnabled(showSolutions)) return null
  const { runtime, attempts, earlierPublicationAttemptCount } =
    await loadDiagnosticsInput(practiceQuizId, ctx)
  const versions = await loadAdaptiveAttemptVersions(
    practiceQuizId,
    runtime.publication.id,
    ctx.prisma
  )
  // Newest first for the table.
  const summaries = buildDiagnostics(runtime, attempts)
    .map(({ summary }) => summary)
    .reverse()
  return {
    levelLabels: levelLabelsOf(runtime),
    attempts: summaries,
    versions,
    earlierPublicationAttemptCount,
    incompleteEstimateAttemptCount: summaries.filter(
      ({ estimatesComplete }) => !estimatesComplete
    ).length,
    accuracy: summarizeAdaptiveReviewAccuracy(
      summaries,
      levelLabelsOf(runtime)
    ),
  }
}

export async function getAdaptivePracticeQuizAttemptDiagnostic(
  {
    practiceQuizId,
    attemptCode,
  }: { practiceQuizId: string; attemptCode: string },
  ctx: ContextWithUser,
  showSolutions: string | undefined = process.env.ADAPTIVE_QUIZ_SHOW_SOLUTIONS
): Promise<AdaptiveAttemptDiagnosticDetail | null> {
  if (!isAdaptiveTestingInfoEnabled(showSolutions)) return null
  const { runtime, attempts } = await loadDiagnosticsInput(practiceQuizId, ctx)
  const index = attempts.findIndex(
    ({ id }) => adaptivePseudonymCode('attempt', id) === attemptCode
  )
  if (index < 0) {
    throw adaptivePracticeQuizError(
      'The adaptive attempt was not found in this practice quiz.',
      'ADAPTIVE_ATTEMPT_NOT_FOUND'
    )
  }
  // Attempt numbers need the earlier attempts of the same participation.
  const diagnostic = buildDiagnostics(runtime, attempts.slice(0, index + 1)).at(
    -1
  )!
  return { levelLabels: levelLabelsOf(runtime), ...diagnostic }
}
