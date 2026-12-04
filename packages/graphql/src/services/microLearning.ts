import * as DB from '@klicker-uzh/prisma/client'
import {
  ActivityType,
  type ElementStackInput,
  type HatchetHandlers,
} from '@klicker-uzh/types'
import {
  getActivityInstanceConnectOrCreate,
  type PrismaTransactionClient,
  propagateActivityToElements,
  recomputeDerivedPermissions,
} from '@klicker-uzh/util'
import dayjs from 'dayjs'
import { GraphQLError } from 'graphql'
import { v4 as uuidv4 } from 'uuid'
import type { Context, ContextWithUser } from '../lib/context.js'
import {
  deleteWithPublicationStatusGuard,
  persistActivityWithPermissions,
  UNPUBLISHED_ACTIVITY_STATUSES,
} from './activities.js'
import {
  assertActivityArtifactPinsAccessible,
  assertActivityArtifactPinsPublishable,
  assignActivityArtifactPinsForPublication,
  getActivityArtifactCheckInstanceIds,
  hasActivityArtifactPin,
  lockActivityArtifactPublication,
} from './activityArtifacts.js'
import { splitActivityInstances } from './liveQuizzes.js'
import { sendTeamsNotification } from './notifications.js'
import { computeStackEvaluation } from './stacks.js'

