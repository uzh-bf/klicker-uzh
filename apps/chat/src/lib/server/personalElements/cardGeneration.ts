import type { Prisma, PrismaClient } from '@klicker-uzh/prisma/client'
import { hasToolCall, type ToolSet } from 'ai'
import { z } from 'zod'
import {
  isSettledTerminalPartialPersonalElementPart,
  isTerminalPartialPersonalElementPart,
} from '@/src/lib/personalElements/failure'
import { isPersonalCardGenerationEnabled } from '@/src/lib/server/featureFlags'
import { isDocQueryToolName } from '@/src/lib/sources/normalizeSources'
import {
  getPersonalElementGenerationContext,
  listCompletedGenerationLeaseAttemptTokens,
  listDiscardedCandidateIds,
  listSavedPersonalElementCandidateIds,
  prepareCardPlan,
  validateCardCandidate,
} from './graphqlClient'
import type { CardPlan } from './contracts'
import {
  extractUnsavedCandidates,
  getActiveBranchMessageIds,
  hasChunkedDocQueryResult,
  hasNewerCardPlan,
  hasToolPart,
  isFailedGenerationContent,
  parseAcceptedCardPlan,
  type ThreadHistoryMessage,
} from './history'
import {
  abortGenerationLease,
  type CardGenerationLease,
  claimGenerationLease,
  completeGenerationLease,
  createGenerationAttemptMessage,
  ensureGenerationTriggerMessage,
} from './lease'
import {
  type RevisionSettlement,
  settlePersonalElementRevision,
} from './revisionSettlement'
import { discardPotentialDuplicateCards } from './titleSimilarity'
import {
  createGenerateCardsTool,
  createListPersonalElementsTool,
  createProposeCardPlanTool,
  createRevisePersonalElementTool,
} from './tools'

const RESPONSE_TYPE_TOOL_NAME = 'select_response_type'
const PROPOSE_PLAN_TOOL_NAME = 'propose_card_plan'

const CARD_PLAN_INSTRUCTIONS = `Personal flashcards: after retrieving course material, call ${RESPONSE_TYPE_TOOL_NAME}. If it selects card_plan, call ${PROPOSE_PLAN_TOOL_NAME} next and never print the requested cards as prose. Never generate or save cards before the student accepts the plan. If retrieval returned no usable course material, say that no cards can be created for this topic. Avoid repeating existing personal cards; the server compares every proposed title with the saved titles and removes potential duplicates. For saved personal cards, call list_personal_elements before revise_personal_element and pass the exact current id and version.`

const responseTypeSchema = z.object({
  responseType: z.enum(['answer', 'card_plan']),
})

type ResponseType = z.infer<typeof responseTypeSchema>['responseType']

type AcceptedPlanReference = {
  messageId: string
  toolCallId: string
}

type ExecutableTool = {
  execute?: (input: unknown, options: Record<string, unknown>) => unknown
}

type CardGenerationError = {
  ok: false
  status: 400 | 409
  error: string
}

type LeaseSettlement =
  | { status: 'none' | 'partial' | 'completed' }
  | {
      status: 'aborted'
      reason: 'assistant-message-not-persisted' | 'generation-failed'
    }
  | { status: 'lost' | 'failed' }

function markTerminalPartialSettlement(content: unknown) {
  if (!Array.isArray(content)) return null

  let found = false
  let changed = false
  const marked = content.map((part) => {
    if (!isTerminalPartialPersonalElementPart(part, 'generate_cards')) {
      return part
    }
    found = true
    if (isSettledTerminalPartialPersonalElementPart(part, 'generate_cards')) {
      return part
    }
    if (!part || typeof part !== 'object') return part
    const result = (part as { result?: unknown }).result
    if (!result || typeof result !== 'object') return part
    changed = true
    return {
      ...part,
      result: { ...result, settlement: 'partial' },
    }
  })

  return found ? { content: marked, changed } : null
}

type CardStep = {
  activeTools: string[]
  toolChoice: { type: 'tool'; toolName: string }
}

