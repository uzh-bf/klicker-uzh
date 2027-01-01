import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  afterCallback: null as (() => unknown) | null,
  log: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
  withChatbotAuth: vi.fn(),
  checkDisclaimerStatus: vi.fn(),
  chatbotFindUnique: vi.fn(),
  threadFindFirst: vi.fn(),
  messageUpdateMany: vi.fn(),
  messageFindUnique: vi.fn(),
  messageCreate: vi.fn(),
  attachmentFindMany: vi.fn(),
  attachmentDeleteMany: vi.fn(),
  attachmentCreateMany: vi.fn(),
  threadUpdate: vi.fn(),
  transaction: vi.fn(),
  getAggregatedMCPTools: vi.fn(),
  closeMCPTools: vi.fn(),
  loadResponseExampleRuntimeSkill: vi.fn(),
  createResponseExampleSearchTool: vi.fn(),
  buildPromptCacheRequest: vi.fn(),
  createThread: vi.fn(),
  findFailedTurnThreadId: vi.fn(),
  deleteThread: vi.fn(),
  previewUserCredits: vi.fn(),
  getUserCredits: vi.fn(),
  decrementCredits: vi.fn(),
  claimChatTurn: vi.fn(),
  failChatTurn: vi.fn(),
  isChatAccountUsageEnforcementEnabled: vi.fn(),
  isChatAccountUsageAvailable: vi.fn(),
  finalizeChatTurn: vi.fn(),
  flushLangfuseTelemetry: vi.fn(async () => {}),
  ensureImagePreviewBase64: vi.fn(),
  getChatTraceContext: vi.fn(),
  getLangfuseAiSdkIntegration: vi.fn(),
  generateText: vi.fn(),
  isAiTelemetryEnabled: vi.fn(),
  langfuseObservationEnd: vi.fn(),
  langfuseObservationUpdate: vi.fn(),
  propagateAttributes: vi.fn(),
  startActiveObservation: vi.fn(),
  streamText: vi.fn(),
  roundChatUsageCredits: vi.fn(),
  streamConfig: null as Record<string, unknown> | null,
  responseOptions: null as Record<string, unknown> | null,
  ChatTurnConflictError: class ChatTurnConflictError extends Error {},
}))

vi.mock('@/src/lib/server/apiGuards', () => ({
  withChatbotAuth: mocks.withChatbotAuth,
}))

vi.mock('@/src/lib/server/logger', () => ({
  logger: {
    child: () => mocks.log,
    debug: mocks.log.debug,
    info: mocks.log.info,
    warn: mocks.log.warn,
    error: mocks.log.error,
  },
}))

vi.mock('@/src/services/disclaimers', () => ({
  DisclaimersService: {
    checkDisclaimerStatus: mocks.checkDisclaimerStatus,
  },
}))

vi.mock('@klicker-uzh/prisma', () => ({
  prisma: {
    chatbot: { findUnique: mocks.chatbotFindUnique },
    chatThread: {
      findFirst: mocks.threadFindFirst,
      update: mocks.threadUpdate,
    },
    chatMessage: {
      updateMany: mocks.messageUpdateMany,
      findUnique: mocks.messageFindUnique,
      create: mocks.messageCreate,
    },
    chatAttachment: {
      findMany: mocks.attachmentFindMany,
      deleteMany: mocks.attachmentDeleteMany,
      createMany: mocks.attachmentCreateMany,
    },
    $transaction: mocks.transaction,
  },
}))

vi.mock('@/src/services/mcpClients', () => ({
  getAggregatedMCPTools: mocks.getAggregatedMCPTools,
}))

vi.mock('@/src/lib/server/responseExampleRuntime', () => ({
  RESPONSE_EXAMPLE_SEARCH_TOOL_NAME: 'search_response_examples',
  loadResponseExampleRuntimeSkill: mocks.loadResponseExampleRuntimeSkill,
  createResponseExampleSearchTool: mocks.createResponseExampleSearchTool,
}))

vi.mock('@/src/services/threads', () => ({
  ThreadService: {
    createThread: mocks.createThread,
    findFailedTurnThreadId: mocks.findFailedTurnThreadId,
    deleteThread: mocks.deleteThread,
  },
}))

vi.mock('@/src/services/credits', () => ({
  CreditsService: {
    previewUserCredits: mocks.previewUserCredits,
    getUserCredits: mocks.getUserCredits,
    decrementCredits: mocks.decrementCredits,
  },
}))

vi.mock('@/src/services/accountUsage', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/src/services/accountUsage')>()
  return {
    CHAT_MODEL_UNAVAILABLE_ADVANCED: 'CHAT_MODEL_UNAVAILABLE_ADVANCED',
    CHAT_MODEL_UNAVAILABLE_BASE: 'CHAT_MODEL_UNAVAILABLE_BASE',
    chatModelUnavailableResponse: actual.chatModelUnavailableResponse,
    CHAT_TURN_ALREADY_COMPLETED_CODE: 'CHAT_TURN_ALREADY_COMPLETED',
    ChatTurnConflictError: mocks.ChatTurnConflictError,
    claimChatTurn: mocks.claimChatTurn,
    failChatTurn: mocks.failChatTurn,
    finalizeChatTurn: mocks.finalizeChatTurn,
    isChatAccountUsageEnforcementEnabled:
      mocks.isChatAccountUsageEnforcementEnabled,
    isChatAccountUsageAvailable: mocks.isChatAccountUsageAvailable,
    roundChatUsageCredits: mocks.roundChatUsageCredits,
  }
})

vi.mock('@/src/lib/server/imagePreview', () => ({
  ensureImagePreviewBase64: mocks.ensureImagePreviewBase64,
}))

vi.mock('@/src/lib/server/promptCacheIdentity', () => ({
  buildPromptCacheRequest: mocks.buildPromptCacheRequest,
}))

vi.mock('@/src/lib/server/langfuseTracing', () => ({
  registerLangfuseTelemetry: vi.fn().mockResolvedValue(undefined),
  flushLangfuseTelemetry: mocks.flushLangfuseTelemetry,
  getChatTraceContext: mocks.getChatTraceContext,
  getTraceIdForMessage: vi.fn().mockResolvedValue('synthetic-trace-id'),
  getLangfuseAiSdkIntegration: mocks.getLangfuseAiSdkIntegration,
  isAiTelemetryEnabled: mocks.isAiTelemetryEnabled,
  LANGFUSE_CHAT_TRACE_NAME: 'generate-chat-response',
}))

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('next/server')>()
  return { ...actual, after: mocks.after }
})

vi.mock('@langfuse/tracing', () => ({
  propagateAttributes: mocks.propagateAttributes,
  startActiveObservation: mocks.startActiveObservation,
}))

vi.mock('@/src/lib/server/openaiCachePolicy', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../src/lib/server/openaiCachePolicy')
  >()),
  createOpenAIFetch: vi.fn(),
}))

vi.mock('@ai-sdk/openai', () => ({
  createOpenAI: () => ({
    chat: (deploymentId: string) => ({ deploymentId }),
    responses: (deploymentId: string) => ({ deploymentId }),
  }),
}))

vi.mock('ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ai')>()
  return {
    ...actual,
    generateText: mocks.generateText,
    streamText: mocks.streamText,
  }
})

import { POST } from '../src/app/api/chatbots/[chatbotId]/chat/route'
import { stepReminder } from '../src/lib/server/calculatorTool'
import { RequiredMCPUnavailableError } from '../src/lib/server/mcpRuntimePolicy'

// Tutor and quizzer steps end with one system message that carries the
// precision rule and the reply-language reminder.
const STEP_REMINDER = {
  role: 'system',
  content: expect.stringContaining(stepReminder('tutor').content),
}

