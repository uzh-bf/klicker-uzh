import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import {
  type AuditTransactionClient,
  deriveAuditCorrelationId,
  runInAuditTransaction,
} from '@klicker-uzh/audit'
import * as DB from '@klicker-uzh/prisma/client'
import {
  ActivityType,
  type ElementBlockInput,
  type ElementData,
  type ElementInstanceResults,
  type ElementResultsCaseStudy,
  type ElementResultsChoices,
  type ElementResultsOpen,
  type ElementResultsSelection,
  type ElementStackInput,
  type HatchetHandlers,
} from '@klicker-uzh/types'
import {
  getActivityInstanceConnectOrCreate,
  getCachedBlockResults,
  getInitialInstanceResults,
  levelFromXp,
  type PrismaTransactionClient,
  propagateActivityToElements,
  recomputeDerivedPermissions,
  SECRET_VOTE_FINALISATION_DELAY_SECONDS,
  signJWT,
  updateLiveQuizBlockResultsFromCache,
} from '@klicker-uzh/util'
import dayjs from 'dayjs'
import generatePassword from 'generate-password'
import { GraphQLError } from 'graphql'
import type { Redis } from 'ioredis'
import { min } from 'mathjs'
import schedule from 'node-schedule'
import { omitBy, pick, prop, sortBy } from 'remeda'
import { v4 as uuidv4 } from 'uuid'
import type { Context, ContextWithUser } from '../lib/context.js'
import { computeRanks, temporaryLeaderboardEntryId } from '../lib/util.js'
import type { IEvaluationDisplaySetting } from '../schema/liveQuiz.js'
import {
  getPermissionBooleans,
  liveQuizCourseVisibilityFilter,
  persistActivityWithPermissions,
} from './activities.js'
import {
  assessmentIsSelectedForAuditActivation,
  loadAssessmentAuditSnapshot,
  type PreparedAssessmentAuditActivation,
  persistPreparedAssessmentAuditActivationInTransaction,
  prepareReopeningAssessmentAuditActivation,
  readAssessmentAuditRolloutConfig,
} from './assessmentAuditActivation.js'
import {
  anchorCoveredAssessmentAuditScope,
  assessmentAuditSystemOperation,
  assessmentAuditUserOperation,
  assessmentLifecycleDraft,
  assessmentParticipantResetDrafts,
  assessmentResponseSnapshot,
  assessmentSessionDraft,
  buildAssessmentMutationAuditDrafts,
  emitAssessmentLecturerPermissionChanges,
  emitCoveredAssessmentAuditEvents,
  loadAssessmentLecturerPermissionState,
  recordAssessmentActionRejectedForUser,
} from './assessmentAuditProducers.js'
import {
  activateNewAssessmentAuditIfSelected,
  assessmentAuditReadiness,
} from './assessmentAuditRollout.js'
import { sendTeamsNotification } from './notifications.js'
import { upsertDailyTimelineEntry } from './participants.js'
import {
  deleteSecretVoteData,
  filterFinalisedSecretVoteBlocks,
  getSecretVoteRoundCounts,
  markSecretVoteBlockClosed,
  prepareSecretVoteBlock,
} from './secretVotes.js'
import { computeStackEvaluation } from './stacks.js'

// TODO: rework scheduling for serverless
const scheduledJobs: Record<string, any> = {}

const FIRST_ACHIEVEMENT_ID = 5
const SECOND_ACHIEVEMENT_ID = 6
const THIRD_ACHIEVEMENT_ID = 7

async function recordRejectedAssessmentAction(
  ctx: ContextWithUser,
  input: {
    liveQuizId: string
    actionType: string
    reasonCode: string
    requiredPermission: string
    targetType?: string
    targetId?: string
  }
) {
  try {
    await recordAssessmentActionRejectedForUser({
      client: ctx.prisma,
      userId: ctx.user.sub,
      ...input,
    })
  } catch (error) {
    // An audit failure must not turn an already-rejected teaching action into
    // a server error. The ordinary monitor observes storage failures.
    ctx.log.error(
      {
        event: 'live_quiz.audit.rejection.record_failed',
        actionType: input.actionType,
        liveQuizId: input.liveQuizId,
        errorType: error instanceof Error ? error.name : 'unknown',
      },
      'Failed to record rejected assessment action'
    )
  }
}

// ------ LIVE QUIZ CREATION / EDITING ------
// #region
export async function splitActivityInstances(
  {
    stacksOrBlocks,
  }: { stacksOrBlocks: ElementStackInput[] | ElementBlockInput[] },
  ctx: ContextWithUser,
  transactionPrisma?: PrismaTransactionClient
) {
  const prisma = transactionPrisma ?? ctx.prisma

  // in EDIT mode - compute map between id of instance that is kept and the new order attribute
  const persistentInstanceOrderMap = stacksOrBlocks.reduce<
    Record<number, number>
  >((acc, block) => {
    block.elements
      .filter(
        (element) =>
          element.existingInstanceId !== null && !element.duplicateInstance
      )
      .forEach((element) => {
        acc[element.existingInstanceId!] = element.order
      })
    return acc
  }, {})

  // extract the ids of all instances that should be kept in the activity
  const persistentInstanceIds = Object.keys(persistentInstanceOrderMap).map(
    (id) => parseInt(id)
  )

  // fetch instances that should be kept in the activity
  const persistentInstances = await prisma.elementInstance.findMany({
    where: { id: { in: persistentInstanceIds } },
    include: { element: true },
  })

  // in DUPLICATION mode - instances that should be duplicated in the activity
  const duplicateInstanceIds = stacksOrBlocks.flatMap(
    (stackOrBlock: ElementStackInput | ElementBlockInput) =>
      stackOrBlock.elements
        .filter(
          (element) =>
            element.existingInstanceId !== null && element.duplicateInstance
        )
        .map((element) => element.existingInstanceId!)
  )

  // fetch instances that should be duplicated into new quiz
  const duplicationInstances = await prisma.elementInstance.findMany({
    where: {
      id: { in: duplicateInstanceIds },
      // for duplication of an activity, ADMIN permissions on the activity are required -> propagates to element
      // verify that user has at least ADMIN permissions on the element linked to this instance
      element: {
        permissions: {
          some: {
            userId: ctx.user.sub,
            permissionLevel: {
              in: [DB.PermissionLevel.ADMIN, DB.PermissionLevel.OWNER],
            },
          },
        },
      },
    },
    include: { element: true },
  })

  // check if any of the persistent / duplication instances are outdated (w.r.t. the element version)
  // -> only persistent and duplicated instances can be outdated, other instances are created from the current element
  const allInstances = [...persistentInstances, ...duplicationInstances]
  const anyInstanceOutdated = allInstances.some((instance) => {
    const [_, instanceVersion] = instance.elementData.id.split('-v')
    return (
      instanceVersion && parseInt(instanceVersion) !== instance.element.version
    )
  })

  // get the ids of all elements that should be used for instance creation
  const requiredElementsIds = stacksOrBlocks
    .flatMap((block: ElementStackInput | ElementBlockInput) => block.elements)
    .filter((element) => element.existingInstanceId === null)
    .map((blockElem) => blockElem.elementId)

  // fetch all elements from the database that should be used for instance creation
  const dbElements = await prisma.element.findMany({
    where: {
      id: { in: requiredElementsIds },
      isDeleted: false,
      // only admins and owners are allowed to re-use elements
      permissions: {
        some: {
          userId: ctx.user.sub,
          permissionLevel: {
            in: [DB.PermissionLevel.OWNER, DB.PermissionLevel.ADMIN],
          },
        },
      },
    },
    include: {
      answerCollection: { include: { entries: true } },
      answerCollectionItems: true,
    },
  })

  // make sure that every element could be found and create a map for efficient access
  const uniqueElements = new Set(dbElements.map((q) => q.id))
  if (dbElements.length !== uniqueElements.size) {
    throw new GraphQLError('Not all elements could be found')
  }
  const elementMap = dbElements.reduce<Record<number, DB.Element>>(
    (acc, elem) => {
      acc[elem.id] = elem
      return acc
    },
    {}
  )

  return {
    persistentInstanceIds,
    persistentInstances,
    persistentInstanceOrderMap,
    duplicationInstances,
    elementMap,
    anyInstanceOutdated,
  }
}

interface ManipulateLiveQuizArgs {
  id?: string
  name: string
  displayName: string
  description?: string | null
  blocks: ElementBlockInput[]
  courseId?: string | null
  multiplier: number
  defaultPoints?: number | null
  defaultCorrectPoints?: number | null
  maxBonusPoints?: number | null
  timeToZeroBonus?: number | null
  isGamificationEnabled: boolean
  isPinProtected: boolean
  isConfusionFeedbackEnabled: boolean
  isLiveQAEnabled: boolean
  isModerationEnabled: boolean
  duplicatedFromId?: string | null
}

export async function manipulateLiveQuiz(
  {
    id,
    name,
    displayName,
    description,
    blocks,
    courseId,
    multiplier,
    defaultPoints,
    defaultCorrectPoints,
    maxBonusPoints,
    timeToZeroBonus,
    isGamificationEnabled,
    isPinProtected,
    isConfusionFeedbackEnabled,
    isLiveQAEnabled,
    isModerationEnabled,
    duplicatedFromId,
  }: ManipulateLiveQuizArgs,
  ctx: ContextWithUser,
  transactionPrisma?: PrismaTransactionClient
) {
  const prisma = transactionPrisma ?? ctx.prisma

  // in EDIT mode - validate that the live quiz exists and is not published
  let existingActivity:
    | (DB.LiveQuiz & { course?: { _count: { permissions: number } } | null })
    | null = null
  if (id) {
    existingActivity = await prisma.liveQuiz.findUnique({
      where: { id, isDeleted: false },
      include: {
        course: {
          include: {
            _count: {
              select: {
                permissions: {
                  where: {
                    userId: ctx.user.sub,
                    permissionLevel: {
                      in: [DB.PermissionLevel.ADMIN, DB.PermissionLevel.OWNER],
                    },
                  },
                },
              },
            },
          },
        },
      },
    })

    if (!existingActivity) {
      throw new GraphQLError('Live quiz not found')
    }
    if (existingActivity.status === DB.PublicationStatus.PUBLISHED) {
      throw new GraphQLError('Cannot edit a published live quiz')
    }
  }

  // in DUPLICATION mode - the copy of a secret vote has to stay a secret vote
  // for the same voter group, otherwise it would silently store its answers with
  // the voter's identity or admit the whole course
  let duplicatedSettings: Pick<
    DB.LiveQuiz,
    'isSecretVote' | 'secretVoteLabel'
  > | null = null
  if (!id && duplicatedFromId) {
    duplicatedSettings = await prisma.liveQuiz.findFirst({
      where: {
        id: duplicatedFromId,
        isDeleted: false,
        permissions: {
          some: {
            userId: ctx.user.sub,
            permissionLevel: {
              in: [DB.PermissionLevel.ADMIN, DB.PermissionLevel.OWNER],
            },
          },
        },
      },
      select: { isSecretVote: true, secretVoteLabel: true },
    })

    if (!duplicatedSettings) {
      throw new GraphQLError('Live quiz not found')
    }
  }

  // get required splits of instances based on provided blocks values
  const {
    persistentInstanceIds,
    persistentInstances,
    persistentInstanceOrderMap,
    duplicationInstances,
    elementMap,
    anyInstanceOutdated,
  } = await splitActivityInstances({ stacksOrBlocks: blocks }, ctx, prisma)

  // in EDIT mode - check which instances and blocks should be removed
  let instancesToDelete: number[] = []
  let unlinkedElementIds: number[] = [] // ids of all elements, which will no longer require a derived permissions link to the activity
  let blocksToDelete: number[] = []
  if (id) {
    const instances = await prisma.elementInstance.findMany({
      where: {
        id: { notIn: persistentInstanceIds },
        elementBlock: { liveQuizId: id },
      },
    })

    const blocks = await prisma.elementBlock.findMany({
      where: { liveQuizId: id },
    })

    instancesToDelete = instances.map((instance) => instance.id)
    unlinkedElementIds = instances.map((instance) => instance.elementId)
    blocksToDelete = blocks.map((block) => block.id)
  }

  // fetch the course to which the live quiz should be linked regarding the gamification and assessment settings
  const course = courseId
    ? await prisma.course.findUnique({
        where: { id: courseId },
        select: { isGamificationEnabled: true, isAssessmentEnabled: true },
      })
    : null

  // activities in gamified courses should always be gamified, otherwise respect user setting
  const gamificationSetting = course?.isGamificationEnabled
    ? course.isGamificationEnabled
    : isGamificationEnabled

  // only activities in assessment courses will be marked as being part of assessment
  const assessmentSetting = course?.isAssessmentEnabled ?? false

  // pin protection applies when assessment is enabled or explicitly enabled via flag
  const pinProtection = assessmentSetting || isPinProtected

  // if the activity is part of an assessment course, the course assignment can only be modified by course admins / owners
  const isCourseAdminOwner = !!existingActivity?.course?._count.permissions
  if (
    existingActivity?.isAssessmentEnabled &&
    !isCourseAdminOwner &&
    (courseId === null || courseId !== existingActivity?.courseId)
  ) {
    throw new GraphQLError(
      'Assessment live quizzes can only be modified by course admins or owners'
    )
  }

  // check if a new pin code is required
  const requiresNewPin =
    pinProtection && // 1) pin protection is required (corresponding setting or assessment course)
    (!existingActivity || // 2.1) assign new pin on activity creation
      ((courseId || existingActivity.courseId) && // 2.2) assign new pin on course assignment change (course defined at least before or after)
        courseId !== existingActivity.courseId) ||
      (existingActivity && !existingActivity.courseId && !courseId)) // 2.3) assign new pin on pin setting change with no course assigned before and after edit

  // find a new pin code that is still available, if required
  let newPinCode: string | undefined | null = existingActivity?.pinCode
  if (requiresNewPin) {
    let pinValid = false

    for (let attempt = 0; attempt < 10; attempt++) {
      // generate a new pin code
      newPinCode = generatePassword.generate({
        uppercase: true,
        lowercase: false,
        numbers: true,
        symbols: false,
        length: 6,
      })

      // check if the pin code is still available
      const existingLiveQuiz = await prisma.liveQuiz.findUnique({
        where: { pinCode: newPinCode },
      })
      if (!existingLiveQuiz) {
        pinValid = true
        break
      }
    }

    // if the pin is still invalid, return null and abort the transaction
    if (!pinValid) {
      throw new Error('Could not find available pin code for live quiz')
    }
  }

  // re-create blocks and link existing instance / create new instances (depending on mode and novelty of the included element)
  const createOrUpdateJSON = {
    name: name.trim(),
    displayName: displayName.trim(),
    description,
    pointsMultiplier: Math.max(multiplier, 1),
    defaultPoints:
      typeof defaultPoints !== 'undefined' && defaultPoints !== null
        ? Math.max(defaultPoints, 0)
        : undefined,
    defaultCorrectPoints:
      typeof defaultCorrectPoints !== 'undefined' &&
      defaultCorrectPoints !== null
        ? Math.max(defaultCorrectPoints, 0)
        : undefined,
    maxBonusPoints:
      typeof maxBonusPoints !== 'undefined' && maxBonusPoints !== null
        ? Math.max(maxBonusPoints, 0)
        : undefined,
    timeToZeroBonus:
      typeof timeToZeroBonus !== 'undefined' && timeToZeroBonus !== null
        ? Math.max(timeToZeroBonus, 1)
        : undefined,
    isGamificationEnabled: gamificationSetting,
    isAssessmentEnabled: assessmentSetting,
    pinCode: pinProtection ? newPinCode : null, // if pin protection applies (and the course changed), assign a pin
    isConfusionFeedbackEnabled,
    isLiveQAEnabled,
    isModerationEnabled,
    areInstancesOutdated: anyInstanceOutdated,
    reviewStatus:
      existingActivity?.courseId !== courseId
        ? DB.ReviewStatus.INCOMPLETE
        : existingActivity?.reviewStatus === DB.ReviewStatus.REVIEWED
          ? DB.ReviewStatus.MODIFIED_AFTER_REVIEW
          : undefined,
    blocks: {
      create: blocks.map((block) => ({
        order: block.order,
        timeLimit: block.timeLimit,
        randomSelection: block.randomSelection,
        elements: {
          connectOrCreate: block.elements.map((instance) =>
            getActivityInstanceConnectOrCreate({
              instance,
              instanceType: DB.ElementInstanceType.LIVE_QUIZ,
              activityMultiplier: multiplier,
              persistentInstances,
              duplicationInstances,
              elementMap,
              userId: ctx.user.sub,
            })
          ),
        },
      })),
    },
  }

  const auditOperation = assessmentAuditUserOperation({
    userId: ctx.user.sub,
    requiredPermission: 'WRITE',
  })
  const persistLiveQuiz = async (prisma: PrismaTransactionClient) => {
    // delete all instances that are not used anymore
    await prisma.elementInstance.deleteMany({
      where: { id: { in: instancesToDelete } },
    })

    // disconnect all instances that should be kept in edit mode and set new order value (to satisfy uniqueness constraints)
    for (const instance of persistentInstances) {
      const elementMultiplier =
        'pointsMultiplier' in instance.elementData
          ? ((instance.elementData.pointsMultiplier as number) ?? 1)
          : 1

      await prisma.elementInstance.update({
        where: { id: instance.id },
        data: {
          elementBlockId: null,
          order: persistentInstanceOrderMap[instance.id],
          options: {
            ...instance.options,
            pointsMultiplier: Math.max(multiplier, 1) * elementMultiplier,
          },
        },
      })
    }

    // delete all blocks
    await prisma.elementBlock.deleteMany({
      where: {
        id: { in: blocksToDelete },
      },
    })

    const upsertedQuiz = await prisma.liveQuiz.upsert({
      where: { id: id ?? uuidv4() },
      create: {
        ...createOrUpdateJSON,
        ...duplicatedSettings,
        course:
          typeof courseId !== 'undefined' && courseId !== null
            ? { connect: { id: courseId } }
            : undefined,
        owner: { connect: { id: ctx.user.sub } }, // only connect the owner during activity creation (not editing)!
      },
      update: {
        ...createOrUpdateJSON,
        course:
          typeof courseId !== 'undefined'
            ? courseId !== null
              ? { connect: { id: courseId } }
              : { disconnect: true }
            : undefined,
      },
      include: {
        templateInfo: true,
        permissions: {
          where: { userId: ctx.user.sub },
          include: { directPermission: true },
          take: 1,
        },
        course: {
          include: {
            _count: {
              select: {
                permissions: {
                  where: {
                    userId: ctx.user.sub,
                    permissionLevel: {
                      in: [DB.PermissionLevel.ADMIN, DB.PermissionLevel.OWNER],
                    },
                  },
                },
              },
            },
          },
        },
        blocks: {
          include: { _count: { select: { elements: true } } },
          orderBy: { order: 'asc' },
        },
        _count: { select: { permissions: true } },
      },
    })

    // enforce dervied permissions update to elements that were potentially removed from the quiz (-> removal of derived permissions)
    if (unlinkedElementIds.length > 0) {
      for (const elementId of unlinkedElementIds) {
        await recomputeDerivedPermissions({ elementId }, prisma)
      }
    }

    await recomputeDerivedPermissions({ liveQuizId: upsertedQuiz.id }, prisma)
    return upsertedQuiz
  }

  const persisted = transactionPrisma
    ? await persistActivityWithPermissions({
        persist: persistLiveQuiz,
        invalidateTypename: 'LiveQuiz',
        invalidateId: id,
        ctx,
        transactionPrisma,
      })
    : await runInAuditTransaction(
        ctx.prisma,
        async (auditPrisma, auditTx) => {
          const beforeSnapshot = id
            ? await loadAssessmentAuditSnapshot(auditPrisma, id)
            : null
          const result = await persistActivityWithPermissions({
            persist: persistLiveQuiz,
            invalidateTypename: 'LiveQuiz',
            invalidateId: id,
            ctx,
            transactionPrisma: auditPrisma,
          })
          if (beforeSnapshot !== null) {
            const afterSnapshot = await loadAssessmentAuditSnapshot(
              auditPrisma,
              result.activity.id
            )
            if (afterSnapshot === null) {
              throw new Error('Updated assessment could not be reloaded')
            }
            await emitCoveredAssessmentAuditEvents({
              tx: auditPrisma,
              auditTx,
              liveQuizId: result.activity.id,
              courseId: afterSnapshot.courseId,
              operation: auditOperation,
              drafts: buildAssessmentMutationAuditDrafts({
                before: beforeSnapshot,
                after: afterSnapshot,
                producerOperationId: auditOperation.correlationId,
              }),
            })
          }
          return result
        },
        { timeout: 60000 }
      )

  const {
    activity,
    permissionLevel,
    derived,
    isOwner,
    isManager,
    isEditor,
    isExecutor,
    isShared,
    isRemovable,
    sharingType,
  } = persisted

  if (activity.isAssessmentEnabled && !existingActivity?.isAssessmentEnabled) {
    try {
      const outcome = await activateNewAssessmentAuditIfSelected({
        client: ctx.prisma,
        liveQuizId: activity.id,
      })
      if (outcome === DB.AssessmentAuditRolloutOutcome.FAILED) {
        ctx.log.warn({
          event: 'live_quiz.audit.activation.coverage_gap',
          liveQuizId: activity.id,
        })
      }
    } catch {
      ctx.log.warn({
        event: 'live_quiz.audit.activation.pending',
        liveQuizId: activity.id,
      })
    }
  }
  return {
    id: activity.id,
    templateId: activity.templateInfo?.id ?? null,
    name: activity.name,
    displayName: activity.displayName,
    reviewStatus: activity.reviewStatus,
    type: ActivityType.LIVE_QUIZ,
    status: activity.status,
    courseId: isCourseAdminOwner ? activity.course?.id : null, // only return course id if the user can access corresponding course overview
    courseName: activity.course?.name,
    courseLanguage: activity.course?.language,
    courseStartDate: activity.course?.startDate,
    numOfStacks: activity.blocks.length,
    numOfElements: activity.blocks.reduce(
      (acc, block) => acc + block._count.elements,
      0
    ),
    permissionLevel,
    derivedAccess: derived,
    areInstancesOutdated: activity.areInstancesOutdated,
    isGamificationEnabled: activity.isGamificationEnabled,
    isAssessmentEnabled: activity.isAssessmentEnabled,
    pinCode: activity.pinCode,
    numSharedUsers: id ? activity._count.permissions - 1 : 0,
    isOwner,
    isManager,
    isEditor,
    isExecutor,
    isShared,
    isRemovable,
    isActivityReviewer:
      !id || // activity creation -> automatically activity owner
      (activity.courseId === null &&
        (activity.permissions[0]?.permissionLevel ===
          DB.PermissionLevel.OWNER ||
          activity.permissions[0]?.permissionLevel ===
            DB.PermissionLevel.ADMIN)) || // live quiz not part of course -> activity admin
      (!!activity.course && activity.course._count.permissions > 0), // live quiz in course -> course admin
    sharingType,
    updatedAt: activity.updatedAt,
  }
}