export async function getMicroLearningData(
  { id }: { id: string },
  ctx: Context
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: {
      id,
      course: { deletionRequestedAt: null },
      OR: [
        { AND: { status: DB.PublicationStatus.PUBLISHED, isDeleted: false } },
        // if user has access to the microlearning, the query should be enabled for loading the preview
        ...(ctx.user?.sub
          ? [{ permissions: { some: { userId: ctx.user.sub } } }]
          : []),
      ],
    },
    include: {
      course: true,
      stacks: {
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

  if (!microLearning) return null

  const now = new Date()
  const checkInstances = microLearning.stacks.flatMap((stack) =>
    stack.elements.map((instance) => ({
      id: instance.id,
      microLearningId: microLearning.id,
      elementType: instance.elementType,
      elementData: instance.elementData,
    }))
  )
  let checkInstanceIds = new Set<number>()

  if (
    ctx.user?.role === DB.UserRole.PARTICIPANT &&
    ctx.activityArtifactRuntime &&
    microLearning.status === DB.PublicationStatus.PUBLISHED &&
    !microLearning.isDeleted &&
    microLearning.scheduledStartAt <= now &&
    microLearning.scheduledEndAt >= now &&
    hasActivityArtifactPin(checkInstances)
  ) {
    const participation = await ctx.prisma.participation.findUnique({
      where: {
        courseId_participantId: {
          courseId: microLearning.courseId,
          participantId: ctx.user.sub,
        },
      },
      select: { id: true },
    })
    if (participation) {
      checkInstanceIds = await getActivityArtifactCheckInstanceIds(
        checkInstances,
        ctx.prisma
      )
    }
  }

  return {
    ...microLearning,
    stacks:
      checkInstanceIds.size > 0
        ? microLearning.stacks.map((stack) => ({
            ...stack,
            elements: stack.elements.map((instance) =>
              checkInstanceIds.has(instance.id)
                ? { ...instance, checkActivityArtifact: true }
                : instance
            ),
          }))
        : microLearning.stacks,
    isOwner:
      ctx.user?.sub &&
      (ctx.user.role === DB.UserRole.USER ||
        ctx.user.role === DB.UserRole.ADMIN)
        ? ctx.user.sub === microLearning.ownerId
        : false,
  }
}

export async function getMicroLearningEvaluation(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: {
      id,
      status: {
        in: [DB.PublicationStatus.PUBLISHED, DB.PublicationStatus.ENDED],
      },
      isDeleted: false,
      course: { deletionRequestedAt: null },
    },
    include: {
      stacks: {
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

  if (!microLearning) {
    return null
  }

  // compute evaluation
  const stackEvaluation = computeStackEvaluation(microLearning.stacks)

  return {
    id: microLearning.id,
    name: microLearning.name,
    displayName: microLearning.displayName,
    description: microLearning.description,
    courseId: microLearning.courseId,
    results: stackEvaluation,
  }
}

export async function getSingleMicroLearning(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: {
      id,
      isDeleted: false,
      course: { deletionRequestedAt: null },
    },
    include: {
      course: true,
      stacks: {
        include: { elements: { orderBy: { order: 'asc' } } },
        orderBy: { order: 'asc' },
      },
    },
  })

  return microLearning
}

export async function getCoursePublishedMicroLearnings(
  { courseId }: { courseId: string },
  ctx: Context
) {
  const course = await ctx.prisma.course.findUnique({
    where: { id: courseId, deletionRequestedAt: null },
    include: {
      microLearnings: {
        where: { status: DB.PublicationStatus.PUBLISHED, isDeleted: false },
        orderBy: { createdAt: 'asc' },
      },
    },
  })

  return course?.microLearnings
    ? (course.microLearnings.map((quiz) => ({
        ...quiz,
        course: {
          ...course,
          microLearnings: undefined, // remove microLearnings to avoid circular reference
        },
      })) ?? [])
    : []
}

export async function markMicroLearningCompleted(
  { courseId, id }: { courseId: string; id: string },
  ctx: ContextWithUser
) {
  return ctx.prisma.participation.update({
    where: {
      courseId_participantId: {
        courseId,
        participantId: ctx.user.sub,
      },
    },
    data: {
      completedMicroLearnings: {
        push: id,
      },
    },
  })
}

interface ManipulateMicroLearningArgs {
  id?: string
  name: string
  displayName: string
  description?: string | null
  stacks: ElementStackInput[]
  courseId: string
  multiplier: number
  startDate: Date
  endDate: Date
}

export async function manipulateMicroLearning(
  {
    id,
    name,
    displayName,
    description,
    stacks,
    courseId,
    multiplier,
    startDate,
    endDate,
  }: ManipulateMicroLearningArgs,
  ctx: ContextWithUser,
  transactionPrisma?: PrismaTransactionClient
) {
  const prisma = transactionPrisma ?? ctx.prisma

  // in EDIT mode - validate that the microlearning exists and is not published
  let existingActivity: DB.MicroLearning | null = null
  if (id) {
    existingActivity = await prisma.microLearning.findUnique({
      where: {
        id,
        isDeleted: false,
      },
    })

    if (!existingActivity) {
      throw new GraphQLError('Microlearning not found')
    }
    if (
      existingActivity.status === DB.PublicationStatus.PUBLISHED ||
      existingActivity.status === DB.PublicationStatus.ENDED
    ) {
      throw new GraphQLError('Cannot edit a published or ended microlearning')
    }
  }

  // get the course to which the microlearning should be assigned
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { isGamificationEnabled: true, isAssessmentEnabled: true },
  })

  if (!course) {
    throw new GraphQLError('Course not found')
  }

  // get required splits of instances based on provided stacks values
  const {
    persistentInstanceIds,
    persistentInstances,
    persistentInstanceOrderMap,
    duplicationInstances,
    elementMap,
    anyInstanceOutdated,
  } = await splitActivityInstances({ stacksOrBlocks: stacks }, ctx, prisma)

  // in EDIT mode - check which instances and stacks should be removed
  let instancesToDelete: number[] = []
  let unlinkedElementIds: number[] = [] // ids of all elements, which will no longer require a derived permissions link to the activity
  let stacksToDelete: number[] = []
  if (id) {
    const instances = await prisma.elementInstance.findMany({
      where: {
        id: { notIn: persistentInstanceIds },
        elementStack: {
          microLearningId: id,
        },
      },
    })

    const stacks = await prisma.elementStack.findMany({
      where: {
        microLearningId: id,
      },
    })

    instancesToDelete = instances.map((instance) => instance.id)
    unlinkedElementIds = instances.map((instance) => instance.elementId)
    stacksToDelete = stacks.map((stack) => stack.id)
  }

  const createOrUpdateJSON = {
    name: name.trim(),
    displayName: displayName.trim(),
    description,
    pointsMultiplier: multiplier,
    scheduledStartAt: dayjs(startDate).toDate(),
    scheduledEndAt: dayjs(endDate).toDate(),
    areInstancesOutdated: anyInstanceOutdated,
    isGamificationEnabled: course.isGamificationEnabled,
    isAssessmentEnabled: course.isAssessmentEnabled,
    reviewStatus:
      existingActivity?.courseId !== courseId
        ? DB.ReviewStatus.INCOMPLETE
        : existingActivity?.reviewStatus === DB.ReviewStatus.REVIEWED
          ? DB.ReviewStatus.MODIFIED_AFTER_REVIEW
          : undefined,
    stacks: {
      create: stacks.map((stack) => {
        return {
          type: DB.ElementStackType.MICROLEARNING,
          order: stack.order,
          displayName: stack.displayName?.trim() ?? '',
          description: stack.description ?? '',
          elements: {
            connectOrCreate: stack.elements.map((instance) =>
              getActivityInstanceConnectOrCreate({
                instance,
                instanceType: DB.ElementInstanceType.MICROLEARNING,
                activityMultiplier: multiplier,
                persistentInstances,
                duplicationInstances,
                elementMap,
                userId: ctx.user.sub,
              })
            ),
          },
        }
      }),
    },
    course: { connect: { id: courseId } },
  }

  const persistMicroLearning = async (prisma: PrismaTransactionClient) => {
    // delete all instances that are not used anymore
    await prisma.elementInstance.deleteMany({
      where: {
        id: { in: instancesToDelete },
      },
    })

    // disconnect all instances that should be kept in edit mode and set new order value (to satisfy uniqueness constraints)
    for (const instance of persistentInstances) {
      const elementMultiplier =
        'pointsMultiplier' in instance.elementData
          ? ((instance.elementData.pointsMultiplier as number) ?? 1)
          : 1

      await prisma.elementInstance.update({
        where: {
          id: instance.id,
        },
        data: {
          elementStackId: null,
          order: persistentInstanceOrderMap[instance.id],
          options: {
            ...instance.options,
            pointsMultiplier: multiplier * elementMultiplier,
          },
        },
      })
    }

    // delete all stacks
    await prisma.elementStack.deleteMany({
      where: {
        id: { in: stacksToDelete },
      },
    })

    const upsertedMicrolearning = await prisma.microLearning.upsert({
      where: { id: id ?? uuidv4() },
      create: {
        ...createOrUpdateJSON,
        owner: { connect: { id: ctx.user.sub } }, // only connect the owner during activity creation (not editing)!
      },
      update: createOrUpdateJSON,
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
        stacks: {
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

    await recomputeDerivedPermissions(
      { microLearningId: upsertedMicrolearning.id },
      prisma
    )
    await assertActivityArtifactPinsAccessible(upsertedMicrolearning.id, prisma)

    return upsertedMicrolearning
  }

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
  } = await persistActivityWithPermissions({
    persist: persistMicroLearning,
    invalidateTypename: 'MicroLearning',
    invalidateId: id,
    ctx,
    transactionPrisma,
  })

  return {
    id: activity.id,
    templateId: activity.templateInfo?.id ?? null,
    name: activity.name,
    displayName: activity.displayName,
    reviewStatus: activity.reviewStatus,
    type: ActivityType.MICRO_LEARNING,
    status: activity.status,
    courseId: activity.course?.id,
    courseName: activity.course?.name,
    courseLanguage: activity.course?.language,
    courseStartDate: activity.course?.startDate,
    numOfStacks: activity.stacks.length,
    numOfElements: activity.stacks.reduce(
      (acc, block) => acc + block._count.elements,
      0
    ),
    scheduledStartAt: activity.scheduledStartAt,
    scheduledEndAt: activity.scheduledEndAt,
    permissionLevel,
    derivedAccess: derived,
    areInstancesOutdated: activity.areInstancesOutdated,
    isGamificationEnabled: activity.isGamificationEnabled,
    isAssessmentEnabled: activity.isAssessmentEnabled,
    numSharedUsers: id ? activity._count.permissions - 1 : 0,
    isOwner,
    isManager,
    isEditor,
    isExecutor,
    isShared,
    isRemovable,
    isActivityReviewer: activity.course._count.permissions > 0,
    sharingType,
    updatedAt: activity.updatedAt,
  }
}

export async function publishMicroLearning(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: { id, isDeleted: false, status: DB.PublicationStatus.DRAFT },
  })

  if (!microLearning) {
    return null
  }

  const now = new Date()
  const schedulePublication = microLearning.scheduledStartAt > now
  const endPublication = microLearning.scheduledEndAt < now

  if (schedulePublication) {
    await assertActivityArtifactPinsPublishable(
      id,
      ctx.activityArtifactRuntime,
      ctx.featureFlags,
      ctx.prisma
    )
  }

  if (schedulePublication) {
    // schedule the task to publish the microlearning at the scheduled start date (as well as a completion task)
    try {
      // schedule hatchet task for automated publication
      const publicationTask =
        await ctx.tasks.publishScheduledMicroLearning.schedule(
          microLearning.scheduledStartAt,
          { microLearningId: microLearning.id }
        )
      const publicationTaskId = publicationTask.metadata.id

      // schedule hatchet task for automated ending
      const completionTask = await ctx.tasks.endExpiredMicroLearning.schedule(
        microLearning.scheduledEndAt,
        { microLearningId: microLearning.id }
      )
      const completionTaskId = completionTask.metadata.id

      // set the status of the microlearning to scheduled and store the hatchet task ID
      const updatedMicroLearning = await ctx.prisma.microLearning.update({
        where: { id },
        data: {
          status: DB.PublicationStatus.SCHEDULED,
          scheduledPublicationTaskId: publicationTaskId,
          scheduledCompletionTaskId: completionTaskId,
        },
      })

      ctx.emitter.emit('invalidate', { typename: 'MicroLearning', id })
      return updatedMicroLearning
    } catch (error) {
      console.error(`Failed to schedule task for microlearning ${id}:`, error)
      return null
    }
  } else if (endPublication) {
    // if the scheduled end date is in the past, set the status to ended
    const updatedMicroLearning = await ctx.prisma.microLearning.update({
      where: { id },
      data: { status: DB.PublicationStatus.ENDED },
    })

    ctx.emitter.emit('invalidate', { typename: 'MicroLearning', id })
    return updatedMicroLearning
  }

  // Bind pinned revisions before scheduling completion or publishing the
  // activity. The publisher accepts a same-pin retry after a failed database
  // update; a different pin fails instead of publishing an unbound instance.
  const bindings = await assignActivityArtifactPinsForPublication(
    id,
    ctx.activityArtifactRuntime,
    ctx.featureFlags,
    ctx.prisma
  )

  // if the start date is in the past, but the end date is in the future, schedule the completion task
  const completionTask = await ctx.tasks.endExpiredMicroLearning.schedule(
    microLearning.scheduledEndAt,
    { microLearningId: microLearning.id }
  )
  const completionTaskId = completionTask.metadata.id

  // if the start date is in the past, directly publish the microlearning
  const updatedMicroLearning = await ctx.prisma.$transaction(async (tx) => {
    await lockActivityArtifactPublication(id, bindings, ctx.featureFlags, tx)
    return tx.microLearning.update({
      where: {
        id,
        isDeleted: false,
        status: DB.PublicationStatus.DRAFT,
        scheduledStartAt: microLearning.scheduledStartAt,
        scheduledEndAt: {
          equals: microLearning.scheduledEndAt,
          gt: new Date(),
        },
      },
      data: {
        status: DB.PublicationStatus.PUBLISHED,
        scheduledCompletionTaskId: completionTaskId,
      },
    })
  })

  ctx.emitter.emit('invalidate', { typename: 'MicroLearning', id })
  return updatedMicroLearning
}