type StreamCallbacks = {
  onEnd: (result: {
    usage: {
      inputTokens: number
      outputTokens: number
      totalTokens: number
    } | null
    steps: Array<{ content: unknown[] }>
    reasoningText?: string
    providerMetadata?: unknown
    response?: { modelId?: string }
  }) => Promise<void>
  onStepEnd: (step: {
    content: unknown[]
    response?: { modelId?: string }
  }) => Promise<void>
  onAbort: (result: {
    steps: Array<{
      content: unknown[]
      usage?: { inputTokens: number; outputTokens: number }
      response?: { modelId?: string }
    }>
  }) => Promise<void>
  onError: (error: unknown) => Promise<void>
}

type ResponseOptions = {
  onError: (error: unknown) => string
  messageMetadata: (input: {
    part: {
      type: string
      finishReason?: string
      totalUsage?: {
        inputTokens: number
        outputTokens: number
      }
    }
  }) => unknown
}

function streamCallbacks(): StreamCallbacks {
  return mocks.streamConfig as unknown as StreamCallbacks
}

function responseOptions(): ResponseOptions {
  return mocks.responseOptions as unknown as ResponseOptions
}

function chatbot(overrides: Record<string, unknown> = {}) {
  return {
    id: 'chatbot-1',
    ownerId: 'owner-1',
    owner: {
      aiFeaturesEnabled: true,
      aiSubscriptionTier: 'ADVANCED',
      aiChatbotCostCenter: 'cost-center-1',
    },
    course: { displayName: 'Test Course' },
    systemPrompts: { tutor: { prompt: 'Use course material.' } },
    mcpConfigurations: [],
    modelSelection: true,
    allowedModelIds: ['gpt-4.1', 'gpt-6-luna'],
    allowedReasoningEffortsByModel: null,
    openaiApiKey: null,
    openaiBaseUrl: null,
    ...overrides,
  }
}

function createRequest({
  selectedModel = 'gpt-4.1',
  selectedMode = 'tutor',
  assistantMessageId = 'assistant-1',
  images = [],
  documentPages = [],
  threadId = 'thread-1',
  allowRegeneration = false,
}: {
  selectedModel?: string
  selectedMode?: string
  assistantMessageId?: string
  images?: string[]
  documentPages?: string[]
  threadId?: string | null
  allowRegeneration?: boolean
} = {}) {
  return new NextRequest('http://localhost/api/chatbots/chatbot-1/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      messages: [{ id: 'message-1', role: 'user', content: 'Explain this.' }],
      threadId,
      selectedModel,
      selectedMode,
      assistantMessageId,
      ...(allowRegeneration ? { allowRegeneration: true } : {}),
      images,
      documentPages,
    }),
  })
}

