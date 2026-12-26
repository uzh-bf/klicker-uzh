import { isDeepStrictEqual } from 'node:util'
import type { PrismaClient } from '@klicker-uzh/prisma/client'
import { z } from 'zod'
import type { LecturerMcpSession } from './auth.js'
import type { LecturerPermissionLevel } from './authorization.js'
import {
  inaccessible,
  optionalSnippet,
  permissionOrDeny,
  toIso,
  truncateText,
} from './service.js'

const MAX_ACTIVITIES = 20
const MAX_QUESTIONS = 50
const QUESTION_SNIPPET_CHARS = 500

const activityTypeSchema = z.enum([
  'LIVE_QUIZ',
  'PRACTICE_QUIZ',
  'MICROLEARNING',
  'GROUP_ACTIVITY',
])

const offsetSchema = z
  .number()
  .int()
  .min(0)
  .default(0)
  .describe('Number of results to skip, to page through a longer list.')

export const courseActivitiesSchema = z.object({
  activityType: activityTypeSchema
    .optional()
    .describe('Optional activity type filter, e.g. PRACTICE_QUIZ.'),
  courseId: z
    .string()
    .guid()
    .describe('Readable course id (uuid) whose activities to list.'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_ACTIVITIES)
    .default(10)
    .describe(`Maximum number of activities to return (1-${MAX_ACTIVITIES}).`),
  offset: offsetSchema,
})

