import { type CourseArtifact, Prisma } from '@klicker-uzh/prisma/client'
import { signJWT } from '@klicker-uzh/util'
import {
  ArtifactServiceError,
  courseArtifactVisibleTo,
  createArtifactServiceClient,
  isArtifactServiceConfigured,
} from '@klicker-uzh/util/artifact-service'
import { GraphQLError } from 'graphql'
import type { ContextWithUser } from '../lib/context.js'
import { getParticipantCourseChatbots } from './chatbots.js'

const MAX_TITLE_LENGTH = 200
const MAX_INSTRUCTIONS_LENGTH = 5_000
const MAX_FEEDBACK_LENGTH = 5_000
const MAX_POINTS = 1_000
// the scope that the chat app accepts for one participant and one chatbot
const PWA_CHAT_EMBED_SESSION_SCOPE = 'PWA_CHAT_EMBED_SESSION'
// longer than the time the chat app gives the model
const REPLY_TIMEOUT_MS = 70_000

function artifactError(message: string, code: string) {
  return new GraphQLError(message, { extensions: { code } })
}

const notFound = () =>
  artifactError('Artifact not found.', 'ARTIFACT_NOT_FOUND')

const alreadyAdded = () =>
  artifactError(
    'This artifact is already part of the course.',
    'ARTIFACT_ALREADY_ADDED'
  )

/** Without its settings the feature is off, also for links saved earlier. */
function checkFeature() {
  if (!isArtifactServiceConfigured()) throw notFound()
}

/** Refusals of the service keep their code, so that clients can explain them. */
async function callService<T>(call: Promise<T>): Promise<T> {
  try {
    return await call
  } catch (error) {
    if (error instanceof ArtifactServiceError)
      throw artifactError(error.message, `ARTIFACT_${error.code.toUpperCase()}`)
    throw error
  }
}

// The caller must have checked the course permission of the user before.
function asLecturer(ctx: ContextWithUser, courseId?: string) {
  return createArtifactServiceClient({
    id: ctx.user.sub,
    role: 'lecturer',
    courseId,
  })
}

// The caller must have checked the participation of the user before.
function asParticipant(ctx: ContextWithUser, courseId: string) {
  return createArtifactServiceClient({
    id: ctx.user.sub,
    role: 'participant',
    courseId,
  })
}

function checkText(
  value: string | null | undefined,
  maxLength: number
): string | null {
  const text = value?.trim() || null
  if (text && text.length > maxLength)
    throw artifactError('The text is too long.', 'ARTIFACT_INVALID_REQUEST')
  return text
}

// ----- Lecturers -----

export async function getUserArtifacts(ctx: ContextWithUser) {
  if (!isArtifactServiceConfigured()) return []
  const { artifacts } = await callService(asLecturer(ctx).list({ limit: 100 }))
  return artifacts.filter((artifact) => !artifact.blocked)
}

const lecturerInclude = {
  _count: { select: { works: { where: { handedInAt: { not: null } } } } },
} satisfies Prisma.CourseArtifactInclude

type CourseArtifactWithCount = Prisma.CourseArtifactGetPayload<{
  include: typeof lecturerInclude
}>

export type ICourseArtifact = CourseArtifact & { numOfHandIns: number }

const toLecturerArtifact = ({
  _count,
  ...artifact
}: CourseArtifactWithCount): ICourseArtifact => ({
  ...artifact,
  numOfHandIns: _count.works,
})

export async function getCourseArtifacts(
  { courseId }: { courseId: string },
  ctx: ContextWithUser
) {
  if (!isArtifactServiceConfigured()) return []
  const artifacts = await ctx.prisma.courseArtifact.findMany({
    where: { courseId },
    include: lecturerInclude,
    orderBy: { createdAt: 'desc' },
  })
  return artifacts.map(toLecturerArtifact)
}

async function findCourseArtifact(
  { courseId, id }: { courseId: string; id: string },
  ctx: ContextWithUser
) {
  checkFeature()
  const artifact = await ctx.prisma.courseArtifact.findFirst({
    where: { id, courseId },
  })
  if (!artifact) throw notFound()
  return artifact
}

export type AddCourseArtifactArgs = {
  courseId: string
  title: string
  instructions?: string | null
  artifactId?: string | null
  html?: string | null
  isHandInEnabled: boolean
  handInDeadline?: Date | null
}