describe('account usage chat route', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    // The devcontainer turns the feedback tool on; these tests assume it off.
    vi.stubEnv('CHAT_FEEDBACK_TOOL', '')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mocks.streamConfig = null
    mocks.responseOptions = null
    mocks.afterCallback = null
    mocks.after.mockImplementation((callback: () => unknown) => {
      mocks.afterCallback = callback
    })
    mocks.withChatbotAuth.mockResolvedValue({ participantId: 'participant-1' })
    mocks.checkDisclaimerStatus.mockResolvedValue({
      required: false,
      accepted: true,
    })
    mocks.chatbotFindUnique.mockResolvedValue(chatbot())
    mocks.getAggregatedMCPTools.mockResolvedValue({
      tools: {},
      close: mocks.closeMCPTools,
    })
    mocks.loadResponseExampleRuntimeSkill.mockResolvedValue({
      summary: '',
      setDigest: 'synthetic-set-digest',
      projectionDigest: 'synthetic-projection-digest',
      search: vi.fn(),
    })
    mocks.createResponseExampleSearchTool.mockReturnValue({
      description: 'Synthetic response-example search tool',
    })
    mocks.buildPromptCacheRequest.mockResolvedValue(null)
    mocks.claimChatTurn.mockResolvedValue({
      outcome: 'claimed',
      lifecycleAttemptId: '00000000-0000-4000-8000-000000000001',
    })
    mocks.failChatTurn.mockResolvedValue(undefined)
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(true)
    mocks.isChatAccountUsageAvailable.mockResolvedValue(true)
    mocks.roundChatUsageCredits.mockImplementation((value: number) => ({
      toNumber: () => Number(value.toFixed(6)),
    }))
    mocks.previewUserCredits.mockResolvedValue({ current: 5, total: 5 })
    mocks.getUserCredits.mockResolvedValue({ current: 5, total: 5 })
    mocks.findFailedTurnThreadId.mockResolvedValue(null)
    mocks.deleteThread.mockResolvedValue(true)
    mocks.threadFindFirst.mockResolvedValue({ id: 'thread-1' })
    mocks.attachmentFindMany.mockResolvedValue([])
    mocks.messageUpdateMany.mockResolvedValue({ count: 0 })
    mocks.messageFindUnique.mockResolvedValue(null)
    mocks.messageCreate.mockResolvedValue({ id: 'message-1' })
    mocks.threadUpdate.mockResolvedValue({ id: 'thread-1' })
    mocks.transaction.mockResolvedValue([])
    mocks.finalizeChatTurn.mockImplementation(async (input) => ({
      outcome: 'completed',
      creditsUsed:
        input.rawCreditsUsed === null
          ? null
          : Number(input.rawCreditsUsed.toFixed(6)),
    }))
    mocks.streamText.mockImplementation((config) => {
      mocks.streamConfig = config as Record<string, unknown>
      return {
        toUIMessageStreamResponse: (options: Record<string, unknown>) => {
          mocks.responseOptions = options
          return new Response('{}', {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        },
      }
    })
    mocks.isAiTelemetryEnabled.mockReturnValue(false)
    mocks.getChatTraceContext.mockResolvedValue({
      parentSpanContext: {
        spanId: '0123456789abcdef',
        traceFlags: 1,
        traceId: '0123456789abcdef0123456789abcdef',
      },
      pseudonymousChatbotId: 'pseudonymous-chatbot',
      sessionId: 'pseudonymous-session',
      traceId: '0123456789abcdef0123456789abcdef',
    })
    mocks.getLangfuseAiSdkIntegration.mockReturnValue({
      name: 'test-langfuse-integration',
    })
    mocks.propagateAttributes.mockImplementation(
      (_attributes, callback: () => unknown) => callback()
    )
    mocks.startActiveObservation.mockImplementation(
      (_name, callback: (observation: unknown) => unknown) =>
        callback({
          end: mocks.langfuseObservationEnd,
          update: mocks.langfuseObservationUpdate,
        })
    )
  })

  test.each([
    'tutor',
    'explainer',
    'quizzer',
    'writing-coach',
  ])('sends full current lecturer context to the %s model on each request', async (mode) => {
    const contexts = ['x'.repeat(1000), 'y'.repeat(1000)]
    for (const [index, scopeNote] of contexts.entries()) {
      mocks.chatbotFindUnique.mockResolvedValueOnce(
        chatbot({
          standardModeConfig: {
            tutorEnabled: true,
            explainerEnabled: true,
            quizzerEnabled: true,
            writingCoachEnabled: true,
            scopeNote,
          },
          mcpConfigurations:
            mode === 'quizzer'
              ? [
                  {
                    chatMode: 'quizzer',
                    isEnabled: true,
                    allowedTools: ['doc_query'],
                    parameters: null,
                    mcpServer: { id: 'synthetic-server' },
                  },
                ]
              : [],
        })
      )
      mocks.getAggregatedMCPTools.mockResolvedValueOnce(
        mode === 'quizzer'
          ? { tools: { Course_doc_query: {} }, close: mocks.closeMCPTools }
          : { tools: {}, close: mocks.closeMCPTools }
      )
      const response = await POST(
        createRequest({
          selectedMode: mode,
          assistantMessageId: `assistant-context-${index}`,
        }),
        {
          params: Promise.resolve({ chatbotId: 'chatbot-1' }),
        }
      )
      expect(response.status).toBe(200)
      expect(mocks.streamText).toHaveBeenCalledTimes(index + 1)
      expect(mocks.streamConfig?.instructions).toContain(
        JSON.stringify(scopeNote)
      )
      if (index > 0) {
        expect(mocks.streamConfig?.instructions).not.toContain(
          JSON.stringify(contexts[0])
        )
      }
    }
    expect(mocks.chatbotFindUnique).toHaveBeenCalledTimes(2)
  })

  test.each([
    false,
    true,
  ])('continues after a document summary failure without logging provider content (aborted: %s)', async (aborted) => {
    const providerError = new Error('synthetic-private-provider-payload')
    if (aborted) providerError.name = 'AbortError'
    mocks.generateText.mockRejectedValueOnce(providerError)

    const response = await POST(
      createRequest({
        documentPages: ['data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='],
      }),
      { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }
    )

    expect(response.status).toBe(200)
    expect(mocks.streamText).toHaveBeenCalledOnce()
    const summaryWarnings = mocks.log.warn.mock.calls.filter(
      ([record]) => record.event === 'chat.document.summary_failed'
    )
    expect(summaryWarnings).toHaveLength(aborted ? 0 : 1)
    if (!aborted) {
      expect(summaryWarnings[0]?.[0]).toMatchObject({
        outcome: 'continuing_without_summary',
        err: expect.any(Error),
      })
    }
    expect(console.error).not.toHaveBeenCalled()
    expect(JSON.stringify(mocks.log.warn.mock.calls)).not.toContain(
      providerError.message
    )
  })

  test('enables metadata-only Langfuse tracing and closes an aborted turn once', async () => {
    mocks.isAiTelemetryEnabled.mockReturnValue(true)

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.getChatTraceContext).toHaveBeenCalledWith({
      assistantMessageId: 'assistant-1',
      chatbotId: 'chatbot-1',
      threadId: 'thread-1',
    })
    expect(mocks.propagateAttributes).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          chatbotId: 'pseudonymous-chatbot',
          chatMode: 'tutor',
          imageAttachmentCount: '0',
          modelId: 'gpt-4.1',
          toolCount: String(
            Object.keys(mocks.streamConfig?.tools ?? {}).length
          ),
        }),
        sessionId: 'pseudonymous-session',
        traceName: 'generate-chat-response',
      }),
      expect.any(Function)
    )
    expect(mocks.streamConfig?.telemetry).toMatchObject({
      functionId: 'generate-chat-response',
      integrations: [{ name: 'test-langfuse-integration' }],
      isEnabled: true,
      recordInputs: false,
      recordOutputs: false,
    })

    const steps = [
      {
        content: [{ type: 'text', text: 'Partial answer.' }],
        usage: { inputTokens: 2, outputTokens: 1 },
      },
    ]
    await streamCallbacks().onAbort({ steps })
    await streamCallbacks().onEnd({
      usage: { inputTokens: 2, outputTokens: 1, totalTokens: 3 },
      steps,
    })
    await mocks.afterCallback?.()

    expect(mocks.langfuseObservationUpdate).toHaveBeenLastCalledWith({
      output: expect.objectContaining({ status: 'aborted' }),
    })
    expect(mocks.langfuseObservationEnd).toHaveBeenCalledOnce()
    expect(mocks.after).toHaveBeenCalledWith(mocks.flushLangfuseTelemetry)
    expect(mocks.flushLangfuseTelemetry).toHaveBeenCalledOnce()
  })

  test('closes a successful Langfuse trace once with aggregate output only', async () => {
    mocks.isAiTelemetryEnabled.mockReturnValue(true)
    const request = createRequest()

    const response = await POST(request, {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)
    expect(mocks.streamConfig?.abortSignal).toBeInstanceOf(AbortSignal)
    expect(mocks.streamConfig?.abortSignal).toBe(request.signal)

    await streamCallbacks().onEnd({
      usage: { inputTokens: 2, outputTokens: 1, totalTokens: 3 },
      steps: [{ content: [{ type: 'text', text: 'Answer.' }] }],
    })

    expect(mocks.langfuseObservationUpdate).toHaveBeenLastCalledWith({
      output: {
        reasoningLength: 0,
        responseLength: 0,
        status: 'success',
        stepsCount: 1,
      },
    })
    expect(mocks.langfuseObservationEnd).toHaveBeenCalledOnce()
  })

  test('keeps provider errors fail-open when Langfuse trace closure throws', async () => {
    mocks.isAiTelemetryEnabled.mockReturnValue(true)
    mocks.after.mockImplementationOnce(() => {
      throw new Error('synthetic scheduling failure')
    })
    mocks.langfuseObservationUpdate
      .mockImplementationOnce(() => {})
      .mockImplementationOnce(() => {
        throw new Error('synthetic update failure')
      })
    mocks.langfuseObservationEnd.mockImplementationOnce(() => {
      throw new Error('synthetic end failure')
    })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await expect(
      streamCallbacks().onError(new Error('synthetic provider failure'))
    ).resolves.toBeUndefined()
    await expect(
      streamCallbacks().onError(new Error('late provider failure'))
    ).resolves.toBeUndefined()
    const errorMessage = responseOptions().onError(
      new Error('synthetic UI stream failure')
    )
    expect(errorMessage).toEqual(expect.any(String))
    expect(errorMessage).not.toContain('synthetic UI stream failure')

    expect(mocks.langfuseObservationUpdate).toHaveBeenCalledTimes(2)
    expect(mocks.langfuseObservationEnd).toHaveBeenCalledOnce()
  })

  test('adds the response-example summary and tool to the final cache identity', async () => {
    mocks.loadResponseExampleRuntimeSkill.mockResolvedValueOnce({
      summary: 'Response-example skill\nSynthetic lecturer guidance.',
      setDigest: 'synthetic-set-digest',
      projectionDigest: 'synthetic-projection-digest',
      search: vi.fn(),
    })
    const responseExampleTool = {
      description: 'Synthetic response-example search tool',
    }
    mocks.createResponseExampleSearchTool.mockReturnValueOnce(
      responseExampleTool
    )

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.getAggregatedMCPTools).toHaveBeenCalledOnce()
    expect(mocks.claimChatTurn.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.getAggregatedMCPTools.mock.invocationCallOrder[0]
    )
    expect(
      mocks.getAggregatedMCPTools.mock.invocationCallOrder[0]
    ).toBeLessThan(
      mocks.loadResponseExampleRuntimeSkill.mock.invocationCallOrder[0]
    )
    expect(mocks.loadResponseExampleRuntimeSkill).toHaveBeenCalledWith({
      prisma: expect.anything(),
      chatbotId: 'chatbot-1',
      chatMode: 'tutor',
      role: 'included',
    })
    expect(mocks.buildPromptCacheRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        tools: expect.objectContaining({
          search_response_examples: responseExampleTool,
        }),
      })
    )
    expect(mocks.streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: expect.stringContaining('Synthetic lecturer guidance.'),
        tools: expect.objectContaining({
          search_response_examples: responseExampleTool,
        }),
        runtimeContext: {
          responseExampleRole: 'included',
          responseExampleSkillAvailable: true,
          responseExampleSetDigest: 'synthetic-set-digest',
          responseExampleProjectionDigest: 'synthetic-projection-digest',
        },
        telemetry: expect.objectContaining({
          includeRuntimeContext: {
            responseExampleRole: true,
            responseExampleSkillAvailable: true,
            responseExampleSetDigest: false,
            responseExampleProjectionDigest: false,
          },
        }),
      })
    )
  })

  test('continues the claimed turn when response-example loading fails', async () => {
    mocks.loadResponseExampleRuntimeSkill.mockRejectedValueOnce(
      new Error('synthetic response-example loader failure')
    )

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.streamText).toHaveBeenCalledOnce()
    expect(mocks.buildPromptCacheRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        tools: expect.not.objectContaining({
          search_response_examples: expect.anything(),
        }),
      })
    )
    expect(mocks.streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: expect.not.stringContaining('Response-example skill'),
        runtimeContext: {
          responseExampleRole: 'included',
          responseExampleSkillAvailable: false,
          responseExampleSetDigest: 'unavailable',
          responseExampleProjectionDigest: 'unavailable',
        },
      })
    )
    expect(streamCallbacks()).not.toHaveProperty(
      'tools.search_response_examples'
    )
    expect(mocks.log.warn).toHaveBeenCalledWith(
      { event: 'chat.response_examples.unavailable', outcome: 'load_failed' },
      'Continuing without response examples'
    )
  })

  test('omits the whole skill when response-example tool construction fails', async () => {
    mocks.loadResponseExampleRuntimeSkill.mockResolvedValueOnce({
      summary: 'Response-example skill\nSynthetic lecturer guidance.',
      setDigest: 'synthetic-set-digest',
      projectionDigest: 'synthetic-projection-digest',
      search: vi.fn(),
    })
    mocks.createResponseExampleSearchTool.mockImplementationOnce(() => {
      throw new Error('synthetic response-example tool failure')
    })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.buildPromptCacheRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        tools: expect.not.objectContaining({
          search_response_examples: expect.anything(),
        }),
      })
    )
    expect(mocks.streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        runtimeContext: {
          responseExampleRole: 'included',
          responseExampleSkillAvailable: false,
          responseExampleSetDigest: 'unavailable',
          responseExampleProjectionDigest: 'unavailable',
        },
      })
    )
  })

  test('preserves an MCP tool collision and omits the response-example skill', async () => {
    const mcpTool = { description: 'Synthetic MCP-owned tool' }
    mocks.getAggregatedMCPTools.mockResolvedValueOnce({
      tools: { search_response_examples: mcpTool },
      close: mocks.closeMCPTools,
    })
    mocks.loadResponseExampleRuntimeSkill.mockResolvedValueOnce({
      summary: 'Response-example skill\nSynthetic lecturer guidance.',
      setDigest: 'synthetic-set-digest',
      projectionDigest: 'synthetic-projection-digest',
      search: vi.fn(),
    })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.createResponseExampleSearchTool).not.toHaveBeenCalled()
    expect(mocks.buildPromptCacheRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        tools: expect.objectContaining({ search_response_examples: mcpTool }),
      })
    )
    expect(mocks.streamText).toHaveBeenCalledWith(
      expect.objectContaining({
        tools: expect.objectContaining({ search_response_examples: mcpTool }),
        runtimeContext: {
          responseExampleRole: 'included',
          responseExampleSkillAvailable: false,
          responseExampleSetDigest: 'unavailable',
          responseExampleProjectionDigest: 'unavailable',
        },
      })
    )
    expect(mocks.log.warn).toHaveBeenCalledWith(
      {
        event: 'chat.response_examples.unavailable',
        outcome: 'tool_name_conflict',
      },
      'Continuing without response examples'
    )
  })

  test.each([
    false,
    true,
  ])('requires AI approval with budget enforcement %s', async (enforced) => {
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(enforced)
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({ owner: { aiFeaturesEnabled: false } })
    )
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe('AI_FEATURES_DISABLED')
    expect(mocks.log.warn).toHaveBeenCalledWith(
      {
        event: 'chat.admission.denied',
        requestId: expect.any(String),
        phase: 'admission.accountApproval',
        code: 'AI_FEATURES_DISABLED',
      },
      'Chat admission denied'
    )
    expect(mocks.streamText).not.toHaveBeenCalled()
    expect(mocks.getAggregatedMCPTools).not.toHaveBeenCalled()
    expect(mocks.getUserCredits).not.toHaveBeenCalled()
  })

  test('allows participant model use when an approved owner opts out of beta', async () => {
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({
        owner: {
          aiFeaturesEnabled: true,
          betaEnabled: false,
          aiSubscriptionTier: 'ADVANCED',
          aiChatbotCostCenter: 'cost-center-1',
        },
      })
    )

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('rejects a completed assistant key before MCP or provider work', async () => {
    mocks.claimChatTurn.mockResolvedValueOnce({
      outcome: 'completed',
      lifecycleAttemptId: null,
    })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error: 'Chat turn already completed',
      code: 'CHAT_TURN_ALREADY_COMPLETED',
    })
    expect(mocks.getAggregatedMCPTools).not.toHaveBeenCalled()
    expect(mocks.isChatAccountUsageAvailable).toHaveBeenCalledOnce()
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('rejects an in-progress assistant key before MCP or provider work', async () => {
    mocks.claimChatTurn.mockResolvedValueOnce({
      outcome: 'in_progress',
      lifecycleAttemptId: null,
    })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error: 'Chat turn already completed',
      code: 'CHAT_TURN_ALREADY_COMPLETED',
    })
    expect(mocks.getAggregatedMCPTools).not.toHaveBeenCalled()
    expect(mocks.ensureImagePreviewBase64).not.toHaveBeenCalled()
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('defaults omitted regeneration to a normal turn claim', async () => {
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.claimChatTurn).toHaveBeenCalledOnce()
    expect(mocks.claimChatTurn.mock.calls[0]?.[0]).not.toHaveProperty(
      'allowRegeneration'
    )
  })

  test('passes explicit regeneration to the turn claim', async () => {
    const response = await POST(createRequest({ allowRegeneration: true }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.claimChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ allowRegeneration: true })
    )
  })

  test('reuses a failed turn thread when a retry omits the thread ID', async () => {
    mocks.findFailedTurnThreadId.mockResolvedValueOnce('thread-retry')
    mocks.threadFindFirst.mockResolvedValueOnce({ id: 'thread-retry' })

    const response = await POST(createRequest({ threadId: null }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.findFailedTurnThreadId).toHaveBeenCalledWith(
      'participant-1',
      'chatbot-1',
      'assistant-1'
    )
    expect(mocks.createThread).not.toHaveBeenCalled()
    expect(mocks.claimChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ threadId: 'thread-retry' })
    )
  })

  test('discards a transient thread when its ownership lookup fails', async () => {
    mocks.createThread.mockResolvedValueOnce({
      thread: { id: 'thread-new' },
      created: true,
    })
    mocks.threadFindFirst.mockRejectedValueOnce(new Error('ownership failed'))

    await expect(
      POST(createRequest({ threadId: null }), {
        params: Promise.resolve({ chatbotId: 'chatbot-1' }),
      })
    ).rejects.toThrow('ownership failed')

    expect(mocks.deleteThread).toHaveBeenCalledWith(
      'thread-new',
      'participant-1',
      'chatbot-1'
    )
    expect(mocks.claimChatTurn).not.toHaveBeenCalled()
    expect(mocks.getAggregatedMCPTools).not.toHaveBeenCalled()
  })

  test('discards a transient thread when claim acquisition fails', async () => {
    mocks.createThread.mockResolvedValueOnce({
      thread: { id: 'thread-new' },
      created: true,
    })
    mocks.threadFindFirst.mockResolvedValueOnce({ id: 'thread-new' })
    mocks.claimChatTurn.mockRejectedValueOnce(new Error('claim failed'))

    await expect(
      POST(createRequest({ threadId: null }), {
        params: Promise.resolve({ chatbotId: 'chatbot-1' }),
      })
    ).rejects.toThrow('claim failed')

    expect(mocks.deleteThread).toHaveBeenCalledWith(
      'thread-new',
      'participant-1',
      'chatbot-1'
    )
    expect(mocks.getAggregatedMCPTools).not.toHaveBeenCalled()
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('denies unavailable BASE usage before image, thread, or provider work', async () => {
    mocks.isChatAccountUsageAvailable.mockResolvedValueOnce(false)

    const response = await POST(
      createRequest({
        selectedModel: 'gpt-6-luna',
        images: ['data:image/png;base64,AAAA'],
      }),
      { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({
      error: 'Chat model usage is unavailable',
      code: 'CHAT_MODEL_UNAVAILABLE_BASE',
    })
    expect(mocks.ensureImagePreviewBase64).not.toHaveBeenCalled()
    expect(mocks.getAggregatedMCPTools).not.toHaveBeenCalled()
    expect(mocks.threadFindFirst).not.toHaveBeenCalled()
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('preserves the legacy path when account usage enforcement is disabled', async () => {
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(false)
    mocks.isChatAccountUsageAvailable.mockResolvedValue(false)

    const response = await POST(
      createRequest({ selectedModel: 'gpt-6-luna' }),
      { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }
    )

    expect(response.status).toBe(200)
    expect(mocks.isChatAccountUsageAvailable).not.toHaveBeenCalled()
    expect(mocks.claimChatTurn).toHaveBeenCalledOnce()
    expect(mocks.getAggregatedMCPTools).toHaveBeenCalledOnce()
    expect(mocks.claimChatTurn.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.getAggregatedMCPTools.mock.invocationCallOrder[0]
    )
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('refuses an advanced model without a cost center while enforcement is off', async () => {
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(false)
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({
        owner: {
          aiFeaturesEnabled: true,
          aiSubscriptionTier: 'BASE',
          aiChatbotCostCenter: null,
        },
      })
    )

    const response = await POST(createRequest({ selectedModel: 'gpt-4.1' }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({
      error: 'Chat model usage is unavailable',
      code: 'CHAT_MODEL_UNAVAILABLE_ADVANCED',
    })
    expect(mocks.isChatAccountUsageAvailable).not.toHaveBeenCalled()
    expect(mocks.getAggregatedMCPTools).not.toHaveBeenCalled()
    expect(mocks.threadFindFirst).not.toHaveBeenCalled()
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('refuses an advanced model for a base-tier owner with a cost center', async () => {
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(false)
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({
        owner: {
          aiFeaturesEnabled: true,
          aiSubscriptionTier: 'BASE',
          aiChatbotCostCenter: 'cost-center-1',
        },
      })
    )

    const response = await POST(createRequest({ selectedModel: 'gpt-4.1' }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({
      error: 'Chat model usage is unavailable',
      code: 'CHAT_MODEL_UNAVAILABLE_ADVANCED',
    })
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('refuses the automatic default without a cost center while enforcement is off', async () => {
    vi.stubEnv('CHAT_PRIMARY_MODEL_ID', 'auto')
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(false)
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({
        modelSelection: false,
        allowedModelIds: ['auto', 'gpt-6-luna'],
        owner: {
          aiFeaturesEnabled: true,
          aiSubscriptionTier: 'BASE',
          aiChatbotCostCenter: null,
        },
      })
    )

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({
      error: 'Chat model usage is unavailable',
      code: 'CHAT_MODEL_UNAVAILABLE_ADVANCED',
    })
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('keeps the base model open without a cost center while enforcement is off', async () => {
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(false)
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({
        owner: {
          aiFeaturesEnabled: true,
          aiSubscriptionTier: 'BASE',
          aiChatbotCostCenter: null,
        },
      })
    )

    const response = await POST(
      createRequest({ selectedModel: 'gpt-6-luna' }),
      { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }
    )

    expect(response.status).toBe(200)
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test.each([
    ['tutor', null, true],
    ['explainer', null, true],
    ['quizzer', null, true],
    ['cm_roleplay', null, false],
    [
      'cm_roleplay',
      {
        required: true,
        toolAlias: 'doc_query',
        kb_id: '7016810d-31e9-4b39-9529-cd46feb2bf63',
      },
      false,
    ],
  ] as const)('selects %s retrieval on the first step with binding %j', async (selectedMode, parameters, forceRetrieval) => {
    mocks.chatbotFindUnique.mockResolvedValueOnce(
      chatbot({
        systemPrompts: {
          tutor: { prompt: 'Use course material.' },
          quizzer: { prompt: 'Ask course questions.' },
        },
        customModeConfig: {
          modes: [
            {
              key: 'cm_roleplay',
              name: 'Synthetic Roleplay',
              description: 'Synthetic roleplay with retrieval.',
              personaText: null,
            },
          ],
        },
        mcpConfigurations: [
          {
            chatMode: selectedMode,
            isEnabled: true,
            priority: 0,
            allowedTools: ['doc_query'],
            parameters,
            mcpServer: { id: 'server-1', name: parameters ? 'KB' : 'IW' },
          },
        ],
      })
    )
    mocks.getAggregatedMCPTools.mockResolvedValueOnce({
      tools: { KB_doc_query: {} },
      close: mocks.closeMCPTools,
    })

    const response = await POST(createRequest({ selectedMode }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.streamConfig?.toolChoice).toBe('auto')
    expect(mocks.streamConfig?.tools).toHaveProperty('KB_doc_query')
    const prepareStep = mocks.streamConfig?.prepareStep as (input: {
      stepNumber: number
      steps?: Array<{ content: unknown[] }>
      initialMessages?: unknown[]
      responseMessages?: unknown[]
    }) => unknown
    const initialMessages = [{ role: 'user', content: 'Question' }]
    const stepMessage = { role: 'system', content: expect.any(String) }
    expect(
      prepareStep({ stepNumber: 0, initialMessages, responseMessages: [] })
    ).toEqual({
      ...(forceRetrieval
        ? { toolChoice: { type: 'tool', toolName: 'KB_doc_query' } }
        : {}),
      messages: [initialMessages[0], stepMessage],
    })
    const raw = {
      mode: 'documents',
      sources: [{ reference: 'urn:source:a', chunks: [] }],
    }
    const output = prepareStep({
      stepNumber: 1,
      initialMessages,
      steps: [
        {
          content: [
            {
              type: 'tool-call',
              toolCallId: 'a',
              toolName: 'KB_doc_query',
              input: {},
            },
            {
              type: 'tool-result',
              toolCallId: 'a',
              toolName: 'KB_doc_query',
              output: raw,
            },
          ],
        },
      ],
      responseMessages: [
        {
          role: 'tool',
          content: [
            {
              type: 'tool-result',
              toolCallId: 'a',
              toolName: 'KB_doc_query',
              output: { type: 'text', value: JSON.stringify(raw) },
            },
          ],
        },
      ],
    })
    expect(output).toEqual({
      messages: [
        initialMessages[0],
        {
          role: 'tool',
          content: [
            {
              type: 'tool-result',
              toolCallId: 'a',
              toolName: 'KB_doc_query',
              output: {
                type: 'text',
                value: JSON.stringify({
                  ...raw,
                  sources: [{ ...raw.sources[0], citation_index: 1 }],
                }),
              },
            },
          ],
        },
        stepMessage,
      ],
    })
  })

  test('ends every model step with the precision and language reminders', async () => {
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.streamConfig?.allowSystemInMessages).toBe(true)
    const prepareStep = mocks.streamConfig?.prepareStep as (input: {
      stepNumber: number
      steps: unknown[]
      initialMessages: unknown[]
      responseMessages: unknown[]
    }) => unknown
    const initialMessages = [{ role: 'user', content: 'Question' }]
    const toolMessage = { role: 'tool', content: [] }
    expect(
      prepareStep({
        stepNumber: 1,
        steps: [],
        initialMessages,
        responseMessages: [toolMessage],
      })
    ).toEqual({
      messages: [initialMessages[0], toolMessage, STEP_REMINDER],
    })
  })

  test('makes the last allowed step write text instead of calling tools', async () => {
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    const prepareStep = mocks.streamConfig?.prepareStep as (input: {
      stepNumber: number
      steps: unknown[]
      initialMessages: unknown[]
      responseMessages: unknown[]
    }) => { toolChoice?: unknown }
    const step = (stepNumber: number) =>
      prepareStep({
        stepNumber,
        steps: [],
        initialMessages: [{ role: 'user', content: 'Question' }],
        responseMessages: [],
      })
    expect(step(4).toolChoice).toBeUndefined()
    expect(step(5).toolChoice).toBe('none')
  })

  test('routes zero-credit ADVANCED usage to Luna BASE', async () => {
    mocks.chatbotFindUnique.mockResolvedValueOnce(
      chatbot({
        allowedModelIds: ['gpt-4.1', 'gpt-6-luna'],
      })
    )
    mocks.previewUserCredits.mockResolvedValueOnce({ current: 0, total: 5 })

    const response = await POST(createRequest({ selectedModel: 'gpt-4.1' }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.isChatAccountUsageAvailable).toHaveBeenCalledWith({
      ownerId: 'owner-1',
      usageClass: 'BASE',
    })
    expect(mocks.getUserCredits).not.toHaveBeenCalled()
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('routes automatic zero-credit usage to Luna BASE', async () => {
    vi.stubEnv('CHAT_PRIMARY_MODEL_ID', 'auto')
    mocks.chatbotFindUnique.mockResolvedValueOnce(
      chatbot({
        modelSelection: false,
        allowedModelIds: ['auto', 'gpt-6-luna'],
      })
    )
    mocks.previewUserCredits.mockResolvedValueOnce({ current: 0, total: 5 })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.isChatAccountUsageAvailable).toHaveBeenCalledWith({
      ownerId: 'owner-1',
      usageClass: 'BASE',
    })
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('does not use another class when the ADVANCED account budget is unavailable', async () => {
    mocks.chatbotFindUnique.mockResolvedValueOnce(
      chatbot({
        allowedModelIds: ['gpt-4.1', 'gpt-6-luna'],
      })
    )
    mocks.isChatAccountUsageAvailable.mockResolvedValueOnce(false)

    const response = await POST(createRequest({ selectedModel: 'gpt-4.1' }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({
      code: 'CHAT_MODEL_UNAVAILABLE_ADVANCED',
    })
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('uses Luna when the chatbot allow-list excludes it', async () => {
    mocks.chatbotFindUnique.mockResolvedValueOnce(
      chatbot({ allowedModelIds: ['gpt-4.1'] })
    )
    mocks.previewUserCredits.mockResolvedValueOnce({ current: 0, total: 5 })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })

    expect(response.status).toBe(200)
    expect(mocks.isChatAccountUsageAvailable).toHaveBeenCalledWith({
      ownerId: 'owner-1',
      usageClass: 'BASE',
    })
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('uses Luna when only a retired model remains in the automatic allow-list', async () => {
    mocks.chatbotFindUnique.mockResolvedValueOnce(
      chatbot({ modelSelection: false, allowedModelIds: ['gpt-4.1-mini'] })
    )

    const response = await POST(
      createRequest({ selectedModel: 'gpt-4.1-mini' }),
      { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }
    )

    expect(response.status).toBe(200)
    expect(mocks.isChatAccountUsageAvailable).toHaveBeenCalledWith({
      ownerId: 'owner-1',
      usageClass: 'BASE',
    })
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('allows Luna when model selection is enabled but only retired models remain', async () => {
    mocks.chatbotFindUnique.mockResolvedValueOnce(
      chatbot({ allowedModelIds: ['gpt-4.1-mini'] })
    )

    const response = await POST(
      createRequest({ selectedModel: 'gpt-6-luna' }),
      { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }
    )

    expect(response.status).toBe(200)
    expect(mocks.isChatAccountUsageAvailable).toHaveBeenCalledWith({
      ownerId: 'owner-1',
      usageClass: 'BASE',
    })
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('finalizes the sole BASE model once and returns the rounded amount', async () => {
    const response = await POST(
      createRequest({ selectedModel: 'gpt-6-luna' }),
      { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }
    )
    expect(response.status).toBe(200)
    expect(mocks.isChatAccountUsageAvailable).toHaveBeenCalledWith({
      ownerId: 'owner-1',
      usageClass: 'BASE',
    })

    const result = {
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [{ content: [{ type: 'text', text: 'Answer.' }] }],
      reasoningText: '',
      providerMetadata: null,
    }
    await streamCallbacks().onEnd(result)

    expect(mocks.closeMCPTools).toHaveBeenCalledOnce()
    expect(mocks.finalizeChatTurn).toHaveBeenCalledOnce()
    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId: 'owner-1',
        chatbotId: 'chatbot-1',
        usageClass: 'BASE',
        threadId: 'thread-1',
        assistantMessageId: 'assistant-1',
        participantId: 'participant-1',
        lifecycleAttemptId: '00000000-0000-4000-8000-000000000001',
        modelId: 'gpt-6-luna',
        rawCreditsUsed: 0.0000035,
      })
    )
    expect(mocks.decrementCredits).not.toHaveBeenCalled()

    expect(
      responseOptions().messageMetadata({
        part: {
          type: 'finish',
          finishReason: 'stop',
          totalUsage: result.usage,
        },
      })
    ).toMatchObject({
      modelId: 'gpt-6-luna',
      creditsUsed: 0.000003,
    })
  })

  test.each([
    { label: 'a standard mode', mode: 'tutor', showReasoning: undefined },
    {
      label: 'a custom mode by default',
      mode: 'cm_case',
      showReasoning: undefined,
    },
    { label: 'an opted-in custom mode', mode: 'cm_case', showReasoning: true },
  ])('sends reasoning to the participant only for $label', async ({
    mode,
    showReasoning,
  }) => {
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({
        customModeConfig: {
          modes: [
            {
              key: 'cm_case',
              name: 'Case interview',
              description: null,
              personaText: 'Keep the case facts private.',
              ...(showReasoning ? { showReasoning } : {}),
            },
          ],
        },
      })
    )
    const visible = mode === 'tutor' || showReasoning === true

    const response = await POST(createRequest({ selectedMode: mode }), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)
    expect(mocks.responseOptions).toMatchObject({ sendReasoning: visible })

    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [
        {
          content: [
            { type: 'reasoning', text: 'Private case fact.' },
            { type: 'text', text: 'Answer.' },
          ],
        },
      ],
      reasoningText: 'Private case fact.',
      providerMetadata: null,
    })

    expect(
      responseOptions().messageMetadata({
        part: { type: 'finish', finishReason: 'stop' },
      })
    ).toMatchObject({
      reasoningContent: visible ? 'Private case fact.' : null,
    })
  })

  test('persists reasoning-only output as a stable error while finalizing actual usage once', async () => {
    await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [{ content: [{ type: 'reasoning', text: '' }] }],
      reasoningText: '',
    })
    expect(mocks.finalizeChatTurn).toHaveBeenCalledOnce()
    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        content: [
          { type: 'reasoning', text: '' },
          {
            type: 'data',
            name: 'chat-error',
            data: { code: 'EMPTY_RESPONSE' },
          },
        ],
        rawCreditsUsed: 0.00006,
      })
    )
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('stores the model the gateway reports as having answered', async () => {
    await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [{ content: [{ type: 'text', text: 'Answer' }] }],
      response: { modelId: 'gpt-6.2-sol-fallback' },
    })
    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ servedModelId: 'gpt-6.2-sol-fallback' })
    )
  })

  test('keeps the served model of completed steps when the turn is aborted', async () => {
    await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    await streamCallbacks().onAbort({
      steps: [
        {
          content: [{ type: 'text', text: 'Partial answer.' }],
          usage: { inputTokens: 10, outputTokens: 5 },
          response: { modelId: 'gpt-6.2-sol-fallback' },
        },
      ],
    })
    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ servedModelId: 'gpt-6.2-sol-fallback' })
    )
  })

  test('keeps the served model of a finished step when the stream fails', async () => {
    await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    await streamCallbacks().onStepEnd({
      content: [],
      response: { modelId: 'gpt-5.6-sol-fallback' },
    })
    await streamCallbacks().onError(new Error('synthetic provider failure'))
    expect(mocks.failChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ servedModelId: 'gpt-5.6-sol-fallback' })
    )
  })

  test('persists missing terminal usage without either credit decrement', async () => {
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await streamCallbacks().onEnd({
      usage: null,
      steps: [{ content: [{ type: 'text', text: 'Answer.' }] }],
      reasoningText: '',
    })

    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ rawCreditsUsed: null })
    )
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('persists an empty-response error with the reported usage', async () => {
    mocks.finalizeChatTurn.mockResolvedValueOnce({
      outcome: 'empty',
      creditsUsed: null,
    })
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [],
    })

    expect(mocks.finalizeChatTurn).toHaveBeenCalledOnce()
    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        content: [
          {
            type: 'data',
            name: 'chat-error',
            data: { code: 'EMPTY_RESPONSE' },
          },
        ],
        rawCreditsUsed: 0.00006,
      })
    )
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('keeps invalid complete usage uncharged and metadata safe', async () => {
    mocks.roundChatUsageCredits.mockImplementation(() => {
      throw new RangeError('synthetic invalid cost')
    })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await expect(
      streamCallbacks().onEnd({
        usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        steps: [{ content: [{ type: 'text', text: 'Answer.' }] }],
      })
    ).resolves.toBeUndefined()

    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ rawCreditsUsed: null })
    )
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
    expect(
      responseOptions().messageMetadata({
        part: {
          type: 'finish',
          finishReason: 'stop',
          totalUsage: { inputTokens: 10, outputTokens: 5 },
        },
      })
    ).toMatchObject({ creditsUsed: null })
  })

  test('keeps invalid aborted usage uncharged without throwing', async () => {
    mocks.roundChatUsageCredits.mockImplementation(() => {
      throw new RangeError('synthetic invalid cost')
    })

    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await expect(
      streamCallbacks().onAbort({
        steps: [
          {
            content: [{ type: 'text', text: 'Partial answer.' }],
            usage: { inputTokens: 10, outputTokens: 5 },
          },
        ],
      })
    ).resolves.toBeUndefined()

    expect(mocks.closeMCPTools).toHaveBeenCalledOnce()
    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ rawCreditsUsed: null })
    )
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('does not decrement participant credits for a duplicate finalization', async () => {
    mocks.finalizeChatTurn.mockResolvedValueOnce({
      outcome: 'duplicate',
      creditsUsed: 0.00006,
    })
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [{ content: [{ type: 'text', text: 'Answer.' }] }],
    })

    expect(mocks.finalizeChatTurn).toHaveBeenCalledOnce()
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('does not decrement participant credits for a finalization conflict', async () => {
    mocks.finalizeChatTurn.mockRejectedValueOnce(
      new mocks.ChatTurnConflictError()
    )
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [{ content: [{ type: 'text', text: 'Answer.' }] }],
    })

    expect(mocks.finalizeChatTurn).toHaveBeenCalledOnce()
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('does not decrement participant credits after an unknown finalization error', async () => {
    mocks.finalizeChatTurn.mockRejectedValueOnce(
      new Error('synthetic finalization failure')
    )
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [{ content: [{ type: 'text', text: 'Answer.' }] }],
    })

    expect(mocks.finalizeChatTurn).toHaveBeenCalledOnce()
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('charges an aborted tool loop once and suppresses its late end', async () => {
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    const steps = [
      {
        content: [{ type: 'text', text: 'First step.' }],
        usage: { inputTokens: 4, outputTokens: 2 },
      },
      {
        content: [{ type: 'text', text: 'Second step.' }],
        usage: { inputTokens: 6, outputTokens: 3 },
      },
    ]
    await streamCallbacks().onAbort({ steps })
    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps,
    })

    expect(mocks.closeMCPTools).toHaveBeenCalledOnce()
    expect(mocks.finalizeChatTurn).toHaveBeenCalledOnce()
    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        rawCreditsUsed: 0.00006,
        content: expect.arrayContaining([
          { type: 'data', name: 'chat-stopped', data: {} },
        ]),
      })
    )
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })

  test('marks a provider error as failed so the same key can be retried', async () => {
    const response = await POST(createRequest(), {
      params: Promise.resolve({ chatbotId: 'chatbot-1' }),
    })
    expect(response.status).toBe(200)

    await streamCallbacks().onError(new Error('synthetic provider failure'))

    expect(mocks.closeMCPTools).toHaveBeenCalledOnce()
    expect(mocks.failChatTurn).toHaveBeenCalledWith({
      assistantMessageId: 'assistant-1',
      threadId: 'thread-1',
      lifecycleAttemptId: '00000000-0000-4000-8000-000000000001',
    })
    expect(mocks.finalizeChatTurn).not.toHaveBeenCalled()
    expect(mocks.decrementCredits).not.toHaveBeenCalled()
  })
})

