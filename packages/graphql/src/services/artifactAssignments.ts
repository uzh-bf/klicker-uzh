import { createHash } from 'node:crypto'
import { GraphQLError } from 'graphql'
import type {
  ArtifactAssignmentAnswer,
  ArtifactHistoryTurn,
  AssignmentModel,
  HedgingExercise,
} from '@klicker-uzh/types'
import type { PrismaTransactionClient } from '@klicker-uzh/util'
import type { Context, ContextWithUser } from '../lib/context.js'
import {
  sanitizeActivityArtifactPin,
  validateActivityArtifactExercise,
} from '../lib/activityArtifacts.js'
import {
  isParticipantFeatureFlagEnabled,
  requireFeatureFlagAccess,
} from '../lib/featureFlags.js'

function denied(): never {
  throw new GraphQLError('Assignment unavailable', {
    extensions: { code: 'FORBIDDEN' },
  })
}

async function authorizedStarter(
  instanceId: number,
  ctx: Context,
  db: PrismaTransactionClient
) {
  if (
    ctx.user?.role !== 'PARTICIPANT' ||
    !isParticipantFeatureFlagEnabled(ctx, 'activity-artifacts')
  )
    denied()
  const now = new Date()
  const instance = await db.elementInstance.findFirst({
    where: {
      id: instanceId,
      type: 'MICROLEARNING',
      elementType: 'ARTIFACT_ASSIGNMENT',
      elementStack: {
        microLearning: {
          isDeleted: false,
          status: 'PUBLISHED',
          scheduledStartAt: { lte: now },
          scheduledEndAt: { gte: now },
          course: {
            deletionRequestedAt: null,
            participations: {
              some: { participantId: ctx.user.sub, isActive: true },
            },
          },
        },
      },
    },
    include: { elementStack: { include: { microLearning: true } } },
  })
  const activity = instance?.elementStack?.microLearning
  const pin = sanitizeActivityArtifactPin(
    (instance?.elementData.options as { activityArtifact?: unknown })
      ?.activityArtifact
  )
  if (
    !instance ||
    !activity ||
    !pin ||
    !('kind' in pin.exercise) ||
    activity.ownerId !== pin.subject
  )
    denied()
  return {
    pin,
    model: pin.exercise,
    activity,
    instance,
    participantId: ctx.user.sub,
  }
}

function readModel(raw: unknown): AssignmentModel {
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'kind' in raw &&
    raw.kind === 'html-document' &&
    'title' in raw &&
    typeof raw.title === 'string' &&
    raw.title.length > 0 &&
    raw.title.length <= 100 &&
    'html' in raw &&
    typeof raw.html === 'string' &&
    raw.html.trim() &&
    Buffer.byteLength(raw.html) <= 100000
  )
    return { kind: raw.kind, title: raw.title, html: raw.html }

  const model = validateActivityArtifactExercise(raw)
  if (!model || !('kind' in model)) denied()
  return model
}

function proposedModel(
  current: AssignmentModel,
  discount: string | null,
  content: unknown
): AssignmentModel | null {
  const parts = Array.isArray(content) ? content : []
  const result = parts.find(
    (part) =>
      part?.type === 'tool-call' &&
      ['proposeArtifactRevision', 'proposeHedgeEdit'].includes(part.toolName) &&
      !part.isError &&
      part.result?.model
  )?.result
  if (result) return readModel(result.model)
  if (
    current.kind === 'liability-hedge-v1' &&
    (discount === 'flat' || discount === 'spot') &&
    discount !== current.discount
  )
    return { ...current, discount }
  return null
}

async function assignmentHistory(
  db: PrismaTransactionClient,
  instanceId: number,
  participantId: string,
  starterId: string
): Promise<ArtifactHistoryTurn[]> {
  const turns = await db.artifactAssignmentTurn.findMany({
    where: { instanceId, participantId, starterId, beforeHash: { not: null } },
    select: {
      id: true,
      prompts: true,
      beforeHash: true,
      proposalHash: true,
      acceptedId: true,
      dismissed: true,
    },
    orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
  })
  return turns.map((turn) => ({
    id: turn.id,
    prompt: turn.prompts.at(-1) ?? '',
    before: turn.beforeHash!,
    proposed: turn.proposalHash,
    status: turn.acceptedId
      ? 'applied'
      : turn.dismissed
        ? 'declined'
        : turn.proposalHash
          ? 'proposed'
          : 'unchanged',
  }))
}

