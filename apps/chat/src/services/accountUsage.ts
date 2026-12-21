import { getEffectiveChatAccountUsage, prisma } from '@klicker-uzh/prisma'
import { type ChatUsageClass, Prisma } from '@klicker-uzh/prisma/client'
import {
  DEFAULT_BASE_CHAT_BUDGET_CREDITS,
  getZurichMonthStart,
  isChatUsageClassEntitled,
} from '@klicker-uzh/util'
import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { withTransaction } from '../utils/transactions'
import { CreditsService } from './credits'

const CREDIT_SCALE = 6
const CREDIT_LIMIT = new Prisma.Decimal('1000000000000')
export const CHAT_TURN_ALREADY_COMPLETED_CODE = 'CHAT_TURN_ALREADY_COMPLETED'
export const CHAT_TURN_IN_PROGRESS_CODE = 'CHAT_TURN_IN_PROGRESS'
// Refusal codes for a usage class the account may not reach. Both chat routes
// answer with them so a client can distinguish the class that was closed.
export const CHAT_MODEL_UNAVAILABLE_BASE = 'CHAT_MODEL_UNAVAILABLE_BASE'
export const CHAT_MODEL_UNAVAILABLE_ADVANCED = 'CHAT_MODEL_UNAVAILABLE_ADVANCED'

export function chatModelUnavailableResponse(usageClass: ChatUsageClass) {
  return NextResponse.json(
    {
      error: 'Chat model usage is unavailable',
      code:
        usageClass === 'BASE'
          ? CHAT_MODEL_UNAVAILABLE_BASE
          : CHAT_MODEL_UNAVAILABLE_ADVANCED,
    },
    { status: 403 }
  )
}

export function isChatAccountUsageEnforcementEnabled(): boolean {
  return process.env.CHAT_ACCOUNT_USAGE_ENFORCEMENT_ENABLED === 'true'
}

export function isChatTurnLifecycleWritesEnabled(): boolean {
  return process.env.CHAT_TURN_LIFECYCLE_WRITES_ENABLED === 'true'
}

export class ChatTurnConflictError extends Error {
  readonly code = CHAT_TURN_ALREADY_COMPLETED_CODE

  constructor() {
    super('Chat turn already completed')
    this.name = 'ChatTurnConflictError'
  }
}

export type FinalizeChatTurnInput = {
  ownerId: string
  chatbotId: string
  participantId: string
  usageClass: ChatUsageClass
  threadId: string
  assistantMessageId: string
  lifecycleAttemptId: string | null
  parentId: string | null
  /** Assessment mode: an empty answer stays as a FAILED marker, not deleted. */
  keepFailedMarker?: boolean
  /** Store the answer as FAILED, keeping its content and charging its cost. */
  failed?: boolean
  content: Prisma.InputJsonValue
  chatMode: string | null
  modelId: string | null
  /** Model the gateway reports as having answered, when it reported one. */
  servedModelId?: string | null
  reasoningEffort: string | null
  reasoningContent: string | null
  rawCreditsUsed: number | null
  /**
   * Whether the turn spends the participant's chatbot credits. The free base
   * fallback (GPT-6 Luna) does not; credits are reserved for other models.
   * Defaults to true.
   */
  chargeParticipantCredits?: boolean
  now?: Date
}

export type FinalizeChatTurnResult = {
  outcome: 'completed' | 'duplicate' | 'empty'
  creditsUsed: number | null
}

export type ClaimChatTurnInput = {
  ownerId: string
  chatbotId: string
  threadId: string
  assistantMessageId: string
  parentId: string | null
  allowRegeneration?: boolean
  /**
   * Assessment mode: the conversation is one linear thread. The claim stores
   * the question itself under the thread's current tip, so the client's
   * `parentId` is never used, and serializes concurrent turns of the thread.
   */
  assessmentTurn?: AssessmentTurnInput
}

export type AssessmentTurnInput = {
  userMessage: {
    id: string
    content: string
    chatMode: string | null
    modelId: string | null
  }
  /** An in-progress answer older than this is abandoned and stops blocking. */
  inProgressBoundMs: number
  now?: Date
}

export type StoredConversationMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
}

export type ClaimChatTurnResult =
  | {
      outcome: 'claimed'
      lifecycleAttemptId: string | null
      /** Set for an assessment turn: the model history built from storage. */
      history?: StoredConversationMessage[]
    }
  | { outcome: 'in_progress'; lifecycleAttemptId: null }
  | { outcome: 'completed'; lifecycleAttemptId: null }

