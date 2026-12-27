import * as DB from '@klicker-uzh/prisma/client'
import { normalizeEmail } from '@klicker-uzh/util'
import type { Context, ContextWithUser } from '../lib/context.js'

// OLAT course allowlist for LTI launches.
//
// apps/lti forwards the LTI 1.3 context id of every launch. OpenOLAT generates
// one per LTI course element and never shows it in its UI, so contexts are
// learnt from launches: every launch into a course records its context as
// PENDING, and a lecturer approves it. While no context of a course is
// ALLOWED, launches are not restricted (existing embeds keep working). As soon
// as one is ALLOWED, only ALLOWED contexts may log in to and join the course.
// Once a course is restricted, a context launched by one of its lecturers as
// an LMS instructor is allowed automatically, so adding another LTI element to
// an approved OLAT course only needs one launch by the lecturer.

// bound the rows that launches from unknown LMS courses can create
export const MAX_PENDING_LTI_CONTEXTS_PER_COURSE = 100

const MAX_CONTEXT_ID_LENGTH = 255
const MAX_TITLE_LENGTH = 255

const INSTRUCTOR_ROLE_SUFFIXES = [
  'membership#Instructor',
  'membership#Administrator',
]

const LECTURER_PERMISSION_LEVELS: DB.PermissionLevel[] = [
  DB.PermissionLevel.OWNER,
  DB.PermissionLevel.ADMIN,
  DB.PermissionLevel.WRITE,
]

export interface LtiLaunchContext {
  contextId?: string
  contextTitle?: string
  roles?: string[]
  email?: string
}

export type LtiLaunchContextDecision =
  | { allowed: true; restricted: boolean }
  | { allowed: false; contextTitle: string | null }

export function readLtiLaunchContext(
  payload: Record<string, unknown>
): LtiLaunchContext {
  const contextId = boundedString(payload.context_id, MAX_CONTEXT_ID_LENGTH)
  const contextTitle = boundedString(payload.context_title, MAX_TITLE_LENGTH)
  const roles = Array.isArray(payload.roles)
    ? payload.roles.filter((role): role is string => typeof role === 'string')
    : undefined
  const email = typeof payload.email === 'string' ? payload.email : undefined

  return { contextId, contextTitle, roles, email }
}

export function isLtiInstructor(roles: string[] | undefined): boolean {
  if (!roles) return false
  return roles.some((role) =>
    INSTRUCTOR_ROLE_SUFFIXES.some((suffix) => role.endsWith(suffix))
  )
}

async function isCourseLecturerEmail(
  { courseId, email }: { courseId: string; email: string },
  prisma: Context['prisma']
): Promise<boolean> {
  const normalizedEmail = normalizeEmail(email)
  if (!normalizedEmail) return false

  const emailFilter = {
    email: { equals: normalizedEmail, mode: 'insensitive' as const },
  }

  const lecturer = await prisma.course.findFirst({
    where: {
      id: courseId,
      OR: [
        { owner: emailFilter },
        {
          permissions: {
            some: {
              permissionLevel: { in: LECTURER_PERMISSION_LEVELS },
              user: emailFilter,
            },
          },
        },
      ],
    },
    select: { id: true },
  })

  return Boolean(lecturer)
}