async function historyPreview(
  db: PrismaTransactionClient,
  instanceId: number,
  participantId: string,
  history: ArtifactHistoryTurn[],
  digest: string
) {
  if (
    !/^[a-f0-9]{64}$/.test(digest) ||
    !history.some((t) => t.before === digest || t.proposed === digest)
  )
    denied()
  const row = await db.artifactHistoryState.findUnique({
    where: {
      instanceId_participantId_digest: { instanceId, participantId, digest },
    },
    select: { thumbnail: true },
  })
  return row?.thumbnail
    ? 'data:image/webp;base64,' + Buffer.from(row.thumbnail).toString('base64')
    : null
}

export async function assignmentStudentPreview(
  instanceId: number,
  digest: string,
  ctx: Context
) {
  const { participantId, pin } = await authorizedStarter(
    instanceId,
    ctx,
    ctx.prisma
  )
  const history = await assignmentHistory(
    ctx.prisma,
    instanceId,
    participantId,
    pin.revisionId
  )
  return {
    thumbnail: await historyPreview(
      ctx.prisma,
      instanceId,
      participantId,
      history,
      digest
    ),
  }
}

export async function assignmentDraft(
  instanceId: number,
  ctx: Context,
  db: PrismaTransactionClient = ctx.prisma,
  includeSource = false
) {
  const { participantId, pin, model, activity } = await authorizedStarter(
    instanceId,
    ctx,
    db
  )
  const history = await assignmentHistory(
    db,
    instanceId,
    participantId,
    pin.revisionId
  )
  const latest = await db.artifactAssignmentRevision.findFirst({
    where: { instanceId, participantId, starterId: pin.revisionId },
    orderBy: { sequence: 'desc' },
  })
  const response = await db.questionResponse.findUnique({
    where: {
      participantId_elementInstanceId: {
        participantId,
        elementInstanceId: instanceId,
      },
    },
    select: { id: true, firstResponse: true },
  })
  // Assignment turns share their IDs with the authenticated course-chat replies.
  const [lastTurn] = await db.$queryRaw<
    Array<{
      id: string
      baseRevision: string
      discount: string | null
      dismissed: boolean
      prompts: string[]
      content: unknown
      threadId: string
      chatbotId: string
    }>
  >`
    SELECT t.id, t."baseRevision", t.discount,t.prompts,t.dismissed, m.content, m."threadId", h."chatbotId"
    FROM "ArtifactAssignmentTurn" t
    JOIN "ChatMessage" m ON m.id=t.id
    JOIN "ChatThread" h ON h.id=m."threadId"
    WHERE t."participantId"=${participantId}::uuid AND t."instanceId"=${instanceId}
      AND h."participantId"=${participantId}::uuid
      AND (t."starterId" IS NULL OR t."starterId"=${pin.revisionId}::uuid)
      AND (t."beforeHash" IS NULL OR t."proposalHash" IS NOT NULL)
    ORDER BY m."createdAt" DESC, m.id DESC LIMIT 1`
  const current = latest ? readModel(latest.model) : model
  const proposal =
    lastTurn && proposedModel(current, lastTurn.discount, lastTurn.content)
  const pending =
    lastTurn &&
    proposal &&
    !lastTurn.dismissed &&
    lastTurn.baseRevision === (latest?.id ?? pin.revisionId)
      ? { id: lastTurn.id, base: lastTurn.baseRevision, model: proposal }
      : null
  const editable = pending?.model ?? current
  const sourceHtml = !includeSource
    ? undefined
    : editable.kind === 'html-document'
      ? editable.html
      : await ctx.activityArtifactRuntime?.getAssignmentSource?.(
          pin,
          latest || pending ? editable : undefined
        )
  const display = {
    sourceHtml,
    history,
    selectedSourceHtml:
      includeSource && pending
        ? current.kind === 'html-document'
          ? current.html
          : await ctx.activityArtifactRuntime?.getAssignmentSource?.(
              pin,
              latest ? current : undefined
            )
        : sourceHtml,
    editPrompts: includeSource && pending ? lastTurn?.prompts : undefined,
    courseId: activity.courseId,
    pending,
    threadId: lastTurn?.threadId ?? null,
    chatbotId: lastTurn?.chatbotId ?? null,
    url: pin.url,
    starterId: pin.revisionId,
    starter: model,
    frameUrl: ctx.activityArtifactRuntime
      ? ctx.activityArtifactRuntime.frameOrigin + '/frame'
      : null,
    submitted: response
      ? { receipt: response.id, answer: response.firstResponse }
      : null,
  }
  return latest
    ? {
        ...display,
        revisionId: latest.id,
        model: readModel(latest.model),
        prompts: latest.prompts,
      }
    : { ...display, revisionId: pin.revisionId, model, prompts: [] }
}