export function roundChatUsageCredits(value: number): Prisma.Decimal {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError('Chat usage credits must be finite and non-negative')
  }

  const rounded = new Prisma.Decimal(value.toString()).toDecimalPlaces(
    CREDIT_SCALE,
    Prisma.Decimal.ROUND_HALF_UP
  )
  if (rounded.greaterThanOrEqualTo(CREDIT_LIMIT)) {
    throw new RangeError('Chat usage credits exceed Decimal(18,6)')
  }

  return rounded
}

async function lockChatTurnParent(
  tx: Prisma.TransactionClient,
  threadId: string,
  parentId: string | null
): Promise<void> {
  if (!parentId) return

  await tx.$executeRaw(
    Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`chat-turn:${threadId}:${parentId}`}))`
  )
}

async function loadChatUsageEntitlement(ownerId: string) {
  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: {
      aiFeaturesEnabled: true,
      aiSubscriptionTier: true,
      aiChatbotCostCenter: true,
    },
  })

  return {
    aiFeaturesEnabled: owner?.aiFeaturesEnabled ?? false,
    aiSubscriptionTier: owner?.aiSubscriptionTier ?? 'BASE',
    aiChatbotCostCenter: owner?.aiChatbotCostCenter ?? null,
  }
}

export async function isChatAccountUsageAvailable({
  ownerId,
  usageClass,
  now = new Date(),
}: {
  ownerId: string
  usageClass: ChatUsageClass
  now?: Date
}): Promise<boolean> {
  const monthStart = getZurichMonthStart(now)
  const [entitlement, usage] = await Promise.all([
    loadChatUsageEntitlement(ownerId),
    getEffectiveChatAccountUsage(prisma, {
      ownerId,
      usageClass,
      monthStart,
    }),
  ])

  return Boolean(
    isChatUsageClassEntitled({ usageClass, ...entitlement }) &&
      usage?.budgetCredits.greaterThan(0) &&
      usage.usedCredits.lessThan(usage.budgetCredits)
  )
}

function storedMessageText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter(
      (part): part is { type: 'text'; text: string } =>
        Boolean(part) &&
        typeof part === 'object' &&
        part.type === 'text' &&
        typeof part.text === 'string'
    )
    .map((part) => part.text)
    .join('')
}

/**
 * Assessment-mode claim. Under a thread-scoped lock it refuses reused ids and
 * parallel turns, derives the parent of the new question from the stored
 * tree, stores the question and the in-progress answer marker, and returns
 * the model history from storage. Rows whose parent is missing (never
 * produced by this flow) cannot become the tip.
 */
async function claimAssessmentTurn(
  tx: Prisma.TransactionClient,
  input: ClaimChatTurnInput & { assessmentTurn: AssessmentTurnInput },
  lifecycleAttemptId: string | null
): Promise<ClaimChatTurnResult> {
  const {
    userMessage,
    inProgressBoundMs,
    now = new Date(),
  } = input.assessmentTurn

  await tx.$executeRaw(
    Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`chat-thread:${input.threadId}`}))`
  )

  const reused = await tx.chatMessage.findFirst({
    where: { id: { in: [userMessage.id, input.assistantMessageId] } },
    select: { id: true },
  })
  if (reused) throw new ChatTurnConflictError()

  const rows = await tx.chatMessage.findMany({
    where: { threadId: input.threadId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      parentId: true,
      role: true,
      lifecycleStatus: true,
      createdAt: true,
      content: true,
    },
  })

  const cutoff = now.getTime() - inProgressBoundMs
  const inProgress = rows.filter(
    (row) => row.role === 'assistant' && row.lifecycleStatus === 'IN_PROGRESS'
  )
  if (inProgress.some((row) => row.createdAt.getTime() > cutoff)) {
    return { outcome: 'in_progress', lifecycleAttemptId: null }
  }
  if (inProgress.length > 0) {
    // Abandoned attempts: clearing the token keeps a late callback from
    // completing them.
    const abandonedIds = inProgress.map((row) => row.id)
    await tx.chatMessage.updateMany({
      where: { id: { in: abandonedIds }, lifecycleStatus: 'IN_PROGRESS' },
      data: { lifecycleStatus: 'FAILED', lifecycleAttemptId: null },
    })
    // A finalizer may have completed a row after it was read; keep what was
    // persisted so its answer stays in the history.
    const persisted = await tx.chatMessage.findMany({
      where: { id: { in: abandonedIds } },
      select: { id: true, lifecycleStatus: true, content: true },
    })
    const persistedById = new Map(persisted.map((row) => [row.id, row]))
    for (const row of inProgress) {
      const current = persistedById.get(row.id)
      row.lifecycleStatus = current?.lifecycleStatus ?? 'FAILED'
      if (current) row.content = current.content
    }
  }

  const byId = new Map(rows.map((row) => [row.id, row]))
  const parents = new Set(rows.map((row) => row.parentId))
  const tip =
    rows
      .filter(
        (row) =>
          !parents.has(row.id) &&
          (row.parentId === null || byId.has(row.parentId))
      )
      .at(-1) ?? null

  const path: typeof rows = []
  for (
    let node = tip;
    node && !path.includes(node);
    node = node.parentId ? (byId.get(node.parentId) ?? null) : null
  ) {
    path.unshift(node)
  }
  const history: StoredConversationMessage[] = path
    .filter((row) => row.role === 'user' || row.lifecycleStatus === 'COMPLETED')
    .map((row) => ({
      id: row.id,
      role: row.role as 'user' | 'assistant',
      content: storedMessageText(row.content),
    }))
    .filter((message) => message.role === 'user' || message.content !== '')
  history.push({
    id: userMessage.id,
    role: 'user',
    content: userMessage.content,
  })

  await tx.chatMessage.create({
    data: {
      id: userMessage.id,
      threadId: input.threadId,
      parentId: tip?.id ?? null,
      role: 'user',
      content: [{ type: 'text', text: userMessage.content }],
      chatMode: userMessage.chatMode,
      modelId: userMessage.modelId,
    },
  })
  await tx.chatMessage.create({
    data: {
      id: input.assistantMessageId,
      threadId: input.threadId,
      parentId: userMessage.id,
      role: 'assistant',
      content: [],
      lifecycleStatus: 'IN_PROGRESS',
      lifecycleAttemptId,
    },
  })

  return { outcome: 'claimed', lifecycleAttemptId, history }
}

