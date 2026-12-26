import {
  areEscapeRoomRegularStagesCleared,
  type EscapeRoomRules,
  getEscapeRoomHintPenalty,
  getEscapeRoomSkipPenalty,
  getEscapeRoomStageOutcomeRecord,
  isEscapeRoomBonusStage,
  parseEscapeRoomStageOutcomeRecords,
  resolveEscapeRoomAnswerableStage,
  setEscapeRoomStageOutcomeRecord,
} from '@klicker-uzh/grading'
import * as DB from '@klicker-uzh/prisma/client'
import {
  ESCAPE_ROOM_GRACE_SECONDS,
  ESCAPE_ROOM_SUPPORTED_ELEMENT_TYPES,
  type EscapeRoomDebriefOptions,
  type EscapeRoomSessionTiming,
  getEscapeRoomActiveSeconds,
  getEscapeRoomHintKey,
  getEscapeRoomInstanceHints,
  getEscapeRoomLifecycleClaimKey,
  isEscapeRoomExpired,
  type NumericalElementData,
} from '@klicker-uzh/types'
import {
  type ActivityTeamMemberIdentity,
  acquireEscapeRoomResponseSlot,
  releaseEscapeRoomResponseSlot,
} from '@klicker-uzh/util'
import dayjs from 'dayjs'
import { GraphQLError } from 'graphql'
import { randomUUID } from 'node:crypto'
import type { ContextWithUser } from '../lib/context.js'
import { requireBetaPreference } from '../lib/featureFlags.js'
import {
  isParametrizedNumerical,
  renderNumericalElementData,
} from '../lib/numericalParametrization.js'
import type { IEscapeRoomRulesInput } from '../schema/escapeRoomConfig.js'
import {
  type EscapeRoomStageOutcomeEntry,
  getEscapeRoomRules,
  getStageOutcome,
  isBonusAnswered,
  isClearedWithoutAnswer,
  parseEscapeRoomStageOutcomes,
  setStageOutcome,
} from './escapeRoomStageOutcomes.js'
import {
  completeGroupEscapeRoomDecisions,
  getGroupEscapeRoomStages,
  type GroupEscapeRoomStageResponse,
  isGroupEscapeRoomComplete,
  parseGroupEscapeRoomStageResponses,
} from './groupEscapeRoomSubmissions.js'
import { checkAccess } from './sharing.js'

export { ESCAPE_ROOM_GRACE_SECONDS }

const RELEASE_ESCAPE_ROOM_CLAIM = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then
    return redis.call('DEL', KEYS[1])
  end
  return 0