export function requestedHedgeRule(
  prompt: string
): HedgingExercise['discount'] | null {
  if (
    !/\b(add|change|use|switch|replace|compare|discount each)\b/i.test(prompt)
  )
    return null
  const [requested = ''] = prompt.split(
    /\b(?:instead of|rather than|as opposed to)\b/i
  )
  const target =
    requested.match(
      /\b(?:replace|switch|change)\b.+?\b(?:with|to)\b(.+)/i
    )?.[1] ?? requested
  const flat = /flat|(?:one|single) rate/i.test(target)
  const spot =
    /spot|maturity-specific|at (?:its|each) maturity/i.test(target) ||
    (!flat && /maturit|twist|steepen/i.test(target))
  if (flat === spot) return null
  return flat ? 'flat' : 'spot'
}

export async function assignmentTurn(
  args: {
    instanceId: number
    baseRevision: string
    prompt: string
    previous?: string | null
  },
  ctx: Context,
  db: PrismaTransactionClient = ctx.prisma,
  turnId?: string
) {
  const draft = await assignmentDraft(args.instanceId, ctx, db)
  if (draft.model.kind !== 'liability-hedge-v1')
    throw Error('Open this revision in course chat.')
  if (draft.revisionId !== args.baseRevision)
    throw new Error('The draft changed. Reopen the preview.')
  const participantId = ctx.user!.sub
  const { instanceId, baseRevision, prompt } = args
  if (!prompt.trim() || prompt.length > 2000)
    throw new Error('Enter a modelling question or change.')
  const previous = args.previous
    ? await db.artifactAssignmentTurn.findFirst({
        where: {
          id: args.previous,
          instanceId,
          participantId,
          baseRevision,
          discount: null,
        },
      })
    : null
  if (args.previous && !previous) denied()
  const prompts = [...(previous?.prompts ?? draft.prompts), prompt]
  if (prompts.length > 40)
    throw new Error('This assignment supports up to 40 prompts per revision.')
  // This bounded local tutor demonstrates the edit contract without a model endpoint.
  const discount = requestedHedgeRule(prompt)
  const turn = await db.artifactAssignmentTurn.create({
    data: {
      id: turnId,
      instanceId,
      participantId,
      baseRevision,
      prompts,
      discount,
    },
  })
  return {
    turnId: turn.id,
    prompts,
    model: discount ? { ...draft.model, discount } : null,
    message:
      discount === draft.model.discount
        ? 'Your current model already uses that rule.'
        : discount
          ? 'Compare the proposed discount rule with your current model in the canvas, then choose the version you want to use.'
          : 'The initial hedge fixes the two bond notionals. How should each cash flow be discounted when the curve twists?',
  }
}

export async function courseChatAssignmentTurn(
  args: {
    instanceId: number
    baseRevision: string
    chatbotId: string
    threadId: string
    messageId: string
    replyId: string
    parentId?: string | null
    prompt: string
  },
  ctx: Context
) {
  return ctx.prisma.$transaction(async (db) => {
    const { activity, participantId } = await authorizedStarter(
      args.instanceId,
      ctx,
      db
    )
    const thread = await db.chatThread.findFirst({
      where: {
        id: args.threadId,
        participantId,
        chatbotId: args.chatbotId,
        chatbot: { courseId: activity.courseId, status: 'PUBLISHED' },
      },
    })
    if (!thread) denied()
    if (
      args.parentId &&
      !(await db.chatMessage.findFirst({
        where: { id: args.parentId, threadId: thread.id },
      }))
    )
      denied()
    const prior = args.parentId
      ? await db.artifactAssignmentTurn.findFirst({
          where: {
            id: args.parentId,
            instanceId: args.instanceId,
            participantId,
            baseRevision: args.baseRevision,
            discount: null,
          },
        })
      : null
    const turn = await assignmentTurn(
      { ...args, previous: prior?.id },
      ctx,
      db,
      args.replyId
    )
    await db.chatMessage.create({
      data: {
        id: args.messageId,
        threadId: thread.id,
        parentId: args.parentId,
        role: 'user',
        chatMode: 'tutor',
        content: [{ type: 'text', text: args.prompt }],
      },
    })
    await db.chatMessage.create({
      data: {
        id: args.replyId,
        threadId: thread.id,
        parentId: args.messageId,
        role: 'assistant',
        chatMode: 'tutor',
        creditsUsed: 0,
        content: [{ type: 'text', text: turn.message }],
      },
    })
    await db.chatThread.update({
      where: { id: thread.id },
      data: { updatedAt: new Date() },
    })
    return turn
  })
}