export async function unpublishMicroLearning(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: { id, isDeleted: false, status: DB.PublicationStatus.SCHEDULED },
  })

  if (!microLearning) {
    return null
  }

  // remove the scheduled hatchet publication task, if it exists
  if (microLearning.scheduledPublicationTaskId) {
    try {
      await ctx.hatchet.scheduled.delete(
        microLearning.scheduledPublicationTaskId
      )
    } catch (error) {
      console.error(
        `Failed to delete scheduled publication task for microlearning ${id}:`,
        error
      )
    }
  }

  // remove the scheduled hatchet completion task, if it exists
  if (microLearning.scheduledCompletionTaskId) {
    try {
      await ctx.hatchet.scheduled.delete(
        microLearning.scheduledCompletionTaskId
      )
    } catch (error) {
      console.error(
        `Failed to delete scheduled completion task for microlearning ${id}:`,
        error
      )
    }
  }

  // reset the status of the microlearning to draft
  const updatedMicroLearning = await ctx.prisma.microLearning.update({
    where: { id, status: DB.PublicationStatus.SCHEDULED },
    data: {
      status: DB.PublicationStatus.DRAFT,
      scheduledPublicationTaskId: null,
      scheduledCompletionTaskId: null,
    },
    include: { stacks: { include: { elements: true } } },
  })

  ctx.emitter.emit('invalidate', { typename: 'MicroLearning', id })
  return updatedMicroLearning
}

