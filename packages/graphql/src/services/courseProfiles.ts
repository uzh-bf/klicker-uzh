import { Prisma } from '@klicker-uzh/prisma/client'
import {
  COURSE_PROFILE_DOCUMENT_NAME_MAX_LENGTH,
  type CourseProfileContent,
} from '@klicker-uzh/types'
import { parseCourseProfileContent } from '@klicker-uzh/util'
import { GraphQLError } from 'graphql'
import type { ContextWithUser } from '../lib/context.js'
import { assertManageAiEnabled } from '../lib/manageAiFeatureGate.js'
import {
  type CourseDocumentFormat,
  extractCourseProfile as extractFromDocument,
  readCourseDocument,
} from './courseProfileExtraction.js'

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024
const MAX_EXTRACTIONS_PER_WINDOW = 10
const EXTRACTION_WINDOW_SECONDS = 10 * 60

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

function documentError(code: string) {
  return new GraphQLError('The course document could not be processed', {
    extensions: { code: `COURSE_DOCUMENT_${code}` },
  })
}

/** Every extraction costs a model call, so each lecturer gets a limited number. */
async function assertExtractionAllowed(ctx: ContextWithUser) {
  const key = `course-profile-extractions:${ctx.user.sub}`
  await ctx.redisExec.set(key, 0, 'EX', EXTRACTION_WINDOW_SECONDS, 'NX')
  if ((await ctx.redisExec.incr(key)) > MAX_EXTRACTIONS_PER_WINDOW) {
    throw documentError('RATE_LIMITED')
  }
}

/**
 * Proposes a course profile from an uploaded document. Neither the document nor
 * the proposal is stored: the lecturer reviews the proposal and saves it.
 */
export async function extractCourseProfile(
  {
    document,
    format,
    documentName,
  }: {
    document: string
    format: CourseDocumentFormat
    documentName?: string | null
  },
  ctx: ContextWithUser
): Promise<CourseProfileContent> {
  await assertManageAiEnabled(ctx)

  if (Buffer.byteLength(document, 'base64') > MAX_DOCUMENT_BYTES) {
    throw documentError('TOO_LARGE')
  }
  await assertExtractionAllowed(ctx)

  const read = await readCourseDocument(
    new Uint8Array(Buffer.from(document, 'base64')),
    format
  )
  if (!read.ok) throw documentError(read.error)

  try {
    return await extractFromDocument(
      read.document,
      documentName?.trim().slice(0, COURSE_PROFILE_DOCUMENT_NAME_MAX_LENGTH) ||
        null
    )
  } catch (error) {
    // Only the error name: provider errors can repeat the document.
    console.error('Course profile extraction failed', {
      error: error instanceof Error ? error.name : 'unknown',
    })
    throw documentError('EXTRACTION_FAILED')
  }
}

/**
 * Copies the profile to a duplicated course as a draft, so that nothing steers
 * the new course before its lecturer has reviewed it. The week plan and the
 * catalogue link stay behind because they belong to the old semester.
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
    data: {
      courseId: targetCourseId,
      draft: { ...content, topics: [], catalogueUrl: null },
    },
  })
}