export async function acceptAssignmentEdit(
  args: {
    instanceId: number
    baseRevision: string
    turnId?: string | null
    dismiss?: boolean | null
    manualDiscount?: string | null
  },
  ctx: Context
) {
  return ctx.prisma.$transaction(async (db) => {
    const { participantId, pin, model } = await authorizedStarter(
      args.instanceId,
      ctx,
      db
    )
    const where = {
      instanceId: args.instanceId,
      participantId,
      starterId: pin.revisionId,
    }
    const latest = await db.artifactAssignmentRevision.findFirst({
      where,
      orderBy: { sequence: 'desc' },
    })
    if (args.baseRevision !== (latest?.id ?? pin.revisionId))
      throw new Error('The draft changed. Reopen the preview.')
    if (!!args.turnId === !!args.manualDiscount)
      throw new Error('Select one edit.')
    const turn = args.turnId
      ? await db.artifactAssignmentTurn.findFirst({
          where: {
            id: args.turnId,
            instanceId: args.instanceId,
            participantId,
            baseRevision: args.baseRevision,
          },
        })
      : null
    if (args.dismiss) {
      if (!turn || turn.acceptedId) denied()
      const changed = await db.artifactAssignmentTurn.updateMany({
        where: { id: turn.id, acceptedId: null },
        data: { dismissed: true },
      })
      if (!changed.count) denied()
      return { dismissed: true }
    }
    const current = latest ? readModel(latest.model) : model
    const content = turn
      ? (
          await db.chatMessage.findFirst({
            where: {
              id: turn.id,
              role: 'assistant',
              thread: { participantId },
            },
            select: { content: true },
          })
        )?.content
      : null
    const next = turn
      ? proposedModel(current, turn.discount, content)
      : current.kind === 'liability-hedge-v1' &&
          (args.manualDiscount === 'flat' || args.manualDiscount === 'spot')
        ? { ...current, discount: args.manualDiscount }
        : null
    if (!next || turn?.dismissed) denied()
    const digest = createHash('sha256')
      .update(JSON.stringify(next))
      .digest('hex')
    const row = await db.artifactAssignmentRevision.create({
      data: {
        ...where,
        model: next,
        digest,
        sequence: (latest?.sequence ?? 0) + 1,
        prompts: turn?.prompts ?? latest?.prompts ?? [],
      },
    })
    if (turn) {
      const changed = await db.artifactAssignmentTurn.updateMany({
        where: { id: turn.id, dismissed: false, acceptedId: null },
        data: { acceptedId: row.id },
      })
      if (!changed.count) denied()
    }
    return { revisionId: row.id, digest, model: next, prompts: row.prompts }
  })
}

export async function recordAssignment(
  input: {
    instanceId: number
    revisionId?: string | null
    reflection?: string | null
    stackId: number
    courseId: string
    time: number
    basePoints: number
  },
  ctx: Context,
  db: PrismaTransactionClient
) {
  const { instance, activity, pin, participantId } = await authorizedStarter(
    input.instanceId,
    ctx,
    db
  )
  if (
    instance.elementStackId !== input.stackId ||
    activity.courseId !== input.courseId
  )
    denied()
  if (
    !input.reflection?.trim() ||
    input.reflection.length > 8000 ||
    !input.revisionId
  )
    throw new Error('Select a revision and describe your work.')
  const revision = await db.artifactAssignmentRevision.findFirst({
    where: {
      id: input.revisionId,
      instanceId: instance.id,
      participantId,
      starterId: pin.revisionId,
    },
  })
  if (!revision) denied()
  const answer: ArtifactAssignmentAnswer = {
    revisionId: revision.id,
    digest: revision.digest,
    model: readModel(revision.model),
    reflection: input.reflection,
    prompts: revision.prompts,
    history: await assignmentHistory(
      db,
      instance.id,
      participantId,
      pin.revisionId
    ),
  }
  const participation = await db.participation.findUniqueOrThrow({
    where: {
      courseId_participantId: { courseId: activity.courseId, participantId },
    },
  })
  const ids = {
    elementInstanceId: instance.id,
    participationId: participation.id,
    participantId,
    microLearningId: activity.id,
  }
  const points = instance.options.pointsMultiplier ?? 1
  const pointsAwarded = input.basePoints * points
  const receipt = await db.questionResponse.create({
    data: {
      ...ids,
      courseId: activity.courseId,
      trialsCount: 1,
      totalScore: pointsAwarded,
      totalPointsAwarded: pointsAwarded,
      lastAwardedAt: new Date(),
      averageTimeSpent: input.time,
      lastAnsweredAt: new Date(),
      firstResponse: answer,
      lastResponse: answer,
      firstResponseCorrectness: 'UNGRADED',
      lastResponseCorrectness: 'UNGRADED',
    },
  })
  await db.questionResponseDetail.create({
    data: {
      ...ids,
      response: answer,
      score: pointsAwarded,
      pointsAwarded,
      timeSpent: input.time,
    },
  })
  await db.instanceStatistics.upsert({
    where: { elementInstanceId: instance.id },
    create: { elementInstanceId: instance.id, uniqueParticipantCount: 1 },
    update: { uniqueParticipantCount: { increment: 1 } },
  })
  const total = await db.questionResponse.count({
    where: { elementInstanceId: instance.id },
  })
  await db.elementInstance.update({
    where: { id: instance.id },
    data: { results: { total } },
  })
  return { receipt: receipt.id, pointsAwarded, participantId }
}