export async function removeLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  // verify that the user has a direct permission on the specified live quiz
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id, directPermissions: { some: { userId: ctx.user.sub } } },
  })

  if (!liveQuiz) {
    return null
  }

  // remove direct permission and recompute derived permissions for this live quiz and user
  await runInAuditTransaction(
    ctx.prisma,
    async (prisma, auditTx) => {
      const beforePermissions = await loadAssessmentLecturerPermissionState({
        tx: prisma,
        liveQuizId: id,
        subjectUserIds: [ctx.user.sub],
      })
      await prisma.liveQuiz.update({
        where: { id },
        data: { directPermissions: { deleteMany: { userId: ctx.user.sub } } },
      })

      // create an audit log entry for the removal
      await prisma.auditLogEntry.create({
        data: {
          type: DB.AuditLogType.PERMISSION_REMOVED,
          objectId: String(id),
          objectType: DB.ObjectType.LIVE_QUIZ,
          sourceUserId: ctx.user.sub,
          message: `User ${ctx.user.sub} removed own permission on ${DB.ObjectType.LIVE_QUIZ} (ID: ${id})`,
        },
      })

      await recomputeDerivedPermissions(
        { liveQuizId: id, userId: ctx.user.sub },
        prisma
      )
      const afterPermissions = await loadAssessmentLecturerPermissionState({
        tx: prisma,
        liveQuizId: id,
        subjectUserIds: [ctx.user.sub],
      })
      await emitAssessmentLecturerPermissionChanges({
        tx: prisma,
        auditTx,
        operation: assessmentAuditUserOperation({
          userId: ctx.user.sub,
          requiredPermission: 'WRITE',
        }),
        before: beforePermissions,
        after: afterPermissions,
        operationSuffix: 'live-quiz-permission-removed',
      })
    },
    { timeout: 60000 }
  )

  ctx.emitter.emit('invalidate', {
    typename: 'LiveQuiz',
    id,
  })

  return id
}
// #endregion

// ------ LIVE QUIZ GETTER FUNCTIONS (LECTURER) ------
// #region
export async function getLiveQuizData(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  if (!id) return null

  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id,
      ...liveQuizCourseVisibilityFilter,
    },
    include: {
      blocks: {
        include: {
          elements: {
            orderBy: {
              order: 'asc',
            },
          },
        },
        orderBy: {
          order: 'asc',
        },
      },
      course: true,
    },
  })

  return quiz
}

export async function getUserRunningLiveQuizzes(ctx: ContextWithUser) {
  const user = await ctx.prisma.user.findUnique({
    where: { id: ctx.user.sub },
    include: {
      objects: {
        where: {
          liveQuizId: { not: null },
          permissionLevel: {
            in: [
              DB.PermissionLevel.EXECUTE,
              DB.PermissionLevel.WRITE,
              DB.PermissionLevel.ADMIN,
              DB.PermissionLevel.OWNER,
            ],
          },
          liveQuiz: {
            ...liveQuizCourseVisibilityFilter,
            status: DB.PublicationStatus.PUBLISHED,
          },
        },
        include: { liveQuiz: { include: { course: true } } },
      },
    },
  })

  return user?.objects.map((object) => object.liveQuiz!) ?? []
}

export async function getLecturerViewLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id, ...liveQuizCourseVisibilityFilter },
    include: {
      confusionFeedbacks: true,
      feedbacks: { where: { isPinned: true } },
    },
  })

  if (liveQuiz?.status !== DB.PublicationStatus.PUBLISHED || !liveQuiz) {
    return null
  }

  // recude live quiz to only contain what is required for the lecturer cockpit
  const reducedQuiz = {
    ...liveQuiz,
    confusionSummary: aggregateFeedbacks(liveQuiz.confusionFeedbacks),
  }

  return reducedQuiz
}

export async function getControlLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id,
      status: DB.PublicationStatus.PUBLISHED,
      ...liveQuizCourseVisibilityFilter,
    },
    include: {
      activeBlock: true,
      course: true,
      blocks: {
        include: {
          elements: {
            orderBy: {
              order: 'asc',
            },
          },
        },
        orderBy: {
          order: 'asc',
        },
      },
    },
  })

  if (!quiz) {
    return null
  }

  const blockParticipants = await getBlockParticipants({
    quizId: id,
    blocks: quiz.blocks,
    activeBlockId: quiz.activeBlockId,
    redis: quiz.isAssessmentEnabled ? ctx.redisAssessmentExec : ctx.redisExec,
  })

  return {
    ...quiz,
    blocks: quiz.blocks.map((block) => ({
      ...block,
      numOfParticipants: blockParticipants[block.id],
    })),
  }
}

export async function getShortnameQuizzes(
  { shortname }: { shortname: string },
  ctx: Context
) {
  const user = await ctx.prisma.user.findUnique({
    where: { shortname: shortname.trim() },
    include: {
      objects: {
        where: {
          // the shared object must be a live quiz that is published and accessible
          liveQuizId: { not: null },
          liveQuiz: {
            status: DB.PublicationStatus.PUBLISHED,
            accessMode: DB.AccessMode.PUBLIC,
            ...liveQuizCourseVisibilityFilter,
          },
          // only users with at least execution permissions can execute a live quiz
          permissionLevel: {
            in: [
              DB.PermissionLevel.OWNER,
              DB.PermissionLevel.ADMIN,
              DB.PermissionLevel.WRITE,
              DB.PermissionLevel.EXECUTE,
            ],
          },
        },
        include: { liveQuiz: { include: { course: true } } },
      },
    },
  })

  return (
    user?.objects.flatMap((obj) =>
      obj.liveQuiz
        ? {
            ...obj.liveQuiz,
            isPinProtected: !!obj.liveQuiz.pinCode,
          }
        : []
    ) ?? []
  )
}

export async function getUnassignedLiveQuizzes(ctx: ContextWithUser) {
  const user = await ctx.prisma.user.findUnique({
    where: {
      id: ctx.user.sub,
    },
    include: {
      liveQuizzes: {
        where: {
          courseId: null,
          status: {
            in: [
              DB.PublicationStatus.PUBLISHED,
              DB.PublicationStatus.SCHEDULED,
              DB.PublicationStatus.DRAFT,
            ],
          },
        },
        orderBy: [{ startedAt: 'desc' }, { createdAt: 'desc' }],
      },
    },
  })

  return user?.liveQuizzes ?? []
}
// #endregion

// ------ LIVE QUIZ EXECUTION (LECTURER) ------
// #region
export async function startLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  try {
    const quiz = await ctx.prisma.liveQuiz.findFirst({
      where: {
        id,
        status: {
          in: [
            DB.PublicationStatus.DRAFT,
            DB.PublicationStatus.SCHEDULED,
            DB.PublicationStatus.PUBLISHED,
          ],
        },
      },
      include: { blocks: { orderBy: { id: 'asc' } } },
    })

    // if there is no live quiz matching the current user and quiz id, exit early
    if (!quiz) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: id,
        actionType: 'ASSESSMENT_START',
        reasonCode: 'ASSESSMENT_NOT_FOUND_OR_INVALID_STATE',
        requiredPermission: 'EXECUTE',
      })
      return null
    }

    if (quiz.isAssessmentEnabled) {
      try {
        const readiness = await assessmentAuditReadiness({
          client: ctx.prisma,
          liveQuizId: quiz.id,
        })
        if (readiness === 'UNCOVERED') {
          ctx.log.warn(
            {
              event: 'live_quiz.audit.coverage.uncovered',
              liveQuizId: quiz.id,
            },
            'Starting selected assessment without audit coverage'
          )
        }
      } catch {
        ctx.log.warn(
          {
            event: 'live_quiz.audit.readiness.unavailable',
            liveQuizId: quiz.id,
          },
          'Assessment audit readiness unavailable'
        )
      }
    }

    // depending on the quiz assessment setting, select the corresponding redis instance
    const redis = quiz.isAssessmentEnabled
      ? ctx.redisAssessmentExec
      : ctx.redisExec

    switch (quiz.status) {
      case DB.PublicationStatus.PUBLISHED:
        return quiz

      case DB.PublicationStatus.DRAFT:
      case DB.PublicationStatus.SCHEDULED: {
        try {
          const pipeline = redis.pipeline()
          pipeline.hmset(`lq:${quiz.id}:meta`, {
            namespace: quiz.namespace,
            startedAt: Number(new Date()),
            isGamificationEnabled: quiz.isGamificationEnabled,
            isAssessmentEnabled: quiz.isAssessmentEnabled,
          })

          await pipeline.exec()
        } catch (error) {
          ctx.log.warn(
            {
              event: 'live-quiz.cache.cleanup.failed',
              liveQuizId: quiz.id,
              errorType: error instanceof Error ? error.name : 'unknown',
            },
            'Live quiz cache cleanup failed'
          )
        }

        // remove the scheduled hatchet publication task, if it exists
        if (quiz.scheduledPublicationTaskId) {
          try {
            await ctx.hatchet.scheduled.delete(quiz.scheduledPublicationTaskId)
          } catch (error) {
            ctx.log.warn(
              {
                event: 'hatchet.schedule.delete_failed',
                task: 'live-quiz-publish',
                liveQuizId: id,
                errorType: error instanceof Error ? error.name : 'unknown',
              },
              'Hatchet scheduled task deletion failed'
            )
          }
        }

        // generate a random pin code
        const startedAt = new Date()
        const startedLiveQuiz = quiz.isAssessmentEnabled
          ? await runInAuditTransaction(
              ctx.prisma,
              async (tx, auditTx) => {
                const started = await tx.liveQuiz.update({
                  where: { id },
                  data: {
                    status: DB.PublicationStatus.PUBLISHED,
                    startedAt,
                    scheduledPublicationTaskId: null,
                  },
                })
                await emitCoveredAssessmentAuditEvents({
                  tx,
                  auditTx,
                  liveQuizId: id,
                  courseId: started.courseId,
                  operation: assessmentAuditUserOperation({
                    userId: ctx.user.sub,
                    requiredPermission: 'EXECUTE',
                    occurredAt: startedAt,
                  }),
                  drafts: [
                    assessmentLifecycleDraft({
                      eventType: 'ASSESSMENT_STARTED',
                      producerOperationId: `assessment:${id}:start:${startedAt.toISOString()}`,
                      fromState:
                        quiz.status === DB.PublicationStatus.SCHEDULED
                          ? 'SCHEDULED'
                          : 'DRAFT',
                      toState: 'RUNNING',
                      reasonCode: 'LECTURER_STARTED_ASSESSMENT',
                    }),
                    assessmentSessionDraft({
                      eventType: 'ASSESSMENT_SESSION_STARTED',
                      producerOperationId: `assessment:${id}:session-start:${startedAt.toISOString()}`,
                      sessionId: id,
                      transition: 'STARTED',
                      reasonCode: 'LECTURER_STARTED_ASSESSMENT',
                    }),
                  ],
                })
                return started
              },
              { timeout: 60000 }
            )
          : await ctx.prisma.liveQuiz.update({
              where: { id },
              data: {
                status: DB.PublicationStatus.PUBLISHED,
                startedAt,
                scheduledPublicationTaskId: null,
              },
            })

        await sendTeamsNotification({
          scope: 'graphql/startLiveQuiz',
          text: `START Live quiz ${quiz.name} with id ${quiz.id}.`,
        })

        return startedLiveQuiz
      }
    }
  } catch (error) {
    await sendTeamsNotification({
      scope: 'graphql/startLiveQuiz',
      text: `ERROR - failed to start live quiz ${id} (${error instanceof Error ? error.name : 'unknown'})`,
    })
    throw error
  }
}

export async function scheduleLiveQuiz(
  { id, availableFrom }: { id: string; availableFrom?: Date | null },
  ctx: ContextWithUser
) {
  // if the live quiz starts in the future, change its status to scheduled, otherwise publish it
  if (availableFrom && dayjs(availableFrom).isAfter(dayjs())) {
    // only draft or already scheduled quizzes can be (re)scheduled; checked
    // before the publication task is created so a running or ended quiz is
    // never republished
    const schedulableQuiz = await ctx.prisma.liveQuiz.findFirst({
      where: {
        id,
        isDeleted: false,
        status: {
          in: [DB.PublicationStatus.DRAFT, DB.PublicationStatus.SCHEDULED],
        },
      },
      select: { id: true },
    })
    if (!schedulableQuiz) return null

    try {
      // schedule the task to publish the live quiz
      const scheduledTask = await ctx.tasks.publishScheduledLiveQuiz.schedule(
        availableFrom,
        {
          liveQuizId: id,
          initiatedByUserId: ctx.user.sub,
          loggingContext: ctx.requestContext,
        }
      )
      const taskId = scheduledTask.metadata.id

      // change the status of the live quiz to scheduled
      const schedulableWhere = {
        id,
        isDeleted: false,
        status: {
          in: [DB.PublicationStatus.DRAFT, DB.PublicationStatus.SCHEDULED],
        },
      }
      const assessmentMode = await ctx.prisma.liveQuiz.findUnique({
        where: { id, isDeleted: false },
        select: { isAssessmentEnabled: true },
      })
      const scheduledAt = new Date()
      const updatedQuiz = assessmentMode?.isAssessmentEnabled
        ? await runInAuditTransaction(
            ctx.prisma,
            async (tx, auditTx) => {
              const before = await loadAssessmentAuditSnapshot(tx, id)
              const updated = await tx.liveQuiz.update({
                where: schedulableWhere,
                data: {
                  availableFrom,
                  status: DB.PublicationStatus.SCHEDULED,
                  scheduledPublicationTaskId: taskId,
                },
              })
              const after = await loadAssessmentAuditSnapshot(tx, id)
              if (before !== null && after !== null) {
                await emitCoveredAssessmentAuditEvents({
                  tx,
                  auditTx,
                  liveQuizId: id,
                  courseId: updated.courseId,
                  operation: assessmentAuditUserOperation({
                    userId: ctx.user.sub,
                    requiredPermission: 'EXECUTE',
                    occurredAt: scheduledAt,
                  }),
                  drafts: buildAssessmentMutationAuditDrafts({
                    before,
                    after,
                    producerOperationId: `assessment:${id}:schedule:${scheduledAt.toISOString()}`,
                  }),
                })
              }
              return updated
            },
            { timeout: 60000 }
          )
        : await ctx.prisma.liveQuiz.update({
            where: schedulableWhere,
            data: {
              availableFrom,
              status: DB.PublicationStatus.SCHEDULED,
              scheduledPublicationTaskId: taskId,
            },
          })

      ctx.emitter.emit('invalidate', { typename: 'LiveQuiz', id })
      return updatedQuiz
    } catch (error) {
      ctx.log.error(
        {
          event: 'hatchet.schedule.failed',
          task: 'live-quiz-publish',
          liveQuizId: id,
          errorType: error instanceof Error ? error.name : 'unknown',
        },
        'Hatchet task scheduling failed'
      )
      return null
    }
  } else {
    const startedLiveQuiz = await startLiveQuiz({ id }, ctx)
    return startedLiveQuiz
  }
}