export async function claimChatTurn(
  input: ClaimChatTurnInput
): Promise<ClaimChatTurnResult> {
  const lifecycleAttemptId = isChatTurnLifecycleWritesEnabled()
    ? randomUUID()
    : null

  return withTransaction(async (tx) => {
    const thread = await tx.chatThread.findFirst({
      where: {
        id: input.threadId,
        chatbotId: input.chatbotId,
        chatbot: { ownerId: input.ownerId },
      },
      select: { id: true },
    })
    if (!thread) {
      throw new ChatTurnConflictError()
    }

    if (input.assessmentTurn) {
      return claimAssessmentTurn(
        tx,
        { ...input, assessmentTurn: input.assessmentTurn },
        lifecycleAttemptId
      )
    }

    if (!input.allowRegeneration) {
      await lockChatTurnParent(tx, input.threadId, input.parentId)
    }

    const existing = await tx.chatMessage.findUnique({
      where: { id: input.assistantMessageId },
      select: {
        role: true,
        threadId: true,
        lifecycleStatus: true,
        thread: {
          select: {
            chatbotId: true,
            chatbot: { select: { ownerId: true } },
          },
        },
      },
    })
    if (
      existing &&
      (existing.role !== 'assistant' ||
        existing.threadId !== input.threadId ||
        existing.thread.chatbotId !== input.chatbotId ||
        existing.thread.chatbot.ownerId !== input.ownerId)
    ) {
      throw new ChatTurnConflictError()
    }

    if (existing?.lifecycleStatus === 'COMPLETED') {
      return { outcome: 'completed', lifecycleAttemptId: null }
    }
    if (existing?.lifecycleStatus === 'IN_PROGRESS') {
      return { outcome: 'in_progress', lifecycleAttemptId: null }
    }

    if (!input.allowRegeneration) {
      const activeSibling = input.parentId
        ? await tx.chatMessage.findFirst({
            where: {
              threadId: input.threadId,
              parentId: input.parentId,
              role: 'assistant',
              lifecycleStatus: { in: ['IN_PROGRESS', 'COMPLETED'] },
            },
            select: { lifecycleStatus: true },
          })
        : null
      if (activeSibling) {
        return activeSibling.lifecycleStatus === 'COMPLETED'
          ? { outcome: 'completed', lifecycleAttemptId: null }
          : { outcome: 'in_progress', lifecycleAttemptId: null }
      }

      // A failed attempt may still have a provider callback in flight. Clear
      // its attempt token before accepting a different normal claim so that
      // the late callback cannot complete and charge a second sibling.
      if (input.parentId) {
        await tx.chatMessage.updateMany({
          where: {
            threadId: input.threadId,
            parentId: input.parentId,
            role: 'assistant',
            lifecycleStatus: 'FAILED',
            lifecycleAttemptId: { not: null },
            id: { not: input.assistantMessageId },
          },
          data: { lifecycleAttemptId: null },
        })
      }
    }

    if (existing?.lifecycleStatus === 'FAILED') {
      const reclaimed = await tx.chatMessage.updateMany({
        where: {
          id: input.assistantMessageId,
          threadId: input.threadId,
          role: 'assistant',
          lifecycleStatus: 'FAILED',
        },
        data: {
          parentId: input.parentId,
          content: [],
          chatMode: null,
          modelId: null,
          reasoningEffort: null,
          reasoningContent: null,
          creditsUsed: null,
          lifecycleStatus: 'IN_PROGRESS',
          lifecycleAttemptId,
        },
      })
      if (reclaimed.count === 1) {
        return { outcome: 'claimed', lifecycleAttemptId }
      }
    }

    // R1 keeps the attempt token disabled, but the durable marker still
    // claims the provider work. Supported history readers return COMPLETED
    // messages only, so they do not render this empty marker.
    const created = await tx.chatMessage.createMany({
      data: {
        id: input.assistantMessageId,
        threadId: input.threadId,
        parentId: input.parentId,
        role: 'assistant',
        content: [],
        lifecycleStatus: 'IN_PROGRESS',
        lifecycleAttemptId,
      },
      skipDuplicates: true,
    })
    if (created.count === 1) {
      return { outcome: 'claimed', lifecycleAttemptId }
    }

    const collision = await tx.chatMessage.findUnique({
      where: { id: input.assistantMessageId },
      select: {
        role: true,
        threadId: true,
        lifecycleStatus: true,
        thread: {
          select: {
            chatbotId: true,
            chatbot: { select: { ownerId: true } },
          },
        },
      },
    })
    if (
      collision?.role !== 'assistant' ||
      collision.threadId !== input.threadId ||
      collision.thread.chatbotId !== input.chatbotId ||
      collision.thread.chatbot.ownerId !== input.ownerId
    ) {
      throw new ChatTurnConflictError()
    }
    if (collision.lifecycleStatus === 'COMPLETED') {
      return { outcome: 'completed', lifecycleAttemptId: null }
    }
    if (collision.lifecycleStatus === 'IN_PROGRESS') {
      return { outcome: 'in_progress', lifecycleAttemptId: null }
    }

    throw new ChatTurnConflictError()
  })
}

