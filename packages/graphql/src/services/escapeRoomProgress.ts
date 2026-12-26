import {
  type EscapeRoomScoredStage,
  type EscapeRoomStageOutcome,
  isEscapeRoomBonusStage,
  rankEscapeRoomScores,
  scoreEscapeRoomAttempt,
} from '@klicker-uzh/grading'
import * as DB from '@klicker-uzh/prisma/client'
import {
  ESCAPE_ROOM_SUPPORTED_ELEMENT_TYPES,
  getEscapeRoomActiveSeconds,
  isEscapeRoomExpired,
} from '@klicker-uzh/types'
import { decrypt } from '@klicker-uzh/util'
import { GraphQLError } from 'graphql'
import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Context, ContextWithUser } from '../lib/context.js'
import {
  getStageOutcome,
  isBonusAnswered,
  isClearedWithoutAnswer,
  parseEscapeRoomStageOutcomes,
} from './escapeRoomStageOutcomes.js'
import {
  getEscapeRoomEffectivePhase,
  getEscapeRoomRemainingSeconds,
  getGroupEscapeRoomSession,
} from './escapeRooms.js'
import {
  getGroupEscapeRoomStages,
  parseGroupEscapeRoomStageResponses,
} from './groupEscapeRoomSubmissions.js'
import { checkAccess } from './sharing.js'

interface EscapeRoomProgressArgs {
  practiceQuizId?: string | null
  microLearningId?: string | null
  groupActivityId?: string | null
  elementBlockId?: number | null
  liveQuizId?: string | null
}

// A participant's or group's run through an escape-room activity, as seen by
// the owning lecturer. clearedStacks/totalStacks drive the segmented progress
// bar; hintsUsedCount/penaltySeconds/timeSpentSeconds surface the cost side.
export interface EscapeRoomAttemptProgress {
  id: string | null
  participantId: string | null
  groupId: string | null
  // Anonymous team of an activity that is played in activity teams.
  activityTeamId: string | null
  teamMemberCount: number | null
  displayName: string
  avatar: string | null
  status: DB.EscapeRoomStatus | 'NOT_STARTED'
  startedAt: Date | null
  completedAt: Date | null
  lockoutUntil: Date | null
  penaltySeconds: number
  hintsUsedCount: number
  clearedStacks: number
  timeSpentSeconds: number | null
  // Ranking by the shared scoring rules; null until a stage has an outcome.
  rank: number | null
  solvedStages: number
  revealedStages: number
  skippedStages: number
  bonusCorrect: boolean | null
  rankedSeconds: number | null
}

const UNSCORED = {
  rank: null,
  solvedStages: 0,
  revealedStages: 0,
  skippedStages: 0,
  bonusCorrect: null,
  rankedSeconds: null,
} as const

function getScoredStages(
  attempt: {
    groupId: string | null
    activityTeamId: string | null
    status: DB.EscapeRoomStatus
    completedAt: Date | null
    stageResponses: unknown
    stageOutcomes: unknown
  },
  // Number of stages of a Live Quiz block; 0 for the other modes.
  liveQuizStageCount = 0
): EscapeRoomScoredStage[] {
  if (attempt.groupId || attempt.activityTeamId) {
    return parseGroupEscapeRoomStageResponses(attempt.stageResponses).flatMap(
      (entry) =>
        Number.isNaN(new Date(entry.clearedAt).getTime())
          ? []
          : [
              {
                outcome: entry.outcome ?? 'SOLVED',
                at: entry.clearedAt,
                creditSeconds: entry.creditSeconds,
              },
            ]
    )
  }
  const outcomes = parseEscapeRoomStageOutcomes(attempt.stageOutcomes).flatMap(
    (entry) =>
      entry.outcome && entry.at
        ? [
            {
              outcome: entry.outcome,
              at: entry.at,
              creditSeconds: entry.creditSeconds,
            },
          ]
        : []
  )
  // Live Quiz attempts completed before outcomes were recorded count as
  // solved at their completion time; their recorded penalties still apply.
  if (
    outcomes.length === 0 &&
    liveQuizStageCount > 0 &&
    attempt.status === DB.EscapeRoomStatus.COMPLETED &&
    attempt.completedAt
  ) {
    return Array.from({ length: liveQuizStageCount }, () => ({
      outcome: 'SOLVED' as const,
      at: attempt.completedAt as Date,
    }))
  }
  return outcomes
}

export type EscapeRoomStageMode =
  | 'PRACTICE_QUIZ'
  | 'MICROLEARNING'
  | 'GROUP_ACTIVITY'
  | 'LIVE_QUIZ'

// A stage and the element instances it contains: a stack in Practice Quiz and
// Microlearning, a single element instance in Group Activity and Live Quiz.
export interface EscapeRoomStageDescriptor {
  stageKey: string
  instanceIds: number[]
}

export interface EscapeRoomStageResult {
  stageKey: string
  outcome: EscapeRoomStageOutcome | null
  wrongAttempts: number
  hints: number
  // keys of matched typical mistakes (`<instanceId>:<mistakeKey>`)
  mistakes: string[]
}

/**
 * Normalizes one attempt of any escape-room mode to one result per stage, so
 * the per-stage insights count the same way in every mode. Hint keys are
 * `<instanceId>` or `<instanceId>:<index>` and are mapped to their stage.
 */
