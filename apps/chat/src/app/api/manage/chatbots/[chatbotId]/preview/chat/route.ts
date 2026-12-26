import { isAssessmentMode } from '@/src/lib/assessmentMode'
import {
  loadCanonicalModeDocQuery,
  revalidateModeSource,
} from '@/src/lib/server/currentChatModeSource'
import { randomUUID } from 'node:crypto'
import { prisma } from '@klicker-uzh/prisma'
import { isChatUsageClassEntitled } from '@klicker-uzh/util'
import {
  consumeStream,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  type ToolSet,
  type UIMessage,
} from 'ai'
import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  DEFAULT_ANSWER_STYLE,
  DEFAULT_ANSWER_TONE,
} from '@/src/lib/config/answerStyles'
import { SHOW_FEEDBACK_TOOL_NAME } from '@/src/lib/feedback'
import { resolveOwnerPreviewModel } from '@/src/lib/ownerPreviewPolicy'
import {
  answerStyleSchema,
  answerToneSchema,
} from '@/src/lib/server/answerStyleInstructions'
import { getChatModel } from '@/src/lib/server/chatModelProvider'
import {
  getAutomaticModelId,
  getModelsForChatbot,
} from '@/src/lib/server/chatModelRegistry'
import { withModelCitationIndices } from '@/src/lib/server/citationInstructions'
import {
  getCustomModeTurnSettings,
  resolveEffectiveChatModeOptions,
  resolveEffectiveMCPConfigurations,
  resolveRequestedChatMode,
} from '@/src/lib/server/effectiveChatModes'
import {
  formatMeetingClock,
  replyLanguageReminder,
} from '@/src/lib/server/languageInstructions'
import {
  MANAGE_CHAT_BODY_TIMEOUT_MS,
  MANAGE_CHAT_TOTAL_TIMEOUT_MS,
  readBoundedJson,
  validateManageChatRequest,
} from '@/src/lib/server/manageChatRequest'
import {
  isToolAllowed,
  REQUIRED_MCP_UNAVAILABLE_CODE,
  RequiredMCPUnavailableError,
} from '@/src/lib/server/mcpRuntimePolicy'
import { getOpenAIResponsesStore } from '@/src/lib/server/openaiResponsesOptions'
import { withOwnerPreviewAuth } from '@/src/lib/server/ownerPreviewAuth'
import { resolveOwnerPreviewModeConfigurations } from '@/src/lib/server/previewAuthoringConfig'
import { buildPromptCacheRequest } from '@/src/lib/server/promptCacheIdentity'
import {
  latestUserText,
  providerRefusalDeflection,
  providerRefusalTransform,
} from '@/src/lib/server/providerRefusal'
import {
  issuePreviewResponseExampleReceipt,
  RESPONSE_EXAMPLE_RECEIPT_DATA_PART,
} from '@/src/lib/server/responseExampleReceipt'
import {
  createResponseExampleSearchTool,
  loadResponseExampleRuntimeSkill,
  RESPONSE_EXAMPLE_SEARCH_TOOL_NAME,
} from '@/src/lib/server/responseExampleRuntime'
import { compileSystemPrompt } from '@/src/lib/server/systemPromptCompiler'
import { isDocQueryToolName } from '@/src/lib/sources/normalizeSources'
import { chatModelUnavailableResponse } from '@/src/services/accountUsage'
import {
  createShowFeedbackTool,
  feedbackAttemptsLeft,
  isFeedbackToolEnabled,
} from '@/src/services/feedbackTool'
import {
  getAggregatedMCPTools,
  type MCPServerWithConfig,
  type MCPToolsHandle,
} from '@/src/services/mcpClients'
import {
  DOC_QUERY_MCP_SERVER_NAME,
  knowledgeBaseScopeMatches,
  resolveModeKnowledgeBaseScope,
  ownedKnowledgeBaseLinks,
} from '@/src/services/mcpScope'
import { createRateLimiter } from '@/src/services/rateLimiter'

export const runtime = 'nodejs'
export const maxDuration = 60

const PREVIEW_MAX_BODY_BYTES = 512 * 1024
const previewRateLimiter = createRateLimiter(20, 5 * 60 * 1000)