export async function extendMicroLearning(
  { id, endDate }: { id: string; endDate: Date },
  ctx: ContextWithUser
) {
  // check that the new end date lies in the future
  if (endDate < new Date()) {
    return null
  }

  const microLearning = await ctx.prisma.microLearning.update({
    where: { id, scheduledEndAt: { gt: new Date() }, isDeleted: false },
    data: { scheduledEndAt: endDate },
  })

  if (!microLearning) {
    return null
  }

  // remove the previous scheduled completion task, if it exists and create a new one
  if (microLearning.scheduledCompletionTaskId) {
    try {
      await ctx.hatchet.scheduled.delete(
        microLearning.scheduledCompletionTaskId
      )
    } catch (error) {
      console.error(
        `Failed to delete scheduled completion task for microlearning ${id}:`,
        error
      )
    }
  }
  const completionTask = await ctx.tasks.endExpiredMicroLearning.schedule(
    endDate,
    { microLearningId: microLearning.id }
  )

  // store the task ID of the completion task on the microlearning
  const updatedMicroLearning = await ctx.prisma.microLearning.update({
    where: { id },
    data: { scheduledCompletionTaskId: completionTask.metadata.id },
  })

  return updatedMicroLearning
}

export async function endMicroLearning(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const updatedMicroLearning = await ctx.prisma.microLearning.update({
    where: { id, status: DB.PublicationStatus.PUBLISHED, isDeleted: false },
    data: { status: DB.PublicationStatus.ENDED, scheduledEndAt: new Date() },
  })

  // remove the scheduled completion task, if it exists
  if (updatedMicroLearning.scheduledCompletionTaskId) {
    try {
      await ctx.hatchet.scheduled.delete(
        updatedMicroLearning.scheduledCompletionTaskId
      )
    } catch (error) {
      console.error(
        `Failed to delete scheduled completion task for microlearning ${id}:`,
        error
      )
    }
  }

  ctx.pubSub.publish('microLearningEnded', updatedMicroLearning)
  return updatedMicroLearning
}