export type CardGenerationSetup = {
  ok: true
  /** False leaves the turn exactly as it is without personal cards. */
  active: boolean
  /** Card tools only; the caller merges them into the turn's tools. */
  tools: ToolSet
  /** Fixed text for the instructions prefix. */
  instructions: string
  /** Text for this turn only. */
  turnContext: string
  /** Tools the model may call only in the step that forces them. */
  forcedOnlyToolNames: string[]
  /** Steps the card protocol adds to an ordinary answer. */
  extraSteps: number
  /** The step the card protocol forces next, or null for an ordinary step. */
  prepareStep: (input: {
    stepNumber: number
    steps: ReadonlyArray<{ toolResults?: readonly unknown[] }>
  }) => CardStep | null
  stopWhen: ReturnType<typeof hasToolCall>[]
  getNestedGenerationCost: () => number
  settleRevision: (input: {
    assistantMessagePersisted: boolean
    assistantMessageContent: unknown
  }) => Promise<RevisionSettlement>
  settleLease: (input: {
    assistantMessagePersisted: boolean
    assistantMessageContent: unknown
  }) => Promise<LeaseSettlement>
  abortLease: () => Promise<void>
}

const INACTIVE_SETUP: CardGenerationSetup = {
  ok: true,
  active: false,
  tools: {},
  instructions: '',
  turnContext: '',
  forcedOnlyToolNames: [],
  extraSteps: 0,
  prepareStep: () => null,
  stopWhen: [],
  getNestedGenerationCost: () => 0,
  settleRevision: async () => ({ status: 'none' }),
  settleLease: async () => ({ status: 'none' }),
  abortLease: async () => {},
}

function createResponseTypeTool() {
  return {
    description:
      'Select card_plan only when the student is asking to create or propose new personal flashcards. Select answer for every other request, including explanations, revisions, and questions about flashcards. This tool only selects the response path and must not answer the request.',
    inputSchema: responseTypeSchema,
    execute: async (input: z.infer<typeof responseTypeSchema>) => input,
  }
}

function getSelectedResponseType(
  steps: ReadonlyArray<{ toolResults?: readonly unknown[] }>
): ResponseType | null {
  for (const step of steps) {
    for (const result of step.toolResults ?? []) {
      if (!result || typeof result !== 'object') continue
      const candidate = result as {
        toolName?: unknown
        output?: unknown
        result?: unknown
      }
      if (candidate.toolName !== RESPONSE_TYPE_TOOL_NAME) continue
      const parsed = responseTypeSchema.safeParse(
        candidate.output ?? candidate.result
      )
      if (parsed.success) return parsed.data.responseType
    }
  }
  return null
}

