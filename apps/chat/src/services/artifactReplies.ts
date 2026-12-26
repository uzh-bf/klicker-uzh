import { Prisma } from '@klicker-uzh/prisma/client'
import {
  getZurichMonthStart,
  isChatUsageClassEntitled,
} from '@klicker-uzh/util'
import { generateText } from 'ai'
import { z } from 'zod'
import { getChatModel } from '@/src/lib/server/chatModelProvider'
import {
  type ChatModelConfig,
  getAutomaticModelId,
  getChatModelRegistry,
  getModelsForChatbot,
  getParticipantFallbackModelId,
} from '@/src/lib/server/chatModelRegistry'
import { calcCost } from '@/src/lib/server/modelCost'
import { renderPromptTemplate } from '@/src/lib/server/promptTemplates'
import { withTransaction } from '../utils/transactions'
import {
  chargeUsage,
  isChatAccountUsageAvailable,
  isChatAccountUsageEnforcementEnabled,
  roundChatUsageCredits,
} from './accountUsage'
import { CreditsService } from './credits'

const MAX_TOTAL_LENGTH = 30_000
const MAX_OUTPUT_TOKENS = 1_000
const REPLY_TIMEOUT_MS = 60_000
// Longer than any call can take, so that a crashed pod does not block forever.
const ABANDONED_AFTER_MS = 90_000
// A page can ask in a loop, and the student pays.
const LIMIT = 40
const LIMIT_WINDOW_MS = 10 * 60_000

export const artifactReplyRequestSchema = z
  .object({
    courseArtifactId: z.uuid(),
    requestId: z.uuid(),
    instructions: z.string().max(10_000).default(''),
    messages: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().trim().min(1).max(10_000),
        })
      )
      .min(1)
      .max(60),
  })
  .refine(({ messages }) => messages.at(-1)?.role === 'user')
  .refine(
    ({ instructions, messages }) =>
      messages.reduce((sum, { content }) => sum + content.length, 0) +
        instructions.length <=
      MAX_TOTAL_LENGTH
  )

export type ArtifactReplyRequest = z.infer<typeof artifactReplyRequestSchema>
export type ArtifactReplyRefusal =
  | 'busy'
  | 'limit'
  | 'duplicate'
  | 'unavailable'
export type ArtifactReplyResult =
  | { text: string }
  | { refusal: ArtifactReplyRefusal }

type ReplyChatbot = Prisma.ChatbotGetPayload<{
  include: {
    owner: {
      select: {
        aiFeaturesEnabled: true
        aiSubscriptionTier: true
        aiChatbotCostCenter: true
      }
    }
  }
}>

/** The model a chat turn would get, including the fallback without credits. */
async function selectModel(
  chatbot: ReplyChatbot,
  participantId: string
): Promise<ChatModelConfig | null> {
  const find = (id: string | null) =>
    getModelsForChatbot(chatbot).find((model) => model.id === id) ??
    getChatModelRegistry().find((model) => model.id === id) ??
    null

  let model = find(getAutomaticModelId(chatbot.allowedModelIds))
  if (model && !model.fallback) {
    const { current } = await CreditsService.getUserCredits(
      participantId,
      chatbot.id
    )
    if (current <= 0) model = find(getParticipantFallbackModelId())
  }
  if (
    !model ||
    !isChatUsageClassEntitled({
      usageClass: model.usageClass,
      ...chatbot.owner,
    })
  )
    return null
  if (
    isChatAccountUsageEnforcementEnabled() &&
    !(await isChatAccountUsageAvailable({
      ownerId: chatbot.ownerId,
      usageClass: model.usageClass,
    }))
  )
    return null
  return model
}

/**
 * Admits one reply at a time per participant, also across pods. Otherwise
 * parallel requests could all pass the credit check before any is charged.
 */