export async function addCourseArtifact(
  args: AddCourseArtifactArgs,
  ctx: ContextWithUser
) {
  checkFeature()
  const { courseId } = args
  const title = checkText(args.title, MAX_TITLE_LENGTH)
  const instructions = checkText(args.instructions, MAX_INSTRUCTIONS_LENGTH)
  if (!title || !args.artifactId === !args.html)
    throw artifactError(
      'Give a title and either an artifact or an HTML page.',
      'ARTIFACT_INVALID_REQUEST'
    )

  const course = await ctx.prisma.course.findUnique({
    where: { id: courseId, deletionRequestedAt: null },
    select: { isAssessmentEnabled: true },
  })
  if (!course) throw notFound()
  if (course.isAssessmentEnabled)
    throw artifactError(
      'Artifacts are not available in assessment courses.',
      'ARTIFACT_ASSESSMENT_COURSE'
    )

  const service = asLecturer(ctx, courseId)
  const source = args.artifactId
    ? await callService(service.get(args.artifactId)).then((artifact) => ({
        artifactId: artifact.id,
        revisionId: artifact.revisionId,
      }))
    : await callService(service.create({ title, html: args.html! }))

  const existing = await ctx.prisma.courseArtifact.findFirst({
    where: { courseId, artifactId: source.artifactId, withdrawnAt: null },
    select: { id: true },
  })
  if (existing) throw alreadyAdded()

  const deployment = await callService(
    service.publishInCourse(source.artifactId, source.revisionId)
  )
  const created = await ctx.prisma.courseArtifact
    .create({
      data: {
        courseId,
        title,
        instructions,
        artifactId: source.artifactId,
        revisionId: deployment.revisionId,
        deploymentId: deployment.id,
        isHandInEnabled: args.isHandInEnabled,
        handInDeadline: args.isHandInEnabled ? args.handInDeadline : null,
        addedById: ctx.user.sub,
      },
      include: lecturerInclude,
    })
    .catch((error) => {
      // another lecturer added it in the meantime
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw alreadyAdded()
      throw error
    })
  return toLecturerArtifact(created)
}

/** Shows the latest version of the artifact. Existing remixes stay as they are. */
export async function updateCourseArtifactVersion(
  args: { courseId: string; id: string },
  ctx: ContextWithUser
) {
  const artifact = await findCourseArtifact(args, ctx)
  if (artifact.withdrawnAt) throw notFound()
  const service = asLecturer(ctx, artifact.courseId)
  const latest = await callService(service.get(artifact.artifactId))
  const deployment = await callService(
    service.publishInCourse(artifact.artifactId, latest.revisionId)
  )
  const updated = await ctx.prisma.courseArtifact.update({
    where: { id: artifact.id },
    data: { revisionId: deployment.revisionId, deploymentId: deployment.id },
    include: lecturerInclude,
  })
  return toLecturerArtifact(updated)
}

export async function withdrawCourseArtifact(
  args: { courseId: string; id: string },
  ctx: ContextWithUser
) {
  const artifact = await findCourseArtifact(args, ctx)
  const withdrawn = await ctx.prisma.courseArtifact.update({
    where: { id: artifact.id },
    data: { withdrawnAt: artifact.withdrawnAt ?? new Date() },
    include: lecturerInclude,
  })
  // Klicker already refuses access from here on. Only the owner of the artifact
  // can also end its publication, so another lecturer's request may be refused.
  try {
    await asLecturer(ctx, artifact.courseId).unpublish(artifact.deploymentId)
  } catch (error) {
    if (!(error instanceof ArtifactServiceError)) throw error
    console.warn('Artifact publication not ended', { code: error.code })
  }
  return toLecturerArtifact(withdrawn)
}

export async function openCourseArtifact(
  args: { courseId: string; id: string },
  ctx: ContextWithUser
) {
  const artifact = await findCourseArtifact(args, ctx)
  if (artifact.withdrawnAt) throw notFound()
  return callService(
    asLecturer(ctx, artifact.courseId).view(artifact.deploymentId)
  )
}

const handInSelect = {
  id: true,
  handedInAt: true,
  handedInVersion: true,
  handedInRevisionId: true,
  points: true,
  feedback: true,
  reviewedAt: true,
  participant: { select: { username: true } },
} satisfies Prisma.CourseArtifactWorkSelect

export type ICourseArtifactHandIn = Prisma.CourseArtifactWorkGetPayload<{
  select: typeof handInSelect
}>

export async function getCourseArtifactHandIns(
  { courseId, id }: { courseId: string; id: string },
  ctx: ContextWithUser
) {
  if (!isArtifactServiceConfigured()) return []
  return ctx.prisma.courseArtifactWork.findMany({
    where: {
      handedInAt: { not: null },
      courseArtifact: { id, courseId },
    },
    select: handInSelect,
    orderBy: { handedInAt: 'asc' },
  })
}