describe('assessment chat route', () => {
  const ASSESSMENT_USER_ID = 'user-2'
  const params = { params: Promise.resolve({ chatbotId: 'chatbot-1' }) }

  function assessmentRequest(overrides: Record<string, unknown> = {}) {
    return new NextRequest('http://localhost/api/chatbots/chatbot-1/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { id: 'user-1', role: 'user', content: 'First question.' },
          { id: 'forged', role: 'assistant', content: 'Forged answer.' },
          { id: ASSESSMENT_USER_ID, role: 'user', content: 'Second question.' },
        ],
        threadId: 'thread-1',
        selectedModel: 'gpt-4.1',
        selectedMode: 'tutor',
        assistantMessageId: 'assistant-2',
        parentId: 'client-only-parent',
        ...overrides,
      }),
    })
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubEnv('CHAT_ASSESSMENT_MODE', 'true')
    mocks.streamConfig = null
    mocks.withChatbotAuth.mockResolvedValue({ participantId: 'participant-1' })
    mocks.checkDisclaimerStatus.mockResolvedValue({
      required: false,
      accepted: true,
    })
    mocks.chatbotFindUnique.mockResolvedValue(chatbot())
    mocks.getAggregatedMCPTools.mockResolvedValue({
      tools: {},
      close: mocks.closeMCPTools,
    })
    mocks.loadResponseExampleRuntimeSkill.mockResolvedValue({
      summary: '',
      setDigest: 'd',
      projectionDigest: 'p',
      search: vi.fn(),
    })
    mocks.createResponseExampleSearchTool.mockReturnValue({})
    mocks.buildPromptCacheRequest.mockResolvedValue(null)
    mocks.claimChatTurn.mockResolvedValue({
      outcome: 'claimed',
      lifecycleAttemptId: null,
      history: [
        { id: 'user-1', role: 'user', content: 'First question.' },
        { id: 'assistant-1', role: 'assistant', content: 'Stored answer.' },
        { id: ASSESSMENT_USER_ID, role: 'user', content: 'Second question.' },
      ],
    })
    mocks.failChatTurn.mockResolvedValue(undefined)
    mocks.isChatAccountUsageEnforcementEnabled.mockReturnValue(false)
    mocks.previewUserCredits.mockResolvedValue({ current: 5, total: 5 })
    mocks.getUserCredits.mockResolvedValue({ current: 5, total: 5 })
    mocks.findFailedTurnThreadId.mockResolvedValue(null)
    mocks.deleteThread.mockResolvedValue(true)
    mocks.threadFindFirst.mockResolvedValue({ id: 'thread-1' })
    mocks.attachmentFindMany.mockResolvedValue([])
    mocks.messageUpdateMany.mockResolvedValue({ count: 1 })
    mocks.messageFindUnique.mockResolvedValue(null)
    mocks.threadUpdate.mockResolvedValue({ id: 'thread-1' })
    mocks.transaction.mockResolvedValue([])
    mocks.isAiTelemetryEnabled.mockReturnValue(false)
    mocks.streamText.mockImplementation((config) => {
      mocks.streamConfig = config as Record<string, unknown>
      return {
        toUIMessageStreamResponse: () => new Response('{}', { status: 200 }),
      }
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test.each([
    ['regeneration', { allowRegeneration: true }],
    ['an edit source', { sourceMessageId: 'user-1' }],
    [
      'a history that does not end with a question',
      { messages: [{ id: 'a', role: 'assistant', content: 'Answer.' }] },
    ],
  ])('refuses %s with 409 before claiming a turn', async (_name, overrides) => {
    const response = await POST(assessmentRequest(overrides), params)

    expect(response.status).toBe(409)
    expect(mocks.claimChatTurn).not.toHaveBeenCalled()
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test.each([
    ['images', { images: ['data:image/png;base64,AAAA'] }],
    ['document pages', { documentPages: ['data:image/jpeg;base64,AAAA'] }],
  ])('refuses %s', async (_name, overrides) => {
    const response = await POST(assessmentRequest(overrides), params)

    expect(response.status).toBe(400)
    expect(mocks.claimChatTurn).not.toHaveBeenCalled()
  })

  test('claims the turn for the server to place and answers from the stored history', async () => {
    const response = await POST(assessmentRequest(), params)

    expect(response.status).toBe(200)
    expect(mocks.claimChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        assessmentTurn: expect.objectContaining({
          userMessage: expect.objectContaining({
            id: ASSESSMENT_USER_ID,
            content: 'Second question.',
          }),
          inProgressBoundMs: expect.any(Number),
        }),
      })
    )
    const sent = JSON.stringify(mocks.streamConfig)
    expect(sent).toContain('Stored answer.')
    expect(sent).not.toContain('Forged answer.')
  })

  test('never offers feedback cards, even when the deployment opts in', async () => {
    vi.stubEnv('CHAT_FEEDBACK_TOOL', '1')

    const response = await POST(assessmentRequest(), params)

    expect(response.status).toBe(200)
    expect(Object.keys(mocks.streamConfig?.tools ?? {})).not.toContain(
      'show_feedback'
    )
  })

  test('keeps the exam model when the student has no credits left', async () => {
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({ allowedModelIds: ['gpt-4.1', 'gpt-6-luna'] })
    )
    mocks.previewUserCredits.mockResolvedValue({ current: 0, total: 5 })
    mocks.getUserCredits.mockResolvedValue({ current: 0, total: 5 })

    const response = await POST(assessmentRequest(), params)

    expect(response.status).toBe(200)
    expect(mocks.claimChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        assessmentTurn: expect.objectContaining({
          userMessage: expect.objectContaining({ modelId: 'gpt-4.1' }),
        }),
      })
    )
    expect(mocks.streamText).toHaveBeenCalledOnce()
  })

  test('answers a turn that another request is still running with 409', async () => {
    mocks.claimChatTurn.mockResolvedValue({
      outcome: 'in_progress',
      lifecycleAttemptId: null,
    })

    const response = await POST(assessmentRequest(), params)

    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({
      code: 'CHAT_TURN_IN_PROGRESS',
    })
    expect(mocks.streamText).not.toHaveBeenCalled()
  })

  test('regular mode leaves the parent to the client claim', async () => {
    vi.stubEnv('CHAT_ASSESSMENT_MODE', 'false')
    mocks.claimChatTurn.mockResolvedValue({
      outcome: 'claimed',
      lifecycleAttemptId: null,
    })

    const response = await POST(assessmentRequest(), params)

    expect(response.status).toBe(200)
    expect(mocks.claimChatTurn.mock.calls[0][0]).not.toHaveProperty(
      'assessmentTurn'
    )
  })

  test.each([
    ['a reused thread', 'existing'],
    ['a new thread', 'new'],
  ])('never deletes %s when a failure ends the request', async (_name, kind) => {
    mocks.createThread.mockResolvedValue({
      thread: { id: 'thread-1' },
      created: kind === 'new',
    })
    mocks.chatbotFindUnique.mockResolvedValue(
      chatbot({
        mcpConfigurations: [
          {
            chatMode: 'tutor',
            isEnabled: true,
            priority: 0,
            allowedTools: ['doc_query'],
            parameters: { required: true, toolAlias: 'doc_query' },
            mcpServer: {
              id: 'server-1',
              name: 'IW',
              url: 'https://mcp.example.test',
              authType: 'none',
              isActive: false,
            },
          },
        ],
      })
    )
    mocks.getAggregatedMCPTools.mockRejectedValue(
      new RequiredMCPUnavailableError()
    )

    const response = await POST(assessmentRequest({ threadId: null }), params)

    expect(response.status).toBe(503)
    expect(mocks.deleteThread).not.toHaveBeenCalled()
    expect(mocks.failChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ keepFailedMarker: true })
    )
  })

  test('fails the exam turn when MCP discovery outlives the turn deadline', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      let resolveDiscovery!: (handle: unknown) => void
      mocks.getAggregatedMCPTools.mockReturnValue(
        new Promise((resolve) => {
          resolveDiscovery = resolve
        })
      )

      const pending = POST(assessmentRequest(), params)
      await vi.advanceTimersByTimeAsync(121_000)
      const response = await pending

      expect(response.status).toBe(503)
      expect(mocks.streamText).not.toHaveBeenCalled()
      expect(mocks.failChatTurn).toHaveBeenCalledWith(
        expect.objectContaining({ keepFailedMarker: true })
      )

      // Clients discovered after the deadline are closed, not leaked.
      resolveDiscovery({ tools: {}, close: mocks.closeMCPTools })
      await vi.advanceTimersByTimeAsync(0)
      expect(mocks.closeMCPTools).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  test('fails the exam turn when discovery ends after the deadline but before its timer fires', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      let resolveDiscovery!: (handle: unknown) => void
      const discoveryStarted = new Promise<void>((started) => {
        mocks.getAggregatedMCPTools.mockImplementation(() => {
          started()
          return new Promise((resolve) => {
            resolveDiscovery = resolve
          })
        })
      })

      const pending = POST(assessmentRequest(), params)
      await discoveryStarted
      // The clock passes the deadline without the timer having run yet.
      vi.setSystemTime(Date.now() + 121_000)
      resolveDiscovery({ tools: {}, close: mocks.closeMCPTools })
      const response = await pending

      expect(response.status).toBe(503)
      expect(mocks.streamText).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(0)
      expect(mocks.closeMCPTools).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  test('keeps the streamed text when an exam answer fails mid-stream', async () => {
    const response = await POST(assessmentRequest(), params)
    expect(response.status).toBe(200)

    const callbacks = mocks.streamConfig as unknown as {
      onChunk: (input: { chunk: { type: string; text?: string } }) => void
      onError: (error: unknown) => Promise<void>
    }
    callbacks.onChunk({ chunk: { type: 'text-delta', text: 'Partial ' } })
    callbacks.onChunk({ chunk: { type: 'text-delta', text: 'answer.' } })
    await callbacks.onError(new Error('synthetic provider failure'))

    expect(mocks.failChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({
        keepFailedMarker: true,
        partialText: 'Partial answer.',
      })
    )
  })

  test('keeps the streamed text when the response stream reports the failure first', async () => {
    let onResponseError!: (error: unknown) => string
    mocks.streamText.mockImplementation((config) => {
      mocks.streamConfig = config as Record<string, unknown>
      return {
        toUIMessageStreamResponse: (options: {
          onError: typeof onResponseError
        }) => {
          onResponseError = options.onError
          return new Response('{}', { status: 200 })
        },
      }
    })
    await POST(assessmentRequest(), params)

    const { onChunk } = mocks.streamConfig as unknown as {
      onChunk: (input: { chunk: { type: string; text?: string } }) => void
    }
    onChunk({ chunk: { type: 'text-delta', text: 'Partial answer.' } })
    onResponseError(new Error('synthetic provider failure'))

    expect(mocks.failChatTurn).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        keepFailedMarker: true,
        partialText: 'Partial answer.',
      })
    )
  })

  test('records an exam answer without visible text as failed', async () => {
    const response = await POST(assessmentRequest(), params)
    expect(response.status).toBe(200)

    await streamCallbacks().onEnd({
      usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
      steps: [{ content: [{ type: 'reasoning', text: '' }] }],
      reasoningText: '',
      providerMetadata: null,
    })

    expect(mocks.finalizeChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ keepFailedMarker: true, failed: true })
    )
  })

  test('fails the turn when the question cannot be saved', async () => {
    mocks.messageUpdateMany.mockRejectedValue(new Error('db down'))

    const response = await POST(assessmentRequest(), params)

    expect(response.status).toBe(503)
    expect(mocks.streamText).not.toHaveBeenCalled()
    expect(mocks.failChatTurn).toHaveBeenCalledWith(
      expect.objectContaining({ keepFailedMarker: true })
    )
  })
})