`

export async function releaseEscapeRoomLifecycleClaim(
  ctx: Pick<ContextWithUser, 'redisExec'>,
  claimKey: string,
  claimToken: string
) {
  try {
    await ctx.redisExec.eval(RELEASE_ESCAPE_ROOM_CLAIM, 1, claimKey, claimToken)
  } catch (error) {
    // The change is already stored, so it must not be reported as failed. The
    // claim expires on its own.
    console.error('Failed to release an escape room claim:', error)
  }
}

// Turning on Escape Room mode needs the lecturer's beta preference. An
// activity that already is an escape room stays editable without it, and the
// copy of a course keeps its escape rooms (isCourseCopy skips this check).
export async function requireEscapeRoomBetaAccess(
  existingRoom: DB.Prisma.EscapeRoomConfigWhereInput | null,
  ctx: ContextWithUser
) {
  if (
    existingRoom &&
    (await ctx.prisma.escapeRoomConfig.findFirst({
      where: existingRoom,
      select: { id: true },
    }))
  ) {
    return
  }
  await requireBetaPreference(ctx)
}

export function validateEscapeRoomConfig({
  timeLimit,
  hintPenalty,
}: {
  timeLimit: number
  hintPenalty: number
}) {
  if (!Number.isInteger(timeLimit) || timeLimit < 1 || timeLimit > 86_400) {
    throw new GraphQLError(
      'Escape room time limit must be an integer between 1 and 86400 seconds',
      { extensions: { code: 'BAD_USER_INPUT' } }
    )
  }
  if (
    !Number.isInteger(hintPenalty) ||
    hintPenalty < 0 ||
    hintPenalty > 3_600
  ) {
    throw new GraphQLError(
      'Escape room hint penalty must be an integer between 0 and 3600 seconds',
      { extensions: { code: 'BAD_USER_INPUT' } }
    )
  }
}

function getRuleSeconds(value: number | null | undefined, field: string) {
  if (value == null) return null
  if (!Number.isInteger(value) || value < 0 || value > 3_600) {
    throw new GraphQLError(
      `Escape room ${field} must be an integer between 0 and 3600 seconds`,
      { extensions: { code: 'BAD_USER_INPUT' } }
    )
  }
  return value
}

// Validates the scoring rules and returns the complete config data. Without
// an input the stored rules stay unchanged (and default to off on create).
export function getEscapeRoomRulesData(
  rules: IEscapeRoomRulesInput | null | undefined
) {
  if (!rules) return {}
  const hintPenalties = rules.hintPenalties ?? []
  if (hintPenalties.length > 10) {
    throw new GraphQLError('Escape rooms support at most 10 hint penalties', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }
  const maxWrongAttempts = rules.maxWrongAttempts ?? null
  if (
    maxWrongAttempts !== null &&
    (!Number.isInteger(maxWrongAttempts) ||
      maxWrongAttempts < 1 ||
      maxWrongAttempts > 50)
  ) {
    throw new GraphQLError(
      'Escape room attempts before reveal must be an integer between 1 and 50',
      { extensions: { code: 'BAD_USER_INPUT' } }
    )
  }
  return {
    hintPenalties: hintPenalties.map(
      (penalty) => getRuleSeconds(penalty, 'hint penalty')!
    ),
    wrongAnswerPenalty:
      getRuleSeconds(rules.wrongAnswerPenalty, 'wrong answer penalty') ?? 0,
    maxWrongAttempts,
    revealPenalty: getRuleSeconds(rules.revealPenalty, 'reveal penalty') ?? 0,
    skipPenalty: getRuleSeconds(rules.skipPenalty, 'skip penalty'),
    bonusSeconds: getRuleSeconds(rules.bonusSeconds, 'bonus time'),
  }
}

export function getRemainingSecondsUntil(deadline: Date, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline.getTime() - now) / 1000))
}

export function getEscapeRoomRemainingSeconds(
  attempt: Pick<DB.EscapeRoomAttempt, 'startedAt' | 'timeLimit'>,
  now = Date.now(),
  session?: EscapeRoomSessionTiming | null
) {
  const elapsedSeconds = getEscapeRoomActiveSeconds(
    attempt.startedAt,
    now,
    session
  )
  return Math.max(0, Math.ceil(attempt.timeLimit - elapsedSeconds))
}

export function getEscapeRoomExpiresInSeconds(
  attempt: Pick<DB.EscapeRoomAttempt, 'startedAt' | 'timeLimit'>,
  now = Date.now(),
  session?: EscapeRoomSessionTiming | null
) {
  return getEscapeRoomRemainingSeconds(
    { ...attempt, timeLimit: attempt.timeLimit + ESCAPE_ROOM_GRACE_SECONDS },
    now,
    session
  )
}

type EscapeRoomSessionState = Pick<
  DB.EscapeRoomConfig,
  'sessionClock' | 'sessionPhase' | 'sessionPauses' | 'sessionPausedAt'
>

// Pause-aware timing applies to Group Activity escape rooms with the session
// clock on; every other mode passes no session and keeps its wall-clock times.
export function getGroupEscapeRoomSession<
  T extends EscapeRoomSessionState &
    Pick<DB.EscapeRoomConfig, 'groupActivityId'>,
>(config: T | null | undefined): T | undefined {
  return config?.groupActivityId && config.sessionClock ? config : undefined
}

// Seconds of a running lockout left for the client. While the session is
// paused the lockout stands still, so it is measured from the pause start.
export function getEscapeRoomLockoutRemainingSeconds(
  attempt: Pick<DB.EscapeRoomAttempt, 'lockoutUntil'>,
  now = Date.now(),
  session?: EscapeRoomSessionState | null
) {
  if (!attempt.lockoutUntil) return 0
  const reference =
    session?.sessionClock &&
    session.sessionPhase === DB.EscapeRoomSessionPhase.PAUSED &&
    session.sessionPausedAt
      ? new Date(session.sessionPausedAt).getTime()
      : now
  return getRemainingSecondsUntil(attempt.lockoutUntil, reference)
}

// The phase players and lecturers see: the stored phase, unless the session
// ended or the activity has ended or passed its window, which ends it for
// good. A draft or scheduled activity keeps its stored lobby phase, so a
// projector opened before publication shows the lobby, not the results.
export function getEscapeRoomEffectivePhase(
  config: Pick<DB.EscapeRoomConfig, 'sessionPhase'>,
  activity: Pick<DB.GroupActivity, 'status' | 'scheduledEndAt'>,
  now = Date.now()
): DB.EscapeRoomSessionPhase {
  return config.sessionPhase === DB.EscapeRoomSessionPhase.ENDED ||
    activity.status === DB.PublicationStatus.ENDED ||
    activity.status === DB.PublicationStatus.GRADED ||
    now > activity.scheduledEndAt.getTime()
    ? DB.EscapeRoomSessionPhase.ENDED
    : config.sessionPhase
}

export function assertEscapeRoomSessionRunning(
  config: Pick<DB.EscapeRoomConfig, 'sessionClock' | 'sessionPhase'> | null
) {
  if (
    config?.sessionClock &&
    config.sessionPhase !== DB.EscapeRoomSessionPhase.RUNNING
  ) {
    throw new GraphQLError('The escape room session is not running', {
      extensions: {
        code: 'ESCAPE_ROOM_SESSION_NOT_RUNNING',
        sessionPhase: config.sessionPhase,
      },
    })
  }
}

// Reads the session inside the caller's transaction, so a concurrent
// transition conflicts with the write that follows instead of being missed.
export async function requireRunningEscapeRoomSession(
  prisma: DB.Prisma.TransactionClient,
  groupActivityId: string
) {
  const config = await prisma.escapeRoomConfig.findUnique({
    where: { groupActivityId },
  })
  assertEscapeRoomSessionRunning(config)
  return config
}

// Session timing and effective phase of the activity an attempt belongs to;
// null for other modes and for activities without a session clock. Cached per
// attempt object so the payload fields share one lookup.
const attemptSessionCache = new WeakMap<
  object,
  Promise<{
    config: DB.EscapeRoomConfig
    phase: DB.EscapeRoomSessionPhase
  } | null>
>()

export function getEscapeRoomAttemptSession(
  attempt: Pick<DB.EscapeRoomAttempt, 'groupActivityId'>,
  ctx: Pick<ContextWithUser, 'prisma'>
) {
  if (!attempt.groupActivityId) return Promise.resolve(null)
  let cached = attemptSessionCache.get(attempt)
  if (!cached) {
    cached = ctx.prisma.escapeRoomConfig
      .findUnique({
        where: { groupActivityId: attempt.groupActivityId },
        include: {
          groupActivity: { select: { status: true, scheduledEndAt: true } },
        },
      })
      .then((config) =>
        config?.sessionClock && config.groupActivity
          ? {
              config,
              phase: getEscapeRoomEffectivePhase(config, config.groupActivity),
            }
          : null
      )
    attemptSessionCache.set(attempt, cached)
  }
  return cached
}

export async function getEscapeRoomHints(
  args: {
    practiceQuizId?: string | null
    microLearningId?: string | null
    groupActivityId?: string | null
    liveQuizId?: string | null
  },
  ctx: ContextWithUser
) {
  const activityIdCount = [
    args.practiceQuizId,
    args.microLearningId,
    args.groupActivityId,
    args.liveQuizId,
  ].filter((id) => id != null).length
  if (activityIdCount !== 1) {
    throw new GraphQLError('Exactly one escape room activity ID is required')
  }

  const accessRequest = args.practiceQuizId
    ? {
        practiceQuizId: args.practiceQuizId,
        minimumPermissionLevel: DB.PermissionLevel.WRITE,
      }
    : args.microLearningId
      ? {
          microLearningId: args.microLearningId,
          minimumPermissionLevel: DB.PermissionLevel.WRITE,
        }
      : args.groupActivityId
        ? {
            groupActivityId: args.groupActivityId,
            minimumPermissionLevel: DB.PermissionLevel.WRITE,
          }
        : {
            liveQuizId: args.liveQuizId!,
            minimumPermissionLevel: DB.PermissionLevel.WRITE,
          }
  const hasWriteAccess = await checkAccess([accessRequest], ctx)
  if (!hasWriteAccess) {
    throw new GraphQLError('Write access is required to read escape room hints')
  }

  const elements = await ctx.prisma.elementInstance.findMany({
    where: {
      elementStack: args.practiceQuizId
        ? { practiceQuizId: args.practiceQuizId }
        : args.microLearningId
          ? { microLearningId: args.microLearningId }
          : args.groupActivityId
            ? { groupActivityId: args.groupActivityId }
            : undefined,
      elementBlock: args.liveQuizId
        ? { liveQuizId: args.liveQuizId }
        : undefined,
    },
    orderBy: [
      { elementStack: { order: 'asc' } },
      { elementBlock: { order: 'asc' } },
      { order: 'asc' },
    ],
    select: { id: true, options: true },
  })

  return elements.flatMap((element) => {
    const hints = getEscapeRoomInstanceHints(element.options)
    const debrief =
      (element.options as EscapeRoomDebriefOptions).escapeRoomDebrief || null
    return hints.length > 0 || debrief
      ? [
          {
            instanceId: element.id,
            hint: hints[0]?.text ?? '',
            ...(debrief ? { debrief } : {}),
            hints,
          },
        ]
      : []
  })
}

type HintOptions = Parameters<typeof getEscapeRoomInstanceHints>[0]

type StackWithRevealedHints<
  T extends {
    elements: Array<{ id: number; options: HintOptions }>
  },
> = Omit<T, 'elements'> & {
  elements: Array<
    T['elements'][number] & {
      revealedHint: string | null
      revealedHints: string[]
    }
  >
}

export function getRevealedEscapeRoomHints(
  instanceId: number,
  options: HintOptions,
  hintsUsed: unknown
) {
  const usedHintKeys = new Set(
    Array.isArray(hintsUsed) ? hintsUsed.map(String) : []
  )
  return getEscapeRoomInstanceHints(options).flatMap((hint, index) =>
    usedHintKeys.has(getEscapeRoomHintKey(instanceId, index)) ? [hint.text] : []
  )
}

export function restoreUsedEscapeRoomHints<
  T extends {
    elements: Array<{ id: number; options: HintOptions }>
  },
>(stacks: T[], hintsUsed: unknown): StackWithRevealedHints<T>[] {
  return stacks.map((stack) => ({
    ...stack,
    elements: stack.elements.map((element) => {
      const revealedHints = getRevealedEscapeRoomHints(
        element.id,
        element.options,
        hintsUsed
      )
      return {
        ...element,
        revealedHint: revealedHints[0] ?? null,
        revealedHints,
      }
    }),
  }))
}

// The practice pool of a course and bookmarks must not show the locked stages
// of an escape room, nor let them be practiced outside an attempt.
const OUTSIDE_ESCAPE_ROOM = {
  isNot: { escapeRoomConfig: { isNot: null } },
}
export const STACKS_OUTSIDE_ESCAPE_ROOMS = {
  practiceQuiz: OUTSIDE_ESCAPE_ROOM,
  microLearning: OUTSIDE_ESCAPE_ROOM,
  groupActivity: OUTSIDE_ESCAPE_ROOM,
} satisfies DB.Prisma.ElementStackWhereInput

// Prepares escape room stage data for one attempt: a parametrized numerical
// element shows the attempt's own numbers, and the explanation of a stage
// that is still open is withheld because it gives the solution away.
export function renderEscapeRoomElementForAttempt<
  T extends { elementType: DB.ElementType; elementData: unknown },
>(element: T, attemptId: string | undefined, stageOpen: boolean): T {
  let elementData = element.elementData as NumericalElementData
  if (
    attemptId &&
    element.elementType === DB.ElementType.NUMERICAL &&
    isParametrizedNumerical(elementData.options)
  ) {
    elementData = renderNumericalElementData(
      elementData,
      `${attemptId}:${elementData.elementId}`
    )
  }
  if (stageOpen) {
    elementData = { ...elementData, explanation: null }
  }
  return elementData === element.elementData
    ? element
    : { ...element, elementData }
}

// A completed attempt still accepts its one bonus answer until the time runs
// out, so an unanswered bonus stage stays open and keeps its explanation
// hidden.
function isEscapeRoomAttemptAnswerable(attempt: DB.EscapeRoomAttempt) {
  return (
    attempt.status === DB.EscapeRoomStatus.IN_PROGRESS ||
    (attempt.status === DB.EscapeRoomStatus.COMPLETED &&
      !isEscapeRoomExpired(attempt))
  )
}

export function renderEscapeRoomStacksForAttempt<
  T extends {
    id: number
    elements: Array<{
      elementType: DB.ElementType
      elementData: unknown
      responses?: Array<{
        lastResponseCorrectness: DB.ResponseCorrectness | null
      }>
    }>
  },
>(stacks: T[], attempt: DB.EscapeRoomAttempt | null): T[] {
  if (!attempt) return stacks
  const outcomes = parseEscapeRoomStageOutcomes(attempt.stageOutcomes)
  const answerable = isEscapeRoomAttemptAnswerable(attempt)
  return stacks.map((stack) => {
    const stageOpen =
      answerable &&
      !isEscapeRoomStackCleared(
        stack.elements,
        getStageOutcome(outcomes, stack.id)
      )
    return {
      ...stack,
      elements: stack.elements.map((element) =>
        renderEscapeRoomElementForAttempt(element, attempt.id, stageOpen)
      ),
    }
  })
}

export function isEscapeRoomStackCleared(
  elements: Array<{
    elementType: DB.ElementType
    responses?: Array<{
      lastResponseCorrectness: DB.ResponseCorrectness | null
    }>
  }>,
  // The stack's rule state; a revealed, skipped or answered bonus stage
  // counts as cleared without a correct response.
  outcome?: Pick<EscapeRoomStageOutcomeEntry, 'outcome'>
) {
  if (isClearedWithoutAnswer(outcome) || isBonusAnswered(outcome)) return true
  return elements.every((element) =>
    element.responses?.some(
      (response) =>
        response.lastResponseCorrectness === DB.ResponseCorrectness.CORRECT
    )
  )
}

interface EscapeRoomActivityArgs {
  practiceQuizId?: string | null
  microLearningId?: string | null
  groupActivityId?: string | null
  groupId?: string | null
  elementBlockId?: number | null
}

type EscapeRoomActivityReference =
  | { kind: 'practiceQuiz'; id: string }
  | { kind: 'microLearning'; id: string }
  | { kind: 'groupActivity'; id: string }
  | { kind: 'liveQuizBlock'; id: number }

function getEscapeRoomActivityReference({
  practiceQuizId,
  microLearningId,
  groupActivityId,
  elementBlockId,
}: EscapeRoomActivityArgs): EscapeRoomActivityReference {
  const references: EscapeRoomActivityReference[] = []
  if (practiceQuizId)
    references.push({ kind: 'practiceQuiz', id: practiceQuizId })
  if (microLearningId)
    references.push({ kind: 'microLearning', id: microLearningId })
  if (groupActivityId)
    references.push({ kind: 'groupActivity', id: groupActivityId })
  if (elementBlockId != null)
    references.push({ kind: 'liveQuizBlock', id: elementBlockId })

  if (references.length !== 1) {
    throw new GraphQLError('Exactly one activity ID must be specified', {
      extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' },
    })
  }

  const [reference] = references
  return reference!
}

interface ResolvedParticipantEscapeRoom {
  reference: EscapeRoomActivityReference
  groupId: string | null
  activityTeamId: string | null
  config: DB.EscapeRoomConfig
}

type EscapeRoomPlayContext = Pick<ContextWithUser, 'prisma' | 'redisExec'>

async function resolveParticipantEscapeRoom(
  reference: EscapeRoomActivityReference,
  participantId: string,
  requestedGroupId: string | null | undefined,
  ctx: ContextWithUser
): Promise<ResolvedParticipantEscapeRoom> {
  let courseId: string
  let config: DB.EscapeRoomConfig | null
  let groupId: string | null = null

  switch (reference.kind) {
    case 'practiceQuiz': {
      const activity = await ctx.prisma.practiceQuiz.findUnique({
        where: { id: reference.id, isDeleted: false },
        include: { escapeRoomConfig: true },
      })
      if (!activity || activity.status !== DB.PublicationStatus.PUBLISHED) {
        throw new GraphQLError('Practice quiz not found')
      }
      courseId = activity.courseId
      config = activity.escapeRoomConfig
      break
    }
    case 'microLearning': {
      const activity = await ctx.prisma.microLearning.findUnique({
        where: { id: reference.id, isDeleted: false },
        include: { escapeRoomConfig: true },
      })
      if (!activity || activity.status !== DB.PublicationStatus.PUBLISHED) {
        throw new GraphQLError('Microlearning not found')
      }
      courseId = activity.courseId
      config = activity.escapeRoomConfig
      break
    }
    case 'groupActivity': {
      if (!requestedGroupId) {
        throw new GraphQLError(
          'A group ID is required for group escape room access',
          { extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' } }
        )
      }
      const activity = await ctx.prisma.groupActivity.findUnique({
        where: { id: reference.id, isDeleted: false },
        include: { escapeRoomConfig: true },
      })
      if (!activity || activity.status !== DB.PublicationStatus.PUBLISHED) {
        throw new GraphQLError('Group activity not found')
      }
      if (activity.escapeTeamSource !== DB.EscapeTeamSource.COURSE_GROUPS) {
        throw new GraphQLError('This escape room is played in activity teams', {
          extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' },
        })
      }
      courseId = activity.courseId
      config = activity.escapeRoomConfig
      const participantGroup = await ctx.prisma.participantGroup.findFirst({
        where: {
          id: requestedGroupId,
          courseId,
          participants: { some: { id: participantId } },
        },
        select: { id: true },
      })
      if (!participantGroup) {
        throw new GraphQLError('Participant is not in a group for this course')
      }
      groupId = participantGroup.id
      break
    }
    case 'liveQuizBlock': {
      const block = await ctx.prisma.elementBlock.findUnique({
        where: { id: reference.id },
        include: { escapeRoomConfig: true, liveQuiz: true },
      })
      if (
        !block ||
        block.status !== DB.ElementBlockStatus.ACTIVE ||
        !block.liveQuiz.courseId
      ) {
        throw new GraphQLError('Block not found')
      }
      courseId = block.liveQuiz.courseId
      config = block.escapeRoomConfig
      break
    }
  }

  if (!config) {
    throw new GraphQLError(
      'This activity is not configured for escape room mode'
    )
  }

  const participation = await ctx.prisma.participation.findUnique({
    where: {
      courseId_participantId: { courseId, participantId },
    },
    select: { id: true },
  })
  if (!participation) {
    throw new GraphQLError(
      'You are not enrolled in the course associated with this activity',
      { extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' } }
    )
  }

  return { reference, groupId, activityTeamId: null, config }
}

// The escape room of an anonymous team. The caller has verified that the
// member still belongs to the team.
async function resolveActivityTeamEscapeRoom(
  { groupActivityId, teamId }: ActivityTeamMemberIdentity,
  ctx: EscapeRoomPlayContext
): Promise<ResolvedParticipantEscapeRoom> {
  const activity = await ctx.prisma.groupActivity.findUnique({
    where: { id: groupActivityId, isDeleted: false },
    include: { escapeRoomConfig: true },
  })
  if (
    !activity?.escapeRoomConfig ||
    activity.escapeTeamSource !== DB.EscapeTeamSource.ACTIVITY_TEAMS ||
    activity.status !== DB.PublicationStatus.PUBLISHED ||
    dayjs().isBefore(activity.scheduledStartAt) ||
    dayjs().isAfter(activity.scheduledEndAt)
  ) {
    throw new GraphQLError('This activity is not open', {
      extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' },
    })
  }
  return {
    reference: { kind: 'groupActivity', id: groupActivityId },
    groupId: null,
    activityTeamId: teamId,
    config: activity.escapeRoomConfig,
  }
}

function getAttemptWhere(
  activity: ResolvedParticipantEscapeRoom,
  participantId: string
): DB.Prisma.EscapeRoomAttemptWhereUniqueInput {
  switch (activity.reference.kind) {
    case 'practiceQuiz':
      return {
        participantId_practiceQuizId: {
          participantId,
          practiceQuizId: activity.reference.id,
        },
      }
    case 'microLearning':
      return {
        participantId_microLearningId: {
          participantId,
          microLearningId: activity.reference.id,
        },
      }
    case 'groupActivity':
      if (activity.activityTeamId) {
        return {
          activityTeamId_groupActivityId: {
            activityTeamId: activity.activityTeamId,
            groupActivityId: activity.reference.id,
          },
        }
      }
      if (!activity.groupId) {
        throw new GraphQLError('Participant group could not be resolved')
      }
      return {
        groupId_groupActivityId: {
          groupId: activity.groupId,
          groupActivityId: activity.reference.id,
        },
      }
    case 'liveQuizBlock':
      return {
        participantId_elementBlockId: {
          participantId,
          elementBlockId: activity.reference.id,
        },
      }
  }
}

function getAttemptActivityData(
  activity: ResolvedParticipantEscapeRoom
): Pick<
  DB.Prisma.EscapeRoomAttemptUncheckedCreateInput,
  | 'practiceQuizId'
  | 'microLearningId'
  | 'groupActivityId'
  | 'elementBlockId'
  | 'groupId'
  | 'activityTeamId'
> {
  return {
    practiceQuizId:
      activity.reference.kind === 'practiceQuiz' ? activity.reference.id : null,
    microLearningId:
      activity.reference.kind === 'microLearning'
        ? activity.reference.id
        : null,
    groupActivityId:
      activity.reference.kind === 'groupActivity'
        ? activity.reference.id
        : null,
    elementBlockId:
      activity.reference.kind === 'liveQuizBlock'
        ? activity.reference.id
        : null,
    groupId: activity.groupId,
    activityTeamId: activity.activityTeamId,
  }
}

function requireParticipant(ctx: ContextWithUser, action: string) {
  if (!ctx.user?.sub || ctx.user.role !== DB.UserRole.PARTICIPANT) {
    throw new GraphQLError(`Only participants can ${action}`, {
      extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' },
    })
  }
  return ctx.user.sub
}

export async function startEscapeRoomAttempt(
  args: EscapeRoomActivityArgs,
  ctx: ContextWithUser
) {
  const participantId = requireParticipant(ctx, 'start escape room attempts')
  const activity = await resolveParticipantEscapeRoom(
    getEscapeRoomActivityReference(args),
    participantId,
    args.groupId,
    ctx
  )
  return startResolvedAttempt(activity, participantId, ctx)
}

export async function startActivityTeamAttempt(
  member: ActivityTeamMemberIdentity,
  ctx: EscapeRoomPlayContext
) {
  return startResolvedAttempt(
    await resolveActivityTeamEscapeRoom(member, ctx),
    member.teamId,
    ctx
  )
}

// playerId is the participant, or the team when an anonymous team plays.
async function startResolvedAttempt(
  activity: ResolvedParticipantEscapeRoom,
  playerId: string,
  ctx: EscapeRoomPlayContext
) {
  const claimKey = getEscapeRoomLifecycleClaimKey(
    activity.reference.kind,
    activity.reference.id,
    activity.groupId ?? playerId
  )
  const claimToken = `start:${randomUUID()}`
  let claimed = false

  for (let attempt = 0; attempt < 40; attempt++) {
    const claimResult = await ctx.redisExec.set(
      claimKey,
      claimToken,
      'EX',
      300,
      'NX'
    )
    if (claimResult === 'OK') {
      claimed = true
      break
    }

    const claimOwner = await ctx.redisExec.get(claimKey)
    if (claimOwner != null && !claimOwner.startsWith('start:')) {
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 25))
  }

  if (!claimed) {
    throw new GraphQLError(
      'The escape room lifecycle is currently being updated',
      { extensions: { code: 'ESCAPE_ROOM_RESPONSE_PROCESSING' } }
    )
  }

  try {
    const attemptWhere = getAttemptWhere(activity, playerId)
    const run = async (prisma: DB.Prisma.TransactionClient) => {
      // A Group Activity session clock gates the start: groups wait in the
      // lobby, and nobody starts or continues outside a running session.
      const session =
        activity.reference.kind === 'groupActivity'
          ? await requireRunningEscapeRoomSession(prisma, activity.reference.id)
          : null
      const existingAttempt = await prisma.escapeRoomAttempt.findUnique({
        where: attemptWhere,
      })

      if (existingAttempt) {
        if (
          existingAttempt.status === DB.EscapeRoomStatus.IN_PROGRESS &&
          isEscapeRoomExpired(
            existingAttempt,
            undefined,
            getGroupEscapeRoomSession(session)
          )
        ) {
          return await prisma.escapeRoomAttempt.update({
            where: { id: existingAttempt.id },
            data: { status: DB.EscapeRoomStatus.EXPIRED },
          })
        }
        return existingAttempt
      }

      return await prisma.escapeRoomAttempt.upsert({
        where: attemptWhere,
        update: {},
        create: {
          ...getAttemptActivityData(activity),
          participantId:
            activity.groupId || activity.activityTeamId ? null : playerId,
          timeLimit: activity.config.timeLimit,
          penaltySeconds: 0,
          hintsUsed: [],
          status: DB.EscapeRoomStatus.IN_PROGRESS,
        },
      })
    }

    try {
      if (activity.reference.kind !== 'groupActivity') {
        return await run(ctx.prisma)
      }
      // With a session clock every group starts in the same second, so a
      // serialization conflict is expected under load; retry it a few times
      // before reporting it.
      for (let retry = 0; ; retry++) {
        try {
          return await ctx.prisma.$transaction(run, {
            isolationLevel: DB.Prisma.TransactionIsolationLevel.Serializable,
          })
        } catch (error) {
          const isConflict =
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 'P2034'
          if (!isConflict || retry >= 2) throw error
        }
      }
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? error.code
          : null
      if (code === 'P2002') {
        return await ctx.prisma.escapeRoomAttempt.findUniqueOrThrow({
          where: attemptWhere,
        })
      }
      if (code === 'P2034') {
        throw new GraphQLError('This start conflicted with another update', {
          extensions: { code: 'ESCAPE_ROOM_CONFLICT' },
        })
      }
      throw error
    }
  } finally {
    await releaseEscapeRoomLifecycleClaim(ctx, claimKey, claimToken)
  }
}

interface RequestEscapeRoomHintArgs extends EscapeRoomActivityArgs {
  hintIndex?: number | null
  instanceId: number
}

export interface EscapeRoomHintResult {
  // The hint revealed by this request (or the last one when none is left).
  hint: string
  // Every revealed hint of the instance, in order.
  hints: string[]
  hasMoreHints: boolean
  attempt: DB.EscapeRoomAttempt
}

function instanceBelongsToActivity(
  instance: {
    elementBlockId: number | null
    elementStack: {
      practiceQuizId: string | null
      microLearningId: string | null
      groupActivityId: string | null
    } | null
  },
  reference: EscapeRoomActivityReference
) {
  switch (reference.kind) {
    case 'practiceQuiz':
      return instance.elementStack?.practiceQuizId === reference.id
    case 'microLearning':
      return instance.elementStack?.microLearningId === reference.id
    case 'groupActivity':
      return instance.elementStack?.groupActivityId === reference.id
    case 'liveQuizBlock':
      return instance.elementBlockId === reference.id
  }
}

async function revealEscapeRoomHint(
  instanceId: number,
  requestedHintIndex: number | null | undefined,
  participantId: string,
  activity: ResolvedParticipantEscapeRoom,
  ctx: EscapeRoomPlayContext
): Promise<EscapeRoomHintResult> {
  // The raw update below re-checks the phase atomically; this read rejects
  // early and supplies the pause-aware session for the expiry check.
  const sessionConfig =
    activity.reference.kind === 'groupActivity'
      ? await ctx.prisma.escapeRoomConfig.findUnique({
          where: { groupActivityId: activity.reference.id },
        })
      : null
  assertEscapeRoomSessionRunning(sessionConfig)
  const session = getGroupEscapeRoomSession(sessionConfig)
  const attempt = await ctx.prisma.escapeRoomAttempt.findUnique({
    where: getAttemptWhere(activity, participantId),
  })

  if (!attempt || attempt.status !== DB.EscapeRoomStatus.IN_PROGRESS) {
    throw new GraphQLError(
      'No active escape room attempt found for this activity',
      { extensions: { code: 'ESCAPE_ROOM_NO_ATTEMPT' } }
    )
  }
  if (attempt.lockoutUntil && dayjs().isBefore(dayjs(attempt.lockoutUntil))) {
    throw new GraphQLError(
      'You are locked out due to a recent incorrect attempt',
      {
        extensions: {
          code: 'ESCAPE_ROOM_LOCKOUT',
          lockoutUntil: attempt.lockoutUntil.toISOString(),
          lockoutRemainingSeconds: getRemainingSecondsUntil(
            attempt.lockoutUntil
          ),
        },
      }
    )
  }
  if (isEscapeRoomExpired(attempt, undefined, session)) {
    await ctx.prisma.escapeRoomAttempt.update({
      where: { id: attempt.id },
      data: { status: DB.EscapeRoomStatus.EXPIRED },
    })
    throw new GraphQLError('Escape room time has expired', {
      extensions: { code: 'ESCAPE_ROOM_EXPIRED' },
    })
  }

  const instance = await ctx.prisma.elementInstance.findUnique({
    where: { id: instanceId },
    include: { elementStack: true },
  })
  if (!instance) throw new GraphQLError('Element instance not found')
  if (!instanceBelongsToActivity(instance, activity.reference)) {
    throw new GraphQLError('Element does not belong to this activity', {
      extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' },
    })
  }

  if (
    activity.reference.kind === 'practiceQuiz' ||
    activity.reference.kind === 'microLearning'
  ) {
    const stacks = await ctx.prisma.elementStack.findMany({
      where:
        activity.reference.kind === 'practiceQuiz'
          ? { practiceQuizId: activity.reference.id }
          : { microLearningId: activity.reference.id },
      orderBy: { order: 'asc' },
      select: {
        id: true,
        elements: {
          select: {
            id: true,
            elementType: true,
            responses: {
              where: { participantId },
              select: { lastResponseCorrectness: true },
            },
          },
        },
      },
    })
    const outcomes = parseEscapeRoomStageOutcomes(attempt.stageOutcomes)
    const currentStack = stacks.find(
      (stack) =>
        !isEscapeRoomStackCleared(
          stack.elements,
          getStageOutcome(outcomes, stack.id)
        )
    )
    if (!currentStack || instance.elementStackId !== currentStack.id) {
      throw new GraphQLError(
        'You must answer all preceding questions correctly before requesting this hint',
        { extensions: { code: 'ESCAPE_ROOM_GATED' } }
      )
    }
  } else if (activity.reference.kind === 'liveQuizBlock') {
    const blockInstances = await ctx.prisma.elementInstance.findMany({
      where: {
        elementBlockId: activity.reference.id,
        elementType: { in: [...ESCAPE_ROOM_SUPPORTED_ELEMENT_TYPES] },
      },
      orderBy: { order: 'asc' },
      select: { id: true },
    })
    // The same check as for answers: hints belong to the current regular
    // stage, never to the bonus stage.
    const decision = resolveEscapeRoomAnswerableStage({
      stages: blockInstances.map((entry) => String(entry.id)),
      stageKey: String(instanceId),
      rules: getEscapeRoomRules(activity.config),
      status: attempt.status,
      expired: isEscapeRoomExpired(attempt),
      outcomes: parseEscapeRoomStageOutcomeRecords(attempt.stageOutcomes),
      clearedKeys: new Set(
        await ctx.redisExec.smembers(`escape-attempt:${attempt.id}:cleared`)
      ),
    })
    if (!decision.ok || decision.isBonus) {
      throw new GraphQLError(
        'You must answer all preceding questions correctly before requesting this hint',
        { extensions: { code: 'ESCAPE_ROOM_GATED' } }
      )
    }
  }

  if (activity.reference.kind === 'groupActivity') {
    const stacks = await ctx.prisma.elementStack.findMany({
      where: { groupActivityId: activity.reference.id },
      select: {
        order: true,
        elements: { select: { id: true, elementType: true, order: true } },
      },
    })
    const clearedIds = new Set(
      parseGroupEscapeRoomStageResponses(attempt.stageResponses).map(
        (entry) => entry.instanceId
      )
    )
    const currentStage = getGroupEscapeRoomStages(stacks).find(
      (stage) => !clearedIds.has(stage.id)
    )
    if (currentStage?.id !== instanceId) {
      throw new GraphQLError(
        'Hints are only available for the current escape room stage',
        { extensions: { code: 'ESCAPE_ROOM_GATED' } }
      )
    }
  }

  const hints = getEscapeRoomInstanceHints(instance.options)
  if (hints.length === 0) {
    throw new GraphQLError('No hint available for this element', {
      extensions: { code: 'ESCAPE_ROOM_NO_HINT' },
    })
  }

  // Hints reveal in order; a request after the last hint is idempotent.
  const usedHintKeys = new Set(
    Array.isArray(attempt.hintsUsed) ? attempt.hintsUsed.map(String) : []
  )
  const hintIndex = hints.findIndex(
    (_, index) => !usedHintKeys.has(getEscapeRoomHintKey(instanceId, index))
  )
  // A teammate may have opened the requested hint in the meantime. The team
  // must not pay for the next one, which nobody asked for.
  const alreadyRevealed =
    requestedHintIndex != null &&
    usedHintKeys.has(getEscapeRoomHintKey(instanceId, requestedHintIndex))
  if (hintIndex !== -1 && !alreadyRevealed) {
    const hintKey = getEscapeRoomHintKey(instanceId, hintIndex)
    const penalty = getEscapeRoomHintPenalty(
      getEscapeRoomRules(activity.config),
      hintIndex,
      hints[hintIndex]!.penalty
    )
    // The status and phase conditions keep a hint from being charged after
    // the attempt ended or the session paused between the checks above and
    // this write.
    const updatedRows = await ctx.prisma.$executeRaw`
      UPDATE "EscapeRoomAttempt" AS a
      SET "penaltySeconds" = a."penaltySeconds" + ${penalty},
          "hintsUsed" = a."hintsUsed" || ${JSON.stringify([hintKey])}::jsonb
      WHERE a."id" = ${attempt.id}::uuid
        AND a."status" = 'IN_PROGRESS'
        AND NOT (a."hintsUsed" @> ${JSON.stringify([hintKey])}::jsonb)
        AND NOT EXISTS (
          SELECT 1 FROM "EscapeRoomConfig" AS c
          WHERE c."groupActivityId" = a."groupActivityId"
            AND c."sessionClock"
            AND c."sessionPhase" <> 'RUNNING'
        )
    `
    if (updatedRows === 0) {
      // Either a concurrent request revealed this hint (idempotent) or the
      // attempt or session moved on; never return hint text in the latter case.
      const current = await ctx.prisma.escapeRoomAttempt.findUniqueOrThrow({
        where: { id: attempt.id },
      })
      const revealedByOther = Array.isArray(current.hintsUsed)
        ? current.hintsUsed.map(String).includes(hintKey)
        : false
      if (!revealedByOther) {
        if (current.status !== DB.EscapeRoomStatus.IN_PROGRESS) {
          throw new GraphQLError(
            'No active escape room attempt found for this activity',
            { extensions: { code: 'ESCAPE_ROOM_NO_ATTEMPT' } }
          )
        }
        throw new GraphQLError('The escape room session is not running', {
          extensions: { code: 'ESCAPE_ROOM_SESSION_NOT_RUNNING' },
        })
      }
    }
  }

  const updatedAttempt = await ctx.prisma.escapeRoomAttempt.findUniqueOrThrow({
    where: { id: attempt.id },
  })
  const revealedHints = getRevealedEscapeRoomHints(
    instanceId,
    instance.options,
    updatedAttempt.hintsUsed
  )
  return {
    hint: revealedHints.at(-1) ?? hints[0]!.text,
    hints: revealedHints,
    hasMoreHints: revealedHints.length < hints.length,
    attempt: updatedAttempt,
  }
}

export async function requestEscapeRoomHint(
  { instanceId, hintIndex, ...args }: RequestEscapeRoomHintArgs,
  ctx: ContextWithUser
): Promise<EscapeRoomHintResult> {
  const participantId = requireParticipant(ctx, 'request escape room hints')
  const activity = await resolveParticipantEscapeRoom(
    getEscapeRoomActivityReference(args),
    participantId,
    args.groupId,
    ctx
  )
  return requestResolvedHint(
    instanceId,
    hintIndex,
    participantId,
    activity,
    ctx
  )
}

export async function requestActivityTeamHint(
  { instanceId, hintIndex }: { instanceId: number; hintIndex?: number | null },
  member: ActivityTeamMemberIdentity,
  ctx: EscapeRoomPlayContext
) {
  return requestResolvedHint(
    instanceId,
    hintIndex,
    member.teamId,
    await resolveActivityTeamEscapeRoom(member, ctx),
    ctx
  )
}

async function requestResolvedHint(
  instanceId: number,
  hintIndex: number | null | undefined,
  playerId: string,
  activity: ResolvedParticipantEscapeRoom,
  ctx: EscapeRoomPlayContext
): Promise<EscapeRoomHintResult> {
  const claimKey = getEscapeRoomLifecycleClaimKey(
    activity.reference.kind,
    activity.reference.id,
    activity.groupId ?? playerId
  )
  const claimToken = `hint:${randomUUID()}`
  let claimed = false

  // Concurrent requests for the same hint remain idempotent: wait for another
  // hint reader, then re-check the attempt and current stage. A response,
  // reset, or other lifecycle owner is not compatible and fails immediately.
  for (let attempt = 0; attempt < 40; attempt++) {
    const claimResult = await ctx.redisExec.set(
      claimKey,
      claimToken,
      'EX',
      300,
      'NX'
    )
    if (claimResult === 'OK') {
      claimed = true
      break
    }

    const claimOwner = await ctx.redisExec.get(claimKey)
    if (claimOwner != null && !claimOwner.startsWith('hint:')) {
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 25))
  }

  if (!claimed) {
    throw new GraphQLError(
      'The escape room lifecycle is currently being updated',
      { extensions: { code: 'ESCAPE_ROOM_RESPONSE_PROCESSING' } }
    )
  }

  try {
    return await revealEscapeRoomHint(
      instanceId,
      hintIndex,
      playerId,
      activity,
      ctx
    )
  } finally {
    await releaseEscapeRoomLifecycleClaim(ctx, claimKey, claimToken)
  }
}

function assertSkippableAttempt(
  attempt: DB.EscapeRoomAttempt | null,
  session?: EscapeRoomSessionTiming | null
) {
  if (!attempt || attempt.status !== DB.EscapeRoomStatus.IN_PROGRESS) {
    throw new GraphQLError(
      'No active escape room attempt found for this activity',
      { extensions: { code: 'ESCAPE_ROOM_NO_ATTEMPT' } }
    )
  }
  if (isEscapeRoomExpired(attempt, undefined, session)) {
    throw new GraphQLError('Escape room time has expired', {
      extensions: { code: 'ESCAPE_ROOM_EXPIRED' },
    })
  }
  return attempt
}

function skipGatedError() {
  return new GraphQLError('Only the current escape room stage can be skipped', {
    extensions: { code: 'ESCAPE_ROOM_GATED' },
  })
}

// The stage the participant saw when skipping. Without this check, two
// teammates skipping the same stage would also skip the next one.
function assertExpectedStage(
  expectedStageId: number | null | undefined,
  currentStageId: number
) {
  if (expectedStageId != null && expectedStageId !== currentStageId) {
    throw skipGatedError()
  }
}

async function skipIndividualStage(
  activity: ResolvedParticipantEscapeRoom,
  participantId: string,
  rules: EscapeRoomRules,
  skipPenalty: number,
  expectedStageId: number | null | undefined,
  ctx: EscapeRoomPlayContext
) {
  const attempt = assertSkippableAttempt(
    await ctx.prisma.escapeRoomAttempt.findUnique({
      where: getAttemptWhere(activity, participantId),
    })
  )
  const stacks = await ctx.prisma.elementStack.findMany({
    where:
      activity.reference.kind === 'practiceQuiz'
        ? { practiceQuizId: activity.reference.id as string }
        : { microLearningId: activity.reference.id as string },
    orderBy: { order: 'asc' },
    select: {
      id: true,
      elements: {
        select: {
          elementType: true,
          responses: {
            where: { participantId },
            select: { lastResponseCorrectness: true },
          },
        },
      },
    },
  })
  const outcomes = parseEscapeRoomStageOutcomes(attempt.stageOutcomes)
  const isCleared = (
    stack: (typeof stacks)[number],
    entries: EscapeRoomStageOutcomeEntry[]
  ) =>
    isEscapeRoomStackCleared(stack.elements, getStageOutcome(entries, stack.id))
  const currentIndex = stacks.findIndex((stack) => !isCleared(stack, outcomes))
  if (
    currentIndex === -1 ||
    isEscapeRoomBonusStage(rules, currentIndex, stacks.length)
  ) {
    throw skipGatedError()
  }
  assertExpectedStage(expectedStageId, stacks[currentIndex]!.id)

  const now = new Date()
  const nextOutcomes = setStageOutcome(outcomes, {
    ...getStageOutcome(outcomes, stacks[currentIndex]!.id),
    outcome: 'SKIPPED',
    at: now.toISOString(),
  })
  const completed = stacks.every(
    (stack, index) =>
      isEscapeRoomBonusStage(rules, index, stacks.length) ||
      isCleared(stack, nextOutcomes)
  )
  return ctx.prisma.escapeRoomAttempt.update({
    where: { id: attempt.id },
    data: {
      stageOutcomes: nextOutcomes as unknown as DB.Prisma.InputJsonValue,
      penaltySeconds: { increment: skipPenalty },
      ...(completed
        ? { status: DB.EscapeRoomStatus.COMPLETED, completedAt: now }
        : {}),
    },
  })
}

// Live Quiz skip. Prisma is written before the cleared set so that a failed
// Redis write is repaired by the stage check, which reads both stores.
async function skipLiveQuizStage(
  activity: ResolvedParticipantEscapeRoom,
  participantId: string,
  rules: EscapeRoomRules,
  skipPenalty: number,
  expectedStageId: number | null | undefined,
  ctx: EscapeRoomPlayContext
) {
  const blockId = activity.reference.id as number
  const attempt = await ctx.prisma.escapeRoomAttempt.findUnique({
    where: getAttemptWhere(activity, participantId),
  })
  if (!attempt) {
    throw new GraphQLError(
      'No active escape room attempt found for this activity',
      { extensions: { code: 'ESCAPE_ROOM_NO_ATTEMPT' } }
    )
  }
  const [block, instances] = await Promise.all([
    ctx.prisma.elementBlock.findUniqueOrThrow({
      where: { id: blockId },
      select: { liveQuizId: true },
    }),
    ctx.prisma.elementInstance.findMany({
      where: {
        elementBlockId: blockId,
        elementType: { in: [...ESCAPE_ROOM_SUPPORTED_ELEMENT_TYPES] },
      },
      orderBy: { order: 'asc' },
      select: { id: true },
    }),
  ])
  const stages = instances.map((entry) => String(entry.id))
  const clearedKey = `escape-attempt:${attempt.id}:cleared`
  const clearedKeys = new Set(await ctx.redisExec.smembers(clearedKey))
  const outcomes = parseEscapeRoomStageOutcomeRecords(attempt.stageOutcomes)
  const expired = isEscapeRoomExpired(attempt)
  const decisions = stages.map((stageKey) =>
    resolveEscapeRoomAnswerableStage({
      stages,
      stageKey,
      rules,
      status: attempt.status,
      expired,
      outcomes,
      clearedKeys,
    })
  )
  // The skippable stage is the current regular stage of a running attempt;
  // the only answerable stage of a completed attempt is the bonus.
  const current = decisions.find((decision) => decision.ok)
  if (!current?.ok) {
    const reason = decisions.find((decision) => !decision.ok)?.reason
    if (reason === 'expired') {
      throw new GraphQLError('Escape room time has expired', {
        extensions: { code: 'ESCAPE_ROOM_EXPIRED' },
      })
    }
    if (attempt.status !== DB.EscapeRoomStatus.IN_PROGRESS) {
      throw new GraphQLError(
        'No active escape room attempt found for this activity',
        { extensions: { code: 'ESCAPE_ROOM_NO_ATTEMPT' } }
      )
    }
    throw skipGatedError()
  }
  if (current.isBonus) throw skipGatedError()
  assertExpectedStage(expectedStageId, Number(current.stageKey))

  const now = new Date()
  const stageKey = current.stageKey
  const nextOutcomes = setEscapeRoomStageOutcomeRecord(outcomes, {
    ...getEscapeRoomStageOutcomeRecord(outcomes, stageKey),
    outcome: 'SKIPPED',
    at: now.toISOString(),
  })
  const completed = areEscapeRoomRegularStagesCleared({
    stages,
    rules,
    outcomes: nextOutcomes,
    clearedKeys: new Set([...clearedKeys, stageKey]),
  })
  const updated = await ctx.prisma.escapeRoomAttempt.update({
    where: { id: attempt.id },
    data: {
      stageOutcomes: nextOutcomes as unknown as DB.Prisma.InputJsonValue,
      penaltySeconds: { increment: skipPenalty },
      ...(completed
        ? {
            status: DB.EscapeRoomStatus.COMPLETED,
            completedAt: now,
            lockoutUntil: null,
          }
        : {}),
    },
  })
  await ctx.redisExec.sadd(clearedKey, stageKey)
  await ctx.redisExec.expire(clearedKey, 60 * 60 * 24 * 30)
  await ctx.redisExec.del(
    `lq:${block.liveQuizId}:i:${stageKey}:tries:${participantId}`
  )
  return updated
}

async function skipGroupStage(
  activity: ResolvedParticipantEscapeRoom,
  rules: EscapeRoomRules,
  skipPenalty: number,
  expectedStageId: number | null | undefined,
  ctx: EscapeRoomPlayContext
) {
  const groupActivityId = activity.reference.id as string
  const groupId = activity.groupId
  return ctx.prisma.$transaction(
    async (prisma) => {
      const sessionConfig = await requireRunningEscapeRoomSession(
        prisma,
        groupActivityId
      )
      const attempt = assertSkippableAttempt(
        await prisma.escapeRoomAttempt.findUnique({
          where: getAttemptWhere(activity, ''),
        }),
        getGroupEscapeRoomSession(sessionConfig)
      )
      const stacks = await prisma.elementStack.findMany({
        where: { groupActivityId },
        select: {
          order: true,
          elements: { select: { id: true, elementType: true, order: true } },
        },
      })
      const stages = getGroupEscapeRoomStages(stacks)
      const entries = parseGroupEscapeRoomStageResponses(attempt.stageResponses)
      const clearedIds = new Set(entries.map((entry) => entry.instanceId))
      const currentIndex = stages.findIndex(
        (stage) => !clearedIds.has(stage.id)
      )
      if (
        currentIndex === -1 ||
        isEscapeRoomBonusStage(rules, currentIndex, stages.length)
      ) {
        throw skipGatedError()
      }

      const now = new Date()
      const stage = stages[currentIndex]!
      assertExpectedStage(expectedStageId, stage.id)
      const nextEntries: GroupEscapeRoomStageResponse[] = [
        ...entries,
        {
          instanceId: stage.id,
          response: null,
          clearedAt: now.toISOString(),
          outcome: 'SKIPPED',
        },
      ]
      const outcomes = parseEscapeRoomStageOutcomes(attempt.stageOutcomes)
      const completed = isGroupEscapeRoomComplete(stages, nextEntries, rules)
      const updated = await prisma.escapeRoomAttempt.update({
        where: { id: attempt.id },
        data: {
          stageResponses: nextEntries as unknown as DB.Prisma.InputJsonValue,
          stageOutcomes: setStageOutcome(outcomes, {
            ...getStageOutcome(outcomes, stage.id),
            outcome: 'SKIPPED',
            at: now.toISOString(),
          }) as unknown as DB.Prisma.InputJsonValue,
          penaltySeconds: { increment: skipPenalty },
          ...(completed
            ? { status: DB.EscapeRoomStatus.COMPLETED, completedAt: now }
            : {}),
        },
      })
      // Activity teams have no group decisions to hand in.
      if (completed && groupId) {
        const instance = await prisma.groupActivityInstance.findUnique({
          where: { groupActivityId_groupId: { groupActivityId, groupId } },
          select: { id: true },
        })
        if (instance) {
          await completeGroupEscapeRoomDecisions(
            prisma,
            instance.id,
            nextEntries
          )
        }
      }
      return updated
    },
    { isolationLevel: DB.Prisma.TransactionIsolationLevel.Serializable }
  )
}

// Clears the current stage at the configured skip penalty. A Live Quiz skip
// also takes the block's response slot, so a closing block rejects it.
export async function skipEscapeRoomStage(
  { stageId, ...args }: EscapeRoomActivityArgs & { stageId?: number | null },
  ctx: ContextWithUser
): Promise<DB.EscapeRoomAttempt> {
  const participantId = requireParticipant(ctx, 'skip escape room stages')
  const activity = await resolveParticipantEscapeRoom(
    getEscapeRoomActivityReference(args),
    participantId,
    args.groupId,
    ctx
  )
  return skipResolvedStage(activity, participantId, stageId, ctx)
}

export async function skipActivityTeamStage(
  stageId: number | null | undefined,
  member: ActivityTeamMemberIdentity,
  ctx: EscapeRoomPlayContext
) {
  return skipResolvedStage(
    await resolveActivityTeamEscapeRoom(member, ctx),
    member.teamId,
    stageId,
    ctx
  )
}

async function skipResolvedStage(
  activity: ResolvedParticipantEscapeRoom,
  playerId: string,
  stageId: number | null | undefined,
  ctx: EscapeRoomPlayContext
): Promise<DB.EscapeRoomAttempt> {
  const rules = getEscapeRoomRules(activity.config)
  const skipPenalty = getEscapeRoomSkipPenalty(rules)
  if (skipPenalty === null) {
    throw new GraphQLError('Skipping is not enabled for this escape room', {
      extensions: { code: 'ESCAPE_ROOM_SKIP_DISABLED' },
    })
  }

  // Skipping follows the same activity window as answering.
  const window =
    activity.reference.kind === 'microLearning'
      ? await ctx.prisma.microLearning.findUnique({
          where: { id: activity.reference.id },
          select: { scheduledStartAt: true, scheduledEndAt: true },
        })
      : activity.reference.kind === 'groupActivity'
        ? await ctx.prisma.groupActivity.findUnique({
            where: { id: activity.reference.id },
            select: { scheduledStartAt: true, scheduledEndAt: true },
          })
        : null
  if (
    window &&
    (dayjs().isBefore(window.scheduledStartAt) ||
      dayjs().isAfter(window.scheduledEndAt))
  ) {
    throw new GraphQLError('This activity is not open', {
      extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' },
    })
  }

  const claimKey = getEscapeRoomLifecycleClaimKey(
    activity.reference.kind,
    activity.reference.id,
    activity.groupId ?? playerId
  )
  const claimToken = randomUUID()
  const claimed = await ctx.redisExec.set(claimKey, claimToken, 'EX', 300, 'NX')
  if (claimed !== 'OK') {
    throw new GraphQLError(
      'Another escape room response is already being processed',
      { extensions: { code: 'ESCAPE_ROOM_RESPONSE_PROCESSING' } }
    )
  }

  const responseSlotToken = randomUUID()
  let responseSlotAcquired = false
  try {
    if (activity.reference.kind === 'liveQuizBlock') {
      responseSlotAcquired = await acquireEscapeRoomResponseSlot({
        redis: ctx.redisExec,
        blockId: activity.reference.id,
        token: responseSlotToken,
      })
      if (!responseSlotAcquired) {
        throw new GraphQLError('This block is closing', {
          extensions: { code: 'ESCAPE_ROOM_BLOCK_CLOSED' },
        })
      }
      return await skipLiveQuizStage(
        activity,
        playerId,
        rules,
        skipPenalty,
        stageId,
        ctx
      )
    }
    return activity.reference.kind === 'groupActivity'
      ? await skipGroupStage(activity, rules, skipPenalty, stageId, ctx)
      : await skipIndividualStage(
          activity,
          playerId,
          rules,
          skipPenalty,
          stageId,
          ctx
        )
  } catch (error) {
    // Reads decide by the stored status, so a late skip has to store it.
    if (
      error instanceof GraphQLError &&
      error.extensions.code === 'ESCAPE_ROOM_EXPIRED'
    ) {
      const attempt = await ctx.prisma.escapeRoomAttempt.findUnique({
        where: getAttemptWhere(activity, playerId),
        select: { id: true },
      })
      if (attempt) {
        await ctx.prisma.escapeRoomAttempt.updateMany({
          where: { id: attempt.id, status: DB.EscapeRoomStatus.IN_PROGRESS },
          data: { status: DB.EscapeRoomStatus.EXPIRED },
        })
      }
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2034'
    ) {
      throw new GraphQLError('This skip conflicted with another response', {
        extensions: { code: 'ESCAPE_ROOM_CONFLICT' },
      })
    }
    throw error
  } finally {
    if (responseSlotAcquired) {
      await releaseEscapeRoomResponseSlot({
        redis: ctx.redisExec,
        blockId: activity.reference.id as number,
        token: responseSlotToken,
      })
    }
    await releaseEscapeRoomLifecycleClaim(ctx, claimKey, claimToken)
  }
}

interface ResetEscapeRoomAttemptArgs extends EscapeRoomActivityArgs {
  participantId?: string | null
}

async function requireResetPermission(
  reference: EscapeRoomActivityReference,
  ctx: ContextWithUser
) {
  let hasAccess: boolean
  switch (reference.kind) {
    case 'practiceQuiz':
      hasAccess = await checkAccess(
        [
          {
            practiceQuizId: reference.id,
            minimumPermissionLevel: DB.PermissionLevel.WRITE,
          },
        ],
        ctx
      )
      break
    case 'microLearning':
      hasAccess = await checkAccess(
        [
          {
            microLearningId: reference.id,
            minimumPermissionLevel: DB.PermissionLevel.WRITE,
          },
        ],
        ctx
      )
      break
    case 'groupActivity':
      hasAccess = await checkAccess(
        [
          {
            groupActivityId: reference.id,
            minimumPermissionLevel: DB.PermissionLevel.WRITE,
          },
        ],
        ctx
      )
      break
    case 'liveQuizBlock': {
      const block = await ctx.prisma.elementBlock.findUnique({
        where: { id: reference.id },
        select: { liveQuizId: true },
      })
      if (!block) throw new GraphQLError('Block not found')
      hasAccess = await checkAccess(
        [
          {
            liveQuizId: block.liveQuizId,
            minimumPermissionLevel: DB.PermissionLevel.WRITE,
          },
        ],
        ctx
      )
      break
    }
  }
  if (!hasAccess) {
    throw new GraphQLError('You do not have write access to this activity')
  }
}

export async function resetEscapeRoomAttempt(
  { participantId, groupId, ...args }: ResetEscapeRoomAttemptArgs,
  ctx: ContextWithUser
) {
  if (
    ctx.user?.role !== DB.UserRole.USER &&
    ctx.user?.role !== DB.UserRole.ADMIN
  ) {
    throw new GraphQLError('Only lecturers can reset escape room attempts')
  }

  const activityReference = getEscapeRoomActivityReference(args)
  if (activityReference.kind === 'groupActivity') {
    if (!groupId || participantId) {
      throw new GraphQLError(
        'A group reset requires exactly one group ID and no participant ID'
      )
    }
  } else if (!participantId || groupId) {
    throw new GraphQLError(
      'An individual reset requires exactly one participant ID and no group ID'
    )
  }
  await requireResetPermission(activityReference, ctx)

  const attemptWhere: DB.Prisma.EscapeRoomAttemptWhereInput =
    activityReference.kind === 'practiceQuiz'
      ? {
          practiceQuizId: activityReference.id,
          participantId,
        }
      : activityReference.kind === 'microLearning'
        ? {
            microLearningId: activityReference.id,
            participantId,
          }
        : activityReference.kind === 'groupActivity'
          ? {
              groupActivityId: activityReference.id,
              groupId,
            }
          : {
              elementBlockId: activityReference.id,
              participantId,
            }
  const actorId =
    activityReference.kind === 'groupActivity' ? groupId! : participantId!
  const claimKey = getEscapeRoomLifecycleClaimKey(
    activityReference.kind,
    activityReference.id,
    actorId
  )
  const claimToken = randomUUID()
  const claimed = await ctx.redisExec.set(claimKey, claimToken, 'EX', 300, 'NX')
  if (claimed !== 'OK') {
    throw new GraphQLError(
      'The escape room lifecycle is currently being updated',
      { extensions: { code: 'ESCAPE_ROOM_RESPONSE_PROCESSING' } }
    )
  }

  try {
    await ctx.prisma.$transaction(async (tx) => {
      switch (activityReference.kind) {
        case 'practiceQuiz':
          await tx.escapeRoomAttempt.deleteMany({ where: attemptWhere })
          await tx.questionResponse.deleteMany({
            where: {
              participantId: participantId!,
              elementInstance: {
                elementStack: { practiceQuizId: activityReference.id },
              },
            },
          })
          break
        case 'microLearning':
          await tx.escapeRoomAttempt.deleteMany({ where: attemptWhere })
          await tx.questionResponse.deleteMany({
            where: {
              participantId: participantId!,
              elementInstance: {
                elementStack: { microLearningId: activityReference.id },
              },
            },
          })
          break
        case 'groupActivity': {
          // An ended session is final: a reset would delete a ranked result
          // the group can no longer replay.
          const sessionConfig = await tx.escapeRoomConfig.findUnique({
            where: { groupActivityId: activityReference.id },
            include: {
              groupActivity: { select: { status: true, scheduledEndAt: true } },
            },
          })
          if (
            sessionConfig?.sessionClock &&
            sessionConfig.groupActivity &&
            getEscapeRoomEffectivePhase(
              sessionConfig,
              sessionConfig.groupActivity
            ) === DB.EscapeRoomSessionPhase.ENDED
          ) {
            throw new GraphQLError(
              'The escape room session has ended and can no longer be reset',
              { extensions: { code: 'ESCAPE_ROOM_SESSION_ENDED' } }
            )
          }
          // After the end, the group could not start again, and points from a
          // finished grading would stay with it.
          if (
            sessionConfig?.groupActivity?.status !==
            DB.PublicationStatus.PUBLISHED
          ) {
            throw new GraphQLError(
              'A group can only be reset while the group activity is running',
              { extensions: { code: 'BAD_USER_INPUT' } }
            )
          }
          await tx.escapeRoomAttempt.deleteMany({ where: attemptWhere })
          await tx.groupActivityInstance.deleteMany({
            where: {
              groupActivityId: activityReference.id,
              groupId: groupId!,
            },
          })
          break
        }
        case 'liveQuizBlock':
          await tx.escapeRoomAttempt.deleteMany({ where: attemptWhere })
          break
      }
    })
  } finally {
    await releaseEscapeRoomLifecycleClaim(ctx, claimKey, claimToken)
  }

  return true
}

// Ends the session of a Group Activity whose clock is running or paused and
// finalizes its running attempts. A pause that is still open stays open: no
// time counts after the end. Returns whether a session was ended.
export async function endEscapeRoomSession(
  prisma: DB.Prisma.TransactionClient,
  groupActivityId: string,
  now = new Date()
) {
  const ended = await prisma.escapeRoomConfig.updateMany({
    where: {
      groupActivityId,
      sessionClock: true,
      sessionPhase: {
        in: [
          DB.EscapeRoomSessionPhase.RUNNING,
          DB.EscapeRoomSessionPhase.PAUSED,
        ],
      },
    },
    data: {
      sessionPhase: DB.EscapeRoomSessionPhase.ENDED,
      sessionEndedAt: now,
    },
  })
  if (ended.count === 0) return false
  await prisma.escapeRoomAttempt.updateMany({
    where: { groupActivityId, status: DB.EscapeRoomStatus.IN_PROGRESS },
    data: { status: DB.EscapeRoomStatus.EXPIRED },
  })
  return true
}

const SESSION_TRANSITIONS: Record<
  DB.EscapeRoomSessionPhase,
  DB.EscapeRoomSessionPhase[]
> = {
  LOBBY: [DB.EscapeRoomSessionPhase.RUNNING],
  RUNNING: [DB.EscapeRoomSessionPhase.PAUSED, DB.EscapeRoomSessionPhase.ENDED],
  PAUSED: [DB.EscapeRoomSessionPhase.RUNNING, DB.EscapeRoomSessionPhase.ENDED],
  ENDED: [],
}

function sessionError(message: string, code: string) {
  return new GraphQLError(message, { extensions: { code } })
}

// Moves the session of a Group Activity along lobby, running, paused and
// ended. Every move compares against the phase it read, so repeated clicks
// and concurrent lecturers cannot apply one transition twice. The caller has
// checked write access to the activity.
export async function setEscapeRoomSessionPhase(
  {
    groupActivityId,
    phase,
  }: { groupActivityId: string; phase: DB.EscapeRoomSessionPhase },
  ctx: Pick<ContextWithUser, 'prisma'>
) {
  try {
    return await ctx.prisma.$transaction(
      async (prisma) => {
        const config = await prisma.escapeRoomConfig.findUnique({
          where: { groupActivityId },
          include: {
            groupActivity: {
              select: {
                isDeleted: true,
                status: true,
                scheduledStartAt: true,
                scheduledEndAt: true,
              },
            },
          },
        })
        if (!config?.groupActivity || config.groupActivity.isDeleted) {
          throw new GraphQLError('Escape room not found')
        }
        if (!config.sessionClock) {
          throw sessionError(
            'This escape room has no session clock',
            'ESCAPE_ROOM_SESSION_DISABLED'
          )
        }
        const from = config.sessionPhase
        if (!SESSION_TRANSITIONS[from].includes(phase)) {
          throw sessionError(
            `The session cannot move from ${from} to ${phase}`,
            'ESCAPE_ROOM_SESSION_TRANSITION'
          )
        }

        const now = new Date()
        const { groupActivity } = config
        if (
          phase === DB.EscapeRoomSessionPhase.RUNNING &&
          (groupActivity.status !== DB.PublicationStatus.PUBLISHED ||
            now < groupActivity.scheduledStartAt ||
            now > groupActivity.scheduledEndAt)
        ) {
          throw sessionError(
            'The session can only run while the activity is published and inside its window',
            'ESCAPE_ROOM_SESSION_OUTSIDE_WINDOW'
          )
        }

        const resuming =
          from === DB.EscapeRoomSessionPhase.PAUSED &&
          phase === DB.EscapeRoomSessionPhase.RUNNING
        const pausedAt = config.sessionPausedAt
        const updated = await prisma.escapeRoomConfig.updateMany({
          where: { id: config.id, sessionClock: true, sessionPhase: from },
          data: {
            sessionPhase: phase,
            ...(from === DB.EscapeRoomSessionPhase.LOBBY
              ? { sessionStartedAt: now }
              : {}),
            ...(phase === DB.EscapeRoomSessionPhase.PAUSED
              ? { sessionPausedAt: now }
              : {}),
            ...(phase === DB.EscapeRoomSessionPhase.ENDED
              ? { sessionEndedAt: now }
              : {}),
            ...(resuming && pausedAt
              ? {
                  sessionPausedAt: null,
                  sessionPauses: [
                    ...(Array.isArray(config.sessionPauses)
                      ? config.sessionPauses
                      : []),
                    {
                      startedAt: pausedAt.toISOString(),
                      endedAt: now.toISOString(),
                    },
                  ] as DB.Prisma.InputJsonValue,
                }
              : {}),
          },
        })
        if (updated.count !== 1) {
          throw sessionError(
            'The session changed while this move was applied',
            'ESCAPE_ROOM_CONFLICT'
          )
        }

        if (resuming && pausedAt) {
          // A lockout that was still running when play paused resumes with
          // the time it had left, so the pause does not shorten it.
          const pauseMs = now.getTime() - pausedAt.getTime()
          const lockedOut = await prisma.escapeRoomAttempt.findMany({
            where: {
              groupActivityId,
              status: DB.EscapeRoomStatus.IN_PROGRESS,
              lockoutUntil: { gt: pausedAt },
            },
            select: { id: true, lockoutUntil: true },
          })
          for (const attempt of lockedOut) {
            await prisma.escapeRoomAttempt.update({
              where: { id: attempt.id },
              data: {
                lockoutUntil: new Date(
                  attempt.lockoutUntil!.getTime() + pauseMs
                ),
              },
            })
          }
        }
        if (phase === DB.EscapeRoomSessionPhase.ENDED) {
          await prisma.escapeRoomAttempt.updateMany({
            where: { groupActivityId, status: DB.EscapeRoomStatus.IN_PROGRESS },
            data: { status: DB.EscapeRoomStatus.EXPIRED },
          })
        }

        return await prisma.escapeRoomConfig.findUniqueOrThrow({
          where: { id: config.id },
        })
      },
      { isolationLevel: DB.Prisma.TransactionIsolationLevel.Serializable }
    )
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2034'
    ) {
      throw sessionError(
        'The session changed while this move was applied',
        'ESCAPE_ROOM_CONFLICT'
      )
    }
    throw error
  }
}

// The effective phase of a group's session for the participant polling the
// lobby; null when the clock is off or the participant has no access.
export async function getEscapeRoomSessionPhase(
  { groupActivityId, groupId }: { groupActivityId: string; groupId: string },
  ctx: ContextWithUser
) {
  const activity = await ctx.prisma.groupActivity.findFirst({
    where: {
      id: groupActivityId,
      isDeleted: false,
      status: {
        in: [
          DB.PublicationStatus.PUBLISHED,
          DB.PublicationStatus.ENDED,
          DB.PublicationStatus.GRADED,
        ],
      },
      escapeRoomConfig: { sessionClock: true },
      course: {
        deletionRequestedAt: null,
        participantGroups: {
          some: {
            id: groupId,
            participants: { some: { id: ctx.user.sub } },
          },
        },
      },
    },
    select: {
      status: true,
      scheduledEndAt: true,
      escapeRoomConfig: { select: { sessionPhase: true } },
    },
  })
  return activity?.escapeRoomConfig
    ? getEscapeRoomEffectivePhase(activity.escapeRoomConfig, activity)
    : null
}

export type {
  EscapeRoomAttemptProgress,
  EscapeRoomProgress,
  EscapeRoomProjector,
  EscapeRoomProjectorRow,
  EscapeRoomStageMistakeCount,
  EscapeRoomStageProgress,
} from './escapeRoomProgress.js'
export {
  getEscapeRoomProgress,
  getEscapeRoomProjector,
  getEscapeRoomProjectorDigest,
} from './escapeRoomProgress.js'