export async function failChatTurn({
  assistantMessageId,
  threadId,
  lifecycleAttemptId,
  keepFailedMarker = false,
  partialText,
  servedModelId,
}: {
  assistantMessageId: string
  threadId: string
  lifecycleAttemptId: string | null
  /** Assessment mode: keep a FAILED row even without lifecycle writes. */
  keepFailedMarker?: boolean
  /**
   * Text the student already saw before the failure. It is stored with the
   * FAILED marker, because the later finalize cannot update a FAILED row.
   */
  partialText?: string
  /** Model the gateway reported before the failure, when it reported one. */
  servedModelId?: string | null
}): Promise<void> {
  if (lifecycleAttemptId === null && !keepFailedMarker) {
    await prisma.chatMessage.deleteMany({
      where: {
        id: assistantMessageId,
        threadId,
        role: 'assistant',
        lifecycleStatus: 'IN_PROGRESS',
        lifecycleAttemptId: null,
      },
    })
    return
  }

  await prisma.chatMessage.updateMany({
    where: {
      id: assistantMessageId,
      threadId,
      role: 'assistant',
      lifecycleStatus: 'IN_PROGRESS',
      lifecycleAttemptId,
    },
    data: {
      lifecycleStatus: 'FAILED',
      ...(partialText?.trim()
        ? { content: [{ type: 'text', text: partialText }] }
        : {}),
      ...(servedModelId ? { servedModelId } : {}),
    },
  })
}