export function getEscapeRoomStageResults(
  mode: EscapeRoomStageMode,
  attempt: {
    status?: DB.EscapeRoomStatus
    completedAt?: Date | null
    stageOutcomes: unknown
    stageResponses?: unknown
    hintsUsed: unknown
  },
  stages: EscapeRoomStageDescriptor[]
): EscapeRoomStageResult[] {
  const outcomes = parseEscapeRoomStageOutcomes(attempt.stageOutcomes)
  const groupResponses =
    mode === 'GROUP_ACTIVITY'
      ? parseGroupEscapeRoomStageResponses(attempt.stageResponses)
      : []
  // Live Quiz attempts completed before outcomes were recorded count as solved.
  const legacySolved =
    mode === 'LIVE_QUIZ' &&
    outcomes.length === 0 &&
    attempt.status === DB.EscapeRoomStatus.COMPLETED
  const hintInstanceIds = (
    Array.isArray(attempt.hintsUsed) ? attempt.hintsUsed : []
  ).map((key) => Number(String(key).split(':')[0]))

  return stages.map((stage) => {
    const recorded = getStageOutcome(outcomes, stage.stageKey)
    const response = groupResponses.find(
      (entry) => String(entry.instanceId) === stage.stageKey
    )
    return {
      stageKey: stage.stageKey,
      outcome: response
        ? (response.outcome ?? 'SOLVED')
        : legacySolved
          ? 'SOLVED'
          : recorded.outcome,
      wrongAttempts: recorded.wrongAttempts,
      mistakes: recorded.mistakes ?? [],
      hints: hintInstanceIds.filter((id) => stage.instanceIds.includes(id))
        .length,
    }
  })
}

const STAGE_COUNT_KEYS = [
  'solved',
  'revealed',
  'skipped',
  'attemptedNotCleared',
  'notReached',
  'wrongAttempts',
  'hintsUsed',
  'bonusCorrect',
  'bonusWrong',
] as const

// Counts of one stage. `mistakeCounts` maps a mistake key to its frequency.
export type EscapeRoomStageCounts = Record<
  (typeof STAGE_COUNT_KEYS)[number],
  number
> & { mistakeCounts: Record<string, number> }

export function countEscapeRoomStageResults(
  results: EscapeRoomStageResult[]
): EscapeRoomStageCounts {
  const counts = addEscapeRoomStageCounts()
  for (const { outcome, wrongAttempts, hints, mistakes } of results) {
    for (const key of mistakes) {
      counts.mistakeCounts[key] = (counts.mistakeCounts[key] ?? 0) + 1
    }
    counts.wrongAttempts += wrongAttempts
    counts.hintsUsed += hints
    if (outcome === 'SOLVED') counts.solved += 1
    else if (outcome === 'REVEALED') counts.revealed += 1
    else if (outcome === 'SKIPPED') counts.skipped += 1
    else if (outcome === 'BONUS_CORRECT') counts.bonusCorrect += 1
    else if (outcome === 'BONUS_WRONG') counts.bonusWrong += 1
    else if (wrongAttempts > 0 || hints > 0) counts.attemptedNotCleared += 1
    else counts.notReached += 1
  }
  return counts
}

export function addEscapeRoomStageCounts(
  ...entries: Array<EscapeRoomStageCounts | undefined>
): EscapeRoomStageCounts {
  const sum = {
    ...Object.fromEntries(STAGE_COUNT_KEYS.map((key) => [key, 0])),
    mistakeCounts: {},
  } as EscapeRoomStageCounts
  for (const entry of entries) {
    if (!entry) continue
    for (const key of STAGE_COUNT_KEYS) sum[key] += entry[key]
    for (const [key, count] of Object.entries(entry.mistakeCounts)) {
      sum.mistakeCounts[key] = (sum.mistakeCounts[key] ?? 0) + count
    }
  }
  return sum
}

// Counts that the retention job kept for deleted activity teams, by stage key.
export function parseRetainedStageCounts(
  value: unknown
): Record<string, EscapeRoomStageCounts> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, EscapeRoomStageCounts>)
    : {}
}

// Per-stage counts over the started attempts of an activity, for the lecturer.
export interface EscapeRoomStageProgress {
  stageKey: string
  title: string | null
  isBonus: boolean
  solved: number
  revealed: number
  skipped: number
  // Wrong answers recorded, but the stage was never cleared.
  attemptedNotCleared: number
  // No outcome and no wrong answer recorded.
  notReached: number
  wrongAttempts: number
  hintsUsed: number
  bonusCorrect: number
  bonusWrong: number
  // Matched typical mistakes by label, most frequent first.
  mistakes: EscapeRoomStageMistakeCount[]
  debrief: string | null
}

export interface EscapeRoomStageMistakeCount {
  key: string
  label: string
  count: number
}

// Labels of the typical mistakes of a stage's elements, keyed like the
// recorded outcome keys (`<instanceId>:<mistakeKey>`).
function getMistakeLabels(elements: StageSource[]): Map<string, string> {
  const labels = new Map<string, string>()
  for (const element of elements) {
    const mistakes = (
      element.elementData as {
        options?: { mistakes?: Array<{ key?: unknown; label?: unknown }> }
      } | null
    )?.options?.mistakes
    if (!Array.isArray(mistakes)) continue
    for (const mistake of mistakes) {
      if (typeof mistake?.key !== 'string') continue
      labels.set(
        `${element.id}:${mistake.key}`,
        typeof mistake.label === 'string' && mistake.label.trim()
          ? mistake.label
          : mistake.key
      )
    }
  }
  return labels
}

export interface EscapeRoomProgress {
  activityId: string
  totalStacks: number
  timeLimit: number
  // Digest that opens the classroom projector of a Live Quiz block or a Group
  // Activity.
  projectorDigest: string | null
  attempts: EscapeRoomAttemptProgress[]
  stages: EscapeRoomStageProgress[]
}