// Records the launch context and decides whether an LTI launch may log in to
// (and join) the course. Must run before any participant is resolved.
export async function checkLtiLaunchContext(
  { courseId, launch }: { courseId: string; launch: LtiLaunchContext },
  ctx: Context
): Promise<LtiLaunchContextDecision> {
  const prisma = ctx.prisma
  const now = new Date()

  const allowedCount = await prisma.courseLtiContext.count({
    where: { courseId, status: DB.CourseLtiContextStatus.ALLOWED },
  })
  const restricted = allowedCount > 0

  if (!launch.contextId) {
    if (!restricted) return { allowed: true, restricted }
    console.warn(
      `event=lti_context_rejected courseId=${courseId} reason=missing_context`
    )
    return { allowed: false, contextTitle: null }
  }

  const existing = await prisma.courseLtiContext.findUnique({
    where: {
      courseId_contextId: { courseId, contextId: launch.contextId },
    },
  })

  const autoApprove =
    restricted &&
    existing?.status !== DB.CourseLtiContextStatus.ALLOWED &&
    isLtiInstructor(launch.roles) &&
    typeof launch.email === 'string' &&
    (await isCourseLecturerEmail({ courseId, email: launch.email }, prisma))

  let status: DB.CourseLtiContextStatus | null = existing?.status ?? null

  if (existing) {
    const updated = await prisma.courseLtiContext.update({
      where: { id: existing.id },
      data: {
        lastSeenAt: now,
        title: launch.contextTitle ?? existing.title,
        ...(autoApprove
          ? { status: DB.CourseLtiContextStatus.ALLOWED, autoApproved: true }
          : {}),
      },
    })
    status = updated.status
  } else {
    const pendingCount = autoApprove
      ? 0
      : await prisma.courseLtiContext.count({
          where: { courseId, status: DB.CourseLtiContextStatus.PENDING },
        })

    if (autoApprove || pendingCount < MAX_PENDING_LTI_CONTEXTS_PER_COURSE) {
      const created = await prisma.courseLtiContext.upsert({
        where: {
          courseId_contextId: { courseId, contextId: launch.contextId },
        },
        create: {
          courseId,
          contextId: launch.contextId,
          title: launch.contextTitle ?? null,
          status: autoApprove
            ? DB.CourseLtiContextStatus.ALLOWED
            : DB.CourseLtiContextStatus.PENDING,
          autoApproved: autoApprove,
          firstSeenAt: now,
          lastSeenAt: now,
        },
        // a parallel launch may have inserted the row first; keep the
        // lecturer's automatic approval instead of losing it
        update: {
          lastSeenAt: now,
          ...(autoApprove
            ? { status: DB.CourseLtiContextStatus.ALLOWED, autoApproved: true }
            : {}),
        },
      })
      status = created.status
    }
  }

  if (autoApprove) {
    console.info(
      `event=lti_context_auto_approved courseId=${courseId} contextId=${launch.contextId}`
    )
  }

  if (!restricted || status === DB.CourseLtiContextStatus.ALLOWED) {
    return { allowed: true, restricted }
  }

  console.warn(
    `event=lti_context_rejected courseId=${courseId} contextId=${launch.contextId} reason=not_allowed`
  )
  return { allowed: false, contextTitle: launch.contextTitle ?? null }
}

export async function getCourseLtiContexts(
  { courseId }: { courseId: string },
  ctx: ContextWithUser
) {
  return ctx.prisma.courseLtiContext.findMany({
    where: { courseId },
    orderBy: [{ status: 'asc' }, { lastSeenAt: 'desc' }, { createdAt: 'desc' }],
  })
}

export async function setCourseLtiContextsStatus(
  {
    courseId,
    ids,
    status,
  }: { courseId: string; ids: string[]; status: DB.CourseLtiContextStatus },
  ctx: ContextWithUser
) {
  await ctx.prisma.courseLtiContext.updateMany({
    where: { courseId, id: { in: ids } },
    data: { status, autoApproved: false },
  })

  return getCourseLtiContexts({ courseId }, ctx)
}

export async function addCourseLtiContext(
  {
    courseId,
    contextId,
    title,
  }: { courseId: string; contextId: string; title?: string | null },
  ctx: ContextWithUser
) {
  const normalizedContextId = boundedString(contextId, MAX_CONTEXT_ID_LENGTH)
  if (!normalizedContextId) return null

  await ctx.prisma.courseLtiContext.upsert({
    where: {
      courseId_contextId: { courseId, contextId: normalizedContextId },
    },
    create: {
      courseId,
      contextId: normalizedContextId,
      title: boundedString(title, MAX_TITLE_LENGTH) ?? null,
      status: DB.CourseLtiContextStatus.ALLOWED,
    },
    update: { status: DB.CourseLtiContextStatus.ALLOWED, autoApproved: false },
  })

  return getCourseLtiContexts({ courseId }, ctx)
}

export async function removeCourseLtiContexts(
  { courseId, ids }: { courseId: string; ids: string[] },
  ctx: ContextWithUser
) {
  await ctx.prisma.courseLtiContext.deleteMany({
    where: { courseId, id: { in: ids } },
  })

  return getCourseLtiContexts({ courseId }, ctx)
}

function boundedString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > maxLength) return undefined
  return trimmed
}