export async function finalizeChatTurn(
  input: FinalizeChatTurnInput
): Promise<FinalizeChatTurnResult> {
  const finalizedAt = input.now ?? new Date()
  const monthStart = getZurichMonthStart(finalizedAt)
  const credits =
    input.rawCreditsUsed === null
      ? null
      : roundChatUsageCredits(input.rawCreditsUsed)

  return withTransaction(async (tx) => {
    const thread = await tx.chatThread.findFirst({
      where: {
        id: input.threadId,
        participantId: input.participantId,
        chatbotId: input.chatbotId,
        chatbot: { ownerId: input.ownerId },
      },
      select: { id: true },
    })
    if (!thread) {
      throw new ChatTurnConflictError()
    }

    await lockChatTurnParent(tx, input.threadId, input.parentId)

    if (
      input.lifecycleAttemptId === null &&
      Array.isArray(input.content) &&
      input.content.length === 0
    ) {
      const unfinished = {
        id: input.assistantMessageId,
        threadId: input.threadId,
        role: 'assistant',
        lifecycleStatus: 'IN_PROGRESS' as const,
        lifecycleAttemptId: null,
      }
      if (input.keepFailedMarker) {
        await tx.chatMessage.updateMany({
          where: unfinished,
          data: { lifecycleStatus: 'FAILED' },
        })
      } else {
        await tx.chatMessage.deleteMany({ where: unfinished })
      }
      return { outcome: 'empty', creditsUsed: null }
    }

    const messageData = {
      parentId: input.parentId,
      content: input.content,
      chatMode: input.chatMode,
      modelId: input.modelId,
      ...(input.servedModelId ? { servedModelId: input.servedModelId } : {}),
      reasoningEffort: input.reasoningEffort,
      reasoningContent: input.reasoningContent,
      creditsUsed: credits,
      lifecycleStatus: input.failed
        ? ('FAILED' as const)
        : ('COMPLETED' as const),
      lifecycleAttemptId: null,
    }
    const completed =
      input.lifecycleAttemptId === null
        ? await tx.chatMessage.updateMany({
            where: {
              id: input.assistantMessageId,
              threadId: input.threadId,
              role: 'assistant',
              lifecycleStatus: 'IN_PROGRESS',
              lifecycleAttemptId: null,
            },
            data: messageData,
          })
        : await tx.chatMessage.updateMany({
            where: {
              id: input.assistantMessageId,
              threadId: input.threadId,
              role: 'assistant',
              lifecycleStatus: { in: ['IN_PROGRESS', 'FAILED'] },
              lifecycleAttemptId: input.lifecycleAttemptId,
            },
            data: messageData,
          })
    if (completed.count === 0) {
      const existing = await tx.chatMessage.findUnique({
        where: { id: input.assistantMessageId },
        select: {
          role: true,
          threadId: true,
          lifecycleStatus: true,
          creditsUsed: true,
          thread: {
            select: {
              chatbotId: true,
              chatbot: { select: { ownerId: true } },
            },
          },
        },
      })
      if (
        existing?.role === 'assistant' &&
        existing.threadId === input.threadId &&
        existing.lifecycleStatus === (input.failed ? 'FAILED' : 'COMPLETED') &&
        existing.thread.chatbotId === input.chatbotId &&
        existing.thread.chatbot.ownerId === input.ownerId
      ) {
        return {
          outcome: 'duplicate',
          creditsUsed: existing.creditsUsed?.toNumber() ?? null,
        }
      }
      throw new ChatTurnConflictError()
    }

    if (credits !== null) {
      const effectiveUsage = await getEffectiveChatAccountUsage(tx, {
        ownerId: input.ownerId,
        usageClass: input.usageClass,
        monthStart,
      })
      if (!effectiveUsage && isChatAccountUsageEnforcementEnabled()) {
        throw new Error('Chat account usage is not configured')
      }

      // An account without any base row gets the default base grant that
      // enabling AI features seeds, so base spend is still recorded per
      // account. Cost-carrying classes keep requiring a configured budget.
      const budgetCredits =
        effectiveUsage?.budgetCredits ??
        (input.usageClass === 'BASE'
          ? new Prisma.Decimal(DEFAULT_BASE_CHAT_BUDGET_CREDITS)
          : null)

      if (budgetCredits) {
        await tx.chatAccountUsage.upsert({
          where: {
            ownerId_usageClass_monthStart: {
              ownerId: input.ownerId,
              usageClass: input.usageClass,
              monthStart,
            },
          },
          create: {
            ownerId: input.ownerId,
            usageClass: input.usageClass,
            monthStart,
            budgetCredits,
            usedCredits: credits,
          },
          update: {
            usedCredits: { increment: credits },
          },
        })
      }
    }

    if (
      input.chargeParticipantCredits !== false &&
      credits !== null &&
      credits.greaterThan(0)
    ) {
      await CreditsService.decrementCreditsInTransaction(
        tx,
        input.participantId,
        input.chatbotId,
        credits.toNumber()
      )
    }

    await tx.chatThread.update({
      where: { id: input.threadId },
      data: { updatedAt: finalizedAt },
    })

    return {
      outcome: 'completed',
      creditsUsed: credits?.toNumber() ?? null,
    }
  })
}
