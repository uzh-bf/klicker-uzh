import { randomUUID } from 'node:crypto'
import {
  claimBaselineOperation,
  markBaselineOperationDispatched,
  releaseBaselineOperation,
  settleBaselineOperation,
} from '@klicker-uzh/graphql/dist/responseExampleBaselineAccounting'
import { prisma } from '@klicker-uzh/prisma'
import type { Prisma } from '@klicker-uzh/prisma/client'
import { CHAT_BASE_MODEL_ID } from '@klicker-uzh/util'
import type { ResponseExampleBaselineJobScope } from '@klicker-uzh/util/auth'
import {
  hasCompleteResponseExampleCitationParity,
  loadCurrentResponseExampleResources,
} from '@klicker-uzh/util/response-example-eligibility'
import {
  computeResponseExampleBaselineConfigurationDigest,
  computeResponseExampleBaselineValueDigest,
} from '@klicker-uzh/util/response-example-runtime'
import { isStepCount, streamText } from 'ai'
import { z } from 'zod'
import {
  getAggregatedMCPTools,
  type MCPServerWithConfig,
} from '../../services/mcpClients'
import {
  DOC_QUERY_MCP_SERVER_NAME,
  resolveMcpScope,
} from '../../services/mcpScope'
import { normalizeResponseExampleEvidenceFromParts } from '../sources/normalizeSources'
import { getChatModel } from './chatModelProvider'
import { getChatModelRegistry } from './chatModelRegistry'
import { withModelCitationIndices } from './citationInstructions'
import { resolveEffectiveMCPConfigurations } from './effectiveChatModes'
import { getOpenAIResponsesStore } from './openaiResponsesOptions'
import {
  prepareOwnerPreviewContext,
  previewDocQueryAllowedTools,
} from './ownerPreviewExecution'
import { mapAssistantStepContent } from './persistedAssistantContent'
import {
  providerRefusalDeflection,
  providerRefusalTransform,
} from './providerRefusal'

const evidenceSchema = z
  .array(
    z.object({
      citationIndex: z.number().int().positive(),
      sourceId: z.string().guid(),
      chunkId: z.string().min(1).max(256),
      contentHash: z.string().regex(/^[0-9a-f]{64}$/),
      citationAnchor: z.string().min(1).max(1024),
    })
  )
  .min(1)
  .max(99)
const TARGET_TIMEOUT_MS = 45_000

const configurationInclude = {
  course: { select: { displayName: true } },
  knowledgeBases: {
    where: { isEnabled: true, kb: { deletedAt: null } },
    select: { kbId: true },
    orderBy: { id: 'asc' },
  },
  mcpConfigurations: {
    orderBy: { id: 'asc' },
    select: {
      id: true,
      allowedTools: true,
      chatMode: true,
      isEnabled: true,
      mcpServerId: true,
      parameters: true,
      priority: true,
      mcpServer: {
        select: {
          id: true,
          name: true,
          url: true,
          authType: true,
          authSecret: true,
          parameters: true,
          isActive: true,
          passChatbotId: true,
          chatbotIdHeader: true,
        },
      },
    },
  },
} satisfies Prisma.ChatbotInclude

function modelDigest(model: ReturnType<typeof getChatModelRegistry>[number]) {
  return computeResponseExampleBaselineValueDigest({
    id: model.id,
    deploymentId: model.deploymentId,
    maxOutputTokens: model.maxOutputTokens,
    usesResponsesApi: model.usesResponsesApi,
    supportsReasoning: model.supportsReasoning,
    cost: model.cost,
    supportedReasoningEfforts: model.supportedReasoningEfforts,
  })
}