const previewOptionsSchema = z.object({
  answerStyle: answerStyleSchema,
  answerTone: answerToneSchema,
  selectedMode: z.string().trim().min(1).max(100).optional(),
  selectedModel: z.string().trim().min(1).max(100).optional(),
  reasoningEffort: z.string().trim().min(1).max(100).nullable().optional(),
})

function isRequiredMcp(parameters: unknown): boolean {
  return Boolean(
    parameters &&
      typeof parameters === 'object' &&
      !Array.isArray(parameters) &&
      (parameters as Record<string, unknown>).required === true
  )
}

/**
 * Narrows one effective preview binding to document retrieval without
 * widening what its stored allow-list permits. A required alias keeps its
 * single raw tool name so the MCP client can expose it as `doc_query`.
 */
function previewDocQueryAllowedTools(configuration: {
  allowedTools?: unknown
  parameters?: unknown
}): string[] | null {
  const parameters =
    configuration.parameters &&
    typeof configuration.parameters === 'object' &&
    !Array.isArray(configuration.parameters)
      ? (configuration.parameters as Record<string, unknown>)
      : null
  const allowedTools = configuration.allowedTools

  if (parameters?.required === true) {
    if (parameters.toolAlias !== 'doc_query') return []
    if (
      Array.isArray(allowedTools) &&
      allowedTools.length === 1 &&
      typeof allowedTools[0] === 'string' &&
      allowedTools[0].length > 0 &&
      !/[*?]/.test(allowedTools[0])
    ) {
      return [allowedTools[0]]
    }
    return Array.isArray(allowedTools) &&
      allowedTools.every((name) => typeof name === 'string') &&
      allowedTools.length > 0 &&
      isToolAllowed('doc_query', allowedTools)
      ? ['doc_query']
      : []
  }

  if (allowedTools !== undefined && allowedTools !== null) {
    if (
      !Array.isArray(allowedTools) ||
      allowedTools.some((tool) => typeof tool !== 'string')
    ) {
      return null
    }
    if (allowedTools.length > 0 && !isToolAllowed('doc_query', allowedTools)) {
      return null
    }
  }

  return ['doc_query']
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string }> }
) {
  if (isAssessmentMode()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const { chatbotId } = await params
  const auth = await withOwnerPreviewAuth(chatbotId)
  if ('response' in auth) return auth.response

  const rateLimit = previewRateLimiter.check(auth.userId)
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil(rateLimit.retryAfterMs / 1000)),
        },
      }
    )
  }

  const requestSignal = AbortSignal.any([
    req.signal,
    AbortSignal.timeout(MANAGE_CHAT_TOTAL_TIMEOUT_MS),
  ])
  const bodySignal = AbortSignal.any([
    requestSignal,
    AbortSignal.timeout(MANAGE_CHAT_BODY_TIMEOUT_MS),
  ])
  const body = await readBoundedJson(req, PREVIEW_MAX_BODY_BYTES, bodySignal)
  if (!body.ok) {
    return NextResponse.json(
      {
        error:
          body.error === 'TOO_LARGE'
            ? 'Request body too large'
            : body.error === 'TIMEOUT'
              ? 'Request timed out'
              : 'Invalid request body',
      },
      {
        status:
          body.error === 'TOO_LARGE'
            ? 413
            : body.error === 'TIMEOUT'
              ? 408
              : 400,
      }
    )
  }

  const options = previewOptionsSchema.safeParse(body.value)
  const parsed = await validateManageChatRequest(body.value)
  if (!options.success || !parsed) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
  if (
    parsed.messages.some((message) =>
      message.parts.some((part) => part.type === 'file')
    )
  ) {
    return NextResponse.json(
      { error: 'Attachments are not available in preview' },
      { status: 400 }
    )
  }

  const chatbot = await prisma.chatbot.findUnique({
    where: { id: chatbotId, ownerId: auth.userId },
    include: {
      owner: {
        select: {
          aiFeaturesEnabled: true,
          aiSubscriptionTier: true,
          aiChatbotCostCenter: true,
        },
      },
      course: {
        select: { displayName: true },
      },
      knowledgeBases: {
        // Owner preview resolves the saved draft's selection, so it needs every
        // managed row. A disabled or stale explicit link must fail closed
        // rather than look like a chatbot without links.
        select: {
          id: true,
          kbId: true,
          isEnabled: true,
          isDefault: true,
          kb: {
            select: {
              deletedAt: true,
              ownerId: true,
              name: true,
              knowledgeGraphEnabled: true,
            },
          },
        },
        orderBy: { id: 'asc' },
      },
      mcpConfigurations: {
        include: { mcpServer: true },
        orderBy: { priority: 'asc' },
      },
    },
  })
  if (!chatbot) {
    return NextResponse.json({ error: 'Chatbot not found' }, { status: 404 })
  }
  if (!chatbot.owner.aiFeaturesEnabled) {
    return NextResponse.json(
      { error: 'Account AI approval is required for preview' },
      { status: 403 }
    )
  }

  const previewModeConfigurations =
    resolveOwnerPreviewModeConfigurations(chatbot)
  const modeOptions = resolveEffectiveChatModeOptions(
    chatbot.systemPrompts,
    chatbot.mcpConfigurations,
    previewModeConfigurations.standardModeConfig,
    {
      allowUnapprovedModes: true,
      customModeConfig: previewModeConfigurations.customModeConfig,
    }
  )
  const selectedMode = resolveRequestedChatMode(
    modeOptions,
    options.data.selectedMode
  )
  if (!selectedMode || !Object.hasOwn(modeOptions, selectedMode)) {
    return NextResponse.json(
      {
        error: options.data.selectedMode
          ? `Unsupported chat mode: ${options.data.selectedMode}`
          : 'No chat mode is available',
      },
      { status: 400 }
    )
  }

  const modeConfigurations = resolveEffectiveMCPConfigurations(
    chatbot.mcpConfigurations,
    selectedMode
  )
  if (
    modeConfigurations.some(
      (configuration) =>
        configuration.mcpServer.name !== DOC_QUERY_MCP_SERVER_NAME &&
        isRequiredMcp(configuration.parameters)
    )
  ) {
    return NextResponse.json(
      { error: 'This chatbot mode cannot be previewed yet' },
      { status: 503 }
    )
  }

  // Preview resolves the saved draft's mode selection. An explicit link that is
  // disabled, deleted or detached fails closed here instead of silently
  // previewing another source.
  const previewKnowledgeBaseScope = (() => {
    try {
      return resolveModeKnowledgeBaseScope({
        customModeConfig: previewModeConfigurations.customModeConfig,
        selectedMode,
        knowledgeBaseLinks: ownedKnowledgeBaseLinks(
          chatbot.knowledgeBases ?? [],
          chatbot.ownerId
        ),
        configurations: chatbot.mcpConfigurations,
        effectiveConfigurations: modeConfigurations,
      })
    } catch (error) {
      if (error instanceof RequiredMCPUnavailableError) return null
      throw error
    }
  })()
  if (!previewKnowledgeBaseScope) {
    return NextResponse.json(
      {
        error: 'Required MCP tool unavailable',
        code: REQUIRED_MCP_UNAVAILABLE_CODE,
      },
      { status: 503 }
    )
  }

  // Published response examples belong to the approved scope. A draft that
  // repoints the mode to another live link must not borrow them.
  const approvedKnowledgeBaseScope = (() => {
    try {
      return resolveModeKnowledgeBaseScope({
        customModeConfig: chatbot.customModeConfig,
        selectedMode,
        knowledgeBaseLinks: ownedKnowledgeBaseLinks(
          chatbot.knowledgeBases ?? [],
          chatbot.ownerId
        ),
        configurations: chatbot.mcpConfigurations,
        effectiveConfigurations: resolveEffectiveMCPConfigurations(
          chatbot.mcpConfigurations,
          selectedMode
        ),
      })
    } catch {
      return null
    }
  })()
  const examplesMatchApprovedScope =
    approvedKnowledgeBaseScope !== null &&
    knowledgeBaseScopeMatches(
      previewKnowledgeBaseScope,
      approvedKnowledgeBaseScope
    )

  const models = getModelsForChatbot(chatbot).map((model) => {
    return {
      ...model,
      // getModelsForChatbot applies the saved reasoning allow-list and keeps
      // the normalized capabilities under supportedReasoningEfforts. The
      // preview helper uses the public ModelOption name for the same list.
      allowedReasoningEfforts: model.supportedReasoningEfforts,
    }
  })
  const modelResolution = resolveOwnerPreviewModel({
    modelSelection: chatbot.modelSelection,
    models,
    automaticModelId: getAutomaticModelId(chatbot.allowedModelIds),
    requestedModelId: options.data.selectedModel,
    requestedReasoningEffort: options.data.reasoningEffort,
  })
  if (!modelResolution.model) {
    const isExplicitStudentModelRequest =
      chatbot.modelSelection && options.data.selectedModel !== undefined
    const status =
      modelResolution.reason === 'MODEL_UNAVAILABLE' &&
      !isExplicitStudentModelRequest
        ? 503
        : 400
    return NextResponse.json(
      {
        error:
          modelResolution.reason === 'MODEL_UNAVAILABLE'
            ? 'Model is not available for this chatbot'
            : modelResolution.reason === 'REASONING_EFFORT_NOT_SUPPORTED'
              ? 'This model does not support reasoning effort selection'
              : 'Reasoning effort is not available for this model',
      },
      { status }
    )
  }

  const { model: selectedModel, reasoningEffort } = modelResolution

  // Preview is owner-funded and writes no usage row, so it skips the budget
  // pre-check. Class admission still applies: an account without the advanced
  // tier and a cost center cannot start an advanced preview turn, exactly as in
  // the participant route.
  if (
    !isChatUsageClassEntitled({
      usageClass: selectedModel.usageClass,
      aiFeaturesEnabled: chatbot.owner.aiFeaturesEnabled,
      aiSubscriptionTier: chatbot.owner.aiSubscriptionTier,
      aiChatbotCostCenter: chatbot.owner.aiChatbotCostCenter,
    })
  ) {
    return chatModelUnavailableResponse(selectedModel.usageClass)
  }

  const kbConfigurations: MCPServerWithConfig[] =
    previewKnowledgeBaseScope.effectiveConfigurations
      .filter(
        (configuration) =>
          configuration.mcpServer.name === DOC_QUERY_MCP_SERVER_NAME
      )
      .flatMap((configuration) => {
        const allowedTools = previewDocQueryAllowedTools(configuration)
        return allowedTools === null
          ? []
          : [
              {
                server: {
                  id: configuration.mcpServer.id,
                  name: configuration.mcpServer.name,
                  url: configuration.mcpServer.url,
                  authType: configuration.mcpServer.authType,
                  authSecret: configuration.mcpServer.authSecret ?? '',
                  parameters: configuration.mcpServer.parameters,
                  isActive: configuration.mcpServer.isActive,
                  passChatbotId: configuration.mcpServer.passChatbotId,
                  chatbotIdHeader:
                    configuration.mcpServer.chatbotIdHeader ?? undefined,
                },
                config: {
                  allowedTools,
                  parameters: configuration.parameters,
                  priority: configuration.priority,
                },
              },
            ]
      })
  const configuredDocumentsBinding =
    kbConfigurations.length > 0 ||
    previewKnowledgeBaseScope.useCanonicalDocQuery === true

  let mcpToolsHandle: MCPToolsHandle | undefined
  const closeMcpTools = async () => {
    const activeHandle = mcpToolsHandle
    mcpToolsHandle = undefined
    await activeHandle?.close()
  }

  let tools: ToolSet = {}
  // Review accepts standard modes and legacy prompt keys, but not newly
  // authored custom modes that exist only in the preview configuration.
  const captureModeSupported =
    ['tutor', 'explainer', 'quizzer'].includes(selectedMode) ||
    (chatbot.systemPrompts !== null &&
      typeof chatbot.systemPrompts === 'object' &&
      !Array.isArray(chatbot.systemPrompts) &&
      Object.hasOwn(chatbot.systemPrompts, selectedMode))
  // A receipt binds the exact live link that served the preview. Without one
  // there is no capture, even when the mode used to be single-KB.
  const captureSource =
    captureModeSupported && previewKnowledgeBaseScope.link
      ? previewKnowledgeBaseScope.link
      : undefined
  const kbIds = previewKnowledgeBaseScope.kbIds
  try {
    if (
      previewKnowledgeBaseScope.useCanonicalDocQuery &&
      previewKnowledgeBaseScope.link
    ) {
      kbConfigurations.push(
        await loadCanonicalModeDocQuery(previewKnowledgeBaseScope.link.kbId)
      )
    }
    if (kbConfigurations.length > 0) {
      mcpToolsHandle = await getAggregatedMCPTools(kbConfigurations, {
        chatbotId,
        authMode: 'account',
        ownerPreviewUserId: auth.userId,
        ...(previewKnowledgeBaseScope.link
          ? {
              revalidateKnowledgeBaseScope: () =>
                revalidateModeSource(
                  chatbotId,
                  selectedMode,
                  previewKnowledgeBaseScope,
                  auth.userId
                ),
            }
          : {}),
        chatMode: selectedMode,
        kbIds,
        ...(previewKnowledgeBaseScope.link
          ? { kbLinkId: previewKnowledgeBaseScope.link.id }
          : {}),
        sessionId: randomUUID(),
        knowledgeGraphRetrievalEnabled: chatbot.knowledgeGraphRetrievalEnabled,
      })
      tools = mcpToolsHandle.tools
    }
  } catch (error) {
    await closeMcpTools()
    console.error('Owner preview MCP discovery failed:', {
      chatbotId,
      errorType: error instanceof Error ? error.name : typeof error,
    })
    return NextResponse.json(
      { error: 'Required chatbot tools are unavailable' },
      { status: 503 }
    )
  }

  try {
    let responseExampleSummary = ''
    try {
      // Published examples were reconciled against the approved link. A draft
      // that repoints its mode keeps them out of this preview.
      const responseExampleSkill = examplesMatchApprovedScope
        ? await loadResponseExampleRuntimeSkill({
            prisma,
            chatbotId,
            chatMode: selectedMode,
            role: 'included',
          })
        : null
      if (!responseExampleSkill) {
        responseExampleSummary = ''
      } else if (Object.hasOwn(tools, RESPONSE_EXAMPLE_SEARCH_TOOL_NAME)) {
        console.warn(
          'Response-example skill name conflicts with an existing tool; continuing without response examples',
          { chatbotId }
        )
      } else {
        tools = {
          ...tools,
          [RESPONSE_EXAMPLE_SEARCH_TOOL_NAME]:
            createResponseExampleSearchTool(responseExampleSkill),
        }
        responseExampleSummary = responseExampleSkill.summary
      }
    } catch (error) {
      console.warn(
        'Response-example skill loading failed; continuing without response examples',
        {
          chatbotId,
          errorType: error instanceof Error ? error.name : typeof error,
        }
      )
    }

    const toolNames = Object.keys(tools)
    const docQueryToolName = toolNames.find(isDocQueryToolName)
    const quizzerDocQueryToolName =
      selectedMode === 'quizzer' ? docQueryToolName : undefined

    if (
      selectedMode === 'quizzer' &&
      configuredDocumentsBinding &&
      !quizzerDocQueryToolName
    ) {
      await closeMcpTools()
      return NextResponse.json(
        {
          error: 'Required MCP tool unavailable',
          code: REQUIRED_MCP_UNAVAILABLE_CODE,
        },
        { status: 503 }
      )
    }
    const draftConfig = chatbot.draftConfig
    const savedAnswerPreferencesEnabled =
      draftConfig &&
      typeof draftConfig === 'object' &&
      !Array.isArray(draftConfig)
        ? (draftConfig as Record<string, unknown>).answerPreferencesEnabled
        : undefined
    const answerPreferencesEnabled =
      typeof savedAnswerPreferencesEnabled === 'boolean'
        ? savedAnswerPreferencesEnabled
        : chatbot.answerPreferencesEnabled
    const systemPrompt = compileSystemPrompt(
      chatbot.systemPrompts,
      selectedMode,
      {
        courseDisplayName: chatbot.course.displayName,
        toolNames,
        answerStyle: answerPreferencesEnabled
          ? options.data.answerStyle
          : DEFAULT_ANSWER_STYLE,
        answerTone: answerPreferencesEnabled
          ? options.data.answerTone
          : DEFAULT_ANSWER_TONE,
        standardModeConfig: previewModeConfigurations.standardModeConfig,
        // Owner preview is an authoring surface, so it compiles the saved
        // revision's custom modes rather than the currently approved set.
        customModeConfig: previewModeConfigurations.customModeConfig,
      }
    )
    const effectiveSystemPrompt = responseExampleSummary
      ? `${systemPrompt}\n\n${responseExampleSummary}`
      : systemPrompt
    // Preview persists no thread and its messages carry no timestamps, so a
    // meeting clock reports zero elapsed minutes here.
    const turnSettings = getCustomModeTurnSettings(
      previewModeConfigurations.customModeConfig,
      selectedMode
    )
    const languageReminder = replyLanguageReminder(
      turnSettings.replyLanguage ?? null,
      formatMeetingClock(turnSettings.meetingClock ?? null, null, new Date())
    )

    // The same feedback card as the participant chat, so owners preview what
    // learners will see. Quotes are checked against the owner's own messages.
    // Added after the system prompt, like in the participant chat, so course
    // grounding rules still see only course tools.
    const feedbackToolActive = isFeedbackToolEnabled(selectedMode)
    const modelTools: ToolSet = feedbackToolActive
      ? {
          ...tools,
          [SHOW_FEEDBACK_TOOL_NAME]: createShowFeedbackTool({
            learnerMessages: parsed.messages
              .filter((message) => message.role === 'user')
              .map((message) =>
                message.parts
                  .flatMap((part) => (part.type === 'text' ? [part.text] : []))
                  .join('\n')
              ),
          }),
        }
      : tools

    const modelMessages = await convertToModelMessages(parsed.messages, {
      ignoreIncompleteToolCalls: true,
    })
    const { model, routing } = getChatModel(chatbot, selectedModel)
    const promptCacheRequest =
      routing.source === 'default'
        ? await buildPromptCacheRequest({
            deploymentId: selectedModel.deploymentId,
            transport: selectedModel.usesResponsesApi ? 'responses' : 'chat',
            // Owner previews have no persisted thread, so one preview scope per
            // chatbot and mode shares the cached prefix.
            cacheScope: {
              chatbotId,
              mode: selectedMode,
              threadId: 'owner-preview',
              revisionVersion: chatbot.revisionVersion,
              ...(previewKnowledgeBaseScope.link
                ? {
                    knowledgeBaseId: previewKnowledgeBaseScope.link.kbId,
                    knowledgeBaseLinkId: previewKnowledgeBaseScope.link.id,
                  }
                : {}),
            },
            tools: modelTools,
          })
        : null

    const result = streamText({
      abortSignal: requestSignal,
      maxOutputTokens: selectedModel.maxOutputTokens,
      messages: modelMessages,
      model,
      instructions: effectiveSystemPrompt,
      providerOptions: {
        openai: {
          ...(promptCacheRequest
            ? { promptCacheKey: promptCacheRequest.promptCacheKey }
            : {}),
          ...(selectedModel.usesResponsesApi && {
            // Multi-step retrieval can reference provider response items. Keep
            // the platform policy here while leaving KlickerUZH conversations
            // stateless: this route never writes threads or messages.
            store: getOpenAIResponsesStore(),
          }),
          ...(reasoningEffort && reasoningEffort !== 'none'
            ? {
                // See the participant chat route: deployment ids defeat the
                // SDK's model-id based reasoning detection.
                forceReasoning: true,
                reasoningEffort,
                reasoningSummary: 'auto' as const,
              }
            : {}),
        },
      },
      // Each feedback attempt is a step; three attempts plus retrieval and the
      // closing text need more than the usual five.
      stopWhen: isStepCount(feedbackToolActive ? 7 : 5),
      // Same provider-refusal replacement as the participant chat.
      experimental_transform: providerRefusalTransform(
        providerRefusalDeflection(
          turnSettings.replyLanguage ?? null,
          latestUserText(parsed.messages),
          req.cookies.get('NEXT_LOCALE')?.value
        ),
        (finish) =>
          console.warn('Owner preview provider refusal replaced:', {
            chatbotId,
            chatMode: selectedMode,
            ...finish,
          })
      ),
      toolChoice: 'auto',
      // The reply-language reminder ends every step, after tool output, so
      // retrieved material in another language cannot set the reply language.
      allowSystemInMessages: true,
      // Step continuations carry the canonical citation indices, the same
      // contract the participant chat applies. Without them the model has no
      // index to cite and falls back to prose citations without chips.
      prepareStep: ({
        stepNumber,
        steps,
        initialMessages,
        responseMessages,
      }) => ({
        ...(quizzerDocQueryToolName && stepNumber === 0
          ? {
              toolChoice: {
                type: 'tool' as const,
                toolName: quizzerDocQueryToolName,
              },
            }
          : {}),
        ...(feedbackToolActive && !feedbackAttemptsLeft(steps)
          ? {
              activeTools: Object.keys(modelTools).filter(
                (name) => name !== SHOW_FEEDBACK_TOOL_NAME
              ),
            }
          : {}),
        messages: [
          ...initialMessages,
          ...(docQueryToolName && stepNumber > 0
            ? withModelCitationIndices(responseMessages, steps)
            : responseMessages),
          languageReminder,
        ],
      }),
      tools: promptCacheRequest?.tools ?? modelTools,
      toolOrder: promptCacheRequest?.toolOrder,
      onEnd: closeMcpTools,
      onAbort: closeMcpTools,
      onError: async (error) => {
        await closeMcpTools()
        console.error('Owner preview stream failed:', {
          chatbotId,
          errorType: error instanceof Error ? error.name : typeof error,
        })
      },
    })

    let completedResponse:
      | { isAborted: boolean; responseMessage: UIMessage }
      | undefined
    const resultStream = result.toUIMessageStream<UIMessage>({
      originalMessages: parsed.messages,
      sendReasoning: true,
      sendFinish: false,
      onError: (error) => {
        void closeMcpTools()
        console.error('Owner preview UI stream failed:', {
          chatbotId,
          errorType: error instanceof Error ? error.name : typeof error,
        })
        return 'Chatbot preview request failed'
      },
      onEnd: ({ isAborted, responseMessage }) => {
        completedResponse = { isAborted, responseMessage }
      },
    })
    const stream = createUIMessageStream<UIMessage>({
      execute: async ({ writer }) => {
        for await (const part of resultStream) writer.write(part)

        const finishReason = await result.finishReason
        if (completedResponse) {
          try {
            const receipt = await issuePreviewResponseExampleReceipt({
              requestMessages: parsed.messages,
              responseMessage: completedResponse.responseMessage,
              finishReason,
              isAborted: completedResponse.isAborted,
              ownerId: auth.userId,
              chatbotId,
              kbId: captureSource?.kbId,
              kbLinkId: captureSource?.id,
              chatMode: selectedMode,
            })
            if (receipt) {
              writer.write({
                type: RESPONSE_EXAMPLE_RECEIPT_DATA_PART,
                data: receipt,
              })
            }
          } catch (error) {
            console.error('Owner preview receipt issuance failed:', {
              chatbotId,
              errorType: error instanceof Error ? error.name : typeof error,
            })
            writer.write({
              type: RESPONSE_EXAMPLE_RECEIPT_DATA_PART,
              data: { unavailable: true },
            })
          }
        }

        writer.write({
          type: 'finish',
          finishReason,
          messageMetadata: {
            chatMode: selectedMode,
            modelId: selectedModel.id,
            reasoningEffort,
          },
        })
      },
      onError: (error) => {
        void closeMcpTools()
        console.error('Owner preview response stream failed:', {
          chatbotId,
          errorType: error instanceof Error ? error.name : typeof error,
        })
        return 'Chatbot preview request failed'
      },
    })

    return createUIMessageStreamResponse({
      stream,
      consumeSseStream: consumeStream,
    })
  } catch (error) {
    await closeMcpTools()
    console.error('Owner preview request failed:', {
      chatbotId,
      errorType: error instanceof Error ? error.name : typeof error,
    })
    return NextResponse.json(
      { error: 'Chatbot preview request failed' },
      { status: 500 }
    )
  }
}