export async function createCardGeneration({
  prisma,
  participantId,
  chatbotId,
  courseId,
  threadId,
  activeBranchLeafId,
  attemptParentMessageId,
  assistantMessageId,
  assistantMessageAlreadyCreated = false,
  threadHistory,
  acceptedPlanReference,
  baseTools,
  offered,
  model,
  latestUserContent,
  hasGenerationCredits,
  calculateNestedCost,
}: {
  prisma: PrismaClient
  participantId: string
  chatbotId: string
  courseId: string
  threadId: string | null
  activeBranchLeafId: string | null
  attemptParentMessageId: string | null
  assistantMessageId: string
  assistantMessageAlreadyCreated?: boolean
  threadHistory: readonly ThreadHistoryMessage[]
  acceptedPlanReference?: AcceptedPlanReference
  baseTools: ToolSet
  /** Whether this kind of turn may offer cards at all. */
  offered: boolean
  model: Parameters<typeof createGenerateCardsTool>[0]['model']
  latestUserContent: string
  hasGenerationCredits: () => Promise<boolean>
  calculateNestedCost: (usage: {
    inputTokens?: number
    outputTokens?: number
  }) => number
}): Promise<CardGenerationSetup | CardGenerationError> {
  const docQueryToolName = Object.keys(baseTools).find(isDocQueryToolName)
  // The flag comes first, so a turn without the feature costs no extra query.
  let personalElementContext: Awaited<
    ReturnType<typeof getPersonalElementGenerationContext>
  > | null = null
  if (
    offered &&
    docQueryToolName &&
    (await isPersonalCardGenerationEnabled({ participantId, chatbotId }))
  ) {
    try {
      if (await hasGenerationCredits()) {
        personalElementContext = await getPersonalElementGenerationContext(
          courseId,
          participantId
        )
      }
    } catch {
      // The chat answer still works, so the turn continues without cards.
      console.warn('[personal-cards] Generation context is unavailable')
    }
  }
  if (!personalElementContext || !docQueryToolName || !threadId) {
    return acceptedPlanReference
      ? {
          ok: false,
          status: 400,
          error: 'Card generation is unavailable for this request',
        }
      : INACTIVE_SETUP
  }

  const branchIds = getActiveBranchMessageIds(threadHistory, activeBranchLeafId)
  let nestedGenerationCost = 0
  let lease: CardGenerationLease | null = null
  let leaseSettlementPromise: Promise<LeaseSettlement> | null = null
  let leaseSettlementDone = false
  let acceptedPlan: CardPlan | null = null
  const courseLanguage = String(personalElementContext.courseLanguage ?? 'en')
  const existingCardTitles = personalElementContext.existingTitles ?? []
  const docQueryTool = baseTools[docQueryToolName] as ExecutableTool
  const onNestedUsage = (usage: {
    inputTokens?: number
    outputTokens?: number
  }) => {
    nestedGenerationCost += calculateNestedCost(usage)
  }

  let tools: ToolSet = {
    list_personal_elements: createListPersonalElementsTool({
      participantId,
      courseId,
    }),
    revise_personal_element: createRevisePersonalElementTool({
      participantId,
      courseId,
      model,
      courseLanguage,
      docQueryTool,
      onNestedUsage,
    }),
    [RESPONSE_TYPE_TOOL_NAME]: createResponseTypeTool(),
    [PROPOSE_PLAN_TOOL_NAME]: createProposeCardPlanTool({
      preparePlan: async (input) =>
        prepareCardPlan({ ...input, courseId }, participantId),
    }),
  }

  if (acceptedPlanReference) {
    const planMessage = threadHistory.find(
      (message) =>
        message.id === acceptedPlanReference.messageId &&
        message.role === 'assistant'
    )
    acceptedPlan = planMessage
      ? parseAcceptedCardPlan(
          planMessage.content,
          acceptedPlanReference.toolCallId
        )
      : null
    if (!acceptedPlan || !planMessage) {
      return {
        ok: false,
        status: 409,
        error: 'The accepted card plan could not be found',
      }
    }
    if (!branchIds.has(planMessage.id)) {
      return {
        ok: false,
        status: 409,
        error: 'The accepted card plan is not on the active branch',
      }
    }
    if (
      !Array.isArray(planMessage.content) ||
      !planMessage.content.some(hasChunkedDocQueryResult)
    ) {
      return {
        ok: false,
        status: 409,
        error: 'The accepted card plan has no chunked retrieval evidence',
      }
    }
    if (hasNewerCardPlan(threadHistory, branchIds, planMessage)) {
      return {
        ok: false,
        status: 409,
        error: 'This card plan was replaced by a newer plan',
      }
    }

    const planCandidateIds = new Set(
      acceptedPlan.cards.map((card) => card.candidateId)
    )
    const savedPlanCandidateIds = new Set(
      await listSavedPersonalElementCandidateIds(
        courseId,
        [...planCandidateIds],
        participantId
      )
    )
    const discardedPlanCandidates = await listDiscardedCandidateIds({
      participantId,
      courseId,
      candidateIds: [...planCandidateIds],
    })
    const generationMessageIds = threadHistory.flatMap((message) =>
      message.role === 'assistant' &&
      branchIds.has(message.id) &&
      hasToolPart(message.content, 'generate_cards')
        ? [message.id]
        : []
    )
    const completedLeaseAttemptTokens =
      await listCompletedGenerationLeaseAttemptTokens({
        participantId,
        attemptTokens: generationMessageIds,
      })
    const priorCandidates = extractUnsavedCandidates(
      threadHistory,
      branchIds,
      new Set(completedLeaseAttemptTokens),
      savedPlanCandidateIds
    )
    const skippedCandidateIds = new Set([
      ...savedPlanCandidateIds,
      ...discardedPlanCandidates,
      ...[...priorCandidates.keys()].filter((candidateId) =>
        planCandidateIds.has(candidateId)
      ),
    ])
    const duplicateCheck = discardPotentialDuplicateCards(
      acceptedPlan.cards.filter(
        (card) => !skippedCandidateIds.has(card.candidateId)
      ),
      existingCardTitles
    )
    if (duplicateCheck.discardedDuplicates.length > 0) {
      return {
        ok: false,
        status: 409,
        error: `The accepted card plan contains a potential duplicate: ${duplicateCheck.discardedDuplicates[0]!.title}`,
      }
    }
    if (
      acceptedPlan.cards.every((card) =>
        skippedCandidateIds.has(card.candidateId)
      )
    ) {
      return {
        ok: false,
        status: 409,
        error: 'All cards in this plan have already been generated or decided',
      }
    }

    let attemptMessageCreated = false
    try {
      if (!attemptParentMessageId || !activeBranchLeafId) {
        throw new Error('The accepted card plan branch is not available')
      }
      await ensureGenerationTriggerMessage({
        prisma,
        userMessageId: attemptParentMessageId,
        threadId,
        parentId: activeBranchLeafId,
        content: latestUserContent,
      })
      if (!assistantMessageAlreadyCreated) {
        await createGenerationAttemptMessage({
          prisma,
          assistantMessageId,
          threadId,
          parentId: attemptParentMessageId,
        })
        attemptMessageCreated = true
      }
      lease = await claimGenerationLease({
        participantId,
        courseId,
        planMessageId: acceptedPlanReference.messageId,
        planToolCallId: acceptedPlanReference.toolCallId,
        attemptToken: assistantMessageId,
      })
    } catch (error) {
      if (attemptMessageCreated) {
        await prisma.chatMessage.deleteMany({
          where: {
            id: assistantMessageId,
            threadId,
            role: 'assistant',
          },
        })
      }
      return {
        ok: false,
        status: 409,
        error:
          error instanceof Error ? error.message : 'Card plan replay rejected',
      }
    }

    tools = {
      ...tools,
      generate_cards: createGenerateCardsTool({
        model,
        courseLanguage,
        approvedPlan: acceptedPlan,
        skipCandidateIds: skippedCandidateIds,
        sourceMessageId: assistantMessageId,
        onNestedUsage,
        docQueryTool,
        validateCandidate: async (candidate) =>
          validateCardCandidate(
            {
              courseId,
              candidateId: candidate.candidateId,
              title: candidate.name,
              front: candidate.content,
              back: candidate.explanation,
              sources: candidate.sources,
              sourceMessageId: candidate.sourceMessageId,
              sourceToolCallId: candidate.sourceToolCallId,
            },
            participantId
          ),
      }),
    }
  }

  const turnContext = acceptedPlan
    ? `The student accepted this exact final card plan. Call generate_cards once with this JSON and do not change any plan entry: ${JSON.stringify(acceptedPlan)}. Do not send a text explanation before or after the tool call; the card interface displays the generated cards and their progress.`
    : ''

  const forceTool = (toolName: string): CardStep => ({
    activeTools: [toolName],
    toolChoice: { type: 'tool', toolName },
  })

  const prepareStep: CardGenerationSetup['prepareStep'] = ({
    stepNumber,
    steps,
  }) => {
    if (acceptedPlan) {
      return stepNumber === 0 ? forceTool('generate_cards') : null
    }

    const hasRetrieved = steps.some((step) =>
      (step.toolResults ?? []).some(hasChunkedDocQueryResult)
    )
    if (!hasRetrieved) return null
    const responseType = getSelectedResponseType(steps)
    if (!responseType) return forceTool(RESPONSE_TYPE_TOOL_NAME)
    return responseType === 'card_plan'
      ? forceTool(PROPOSE_PLAN_TOOL_NAME)
      : null
  }

  const stopWhen = acceptedPlan
    ? [hasToolCall('generate_cards')]
    : [
        hasToolCall(PROPOSE_PLAN_TOOL_NAME),
        hasToolCall('revise_personal_element'),
      ]

  const abortLease = async () => {
    if (leaseSettlementPromise) {
      await leaseSettlementPromise
      return
    }
    if (!lease) return
    const currentLease = lease
    await abortGenerationLease({ participantId, lease: currentLease })
    lease = null
  }

  const persistTerminalPartialSettlement = async (content: unknown) => {
    const marked = markTerminalPartialSettlement(content)
    if (!marked) return false
    if (!marked.changed) return true

    const updated = await prisma.chatMessage.updateMany({
      where: {
        id: assistantMessageId,
        ...(threadId ? { threadId } : {}),
      },
      data: { content: marked.content as Prisma.InputJsonValue },
    })
    return updated.count === 1
  }

  const settleLease = async ({
    assistantMessagePersisted,
    assistantMessageContent,
  }: {
    assistantMessagePersisted: boolean
    assistantMessageContent: unknown
  }): Promise<LeaseSettlement> => {
    if (leaseSettlementPromise) return leaseSettlementPromise
    if (leaseSettlementDone || !lease) return { status: 'none' }
    const currentLease = lease
    const settlementPromise: Promise<LeaseSettlement> = (async () => {
      if (!assistantMessagePersisted) {
        try {
          const aborted = await abortGenerationLease({
            participantId,
            lease: currentLease,
          })
          lease = null
          if (!aborted) return { status: 'lost' }
          return {
            status: 'aborted',
            reason: 'assistant-message-not-persisted',
          }
        } catch {
          return { status: 'failed' }
        }
      }

      const isTerminalPartial =
        Array.isArray(assistantMessageContent) &&
        assistantMessageContent.some((part) =>
          isTerminalPartialPersonalElementPart(part, 'generate_cards')
        )
      if (
        isTerminalPartial ||
        isFailedGenerationContent(assistantMessageContent)
      ) {
        try {
          const aborted = await abortGenerationLease({
            participantId,
            lease: currentLease,
          })
          lease = null
          if (!aborted) return { status: 'lost' }
          if (isTerminalPartial) {
            const persisted = await persistTerminalPartialSettlement(
              assistantMessageContent
            )
            return persisted ? { status: 'partial' } : { status: 'failed' }
          }
          return { status: 'aborted', reason: 'generation-failed' }
        } catch {
          return { status: 'failed' }
        }
      }

      try {
        const completed = await completeGenerationLease({
          participantId,
          lease: currentLease,
        })
        lease = null
        return { status: completed ? 'completed' : 'lost' }
      } catch {
        // A failed completion must not look successful. Release the lease when
        // possible, but retain it until that durable cleanup attempt settles.
        try {
          await abortGenerationLease({
            participantId,
            lease: currentLease,
          })
          lease = null
        } catch {
          // Leave the lease for its expiry when neither settlement nor cleanup
          // reached the database. The route still fails closed below.
        }
        return { status: 'failed' }
      }
    })()
    leaseSettlementPromise = settlementPromise
    void settlementPromise.then(
      () => {
        if (leaseSettlementPromise === settlementPromise) {
          leaseSettlementPromise = null
        }
        leaseSettlementDone = true
      },
      () => {
        if (leaseSettlementPromise === settlementPromise) {
          leaseSettlementPromise = null
        }
      }
    )
    return settlementPromise
  }

  return {
    ok: true,
    active: true,
    tools,
    instructions: CARD_PLAN_INSTRUCTIONS,
    turnContext,
    forcedOnlyToolNames: [RESPONSE_TYPE_TOOL_NAME, PROPOSE_PLAN_TOOL_NAME],
    extraSteps: 1,
    prepareStep,
    stopWhen,
    getNestedGenerationCost: () => nestedGenerationCost,
    settleRevision: (input: {
      assistantMessagePersisted: boolean
      assistantMessageContent: unknown
    }) =>
      settlePersonalElementRevision({
        prisma,
        participantId,
        courseId,
        threadId,
        assistantMessageId,
        ...input,
      }),
    settleLease,
    abortLease,
  }
}