async function currentCase(scope: ResponseExampleBaselineJobScope) {
  const entry = await prisma.responseExampleTest.findFirst({
    where: { id: scope.runId, exampleId: scope.caseId },
    select: {
      id: true,
      question: true,
      chatMode: true,
      expectedEvidence: true,
      status: true,
      ownerId: true,
      deadline: true,
      exampleUpdatedAt: true,
      configurationDigest: true,
      modelId: true,
      modelConfigurationDigest: true,
      example: {
        select: {
          status: true,
          updatedAt: true,
          set: { select: { chatbotId: true } },
        },
      },
    },
  })
  if (
    !entry ||
    entry.ownerId !== scope.ownerId ||
    entry.example.set.chatbotId !== scope.chatbotId ||
    entry.example.status !== 'APPROVED' ||
    entry.status !== 'RUNNING' ||
    entry.deadline <= new Date() ||
    entry.example.updatedAt.getTime() !== entry.exampleUpdatedAt.getTime()
  )
    throw new Error('BASELINE_STALE')
  const chatbot = await prisma.chatbot.findFirst({
    where: {
      id: scope.chatbotId,
      ownerId: scope.ownerId,
      status: { not: 'PAUSED' },
      owner: { aiFeaturesEnabled: true },
    },
    include: configurationInclude,
  })
  if (
    !chatbot ||
    computeResponseExampleBaselineConfigurationDigest(chatbot) !==
      entry.configurationDigest
  )
    throw new Error('BASELINE_STALE')
  const expected = evidenceSchema.parse(entry.expectedEvidence)
  const resources = await loadCurrentResponseExampleResources(
    prisma,
    scope.chatbotId,
    expected.map((ref) => ref.sourceId)
  )
  if (
    expected.some(
      (ref) =>
        !resources.some(
          (resource) =>
            resource.id === ref.sourceId &&
            resource.deletedAt === null &&
            resource.activeContentSha256 === ref.contentHash
        )
    )
  )
    throw new Error('BASELINE_SOURCES_UNAVAILABLE')
  const model = getChatModelRegistry().find(
    (item) => item.id === CHAT_BASE_MODEL_ID && item.usageClass === 'BASE'
  )
  if (
    !model ||
    model.id !== entry.modelId ||
    modelDigest(model) !== entry.modelConfigurationDigest
  )
    throw new Error('BASELINE_MODEL_UNAVAILABLE')
  return { entry, chatbot, model }
}

async function markFailed(
  scope: ResponseExampleBaselineJobScope,
  code: string
) {
  await prisma.responseExampleTest.updateMany({
    where: {
      id: scope.runId,
      exampleId: scope.caseId,
      ownerId: scope.ownerId,
      example: { set: { chatbotId: scope.chatbotId } },
      status: 'RUNNING',
    },
    data: {
      status: 'FAILED',
      assessmentStatus: 'UNAVAILABLE',
      errorCode: code,
    },
  })
}