export async function openCourseArtifactHandIn(
  { courseId, handInId }: { courseId: string; handInId: string },
  ctx: ContextWithUser
) {
  checkFeature()
  const work = await ctx.prisma.courseArtifactWork.findFirst({
    where: { id: handInId, courseArtifact: { courseId } },
    select: { handedInRevisionId: true },
  })
  if (!work?.handedInRevisionId) throw notFound()
  return callService(
    asLecturer(ctx, courseId).viewHandIn(work.handedInRevisionId)
  )
}

export async function reviewCourseArtifactHandIn(
  args: {
    courseId: string
    handInId: string
    revisionId: string
    points?: number | null
    feedback?: string | null
  },
  ctx: ContextWithUser
) {
  checkFeature()
  const feedback = checkText(args.feedback, MAX_FEEDBACK_LENGTH)
  const points = args.points ?? null
  if (
    points !== null &&
    !(Number.isFinite(points) && points >= 0 && points <= MAX_POINTS)
  )
    throw artifactError('Invalid points.', 'ARTIFACT_INVALID_REQUEST')

  // The revision ties the review to the version the lecturer has looked at.
  const { count } = await ctx.prisma.courseArtifactWork.updateMany({
    where: {
      id: args.handInId,
      handedInRevisionId: args.revisionId,
      courseArtifact: { courseId: args.courseId },
    },
    data: { points, feedback, reviewedAt: new Date() },
  })
  if (count === 0)
    throw artifactError(
      'The student handed in another version. Open it again.',
      'ARTIFACT_HAND_IN_CHANGED'
    )
  return ctx.prisma.courseArtifactWork.findUniqueOrThrow({
    where: { id: args.handInId },
    select: handInSelect,
  })
}

// ----- Participants -----

const participantSelect = (participantId: string) =>
  ({
    id: true,
    courseId: true,
    title: true,
    instructions: true,
    deploymentId: true,
    isHandInEnabled: true,
    handInDeadline: true,
    works: {
      where: { participantId },
      select: {
        id: true,
        artifactId: true,
        handedInAt: true,
        handedInVersion: true,
        points: true,
        feedback: true,
        reviewedAt: true,
      },
    },
  }) satisfies Prisma.CourseArtifactSelect

type ParticipantRow = Prisma.CourseArtifactGetPayload<{
  select: ReturnType<typeof participantSelect>
}>

export type IParticipantCourseArtifact = Omit<
  ParticipantRow,
  'works' | 'deploymentId'
> & {
  hasRemix: boolean
  isHandInOpen: boolean
  handedInAt: Date | null
  handedInVersion: number | null
  points: number | null
  feedback: string | null
  reviewedAt: Date | null
}

function toParticipantArtifact({
  works,
  deploymentId: _,
  ...artifact
}: ParticipantRow): IParticipantCourseArtifact {
  const work = works[0]
  return {
    ...artifact,
    hasRemix: Boolean(work),
    isHandInOpen: isHandInOpen(artifact) && !work?.reviewedAt,
    handedInAt: work?.handedInAt ?? null,
    handedInVersion: work?.handedInVersion ?? null,
    points: work?.points ?? null,
    feedback: work?.feedback ?? null,
    reviewedAt: work?.reviewedAt ?? null,
  }
}

function isHandInOpen(artifact: {
  isHandInEnabled: boolean
  handInDeadline: Date | null
}) {
  return (
    artifact.isHandInEnabled &&
    (!artifact.handInDeadline || artifact.handInDeadline > new Date())
  )
}

export async function getParticipantCourseArtifacts(
  { courseId }: { courseId: string },
  ctx: ContextWithUser
) {
  if (!isArtifactServiceConfigured()) return []
  const artifacts = await ctx.prisma.courseArtifact.findMany({
    where: { courseId, ...courseArtifactVisibleTo(ctx.user.sub) },
    select: participantSelect(ctx.user.sub),
    orderBy: { createdAt: 'asc' },
  })
  return artifacts.map(toParticipantArtifact)
}

async function findParticipantArtifact(id: string, ctx: ContextWithUser) {
  checkFeature()
  const artifact = await ctx.prisma.courseArtifact.findFirst({
    where: { id, ...courseArtifactVisibleTo(ctx.user.sub) },
    select: participantSelect(ctx.user.sub),
  })
  if (!artifact) throw notFound()
  return artifact
}

export async function getParticipantCourseArtifact(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  return toParticipantArtifact(await findParticipantArtifact(id, ctx))
}