export async function assignmentReviewPin(
  instanceId: number,
  ctx: ContextWithUser
) {
  if (ctx.user.role !== 'USER' && ctx.user.role !== 'ADMIN') denied()
  await requireFeatureFlagAccess(ctx, 'activity-artifacts')
  const instance = await ctx.prisma.elementInstance.findFirst({
    where: {
      id: instanceId,
      elementType: 'ARTIFACT_ASSIGNMENT',
      elementStack: {
        microLearning: {
          ownerId: ctx.user.sub,
          isDeleted: false,
          status: { in: ['PUBLISHED', 'ENDED'] },
          course: { deletionRequestedAt: null },
        },
      },
    },
  })
  if (!instance) denied()
  const pin = sanitizeActivityArtifactPin(
    (instance.elementData.options as { activityArtifact?: unknown })
      ?.activityArtifact
  )
  if (!pin) denied()
  return pin
}

export function lecturerRunAllowed(
  answer: ArtifactAssignmentAnswer,
  approvals: string | undefined
) {
  const model = readModel(answer.model)
  if (model.kind !== 'html-document') return true
  const digest = createHash('sha256').update(model.html, 'utf8').digest('hex')
  return (approvals ?? '')
    .split(',')
    .some((entry) => entry.trim() === answer.revisionId + ':' + digest)
}

export async function assignmentAnswers(
  instanceId: number,
  ctx: ContextWithUser,
  receipt?: number | null,
  includeRunnable = false,
  preview?: string | null
) {
  const pin = await assignmentReviewPin(instanceId, ctx)
  if ((preview || includeRunnable) && !receipt) denied()
  const rows = await ctx.prisma.questionResponse.findMany({
    where: { elementInstanceId: instanceId, id: receipt ?? undefined },
    select: { id: true, participantId: true, firstResponse: true },
    orderBy: { id: 'asc' },
  })
  if (preview) {
    const row = rows[0]
    if (!row?.participantId) denied()
    const saved = row.firstResponse as unknown as ArtifactAssignmentAnswer
    return [
      {
        receipt: row.id,
        thumbnail: await historyPreview(
          ctx.prisma,
          instanceId,
          row.participantId,
          saved.history ?? [],
          preview
        ),
      },
    ]
  }
  return rows.map((row) => {
    const answer = row.firstResponse as unknown as ArtifactAssignmentAnswer
    const allowed = lecturerRunAllowed(
      answer,
      process.env.ARTIFACT_REVIEW_APPROVED_REVISIONS
    )
    if (includeRunnable && !allowed) denied()
    return {
      receipt: row.id,
      answer: {
        revisionId: answer.revisionId,
        digest: answer.digest,
        prompts: answer.prompts,
        reflection: answer.reflection,
        ...(receipt && answer.history ? { history: answer.history } : {}),
        ...(includeRunnable ? { model: readModel(answer.model) } : {}),
      },
      runAllowed: allowed,
      starter: pin.exercise,
      url: pin.url,
      frameUrl: ctx.activityArtifactRuntime
        ? ctx.activityArtifactRuntime.frameOrigin + '/frame'
        : null,
    }
  })
}