export const activityGetSchema = z.object({
  activityId: z
    .string()
    .guid()
    .describe('Readable activity id (uuid) from the course activity list.'),
  activityType: activityTypeSchema.describe(
    'Type of the activity, as given in the course activity list.'
  ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(MAX_QUESTIONS)
    .default(25)
    .describe(`Maximum number of questions to return (1-${MAX_QUESTIONS}).`),
  offset: offsetSchema,
  onlyDiffering: z
    .boolean()
    .default(false)
    .describe(
      'Return only questions whose copy is not up to date with the question pool.'
    ),
})

type ActivityType = z.infer<typeof activityTypeSchema>

/**
 * How the copy of a question inside an activity relates to the question pool.
 * Editing a question does not change the copies that activities already hold.
 */
type CopyState = 'UP_TO_DATE' | 'OUTDATED' | 'QUESTION_DELETED'

type ActivitySummary = {
  description: string | null
  displayName: string
  endsAt: string | null
  id: string
  name: string
  permissionLevel: LecturerPermissionLevel
  startsAt: string | null
  status: string
  type: ActivityType
  updatedAt: string | null
}

type CourseActivitiesOutput = {
  activities: Array<
    ActivitySummary & {
      outdatedQuestionCount: number
      questionCount: number
    }
  >
  hasMore: boolean
  totalCount: number
}

type ActivityGetOutput = {
  activity: ActivitySummary & {
    courseId: string | null
    questionCount: number
  }
  hasMore: boolean
  matchingCount: number
  questions: Array<{
    changedFields: string[] | null
    contentSnippet: string
    copyState: CopyState
    elementId: number
    name: string
    position: number
    section: number
    type: string
  }>
}

export type CourseContentPrisma = Pick<
  PrismaClient,
  | 'course'
  | 'elementInstance'
  | 'groupActivity'
  | 'liveQuiz'
  | 'microLearning'
  | 'practiceQuiz'
>

export type CourseContentService = {
  getActivity: (
    input: unknown,
    session: LecturerMcpSession
  ) => Promise<ActivityGetOutput>
  listCourseActivities: (
    input: unknown,
    session: LecturerMcpSession
  ) => Promise<CourseActivitiesOutput>
}

type CopiedElement = {
  basePoints?: unknown
  content?: string
  explanation?: string | null
  id?: string
  name?: string
  options?: unknown
  pointsMultiplier?: unknown
}

type ActivityWhere = { courseId: string } | { id: string }

// Answer collections are written into the copied options of the other types,
// so those options never equal the ones in the question pool.
const COMPARABLE_OPTION_TYPES = ['SC', 'MC', 'KPRIM', 'NUMERICAL', 'FREE_TEXT']

function copyState(
  copy: CopiedElement,
  element: { isDeleted: boolean; version: number }
): CopyState {
  if (element.isDeleted) return 'QUESTION_DELETED'
  const copiedVersion = Number(copy.id?.split('-v')[1])
  return copiedVersion < element.version ? 'OUTDATED' : 'UP_TO_DATE'
}

function changedFields(
  copy: CopiedElement,
  element: {
    basePoints: boolean
    content: string
    explanation: string | null
    name: string
    options: unknown
    pointsMultiplier: number
    type: string
  }
): string[] {
  const changes = {
    name: copy.name !== element.name,
    content: copy.content !== element.content,
    explanation:
      element.type !== 'CONTENT' &&
      (copy.explanation ?? null) !== element.explanation,
    options:
      COMPARABLE_OPTION_TYPES.includes(element.type) &&
      !isDeepStrictEqual(copy.options, element.options),
    points:
      copy.basePoints !== element.basePoints ||
      copy.pointsMultiplier !== element.pointsMultiplier,
  }
  return Object.entries(changes).flatMap(([field, changed]) =>
    changed ? [field] : []
  )
}

/** Loads activities the lecturer has a permission on, as Manage does. */
async function loadActivities(
  prisma: CourseContentPrisma,
  type: ActivityType,
  where: ActivityWhere,
  userId: string
) {
  const select = {
    courseId: true,
    createdAt: true,
    description: true,
    displayName: true,
    id: true,
    name: true,
    permissions: { take: 1, where: { userId } },
    status: true,
    updatedAt: true,
  } as const
  const filter = {
    ...where,
    isDeleted: false,
    permissions: { some: { userId } },
  }

  switch (type) {
    case 'LIVE_QUIZ': {
      const rows = await prisma.liveQuiz.findMany({
        select: { ...select, finishedAt: true, startedAt: true },
        where: filter,
      })
      return rows.map(({ finishedAt, startedAt, ...row }) => ({
        ...row,
        endsAt: finishedAt,
        startsAt: startedAt,
        type,
      }))
    }
    case 'PRACTICE_QUIZ': {
      const rows = await prisma.practiceQuiz.findMany({
        select: { ...select, availableFrom: true },
        where: filter,
      })
      return rows.map(({ availableFrom, ...row }) => ({
        ...row,
        endsAt: null,
        startsAt: availableFrom,
        type,
      }))
    }
    case 'MICROLEARNING':
    case 'GROUP_ACTIVITY': {
      const query = {
        select: { ...select, scheduledEndAt: true, scheduledStartAt: true },
        where: filter,
      } as const
      const rows =
        type === 'MICROLEARNING'
          ? await prisma.microLearning.findMany(query)
          : await prisma.groupActivity.findMany(query)
      return rows.map(({ scheduledEndAt, scheduledStartAt, ...row }) => ({
        ...row,
        endsAt: scheduledEndAt,
        startsAt: scheduledStartAt,
        type,
      }))
    }
  }
}

type ActivityRow = Awaited<ReturnType<typeof loadActivities>>[number]

function activitySummary(row: ActivityRow, userId: string): ActivitySummary {
  const { permissionLevel } = permissionOrDeny(row.permissions[0], userId)
  return {
    description: optionalSnippet(row.description, QUESTION_SNIPPET_CHARS),
    displayName: row.displayName,
    endsAt: toIso(row.endsAt),
    id: row.id,
    name: row.name,
    permissionLevel,
    startsAt: toIso(row.startsAt),
    status: row.status,
    type: row.type,
    updatedAt: toIso(row.updatedAt),
  }
}

export function createCourseContentService(
  prisma: CourseContentPrisma
): CourseContentService {
  return {
    async listCourseActivities(input, session) {
      const args = courseActivitiesSchema.parse(input)
      const { userId } = session
      const course = await prisma.course.findFirst({
        select: { permissions: { take: 1, where: { userId } } },
        where: { id: args.courseId, permissions: { some: { userId } } },
      })
      if (!course) inaccessible()
      permissionOrDeny(course.permissions[0], userId)

      const types = args.activityType
        ? [args.activityType]
        : activityTypeSchema.options
      const rows = (
        await Promise.all(
          types.map((type) =>
            loadActivities(prisma, type, { courseId: args.courseId }, userId)
          )
        )
      )
        .flat()
        .sort(
          (a, b) =>
            b.createdAt.getTime() - a.createdAt.getTime() ||
            a.id.localeCompare(b.id)
        )
      const page = rows.slice(args.offset, args.offset + args.limit)

      const ids = page.map(({ id }) => id)
      const instances = await prisma.elementInstance.findMany({
        select: {
          element: { select: { isDeleted: true, version: true } },
          elementBlock: { select: { liveQuizId: true } },
          elementData: true,
          elementStack: {
            select: {
              groupActivityId: true,
              microLearningId: true,
              practiceQuizId: true,
            },
          },
        },
        where: {
          OR: [
            { elementBlock: { liveQuizId: { in: ids } } },
            { elementStack: { groupActivityId: { in: ids } } },
            { elementStack: { microLearningId: { in: ids } } },
            { elementStack: { practiceQuizId: { in: ids } } },
          ],
        },
      })
      const counts = new Map(ids.map((id) => [id, { outdated: 0, total: 0 }]))
      for (const {
        element,
        elementBlock,
        elementData,
        elementStack,
      } of instances) {
        const count = counts.get(
          elementBlock?.liveQuizId ??
            elementStack?.groupActivityId ??
            elementStack?.microLearningId ??
            elementStack?.practiceQuizId ??
            ''
        )
        if (!count) continue
        count.total += 1
        if (copyState(elementData, element) === 'OUTDATED') count.outdated += 1
      }

      return {
        activities: page.map((row) => ({
          ...activitySummary(row, userId),
          outdatedQuestionCount: counts.get(row.id)?.outdated ?? 0,
          questionCount: counts.get(row.id)?.total ?? 0,
        })),
        hasMore: rows.length > args.offset + args.limit,
        totalCount: rows.length,
      }
    },

    async getActivity(input, session) {
      const args = activityGetSchema.parse(input)
      const { userId } = session
      const [row] = await loadActivities(
        prisma,
        args.activityType,
        { id: args.activityId },
        userId
      )
      if (!row) inaccessible()
      const summary = activitySummary(row, userId)

      const instances = await prisma.elementInstance.findMany({
        orderBy: [
          { elementBlock: { order: 'asc' } },
          { elementStack: { order: 'asc' } },
          { order: 'asc' },
        ],
        select: {
          element: {
            select: {
              basePoints: true,
              content: true,
              explanation: true,
              isDeleted: true,
              name: true,
              options: true,
              permissions: { take: 1, where: { userId } },
              pointsMultiplier: true,
              type: true,
              version: true,
            },
          },
          elementBlock: { select: { order: true } },
          elementData: true,
          elementId: true,
          elementStack: { select: { order: true } },
          elementType: true,
        },
        where: {
          LIVE_QUIZ: { elementBlock: { liveQuizId: row.id } },
          PRACTICE_QUIZ: { elementStack: { practiceQuizId: row.id } },
          MICROLEARNING: { elementStack: { microLearningId: row.id } },
          GROUP_ACTIVITY: { elementStack: { groupActivityId: row.id } },
        }[args.activityType],
      })

      const questions = instances
        .map(({ element, elementData, ...instance }, index) => {
          const state = copyState(elementData, element)
          return {
            // The activity shows its own copy. What the pool holds now is
            // only described to lecturers who may read the question there.
            changedFields:
              state === 'OUTDATED' && element.permissions.length > 0
                ? changedFields(elementData, element)
                : null,
            contentSnippet: truncateText(
              elementData.content,
              QUESTION_SNIPPET_CHARS
            ),
            copyState: state,
            elementId: instance.elementId,
            name: elementData.name,
            position: index + 1,
            section:
              (instance.elementBlock ?? instance.elementStack)?.order ?? 0,
            type: instance.elementType,
          }
        })
        .filter(
          ({ copyState: state }) =>
            !args.onlyDiffering || state !== 'UP_TO_DATE'
        )

      return {
        activity: {
          ...summary,
          courseId: row.courseId,
          questionCount: instances.length,
        },
        hasMore: questions.length > args.offset + args.limit,
        matchingCount: questions.length,
        questions: questions.slice(args.offset, args.offset + args.limit),
      }
    },
  }
}