export async function executeResponseExampleBaselineCase(
  scope: ResponseExampleBaselineJobScope,
  caseSignal: AbortSignal
) {
  let operationId: string | undefined
  let providerDispatched = false
  let usage:
    | { inputTokens: number | null; outputTokens: number | null }
    | undefined
  let usageComplete = false
  let allStepUsageKnown = true
  let closeTools: (() => Promise<void>) | undefined
  const readUsage = (): {
    inputTokens: number | null
    outputTokens: number | null
  } => usage ?? { inputTokens: null, outputTokens: null }
  try {
    const { entry, chatbot, model: modelConfig } = await currentCase(scope)
    const modeConfigurations = resolveEffectiveMCPConfigurations(
      chatbot.mcpConfigurations,
      entry.chatMode
    )
    if (
      modeConfigurations.some(
        (item) =>
          item.mcpServer.name !== DOC_QUERY_MCP_SERVER_NAME &&
          item.parameters &&
          typeof item.parameters === 'object' &&
          !Array.isArray(item.parameters) &&
          (item.parameters as Record<string, unknown>).required === true
      )
    )
      throw new Error('BASELINE_TOOLS_UNAVAILABLE')
    const kbConfigurations: MCPServerWithConfig[] = modeConfigurations
      .filter((item) => item.mcpServer.name === DOC_QUERY_MCP_SERVER_NAME)
      .flatMap((item) => {
        const allowedTools = previewDocQueryAllowedTools(item)
        if (allowedTools === null) return []
        return [
          {
            server: {
              ...item.mcpServer,
              authSecret: item.mcpServer.authSecret ?? '',
              chatbotIdHeader: item.mcpServer.chatbotIdHeader ?? undefined,
            },
            config: {
              allowedTools,
              parameters: item.parameters,
              priority: item.priority,
            },
          },
        ]
      })
    if (!kbConfigurations.length) throw new Error('BASELINE_TOOLS_UNAVAILABLE')
    const kbIds = resolveMcpScope(
      chatbot.mcpConfigurations.filter((item) => item.isEnabled !== false),
      entry.chatMode,
      modeConfigurations
    )
    if (
      kbIds?.length !== 1 ||
      chatbot.knowledgeBases.length !== 1 ||
      kbIds[0] !== chatbot.knowledgeBases[0]?.kbId
    )
      throw new Error('BASELINE_TOOLS_UNAVAILABLE')
    const handle = await getAggregatedMCPTools(
      kbConfigurations,
      {
        chatbotId: scope.chatbotId,
        authMode: 'account',
        ownerPreviewUserId: scope.ownerId,
        kbIds,
        sessionId: randomUUID(),
        knowledgeGraphRetrievalEnabled: chatbot.knowledgeGraphRetrievalEnabled,
      },
      { requestTimeoutMs: 10_000 }
    )
    let toolsClosed = false
    closeTools = async () => {
      if (!toolsClosed) {
        toolsClosed = true
        await handle.close()
      }
    }
    if (Object.hasOwn(handle.tools, 'search_response_examples'))
      throw new Error('BASELINE_TOOL_COLLISION')
    const context = await prepareOwnerPreviewContext({
      prisma,
      chatbot,
      tools: handle.tools,
      selectedMode: entry.chatMode,
      responseExampleRole: 'excluded',
    })
    if (!context.docQueryToolName) throw new Error('BASELINE_TOOLS_UNAVAILABLE')
    const { model } = getChatModel(
      { ...chatbot, openaiApiKey: null, openaiBaseUrl: null },
      modelConfig
    )
    const providerOptions = {
      openai: {
        ...(modelConfig.usesResponsesApi
          ? { store: getOpenAIResponsesStore() }
          : {}),
        ...(modelConfig.supportsReasoning
          ? {
              forceReasoning: true,
              reasoningEffort: modelConfig.supportedReasoningEfforts.includes(
                'low'
              )
                ? ('low' as const)
                : modelConfig.supportedReasoningEfforts[0],
            }
          : {}),
      },
    }
    caseSignal.throwIfAborted()
    const operation = await claimBaselineOperation(prisma, {
      ...scope,
      inputRate: modelConfig.cost.input,
      outputRate: modelConfig.cost.output,
    })
    if (!operation) return { continueRun: false }
    operationId = operation.id
    caseSignal.throwIfAborted()
    await currentCase(scope)
    caseSignal.throwIfAborted()
    if (!(await markBaselineOperationDispatched(prisma, operationId)))
      return { continueRun: false }
    providerDispatched = true
    let targetFailed = false
    const result = streamText({
      model,
      instructions: context.effectiveSystemPrompt,
      messages: [{ role: 'user', content: entry.question }],
      maxOutputTokens: modelConfig.maxOutputTokens,
      maxRetries: 0,
      stopWhen: isStepCount(5),
      abortSignal: AbortSignal.any([
        caseSignal,
        AbortSignal.timeout(TARGET_TIMEOUT_MS),
      ]),
      providerOptions,
      tools: context.tools,
      experimental_transform: providerRefusalTransform(
        providerRefusalDeflection(
          context.turnSettings.replyLanguage ?? null,
          entry.question,
          undefined
        )
      ),
      toolChoice: 'auto',
      allowSystemInMessages: true,
      prepareStep: ({
        stepNumber,
        steps,
        initialMessages,
        responseMessages,
      }) => ({
        ...(context.quizzerDocQueryToolName && stepNumber === 0
          ? {
              toolChoice: {
                type: 'tool' as const,
                toolName: context.quizzerDocQueryToolName,
              },
            }
          : {}),
        messages: [
          ...initialMessages,
          ...(context.docQueryToolName && stepNumber > 0
            ? withModelCitationIndices(responseMessages, steps)
            : responseMessages),
          context.languageReminder,
        ],
      }),
      onError: () => {
        targetFailed = true
      },
      onAbort: () => {
        targetFailed = true
        usageComplete = false
      },
      onStepEnd: (step) => {
        const previous = usage ?? { inputTokens: 0, outputTokens: 0 }
        allStepUsageKnown &&=
          step.usage.inputTokens !== undefined &&
          step.usage.outputTokens !== undefined
        usage = {
          inputTokens:
            (previous.inputTokens ?? 0) + (step.usage.inputTokens ?? 0),
          outputTokens:
            (previous.outputTokens ?? 0) + (step.usage.outputTokens ?? 0),
        }
      },
      onEnd: () => {
        usageComplete = !targetFailed && allStepUsageKnown
      },
    })
    await result.consumeStream()
    const [answer, reason, steps] = await Promise.all([
      result.text,
      result.finishReason,
      result.steps,
    ])
    if (
      targetFailed ||
      reason !== 'stop' ||
      answer.trim().length === 0 ||
      answer.length > 20_000
    )
      throw new Error('BASELINE_TARGET_FAILED')
    const references = normalizeResponseExampleEvidenceFromParts(
      mapAssistantStepContent(steps),
      answer
    )
    const actual = evidenceSchema.safeParse(references)
    const actualResources = actual.success
      ? await loadCurrentResponseExampleResources(
          prisma,
          scope.chatbotId,
          actual.data.map((ref) => ref.sourceId)
        ).catch(() => [])
      : []
    const safeReferences = actual.success
      ? actual.data.filter((ref) =>
          actualResources.some(
            (resource) =>
              resource.id === ref.sourceId &&
              resource.deletedAt === null &&
              resource.activeContentSha256 === ref.contentHash
          )
        )
      : []
    const grounded =
      actual.success &&
      safeReferences.length === actual.data.length &&
      hasCompleteResponseExampleCitationParity({
        referenceAnswer: answer,
        evidenceReferences: safeReferences,
      })
    const updated = await prisma.responseExampleTest.updateMany({
      where: {
        id: scope.runId,
        exampleId: scope.caseId,
        ownerId: scope.ownerId,
        status: 'RUNNING',
      },
      data: {
        actualAnswer: answer,
        actualEvidence: safeReferences,
        status: 'COMPLETED',
        assessmentStatus: grounded ? 'PENDING' : 'UNAVAILABLE',
        errorCode: grounded ? null : 'BASELINE_TARGET_UNASSESSED',
      },
    })
    await settleBaselineOperation(prisma, {
      operationId,
      inputTokens: readUsage().inputTokens,
      outputTokens: readUsage().outputTokens,
      usageComplete,
    })
    operationId = undefined
    providerDispatched = false
    return { continueRun: updated.count > 0 }
  } catch (error) {
    if (operationId) {
      if (providerDispatched)
        await settleBaselineOperation(prisma, {
          operationId,
          inputTokens: readUsage().inputTokens,
          outputTokens: readUsage().outputTokens,
          usageComplete,
        })
      else await releaseBaselineOperation(prisma, operationId)
    }
    const code =
      error &&
      typeof error === 'object' &&
      'code' in error &&
      typeof error.code === 'string'
        ? error.code
        : error instanceof Error && error.message.startsWith('BASELINE_')
          ? error.message
          : 'BASELINE_TARGET_FAILED'
    await markFailed(scope, code)
    return { continueRun: false }
  } finally {
    await closeTools?.()
  }
}
