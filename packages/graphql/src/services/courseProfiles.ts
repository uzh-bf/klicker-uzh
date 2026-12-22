import { Prisma } from '@klicker-uzh/prisma/client'
import type { CourseProfileContent } from '@klicker-uzh/types'
import { parseCourseProfileContent } from '@klicker-uzh/util'
import { GraphQLError } from 'graphql'
import type { ContextWithUser } from '../lib/context.js'
import { assertManageAiEnabled } from '../lib/manageAiFeatureGate.js'

export interface ICourseProfile {
  courseId: string
  version: number
  draft: CourseProfileContent | null
  published: CourseProfileContent | null
  publishedAt: Date | null
}

function conflict() {
  return new GraphQLError(
    'The course profile has changed since it was opened',
    {
      extensions: { code: 'COURSE_PROFILE_EDIT_CONFLICT' },
    }
  )
}

function parseInput(content: unknown): CourseProfileContent {
  try {
    return parseCourseProfileContent(content)
  } catch (error) {
    throw new GraphQLError((error as Error).message, {
      extensions: { code: 'COURSE_PROFILE_INVALID' },
    })
  }
}

export async function getCourseProfile(
  { courseId }: { courseId: string },
  ctx: ContextWithUser
): Promise<ICourseProfile | null> {
  return await ctx.prisma.courseProfile.findUnique({ where: { courseId } })
}

/**
 * Replaces the whole profile content, either as a draft or as the published
 * version. An expected version of 0 means that no profile exists yet.
 */
export async function saveCourseProfile(
  {
    courseId,
    expectedVersion,
    content,
    publish,
  }: {
    courseId: string
    expectedVersion: number
    content: unknown
    publish: boolean
  },
  ctx: ContextWithUser
): Promise<ICourseProfile> {
  await assertManageAiEnabled(ctx)

  const parsed = parseInput(content)
  const data = publish
    ? { draft: Prisma.DbNull, published: parsed, publishedAt: new Date() }
    : { draft: parsed }

  if (expectedVersion === 0) {
    try {
      return await ctx.prisma.courseProfile.create({
        data: { courseId, ...data },
      })
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw conflict()
      }
      throw error
    }
  }

  const [profile] = await ctx.prisma.courseProfile.updateManyAndReturn({
    where: { courseId, version: expectedVersion },
    data: { ...data, version: { increment: 1 } },
  })
  if (!profile) throw conflict()
  return profile
}

/**
 * Copies the profile to a duplicated course as a draft, so that nothing steers
 * the new course before its lecturer has reviewed it. The week plan stays
 * behind because it belongs to the old semester.
 */
export async function copyCourseProfileAsDraft(
  {
    sourceCourseId,
    targetCourseId,
  }: { sourceCourseId: string; targetCourseId: string },
  prisma: Prisma.TransactionClient
) {
  const source = await prisma.courseProfile.findUnique({
    where: { courseId: sourceCourseId },
  })
  const content = source?.draft ?? source?.published
  if (!content) return

  await prisma.courseProfile.create({
    data: { courseId: targetCourseId, draft: { ...content, topics: [] } },
  })
}