export async function changeMicroLearningName(
  { id, name, displayName }: { id: string; name: string; displayName: string },
  ctx: ContextWithUser
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: { id },
  })

  if (!microLearning) return false

  // if both name and displayname remain unchanged, skip the update
  if (
    microLearning.name === name &&
    microLearning.displayName === displayName
  ) {
    return true
  }

  try {
    await ctx.prisma.microLearning.update({
      where: { id },
      data: {
        name,
        displayName,
        reviewStatus:
          microLearning.reviewStatus === DB.ReviewStatus.REVIEWED
            ? DB.ReviewStatus.MODIFIED_AFTER_REVIEW
            : undefined,
      },
    })

    ctx.emitter.emit('invalidate', { typename: 'MicroLearning', id })
    return true
  } catch (error) {
    console.error('Error changing microlearning name:', error)
    return false
  }
}

export async function getMicroLearningSummary(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: { id, course: { deletionRequestedAt: null } },
    include: { stacks: { include: { elements: true } } },
  })

  if (!microLearning) {
    return null
  }

  const { responses, anonymousResponses } = microLearning.stacks.reduce(
    (acc, stack) => {
      const elem_counts = stack.elements.reduce(
        (acc_elem, instance) => {
          acc_elem.responses += instance.results.total
          acc_elem.anonymousResponses += instance.anonymousResults.total
          return acc_elem
        },
        { responses: 0, anonymousResponses: 0 }
      )

      acc.responses += elem_counts.responses
      acc.anonymousResponses += elem_counts.anonymousResponses
      return acc
    },
    { responses: 0, anonymousResponses: 0 }
  )

  return {
    numOfResponses: responses,
    numOfAnonymousResponses: anonymousResponses,
  }
}