// The debrief of a stage is the texts of its elements in element order.
function joinDebriefs(elements: Array<{ options: unknown }>): string | null {
  const texts = elements.flatMap(({ options }) => {
    const text = (options as { escapeRoomDebrief?: unknown } | null)
      ?.escapeRoomDebrief
    return typeof text === 'string' && text.trim() ? [text.trim()] : []
  })
  return texts.length > 0 ? texts.join('\n\n') : null
}

interface StageSource {
  id: number
  order: number
  options: unknown
  elementData: unknown
  element: { name: string }
}

function stackWhere(
  args: EscapeRoomProgressArgs
): DB.Prisma.ElementStackWhereInput | null {
  if (args.practiceQuizId) return { practiceQuizId: args.practiceQuizId }
  if (args.microLearningId) return { microLearningId: args.microLearningId }
  if (args.groupActivityId) return { groupActivityId: args.groupActivityId }
  return null
}

/**
 * Lecturer-facing progress view over every attempt on an escape-room activity.
 * Owner authorization is enforced by withPermission at the resolver layer; this
 * service assumes the caller already passed the WRITE/READ check.
 */
export async function getEscapeRoomProgress(
  args: EscapeRoomProgressArgs,
  ctx: ContextWithUser
): Promise<EscapeRoomProgress | null> {
  const {
    practiceQuizId,
    microLearningId,
    groupActivityId,
    elementBlockId,
    liveQuizId,
  } = args

  const activityKinds = [
    practiceQuizId,
    microLearningId,
    groupActivityId,
    elementBlockId != null && liveQuizId ? 'liveQuizBlock' : null,
  ].filter(Boolean)
  if (
    activityKinds.length !== 1 ||
    (elementBlockId != null) !== (liveQuizId != null)
  ) {
    throw new GraphQLError('Exactly one escape-room activity is required')
  }

  const activityId =
    practiceQuizId ??
    microLearningId ??
    groupActivityId ??
    (elementBlockId != null ? String(elementBlockId) : null)
  if (!activityId) {
    throw new GraphQLError('An escape-room activity id is required')
  }

  // 1. Load the escape-room config to confirm the activity is actually an
  //    escape room and to read the time limit for the header.
  const config = await ctx.prisma.escapeRoomConfig.findFirst({
    where: {
      practiceQuizId: practiceQuizId ?? undefined,
      microLearningId: microLearningId ?? undefined,
      groupActivityId: groupActivityId ?? undefined,
      elementBlockId: elementBlockId ?? undefined,
      elementBlock:
        elementBlockId != null && liveQuizId ? { liveQuizId } : undefined,
    },
    include: {
      practiceQuiz: { select: { courseId: true } },
      microLearning: { select: { courseId: true } },
      groupActivity: {
        select: {
          courseId: true,
          status: true,
          scheduledEndAt: true,
          escapeTeamSource: true,
        },
      },
      elementBlock: {
        select: { liveQuiz: { select: { courseId: true } } },
      },
    },
  })
  if (!config) return null

  // 2. Load ordered stacks with their element-instance ids so we can compute
  //    how many leading stacks a participant has fully cleared (mirrors the
  //    getPracticeQuizData masking logic).
  const where = stackWhere(args)
  const stacks = where
    ? await ctx.prisma.elementStack.findMany({
        where,
        include: {
          elements: {
            select: {
              id: true,
              elementType: true,
              order: true,
              options: true,
              elementData: true,
              element: { select: { name: true } },
            },
          },
        },
        orderBy: { order: 'asc' },
      })
    : []
  // Group Activity stages are its answerable elements; Live Quiz blocks count
  // their supported elements; individual modes count stacks.
  const liveQuizStages: StageSource[] =
    elementBlockId != null
      ? await ctx.prisma.elementInstance.findMany({
          where: {
            elementBlockId,
            elementType: { in: [...ESCAPE_ROOM_SUPPORTED_ELEMENT_TYPES] },
          },
          select: {
            id: true,
            order: true,
            options: true,
            elementData: true,
            element: { select: { name: true } },
          },
          orderBy: { order: 'asc' },
        })
      : []
  const liveQuizStageIds = liveQuizStages.map((instance) => String(instance.id))
  const totalStacks =
    elementBlockId != null
      ? liveQuizStageIds.length
      : groupActivityId
        ? getGroupEscapeRoomStages(stacks).length
        : stacks.length

  // 3. Load every attempt on this activity with the participant identity.
  const attempts = await ctx.prisma.escapeRoomAttempt.findMany({
    where: {
      practiceQuizId: practiceQuizId ?? undefined,
      microLearningId: microLearningId ?? undefined,
      groupActivityId: groupActivityId ?? undefined,
      elementBlockId: elementBlockId ?? undefined,
    },
    include: {
      participant: { select: { id: true, username: true, avatar: true } },
      group: { select: { id: true, name: true } },
      activityTeam: {
        select: { name: true, _count: { select: { members: true } } },
      },
    },
    orderBy: { startedAt: 'asc' },
  })

  // A closed Live Quiz block ends every attempt on it, including one that
  // started while the block was closing.
  const blockClosed =
    elementBlockId != null &&
    (
      await ctx.prisma.elementBlock.findUnique({
        where: { id: elementBlockId },
        select: { status: true },
      })
    )?.status === DB.ElementBlockStatus.EXECUTED

  // Pauses of a Group Activity session clock do not count as play time, and a
  // session that ended (or whose activity closed) ends every running attempt.
  const groupSession = getGroupEscapeRoomSession(config)
  const sessionEnded =
    groupSession != null &&
    config.groupActivity != null &&
    getEscapeRoomEffectivePhase(config, config.groupActivity) ===
      DB.EscapeRoomSessionPhase.ENDED

  const now = Date.now()
  const elapsedAttemptIds = attempts
    .filter(
      (attempt) =>
        attempt.status === DB.EscapeRoomStatus.IN_PROGRESS &&
        (blockClosed ||
          sessionEnded ||
          isEscapeRoomExpired(attempt, now, groupSession))
    )
    .map((attempt) => attempt.id)
  if (elapsedAttemptIds.length > 0) {
    await ctx.prisma.escapeRoomAttempt.updateMany({
      where: {
        id: { in: elapsedAttemptIds },
        status: DB.EscapeRoomStatus.IN_PROGRESS,
      },
      data: { status: DB.EscapeRoomStatus.EXPIRED },
    })
    const persistedElapsedAttempts =
      await ctx.prisma.escapeRoomAttempt.findMany({
        where: { id: { in: elapsedAttemptIds } },
        select: { id: true, status: true },
      })
    const persistedElapsedStatuses = new Map(
      persistedElapsedAttempts.map((attempt) => [attempt.id, attempt.status])
    )
    for (const attempt of attempts) {
      const persistedStatus = persistedElapsedStatuses.get(attempt.id)
      if (persistedStatus) {
        attempt.status = persistedStatus
      }
    }
  }

  // Live Quiz attempts record their cleared stages in Redis, the same set the
  // student view counts, because their responses are graded asynchronously.
  // The stored stage outcomes keep the count after the Redis keys expire.
  const liveQuizClearedByAttempt = new Map<string, Set<string>>()
  const unfinishedLiveQuizAttempts =
    elementBlockId != null
      ? attempts.filter(
          (attempt) => attempt.status !== DB.EscapeRoomStatus.COMPLETED
        )
      : []
  if (unfinishedLiveQuizAttempts.length > 0) {
    const pipeline = ctx.redisExec.pipeline()
    for (const attempt of unfinishedLiveQuizAttempts) {
      pipeline.smembers(`escape-attempt:${attempt.id}:cleared`)
    }
    const results = (await pipeline.exec()) ?? []
    const stageIds = new Set(liveQuizStageIds)
    unfinishedLiveQuizAttempts.forEach((attempt, ix) => {
      const [error, members] = results[ix] ?? [null, []]
      const cleared = new Set(
        (!error && Array.isArray(members) ? members : []).map(String)
      )
      // A reveal or skip is stored before the Redis write, so a stage counts
      // as cleared when either store says so.
      for (const entry of parseEscapeRoomStageOutcomes(attempt.stageOutcomes)) {
        if (
          entry.outcome === 'SOLVED' ||
          entry.outcome === 'REVEALED' ||
          entry.outcome === 'SKIPPED'
        ) {
          cleared.add(entry.stageKey)
        }
      }
      liveQuizClearedByAttempt.set(
        attempt.id,
        new Set([...cleared].filter((id) => stageIds.has(id)))
      )
    })
  }

  // 4. Compute cleared stacks from correct responses in one query.
  const clearedByParticipant = new Map<string, number>()
  const participantIds = attempts
    .map((a) => a.participantId)
    .filter((id): id is string => id != null)

  if (where && participantIds.length > 0 && totalStacks > 0) {
    const responses = await ctx.prisma.questionResponse.findMany({
      where: {
        participantId: { in: participantIds },
        elementInstance: { elementStack: where },
      },
      select: {
        participantId: true,
        elementInstanceId: true,
        lastResponseCorrectness: true,
      },
    })

    // participantId -> set of instance ids answered correctly
    const correct = new Map<string, Set<number>>()
    for (const resp of responses) {
      if (
        resp.participantId == null ||
        resp.lastResponseCorrectness !== DB.ResponseCorrectness.CORRECT
      ) {
        continue
      }
      if (!correct.has(resp.participantId)) {
        correct.set(resp.participantId, new Set())
      }
      correct.get(resp.participantId)!.add(resp.elementInstanceId)
    }

    for (const attempt of attempts) {
      const participantId = attempt.participantId
      if (participantId == null) continue
      const correctSet = correct.get(participantId) ?? new Set<number>()
      const outcomes = parseEscapeRoomStageOutcomes(attempt.stageOutcomes)
      let cleared = 0
      for (const stack of stacks) {
        const outcome = getStageOutcome(outcomes, stack.id)
        const allCorrect =
          stack.elements.length > 0 &&
          stack.elements.every((elem) => correctSet.has(elem.id))
        if (
          !allCorrect &&
          !isClearedWithoutAnswer(outcome) &&
          !isBonusAnswered(outcome)
        ) {
          break
        }
        cleared += 1
      }
      clearedByParticipant.set(participantId, cleared)
    }
  }

  const progressForAttempt = (
    attempt: (typeof attempts)[number]
  ): EscapeRoomAttemptProgress => {
    const hintsUsedCount = Array.isArray(attempt.hintsUsed)
      ? attempt.hintsUsed.length
      : 0

    const clearedStacks =
      elementBlockId != null
        ? attempt.status === DB.EscapeRoomStatus.COMPLETED
          ? totalStacks
          : (liveQuizClearedByAttempt.get(attempt.id)?.size ?? 0)
        : attempt.status === DB.EscapeRoomStatus.COMPLETED
          ? totalStacks
          : attempt.participantId != null
            ? (clearedByParticipant.get(attempt.participantId) ?? 0)
            : Math.min(
                parseGroupEscapeRoomStageResponses(attempt.stageResponses)
                  .length,
                totalStacks
              )

    const timeSpentSeconds = attempt.completedAt
      ? Math.round(
          getEscapeRoomActiveSeconds(
            attempt.startedAt,
            attempt.completedAt,
            groupSession
          )
        )
      : null
    const activeLockoutUntil =
      attempt.lockoutUntil != null && attempt.lockoutUntil.getTime() > now
        ? attempt.lockoutUntil
        : null

    return {
      id: attempt.id,
      participantId: attempt.participantId,
      groupId: attempt.groupId,
      activityTeamId: attempt.activityTeamId,
      teamMemberCount: attempt.activityTeam?._count.members ?? null,
      displayName:
        attempt.participant?.username ??
        attempt.group?.name ??
        attempt.activityTeam?.name ??
        'Unknown',
      avatar: attempt.participant?.avatar ?? null,
      status: attempt.status,
      startedAt: attempt.startedAt,
      completedAt: attempt.completedAt,
      lockoutUntil: activeLockoutUntil,
      penaltySeconds: attempt.penaltySeconds,
      hintsUsedCount,
      clearedStacks,
      timeSpentSeconds,
      rank: null,
      ...scoreEscapeRoomAttempt({
        startedAt: attempt.startedAt,
        penaltySeconds: attempt.penaltySeconds,
        stages: getScoredStages(attempt, liveQuizStageIds.length),
        session: groupSession,
      }),
    }
  }

  let progress = attempts.map(progressForAttempt)
  // In a gamified course only leaderboard members (opted in via isActive) get
  // a rank; everyone else stays listed without one.
  const unrankedParticipantIds = new Set<string>()
  const participantCourseId =
    config.practiceQuiz?.courseId ??
    config.microLearning?.courseId ??
    config.elementBlock?.liveQuiz.courseId
  if (participantCourseId) {
    // The progress dashboard tracks the whole class, so include every enrolled
    // participant rather than only leaderboard-active ones (isActive gates
    // leaderboard membership, which is orthogonal to escape-room progress).
    // Students without an attempt show as NOT_STARTED.
    const roster = await ctx.prisma.participation.findMany({
      where: { courseId: participantCourseId },
      include: {
        participant: {
          select: { id: true, username: true, avatar: true },
        },
      },
      orderBy: { participant: { username: 'asc' } },
    })
    const attemptsByParticipant = new Map(
      attempts.flatMap((attempt) =>
        attempt.participantId ? [[attempt.participantId, attempt]] : []
      )
    )
    const rosterParticipantIds = new Set(
      roster.map(({ participant }) => participant.id)
    )
    const rosterProgress = roster.map(({ participant }) => {
      const attempt = attemptsByParticipant.get(participant.id)
      return attempt
        ? progressForAttempt(attempt)
        : {
            id: null,
            participantId: participant.id,
            groupId: null,
            activityTeamId: null,
            teamMemberCount: null,
            displayName: participant.username,
            avatar: participant.avatar,
            status: 'NOT_STARTED' as const,
            startedAt: null,
            completedAt: null,
            lockoutUntil: null,
            penaltySeconds: 0,
            hintsUsedCount: 0,
            clearedStacks: 0,
            timeSpentSeconds: null,
            ...UNSCORED,
          }
    })
    // Never drop a real attempt: keep participant attempts whose participation
    // is no longer in the course roster (e.g. the student left the course).
    const orphanProgress = attempts
      .filter(
        (attempt) =>
          attempt.participantId &&
          !rosterParticipantIds.has(attempt.participantId)
      )
      .map(progressForAttempt)
    progress = [...rosterProgress, ...orphanProgress]

    const course = await ctx.prisma.course.findUnique({
      where: { id: participantCourseId },
      select: { isGamificationEnabled: true },
    })
    if (course?.isGamificationEnabled) {
      const optedIn = new Set(
        roster.flatMap((entry) => (entry.isActive ? [entry.participantId] : []))
      )
      for (const entry of progress) {
        if (entry.participantId && !optedIn.has(entry.participantId)) {
          unrankedParticipantIds.add(entry.participantId)
        }
      }
    }
  }

  const isActivityTeamRoom =
    config.groupActivity?.escapeTeamSource ===
    DB.EscapeTeamSource.ACTIVITY_TEAMS
  if (groupActivityId && isActivityTeamRoom) {
    const teams = await ctx.prisma.activityTeam.findMany({
      where: { groupActivityId },
      select: {
        id: true,
        name: true,
        _count: { select: { members: true } },
      },
      orderBy: { name: 'asc' },
    })
    const attemptsByTeam = new Map(
      attempts.map((attempt) => [attempt.activityTeamId, attempt])
    )
    progress = teams.map((team) => {
      const attempt = attemptsByTeam.get(team.id)
      return attempt
        ? progressForAttempt(attempt)
        : {
            id: null,
            participantId: null,
            groupId: null,
            activityTeamId: team.id,
            teamMemberCount: team._count.members,
            displayName: team.name,
            avatar: null,
            status: 'NOT_STARTED' as const,
            startedAt: null,
            completedAt: null,
            lockoutUntil: null,
            penaltySeconds: 0,
            hintsUsedCount: 0,
            clearedStacks: 0,
            timeSpentSeconds: null,
            ...UNSCORED,
          }
    })
  }

  const groupCourseId = config.groupActivity?.courseId
  if (groupCourseId && !isActivityTeamRoom) {
    const groupRoster = await ctx.prisma.participantGroup.findMany({
      where: { courseId: groupCourseId },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
    const attemptsByGroup = new Map(
      attempts.flatMap((attempt) =>
        attempt.groupId ? [[attempt.groupId, attempt]] : []
      )
    )
    const rosterGroupIds = new Set(groupRoster.map((group) => group.id))
    const rosterProgress = groupRoster.map((group) => {
      const attempt = attemptsByGroup.get(group.id)
      return attempt
        ? progressForAttempt(attempt)
        : {
            id: null,
            participantId: null,
            groupId: group.id,
            activityTeamId: null,
            teamMemberCount: null,
            displayName: group.name,
            avatar: null,
            status: 'NOT_STARTED' as const,
            startedAt: null,
            completedAt: null,
            lockoutUntil: null,
            penaltySeconds: 0,
            hintsUsedCount: 0,
            clearedStacks: 0,
            timeSpentSeconds: null,
            ...UNSCORED,
          }
    })
    const orphanProgress = attempts
      .filter(
        (attempt) => attempt.groupId && !rosterGroupIds.has(attempt.groupId)
      )
      .map(progressForAttempt)
    progress = [...rosterProgress, ...orphanProgress]
  }

  const ranks = new Map(
    rankEscapeRoomScores(
      progress
        .map((entry, index) => ({ ...entry, index }))
        .filter(
          (entry) =>
            !entry.participantId ||
            !unrankedParticipantIds.has(entry.participantId)
        )
    ).map((entry) => [entry.index, entry.rank])
  )

  // Stage descriptors in play order, one per stage of the activity.
  const mode: EscapeRoomStageMode =
    elementBlockId != null
      ? 'LIVE_QUIZ'
      : groupActivityId
        ? 'GROUP_ACTIVITY'
        : microLearningId
          ? 'MICROLEARNING'
          : 'PRACTICE_QUIZ'
  const stageSources: Array<{
    descriptor: EscapeRoomStageDescriptor
    elements: StageSource[]
  }> =
    mode === 'LIVE_QUIZ'
      ? liveQuizStages.map((instance) => ({
          descriptor: {
            stageKey: String(instance.id),
            instanceIds: [instance.id],
          },
          elements: [instance],
        }))
      : mode === 'GROUP_ACTIVITY'
        ? getGroupEscapeRoomStages(stacks).map((instance) => ({
            descriptor: {
              stageKey: String(instance.id),
              instanceIds: [instance.id],
            },
            elements: [instance],
          }))
        : stacks.map((stack) => {
            const elements = [...stack.elements].sort(
              (a, b) => a.order - b.order
            )
            return {
              descriptor: {
                stageKey: String(stack.id),
                instanceIds: elements.map((element) => element.id),
              },
              elements,
            }
          })
  const descriptors = stageSources.map((source) => source.descriptor)
  const stageResultsByAttempt = attempts.map((attempt) => {
    const cleared = liveQuizClearedByAttempt.get(attempt.id)
    return getEscapeRoomStageResults(mode, attempt, descriptors).map(
      (result) =>
        // A solve is in the Redis set before its outcome is stored.
        result.outcome === null && cleared?.has(result.stageKey)
          ? { ...result, outcome: 'SOLVED' as const }
          : result
    )
  })
  const retainedCounts = parseRetainedStageCounts(config.retainedStageCounts)
  const stages = stageSources.map(({ descriptor, elements }, index) => {
    const { mistakeCounts, ...counts } = addEscapeRoomStageCounts(
      retainedCounts[descriptor.stageKey],
      countEscapeRoomStageResults(
        stageResultsByAttempt.map((results) => results[index]!)
      )
    )
    const mistakeLabels = getMistakeLabels(elements)
    const stage: EscapeRoomStageProgress = {
      stageKey: descriptor.stageKey,
      title: elements[0]?.element.name ?? null,
      isBonus: isEscapeRoomBonusStage(config, index, stageSources.length),
      ...counts,
      mistakes: Object.entries(mistakeCounts)
        .map(([key, count]) => ({
          key,
          label: mistakeLabels.get(key) ?? key,
          count,
        }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      debrief: joinDebriefs(elements),
    }
    return stage
  })

  return {
    activityId,
    totalStacks,
    timeLimit: config.timeLimit,
    projectorDigest:
      // Without a secret the cockpit omits the projector link.
      !process.env.APP_SECRET
        ? null
        : elementBlockId != null && liveQuizId
          ? getEscapeRoomProjectorDigest(liveQuizId, elementBlockId)
          : groupActivityId
            ? getEscapeRoomGroupProjectorDigest(groupActivityId)
            : null,
    attempts: progress.map((entry, index) => ({
      ...entry,
      rank: ranks.get(index) ?? null,
    })),
    stages,
  }
}

// Purpose-scoped digest that opens the projector of one Live Quiz block. Its
// message differs from the results-page and leaderboard digests, so neither
// unlocks the other.
export function getEscapeRoomProjectorDigest(
  liveQuizId: string,
  elementBlockId: number
): string {
  const secret = process.env.APP_SECRET
  if (!secret) throw new GraphQLError('Projector access is not configured')
  return createHmac('sha256', secret)
    .update(`escape-projector:liveQuizBlock:${liveQuizId}:${elementBlockId}`)
    .digest('hex')
}

export function isValidEscapeRoomProjectorDigest(
  liveQuizId: string,
  elementBlockId: number,
  digest: string | null | undefined
): boolean {
  if (!digest) return false
  const expected = Buffer.from(
    getEscapeRoomProjectorDigest(liveQuizId, elementBlockId)
  )
  const received = Buffer.from(digest)
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  )
}

// Digest that opens the projector of one Group Activity. Its message differs
// from the Live Quiz block digest, so neither opens the other's projector.
export function getEscapeRoomGroupProjectorDigest(
  groupActivityId: string
): string {
  const secret = process.env.APP_SECRET
  if (!secret) throw new GraphQLError('Projector access is not configured')
  return createHmac('sha256', secret)
    .update(`escape-projector:groupActivity:${groupActivityId}`)
    .digest('hex')
}

export function isValidEscapeRoomGroupProjectorDigest(
  groupActivityId: string,
  digest: string | null | undefined
): boolean {
  if (!digest) return false
  const expected = Buffer.from(
    getEscapeRoomGroupProjectorDigest(groupActivityId)
  )
  const received = Buffer.from(digest)
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  )
}

export type EscapeRoomProjectorPhase = 'LOBBY' | 'RUNNING' | 'CLOSED'

// One listed participant on the projector. It carries no attempt, participant
// or group identifier.
export interface EscapeRoomProjectorRow {
  rank: number | null
  displayName: string
  avatar: string | null
  clearedStages: number
  solvedStages: number
  revealedStages: number
  skippedStages: number
  bonusCorrect: boolean | null
  rankedSeconds: number | null
  status: EscapeRoomAttemptProgress['status']
  endsAt: Date | null
}

export interface EscapeRoomProjector {
  phase: EscapeRoomProjectorPhase
  // A paused Group Activity session shows as RUNNING with the clocks frozen.
  paused: boolean
  serverNow: Date
  closesAt: Date | null
  timeLimit: number
  totalStages: number
  startedCount: number
  rankedCount: number
  // Set for an activity played in activity teams, with its join PIN if it has
  // one. Null for every other escape room.
  teamJoin: { pin: string | null } | null
  rows: EscapeRoomProjectorRow[]
  stages: EscapeRoomStageProgress[]
}

const PROJECTOR_PHASES: Record<
  DB.ElementBlockStatus,
  EscapeRoomProjectorPhase
> = {
  SCHEDULED: 'LOBBY',
  ACTIVE: 'RUNNING',
  EXECUTED: 'CLOSED',
}

const GROUP_ACTIVITY_PROJECTOR_PHASES: Partial<
  Record<DB.PublicationStatus, EscapeRoomProjectorPhase>
> = {
  DRAFT: 'LOBBY',
  SCHEDULED: 'LOBBY',
  PUBLISHED: 'RUNNING',
  ENDED: 'CLOSED',
  GRADED: 'CLOSED',
}

// Group Activity projector. Every group that started is listed under its
// course group name; there is no opt-in or profile rule for course groups.
async function getGroupActivityProjector(
  groupActivityId: string,
  digest: string | null | undefined,
  ctx: Context
): Promise<EscapeRoomProjector> {
  const hasAccess =
    isValidEscapeRoomGroupProjectorDigest(groupActivityId, digest) ||
    (ctx.user != null &&
      (await checkAccess(
        [{ groupActivityId, minimumPermissionLevel: DB.PermissionLevel.READ }],
        ctx as ContextWithUser
      )))
  if (!hasAccess) throw new GraphQLError('Not authorized')

  const config = await ctx.prisma.escapeRoomConfig.findUnique({
    where: { groupActivityId },
    include: {
      groupActivity: {
        select: {
          status: true,
          scheduledEndAt: true,
          escapeTeamSource: true,
          escapeJoinPin: true,
        },
      },
    },
  })
  // The progress service reads and expires attempts on behalf of the lecturer;
  // access was decided above.
  const progress = config
    ? await getEscapeRoomProgress({ groupActivityId }, ctx as ContextWithUser)
    : null
  if (!config?.groupActivity || !progress) {
    throw new GraphQLError('Escape room not found')
  }

  const session = getGroupEscapeRoomSession(config)
  const sessionPhase = session
    ? getEscapeRoomEffectivePhase(config, config.groupActivity)
    : null
  const phase: EscapeRoomProjectorPhase = sessionPhase
    ? sessionPhase === DB.EscapeRoomSessionPhase.LOBBY
      ? 'LOBBY'
      : sessionPhase === DB.EscapeRoomSessionPhase.ENDED
        ? 'CLOSED'
        : 'RUNNING'
    : (GROUP_ACTIVITY_PROJECTOR_PHASES[config.groupActivity.status] ?? 'CLOSED')
  const paused = sessionPhase === DB.EscapeRoomSessionPhase.PAUSED

  const now = Date.now()
  const started = progress.attempts.filter(
    (attempt) => attempt.status !== 'NOT_STARTED'
  )
  const rows = rankEscapeRoomScores(started).map((attempt) => ({
    rank: attempt.rank,
    displayName: attempt.displayName,
    avatar: null,
    clearedStages: attempt.clearedStacks,
    solvedStages: attempt.solvedStages,
    revealedStages: attempt.revealedStages,
    skippedStages: attempt.skippedStages,
    bonusCorrect: attempt.bonusCorrect,
    rankedSeconds: attempt.rankedSeconds,
    status: attempt.status,
    endsAt:
      attempt.status === DB.EscapeRoomStatus.IN_PROGRESS && attempt.startedAt
        ? new Date(
            now +
              getEscapeRoomRemainingSeconds(
                { startedAt: attempt.startedAt, timeLimit: progress.timeLimit },
                now,
                session
              ) *
                1000
          )
        : null,
  }))

  return {
    phase,
    paused,
    serverNow: new Date(now),
    // Groups are timed from their own start, so the headline countdown follows
    // the group that plays longest; the activity window can be days away.
    // While paused the countdown is hidden behind the pause notice.
    closesAt:
      phase === 'RUNNING' && !paused
        ? rows.reduce<Date | null>(
            (latest, row) =>
              row.endsAt && (!latest || row.endsAt > latest)
                ? row.endsAt
                : latest,
            null
          )
        : null,
    timeLimit: progress.timeLimit,
    totalStages: progress.totalStacks,
    startedCount: started.length,
    rankedCount: rows.filter((row) => row.rank !== null).length,
    teamJoin:
      config.groupActivity.escapeTeamSource ===
      DB.EscapeTeamSource.ACTIVITY_TEAMS
        ? {
            pin: config.groupActivity.escapeJoinPin
              ? decrypt(config.groupActivity.escapeJoinPin)
              : null,
          }
        : null,
    rows,
    stages: progress.stages.map((stage) => ({
      ...stage,
      // Mistake labels can hint at answers, so they wait for the debrief.
      mistakes: phase === 'CLOSED' ? stage.mistakes : [],
      debrief: phase === 'CLOSED' ? stage.debrief : null,
    })),
  }
}

/**
 * Classroom projector view of a Live Quiz escape block. Access is either READ
 * permission on the quiz or the block's projector digest. Participants are
 * listed under the Live Quiz leaderboard rules; all started attempts count in
 * the totals and per-stage numbers.
 */
export async function getEscapeRoomProjector(
  args: EscapeRoomProgressArgs & { digest?: string | null },
  ctx: Context
): Promise<EscapeRoomProjector> {
  const { liveQuizId, elementBlockId, digest } = args
  if (
    args.groupActivityId &&
    !liveQuizId &&
    elementBlockId == null &&
    !args.practiceQuizId &&
    !args.microLearningId
  ) {
    return getGroupActivityProjector(args.groupActivityId, digest, ctx)
  }
  if (
    !liveQuizId ||
    elementBlockId == null ||
    args.practiceQuizId ||
    args.microLearningId ||
    args.groupActivityId
  ) {
    throw new GraphQLError(
      'The projector supports Live Quiz blocks and Group Activities only'
    )
  }

  const hasAccess =
    isValidEscapeRoomProjectorDigest(liveQuizId, elementBlockId, digest) ||
    (ctx.user != null &&
      (await checkAccess(
        [
          {
            liveQuizId,
            minimumPermissionLevel: DB.PermissionLevel.READ,
          },
        ],
        ctx as ContextWithUser
      )))
  if (!hasAccess) throw new GraphQLError('Not authorized')

  const block = await ctx.prisma.elementBlock.findFirst({
    where: { id: elementBlockId, liveQuizId },
    select: {
      status: true,
      expiresAt: true,
      liveQuiz: {
        select: {
          courseId: true,
          course: { select: { isGamificationEnabled: true } },
        },
      },
    },
  })
  // The progress service reads and expires attempts on behalf of the lecturer;
  // access was decided above.
  const progress = block
    ? await getEscapeRoomProgress(
        { liveQuizId, elementBlockId },
        ctx as ContextWithUser
      )
    : null
  if (!block || !progress) throw new GraphQLError('Escape room not found')

  const phase = PROJECTOR_PHASES[block.status]
  const started = progress.attempts.filter(
    (attempt) => attempt.status !== 'NOT_STARTED'
  )

  // Live Quiz leaderboard rules: in a gamified course only participants who
  // opted in are listed, and only public profiles show their name.
  const gamified = block.liveQuiz.course?.isGamificationEnabled ?? false
  const participantIds = started.flatMap((attempt) =>
    attempt.participantId ? [attempt.participantId] : []
  )
  const [participants, participations] = await Promise.all([
    ctx.prisma.participant.findMany({
      where: { id: { in: participantIds } },
      select: { id: true, isProfilePublic: true },
    }),
    gamified && block.liveQuiz.courseId
      ? ctx.prisma.participation.findMany({
          where: {
            courseId: block.liveQuiz.courseId,
            participantId: { in: participantIds },
          },
          select: { participantId: true, isActive: true },
        })
      : [],
  ])
  const publicProfiles = new Map(
    participants.map((participant) => [
      participant.id,
      participant.isProfilePublic,
    ])
  )
  const optedIn = new Map<string, boolean>(
    participations.map(
      (entry) => [entry.participantId, entry.isActive] as const
    )
  )
  const listed = started.filter(
    (attempt) =>
      attempt.participantId != null &&
      (!gamified || optedIn.get(attempt.participantId) === true)
  )

  // Rank only among the listed participants, with the shared comparator.
  const rows = rankEscapeRoomScores(listed).map((attempt) => {
    const isPublic = publicProfiles.get(attempt.participantId!) ?? false
    return {
      rank: attempt.rank,
      displayName: isPublic ? attempt.displayName : 'Anonymous',
      avatar: isPublic ? attempt.avatar : null,
      clearedStages: attempt.clearedStacks,
      solvedStages: attempt.solvedStages,
      revealedStages: attempt.revealedStages,
      skippedStages: attempt.skippedStages,
      bonusCorrect: attempt.bonusCorrect,
      rankedSeconds: attempt.rankedSeconds,
      status: attempt.status,
      endsAt:
        attempt.status === DB.EscapeRoomStatus.IN_PROGRESS && attempt.startedAt
          ? new Date(attempt.startedAt.getTime() + progress.timeLimit * 1000)
          : null,
    }
  })

  return {
    phase,
    paused: false,
    serverNow: new Date(),
    closesAt: block.expiresAt,
    timeLimit: progress.timeLimit,
    totalStages: progress.totalStacks,
    startedCount: started.length,
    rankedCount: rows.filter((row) => row.rank !== null).length,
    teamJoin: null,
    rows,
    stages: progress.stages.map((stage) => ({
      ...stage,
      // Mistake labels can hint at answers, so they wait for the debrief.
      mistakes: phase === 'CLOSED' ? stage.mistakes : [],
      debrief: phase === 'CLOSED' ? stage.debrief : null,
    })),
  }
}