export async function unpublishLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id, status: DB.PublicationStatus.SCHEDULED },
  })

  if (!liveQuiz) {
    const assessmentState = await ctx.prisma.liveQuiz.findUnique({
      where: { id },
      select: { isAssessmentEnabled: true, status: true },
    })
    if (assessmentState?.isAssessmentEnabled) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: id,
        actionType: 'ASSESSMENT_UNPUBLISH',
        reasonCode: 'ASSESSMENT_NOT_SCHEDULED',
        requiredPermission: 'EXECUTE',
      })
    }
    return null
  }

  // remove the scheduled hatchet publication task, if it exists
  if (liveQuiz.scheduledPublicationTaskId) {
    try {
      await ctx.hatchet.scheduled.delete(liveQuiz.scheduledPublicationTaskId)
    } catch (error) {
      ctx.log.warn(
        {
          event: 'hatchet.schedule.delete_failed',
          task: 'live-quiz-publish',
          liveQuizId: id,
          errorType: error instanceof Error ? error.name : 'unknown',
        },
        'Hatchet scheduled task deletion failed'
      )
    }
  }

  // reset the status of the live quiz to draft and remove the availableFrom date
  const unpublishedAt = new Date()
  const updatedLiveQuiz = liveQuiz.isAssessmentEnabled
    ? await runInAuditTransaction(
        ctx.prisma,
        async (tx, auditTx) => {
          const before = await loadAssessmentAuditSnapshot(tx, id)
          const updated = await tx.liveQuiz.update({
            where: { id, status: DB.PublicationStatus.SCHEDULED },
            data: {
              availableFrom: null,
              status: DB.PublicationStatus.DRAFT,
              scheduledPublicationTaskId: null,
            },
          })
          const after = await loadAssessmentAuditSnapshot(tx, id)
          if (before !== null && after !== null) {
            await emitCoveredAssessmentAuditEvents({
              tx,
              auditTx,
              liveQuizId: id,
              courseId: updated.courseId,
              operation: assessmentAuditUserOperation({
                userId: ctx.user.sub,
                requiredPermission: 'EXECUTE',
                occurredAt: unpublishedAt,
              }),
              drafts: buildAssessmentMutationAuditDrafts({
                before,
                after,
                producerOperationId: `assessment:${id}:unpublish:${unpublishedAt.toISOString()}`,
              }),
            })
          }
          return updated
        },
        { timeout: 60000 }
      )
    : await ctx.prisma.liveQuiz.update({
        where: { id, status: DB.PublicationStatus.SCHEDULED },
        data: {
          availableFrom: null,
          status: DB.PublicationStatus.DRAFT,
          scheduledPublicationTaskId: null,
        },
      })

  ctx.emitter.emit('invalidate', { typename: 'LiveQuiz', id })
  return updatedLiveQuiz
}

// Number of participants per block: closed blocks from the persisted instance
// results, the active block from the response cache (minimum over instances).
async function getBlockParticipants({
  quizId,
  blocks,
  activeBlockId,
  redis,
}: {
  quizId: string
  blocks: (DB.ElementBlock & { elements: DB.ElementInstance[] })[]
  activeBlockId: number | null
  redis: Redis
}) {
  const blockParticipants = blocks.reduce<Record<number, number>>(
    (acc, block) => {
      acc[block.id] = block.elements.reduce(
        (instanceAcc, instance) =>
          min(
            instanceAcc,
            instance.results.total + instance.anonymousResults.total
          ),
        100000
      )
      return acc
    },
    {}
  )

  const activeBlock = blocks.find((block) => block.id === activeBlockId)
  if (activeBlock) {
    const redisMulti = redis.pipeline()
    activeBlock.elements.forEach((instance) => {
      redisMulti.hgetall(`lq:${quizId}:i:${instance.id}:results`)
    })
    const cacheContent = (await redisMulti.exec()) as
      | [
          Error | null,
          { participants: string }, // TODO: extend type with more content of cache (as needed)
        ][]
      | null

    // missing or expired cache entries parse to NaN; ignore them so the
    // persisted counts apply instead of an invalid Int
    const cachedCounts = (cacheContent ?? [])
      .map(([_, result]) => parseInt(result?.participants, 10))
      .filter((val) => Number.isFinite(val))
    if (cachedCounts.length > 0) {
      blockParticipants[activeBlock.id] = cachedCounts.reduce(
        (acc, val) => min(acc, val),
        100000
      )
    }
    blockParticipants[activeBlock.id] ??= 0
  }

  return blockParticipants
}

// Controller feedback: Q&A moderation and recent audience signals, without
// the blocks and results the cockpit loads.
export async function getControlLiveQuizFeedbacks(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const now = new Date()
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id,
      status: DB.PublicationStatus.PUBLISHED,
      isDeleted: false,
      ...liveQuizCourseVisibilityFilter,
    },
    include: {
      confusionFeedbacks: {
        where: {
          createdAt: {
            gt: new Date(now.getTime() - 1000 * 60 * 10),
            lt: now,
          },
        },
      },
      feedbacks: {
        include: { responses: { orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'desc' },
      },
    },
  })

  if (!liveQuiz) return null

  return {
    ...liveQuiz,
    confusionSummary: aggregateFeedbacks(liveQuiz.confusionFeedbacks),
  }
}

export async function getCockpitQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id,
      status: DB.PublicationStatus.PUBLISHED,
      ...liveQuizCourseVisibilityFilter,
    },
    include: {
      activeBlock: { include: { elements: { orderBy: { order: 'asc' } } } },
      blocks: {
        orderBy: { order: 'asc' },
        include: { elements: { orderBy: { order: 'asc' } } },
      },
      course: true,
      confusionFeedbacks: true,
      feedbacks: { include: { responses: true } },
    },
  })

  if (!liveQuiz) {
    return null
  }

  // depending on the quiz assessment setting, select the corresponding redis instance
  const redis = liveQuiz.isAssessmentEnabled
    ? ctx.redisAssessmentExec
    : ctx.redisExec

  // number of participants per block (live from the cache for the active block)
  const blockParticipants = await getBlockParticipants({
    quizId: id,
    blocks: liveQuiz.blocks,
    activeBlockId: liveQuiz.activeBlockId,
    redis,
  })

  // recude live quiz to only contain what is required for the lecturer cockpit
  const reducedQuiz = {
    ...liveQuiz,
    activeBlock: liveQuiz.activeBlock,
    blocks: liveQuiz.blocks.map((block) => {
      return {
        ...block,
        numOfParticipants: blockParticipants[block.id],
        elements: block.elements.map((instance) => {
          const elementData = instance.elementData
          if (
            !elementData ||
            typeof elementData !== 'object' ||
            Array.isArray(elementData)
          ) {
            return instance
          } else {
            return {
              ...instance,
              elementData: {
                ...elementData,
                options: null,
              },
            }
          }
        }),
      }
    }),
    confusionSummary: aggregateFeedbacks(liveQuiz.confusionFeedbacks),
  }

  return reducedQuiz
}