export async function deleteMicroLearning(
  {
    id,
    onlyIfUnpublished = false,
  }: { id: string; onlyIfUnpublished?: boolean },
  ctx: ContextWithUser
) {
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: { id },
    include: { responses: true, stacks: { include: { elements: true } } },
  })

  if (!microLearning) {
    return null
  }

  const isUnpublished = UNPUBLISHED_ACTIVITY_STATUSES.includes(
    microLearning.status
  )

  if (onlyIfUnpublished && !isUnpublished) {
    return null
  }

  // if the microlearning is not published yet or has no responses -> hard deletion
  // anonymous results are ignored, since deleting them does not have an impage on data consistency
  if (
    isUnpublished ||
    (!onlyIfUnpublished && microLearning.responses.length === 0)
  ) {
    // Recheck publication status in the delete statement because the initial
    // read can become stale while the user confirms the batch.
    const deletedItem = onlyIfUnpublished
      ? await deleteWithPublicationStatusGuard(() =>
          ctx.prisma.microLearning.delete({
            where: { id, status: { in: UNPUBLISHED_ACTIVITY_STATUSES } },
          })
        )
      : await ctx.prisma.microLearning.delete({ where: { id } })

    if (!deletedItem) {
      return null
    }

    // remove the scheduled publication task, if it exists (should only exist for scheduled microlearnings)
    if (
      deletedItem.scheduledPublicationTaskId &&
      deletedItem.status === DB.PublicationStatus.SCHEDULED
    ) {
      try {
        await ctx.hatchet.scheduled.delete(
          deletedItem.scheduledPublicationTaskId
        )
      } catch (error) {
        console.error(
          `Failed to delete scheduled publication task for microlearning ${id}:`,
          error
        )
      }
    }

    // remove the scheduled completion task, if it exists (should only exist for scheduled/published microlearnings)
    if (
      deletedItem.scheduledCompletionTaskId &&
      (deletedItem.status === DB.PublicationStatus.SCHEDULED ||
        deletedItem.status === DB.PublicationStatus.PUBLISHED)
    ) {
      try {
        await ctx.hatchet.scheduled.delete(
          deletedItem.scheduledCompletionTaskId
        )
      } catch (error) {
        console.error(
          `Failed to delete scheduled completion task for microlearning ${id}:`,
          error
        )
      }
    }

    // update derived permissions on all linked elements (to make sure that invalid derived permissions are also removed)
    // this case cannot be handled by the permissions module, since the microlearning is already hard deleted
    // access requests need to be updated as well, since the derived permissions on elements might have changed
    await propagateActivityToElements(
      { stacks: microLearning.stacks, updateAccessRequests: true },
      ctx.prisma
    )

    ctx.emitter.emit('invalidate', { typename: 'MicroLearning', id })

    return deletedItem
  } else {
    // if the microlearning is published and has responses -> soft deletion
    const updatedMicroLearning = await ctx.prisma.$transaction(
      async (prisma) => {
        // remove the scheduled completion task, if it exists (should only exist for published microlearnings)
        if (
          microLearning.status === DB.PublicationStatus.PUBLISHED &&
          microLearning.scheduledCompletionTaskId
        ) {
          try {
            await ctx.hatchet.scheduled.delete(
              microLearning.scheduledCompletionTaskId
            )
          } catch (error) {
            console.error(
              `Failed to delete scheduled completion task for microlearning ${id}:`,
              error
            )
          }
        }

        const updatedMicroLearning = await prisma.microLearning.update({
          where: { id },
          data: {
            isDeleted: true,
            scheduledCompletionTaskId: null,
            directPermissions: { deleteMany: {} }, // delete all direct permissions on the activity
          },
        })

        // update derived permissions for this microlearning (after soft deletion)
        // this function call automatically includes permission updates for all linked elements
        await recomputeDerivedPermissions(
          { microLearningId: updatedMicroLearning.id },
          prisma
        )

        return updatedMicroLearning
      },
      { timeout: 60000 }
    )

    ctx.emitter.emit('invalidate', { typename: 'MicroLearning', id })
    return updatedMicroLearning
  }
}