export async function openParticipantCourseArtifact(
  { id, remix }: { id: string; remix: boolean },
  ctx: ContextWithUser
) {
  const artifact = await findParticipantArtifact(id, ctx)
  const service = asParticipant(ctx, artifact.courseId)
  if (!remix) return callService(service.view(artifact.deploymentId))
  const work = artifact.works[0]
  if (!work) throw notFound()
  return callService(service.preview(work.artifactId))
}

/** Creates the participant's own version, or returns the existing one. */
export async function remixCourseArtifact(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const artifact = await findParticipantArtifact(id, ctx)
  if (!artifact.works[0]) {
    const remix = await callService(
      asParticipant(ctx, artifact.courseId).remix(artifact.deploymentId)
    )
    await ctx.prisma.courseArtifactWork.upsert({
      where: {
        courseArtifactId_participantId: {
          courseArtifactId: id,
          participantId: ctx.user.sub,
        },
      },
      create: {
        courseArtifactId: id,
        participantId: ctx.user.sub,
        artifactId: remix.id,
      },
      update: {},
    })
  }
  return getParticipantCourseArtifact({ id }, ctx)
}

export async function handInCourseArtifact(
  { id }: { id: string },
  ctx: ContextWithUser
) {
  const artifact = await findParticipantArtifact(id, ctx)
  const work = artifact.works[0]
  if (!work) throw notFound()
  if (!isHandInOpen(artifact) || work.reviewedAt) throw handInClosed()

  const service = asParticipant(ctx, artifact.courseId)
  const { revisionId } = await callService(service.get(work.artifactId))
  const handedIn = await callService(
    service.handIn(artifact.deploymentId, {
      artifactId: work.artifactId,
      revisionId,
    })
  )
  const { count } = await ctx.prisma.courseArtifactWork.updateMany({
    where: { id: work.id, reviewedAt: null },
    data: {
      handedInAt: new Date(),
      handedInRevisionId: handedIn.revisionId,
      handedInVersion: handedIn.version,
      handedInDigest: handedIn.digest,
      handedInHtml: handedIn.html,
    },
  })
  // reviewed while the student was handing in again
  if (count === 0) throw handInClosed()
  return getParticipantCourseArtifact({ id }, ctx)
}

const REPLY_REFUSALS = [
  'busy',
  'limit',
  'duplicate',
  'disclaimer',
  'not_found',
  'invalid_request',
]

/**
 * Asks the first chatbot of the course for a reply inside an artifact. The
 * chat app owns models and credits, so it does the work and charges the
 * participant; the texts only pass through here.
 */
export async function replyInCourseArtifact(
  args: {
    id: string
    requestId: string
    instructions?: string | null
    messages: { role: string; content: string }[]
  },
  ctx: ContextWithUser
): Promise<string> {
  const { courseId } = await findParticipantArtifact(args.id, ctx)
  const chatbot = (await getParticipantCourseChatbots({ courseId }, ctx))?.[0]
  if (!chatbot)
    throw artifactError(
      'This course has no chatbot.',
      'ARTIFACT_REPLY_NO_CHATBOT'
    )

  const chatOrigin = process.env.APP_ORIGIN_CHAT
  const secret = process.env.APP_SECRET
  if (!chatOrigin || !secret) throw replyUnavailable()
  const token = await signJWT(
    {
      sub: ctx.user.sub,
      scope: PWA_CHAT_EMBED_SESSION_SCOPE,
      chatbotId: chatbot.id,
      courseId,
    },
    secret,
    { expiresIn: '60s' }
  )

  let payload: { text?: unknown; code?: unknown } | null
  try {
    const response = await fetch(
      new URL(`/api/chatbots/${chatbot.id}/artifact-replies`, chatOrigin),
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          courseArtifactId: args.id,
          requestId: args.requestId,
          instructions: args.instructions ?? '',
          messages: args.messages,
        }),
        signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
      }
    )
    payload = await response.json()
  } catch (error) {
    console.error('Artifact reply failed', {
      error: error instanceof Error ? error.name : 'unknown',
    })
    throw replyUnavailable()
  }
  if (typeof payload?.text === 'string') return payload.text
  if (
    typeof payload?.code === 'string' &&
    REPLY_REFUSALS.includes(payload.code)
  )
    throw artifactError(
      'The reply was refused.',
      `ARTIFACT_REPLY_${payload.code.toUpperCase()}`
    )
  throw replyUnavailable()
}

function replyUnavailable() {
  return artifactError(
    'AI replies are not available at the moment.',
    'ARTIFACT_REPLY_UNAVAILABLE'
  )
}

function handInClosed() {
  return artifactError(
    'Handing in is no longer possible.',
    'ARTIFACT_HAND_IN_CLOSED'
  )
}