async function claimReply(
  {
    requestId,
    courseArtifactId,
    chatbotId,
    participantId,
  }: {
    requestId: string
    courseArtifactId: string
    chatbotId: string
    participantId: string
  },
  now: Date
): Promise<ArtifactReplyRefusal | null> {
  return withTransaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`artifact-reply:${participantId}`}))`
    )
    if (await tx.courseArtifactReply.findUnique({ where: { id: requestId } }))
      return 'duplicate'
    const recent = await tx.courseArtifactReply.findMany({
      where: {
        participantId,
        createdAt: { gt: new Date(now.getTime() - LIMIT_WINDOW_MS) },
      },
      select: { createdAt: true, finishedAt: true },
    })
    const abandoned = now.getTime() - ABANDONED_AFTER_MS
    if (
      recent.some(
        (reply) => !reply.finishedAt && reply.createdAt.getTime() > abandoned
      )
    )
      return 'busy'
    if (recent.length >= LIMIT) return 'limit'
    await tx.courseArtifactReply.create({
      data: {
        id: requestId,
        courseArtifactId,
        chatbotId,
        participantId,
        createdAt: now,
      },
    })
    return null
  })
}

/**
 * Answers for an artifact and charges the student like a chat turn. Only the
 * charge is stored; the texts are neither saved nor traced.
 */
export async function replyInArtifact({
  chatbot,
  participantId,
  request,
}: {
  chatbot: ReplyChatbot
  participantId: string
  request: ArtifactReplyRequest
}): Promise<ArtifactReplyResult> {
  const { requestId, courseArtifactId } = request
  const refusal = await claimReply(
    { requestId, courseArtifactId, chatbotId: chatbot.id, participantId },
    new Date()
  )
  if (refusal) return { refusal }

  // Only now is every earlier reply of this participant charged.
  let modelConfig: ChatModelConfig | null = null
  try {
    modelConfig = await selectModel(chatbot, participantId)
  } finally {
    if (!modelConfig)
      await withTransaction((tx) =>
        tx.courseArtifactReply.deleteMany({ where: { id: requestId } })
      )
  }
  if (!modelConfig) return { refusal: 'unavailable' }
  const { usageClass } = modelConfig

  const finish = (creditsUsed: Prisma.Decimal | null) =>
    withTransaction(async (tx) => {
      const finishedAt = new Date()
      const { count } = await tx.courseArtifactReply.updateMany({
        where: { id: requestId, finishedAt: null },
        data: { finishedAt, creditsUsed },
      })
      if (count === 0 || !creditsUsed) return
      await chargeUsage(tx, {
        ownerId: chatbot.ownerId,
        usageClass,
        participantId,
        chatbotId: chatbot.id,
        credits: creditsUsed,
        monthStart: getZurichMonthStart(finishedAt),
      })
    })

  let result: Awaited<ReturnType<typeof generateText>>
  try {
    const effort = modelConfig.supportedReasoningEfforts?.[0]
    result = await generateText({
      model: getChatModel(chatbot, modelConfig, { redactLogs: true }).model,
      system: renderPromptTemplate('artifact-reply', {
        instructions: request.instructions,
      }),
      messages: request.messages,
      maxOutputTokens: Math.min(MAX_OUTPUT_TOKENS, modelConfig.maxOutputTokens),
      providerOptions: {
        openai: {
          ...(modelConfig.usesResponsesApi && {
            // students are told that nobody stores the conversation
            store: false,
          }),
          ...(modelConfig.supportsReasoning &&
            effort && { forceReasoning: true, reasoningEffort: effort }),
        },
      },
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
      telemetry: { isEnabled: false },
    })
  } catch (error) {
    console.error('[artifact-reply] Model call failed:', {
      requestId,
      errorType: error instanceof Error ? error.name : typeof error,
    })
    await finish(null)
    return { refusal: 'unavailable' }
  }

  await finish(
    roundChatUsageCredits(
      calcCost(
        modelConfig.cost,
        result.usage.inputTokens ?? 0,
        result.usage.outputTokens ?? 0
      )
    )
  )
  const text = result.text.trim()
  return text ? { text } : { refusal: 'unavailable' }
}