export async function removeMicroLearning(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  // verify that the user has a direct permission on the specified microlearning
  const microLearning = await ctx.prisma.microLearning.findUnique({
    where: { id, directPermissions: { some: { userId: ctx.user.sub } } },
  })

  if (!microLearning) {
    return null
  }

  // remove direct permission and recompute derived permissions for this microlarning and user
  await ctx.prisma.$transaction(
    async (prisma) => {
      // remove the direct permission
      await prisma.microLearning.update({
        where: { id },
        data: { directPermissions: { deleteMany: { userId: ctx.user.sub } } },
      })

      // create an audit log entry for the removal
      await prisma.auditLogEntry.create({
        data: {
          type: DB.AuditLogType.PERMISSION_REMOVED,
          objectId: String(id),
          objectType: DB.ObjectType.MICRO_LEARNING,
          sourceUserId: ctx.user.sub,
          message: `User ${ctx.user.sub} removed own permission on ${DB.ObjectType.MICRO_LEARNING} (ID: ${id})`,
        },
      })

      // recompute derived permissions for this microlearning and user
      await recomputeDerivedPermissions(
        { microLearningId: id, userId: ctx.user.sub },
        prisma
      )
    },
    { timeout: 60000 }
  )

  ctx.emitter.emit('invalidate', {
    typename: 'MicroLearning',
    id,
  })

  return id
}