export async function activateLiveQuizBlock(
  { quizId, blockId }: { quizId: string; blockId: number },
  ctx: ContextWithUser
) {
  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id: quizId },
    include: { blocks: { orderBy: { id: 'asc' } } },
  })

  if (!quiz || quiz.status !== DB.PublicationStatus.PUBLISHED) {
    await recordRejectedAssessmentAction(ctx, {
      liveQuizId: quizId,
      actionType: 'ASSESSMENT_BLOCK_ACTIVATE',
      reasonCode: 'ASSESSMENT_NOT_FOUND_OR_INVALID_STATE',
      requiredPermission: 'EXECUTE',
      targetType: 'BLOCK',
      targetId: String(blockId),
    })
    return null
  }

  const newBlock = quiz.blocks.find((block) => block.id === blockId)

  // if the block is not from the current quiz or it is already active, return early
  if (!newBlock || quiz.activeBlockId === blockId) {
    if (quiz.isAssessmentEnabled) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: quizId,
        actionType: 'ASSESSMENT_BLOCK_ACTIVATE',
        reasonCode: !newBlock
          ? 'ASSESSMENT_BLOCK_NOT_FOUND'
          : 'ASSESSMENT_BLOCK_ALREADY_ACTIVE',
        requiredPermission: 'EXECUTE',
        targetType: 'BLOCK',
        targetId: String(blockId),
      })
    }
    return quiz
  }

  if (quiz.isSecretVote) {
    const rejection = await prepareSecretVoteBlock({
      quiz,
      block: newBlock,
      prisma: ctx.prisma,
      redis: ctx.redisAssessmentExec,
    })
    if (rejection) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: quizId,
        actionType: 'ASSESSMENT_BLOCK_ACTIVATE',
        reasonCode: rejection,
        requiredPermission: 'EXECUTE',
        targetType: 'BLOCK',
        targetId: String(blockId),
      })
      return null
    }
  }

  // set the new block to active
  const activatedAt = new Date()
  const updateBlock = async (prisma: PrismaTransactionClient) =>
    prisma.liveQuiz.update({
      where: {
        id: quizId,
        status: DB.PublicationStatus.PUBLISHED,
        activeBlockId: null,
      },
      data: {
        activeBlock: { connect: { id: blockId } },
        blocks: {
          update: {
            where: { id: blockId },
            data: {
              status: DB.ElementBlockStatus.ACTIVE,
              startedAt: activatedAt,
              expiresAt: newBlock.timeLimit
                ? dayjs(activatedAt).add(newBlock.timeLimit, 'seconds').toDate()
                : undefined,
            },
          },
        },
      },
      include: {
        activeBlock: { include: { elements: { orderBy: { order: 'asc' } } } },
        blocks: {
          include: { elements: { orderBy: { order: 'asc' } } },
          orderBy: { order: 'asc' },
        },
      },
    })
  const updatedQuiz = quiz.isAssessmentEnabled
    ? await runInAuditTransaction(
        ctx.prisma,
        async (tx, auditTx) => {
          const before = await loadAssessmentAuditSnapshot(tx, quizId)
          const updated = await updateBlock(tx)
          const after = await loadAssessmentAuditSnapshot(tx, quizId)
          if (before !== null && after !== null) {
            const resumedAfterCompletedBlock =
              quiz.activeBlockId === null &&
              quiz.blocks.some(
                (block) => block.status === DB.ElementBlockStatus.EXECUTED
              )
            const mutationDrafts = buildAssessmentMutationAuditDrafts({
              before,
              after,
              producerOperationId: `assessment:${quizId}:block:${blockId}:activate:${activatedAt.toISOString()}`,
            })
            if (resumedAfterCompletedBlock) {
              mutationDrafts.push(
                assessmentLifecycleDraft({
                  eventType: 'ASSESSMENT_RESUMED',
                  producerOperationId: `assessment:${quizId}:resume:${activatedAt.toISOString()}`,
                  fromState: 'PAUSED',
                  toState: 'RUNNING',
                  reasonCode: 'LECTURER_RESUMED_ASSESSMENT',
                }),
                assessmentSessionDraft({
                  eventType: 'ASSESSMENT_SESSION_RESUMED',
                  producerOperationId: `assessment:${quizId}:session-resume:${activatedAt.toISOString()}`,
                  sessionId: quizId,
                  transition: 'RESUMED',
                  reasonCode: 'LECTURER_RESUMED_ASSESSMENT',
                })
              )
            }
            await emitCoveredAssessmentAuditEvents({
              tx,
              auditTx,
              liveQuizId: quizId,
              courseId: updated.courseId,
              operation: assessmentAuditUserOperation({
                userId: ctx.user.sub,
                requiredPermission: 'EXECUTE',
                occurredAt: activatedAt,
              }),
              drafts: mutationDrafts,
            })
          }
          return updated
        },
        { timeout: 60000 }
      )
    : await updateBlock(ctx.prisma)

  if (updatedQuiz.activeBlock?.expiresAt) {
    scheduledJobs[blockId] = schedule.scheduleJob(
      dayjs(updatedQuiz.activeBlock.expiresAt).add(10, 'second').toDate(),
      async () => {
        await deactivateLiveQuizBlock({ quizId, blockId }, ctx, true)
        ctx.emitter.emit('invalidate', {
          typename: 'LiveQuiz',
          id: updatedQuiz.id,
        })
      }
    )
  }

  // update the quiz with an updated version through the corresponding subscription
  ctx.pubSub.publish('runningLiveQuizUpdated', {
    id: updatedQuiz.id,
    beforeFirstBlock: false,
    activeBlock: {
      ...updatedQuiz.activeBlock,
      elements: updatedQuiz.activeBlock!.elements
        ? await Promise.all(
            removeSolutionFromInstances({
              instances: updatedQuiz.activeBlock!.elements,
            }).map(async (instance) => {
              if (!quiz.isAssessmentEnabled) {
                return instance
              }

              // for assessment quizzes, add a correlation key to verify a student's submission
              const correlationKey = await signJWT(
                {
                  instanceId: instance.id,
                  execution: updatedQuiz.activeBlock!.execution,
                  liveQuizId: quiz.id,
                  // routes the submission to the secret-vote path (ADR 0058)
                  ...(quiz.isSecretVote ? { secret: true } : {}),
                  sub: '', // dummy sub, since this value is required
                },
                process.env.APP_SECRET as string,
                {
                  issuer: process.env.APP_ORIGIN_ASSESSMENT_API,
                  issuedAt: updatedQuiz.activeBlock?.startedAt ?? new Date(0),
                }
              )

              return { ...instance, correlationKey }
            })
          )
        : [],
    },
    // for future blocks, do not return the elements
    blocks: updatedQuiz.blocks.map((block) => ({
      ...block,
      elements:
        block.status === DB.ElementBlockStatus.EXECUTED
          ? removeSolutionFromInstances({ instances: block.elements })
          : [],
    })),
  })

  // initialize the cache for the new active block
  const redisMulti = updatedQuiz.isAssessmentEnabled
    ? ctx.redisAssessmentExec.pipeline()
    : ctx.redisExec.pipeline()

  updatedQuiz.activeBlock!.elements.forEach((instance) => {
    const elementData = instance.elementData

    const commonInfo = {
      namespace: updatedQuiz.namespace,
      startedAt: Number(new Date()),
      sessionBlockId: blockId,
      liveQuizId: updatedQuiz.id,
      courseId: updatedQuiz.courseId ?? '',
      type: elementData.type,
      basePoints: instance.options.basePoints,
      pointsMultiplier: instance.options.pointsMultiplier,
      defaultPoints: updatedQuiz.defaultPoints,
      defaultCorrectPoints: updatedQuiz.defaultCorrectPoints,
      maxBonusPoints: updatedQuiz.maxBonusPoints,
      timeToZeroBonus: updatedQuiz.timeToZeroBonus,
      blockExecution: updatedQuiz.activeBlock!.execution,
      blockStartedAt: Number(updatedQuiz.activeBlock!.startedAt),
    }

    switch (elementData.type) {
      case DB.ElementType.SC:
      case DB.ElementType.MC:
      case DB.ElementType.KPRIM: {
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:info`, {
          ...commonInfo,
          choiceCount: elementData.options.choices.length,
          solutions: elementData.options.hasSampleSolution
            ? JSON.stringify(
                elementData.options.choices
                  .map((choice, ix) => ({ ix, correct: choice.correct }))
                  .filter((choice) => choice.correct)
                  .map((choice) => choice.ix)
              )
            : undefined,
        })
        // secret-vote ballots are tallied in PostgreSQL by the finalisation,
        // never in the live result cache (ADR 0058)
        if (!updatedQuiz.isSecretVote) {
          redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:results`, {
            participants: 0,
            ...(instance.results as ElementResultsChoices).choices,
          })
        }

        break
      }

      case DB.ElementType.NUMERICAL: {
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:info`, {
          ...commonInfo,
          ...(elementData.options.restrictions &&
          Object.keys(elementData.options.restrictions).length > 0
            ? { restrictions: JSON.stringify(elementData.options.restrictions) }
            : {}),
          solutions:
            elementData.options.exactSolutions &&
            elementData.options.exactSolutions.length > 0
              ? JSON.stringify(elementData.options.exactSolutions)
              : elementData.options.solutionRanges
                ? JSON.stringify(elementData.options.solutionRanges)
                : undefined,
        })
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:results`, {
          participants: 0,
        })

        break
      }

      case DB.ElementType.FREE_TEXT: {
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:info`, {
          ...commonInfo,
          ...(elementData.options.restrictions &&
          Object.keys(elementData.options.restrictions).length > 0
            ? { restrictions: JSON.stringify(elementData.options.restrictions) }
            : {}),
          solutions: elementData.options.hasSampleSolution
            ? JSON.stringify(elementData.options.solutions)
            : undefined,
        })
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:results`, {
          participants: 0,
        })

        break
      }

      case DB.ElementType.SELECTION: {
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:info`, {
          ...commonInfo,
          solutions: JSON.stringify(
            elementData.options.answerCollectionSolutionIds
          ),
          numberOfInputs: elementData.options.numberOfInputs,
        })
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:results`, {
          participants: 0,
          ...(instance.results as ElementResultsSelection).selections,
        })

        break
      }

      case DB.ElementType.CASE_STUDY: {
        // convert solutions to object for faster access
        const validSolutions = elementData.options.cases.every(
          (caseItem) => caseItem.solutions
        )
        const solutions =
          elementData.options.hasSampleSolution && validSolutions
            ? elementData.options.cases.map((caseItem) => ({
                caseId: caseItem.id,
                itemSolutions: caseItem.solutions,
              }))
            : undefined

        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:info`, {
          ...commonInfo,
          solutions: solutions ? JSON.stringify(solutions) : undefined,
        })
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:results`, {
          participants: 0,
        })

        break
      }

      case DB.ElementType.CONTENT: {
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:info`, commonInfo)
        redisMulti.hmset(`lq:${quiz.id}:i:${instance.id}:results`, {
          participants: 0,
        })

        break
      }
    }
  })

  await redisMulti.exec()
  return updatedQuiz
}

export async function deactivateLiveQuizBlock(
  { quizId, blockId }: { quizId: string; blockId: number },
  ctx: ContextWithUser,
  isScheduled?: boolean
) {
  let isAssessmentEnabled = false
  let isSecretVote = false
  let secretVoteExecution: number | undefined
  try {
    const auditMode = await ctx.prisma.liveQuiz.findUnique({
      where: { id: quizId },
      select: {
        isAssessmentEnabled: true,
        isSecretVote: true,
        activeBlockId: true,
        activeBlock: {
          select: { execution: true, elements: { select: { id: true } } },
        },
      },
    })
    isAssessmentEnabled = auditMode?.isAssessmentEnabled ?? false
    isSecretVote = auditMode?.isSecretVote ?? false

    // stop accepting secret-vote ballots before the block is closed, so the
    // finalisation sees a complete round (ADR 0058)
    if (isSecretVote && auditMode?.activeBlockId === blockId) {
      secretVoteExecution = auditMode.activeBlock!.execution
      await markSecretVoteBlockClosed({
        liveQuizId: quizId,
        block: auditMode.activeBlock!,
        redis: ctx.redisAssessmentExec,
      })
    }
    const res = auditMode?.isAssessmentEnabled
      ? await runInAuditTransaction(
          ctx.prisma,
          async (tx, auditTx) => {
            const before = await loadAssessmentAuditSnapshot(tx, quizId)
            const result = await updateLiveQuizBlockResultsFromCache({
              quizId,
              blockId,
              prisma: ctx.prisma,
              redisExec: ctx.redisExec,
              redisAssessmentExec: ctx.redisAssessmentExec,
              updateResults: true,
              updateLeaderboards: true,
              closeBlock: true,
              transaction: (write) => write(tx),
            })
            if (result !== null && before !== null) {
              const after = await loadAssessmentAuditSnapshot(tx, quizId)
              if (after !== null) {
                const closedAt = after.blocks.find(
                  (block) => block.id === blockId
                )?.closedAt
                const mutationDrafts = buildAssessmentMutationAuditDrafts({
                  before,
                  after,
                  producerOperationId: `assessment:${quizId}:block:${blockId}:close:${closedAt?.toISOString() ?? new Date().toISOString()}`,
                })
                const pausedBeforeNextBlock = result.updatedQuiz.blocks.some(
                  (block) => block.status === DB.ElementBlockStatus.SCHEDULED
                )
                if (pausedBeforeNextBlock) {
                  mutationDrafts.push(
                    assessmentLifecycleDraft({
                      eventType: 'ASSESSMENT_PAUSED',
                      producerOperationId: `assessment:${quizId}:pause:${closedAt?.toISOString() ?? new Date().toISOString()}`,
                      fromState: 'RUNNING',
                      toState: 'PAUSED',
                      reasonCode: isScheduled
                        ? 'SYSTEM_CLOSED_ASSESSMENT_BLOCK'
                        : 'LECTURER_CLOSED_ASSESSMENT_BLOCK',
                    })
                  )
                }
                await emitCoveredAssessmentAuditEvents({
                  tx,
                  auditTx,
                  liveQuizId: quizId,
                  courseId: after.courseId,
                  operation: isScheduled
                    ? assessmentAuditSystemOperation({
                        initiatedByUserId: ctx.user.sub,
                      })
                    : assessmentAuditUserOperation({
                        userId: ctx.user.sub,
                        requiredPermission: 'EXECUTE',
                      }),
                  drafts: mutationDrafts,
                })
              }
            }
            return result
          },
          { timeout: 60000 }
        )
      : await updateLiveQuizBlockResultsFromCache({
          quizId,
          blockId,
          prisma: ctx.prisma,
          redisExec: ctx.redisExec,
          redisAssessmentExec: ctx.redisAssessmentExec,
          updateResults: true,
          updateLeaderboards: true, // always update the leaderboard when a block is closed
          closeBlock: true,
        })

    // if the update was not successful, return false
    if (!res) {
      if (isAssessmentEnabled) {
        await recordRejectedAssessmentAction(ctx, {
          liveQuizId: quizId,
          actionType: 'ASSESSMENT_BLOCK_CLOSE',
          reasonCode: 'ASSESSMENT_BLOCK_NOT_ACTIVE_OR_NOT_FOUND',
          requiredPermission: isScheduled ? 'SYSTEM' : 'EXECUTE',
          targetType: 'BLOCK',
          targetId: String(blockId),
        })
      }
      return false
    }

    const updatedQuiz = res.updatedQuiz
    const activeInstanceIds = res.activeInstanceIds
    isAssessmentEnabled = updatedQuiz.isAssessmentEnabled

    // update the running live quiz with the updated block information
    ctx.pubSub.publish('runningLiveQuizUpdated', {
      id: updatedQuiz.id,
      beforeFirstBlock: false,
      activeBlock: null,
      // for future blocks, do not return the elements
      blocks: updatedQuiz.blocks.map((block) => ({
        ...block,
        elements:
          block.status === DB.ElementBlockStatus.EXECUTED
            ? removeSolutionFromInstances({ instances: block.elements })
            : [],
      })),
    })

    ctx.emitter.emit('invalidate', {
      typename: 'LiveQuiz',
      id: updatedQuiz.id,
    })

    if (!isScheduled && scheduledJobs[blockId]) {
      await scheduledJobs[blockId].cancel()
      delete scheduledJobs[blockId]
    }

    // add the closure timestamp of the block to the instance info in the redis cache
    const updatedBlock = updatedQuiz.blocks.find(
      (block) => block.id === blockId
    )
    if (updatedBlock && updatedBlock.closedAt) {
      // select the correct redis cache for the live quiz depending on the assessment flag
      const redis = updatedQuiz.isAssessmentEnabled
        ? ctx.redisAssessmentExec.pipeline()
        : ctx.redisExec.pipeline()

      // add the blockClosedAt timestamp to the instance info cache
      for (const instanceId of activeInstanceIds) {
        redis.hset(
          `lq:${updatedQuiz.id}:i:${instanceId}:info`,
          'blockClosedAt',
          Number(updatedBlock.closedAt)
        )
      }
      await redis.exec()
    }
  } catch (error: unknown) {
    await sendTeamsNotification({
      scope: 'graphql/deactivateLiveQuizBlock',
      text: `ERROR - failed to deactivate block ${blockId} in live quiz ${quizId} (${error instanceof Error ? error.name : 'unknown'})`,
    })

    throw error
  }

  try {
    // schedule another aggregation event through hatchet that runs 5 minutes after block closure
    // -> heuristic: by then, all submissions should have been processed and the aggregated results on the instance should be final
    // secret-vote rounds have no responses to aggregate; their results are
    // written by the secret-vote finalisation only (ADR 0058)
    if (isAssessmentEnabled && !isSecretVote) {
      await ctx.tasks.aggregateLiveQuizBlockResultsAssessment.schedule(
        dayjs().add(5, 'minute').toDate(),
        {
          liveQuizId: quizId,
          blockId,
          loggingContext: ctx.requestContext,
        }
      )
    } else if (isSecretVote && secretVoteExecution !== undefined) {
      await scheduleSecretVoteFinalisation({
        quizId,
        blockId,
        execution: secretVoteExecution,
        ctx,
      })
    } else if (!isAssessmentEnabled) {
      await ctx.tasks.aggregateLiveQuizBlockResultsStandard.schedule(
        dayjs().add(5, 'minute').toDate(),
        {
          liveQuizId: quizId,
          blockId,
          loggingContext: ctx.requestContext,
        }
      )
    }
  } catch (error) {
    ctx.log.warn(
      {
        event: 'hatchet.schedule.failed',
        task: 'live-quiz-aggregate',
        liveQuizId: quizId,
        blockId,
        errorType: error instanceof Error ? error.name : 'unknown',
      },
      'Hatchet task scheduling failed'
    )
  }

  return true
}

// The finalisation is the only path that produces a secret-vote result
// (ADR 0058), so scheduling is retried and a lasting failure alerts the
// operators, who recover with src/scripts/finaliseSecretVotes.ts.
async function scheduleSecretVoteFinalisation({
  quizId,
  blockId,
  execution,
  ctx,
}: {
  quizId: string
  blockId: number
  execution: number
  ctx: Context
}) {
  const attempts = 3
  for (let attempt = 1; ; attempt++) {
    try {
      await ctx.tasks.finaliseSecretVoteBlock.schedule(
        dayjs().add(SECRET_VOTE_FINALISATION_DELAY_SECONDS, 'second').toDate(),
        {
          liveQuizId: quizId,
          blockId,
          execution,
          loggingContext: ctx.requestContext,
        }
      )
      return
    } catch (error) {
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
        continue
      }
      ctx.log.error(
        {
          event: 'hatchet.schedule.failed',
          task: 'finalise-secret-vote-block',
          liveQuizId: quizId,
          blockId,
          errorType: error instanceof Error ? error.name : 'unknown',
        },
        'Secret-vote finalisation could not be scheduled'
      )
      await sendTeamsNotification({
        scope: 'graphql/deactivateLiveQuizBlock',
        text: `ERROR - secret-vote finalisation of block ${blockId} in live quiz ${quizId} could not be scheduled; run finaliseSecretVotes.ts`,
      }).catch(() => {})
      return
    }
  }
}

async function removeCacheEntriesBlock({
  liveQuizId,
  blockId,
  block,
  isLastBlock,
  redis,
}: {
  liveQuizId: string
  blockId: number
  block: DB.ElementBlock & { elements: DB.ElementInstance[] }
  isLastBlock: boolean
  redis: Redis
}) {
  if (isLastBlock) {
    // if the last block was closed, clean up the entire cache for this live quiz
    // the projected-evaluation display settings keep their own (longer)
    // retention, so the embed still looks the same days after the session
    const keys = (await redis.keys(`lq:${liveQuizId}:*`)).filter(
      (key) => key !== `lq:${liveQuizId}:display`
    )
    if (keys.length > 0) {
      const pipe = redis.pipeline()
      for (const key of keys) {
        // set an expiration time of 1 day to all hash sets of the live quiz
        pipe.expire(key, 60 * 60 * 24)
      }
      await pipe.exec()
    }
  } else {
    // only remove information from the cache that is specific to the closed block and the instances therein
    const instanceIds = block.elements.map((instance) => instance.id)
    const instanceKeysNested = await Promise.all(
      instanceIds.map(
        async (id) => await redis.keys(`lq:${liveQuizId}:i:${id}:*`)
      )
    )
    const instanceKeys = instanceKeysNested.flat()
    const blockKeys = await redis.keys(`lq:${liveQuizId}:b:${blockId}:*`)
    const keys = [...instanceKeys, ...blockKeys]

    if (keys.length > 0) {
      const pipe = redis.pipeline()
      for (const key of keys) {
        // set an expiration time of 1 day to all hash sets of the live quiz
        pipe.expire(key, 60 * 60 * 24)
      }
      await pipe.exec()
    }
  }
}

function aggregateLiveQuizResponses({
  responses,
  elementData,
}: {
  responses: DB.LiveQuizResponse[]
  elementData: ElementData
}): ElementInstanceResults {
  switch (elementData.type) {
    case DB.ElementType.SC:
    case DB.ElementType.MC:
    case DB.ElementType.KPRIM: {
      const initialResults = getInitialInstanceResults(
        elementData
      ) as ElementResultsChoices
      return responses.reduce<ElementResultsChoices>((acc, submission) => {
        if (!submission.response || !('choices' in submission.response))
          return acc

        acc.total += 1
        submission.response.choices.forEach((choice) => {
          if (choice.selected && choice.ix in acc.choices) {
            acc.choices[choice.ix] = (acc.choices[choice.ix] ?? 0) + 1
          }
        })

        return acc
      }, initialResults)
    }
    case DB.ElementType.NUMERICAL: {
      const initialResults = getInitialInstanceResults(
        elementData
      ) as ElementResultsOpen

      return responses.reduce<ElementResultsOpen>((acc, submission) => {
        if (!submission.response || !('value' in submission.response))
          return acc

        const cleanResponseValue = parseFloat(String(submission.response.value))
        if (!isNaN(cleanResponseValue)) {
          const MD5 = createHash('md5')
          MD5.update(String(cleanResponseValue))
          const responseHash = MD5.digest('hex')
          if (responseHash in acc.responses) {
            acc.responses[responseHash]!.count += 1
          } else {
            acc.responses[responseHash] = {
              value: String(cleanResponseValue),
              count: 1,
              correct: elementData.options.hasSampleSolution
                ? submission.correctness === DB.ResponseCorrectness.CORRECT
                : undefined,
            }
          }

          acc.total += 1
        }

        return acc
      }, initialResults)
    }
    case DB.ElementType.FREE_TEXT: {
      const initialResults = getInitialInstanceResults(
        elementData
      ) as ElementResultsOpen

      return responses.reduce<ElementResultsOpen>((acc, submission) => {
        if (!submission.response || !('value' in submission.response))
          return acc

        const cleanResponseValue = submission.response.value.trim()
        if (cleanResponseValue.length > 0) {
          const MD5 = createHash('md5')
          MD5.update(cleanResponseValue)
          const responseHash = MD5.digest('hex')
          if (responseHash in acc.responses) {
            acc.responses[responseHash]!.count += 1
          } else {
            acc.responses[responseHash] = {
              value: cleanResponseValue,
              count: 1,
              correct: elementData.options.hasSampleSolution
                ? submission.correctness === DB.ResponseCorrectness.CORRECT
                : undefined,
            }
          }

          acc.total += 1
        }

        return acc
      }, initialResults)
    }
    case DB.ElementType.SELECTION: {
      const initialResults = getInitialInstanceResults(
        elementData
      ) as ElementResultsSelection

      return responses.reduce<ElementResultsSelection>((acc, submission) => {
        if (!submission.response || !('selection' in submission.response))
          return acc

        submission.response.selection
          .filter((ix) => ix !== -1 && typeof ix !== 'undefined' && ix !== null)
          .forEach((ix) => {
            if (ix in acc.selections) {
              acc.selections[ix] = (acc.selections[ix] ?? 0) + 1
            }
          })

        acc.total += 1
        return acc
      }, initialResults)
    }
    case DB.ElementType.CASE_STUDY: {
      const initialResults = getInitialInstanceResults(
        elementData
      ) as ElementResultsCaseStudy

      return responses.reduce<ElementResultsCaseStudy>((acc, submission) => {
        if (!submission.response || !('assessment' in submission.response))
          return acc

        Object.entries(submission.response.assessment).forEach(
          ([caseId, itemResponses]) => {
            Object.entries(itemResponses).forEach(
              ([itemId, criterionResponses]) => {
                Object.entries(criterionResponses).forEach(
                  ([criterionId, criterionResponse]) => {
                    if (
                      criterionResponse === null ||
                      typeof criterionResponse !== 'number' ||
                      typeof acc.assessments[caseId]?.[itemId]?.[
                        criterionId
                      ] === 'undefined'
                    ) {
                      return
                    }

                    // compute the hash of the response
                    const MD5 = createHash('md5')
                    MD5.update(String(criterionResponse))
                    const responseHash = MD5.digest('hex')

                    // if the response already exists, increment the counter, otherwise create a new entry
                    if (
                      acc.assessments[caseId]![itemId]![criterionId]![
                        responseHash
                      ]
                    ) {
                      acc.assessments[caseId]![itemId]![criterionId]![
                        responseHash
                      ]!.count += 1
                    } else {
                      acc.assessments[caseId]![itemId]![criterionId]![
                        responseHash
                      ] = {
                        value: criterionResponse,
                        count: 1,
                      }
                    }
                  }
                )
              }
            )
          }
        )

        acc.total += 1
        return acc
      }, initialResults)
    }
    case DB.ElementType.CONTENT: {
      return { total: responses.length }
    }
    default:
      return { total: 0 }
  }
}

export async function endLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const quiz = await ctx.prisma.liveQuiz.findFirst({
    where: { id },
    include: {
      course: true,
      blocks: {
        include: { elements: { orderBy: { order: 'asc' } } },
        orderBy: { id: 'asc' },
      },
    },
  })

  // if there is no live quiz matching the current user and quiz id, exit early
  if (!quiz) {
    await recordRejectedAssessmentAction(ctx, {
      liveQuizId: id,
      actionType: 'ASSESSMENT_COMPLETE',
      reasonCode: 'ASSESSMENT_NOT_FOUND_OR_INVALID_STATE',
      requiredPermission: 'EXECUTE',
    })
    return null
  }

  if (quiz.status === DB.PublicationStatus.ENDED) {
    return quiz
  }
  if (
    quiz.status === DB.PublicationStatus.DRAFT ||
    quiz.status === DB.PublicationStatus.SCHEDULED
  ) {
    if (quiz.isAssessmentEnabled) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: id,
        actionType: 'ASSESSMENT_COMPLETE',
        reasonCode: 'ASSESSMENT_NOT_RUNNING',
        requiredPermission: 'EXECUTE',
      })
    }
    return null
  }

  // depending on the quiz assessment setting, select the corresponding redis instance
  const redis = quiz.isAssessmentEnabled
    ? ctx.redisAssessmentExec
    : ctx.redisExec

  // update course leaderboard and participant XP
  try {
    const finishedAt = new Date()
    const completeLiveQuiz = async (
      prisma: PrismaTransactionClient,
      auditTx?: AuditTransactionClient
    ) => {
      // Claim the terminal transition before awarding rewards. Block activation
      // guards the same row, so only one of those transitions can commit.
      const transition = await prisma.liveQuiz.updateMany({
        where: {
          id,
          status: DB.PublicationStatus.PUBLISHED,
          activeBlockId: null,
        },
        data: {
          status: DB.PublicationStatus.ENDED,
          finishedAt,
        },
      })
      if (transition.count === 0) {
        return prisma.liveQuiz.findFirst({
          where: { id, status: DB.PublicationStatus.ENDED },
        })
      }

      const quizLB = await redis.hgetall(`lq:${id}:lb`)
      const quizXP = await redis.hgetall(`lq:${id}:xp`)
      const participants: Record<string, any> = {}

      Object.entries(quizXP).forEach(([id, xp]) => {
        participants[id] = {
          xp: parseInt(xp),
        }
      })
      Object.entries(quizLB).forEach(([id, score]) => {
        participants[id] = {
          ...(participants[id] ?? {}),
          score: parseInt(score),
        }
      })

      // quizXP should always be around as soon as there are logged-in participants (check first)
      // quizLB only for live quizzes that are compatible with points collection (check second)
      if (Object.keys(participants).length > 0) {
        let existingParticipants: {
          id: string
          score?: number
          xp?: number
          hasParticipation?: boolean
        }[] = (
          await Promise.allSettled(
            Object.entries(participants).map(async ([id, { score, xp }]) => {
              const participant = await prisma.participant.findUnique({
                where: { id },
                include: {
                  // if the live quiz is part of a course, include the corresponding participations
                  // if the participant is not part of the relevant course, the joined array will be empty
                  participations: quiz.courseId
                    ? { where: { courseId: quiz.courseId } }
                    : undefined,
                },
              })

              if (!participant) return null

              return {
                id,
                score,
                xp,
                hasParticipation: participant.participations?.[0]?.isActive,
              }
            })
          )
        ).flatMap((result) => {
          if (result.status !== 'fulfilled' || !result.value) return []
          return [result.value]
        })

        // track the achievement ids, which should be awarded to the participants
        let newAchievements: Record<string, number> = {}

        // only award achievements, if the live quiz did contain questions with sample
        // solutions and at least three participants collected points
        const awardAchievements = quiz.blocks.some(
          (block) =>
            block.elements.some((instance) => {
              return instance.elementType !== DB.ElementType.CONTENT &&
                'hasSampleSolution' in instance.elementData.options
                ? (instance.elementData.options.hasSampleSolution ?? false)
                : false
            }) &&
            existingParticipants.filter(
              ({ score }) => typeof score !== 'undefined'
            ).length >= 3
        )

        // award achievements to the top 3 participants (and all others with equal scores)
        if (awardAchievements) {
          const topScores = existingParticipants
            .filter(({ score }) => typeof score !== 'undefined')
            .sort((a, b) => Number(b.score) - Number(a.score))
            .slice(0, 3)

          const firstRankAchievement = await prisma.achievement.findUnique({
            where: { id: FIRST_ACHIEVEMENT_ID },
          })
          const secondRankAchievement = await prisma.achievement.findUnique({
            where: { id: SECOND_ACHIEVEMENT_ID },
          })
          const thirdRankAchievement = await prisma.achievement.findUnique({
            where: { id: THIRD_ACHIEVEMENT_ID },
          })

          const goldScore = topScores[0]?.score
          const silverScore = topScores[1]?.score
          const bronzeScore = topScores[2]?.score

          // awarding logic (including point and xp updates):
          // award gold to every participant with gold score
          // award silver to every participant with silver score, if silver score != gold score
          // award bronze to every participant with bronze score, if bronze score != silver score
          existingParticipants = existingParticipants.map((participant) => {
            if (
              typeof participant.score === 'undefined' ||
              typeof participant.xp === 'undefined'
            ) {
              return participant
            }

            if (participant.score === goldScore) {
              participant.xp += firstRankAchievement!.rewardedXP ?? 0
              participant.score += firstRankAchievement!.rewardedPoints ?? 0
              newAchievements[participant.id] = firstRankAchievement!.id
            }
            if (
              participant.score === silverScore &&
              silverScore !== goldScore
            ) {
              participant.xp += secondRankAchievement!.rewardedXP ?? 0
              participant.score += secondRankAchievement!.rewardedPoints ?? 0
              newAchievements[participant.id] = secondRankAchievement!.id
            }
            if (
              participant.score === bronzeScore &&
              bronzeScore !== silverScore
            ) {
              participant.xp += thirdRankAchievement!.rewardedXP ?? 0
              participant.score += thirdRankAchievement!.rewardedPoints ?? 0
              newAchievements[participant.id] = thirdRankAchievement!.id
            }

            return participant
          })
        }

        // process XP updates
        for (const participant of existingParticipants) {
          if (typeof participant.xp !== 'undefined') {
            await prisma.participant.update({
              where: { id: participant.id },
              data: { xp: { increment: Number(participant.xp) } },
            })
          }
        }

        // remove any temporary leaderboard entries that have not been updated after their creation (with score 0)
        await prisma.temporaryLeaderboardEntry.deleteMany({
          where: {
            quizId: id,
            score: 0,
            createdAt: {
              equals: prisma.temporaryLeaderboardEntry.fields.updatedAt,
            },
          },
        })

        // if the live quiz is part of a gamified course, update the course leaderboard
        // with the accumulated points and award achievements
        if (quizLB && quiz.courseId) {
          for (const participant of existingParticipants) {
            if (
              quiz.course?.isGamificationEnabled && // verify that the course is gamified
              typeof participant.score !== 'undefined' &&
              participant.hasParticipation
            ) {
              // award points, if the student is a participant in the course
              await prisma.leaderboardEntry.upsert({
                where: {
                  type_participantId_courseId: {
                    type: DB.LeaderboardType.COURSE,
                    courseId: quiz.courseId,
                    participantId: participant.id,
                  },
                },
                include: {
                  participation: true,
                  participant: true,
                },
                create: {
                  type: DB.LeaderboardType.COURSE,
                  course: { connect: { id: quiz.courseId } },
                  participant: { connect: { id: participant.id } },
                  participation: {
                    connectOrCreate: {
                      where: {
                        courseId_participantId: {
                          courseId: quiz.courseId,
                          participantId: participant.id,
                        },
                      },
                      create: {
                        course: { connect: { id: quiz.courseId } },
                        participant: { connect: { id: participant.id } },
                      },
                    },
                  },
                  score: participant.score,
                },
                update: {
                  score: { increment: participant.score },
                },
              })
            }

            // update daily timeline entries
            if (
              typeof participant.xp !== 'undefined' ||
              (typeof participant.score !== 'undefined' &&
                participant.hasParticipation)
            ) {
              await upsertDailyTimelineEntry({
                prisma,
                participantId: participant.id,
                courseId: quiz.courseId,
                xpAwarded: participant.xp,
                pointsAwarded: participant.hasParticipation
                  ? participant.score
                  : undefined,
              })
            }

            // award achievements if participant has achieved high scores / ...
            if (typeof newAchievements[participant.id] !== 'undefined') {
              await prisma.participant.update({
                where: { id: participant.id },
                data: {
                  achievements: {
                    upsert: {
                      where: {
                        participantId_achievementId: {
                          participantId: participant.id,
                          achievementId: newAchievements[participant.id]!,
                        },
                      },
                      create: {
                        achievedAt: new Date(),
                        achievedCount: 1,
                        achievement: {
                          connect: { id: newAchievements[participant.id]! },
                        },
                      },
                      update: {
                        achievedCount: { increment: 1 },
                      },
                    },
                  },
                },
              })
            }
          }
        }
      }

      if (auditTx) {
        await emitCoveredAssessmentAuditEvents({
          tx: prisma,
          auditTx,
          liveQuizId: id,
          courseId: quiz.courseId,
          operation: assessmentAuditUserOperation({
            userId: ctx.user.sub,
            requiredPermission: 'EXECUTE',
            occurredAt: finishedAt,
          }),
          drafts: [
            assessmentLifecycleDraft({
              eventType: 'ASSESSMENT_COMPLETED',
              producerOperationId: `assessment:${id}:complete:${finishedAt.toISOString()}`,
              fromState: 'RUNNING',
              toState: 'COMPLETED',
              reasonCode: 'LECTURER_ENDED_ASSESSMENT',
            }),
            assessmentSessionDraft({
              eventType: 'ASSESSMENT_SESSION_ENDED',
              producerOperationId: `assessment:${id}:session-end:${finishedAt.toISOString()}`,
              sessionId: id,
              transition: 'ENDED',
              reasonCode: 'LECTURER_ENDED_ASSESSMENT',
            }),
          ],
        })
        await anchorCoveredAssessmentAuditScope({
          tx: prisma,
          liveQuizId: id,
          terminalState: 'COMPLETED',
          terminalAt: finishedAt,
        })
      }

      return prisma.liveQuiz.findUnique({ where: { id } })
    }
    const endedLiveQuiz = quiz.isAssessmentEnabled
      ? await runInAuditTransaction(
          ctx.prisma,
          (tx, auditTx) => completeLiveQuiz(tx, auditTx),
          { timeout: 60000 }
        )
      : await ctx.prisma.$transaction((tx) => completeLiveQuiz(tx))
    if (!endedLiveQuiz) return null

    await sendTeamsNotification({
      scope: 'graphql/endLiveQuiz',
      text: `END Live quiz ${quiz.name} with id ${quiz.id}.`,
    })

    return endedLiveQuiz
  } catch (error) {
    await sendTeamsNotification({
      scope: 'graphql/endLiveQuiz',
      text: `ERROR - failed to end live quiz ${quiz.name} with id ${quiz.id} (${error instanceof Error ? error.name : 'unknown'})`,
    })
    throw error
  }
}

export async function changeLiveQuizSettings(
  {
    id,
    isLiveQAEnabled,
    isConfusionFeedbackEnabled,
    isModerationEnabled,
  }: {
    id: string
    isLiveQAEnabled?: boolean | null
    isConfusionFeedbackEnabled?: boolean | null
    isModerationEnabled?: boolean | null
  },
  ctx: ContextWithUser
) {
  const assessmentMode = await ctx.prisma.liveQuiz.findUnique({
    where: { id },
    select: { isAssessmentEnabled: true },
  })

  // check if moderation is being diabled
  if (isModerationEnabled === false) {
    // fetch all unpublished feedbacks for the quiz
    const currentQuiz = await ctx.prisma.liveQuiz.findUnique({
      where: { id },
      include: {
        feedbacks: {
          where: { isPublished: false },
          include: { responses: true },
        },
      },
    })

    if (currentQuiz?.isModerationEnabled && currentQuiz.feedbacks.length > 0) {
      // auto-publish any unpublished feedbacks
      await ctx.prisma.feedback.updateMany({
        where: { liveQuizId: id, isPublished: false },
        data: { isPublished: true },
      })

      currentQuiz.feedbacks.forEach((feedback) => {
        ctx.pubSub.publish('feedbackAdded', feedback)
      })
    }
  }

  const settingsChangedAt = new Date()
  const quiz = assessmentMode?.isAssessmentEnabled
    ? await runInAuditTransaction(
        ctx.prisma,
        async (tx, auditTx) => {
          const before = await loadAssessmentAuditSnapshot(tx, id)
          const updated = await tx.liveQuiz.update({
            where: { id },
            data: {
              isLiveQAEnabled: isLiveQAEnabled ?? undefined,
              isConfusionFeedbackEnabled:
                isConfusionFeedbackEnabled ?? undefined,
              isModerationEnabled: isModerationEnabled ?? undefined,
            },
          })
          const after = await loadAssessmentAuditSnapshot(tx, id)
          if (before !== null && after !== null) {
            await emitCoveredAssessmentAuditEvents({
              tx,
              auditTx,
              liveQuizId: id,
              courseId: updated.courseId,
              operation: assessmentAuditUserOperation({
                userId: ctx.user.sub,
                requiredPermission: 'WRITE',
                occurredAt: settingsChangedAt,
              }),
              drafts: buildAssessmentMutationAuditDrafts({
                before,
                after,
                producerOperationId: `assessment:${id}:settings:${settingsChangedAt.toISOString()}`,
              }),
            })
          }
          return updated
        },
        { timeout: 60000 }
      )
    : await ctx.prisma.liveQuiz.update({
        where: { id },
        data: {
          isLiveQAEnabled: isLiveQAEnabled ?? undefined,
          isConfusionFeedbackEnabled: isConfusionFeedbackEnabled ?? undefined,
          isModerationEnabled: isModerationEnabled ?? undefined,
        },
      })

  ctx.pubSub.publish('liveQuizSettingsChanged', {
    liveQuizId: quiz.id,
    isLiveQAEnabled: quiz.isLiveQAEnabled,
    isConfusionFeedbackEnabled: quiz.isConfusionFeedbackEnabled,
  })

  ctx.emitter.emit('invalidate', { typename: 'LiveQuiz', id })

  return quiz
}

export async function changeLiveQuizName(
  { id, name, displayName }: { id: string; name: string; displayName: string },
  ctx: ContextWithUser
) {
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id },
  })

  if (!liveQuiz) return false

  // if both name and displayname remain unchanged, skip the update
  if (liveQuiz.name === name && liveQuiz.displayName === displayName) {
    return true
  }

  try {
    const nameChangedAt = new Date()
    if (liveQuiz.isAssessmentEnabled) {
      await runInAuditTransaction(
        ctx.prisma,
        async (tx, auditTx) => {
          const before = await loadAssessmentAuditSnapshot(tx, id)
          const updated = await tx.liveQuiz.update({
            where: { id },
            data: {
              name,
              displayName,
              reviewStatus:
                liveQuiz.reviewStatus === DB.ReviewStatus.REVIEWED
                  ? DB.ReviewStatus.MODIFIED_AFTER_REVIEW
                  : undefined,
            },
          })
          const after = await loadAssessmentAuditSnapshot(tx, id)
          if (before !== null && after !== null) {
            await emitCoveredAssessmentAuditEvents({
              tx,
              auditTx,
              liveQuizId: id,
              courseId: updated.courseId,
              operation: assessmentAuditUserOperation({
                userId: ctx.user.sub,
                requiredPermission: 'WRITE',
                occurredAt: nameChangedAt,
              }),
              drafts: buildAssessmentMutationAuditDrafts({
                before,
                after,
                producerOperationId: `assessment:${id}:name:${nameChangedAt.toISOString()}`,
              }),
            })
          }
        },
        { timeout: 60000 }
      )
    } else {
      await ctx.prisma.liveQuiz.update({
        where: { id },
        data: {
          name,
          displayName,
          reviewStatus:
            liveQuiz.reviewStatus === DB.ReviewStatus.REVIEWED
              ? DB.ReviewStatus.MODIFIED_AFTER_REVIEW
              : undefined,
        },
      })
    }

    ctx.emitter.emit('invalidate', { typename: 'LiveQuiz', id })
    return true
  } catch (error) {
    ctx.log.error(
      {
        event: 'live-quiz.rename.failed',
        liveQuizId: id,
        errorType: error instanceof Error ? error.name : 'unknown',
      },
      'Live quiz rename failed'
    )
    return false
  }
}

export async function getLiveQuizSummary(
  { quizId }: { quizId: string },
  ctx: ContextWithUser
) {
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id: quizId, ...liveQuizCourseVisibilityFilter },
    include: {
      _count: {
        select: {
          feedbacks: true,
          confusionFeedbacks: true,
          leaderboard: true,
          temporaryLeaderboard: true,
        },
      },
      blocks: { include: { elements: true } },
      activeBlock: { include: { elements: true } },
    },
  })

  if (!liveQuiz) return null

  // depending on the quiz assessment setting, select the corresponding redis instance
  const redis = liveQuiz.isAssessmentEnabled
    ? ctx.redisAssessmentExec
    : ctx.redisExec

  // get responses for completed blocks
  let storedResponses = liveQuiz.blocks.reduce((acc_b, block) => {
    acc_b += block.elements.reduce((acc_i, instance) => {
      acc_i += instance.results.total + instance.anonymousResults.total
      return acc_i
    }, 0)
    return acc_b
  }, 0)

  // get results for active blocks (an open secret-vote round has no cached
  // results, ADR 0058)
  if (liveQuiz.activeBlock && !liveQuiz.isSecretVote) {
    const cachedResults = await getCachedBlockResults({
      redisExec: redis,
      activeBlock: liveQuiz.activeBlock,
    })

    if (cachedResults) {
      const { instanceResults } = cachedResults

      const cachedResponses = liveQuiz.activeBlock.elements.reduce(
        (acc, instance) => {
          acc += instanceResults[instance.id]?.anonymousResults.total ?? 0
          return acc
        },
        0
      )

      storedResponses += cachedResponses
    }
  }

  return {
    numOfResponses: storedResponses,
    numOfFeedbacks: liveQuiz._count.feedbacks,
    numOfConfusionFeedbacks: liveQuiz._count.confusionFeedbacks,
    numOfLeaderboardEntries:
      liveQuiz._count.leaderboard + liveQuiz._count.temporaryLeaderboard,
  }
}

export async function cancelLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id },
    include: {
      activeBlock: true,
      blocks: { include: { elements: true, activeInLiveQuiz: true } },
      leaderboard: true,
    },
  })

  if (!quiz) {
    await recordRejectedAssessmentAction(ctx, {
      liveQuizId: id,
      actionType: 'ASSESSMENT_CANCEL',
      reasonCode: 'ASSESSMENT_NOT_FOUND_OR_INVALID_STATE',
      requiredPermission: 'EXECUTE',
    })
    return null
  }

  try {
    if (quiz.status !== DB.PublicationStatus.PUBLISHED) {
      if (quiz.isAssessmentEnabled) {
        await recordRejectedAssessmentAction(ctx, {
          liveQuizId: id,
          actionType: 'ASSESSMENT_CANCEL',
          reasonCode: 'ASSESSMENT_NOT_RUNNING',
          requiredPermission: 'EXECUTE',
        })
      }
      throw new Error('Live quiz is not running')
    }

    // if the quiz is an assessment quiz, it can only be aborted before the first block is activated
    if (
      quiz.isAssessmentEnabled &&
      (quiz.activeBlock ||
        quiz.blocks.some(
          (block) => block.status !== DB.ElementBlockStatus.SCHEDULED
        ))
    ) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: id,
        actionType: 'ASSESSMENT_CANCEL',
        reasonCode: 'ASSESSMENT_ALREADY_PROGRESSING',
        requiredPermission: 'EXECUTE',
      })
      throw new Error(
        'Assessment quizzes can only be aborted before the first block is activated'
      )
    }

    const instances = quiz.blocks.flatMap((block) => block.elements)
    const cancelAssessment = async (prisma: PrismaTransactionClient) => {
      const updatedQuiz = await prisma.liveQuiz.update({
        where: { id },
        data: {
          status: DB.PublicationStatus.DRAFT,
          startedAt: null,
          activeBlock: { disconnect: true },
          leaderboard: { deleteMany: {} },
          temporaryLeaderboard: { deleteMany: {} },
          feedbacks: { deleteMany: {} },
          confusionFeedbacks: { deleteMany: {} },
          blocks: {
            updateMany: {
              where: {
                status: {
                  in: [
                    DB.ElementBlockStatus.EXECUTED,
                    DB.ElementBlockStatus.ACTIVE,
                  ],
                },
              },
              data: {
                status: DB.ElementBlockStatus.SCHEDULED,
                startedAt: null,
                closedAt: null,
                expiresAt: null,
                execution: { increment: 1 },
              },
            },
          },
        },
        include: {
          activeBlock: true,
          blocks: { include: { elements: true, activeInLiveQuiz: true } },
        },
      })
      await Promise.all(
        instances.map((instance) => {
          const initialResults = getInitialInstanceResults(instance.elementData)
          return prisma.elementInstance.update({
            where: { id: instance.id },
            data: {
              results: initialResults,
              anonymousResults: initialResults,
            },
          })
        })
      )
      return updatedQuiz
    }
    const cancelledAt = new Date()
    const updatedQuiz = quiz.isAssessmentEnabled
      ? await runInAuditTransaction(
          ctx.prisma,
          async (tx, auditTx) => {
            const updated = await cancelAssessment(tx)
            await emitCoveredAssessmentAuditEvents({
              tx,
              auditTx,
              liveQuizId: id,
              courseId: updated.courseId,
              operation: assessmentAuditUserOperation({
                userId: ctx.user.sub,
                requiredPermission: 'EXECUTE',
                occurredAt: cancelledAt,
              }),
              drafts: [
                assessmentLifecycleDraft({
                  eventType: 'ASSESSMENT_CANCELLED',
                  producerOperationId: `assessment:${id}:cancel:${cancelledAt.toISOString()}`,
                  fromState: 'PUBLISHED',
                  toState: 'CANCELLED',
                  reasonCode: 'LECTURER_CANCELLED_ASSESSMENT',
                }),
                assessmentLifecycleDraft({
                  eventType: 'ASSESSMENT_RESET',
                  producerOperationId: `assessment:${id}:cancel-reset:${cancelledAt.toISOString()}`,
                  fromState: 'CANCELLED',
                  toState: 'DRAFT',
                  reasonCode: 'LECTURER_CANCELLED_ASSESSMENT',
                }),
              ],
            })
            return updated
          },
          { timeout: 60000 }
        )
      : await ctx.prisma.$transaction((tx) => cancelAssessment(tx), {
          timeout: 60000,
        })

    // depending on the quiz assessment setting, select the corresponding redis instance
    const redis = quiz.isAssessmentEnabled
      ? ctx.redisAssessmentExec
      : ctx.redisExec

    // unlink all cache keys from the redis cache
    const keys = await redis.keys(`lq:${id}:*`)
    const pipe = redis.multi()
    for (const key of keys) {
      pipe.unlink(key)
    }
    await pipe.exec()

    await sendTeamsNotification({
      scope: 'graphql/abortLiveQuiz',
      text: `CANCEL Live quiz ${quiz.name} with id ${quiz.id}.`,
    })

    return updatedQuiz
  } catch (error) {
    await sendTeamsNotification({
      scope: 'graphql/abortLiveQuiz',
      text: `ERROR - failed to cancel live quiz ${quiz.name} with id ${quiz.id} (${error instanceof Error ? error.name : 'unknown'})`,
    })
    throw error
  }
}

// evaluate whether the hashed liveQuiz.namespace and liveQuiz.id equals the hmac
// (public access for embedded evaluations, e.g. in PowerPoint)
function isValidLiveQuizHmac(
  liveQuiz: { id: string; namespace: string },
  hmac: string
) {
  const hmacEncoder = createHmac('sha256', process.env.APP_SECRET as string)
  hmacEncoder.update(liveQuiz.namespace + liveQuiz.id)
  // constant-time comparison: the hmac grants public read access
  const expected = Buffer.from(hmacEncoder.digest('hex'), 'utf8')
  const provided = Buffer.from(hmac, 'utf8')
  return (
    expected.length === provided.length && timingSafeEqual(expected, provided)
  )
}

// --- evaluation display settings: the controller decides per question how the
// projected evaluation (PPT embed) is shown; the embed reads them while polling
const EVALUATION_DISPLAY_CHART_TYPES = [
  'barChart',
  'histogram',
  'wordCloud',
  'table',
]
const EVALUATION_DISPLAY_TTL_SECONDS = 60 * 60 * 24 * 7
// KEYS[1] settings hash, ARGV[1] instance id, ARGV[2] JSON patch, ARGV[3] TTL
const MERGE_EVALUATION_DISPLAY_SCRIPT = `
local raw = redis.call('HGET', KEYS[1], ARGV[1])
local current = {}
if raw then
  local ok, decoded = pcall(cjson.decode, raw)
  if ok and type(decoded) == 'table' then current = decoded end
end
for field, value in pairs(cjson.decode(ARGV[2])) do current[field] = value end
local merged = cjson.encode(current)
redis.call('HSET', KEYS[1], ARGV[1], merged)
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[3]))
return merged
`

function parseEvaluationDisplaySetting(
  instanceId: number,
  raw?: string | null
): IEvaluationDisplaySetting {
  let parsed: Partial<IEvaluationDisplaySetting> = {}
  try {
    parsed = raw ? JSON.parse(raw) : {}
  } catch {
    parsed = {}
  }
  return {
    instanceId,
    chartType:
      typeof parsed.chartType === 'string' &&
      EVALUATION_DISPLAY_CHART_TYPES.includes(parsed.chartType)
        ? parsed.chartType
        : null,
    showSolution: parsed.showSolution === true,
    showPercentages: parsed.showPercentages === true,
  }
}

export async function getLiveQuizEvaluationDisplay(
  { id, hmac }: { id: string; hmac?: string | null },
  ctx: Context
) {
  if ((!ctx.user?.sub && typeof hmac !== 'string') || hmac === '') {
    return null
  }

  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id,
      status: {
        in: [DB.PublicationStatus.PUBLISHED, DB.PublicationStatus.ENDED],
      },
      isDeleted: false,
      ...liveQuizCourseVisibilityFilter,
    },
    select: { id: true, namespace: true, isAssessmentEnabled: true },
  })

  if (!liveQuiz) return null
  if (typeof hmac === 'string' && !isValidLiveQuizHmac(liveQuiz, hmac)) {
    return null
  }
  // nothing of an assessment is projected
  if (liveQuiz.isAssessmentEnabled) return []

  const entries = await ctx.redisExec.hgetall(`lq:${id}:display`)
  return Object.entries(entries).map(([instanceId, raw]) =>
    parseEvaluationDisplaySetting(Number(instanceId), raw)
  )
}

export async function updateEvaluationDisplay(
  {
    quizId,
    instanceId,
    chartType,
    showSolution,
    showPercentages,
  }: {
    quizId: string
    instanceId: number
    chartType?: string | null
    showSolution?: boolean | null
    showPercentages?: boolean | null
  },
  ctx: ContextWithUser
) {
  if (
    typeof chartType === 'string' &&
    !EVALUATION_DISPLAY_CHART_TYPES.includes(chartType)
  ) {
    throw new GraphQLError('INVALID_EVALUATION_DISPLAY_CHART_TYPE', {
      extensions: { code: 'BAD_USER_INPUT' },
    })
  }

  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id: quizId,
      status: {
        in: [DB.PublicationStatus.PUBLISHED, DB.PublicationStatus.ENDED],
      },
      isDeleted: false,
    },
    select: {
      isAssessmentEnabled: true,
      blocks: { select: { elements: { select: { id: true } } } },
    },
  })

  if (!liveQuiz || liveQuiz.isAssessmentEnabled) return null
  const belongsToQuiz = liveQuiz.blocks.some((block) =>
    block.elements.some((element) => element.id === instanceId)
  )
  if (!belongsToQuiz) return null

  const patch = {
    ...(typeof chartType === 'string' ? { chartType } : {}),
    ...(typeof showSolution === 'boolean' ? { showSolution } : {}),
    ...(typeof showPercentages === 'boolean' ? { showPercentages } : {}),
  }

  // merge inside Redis so concurrent partial updates (e.g. chart type and
  // solution toggled at once) cannot overwrite each other
  const merged = (await ctx.redisExec.eval(
    MERGE_EVALUATION_DISPLAY_SCRIPT,
    1,
    `lq:${quizId}:display`,
    String(instanceId),
    JSON.stringify(patch),
    String(EVALUATION_DISPLAY_TTL_SECONDS)
  )) as string

  return parseEvaluationDisplaySetting(instanceId, merged)
}

export async function getLiveQuizEvaluation(
  { id, hmac }: { id: string; hmac?: string | null },
  ctx: Context
) {
  if ((!ctx.user?.sub && typeof hmac !== 'string') || hmac === '') {
    return null
  }

  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id,
      status: {
        in: [DB.PublicationStatus.PUBLISHED, DB.PublicationStatus.ENDED],
      },
      isDeleted: false,
      ...liveQuizCourseVisibilityFilter,
    },
    include: {
      activeBlock: { include: { elements: { orderBy: { order: 'asc' } } } },
      blocks: {
        orderBy: { order: 'asc' },
        where: { status: { equals: DB.ElementBlockStatus.EXECUTED } },
        include: { elements: { orderBy: { order: 'asc' } } },
      },
      feedbacks: {
        include: { responses: true },
        orderBy: { updatedAt: 'desc' },
      },
      confusionFeedbacks: { orderBy: { createdAt: 'asc' } },
      course: { select: { language: true } },
    },
  })

  if (!liveQuiz) {
    return null
  }

  if (typeof hmac === 'string' && !isValidLiveQuizHmac(liveQuiz, hmac)) {
    return null
  }

  // depending on the quiz assessment setting, select the corresponding redis instance
  const redis = liveQuiz.isAssessmentEnabled
    ? ctx.redisAssessmentExec
    : ctx.redisExec

  // secret-vote results exist only once a round is finalised: an open round
  // shows nothing, and a closed round shows nothing until its counts are
  // stored (ADR 0058)
  const executedBlocks = liveQuiz.isSecretVote
    ? await filterFinalisedSecretVoteBlocks(ctx.prisma, liveQuiz.blocks)
    : liveQuiz.blocks

  // load results from active block as well
  let activeBlockWithResults:
    | (DB.ElementBlock & { elements: DB.ElementInstance[] })
    | undefined
  if (
    !liveQuiz.isSecretVote &&
    liveQuiz.activeBlockId &&
    liveQuiz.activeBlock
  ) {
    const cachedResults = await getCachedBlockResults({
      redisExec: redis,
      activeBlock: liveQuiz.activeBlock,
    })

    if (cachedResults) {
      const { instanceResults } = cachedResults

      activeBlockWithResults = {
        ...liveQuiz.activeBlock,
        elements: liveQuiz.activeBlock.elements.map((instance) => ({
          ...instance,
          anonymousResults:
            instanceResults[instance.id]?.anonymousResults ??
            instance.anonymousResults,
        })),
      }
    }
  }

  // compute evaluation
  const blockEvaluations = computeStackEvaluation(
    typeof activeBlockWithResults !== 'undefined'
      ? [...executedBlocks, { ...activeBlockWithResults, active: true }]
      : executedBlocks
  )

  return {
    id: liveQuiz.id,
    name: liveQuiz.name,
    displayName: liveQuiz.displayName,
    description: liveQuiz.description,
    courseLanguage: liveQuiz.course?.language,
    isAssessmentEnabled: liveQuiz.isAssessmentEnabled,
    pinCode: liveQuiz.pinCode,
    results: blockEvaluations,
    feedbacks:
      liveQuiz.status === DB.PublicationStatus.ENDED
        ? liveQuiz.feedbacks
        : null, // only shown on evaluation for completed quizzes
    confusionFeedbacks:
      liveQuiz.status === DB.PublicationStatus.ENDED
        ? liveQuiz.confusionFeedbacks
        : null, // only shown on evaluation for completed quizzes
    secretVoteRounds: liveQuiz.isSecretVote
      ? await getSecretVoteRoundCounts(ctx.prisma, executedBlocks)
      : null,
  }
}
// #endregion

// ------ LIVE QUIZ MANAGEMENT (DELETION / EMBEDDING / ...) ------
// #region
type LiveQuizWithBlocks = DB.Prisma.LiveQuizGetPayload<{
  include: { blocks: { include: { elements: true } } }
}>
type HardDeletableLiveQuizStatus =
  | typeof DB.PublicationStatus.DRAFT
  | typeof DB.PublicationStatus.SCHEDULED

// Transaction-aware primitive for draft/scheduled deletion. The caller owns
// the surrounding transaction, scheduled-task cleanup, and cache invalidation.
export async function hardDeleteLiveQuiz(
  {
    liveQuiz,
    courseId,
    statuses,
  }: {
    liveQuiz: LiveQuizWithBlocks
    courseId?: string
    statuses: HardDeletableLiveQuizStatus[]
  },
  prisma: PrismaTransactionClient
) {
  const deletedLiveQuiz = await prisma.liveQuiz.delete({
    where: {
      id: liveQuiz.id,
      ...(courseId ? { courseId } : {}),
      isDeleted: false,
      status: { in: statuses },
    },
  })

  // the deleted live quiz can no longer drive derived element permissions;
  // access requests need the same propagation after the hard deletion
  await propagateActivityToElements(
    { stacks: liveQuiz.blocks, updateAccessRequests: true },
    prisma
  )

  return deletedLiveQuiz
}

export async function deleteLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  // fetch live quiz to check its status, remember the contained elements
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id },
    include: {
      blocks: { include: { elements: true } },
      course: {
        include: {
          _count: {
            select: {
              permissions: {
                where: {
                  userId: ctx.user.sub,
                  permissionLevel: {
                    in: [DB.PermissionLevel.ADMIN, DB.PermissionLevel.OWNER],
                  },
                },
              },
            },
          },
        },
      },
    },
  })

  if (!liveQuiz) {
    await recordRejectedAssessmentAction(ctx, {
      liveQuizId: id,
      actionType: 'ASSESSMENT_DELETE',
      reasonCode: 'ASSESSMENT_NOT_FOUND_OR_INVALID_STATE',
      requiredPermission: 'ADMIN',
    })
    return null
  }

  if (liveQuiz.status === DB.PublicationStatus.PUBLISHED) {
    // running live quizzes cannot be deleted
    if (liveQuiz.isAssessmentEnabled) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: id,
        actionType: 'ASSESSMENT_DELETE',
        reasonCode: 'ASSESSMENT_DELETE_RUNNING',
        requiredPermission: 'ADMIN',
      })
    }
    return null
  } else if (liveQuiz.status === DB.PublicationStatus.ENDED) {
    // completed assessment live quizzes cannot be deleted
    if (liveQuiz.isAssessmentEnabled) {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: id,
        actionType: 'ASSESSMENT_DELETE',
        reasonCode: 'ASSESSMENT_DELETE_COMPLETED',
        requiredPermission: 'ADMIN',
      })
      return null
    }

    const deletedLiveQuiz = await ctx.prisma.$transaction(
      async (prisma) => {
        const quiz = await prisma.liveQuiz.update({
          where: { id, status: DB.PublicationStatus.ENDED },
          data: {
            isDeleted: true,
            directPermissions: { deleteMany: {} }, // delete all direct permissions on the activity
          },
        })

        // update derived permissions for this live quiz (after soft deletion)
        // this function call automatically includes permission updates for all linked elements
        await recomputeDerivedPermissions({ liveQuizId: quiz.id }, prisma)

        return quiz
      },
      { timeout: 60000 }
    )

    ctx.emitter.emit('invalidate', {
      typename: 'LiveQuiz',
      id,
    })

    return deletedLiveQuiz
  } else {
    // draft and scheduled assessment live quizzes can only be deleted by admins of the corresponding assessment course
    if (liveQuiz.isAssessmentEnabled) {
      const isCourseAdminOwner =
        !!liveQuiz.course?._count?.permissions &&
        liveQuiz.course._count.permissions > 0

      if (!isCourseAdminOwner) {
        await recordRejectedAssessmentAction(ctx, {
          liveQuizId: id,
          actionType: 'ASSESSMENT_DELETE',
          reasonCode: 'INSUFFICIENT_PERMISSION',
          requiredPermission: 'ADMIN',
        })
        return null
      }
    }

    const deletedAt = new Date()
    const deletedLiveQuiz = liveQuiz.isAssessmentEnabled
      ? await runInAuditTransaction(
          ctx.prisma,
          async (prisma, auditTx) => {
            const quiz = await hardDeleteLiveQuiz(
              {
                liveQuiz,
                statuses: [
                  DB.PublicationStatus.DRAFT,
                  DB.PublicationStatus.SCHEDULED,
                ],
              },
              prisma
            )
            if (
              quiz.status === DB.PublicationStatus.SCHEDULED &&
              quiz.scheduledPublicationTaskId
            ) {
              try {
                await ctx.hatchet.scheduled.delete(
                  quiz.scheduledPublicationTaskId
                )
              } catch (error) {
                ctx.log.warn(
                  {
                    event: 'hatchet.schedule.delete_failed',
                    task: 'live-quiz-publish',
                    liveQuizId: id,
                    errorType: error instanceof Error ? error.name : 'unknown',
                  },
                  'Hatchet scheduled task deletion failed'
                )
              }
            }
            await emitCoveredAssessmentAuditEvents({
              tx: prisma,
              auditTx,
              liveQuizId: id,
              courseId: liveQuiz.courseId,
              operation: assessmentAuditUserOperation({
                userId: ctx.user.sub,
                requiredPermission: 'ADMIN',
                occurredAt: deletedAt,
              }),
              drafts: [
                assessmentLifecycleDraft({
                  eventType: 'ASSESSMENT_DELETED',
                  producerOperationId: `assessment:${id}:delete:${deletedAt.toISOString()}`,
                  fromState:
                    liveQuiz.status === DB.PublicationStatus.SCHEDULED
                      ? 'SCHEDULED'
                      : 'DRAFT',
                  toState: 'DELETED',
                  reasonCode: 'LECTURER_DELETED_ASSESSMENT',
                }),
              ],
            })
            await anchorCoveredAssessmentAuditScope({
              tx: prisma,
              liveQuizId: id,
              terminalState: 'DELETED',
              terminalAt: deletedAt,
            })
            return quiz
          },
          { timeout: 60000 }
        )
      : await ctx.prisma.$transaction(
          async (prisma) => {
            const quiz = await hardDeleteLiveQuiz(
              {
                liveQuiz,
                statuses: [
                  DB.PublicationStatus.DRAFT,
                  DB.PublicationStatus.SCHEDULED,
                ],
              },
              prisma
            )

            // remove the scheduled hatchet publication task, if it exists
            if (
              quiz.status === DB.PublicationStatus.SCHEDULED &&
              quiz.scheduledPublicationTaskId
            ) {
              try {
                await ctx.hatchet.scheduled.delete(
                  quiz.scheduledPublicationTaskId
                )
              } catch (error) {
                ctx.log.warn(
                  {
                    event: 'hatchet.schedule.delete_failed',
                    task: 'live-quiz-publish',
                    liveQuizId: id,
                    errorType: error instanceof Error ? error.name : 'unknown',
                  },
                  'Hatchet scheduled task deletion failed'
                )
              }
            }

            return quiz
          },
          { timeout: 60000 }
        )

    ctx.emitter.emit('invalidate', {
      typename: 'LiveQuiz',
      id,
    })

    return deletedLiveQuiz
  }
}

export async function resetAssessmentLiveQuiz(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  // the live quiz that should be reset must be an ended assessment quiz
  // the user that is resetting the quiz must be an admin or owner of the corresponding assessment course
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id,
      isAssessmentEnabled: true,
      status: DB.PublicationStatus.ENDED,
      course: {
        permissions: {
          some: {
            userId: ctx.user.sub,
            permissionLevel: {
              in: [DB.PermissionLevel.ADMIN, DB.PermissionLevel.OWNER],
            },
          },
        },
      },
    },
    include: {
      blocks: {
        include: {
          elements: {
            include: { liveQuizResponses: true },
            orderBy: { order: 'asc' },
          },
        },
        orderBy: { order: 'asc' },
      },
    },
  })

  if (!liveQuiz) {
    await recordRejectedAssessmentAction(ctx, {
      liveQuizId: id,
      actionType: 'ASSESSMENT_RESET',
      reasonCode: 'ASSESSMENT_RESET_NOT_ELIGIBLE',
      requiredPermission: 'ADMIN',
    })
    return null
  }

  const [existingCoveredAuditScope] = await Promise.all([
    ctx.prisma.assessmentAuditScope.findFirst({
      where: {
        liveQuizId: liveQuiz.id,
        coverageState: DB.AssessmentAuditCoverageState.COVERED,
      },
      select: { lifecycleEpoch: true },
    }),
  ])
  const auditSelected =
    existingCoveredAuditScope !== null ||
    assessmentIsSelectedForAuditActivation(readAssessmentAuditRolloutConfig())
  let preparedAuditReopening: PreparedAssessmentAuditActivation | null = null
  if (auditSelected) {
    try {
      preparedAuditReopening = await prepareReopeningAssessmentAuditActivation({
        client: ctx.prisma,
        liveQuizId: liveQuiz.id,
      })
    } catch {
      await recordRejectedAssessmentAction(ctx, {
        liveQuizId: id,
        actionType: 'ASSESSMENT_RESET',
        reasonCode: 'ASSESSMENT_AUDIT_BASELINE_UNAVAILABLE',
        requiredPermission: 'ADMIN',
      })
      throw new GraphQLError(
        'Assessment cannot be reopened until its audit baseline is available'
      )
    }
  }

  const resetOperation = assessmentAuditUserOperation({
    userId: ctx.user.sub,
    requiredPermission: 'ADMIN',
  })

  try {
    // update the live quiz (reset it to draft status, remove all responses, reset results)
    const updatedQuiz = await runInAuditTransaction(
      ctx.prisma,
      async (tx, auditTx) => {
        // Capture the exact deleted answers after serializing with response
        // persistence, not from the snapshot taken before the reset.
        await tx.$queryRaw(
          DB.Prisma
            .sql`SELECT id FROM "LiveQuiz" WHERE id = ${id}::uuid FOR UPDATE`
        )
        const resetResponses = await tx.liveQuizResponse.findMany({
          where: { instance: { elementBlock: { liveQuizId: id } } },
          include: { instance: { select: { elementType: true } } },
        })
        const resetResponseDrafts = assessmentParticipantResetDrafts({
          responses: resetResponses.map((response) => ({
            participantId: response.participantId,
            snapshot: assessmentResponseSnapshot({
              response,
              elementType: response.instance.elementType,
            }),
          })),
          producerOperationId: resetOperation.correlationId,
        })
        // reset the live quiz
        const updatedLiveQuiz = await tx.liveQuiz.update({
          where: { id },
          data: {
            status: DB.PublicationStatus.DRAFT,
            startedAt: null,
            finishedAt: null,
            activeBlockId: null,
            feedbacks: { deleteMany: {} },
            confusionFeedbacks: { deleteMany: {} },
            leaderboard: { deleteMany: {} },
            temporaryLeaderboard: { deleteMany: {} }, // should not be set for assessment live quizzes
          },
          include: {
            course: true,
            permissions: {
              where: { userId: ctx.user.sub },
              include: { directPermission: true },
            },
            _count: { select: { permissions: true } },
          },
        })

        // reset all blocks and the contained element instances
        for (const block of liveQuiz.blocks) {
          // reset the block status
          await tx.elementBlock.update({
            where: { id: block.id },
            data: {
              status: DB.ElementBlockStatus.SCHEDULED,
              startedAt: null,
              closedAt: null,
              expiresAt: null,
              execution: { increment: 1 },
            },
          })

          // reset all instances with their results and delete the responses
          for (const instance of block.elements) {
            const initialResults = getInitialInstanceResults(
              instance.elementData
            )

            await tx.elementInstance.update({
              where: { id: instance.id },
              data: {
                liveQuizResponses: { deleteMany: {} },
                results: initialResults,
                anonymousResults: initialResults,
              },
            })
          }

          // secret-vote ballots, voters, and counts go with the responses
          await deleteSecretVoteData({
            tx,
            instanceIds: block.elements.map((instance) => instance.id),
          })
        }

        await emitCoveredAssessmentAuditEvents({
          tx,
          auditTx,
          liveQuizId: id,
          courseId: liveQuiz.courseId,
          operation: resetOperation,
          drafts: [
            assessmentLifecycleDraft({
              eventType: 'ASSESSMENT_REOPENED',
              producerOperationId: `${resetOperation.correlationId}:reopened`,
              fromState: 'COMPLETED',
              toState: 'DRAFT',
              reasonCode: 'COURSE_ADMIN_ASSESSMENT_REOPENED',
            }),
            assessmentLifecycleDraft({
              eventType: 'ASSESSMENT_RESET',
              producerOperationId: `${resetOperation.correlationId}:lifecycle`,
              fromState: 'COMPLETED',
              toState: 'DRAFT',
              reasonCode: 'COURSE_ADMIN_ASSESSMENT_RESET',
            }),
            ...resetResponseDrafts,
          ],
        })

        if (preparedAuditReopening !== null) {
          await persistPreparedAssessmentAuditActivationInTransaction({
            tx,
            auditTx,
            prepared: preparedAuditReopening,
            actor: { kind: 'USER', userId: ctx.user.sub },
            correlationId: uuidv4(),
          })
        }

        return updatedLiveQuiz
      },
      { timeout: 60000 }
    )

    ctx.emitter.emit('invalidate', { typename: 'LiveQuiz', id })
    const permission = updatedQuiz.permissions[0]!

    const {
      isOwner,
      isManager,
      isEditor,
      isExecutor,
      isShared,
      isRemovable,
      sharingType,
    } = getPermissionBooleans({
      permissionLevel: permission.permissionLevel,
      derived: permission.derived,
      directGroupPermission:
        permission.directPermission &&
        permission.directPermission.userGroupId !== null,
    })

    // reset all cache entries for the live quiz that potentially remain (due to pending block aggregations)
    // remaining pending aggregation tasks will automatically be aborted, since they are only executed for published or ended live quizzes
    const redis = liveQuiz.isAssessmentEnabled
      ? ctx.redisAssessmentExec
      : ctx.redisExec
    const keys = await redis.keys(`lq:${liveQuiz.id}:*`)
    if (keys.length > 0) {
      const pipe = redis.pipeline()
      for (const key of keys) {
        pipe.unlink(key)
      }
      await pipe.exec()
    }

    return {
      id: updatedQuiz.id,
      templateId: null,
      name: updatedQuiz.name,
      displayName: updatedQuiz.displayName,
      reviewStatus: updatedQuiz.reviewStatus,
      isGamificationEnabled: updatedQuiz.isGamificationEnabled,
      isAssessmentEnabled: updatedQuiz.isAssessmentEnabled,
      type: ActivityType.LIVE_QUIZ,
      status: updatedQuiz.status,
      courseId: updatedQuiz.course!.id,
      courseName: updatedQuiz.course!.name,
      courseStartDate: updatedQuiz.course!.startDate,
      courseLanguage: updatedQuiz.course!.language,
      numOfStacks: liveQuiz.blocks.length,
      numOfElements: liveQuiz.blocks.reduce(
        (acc, block) => acc + block.elements.length,
        0
      ),
      permissionLevel: permission.permissionLevel,
      derivedAccess: permission.derived,
      areInstancesOutdated: updatedQuiz.areInstancesOutdated,
      numSharedUsers: updatedQuiz._count.permissions - 1,
      pinCode: updatedQuiz.pinCode,
      isOwner,
      isManager,
      isEditor,
      isExecutor,
      isShared,
      isRemovable,
      isActivityReviewer: true, // requirement for this action
      sharingType,
      updatedAt: updatedQuiz.updatedAt,
    }
  } catch (error) {
    ctx.log.error(
      {
        event: 'live-quiz.reset.failed',
        liveQuizId: id,
        errorType: error instanceof Error ? error.name : 'unknown',
      },
      'Assessment live quiz reset failed'
    )
    return null
  }
}

export async function getLiveQuizEmbeddingInfo(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id, ...liveQuizCourseVisibilityFilter },
    include: {
      blocks: {
        include: { elements: { orderBy: { order: 'asc' } } },
        orderBy: { order: 'asc' },
      },
    },
  })

  if (!quiz) return null

  const hmacEncoder = createHmac('sha256', process.env.APP_SECRET as string)
  hmacEncoder.update(quiz.namespace + quiz.id)
  const quizHmac = hmacEncoder.digest('hex')

  const instances = quiz.blocks.flatMap((block) =>
    block.elements.map((instance) => ({
      id: instance.id,
      name: instance.elementData.name,
    }))
  )

  return { id: quiz.id, hmac: quizHmac, instances }
}

// compute the average of all feedbacks that were given within the last 10 minutes
const aggregateFeedbacks = (feedbacks: DB.ConfusionTimestep[]) => {
  // TODO: for improved efficiency, try to use descending feedback ordering
  // and break early once first is not within the filtering requirements anymore
  const recentFeedbacks = feedbacks.filter(
    (feedback) =>
      dayjs().diff(dayjs(feedback.createdAt)) > 0 &&
      dayjs().diff(dayjs(feedback.createdAt)) < 1000 * 60 * 10
  )

  if (recentFeedbacks.length > 0) {
    const summedFeedbacks = recentFeedbacks.reduce(
      (previousValue, feedback) => {
        return {
          speed: previousValue.speed + feedback.speed,
          difficulty: previousValue.difficulty + feedback.difficulty,
          numberOfParticipants: previousValue.numberOfParticipants + 1,
        }
      },
      { speed: 0, difficulty: 0, numberOfParticipants: 0 }
    )
    return {
      ...summedFeedbacks,
      speed: summedFeedbacks.speed / summedFeedbacks.numberOfParticipants,
      difficulty:
        summedFeedbacks.difficulty / summedFeedbacks.numberOfParticipants,
    }
  }
  return { speed: 0, difficulty: 0, numberOfParticipants: 0 }
}
// #endregion

// ------ LIVE QUIZ GETTER FUNCTIONS (STUDENT) ------
// #region
export async function setLiveQuizPinCookie(
  { liveQuizId, pin }: { liveQuizId: string; pin: string },
  ctx: Context
) {
  // verify that the corresponding live quiz is available
  const liveQuiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id: liveQuizId },
    select: { id: true, status: true, pinCode: true },
  })
  if (!liveQuiz || liveQuiz.status !== DB.PublicationStatus.PUBLISHED) {
    throw new GraphQLError('LIVE_QUIZ_PIN_INVALID', {
      extensions: { code: 'FORBIDDEN' },
    })
  }

  // remove any previously added cookie and set the new correct one
  const cookieName = `live-quiz-pin-${liveQuizId}`
  if (!liveQuiz.pinCode || pin !== liveQuiz.pinCode) {
    try {
      ctx.res.clearCookie(cookieName, {
        domain: process.env.COOKIE_DOMAIN as string | undefined,
        path: '/',
      })
    } catch (_) {}
    throw new GraphQLError('LIVE_QUIZ_PIN_INVALID', {
      extensions: { code: 'FORBIDDEN' },
    })
  }

  // set the pin as a cookie to be readable by the student live quiz query
  ctx.res.cookie(cookieName, pin, {
    domain: process.env.COOKIE_DOMAIN,
    path: '/',
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 24, // cookie valie for one day
    secure:
      process.env.NODE_ENV === 'production' &&
      process.env.COOKIE_DOMAIN !== '127.0.0.1',
    sameSite: 'lax',
  })

  return true
}

function removeSolutionFromInstances({
  instances,
}: {
  instances: DB.ElementInstance[]
}) {
  return instances.map((instance) => {
    const elementData = instance.elementData
    if (
      !elementData ||
      typeof elementData !== 'object' ||
      Array.isArray(elementData)
    )
      return instance

    switch (elementData.type) {
      case DB.ElementType.SC:
      case DB.ElementType.MC:
      case DB.ElementType.KPRIM:
        return {
          ...instance,
          elementData: {
            ...elementData,
            options: {
              ...elementData.options,
              choices: elementData.options.choices.map((choice) => ({
                ...pick(choice, ['ix', 'value']),
              })),
            },
          },
        }

      case DB.ElementType.NUMERICAL:
        return {
          ...instance,
          elementData: {
            ...elementData,
            options: {
              ...elementData.options,
              exactSolutions: undefined,
              solutionRanges: undefined,
            },
          },
        }

      case DB.ElementType.FREE_TEXT:
        return {
          ...instance,
          elementData: {
            ...elementData,
            options: {
              ...elementData.options,
              solutions: undefined,
            },
          },
        }

      case DB.ElementType.SELECTION:
        return {
          ...instance,
          elementData: {
            ...elementData,
            options: {
              ...elementData.options,
              answerCollectionSolutionIds: undefined,
            },
          },
        }

      case DB.ElementType.CASE_STUDY:
        return {
          ...instance,
          elementData: {
            ...elementData,
            options: {
              ...elementData.options,
              cases: elementData.options.cases.map((caseItem) => ({
                ...omitBy(caseItem, (_, key) => key === 'solutions'),
              })),
            },
          },
        }

      default:
        return instance
    }
  })
}

export async function getRunningLiveQuiz({ id }: { id: string }, ctx: Context) {
  // only get the minimal required information of the quiz
  const quizInfo = await ctx.prisma.liveQuiz.findUnique({
    where: { id, ...liveQuizCourseVisibilityFilter },
  })

  // if the quiz is not available, return early
  if (!quizInfo || quizInfo.status !== DB.PublicationStatus.PUBLISHED) {
    return null
  }

  // if the live quiz is an assessment live quiz, verify that the user
  // is logged in and a participant in the corresponding course
  if (quizInfo.isAssessmentEnabled) {
    // if the user is not logged in, send them to the the assessment login page
    if (
      !ctx.user?.sub ||
      ctx.user.role !== DB.UserRole.PARTICIPANT ||
      ctx.user.scope !== DB.UserLoginScope.EDUID
    ) {
      throw new GraphQLError('UNAUTHORIZED_ASSESSMENT', {
        extensions: { code: 'FORBIDDEN' },
      })
    }

    // if the user is logged in as an eduid participant, but not part of the course, return an error
    // -> frontend should redirect to the assessment home page
    if (quizInfo.courseId) {
      const participation = await ctx.prisma.participation.findUnique({
        where: {
          courseId_participantId: {
            courseId: quizInfo.courseId,
            participantId: ctx.user.sub,
          },
        },
      })

      if (!participation) {
        throw new GraphQLError('MISSING_ASSESSMENT_COURSE_PARTICIPATION', {
          extensions: { code: 'FORBIDDEN' },
        })
      }
    }
  }

  // if a pin code is required, verify that the user has already entered a valid one
  if (quizInfo.pinCode) {
    const cookieName = `live-quiz-pin-${id}`
    const providedPin = ctx.req.cookies?.[cookieName]

    if (!providedPin) {
      throw new GraphQLError(
        quizInfo.isAssessmentEnabled
          ? 'LIVE_QUIZ_PIN_MISSING_ASSESSMENT'
          : 'LIVE_QUIZ_PIN_MISSING',
        {
          extensions: { code: 'FORBIDDEN' },
        }
      )
    }

    if (providedPin !== quizInfo.pinCode) {
      try {
        ctx.res.clearCookie(cookieName, {
          domain: process.env.COOKIE_DOMAIN as string | undefined,
          path: '/',
          secure: false,
          sameSite: 'lax',
        })
      } catch (_) {}

      throw new GraphQLError('LIVE_QUIZ_PIN_INVALID', {
        extensions: { code: 'FORBIDDEN' },
      })
    }
  }

  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id, ...liveQuizCourseVisibilityFilter },
    include: {
      activeBlock: {
        include: { elements: { orderBy: { order: 'asc' } } },
      },
      blocks: {
        include: { elements: { orderBy: { order: 'asc' } } },
        orderBy: { order: 'asc' },
      },
      course: true,
    },
  })

  // check if any block has been started / completed
  const beforeFirstBlock = quiz?.blocks?.every(
    (block) => block.status === DB.ElementBlockStatus.SCHEDULED
  )

  // extract solution from instances in active block
  let quizWithoutSolutions: any
  if (quiz && quiz.activeBlock) {
    const activeBlockInstances = await Promise.all(
      removeSolutionFromInstances({
        instances: quiz.activeBlock.elements,
      }).map(async (instance) => {
        if (!quiz.isAssessmentEnabled) {
          return instance
        }

        // for assessment quizzes, add a correlation key to verify a student's submission
        const correlationKey = await signJWT(
          {
            instanceId: instance.id,
            execution: quiz.activeBlock!.execution,
            liveQuizId: quiz.id,
            // routes the submission to the secret-vote path (ADR 0058)
            ...(quiz.isSecretVote ? { secret: true } : {}),
            sub: '', // dummy sub, since this value is required
          },
          process.env.APP_SECRET as string,
          {
            issuer: process.env.APP_ORIGIN_ASSESSMENT_API,
            issuedAt: quiz.activeBlock?.startedAt ?? new Date(0),
          }
        )

        return { ...instance, correlationKey }
      })
    )

    quizWithoutSolutions = {
      ...quiz,
      beforeFirstBlock,
      activeBlock: { ...quiz.activeBlock, elements: activeBlockInstances },
      // for future blocks, do not return the elements
      blocks: quiz.blocks.map((block) => ({
        ...block,
        elements:
          block.status === DB.ElementBlockStatus.EXECUTED
            ? removeSolutionFromInstances({ instances: block.elements })
            : [],
      })),
    }
  }

  if (quiz?.status === DB.PublicationStatus.PUBLISHED) {
    return quizWithoutSolutions
      ? {
          ...quizWithoutSolutions,
          isPartOfGamifiedCourse: !!quiz.course?.isGamificationEnabled,
        }
      : {
          ...quiz,
          isPartOfGamifiedCourse: !!quiz.course?.isGamificationEnabled,
          beforeFirstBlock,
        }
  }

  return null
}

export async function validateAvailableLiveQuiz(
  { quizId, courseId }: { quizId: string; courseId: string },
  ctx: Context
) {
  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: {
      id: quizId,
      status: DB.PublicationStatus.PUBLISHED,
      courseId,
      course: { deletionRequestedAt: null },
    },
  })

  return !!quiz
}

export async function getCourseRunningLiveQuizzes(
  { courseId }: { courseId: string },
  ctx: Context
) {
  const course = await ctx.prisma.course.findUnique({
    where: {
      id: courseId,
      deletionRequestedAt: null,
    },
    include: {
      liveQuizzes: {
        where: {
          status: DB.PublicationStatus.PUBLISHED,
        },
        include: {
          course: true,
        },
      },
    },
  })

  return course?.liveQuizzes ?? []
}

export async function getLiveQuizLeaderboard(
  { quizId, hmac }: { quizId: string; hmac?: string | null },
  ctx: Context
) {
  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id: quizId, ...liveQuizCourseVisibilityFilter },
    include: {
      leaderboard: {
        include: { participant: true, sessionParticipation: true },
      },
      course: { select: { isGamificationEnabled: true } },
      temporaryLeaderboard: true,
      blocks: true,
    },
  })

  // if the quiz does not exist, return early
  if (!quiz) return []

  // if the quiz is not gamified, return null for the leaderboard
  if (!quiz.isGamificationEnabled) return null

  const participant =
    ctx.user?.sub && ctx.user.role === DB.UserRole.PARTICIPANT
      ? await ctx.prisma.participant.findUnique({ where: { id: ctx.user.sub } })
      : null

  let participantProfilesVisible =
    (participant?.isProfilePublic ?? false) ||
    ctx.user?.role === DB.UserRole.TEMPORARY_PARTICIPANT ||
    ctx.user?.role === DB.UserRole.USER ||
    ctx.user?.role === DB.UserRole.ADMIN

  // if a valid hmac is passed, the participant profile is also visible
  if (typeof hmac === 'string' && hmac !== null && hmac !== '') {
    const hmacEncoder = createHmac('sha256', process.env.APP_SECRET as string)
    hmacEncoder.update(quiz.namespace + quiz.id)
    const quizHmac = hmacEncoder.digest('hex')

    // evaluate whether the hashed quiz.namespace and quiz.id equals the hmac
    if (quizHmac === hmac) {
      participantProfilesVisible = true
    }
  }

  // find the order attribute of the last exectued block
  const executedBlockOrders = quiz?.blocks
    .filter((quizBlock) => quizBlock.status === DB.ElementBlockStatus.EXECUTED)
    .map((quizBlock) => Number(quizBlock.order))

  const lastBlockOrder =
    executedBlockOrders && executedBlockOrders.length > 0
      ? Math.max(...executedBlockOrders)
      : 0

  const preparedEntries =
    quiz?.leaderboard
      ?.flatMap((entry) => {
        // if the course is not gamified, the participation is always inactive and this check should be skipped
        if (
          quiz.course?.isGamificationEnabled &&
          !entry.sessionParticipation?.isActive
        )
          return []

        return {
          id: entry.id,
          participantId: entry.participant.id,
          username:
            entry.participant.isProfilePublic && participantProfilesVisible
              ? entry.participant.username
              : 'Anonymous',
          avatar:
            entry.participant.isProfilePublic && participantProfilesVisible
              ? entry.participant.avatar
              : null,
          score: entry.score,
          level: levelFromXp(entry.participant.xp),
          // isSelf: entry.participantId === ctx.user.sub,
          isTemporary: false,
          lastBlockOrder,
        }
      })
      .concat(
        quiz?.temporaryLeaderboard?.flatMap((entry) => {
          return {
            id: temporaryLeaderboardEntryId(entry.id),
            participantId: entry.id,
            username: participantProfilesVisible ? entry.username : 'Anonymous',
            avatar: participantProfilesVisible ? entry.avatar : null,
            score: entry.score,
            level: 1, // temporary leaderboard entries do not have a experience points
            // isSelf: entry.id === ctx.user.sub,
            isTemporary: true,
            lastBlockOrder,
          }
        }) ?? []
      ) ?? []

  const sortedEntries = sortBy(
    preparedEntries,
    [prop('score'), 'desc'],
    [prop('username'), 'asc']
  )

  return computeRanks(sortedEntries)
}
// #endregion

// ------ HATCHET SCHEDULED TASK HANDLER ------
// #region
export const handlePublishScheduledLiveQuiz: HatchetHandlers['handlePublishScheduledLiveQuiz'] =
  async ({ liveQuizId, initiatedByUserId }, globalCtx, executionCtx) => {
    executionCtx.logger.info(
      `Publishing scheduled live quiz with ID ${liveQuizId}`
    )

    try {
      // check if the live quiz exists and if its availableFrom date is in the past
      const liveQuiz = await globalCtx.prisma.liveQuiz.findUnique({
        where: {
          id: liveQuizId,
          isDeleted: false,
          status: DB.PublicationStatus.SCHEDULED,
          availableFrom: { lte: new Date() },
        },
      })

      if (!liveQuiz) {
        await sendTeamsNotification({
          scope: 'hatchet/live-quiz-start',
          text: `Live quiz with ID ${liveQuizId} not found or scheduled start time is not in the past yet.`,
        })
        throw new Error(
          `Live quiz with ID ${liveQuizId} not found or scheduled start time is not in the past yet.`
        )
      }

      // depending on the quiz assessment setting, select the corresponding redis instance
      const redis = liveQuiz.isAssessmentEnabled
        ? globalCtx.redisAssessmentExec
        : globalCtx.redisExec

      // start the live quiz
      await redis
        .pipeline()
        .hmset(`lq:${liveQuiz.id}:meta`, {
          namespace: liveQuiz.namespace,
          startedAt: Number(new Date()),
        })
        .exec()

      const startedAt = new Date()
      const startedLiveQuiz = liveQuiz.isAssessmentEnabled
        ? await runInAuditTransaction(
            globalCtx.prisma,
            async (tx, auditTx) => {
              const started = await tx.liveQuiz.update({
                where: { id: liveQuizId },
                data: {
                  status: DB.PublicationStatus.PUBLISHED,
                  startedAt,
                },
              })
              await emitCoveredAssessmentAuditEvents({
                tx,
                auditTx,
                liveQuizId,
                courseId: started.courseId,
                operation: assessmentAuditSystemOperation({
                  ...(initiatedByUserId === undefined
                    ? {}
                    : { initiatedByUserId }),
                  correlationId: deriveAuditCorrelationId(
                    `hatchet:publish:${liveQuizId}:${startedAt.toISOString()}`
                  ),
                  occurredAt: startedAt,
                }),
                drafts: [
                  assessmentLifecycleDraft({
                    eventType: 'ASSESSMENT_PUBLISHED',
                    producerOperationId: `assessment:${liveQuizId}:publish:${startedAt.toISOString()}`,
                    fromState: 'SCHEDULED',
                    toState: 'PUBLISHED',
                    reasonCode: 'SCHEDULED_PUBLICATION',
                  }),
                ],
              })
              return started
            },
            { timeout: 60000 }
          )
        : await globalCtx.prisma.liveQuiz.update({
            where: { id: liveQuizId },
            data: {
              status: DB.PublicationStatus.PUBLISHED,
              startedAt,
            },
          })

      await sendTeamsNotification({
        scope: 'hatchet/live-quiz-start',
        text: `START Live quiz ${startedLiveQuiz.name} with id ${startedLiveQuiz.id}.`,
      })

      // invalidate the cache for the live quiz
      globalCtx.emitter.emit('invalidate', {
        typename: 'LiveQuiz',
        id: startedLiveQuiz.id,
      })

      return true
    } catch (error) {
      executionCtx.logger.error('Error publishing scheduled live quiz', {
        extra: {
          liveQuizId,
          errorType: error instanceof Error ? error.name : 'unknown',
        },
      })
      await sendTeamsNotification({
        scope: 'hatchet/live-quiz-start',
        text: `Error publishing live quiz with ID ${liveQuizId} (${error instanceof Error ? error.name : 'unknown'})`,
      })
      throw error // rethrow to allow Hatchet to handle retries
    }
  }

export const handleStandardLiveQuizBlockClosureAggregation: HatchetHandlers['handleStandardLiveQuizBlockClosureAggregation'] =
  async ({ liveQuizId, blockId }, globalCtx, executionCtx) => {
    executionCtx.logger.info(
      `Aggregating results for standard live quiz with ID ${liveQuizId} and block ID ${blockId}`
    )

    // verify that the live quiz is still running or ended (-> results of aborted live quizzes should not be updated)
    const quiz = await globalCtx.prisma.liveQuiz.findUnique({
      where: {
        id: liveQuizId,
        status: {
          in: [DB.PublicationStatus.PUBLISHED, DB.PublicationStatus.ENDED],
        },
      },
      include: {
        blocks: { include: { elements: true }, orderBy: { order: 'asc' } },
      },
    })
    if (!quiz) return true
    if (quiz.blocks.length === 0) return false

    // check if the block that was closed is the last one of the quiz
    const isLastBlock = quiz.blocks[quiz.blocks.length - 1]!.id === blockId
    const block = quiz.blocks.find((b) => b.id === blockId)
    if (!block) return false
    if (
      block.status !== DB.ElementBlockStatus.EXECUTED ||
      quiz.activeBlockId === blockId
    ) {
      return true
    }

    // update the aggregated instance results based on the cache data after a waiting period for processing remaining submissions
    const updatedQuiz = await updateLiveQuizBlockResultsFromCache({
      quizId: liveQuizId,
      blockId,
      prisma: globalCtx.prisma,
      redisExec: globalCtx.redisExec,
      redisAssessmentExec: globalCtx.redisAssessmentExec,
      // update the instance results based on the cache data again with the latest information
      updateResults: true,
      // only update the leaderboard for the quiz, if this is the last block of the quiz
      // -> otherwise leaderboard updates at the block closures of other blocks might interfere with this update
      updateLeaderboards: isLastBlock,
      // the block was closed already, only re-aggregate its results
      closeBlock: false,
    })

    if (!updatedQuiz) {
      // Keep cached submissions available until persistence succeeds on a retry.
      throw new Error('Could not persist delayed live quiz block results')
    }

    // remove all cache entries related to this block only (or the entire live quiz, if this was the last block)
    await removeCacheEntriesBlock({
      liveQuizId,
      blockId,
      block,
      isLastBlock,
      redis: globalCtx.redisExec,
    })

    return true
  }

export const handleAssessmentLiveQuizBlockClosureAggregation: HatchetHandlers['handleAssessmentLiveQuizBlockClosureAggregation'] =
  async ({ liveQuizId, blockId }, globalCtx, executionCtx) => {
    executionCtx.logger.info(
      `Aggregating results for assessment live quiz with ID ${liveQuizId} and block ID ${blockId}`
    )

    // verify that the live quiz is still running or ended (-> results of aborted live quizzes should not be updated)
    const quiz = await globalCtx.prisma.liveQuiz.findUnique({
      where: {
        id: liveQuizId,
        status: {
          in: [DB.PublicationStatus.PUBLISHED, DB.PublicationStatus.ENDED],
        },
      },
      include: {
        blocks: {
          include: { elements: { include: { liveQuizResponses: true } } },
          orderBy: { order: 'asc' },
        },
      },
    })
    if (!quiz) {
      executionCtx.logger.info(
        `No quiz found for ID ${liveQuizId} in status PUBLISHED or ENDED`
      )
      return true
    }

    // secret-vote results come from their finalisation, never from responses
    // (ADR 0058); rebuilding them here would overwrite the tally
    if (quiz.isSecretVote) {
      executionCtx.logger.info(
        `Skipping response aggregation for secret-vote live quiz ${liveQuizId}`
      )
      return true
    }

    if (quiz.blocks.length === 0) {
      executionCtx.logger.error(`Quiz with ID ${liveQuizId} has no blocks`)
      return false
    }

    // check if the block that was closed is the last one of the quiz
    const isLastBlock = quiz.blocks[quiz.blocks.length - 1]!.id === blockId
    const block = quiz.blocks.find((b) => b.id === blockId)
    if (!block) {
      executionCtx.logger.error(
        `No block found with ID ${blockId} in quiz with ID ${liveQuizId}`
      )
      return false
    }

    if (block.elements.length === 0) {
      executionCtx.logger.error(
        `Block with ID ${blockId} in quiz with ID ${liveQuizId} has no elements`
      )
      return false
    }

    if (block.elements.every((el) => el.liveQuizResponses.length === 0)) {
      executionCtx.logger.info(
        `No responses found for any element in block with ID ${blockId} in quiz with ID ${liveQuizId}`
      )

      try {
        // remove all cache entries related to this block only (or the entire live quiz, if this was the last block)
        await removeCacheEntriesBlock({
          liveQuizId,
          blockId,
          block,
          isLastBlock,
          redis: globalCtx.redisAssessmentExec,
        })
      } catch (error) {
        executionCtx.logger.error('Live quiz block cache removal failed', {
          extra: {
            event: 'live_quiz.cache_removal.failed',
            blockId,
            liveQuizId,
          },
        })
      }

      return true
    }

    // results are aggregated based on db data, only update the leaderboard if this is the last block
    if (isLastBlock && quiz.isGamificationEnabled) {
      executionCtx.logger.info(
        `Updating leaderboard in gamified live quiz with ID ${liveQuizId}`
      )

      await updateLiveQuizBlockResultsFromCache({
        quizId: liveQuizId,
        blockId,
        prisma: globalCtx.prisma,
        redisExec: globalCtx.redisExec,
        redisAssessmentExec: globalCtx.redisAssessmentExec,
        updateResults: false,
        updateLeaderboards: true,
        closeBlock: false,
      })
    }

    try {
      // update the instance results based on the live quiz response entries
      await globalCtx.prisma.liveQuiz.update({
        where: { id: liveQuizId },
        data: {
          blocks: {
            update: {
              where: { id: blockId },
              data: {
                elements: {
                  update: block.elements.map((instance) => ({
                    where: { id: Number(instance.id) },
                    // update the anonymous results for regular live quizzes and the normal results for assessment live quizzes
                    data: {
                      anonymousResults: quiz.isAssessmentEnabled
                        ? undefined
                        : aggregateLiveQuizResponses({
                            responses: instance.liveQuizResponses,
                            elementData: instance.elementData,
                          }),
                      results: quiz.isAssessmentEnabled
                        ? aggregateLiveQuizResponses({
                            responses: instance.liveQuizResponses,
                            elementData: instance.elementData,
                          })
                        : undefined,
                    },
                  })),
                },
              },
            },
          },
        },
      })
    } catch (error) {
      executionCtx.logger.error('Live quiz instance results update failed', {
        extra: {
          event: 'live_quiz.results_update.failed',
          blockId,
          liveQuizId,
        },
      })
    }

    try {
      // remove all cache entries related to this block only (or the entire live quiz, if this was the last block)
      await removeCacheEntriesBlock({
        liveQuizId,
        blockId,
        block,
        isLastBlock,
        redis: globalCtx.redisAssessmentExec,
      })
    } catch (error) {
      executionCtx.logger.error('Live quiz block cache removal failed', {
        extra: { event: 'live_quiz.cache_removal.failed', blockId, liveQuizId },
      })
    }

    executionCtx.logger.info(
      `Successfully conducted final results update for instances in block with ID ${blockId} in quiz with ID ${liveQuizId}`
    )

    return true
  }
// #endregion