export const handleEndExpiredMicroLearning: HatchetHandlers['handleEndExpiredMicroLearning'] =
  async ({ microLearningId }, globalCtx) => {
    try {
      const [updatedMicroLearning] =
        await globalCtx.prisma.microLearning.updateManyAndReturn({
          where: {
            id: microLearningId,
            isDeleted: false,
            status: {
              in: [
                DB.PublicationStatus.PUBLISHED,
                DB.PublicationStatus.SCHEDULED,
              ],
            },
            scheduledEndAt: { lte: new Date() },
          },
          data: { status: DB.PublicationStatus.ENDED },
        })

      if (!updatedMicroLearning) {
        await sendTeamsNotification({
          scope: 'hatchet/microlearning-end',
          text: `Microlearning with ID ${microLearningId} not found or scheduled end time is not in the past yet.`,
        })
        throw new Error(
          `Microlearning with ID ${microLearningId} not found or scheduled end time is not in the past yet.`
        )
      }

      await sendTeamsNotification({
        scope: 'hatchet/microlearning-end',
        text: `Successfully ended expired microlearning ${updatedMicroLearning.id}`,
      })

      // publish the event to subscribers
      globalCtx.pubSub.publish('microLearningEnded', updatedMicroLearning)
      globalCtx.emitter.emit('invalidate', {
        typename: 'MicroLearning',
        id: updatedMicroLearning.id,
      })

      return true
    } catch (error) {
      console.error('Error ending expired microlearning:', error)
      await sendTeamsNotification({
        scope: 'hatchet/microlearning-end',
        text: `Error ending microlearning with ID ${microLearningId}: ${error}`,
      })
      throw error // rethrow to allow Hatchet to handle retries
    }
  }

export const handlePublishScheduledMicroLearning: HatchetHandlers['handlePublishScheduledMicroLearning'] =
  async ({ microLearningId }, globalCtx) => {
    try {
      // check if the microlearning exists and if its start date is in the past
      const microLearning = await globalCtx.prisma.microLearning.findUnique({
        where: {
          id: microLearningId,
          scheduledStartAt: { lte: new Date() },
          status: DB.PublicationStatus.SCHEDULED,
        },
      })

      if (!microLearning) {
        await sendTeamsNotification({
          scope: 'hatchet/microlearning-start',
          text: `Microlearning with ID ${microLearningId} not found or scheduled start time is not in the past yet.`,
        })
        throw new Error(
          `Microlearning with ID ${microLearningId} not found or scheduled start time is not in the past yet.`
        )
      }

      const bindings = await assignActivityArtifactPinsForPublication(
        microLearningId,
        globalCtx.activityArtifactRuntime,
        globalCtx.featureFlags,
        globalCtx.prisma
      )
      // Publish only while the row is still scheduled at the start time this
      // worker observed. A lecturer returning the activity to draft or
      // rescheduling it concurrently must win over the worker's stale read.
      const publication = await globalCtx.prisma.$transaction(async (tx) => {
        await lockActivityArtifactPublication(
          microLearningId,
          bindings,
          globalCtx.featureFlags,
          tx
        )
        return tx.microLearning.updateMany({
          where: {
            id: microLearningId,
            isDeleted: false,
            status: DB.PublicationStatus.SCHEDULED,
            scheduledEndAt: { gt: new Date() },
            scheduledStartAt: microLearning.scheduledStartAt,
          },
          data: { status: DB.PublicationStatus.PUBLISHED },
        })
      })

      if (publication.count === 0) {
        console.warn(
          `Microlearning ${microLearningId} is no longer scheduled at the expected start time; skipping publication`
        )
        return false
      }

      // send a teams notification
      await sendTeamsNotification({
        scope: 'graphql/publishScheduledMicroLearnings',
        text: `Successfully published scheduled microlearning ${microLearning.id}`,
      })

      // invalidate the cache for the microlearning
      globalCtx.emitter.emit('invalidate', {
        typename: 'MicroLearning',
        id: microLearning.id,
      })

      return true
    } catch (error) {
      console.error('Error publishing scheduled microlearning:', error)
      await sendTeamsNotification({
        scope: 'hatchet/microlearning-start',
        text: `Error publishing microlearning with ID ${microLearningId}: ${error}`,
      })
      throw error // rethrow to allow Hatchet to handle retries
    }
  }
