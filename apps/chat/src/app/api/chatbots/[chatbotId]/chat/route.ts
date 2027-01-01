import { randomUUID } from 'node:crypto'
import { type AppLogger, toSafeError } from '@klicker-uzh/logging/node'
import { prisma } from '@klicker-uzh/prisma'
import type { Prisma } from '@klicker-uzh/prisma/client'
import { HANDOFF_SOURCES } from '@klicker-uzh/shared-components/src/utils/handoff'
import type {
  ELearningSnapshotContent,
  KlickerChatContext,
} from '@klicker-uzh/types'
import { isChatUsageClassEntitled } from '@klicker-uzh/util'
import {
  type LangfuseSpan,
  propagateAttributes,
  startActiveObservation,
} from '@langfuse/tracing'
import {
  consumeStream,
  generateText,
  isStepCount,
  type ModelMessage,
  streamText,
  type ToolSet,
  tool,
} from 'ai'
import { after, type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import {
  appendTextToModelContent,
  buildDocumentPageSummaryRow,
  DOCUMENT_PAGE_SUMMARY_ROW_FILTER,
  IMAGE_ROW_FILTER,
  MAX_DOCUMENT_PAGE_DATA_URL_LENGTH,
} from '@/src/lib/attachments/attachmentState'
import {
  MAX_VISUAL_REVIEW_PAGES,
  stripDocumentBlocks,
} from '@/src/lib/attachments/documentText'
import {
  DEFAULT_ANSWER_STYLE,
  DEFAULT_ANSWER_TONE,
} from '@/src/lib/config/answerStyles'
import { DEFAULT_PROMPT } from '@/src/lib/config/prompts'
import type { ReasoningEffort } from '@/src/lib/config/reasoning'
import {
  answerStyleSchema,
  answerToneSchema,
} from '@/src/lib/server/answerStyleInstructions'
import { withChatbotAuth } from '@/src/lib/server/apiGuards'
import { requireExamWindowOpen } from '@/src/lib/server/examWindowGuard'
import { withCalculatorTool } from '@/src/lib/server/calculatorTool'
import { sanitizeChatLogContext } from '@/src/lib/server/chatLogging'
import { getChatModel } from '@/src/lib/server/chatModelProvider'
import {
  type ChatModelConfig,
  getAllowedReasoningEffortsForModel,
  getAutomaticModelId,
  getChatModelRegistry,
  getModelsForChatbot,
  getParticipantFallbackModelId,
} from '@/src/lib/server/chatModelRegistry'
import { buildChatTurnRequest } from '@/src/lib/server/chatTurnRequest'
import { withModelCitationIndices } from '@/src/lib/server/citationInstructions'
import { readCourseImagePreview } from '@/src/lib/server/courseImagePreviewStore'
import { courseImageStoreConfigured } from '@/src/lib/server/courseImageStore'
import {
  canRegisterCourseImageTool,
  withCourseImageTool,
} from '@/src/lib/server/courseImageTools'
import {
  courseImageVisionEnabled,
  createCourseImageVision,
} from '@/src/lib/server/courseImageVision'
import {
  getCustomModeTurnSettings,
  isParticipantReasoningVisible,
  isSafeDocQueryBinding,
  resolveEffectiveChatModeOptions,
  resolveEffectiveMCPConfigurations,
  resolveRequestedChatMode,
} from '@/src/lib/server/effectiveChatModes'
import { isChatbotInteractiveExplanationsEnabled } from '@/src/lib/server/featureFlags'
import { trailingStepMessage } from '@/src/lib/server/feedbackEvidence'
import { ensureImagePreviewBase64 } from '@/src/lib/server/imagePreview'
import {
  flushLangfuseTelemetry,
  getChatTraceContext,
  getLangfuseAiSdkIntegration,
  isAiTelemetryEnabled,
  LANGFUSE_CHAT_TRACE_NAME,
  registerLangfuseTelemetry,
} from '@/src/lib/server/langfuseTracing'
import {
  formatMeetingClock,
  replyLanguageReminder,
} from '@/src/lib/server/languageInstructions'
import { logger } from '@/src/lib/server/logger'
import {
  REQUIRED_MCP_UNAVAILABLE_CODE,
  RequiredMCPUnavailableError,
} from '@/src/lib/server/mcpRuntimePolicy'
import { getOpenAIProviderOptions } from '@/src/lib/server/openaiProviderOptions'
import { getOpenAIResponsesStore } from '@/src/lib/server/openaiResponsesOptions'
import {
  buildAbortedAssistantContent,
  hasMeaningfulAssistantContent,
  mapAssistantStepContent,
  withEmptyResponseError,
} from '@/src/lib/server/persistedAssistantContent'
import { buildPromptCacheRequest } from '@/src/lib/server/promptCacheIdentity'
import { renderPromptTemplate } from '@/src/lib/server/promptTemplates'
import {
  providerRefusalDeflection,
  providerRefusalTransform,
} from '@/src/lib/server/providerRefusal'
import {
  getRouteLogger,
  withRouteLogging,
} from '@/src/lib/server/requestLogging'
import {
  createResponseExampleSearchTool,
  loadResponseExampleRuntimeSkill,
  RESPONSE_EXAMPLE_SEARCH_TOOL_NAME,
} from '@/src/lib/server/responseExampleRuntime'
import { readServedModelId } from '@/src/lib/server/servedModel'
import { withSseKeepaliveResponse } from '@/src/lib/server/sseKeepalive'
import { compileSystemPrompt } from '@/src/lib/server/systemPromptCompiler'
import {
  collectStepToolDiagnostics,
  summarizeToolDiagnostics,
} from '@/src/lib/server/toolDiagnostics'
import {
  readVideoFrame,
  videoFrameStoreConfigured,
} from '@/src/lib/server/videoFrameStore'
import { withVideoFrameTool } from '@/src/lib/server/videoFrameTools'
import { isDocQueryToolName } from '@/src/lib/sources/normalizeSources'
import {
  CHAT_TURN_ALREADY_COMPLETED_CODE,
  ChatTurnConflictError,
  chatModelUnavailableResponse,
  claimChatTurn,
  failChatTurn,
  finalizeChatTurn,
  isChatAccountUsageAvailable,
  isChatAccountUsageEnforcementEnabled,
  roundChatUsageCredits,
} from '@/src/services/accountUsage'
import {
  formatKlickerChatContextForPrompt,
  sanitizeKlickerChatContextV2,
} from '@/src/services/chatContext'
import { CreditsService } from '@/src/services/credits'
import { DisclaimersService } from '@/src/services/disclaimers'
import {
  formatElearningEvidencePolicy,
  formatElearningSnapshotContext,
  matchesPersistedLearningHistory,
  normalizePersistedLearningContext,
  resolveElearningThreadOrigin,
  verifyAndNormalizeElearningChatContext,
} from '@/src/services/elearningContext'
import {
  getAggregatedMCPTools,
  type MCPServerWithConfig,
  type MCPToolsHandle,
} from '@/src/services/mcpClients'
import {
  resolveMcpScope,
  resolveMcpScopeSessionId,
} from '@/src/services/mcpScope'
import {
  formatPracticeCandidatesForPrompt,
  getPracticeStackForQuiz,
  getStudentPracticeMcpUrl,
  lookupRelevantPracticeStacks,
  STUDENT_PRACTICE_QUIZ_TOOL_NAME,
  toPracticeCandidateId,
} from '@/src/services/studentPracticeMcp'
import {
  createShowExplanationTool,
  type ExplanationWriter,
  explanationAttemptsLeft,
  explanationWriterReasoningEffort,
  resolveExplanationWriterConfig,
  shouldOfferExplanationTool,
} from '@/src/services/explainerService'
import { SHOW_EXPLANATION_TOOL_NAME } from '@/src/lib/explanations'
import { SHOW_FEEDBACK_TOOL_NAME } from '@/src/lib/feedback'
import {
  createShowFeedbackTool,
  feedbackAttemptsLeft,
  isFeedbackToolEnabled,
} from '@/src/services/feedbackTool'
import { ThreadService } from '@/src/services/threads'

export const runtime = 'nodejs'

export const maxDuration = 60

// Exam answers run on a high-effort reasoning model and, with a whole cohort
// writing at once, can take longer than a minute. The self-hosted server does
// not enforce maxDuration, so the assessment turn deadline below is the bound.
const ASSESSMENT_TURN_DEADLINE_SECONDS = 120

class MCPDiscoveryDeadlineError extends Error {
  constructor() {
    super('MCP discovery exceeded the turn deadline')
    this.name = 'MCPDiscoveryDeadlineError'
  }
}

/**
 * Rejects with MCPDiscoveryDeadlineError once the turn deadline passes. A
 * discovery that resolves after the deadline closes its clients, because the
 * request no longer owns them.
 */
function boundMCPDiscoveryByDeadline(
  discovery: Promise<MCPToolsHandle>,
  deadlineMs: number,
  log: AppLogger
): Promise<MCPToolsHandle> {
  return new Promise((resolve, reject) => {
    let expired = false
    const timer = setTimeout(
      () => {
        expired = true
        reject(new MCPDiscoveryDeadlineError())
      },
      Math.max(0, deadlineMs - Date.now())
    )
    discovery.then(
      (handle) => {
        clearTimeout(timer)
        // Timers can fire late, so also check the clock before accepting.
        if (!expired && Date.now() < deadlineMs) return resolve(handle)
        if (!expired) {
          expired = true
          reject(new MCPDiscoveryDeadlineError())
        }
        Promise.resolve()
          .then(() => handle.close())
          .catch(() =>
            log.warn(
              {
                event: 'chat.mcp.late_discovery_close_failed',
                err: toSafeError(
                  'Failed to close MCP tools discovered after the turn deadline'
                ),
              },
              'Failed to close MCP tools discovered after the turn deadline'
            )
          )
      },
      (error: unknown) => {
        clearTimeout(timer)
        if (!expired) reject(error)
      }
    )
  })
}

type IncomingImageAttachment = {
  imageBase64: string
  imagePreviewBase64: string | null
}

type ChatRouteModelMessage = {
  role: 'user' | 'assistant'
  content:
    | string
    | Array<{ type: 'text'; text: string } | { type: 'image'; image: string }>
}

function inProgressTurnResponse() {
  return NextResponse.json(
    {
      error: 'The previous answer is still running',
      code: 'CHAT_TURN_IN_PROGRESS',
    },
    { status: 409 }
  )
}

function completedTurnResponse() {
  return NextResponse.json(
    {
      error: 'Chat turn already completed',
      code: CHAT_TURN_ALREADY_COMPLETED_CODE,
    },
    { status: 409 }
  )
}

if (!process.env.OPENAI_BASE_URL) {
  logger.warn(
    {
      event: 'chat.configuration.failed',
      configuration: 'openai_base_url',
      outcome: 'using_provider_defaults',
    },
    'Chat provider configuration is incomplete'
  )
}
if (!process.env.OPENAI_API_KEY) {
  logger.warn(
    {
      event: 'chat.configuration.failed',
      configuration: 'openai_api_key',
      outcome: 'custom_key_required',
    },
    'Chat provider configuration is incomplete'
  )
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') return null
  return value as Record<string, unknown>
}

function toTokenCount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function extractReasoningTokens(providerMetadata: unknown): number | null {
  if (!providerMetadata) return null

  const queue: unknown[] = [providerMetadata]
  while (queue.length > 0) {
    const value = queue.shift()
    const record = asObject(value)
    if (!record) continue

    const directReasoningTokens = toTokenCount(record.reasoningTokens)
    if (directReasoningTokens !== null) {
      return directReasoningTokens
    }

    const outputTokensDetails = asObject(record.outputTokensDetails)
    const nestedReasoningTokens = toTokenCount(
      outputTokensDetails?.reasoningTokens
    )
    if (nestedReasoningTokens !== null) {
      return nestedReasoningTokens
    }

    for (const nestedValue of Object.values(record)) {
      if (nestedValue && typeof nestedValue === 'object') {
        queue.push(nestedValue)
      }
    }
  }

  return null
}

function getDefaultReasoningEffort(
  allowedReasoningEfforts: ReasoningEffort[]
): ReasoningEffort | null {
  if (allowedReasoningEfforts.length === 0) {
    return null
  }
  if (allowedReasoningEfforts.includes('medium')) {
    return 'medium'
  }
  return allowedReasoningEfforts[0]
}

function logChatDev(
  event: string,
  context: Record<string, unknown>,
  level: 'info' | 'error' = 'info',
  log?: AppLogger
) {
  const requestLog = getRouteLogger(log)
  const fields = {
    event: `chat.${event}`,
    ...sanitizeChatLogContext(context),
  }
  if (level === 'error') {
    requestLog.error(fields, 'Chat request event')
  } else {
    requestLog.info(fields, 'Chat request event')
  }
}

function extractSafeHeaders(headers: unknown): Record<string, unknown> | null {
  const headerRecord = asObject(headers)
  if (!headerRecord) return null

  const allowedKeys = new Set([
    'x-request-id',
    'x-ms-request-id',
    'x-ms-client-request-id',
    'x-trace-id',
    'traceparent',
    'tracestate',
    'apim-request-id',
  ])

  const safeHeaders: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(headerRecord)) {
    const normalized = key.toLowerCase()
    if (allowedKeys.has(normalized)) {
      safeHeaders[key] = value
    }
  }

  return Object.keys(safeHeaders).length > 0 ? safeHeaders : null
}

type SerializedStreamError = {
  name: string | null
  message: string | null
  type: string | null
  code: string | null
  statusCode: number | null
  sequenceNumber: number | null
  providerType: string | null
  providerCode: string | null
  providerMessage: string | null
  providerParam: string | null
  safeHeaders: Record<string, unknown> | null
}

function serializeStreamError(error: unknown): SerializedStreamError {
  const root = asObject(error)
  const nestedError = asObject(root?.error)
  const providerError = asObject(nestedError?.error)

  const message =
    (typeof root?.message === 'string' && root.message) ||
    (typeof nestedError?.message === 'string' && nestedError.message) ||
    (typeof providerError?.message === 'string' && providerError.message) ||
    null

  const statusCode =
    (typeof root?.statusCode === 'number' && root.statusCode) ||
    (typeof nestedError?.statusCode === 'number' && nestedError.statusCode) ||
    null

  const sequenceNumber =
    (typeof nestedError?.sequence_number === 'number' &&
      nestedError.sequence_number) ||
    (typeof root?.sequence_number === 'number' && root.sequence_number) ||
    null

  return {
    name:
      (typeof root?.name === 'string' && root.name) ||
      (error instanceof Error ? error.name : null),
    message,
    type:
      (typeof root?.type === 'string' && root.type) ||
      (typeof nestedError?.type === 'string' && nestedError.type) ||
      null,
    code:
      (typeof root?.code === 'string' && root.code) ||
      (typeof nestedError?.code === 'string' && nestedError.code) ||
      null,
    statusCode,
    sequenceNumber,
    providerType:
      (typeof providerError?.type === 'string' && providerError.type) || null,
    providerCode:
      (typeof providerError?.code === 'string' && providerError.code) || null,
    providerMessage:
      (typeof providerError?.message === 'string' && providerError.message) ||
      null,
    providerParam:
      (typeof providerError?.param === 'string' && providerError.param) || null,
    safeHeaders:
      extractSafeHeaders(providerError?.headers) ||
      extractSafeHeaders(nestedError?.headers) ||
      extractSafeHeaders(root?.headers),
  }
}

type StreamErrorClassification =
  | 'model_error'
  | 'rate_limit_or_quota'
  | 'auth_or_permission'
  | 'content_filter_or_policy'
  | 'unknown'

function classifyStreamError(serializedError: SerializedStreamError): {
  classification: StreamErrorClassification
  retryable: boolean
  suggestedAction: string
} {
  const code = (
    serializedError.providerCode ||
    serializedError.code ||
    ''
  ).toLowerCase()
  const type = (
    serializedError.providerType ||
    serializedError.type ||
    ''
  ).toLowerCase()
  const message = (
    serializedError.providerMessage ||
    serializedError.message ||
    ''
  ).toLowerCase()

  if (type === 'model_error') {
    return {
      classification: 'model_error',
      retryable: true,
      suggestedAction:
        'Check prompt/tool output structure, retry with reduced complexity, and compare with another model.',
    }
  }

  if (
    serializedError.statusCode === 429 ||
    code.includes('rate') ||
    code.includes('quota') ||
    message.includes('rate limit') ||
    message.includes('quota')
  ) {
    return {
      classification: 'rate_limit_or_quota',
      retryable: true,
      suggestedAction:
        'Retry with backoff and check rate limit/quota settings.',
    }
  }

  if (
    serializedError.statusCode === 401 ||
    serializedError.statusCode === 403 ||
    code.includes('unauthorized') ||
    code.includes('forbidden') ||
    message.includes('permission') ||
    message.includes('unauthorized')
  ) {
    return {
      classification: 'auth_or_permission',
      retryable: false,
      suggestedAction:
        'Verify API credentials, model access permissions, and endpoint configuration.',
    }
  }

  if (
    type.includes('content') ||
    type.includes('policy') ||
    code.includes('content_filter') ||
    code.includes('policy') ||
    message.includes('content filter') ||
    message.includes('policy')
  ) {
    return {
      classification: 'content_filter_or_policy',
      retryable: false,
      suggestedAction:
        'Review prompt/tool outputs for policy triggers and adjust instructions accordingly.',
    }
  }

  return {
    classification: 'unknown',
    retryable: true,
    suggestedAction:
      'Check serialized provider error details and retry while monitoring stream events.',
  }
}

const normalizeReasoningContent = (
  value: string | null | undefined
): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value : null

const extractReasoningTextPart = (rawPart: unknown): string | null => {
  if (!rawPart || typeof rawPart !== 'object') return null

  const part = rawPart as { type?: unknown; text?: unknown }
  if (part.type !== 'reasoning' || typeof part.text !== 'string') return null

  return normalizeReasoningContent(part.text.trimEnd())
}

const joinReasoningFromSteps = (
  steps: Array<{ content?: unknown[] }> | undefined
): string =>
  (steps ?? [])
    .flatMap((step) =>
      Array.isArray(step.content)
        ? step.content
            .map(extractReasoningTextPart)
            .filter((value): value is string => value !== null)
        : []
    )
    .join('\n\n')

/**
 * Main chat endpoint that processes AI conversations with streaming responses.
 * Handles thread creation, message persistence, and AI model interactions with tools.
 */
async function handlePOST(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string }> },
  log: AppLogger,
  requestId: string
) {
  const { chatbotId } = await params
  const requestStartedAtMs = Date.now()
  await registerLangfuseTelemetry()
  const authResult = await withChatbotAuth(req, chatbotId, log)
  if ('response' in authResult) {
    return authResult.response
  }
  const {
    participantId,
    authMode,
    learnerBinding,
    chatbot: authChatbot,
  } = authResult

  // check disclaimer acceptance
  try {
    const disclaimerStatus = await DisclaimersService.checkDisclaimerStatus(
      chatbotId,
      participantId
    )

    if (disclaimerStatus.required && !disclaimerStatus.accepted) {
      return NextResponse.json(
        {
          error: 'Disclaimer must be accepted before using the chatbot',
          code: 'DISCLAIMER_NOT_ACCEPTED',
        },
        { status: 403 }
      )
    }
  } catch {
    log.error(
      {
        event: 'chat.disclaimer.check_failed',
        err: toSafeError('Failed to check disclaimer status'),
      },
      'Failed to check disclaimer status'
    )
    return NextResponse.json(
      { error: 'Error checking disclaimer status' },
      { status: 500 }
    )
  }

  const imageDataUrlSchema = z
    .string()
    .max(7_000_000)
    .refine((value) => /^data:image\/(jpeg|png|gif|webp);base64,/.test(value), {
      message: 'Must be a base64 data URL for jpeg, png, gif, or webp',
    })

  // Rendered PDF pages: JPEG only, scaled to about 1,600 px in the browser,
  // so one page stays far below the cap of a full-size image.
  const documentPageDataUrlSchema = z
    .string()
    .max(MAX_DOCUMENT_PAGE_DATA_URL_LENGTH)
    .refine((value) => value.startsWith('data:image/jpeg;base64,'), {
      message: 'Must be a base64 data URL for jpeg',
    })

  const bodySchema = z.object({
    messages: z.array(
      z.object({
        id: z.string().min(1),
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    ),
    threadId: z.string().min(1).nullable().optional(),
    selectedModel: z.string().min(1),
    selectedMode: z.string().optional(),
    reasoningEffort: z.string().min(1).optional().default('none'),
    answerStyle: answerStyleSchema,
    answerTone: answerToneSchema,
    chatContext: z.unknown().optional(),
    parentId: z.string().min(1).nullable().optional(),
    // Set only when the client branches an existing question (edit): the new
    // message inherits the question's stored learning context instead of the
    // page context that happens to be live now.
    sourceMessageId: z.string().min(1).optional(),
    assistantMessageId: z.string().min(1),
    allowRegeneration: z.boolean().optional().default(false),
    handoffSource: z.enum(HANDOFF_SOURCES).optional(),
    images: z
      .array(
        z.union([
          imageDataUrlSchema,
          z.object({
            imageBase64: imageDataUrlSchema,
            imagePreviewBase64: imageDataUrlSchema.nullable(),
          }),
        ])
      )
      .max(3)
      .optional()
      .default([]),
    documentPages: z
      .array(documentPageDataUrlSchema)
      .max(MAX_VISUAL_REVIEW_PAGES)
      .optional()
      .default([]),
  })
  let parsed: z.infer<typeof bodySchema>
  try {
    parsed = bodySchema.parse(await req.json())
  } catch {
    log.info(
      { event: 'chat.request.rejected', outcome: 'invalid_body' },
      'Rejected chat request'
    )
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  // Exam window: no turn before the opening or after the student's personal
  // end. A turn admitted here runs to completion even past the end.
  const examWindowResult = await requireExamWindowOpen(
    chatbotId,
    participantId,
    { retryQuestion: parsed.messages.at(-1)?.content ?? '' }
  )
  if ('response' in examWindowResult) {
    return examWindowResult.response
  }

  // Assessment turns replace the client's history with the stored one after
  // the claim, so this binding is reassigned.
  let { messages } = parsed
  const {
    threadId,
    selectedMode: requestedMode,
    reasoningEffort: requestedReasoningEffort,
    answerStyle,
    answerTone,
    parentId,
    sourceMessageId,
    assistantMessageId,
    allowRegeneration,
    handoffSource,
    images,
    documentPages,
    chatContext: rawChatContext,
  } = parsed

  const assessment = isAssessmentMode()
  // Exam rules, enforced here because the UI only hides the controls: one
  // linear conversation, no edits or regenerated answers, no attachments. The
  // parent of every turn is set by the server.
  if (
    assessment &&
    (allowRegeneration || sourceMessageId || messages.at(-1)?.role !== 'user')
  ) {
    return NextResponse.json(
      {
        error: 'Editing and regenerating are disabled',
        code: 'CHAT_TURN_NOT_ALLOWED',
      },
      { status: 409 }
    )
  }
  if (assessment && (images.length > 0 || documentPages.length > 0)) {
    return NextResponse.json(
      { error: 'Attachments are disabled', code: 'ATTACHMENTS_DISABLED' },
      { status: 400 }
    )
  }

  const sanitizedChatContext = sanitizeKlickerChatContextV2(rawChatContext)
  if (rawChatContext != null && !sanitizedChatContext) {
    return NextResponse.json(
      { error: 'Invalid chat context', code: 'INVALID_CHAT_CONTEXT' },
      { status: 400 }
    )
  }
  // The signed session fixes the context trust boundary. A caller cannot
  // substitute the unsigned PWA protocol for an eLearning envelope.
  if (learnerBinding && sanitizedChatContext?.source === 'pwa') {
    return NextResponse.json(
      {
        error: 'Signed learning context required',
        code: 'INVALID_CHAT_CONTEXT',
      },
      { status: 400 }
    )
  }
  let chatContext: KlickerChatContext | null = null
  let verifiedElearningContext: { snapshot: ELearningSnapshotContent } | null =
    null
  if (sanitizedChatContext?.source === 'elearning') {
    // The envelope is the only evidence carrier; client labels are
    // display-only.
    verifiedElearningContext = await verifyAndNormalizeElearningChatContext(
      sanitizedChatContext.envelope,
      {
        chatbotId,
        klickerCourseId: authChatbot.courseId,
        learnerBinding,
      }
    )
    if (!verifiedElearningContext) {
      return NextResponse.json(
        { error: 'Invalid learning context', code: 'INVALID_CHAT_CONTEXT' },
        { status: 400 }
      )
    }
  } else if (
    sanitizedChatContext &&
    authChatbot &&
    sanitizedChatContext.courseId === authChatbot.courseId
  ) {
    chatContext = sanitizedChatContext
  }

  if (
    sanitizedChatContext &&
    authChatbot &&
    !chatContext &&
    !verifiedElearningContext
  ) {
    log.warn(
      { event: 'chat.context.rejected', outcome: 'unrelated_course' },
      'Ignoring chat context for unrelated course'
    )
  }

  const normalizedImages: IncomingImageAttachment[] = images.map((image) =>
    typeof image === 'string'
      ? {
          imageBase64: image,
          imagePreviewBase64: null,
        }
      : image
  )

  const userPrompt = messages
    .filter((message) => message.role === 'user')
    .map((message) => message.content)
    .join('\n')

  logChatDev(
    'request.received',
    {
      requestId,
      selectedMode: requestedMode,
      messageCount: messages.length,
    },
    'info',
    log
  )

  let selectedModel = parsed.selectedModel

  let currentThreadId = threadId
  let userMessageId: string | null = null

  // Fetch every MCP configuration so an explicitly disabled Quizzer row can
  // block inheritance from the matching Tutor server. Only effective enabled
  // configurations reach tool setup below.
  let mcpServersWithConfigs: MCPServerWithConfig[] = []
  let chatbot = null

  try {
    chatbot = await prisma.chatbot.findUnique({
      where: { id: chatbotId },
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
        mcpConfigurations: {
          include: {
            mcpServer: true,
          },
          orderBy: { priority: 'asc' },
        },
      },
    })
  } catch {
    log.error(
      {
        event: 'chat.configuration.failed',
        configuration: 'chatbot',
        err: toSafeError('Failed to fetch chatbot configuration'),
      },
      'Failed to fetch chatbot configuration'
    )
  }

  if (!chatbot) {
    return NextResponse.json({ error: 'Chatbot not found' }, { status: 404 })
  }

  if (!chatbot.owner.aiFeaturesEnabled) {
    log.warn(
      {
        event: 'chat.admission.denied',
        requestId,
        phase: 'admission.accountApproval',
        code: 'AI_FEATURES_DISABLED',
      },
      'Chat admission denied'
    )
    return NextResponse.json(
      { error: 'AI usage is not authorized', code: 'AI_FEATURES_DISABLED' },
      { status: 403 }
    )
  }

  const modeOptions = resolveEffectiveChatModeOptions(
    chatbot.systemPrompts,
    chatbot.mcpConfigurations,
    chatbot.standardModeConfig,
    { customModeConfig: chatbot.customModeConfig }
  )
  const selectedMode = resolveRequestedChatMode(modeOptions, requestedMode)
  if (!selectedMode || !Object.hasOwn(modeOptions, selectedMode)) {
    return NextResponse.json(
      {
        error: requestedMode
          ? `Unsupported chat mode: ${requestedMode}`
          : 'No chat mode is available',
      },
      { status: 400 }
    )
  }
  // The provider still produces and the server still persists the reasoning
  // summary; this only decides whether it leaves the server for this turn.
  const showReasoning = isParticipantReasoningVisible(
    chatbot.customModeConfig,
    selectedMode
  )

  const modelRegistry = getChatModelRegistry()
  const allowedIds =
    chatbot.allowedModelIds.length > 0
      ? new Set(chatbot.allowedModelIds as string[])
      : null
  const hasActiveAllowedModel =
    allowedIds === null ||
    modelRegistry.some((model) => allowedIds.has(model.id))
  let automaticModelId: string | null = null

  // A lecturer can turn the student choices off for this chatbot (ADR 0054).
  // The defaults then apply, whatever a browser still sends.
  const appliedAnswerStyle = chatbot.answerPreferencesEnabled
    ? answerStyle
    : DEFAULT_ANSWER_STYLE
  const appliedAnswerTone = chatbot.answerPreferencesEnabled
    ? answerTone
    : DEFAULT_ANSWER_TONE

  if (!chatbot.modelSelection) {
    automaticModelId = getAutomaticModelId(chatbot.allowedModelIds as string[])
    if (!automaticModelId) {
      return NextResponse.json(
        { error: 'No model is available for this chatbot' },
        { status: 400 }
      )
    }
    selectedModel = automaticModelId
  }

  const initialModelConfig = modelRegistry.find((m) => m.id === selectedModel)
  if (!initialModelConfig) {
    return NextResponse.json(
      { error: `Unknown model: ${selectedModel}` },
      { status: 400 }
    )
  }
  // Declared non-optional so closures that swap the fallback model cannot
  // widen later uses back to `undefined`; every assignment below is checked.
  let selectedModelConfig: ChatModelConfig = initialModelConfig

  // Enforce per-chatbot model allow-list
  // Automatic selection is authoritative when a persisted allow-list contains
  // only retired models: getAutomaticModelId resolves that state to Luna, the
  // unconditional base fallback, so the stale list must not reject the turn.
  if (
    allowedIds &&
    !allowedIds.has(selectedModelConfig.id) &&
    selectedModelConfig.id !== automaticModelId &&
    (hasActiveAllowedModel ||
      selectedModelConfig.id !== getParticipantFallbackModelId())
  ) {
    return NextResponse.json(
      { error: `Model not available for this chatbot: ${selectedModel}` },
      { status: 400 }
    )
  }

  const selectParticipantFallback = () => {
    const fallbackModelId = getParticipantFallbackModelId()
    const fallbackModelConfig = modelRegistry.find(
      (modelConfig) => modelConfig.id === fallbackModelId
    )
    if (!fallbackModelId || !fallbackModelConfig) return false

    selectedModel = fallbackModelId
    selectedModelConfig = fallbackModelConfig
    return true
  }

  // Anonymous LTI guests stay on the chatbot's allowed fallback model. Apply
  // this after automatic and explicit selection so later credit handling
  // cannot restore an advanced model for a guest with remaining credits.
  if (authMode === 'anonymous' && !selectedModelConfig.fallback) {
    // A fixed-model allow-list such as ['auto'] names no fallback model. Guests
    // then use the base fallback, as a participant without credits does.
    const baseFallbackModelId = getParticipantFallbackModelId()
    const guestFallback =
      getModelsForChatbot(chatbot).find(
        (modelConfig) => modelConfig.fallback
      ) ??
      modelRegistry.find(
        (modelConfig) => modelConfig.id === baseFallbackModelId
      )
    if (!guestFallback) {
      return NextResponse.json(
        { error: 'No fallback model available for guest access' },
        { status: 503 }
      )
    }
    selectedModel = guestFallback.id
    selectedModelConfig = guestFallback
  }

  // The exam chat keeps every turn on the exam model. Credits are still
  // charged, but running out never switches a student to another model mid-exam;
  // the chatbot's budget is sized before the exam instead.
  if (!assessment && !selectedModelConfig.fallback) {
    const creditPreview = await CreditsService.previewUserCredits(
      participantId,
      chatbotId
    )
    if (creditPreview.current <= 0 && !selectParticipantFallback()) {
      return chatModelUnavailableResponse('BASE')
    }
  }

  const accountUsageAvailableForSelectedModel = async () => {
    try {
      return await isChatAccountUsageAvailable({
        ownerId: chatbot.ownerId,
        usageClass: selectedModelConfig.usageClass,
      })
    } catch {
      log.error(
        {
          event: 'chat.account_usage.check_failed',
          err: toSafeError('Failed to check account chat usage'),
        },
        'Failed to check account chat usage'
      )
      return false
    }
  }

  // Class admission does not depend on the usage-enforcement switch. The
  // account-level approval opens the cost-free class; a cost-carrying class
  // also needs the advanced tier and an address to bill, so the turn stays
  // closed without both even while enforcement is off. The budget check below is the part
  // that the switch controls.
  const classAdmittedForSelectedModel = () =>
    isChatUsageClassEntitled({
      usageClass: selectedModelConfig.usageClass,
      aiFeaturesEnabled: chatbot.owner.aiFeaturesEnabled,
      aiSubscriptionTier: chatbot.owner.aiSubscriptionTier,
      aiChatbotCostCenter: chatbot.owner.aiChatbotCostCenter,
    })

  if (!classAdmittedForSelectedModel()) {
    return chatModelUnavailableResponse(selectedModelConfig.usageClass)
  }

  if (isChatAccountUsageEnforcementEnabled()) {
    if (!(await accountUsageAvailableForSelectedModel())) {
      return chatModelUnavailableResponse(selectedModelConfig.usageClass)
    }
  }

  if (!assessment && !selectedModelConfig.fallback) {
    const userCredits = await CreditsService.getUserCredits(
      participantId,
      chatbotId
    )
    if (userCredits.current <= 0) {
      if (!selectParticipantFallback()) {
        return chatModelUnavailableResponse('BASE')
      }
      if (
        isChatAccountUsageEnforcementEnabled() &&
        !(await accountUsageAvailableForSelectedModel())
      ) {
        return chatModelUnavailableResponse(selectedModelConfig.usageClass)
      }
    }
  }

  // Checked against the effective model, after any zero-credit fallback.
  if (
    documentPages.length > 0 &&
    !selectedModelConfig.supportsImageAttachments
  ) {
    return NextResponse.json(
      {
        error: 'The selected model cannot read document pages as images',
        code: 'DOCUMENT_PAGES_NOT_SUPPORTED',
      },
      { status: 400 }
    )
  }

  const enabledMCPConfigurations = (chatbot.mcpConfigurations ?? []).filter(
    (config) => config.isEnabled !== false
  )
  const selectedMCPConfigurations = resolveEffectiveMCPConfigurations(
    chatbot.mcpConfigurations ?? [],
    selectedMode
  )
  const configuredQuizzerRetrieval = selectedMCPConfigurations.some(
    isSafeDocQueryBinding
  )

  let scopedKbIds: string[] | undefined
  try {
    scopedKbIds = resolveMcpScope(
      enabledMCPConfigurations,
      selectedMode,
      selectedMCPConfigurations
    )
  } catch (error) {
    if (error instanceof RequiredMCPUnavailableError) {
      return NextResponse.json(
        {
          error: 'Required MCP tool unavailable',
          code: REQUIRED_MCP_UNAVAILABLE_CODE,
        },
        { status: 503 }
      )
    }
    throw error
  }

  mcpServersWithConfigs = selectedMCPConfigurations.map((config) => ({
    server: {
      id: config.mcpServer.id,
      name: config.mcpServer.name,
      url: config.mcpServer.url,
      authType: config.mcpServer.authType,
      authSecret: config.mcpServer.authSecret ?? '',
      parameters: config.mcpServer.parameters,
      isActive: config.mcpServer.isActive,
      passChatbotId: config.mcpServer.passChatbotId,
      chatbotIdHeader: config.mcpServer.chatbotIdHeader ?? undefined,
    },
    config: {
      allowedTools: config.allowedTools as string[] | undefined,
      parameters: config.parameters,
      priority: config.priority,
    },
  }))

  // Resolve the participant-owned thread before the provider-work boundary.
  // Lifecycle-enabled deployments claim the assistant key here; the initial
  // mixed-version rollout performs only the same ownership validation.
  let createdThreadId: string | null = null
  if (!currentThreadId && messages.length > 0) {
    try {
      currentThreadId = await ThreadService.findFailedTurnThreadId(
        participantId,
        chatbotId,
        assistantMessageId
      )
      if (!currentThreadId) {
        const { thread: newThread, created } = await ThreadService.createThread(
          participantId,
          chatbotId,
          null,
          undefined,
          resolveElearningThreadOrigin({
            learnerBinding,
            hasVerifiedContext: Boolean(verifiedElearningContext),
          })
        )
        currentThreadId = newThread.id
        // The exam conversation is the student's only thread and a record of
        // the exam, so no error path discards it.
        if (created && !isAssessmentMode()) createdThreadId = newThread.id
      }
    } catch {
      log.error(
        {
          event: 'chat.thread.resolve_failed',
          err: toSafeError('Failed to resolve or create chat thread'),
        },
        'Failed to resolve or create chat thread'
      )
    }
  }
  if (!currentThreadId) {
    return NextResponse.json(
      { error: 'Unable to resolve chat thread' },
      { status: 500 }
    )
  }

  const discardCreatedThread = async (phase: string): Promise<boolean> => {
    if (!createdThreadId) return false

    const threadIdToDelete = createdThreadId
    createdThreadId = null
    try {
      return await ThreadService.deleteThread(
        threadIdToDelete,
        participantId,
        chatbotId
      )
    } catch {
      log.warn(
        {
          event: 'chat.thread.discard_failed',
          phase,
          err: toSafeError('Failed to discard newly created chat thread'),
        },
        'Failed to discard newly created chat thread'
      )
      return false
    }
  }

  let owningThread: { id: string; origin: string | null } | null
  try {
    owningThread = await prisma.chatThread.findFirst({
      where: {
        id: currentThreadId,
        participantId,
        chatbotId,
      },
      select: { id: true, origin: true },
    })
  } catch (error) {
    await discardCreatedThread('thread.ownership.error')
    throw error
  }
  if (!owningThread) {
    await discardCreatedThread('thread.ownership')
    return NextResponse.json(
      { error: 'Chat thread not found' },
      { status: 404 }
    )
  }

  // The origin records where the conversation began. A later eLearning
  // session must not retag an existing ordinary Klicker conversation.
  const isElearningThread = owningThread.origin === 'elearning'
  // Standalone history uses an ordinary account session, so the persisted
  // origin must enforce the same boundary even without a handoff binding.
  if (isElearningThread && chatContext) {
    await discardCreatedThread('context.source')
    return NextResponse.json(
      {
        error: 'Signed learning context required',
        code: 'INVALID_CHAT_CONTEXT',
      },
      { status: 400 }
    )
  }

  if (isElearningThread || learnerBinding) {
    if (
      messages.length > 500 ||
      messages.some((message) => message.id.length > 128)
    ) {
      await discardCreatedThread('history.limit')
      return NextResponse.json(
        {
          error: 'Conversation history exceeds the limit',
          code: 'INVALID_CHAT_HISTORY',
        },
        { status: 400 }
      )
    }
    try {
      const persistedHistory = await prisma.chatMessage.findMany({
        where: {
          id: { in: messages.map((message) => message.id) },
          threadId: owningThread.id,
          lifecycleStatus: 'COMPLETED',
        },
        select: { id: true, role: true, content: true },
      })
      if (!matchesPersistedLearningHistory(messages, persistedHistory)) {
        await discardCreatedThread('history.invalid')
        return NextResponse.json(
          {
            error: 'Invalid conversation history',
            code: 'INVALID_CHAT_HISTORY',
          },
          { status: 400 }
        )
      }
    } catch {
      await discardCreatedThread('history.unavailable')
      return NextResponse.json(
        { error: 'Unable to verify conversation history' },
        { status: 503 }
      )
    }
  }

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null
  if (lastMessage?.role === 'user') {
    userMessageId = lastMessage.id
  }

  // eLearning-origin threads derive their answer context from the snapshot
  // saved with the target user message; a verified live envelope is used only
  // for a genuinely new turn (persisted below). A stored null is a real value
  // — the question was answered without page evidence — and must not be
  // replaced by whatever page happens to be open now.
  const findPersistedLearningContext = async (
    messageId: string
  ): Promise<
    | { present: false }
    | { present: true; snapshot: ELearningSnapshotContent | null }
  > => {
    const row = await prisma.chatMessage.findFirst({
      where: { id: messageId, threadId: owningThread.id, role: 'user' },
      select: { learningContext: true },
    })
    return row
      ? {
          present: true,
          snapshot: normalizePersistedLearningContext(row.learningContext),
        }
      : { present: false }
  }

  let elearningSnapshot: ELearningSnapshotContent | null = null
  let persistElearningContext: ELearningSnapshotContent | null = null
  if (isElearningThread) {
    // An edited question branches from an existing message and keeps that
    // message's stored snapshot, including a stored null that recorded the
    // original question had no page evidence. A branch source outside this
    // thread is refused rather than silently re-anchored to the live page.
    let inherited:
      | { present: false }
      | { present: true; snapshot: ELearningSnapshotContent | null }
      | null = null
    if (sourceMessageId && sourceMessageId !== userMessageId) {
      inherited = await findPersistedLearningContext(sourceMessageId)
      if (!inherited.present) {
        await discardCreatedThread('branch.source')
        return NextResponse.json(
          { error: 'Source message not found' },
          { status: 400 }
        )
      }
    }

    const saved = userMessageId
      ? await findPersistedLearningContext(userMessageId)
      : ({ present: false } as const)

    if (inherited?.present) {
      elearningSnapshot = inherited.snapshot
      persistElearningContext = inherited.snapshot
    } else if (saved.present) {
      elearningSnapshot = saved.snapshot
    } else if (verifiedElearningContext) {
      elearningSnapshot = verifiedElearningContext.snapshot
      persistElearningContext = verifiedElearningContext.snapshot
    }
  }

  // Taken before the claim, so preparation and streaming share one bound.
  const turnDeadlineSeconds = assessment
    ? ASSESSMENT_TURN_DEADLINE_SECONDS
    : maxDuration
  const turnDeadlineMs = Date.now() + turnDeadlineSeconds * 1000
  let turnClaim: Awaited<ReturnType<typeof claimChatTurn>>
  try {
    turnClaim = await claimChatTurn({
      ownerId: chatbot.ownerId,
      chatbotId,
      threadId: owningThread.id,
      assistantMessageId,
      parentId: userMessageId,
      ...(allowRegeneration ? { allowRegeneration: true } : {}),
      ...(assessment && lastMessage?.role === 'user'
        ? {
            assessmentTurn: {
              userMessage: {
                id: lastMessage.id,
                content: lastMessage.content,
                chatMode: selectedMode,
                modelId: selectedModelConfig.id,
              },
              // The answer stream is aborted at the turn deadline, so a turn
              // cannot outlive it; the margin covers finalization.
              inProgressBoundMs: (turnDeadlineSeconds + 30) * 1000,
            },
          }
        : {}),
    })
  } catch (error) {
    if (error instanceof ChatTurnConflictError) {
      await discardCreatedThread('claim.conflict')
      return completedTurnResponse()
    }
    await discardCreatedThread('claim.error')
    throw error
  }
  if (turnClaim.outcome === 'completed') {
    await discardCreatedThread('claim.completed')
    return completedTurnResponse()
  }
  if (turnClaim.outcome === 'in_progress') {
    await discardCreatedThread('claim.in_progress')
    return assessment ? inProgressTurnResponse() : completedTurnResponse()
  }
  const lifecycleAttemptId = turnClaim.lifecycleAttemptId
  if (turnClaim.history) messages = turnClaim.history

  const failAssistantClaim = async (
    phase: string,
    partialText?: string,
    servedModelId?: string | null
  ) => {
    const markFailed = (text?: string) =>
      failChatTurn({
        assistantMessageId,
        threadId: owningThread.id,
        lifecycleAttemptId,
        // The export marks a broken exam answer as incomplete and keeps the
        // text the student already saw.
        ...(assessment ? { keepFailedMarker: true, partialText: text } : {}),
        ...(servedModelId ? { servedModelId } : {}),
      })
    try {
      await markFailed(partialText)
    } catch {
      log.error(
        {
          event: 'chat.lifecycle.failure_mark_failed',
          phase,
          err: toSafeError('Failed to mark assistant lifecycle attempt failed'),
        },
        'Failed to mark assistant lifecycle attempt failed'
      )
      // Text the database rejects (for example U+0000 in jsonb) must not
      // leave the attempt IN_PROGRESS: retry the marker without it.
      if (!assessment || partialText === undefined) return
      try {
        await markFailed(undefined)
      } catch {
        log.error(
          {
            event: 'chat.lifecycle.failure_mark_failed',
            phase: `${phase}.without_text`,
            err: toSafeError(
              'Failed to mark assistant lifecycle attempt failed'
            ),
          },
          'Failed to mark assistant lifecycle attempt failed'
        )
      }
    }
  }

  const failOrDiscardUnstartedClaim = async (phase: string) => {
    // Keep a transient claim IN_PROGRESS until its request-owned thread is
    // deleted. Marking it failed first would let a concurrent retry reclaim the
    // attempt while cleanup is still able to delete the shared thread.
    if (await discardCreatedThread(phase)) return
    await failAssistantClaim(phase)
  }

  let providerStreamStarted = false
  let mcpToolsHandle: MCPToolsHandle | undefined
  const closeMcpTools = async () => {
    const activeHandle = mcpToolsHandle
    mcpToolsHandle = undefined
    await activeHandle?.close()
  }

  let langfuseTrace: LangfuseSpan | null = null
  let langfuseTraceEnded = false

  const finishLangfuseTrace = (
    status: 'success' | 'error' | 'aborted',
    summary: Record<string, string | number | boolean | null> = {}
  ) => {
    if (!langfuseTrace || langfuseTraceEnded) return
    langfuseTraceEnded = true
    try {
      langfuseTrace.update({
        output: { status, ...summary },
        ...(status === 'error'
          ? {
              level: 'ERROR' as const,
              statusMessage: 'Chat generation failed',
            }
          : {}),
      })
    } catch (error) {
      log.error(
        {
          event: 'chat.telemetry.trace_update.failed',
          requestId,
          errorType: error instanceof Error ? error.name : typeof error,
        },
        'Failed to update Langfuse trace'
      )
    }

    try {
      langfuseTrace.end()
    } catch (error) {
      log.error(
        {
          event: 'chat.telemetry.trace_end.failed',
          requestId,
          errorType: error instanceof Error ? error.name : typeof error,
        },
        'Failed to end Langfuse trace'
      )
    }
  }

  try {
    // Discover MCP tools only after read-only participant authorization.
    const mcpScopeSessionId = resolveMcpScopeSessionId({
      requestedThreadId: currentThreadId,
      owningThreadId: owningThread.id,
      fallbackId: requestId,
    })
    if (mcpScopeSessionId === null) {
      await failOrDiscardUnstartedClaim('mcp.scope')
      return NextResponse.json({ error: 'Thread not found' }, { status: 404 })
    }

    let mcpTools: ToolSet = {}
    try {
      const mcpDiscovery = getAggregatedMCPTools(
        mcpServersWithConfigs,
        {
          chatbotId,
          participantId,
          authMode,
          kbIds: scopedKbIds,
          sessionId: mcpScopeSessionId,
          knowledgeGraphRetrievalEnabled:
            chatbot.knowledgeGraphRetrievalEnabled,
          courseId: chatbot.courseId,
        },
        {},
        'account',
        log
      )
      // An exam turn shares one deadline across preparation and streaming;
      // otherwise slow discovery keeps the claim IN_PROGRESS past the bound
      // after which a resend treats it as abandoned.
      mcpToolsHandle = await (assessment
        ? boundMCPDiscoveryByDeadline(mcpDiscovery, turnDeadlineMs, log)
        : mcpDiscovery)
      mcpTools = mcpToolsHandle.tools
    } catch (error) {
      if (error instanceof MCPDiscoveryDeadlineError) {
        await failOrDiscardUnstartedClaim('mcp.deadline')
        return NextResponse.json(
          {
            error: 'Required MCP tool unavailable',
            code: REQUIRED_MCP_UNAVAILABLE_CODE,
          },
          { status: 503 }
        )
      }
      if (!(error instanceof RequiredMCPUnavailableError)) throw error
      // Only plain unavailability may be softened for an eLearning-origin
      // question; a scope or isolation violation stays fail-closed here.
      if (!isElearningThread || error.reason !== 'unavailable') {
        await failOrDiscardUnstartedClaim('mcp.discovery')
        return NextResponse.json(
          {
            error: 'Required MCP tool unavailable',
            code: REQUIRED_MCP_UNAVAILABLE_CODE,
          },
          { status: 503 }
        )
      }
      // An eLearning-origin question can stand on the supplied page text, so an
      // unavailable retrieval tool degrades to page-only grounding with the
      // limitation disclosed by the policy instead of withholding the answer.
      await closeMcpTools()
      log.warn(
        { event: 'chat.elearning.retrieval_unavailable', selectedMode },
        'eLearning thread answering without required retrieval tools'
      )
    }

    if (scopedKbIds?.length && videoFrameStoreConfigured()) {
      mcpTools = withVideoFrameTool(mcpTools, scopedKbIds, readVideoFrame)
    }

    let responseExampleSummary = ''
    let responseExampleSetDigest: string | null = null
    let responseExampleProjectionDigest: string | null = null
    const responseExampleTools: Record<string, any> = {}
    try {
      const responseExampleSkill = await loadResponseExampleRuntimeSkill({
        prisma,
        chatbotId,
        chatMode: selectedMode,
        role: 'included',
      })
      if (Object.hasOwn(mcpTools, RESPONSE_EXAMPLE_SEARCH_TOOL_NAME)) {
        log.warn(
          {
            event: 'chat.response_examples.unavailable',
            outcome: 'tool_name_conflict',
          },
          'Continuing without response examples'
        )
      } else {
        const responseExampleTool =
          createResponseExampleSearchTool(responseExampleSkill)
        responseExampleTools[RESPONSE_EXAMPLE_SEARCH_TOOL_NAME] =
          responseExampleTool
        responseExampleSummary = responseExampleSkill.summary
        responseExampleSetDigest = responseExampleSkill.setDigest
        responseExampleProjectionDigest = responseExampleSkill.projectionDigest
      }
    } catch (error) {
      log.warn(
        { event: 'chat.response_examples.unavailable', outcome: 'load_failed' },
        'Continuing without response examples'
      )
    }

    let practiceCandidatePrompt = ''
    let practiceCandidateCount = 0
    const practiceCandidateRefs = new Map<string, string>()

    if (selectedMode === 'tutor') {
      try {
        const lookupResult = await lookupRelevantPracticeStacks({
          authMode,
          chatbotId,
          courseId: authChatbot.courseId,
          messages,
          participantId,
        })
        const candidates = lookupResult?.candidates ?? []
        practiceCandidateCount = candidates.length
        candidates.forEach((candidate, index) => {
          practiceCandidateRefs.set(
            toPracticeCandidateId(index),
            candidate.questionRef
          )
        })
        practiceCandidatePrompt = formatPracticeCandidatesForPrompt(candidates)

        logChatDev('studentPractice.lookup', {
          requestId,
          chatbotId,
          participantId,
          candidateCount: practiceCandidateCount,
        })
      } catch (error) {
        log.warn(
          {
            event: 'chat.student_practice.unavailable',
            outcome: 'lookup_failed',
          },
          'Continuing without quiz candidates'
        )
      }
    }

    // Registered by mode and deployment capability, not by this turn's
    // candidates, so the tool list at the start of the request prefix stays
    // constant across a thread.
    const studentPracticeTools: Record<string, any> = {}
    if (selectedMode === 'tutor' && getStudentPracticeMcpUrl() !== null) {
      studentPracticeTools[STUDENT_PRACTICE_QUIZ_TOOL_NAME] = tool({
        description:
          'Show a selected answer-safe practice quiz question to the student. Use only candidateId values from the current relevant practice candidate context.',
        inputSchema: z.object({
          candidateId: z
            .string()
            .min(1)
            .describe(
              'Candidate id from the current practice candidate context'
            ),
        }),
        execute: async ({ candidateId }) => {
          const questionRef = practiceCandidateRefs.get(candidateId)
          if (!questionRef) {
            return {
              kind: 'student-practice-unavailable' as const,
              reason:
                practiceCandidateRefs.size === 0
                  ? 'no-candidates'
                  : 'unknown-candidate',
            }
          }

          const payload = await getPracticeStackForQuiz({
            authMode,
            chatbotId,
            participantId,
            questionRef,
          })
          if (!payload) {
            throw new Error('Student practice MCP is not configured')
          }

          return {
            kind: 'student-practice-quiz',
            ...payload,
          }
        },
        toModelOutput: ({ output }) => ({
          type: 'text' as const,
          value:
            output.kind === 'student-practice-quiz'
              ? 'A practice quiz was shown to the student. Wait for the student answer or submission result before giving feedback.'
              : 'No practice quiz was shown: there is no matching practice candidate for this turn. Continue without a quiz.',
        }),
      })
    }

    // Prototype: interactive explanations validated by the Catalyst explainer
    // service. Without the service the chat continues in text.
    const explanationTools: Record<string, any> = {}
    // Set once the turn's model options are known, before the model runs.
    let explanationWriter: ExplanationWriter | null = null
    let explanationWriterCost = 0
    let explanationWriterRate = selectedModelConfig.cost
    if (
      await shouldOfferExplanationTool({
        chatMode: selectedMode,
        chatbotSettingEnabled: chatbot.interactiveExplanationsEnabled,
        isOwnerFlagEnabled: () =>
          isChatbotInteractiveExplanationsEnabled(chatbot.ownerId),
      })
    ) {
      try {
        explanationTools[SHOW_EXPLANATION_TOOL_NAME] =
          await createShowExplanationTool({
            getWriter: () => explanationWriter,
            onUsage: ({ inputTokens, outputTokens }) => {
              explanationWriterCost += calcCost(
                explanationWriterRate,
                inputTokens,
                outputTokens
              )
            },
          })
      } catch {
        log.warn(
          {
            event: 'chat.explainer.unavailable',
            err: toSafeError('Explainer service unavailable'),
          },
          'Explainer service unavailable; tool not offered'
        )
      }
    }
    const explanationToolActive = SHOW_EXPLANATION_TOOL_NAME in explanationTools

    // Prototype: structured feedback cards. Quotes are checked against the
    // learner's own messages in this request. Exam chats never offer them.
    const feedbackTools: Record<string, any> = {}
    if (!assessment && isFeedbackToolEnabled(selectedMode)) {
      feedbackTools[SHOW_FEEDBACK_TOOL_NAME] = createShowFeedbackTool({
        learnerMessages: messages
          .filter((message) => message.role === 'user')
          .map((message) => message.content),
      })
    }
    const feedbackToolActive = SHOW_FEEDBACK_TOOL_NAME in feedbackTools

    let chatTools: Record<string, any> = {
      ...(mcpTools || {}),
      ...responseExampleTools,
      ...studentPracticeTools,
    }
    const imageDecisionEnabled =
      courseImageStoreConfigured() &&
      canRegisterCourseImageTool(chatTools, scopedKbIds ?? [])
    const imageVisionEnabled =
      imageDecisionEnabled &&
      courseImageVisionEnabled(selectedModelConfig.supportsImageAttachments)
    const courseImageVision = imageVisionEnabled
      ? createCourseImageVision({
          kbIds: scopedKbIds ?? [],
          readImage: (image) =>
            readCourseImagePreview(image, scopedKbIds ?? []),
        })
      : undefined
    if (imageDecisionEnabled) {
      chatTools = withCourseImageTool(
        chatTools,
        scopedKbIds ?? [],
        (image) => readCourseImagePreview(image, scopedKbIds ?? []),
        imageVisionEnabled,
        courseImageVision?.hasPixelInput
      )
    }
    const toolNames = Object.keys(chatTools)
    // The calculator is added after the system prompt inputs are fixed, so
    // course grounding and citation rules still see only course tools.
    const modelTools = {
      ...withCalculatorTool(selectedMode, chatTools),
      ...explanationTools,
      ...feedbackTools,
    }
    const docQueryToolName = toolNames.find(isDocQueryToolName)
    const quizzerDocQueryToolName =
      selectedMode === 'quizzer' ? docQueryToolName : undefined

    if (
      selectedMode === 'quizzer' &&
      configuredQuizzerRetrieval &&
      !quizzerDocQueryToolName
    ) {
      if (!isElearningThread) {
        await failOrDiscardUnstartedClaim('mcp.quizzer')
        return NextResponse.json(
          {
            error: 'Required MCP tool unavailable',
            code: REQUIRED_MCP_UNAVAILABLE_CODE,
          },
          { status: 503 }
        )
      }
      log.warn(
        { event: 'chat.elearning.quizzer_retrieval_unavailable' },
        'eLearning thread answering without a quizzer retrieval tool'
      )
    }

    // Compile the full system prompt only after course metadata and effective
    // tool names are known. The compiler owns the fixed authority order.
    // Assigning the finished value here (rather than a separate `instructions`
    // variable) keeps the `systemPromptLength` telemetry
    // below truthful to what is actually sent to the model.
    const systemPrompt = compileSystemPrompt(
      chatbot.systemPrompts,
      selectedMode,
      {
        courseDisplayName: chatbot.course.displayName,
        toolNames,
        standardModeConfig: chatbot.standardModeConfig,
        answerStyle: appliedAnswerStyle,
        answerTone: appliedAnswerTone,
        customModeConfig: chatbot.customModeConfig,
        ...(isElearningThread ? { isElearningOrigin: true } : {}),
        ...(imageVisionEnabled ? { courseImageVision: true } : {}),
      }
    )
    const chatContextPrompt = formatKlickerChatContextForPrompt(chatContext)
    // The materials-only policy is bound to the conversation origin, so a turn
    // that lost or never carried a verified snapshot still answers under it.
    // The policy text is fixed per thread and stays in the instructions; the
    // snapshot and the other per-turn data travel in the turn context message.
    const elearningPolicyPrompt = isElearningThread
      ? formatElearningEvidencePolicy()
      : ''
    const elearningContextPrompt = isElearningThread
      ? formatElearningSnapshotContext(elearningSnapshot)
      : ''
    const stableSections = [
      systemPrompt,
      elearningPolicyPrompt,
      responseExampleSummary,
    ]
    const turnContextSections = [
      chatContextPrompt,
      elearningContextPrompt,
      practiceCandidatePrompt,
    ]
    const effectiveSystemPrompt = stableSections.filter(Boolean).join('\n\n')

    // track partial content for cancelled streams
    let partialContent = ''
    let partialReasoningContent = ''
    let currentStepContent: Array<
      { type: 'text'; text: string } | { type: 'reasoning'; text: string }
    > = []
    let assistantReasoningContent: string | null = null

    const modelMessages: ChatRouteModelMessage[] = messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }))
    // A custom mode's locked language and meeting clock join the trailing
    // reminder, which is rebuilt for every request and never persisted, so
    // the instructions prefix stays stable while the clock advances. The
    // current user message is persisted later, so a first turn starts the
    // clock now. The participant indicator receives the same start and
    // server time through the message metadata and reloads the start from
    // the same completed user messages.
    const turnSettings = getCustomModeTurnSettings(
      chatbot.customModeConfig,
      selectedMode
    )
    const turnStartedAt = new Date()
    const meetingClockStartedAt = turnSettings.meetingClock
      ? ((
          await prisma.chatMessage.findFirst({
            where: {
              threadId: owningThread.id,
              role: 'user',
              lifecycleStatus: 'COMPLETED',
            },
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          })
        )?.createdAt ?? turnStartedAt)
      : null
    const stepReminder = trailingStepMessage(
      selectedMode,
      messages,
      replyLanguageReminder(
        turnSettings.replyLanguage ?? null,
        formatMeetingClock(
          turnSettings.meetingClock ?? null,
          meetingClockStartedAt,
          turnStartedAt
        )
      )
    )

    const maxOutputTokens = selectedModelConfig.maxOutputTokens

    const allowedReasoningEfforts = getAllowedReasoningEffortsForModel(
      selectedModelConfig,
      chatbot.allowedReasoningEffortsByModel
    )
    const appliedReasoningEffort: ReasoningEffort | null =
      allowedReasoningEfforts.length > 0
        ? allowedReasoningEfforts.includes(requestedReasoningEffort)
          ? requestedReasoningEffort
          : getDefaultReasoningEffort(allowedReasoningEfforts)
        : null

    const providerReasoningEffort =
      appliedReasoningEffort && appliedReasoningEffort !== 'none'
        ? appliedReasoningEffort
        : undefined

    const { model, routing } = getChatModel(chatbot, selectedModelConfig)
    const promptCacheRequest =
      routing.source === 'default'
        ? await buildPromptCacheRequest({
            deploymentId: selectedModelConfig.deploymentId,
            transport: selectedModelConfig.usesResponsesApi
              ? 'responses'
              : 'chat',
            cacheScope: {
              chatbotId,
              mode: selectedMode,
              threadId: owningThread.id,
            },
            tools: modelTools,
          })
        : null

    const openAIProviderOptions = await getOpenAIProviderOptions({
      assistantMessageId,
      chatbotId,
      threadId: owningThread.id,
      routingSource: routing.source,
    })

    if (explanationToolActive) {
      // A chatbot's own endpoint may not serve the writer model.
      const writerConfig =
        routing.source === 'default'
          ? resolveExplanationWriterConfig(modelRegistry, selectedModelConfig)
          : selectedModelConfig
      const writerEffort = explanationWriterReasoningEffort(writerConfig)
      explanationWriterRate = writerConfig.cost
      explanationWriter = {
        modelId: writerConfig.id,
        model: getChatModel(chatbot, writerConfig).model,
        providerOptions: {
          openai: {
            ...openAIProviderOptions,
            ...(writerConfig.usesResponsesApi && {
              store: getOpenAIResponsesStore(),
            }),
            ...(writerEffort && {
              forceReasoning: true,
              reasoningEffort: writerEffort,
            }),
          },
        },
      }
    }

    const resolvedImages = await Promise.all(
      normalizedImages.map((image) => ensureImagePreviewBase64(image))
    )

    // create image descriptions if images attached, and one visual summary
    // of the attached PDF pages; later turns see these texts, not the images
    let imageDescriptionCost: number = 0
    const imageAttachments: {
      imageBase64: string
      imagePreviewBase64: string | null
      imageDescription: string | null
    }[] = []
    let documentPageSummary: string | null = null
    const hasDocumentPages =
      documentPages.length > 0 && lastMessage?.role === 'user'
    // Built inside a promise, so a prompt-rendering error also ends in the
    // "no summary" path instead of failing the turn.
    const documentPageSummaryTask = hasDocumentPages
      ? Promise.resolve()
          .then(() =>
            generateText({
              model: model,
              // A client that cancels before the answer starts also stops this call.
              abortSignal: req.signal,
              messages: [
                {
                  role: 'user',
                  content: [
                    ...documentPages.map((page) => ({
                      type: 'image' as const,
                      image: page,
                    })),
                    {
                      type: 'text',
                      text: renderPromptTemplate('document-pages-summary', {
                        userContent: stripDocumentBlocks(
                          lastMessage?.content ?? ''
                        ),
                        pageCount: documentPages.length,
                      }),
                    },
                  ],
                },
              ],
              maxOutputTokens: 1500,
              telemetry: { isEnabled: false },
            })
          )
          .then(
            // settled here, so a failure while the image descriptions are still
            // running is never an unhandled rejection
            (result) => ({ result, error: null }),
            (error: unknown) => ({ result: null, error })
          )
      : null
    if (normalizedImages.length > 0 && lastMessage?.role === 'user') {
      const results = await Promise.allSettled(
        resolvedImages.map(async (image) => {
          const descriptionResult = await generateText({
            model: model,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'image', image: image.imageBase64 },
                  {
                    type: 'text',
                    text: renderPromptTemplate('image-description', {
                      userContent: lastMessage?.content ?? '',
                    }),
                  },
                ],
              },
            ],
            maxOutputTokens: 1000,
            telemetry: { isEnabled: false },
          })
          return { image, descriptionResult }
        })
      )

      for (const result of results) {
        if (result.status === 'fulfilled') {
          const { image, descriptionResult } = result.value
          imageAttachments.push({
            imageBase64: image.imageBase64,
            imagePreviewBase64: image.imagePreviewBase64,
            imageDescription: descriptionResult.text,
          })
          if (descriptionResult.usage) {
            imageDescriptionCost += calcCost(
              selectedModelConfig.cost,
              descriptionResult.usage.inputTokens || 0,
              descriptionResult.usage.outputTokens || 0
            )
          }
        } else {
          log.warn(
            {
              event: 'chat.image.description_failed',
              outcome: 'using_fallback',
              err: toSafeError('Failed to generate image description'),
            },
            'Failed to generate image description'
          )
          // find the corresponding image from the original array
          const idx = results.indexOf(result)
          imageAttachments.push({
            imageBase64: normalizedImages[idx].imageBase64,
            imagePreviewBase64: normalizedImages[idx].imagePreviewBase64,
            imageDescription:
              'The user attached an image that could not be described automatically.',
          })
        }
      }
    }

    if (documentPageSummaryTask) {
      const { result: summaryResult, error } = await documentPageSummaryTask
      if (summaryResult) {
        // A blank summary (for example a filtered completion) is not stored,
        // so it cannot replace an earlier one; its usage is still charged.
        documentPageSummary = summaryResult.text.trim() || null
        if (summaryResult.usage) {
          imageDescriptionCost += calcCost(
            selectedModelConfig.cost,
            summaryResult.usage.inputTokens || 0,
            summaryResult.usage.outputTokens || 0
          )
        }
      } else {
        // No summary row is written, so a transient failure cannot replace a
        // stored summary or persist a placeholder; the text stays available.
        // A cancelled request is not a failure. Provider errors may echo the
        // request with page images, so only an application-owned error is logged.
        const aborted =
          req.signal.aborted ||
          (error instanceof Error && error.name === 'AbortError')
        if (!aborted) {
          log.warn(
            {
              event: 'chat.document.summary_failed',
              outcome: 'continuing_without_summary',
              err: toSafeError('Failed to summarize document pages'),
            },
            'Failed to summarize document pages'
          )
        }
      }
    }

    const lastMessageIndex = messages.length - 1
    if (
      lastMessageIndex >= 0 &&
      lastMessage?.role === 'user' &&
      (normalizedImages.length > 0 || hasDocumentPages)
    ) {
      const messageText = messages[lastMessageIndex]?.content

      modelMessages[lastMessageIndex] = {
        ...modelMessages[lastMessageIndex],
        content: [
          ...(messageText
            ? [{ type: 'text' as const, text: messageText }]
            : []),
          ...resolvedImages.map((image) => ({
            type: 'image' as const,
            image: image.imageBase64,
          })),
          ...(hasDocumentPages ? documentPages : []).map((page) => ({
            type: 'image' as const,
            image: page,
          })),
        ],
      }
    }

    const logEvent = (
      event: string,
      context: Record<string, unknown>,
      level: 'info' | 'error' = 'info'
    ) => logChatDev(event, { requestId, ...context }, level, log)

    logEvent('request.context', {
      providerRoute: routing.source,
      customProvider: routing.source === 'custom',
      selectedMode,
      reasoningEffort: appliedReasoningEffort,
      allowedReasoningEfforts,
      answerStyle: appliedAnswerStyle,
      answerTone: appliedAnswerTone,
      maxOutputTokens: maxOutputTokens ?? null,
      toolCount: toolNames.length,
      courseImageVisionEnabled: imageVisionEnabled,
      toolNames,
      practiceCandidateCount,
      hasResponseExampleSkill: Boolean(
        responseExampleTools[RESPONSE_EXAMPLE_SEARCH_TOOL_NAME]
      ),
      responseExampleSetDigest,
      responseExampleProjectionDigest,
      hasChatContext: Boolean(chatContextPrompt || elearningContextPrompt),
      systemPromptLength: effectiveSystemPrompt.length,
      userPromptLengthTotal: userPrompt.length,
      imageAttachmentCount: images.length,
      imageAttachmentSizes: resolvedImages.map((image) =>
        Buffer.byteLength(image.imageBase64, 'utf8')
      ),
      documentPageCount: documentPages.length,
      elapsedMsFromRequestStart: Date.now() - requestStartedAtMs,
    })

    logEvent('thread.resolved', {
      hasOwningThread: true,
      elapsedMsFromRequestStart: Date.now() - requestStartedAtMs,
    })

    // inject image descriptions from prior messages into model context; fetch from DB
    // The current message is skipped for whichever kind it brings anew, so a
    // regenerated answer still gets the stored text of the other kind.
    const hasNewAttachments =
      imageAttachments.length > 0 || documentPageSummary != null
    const priorUserMessageIds = (skipCurrent: boolean) =>
      messages
        .filter(
          (m) => m.role === 'user' && !(skipCurrent && m.id === lastMessage?.id)
        )
        .map((m) => m.id)
    const priorMessageIds = priorUserMessageIds(imageAttachments.length > 0)
    const priorSummaryMessageIds = priorUserMessageIds(
      documentPageSummary != null
    )
    if (
      owningThread &&
      (priorMessageIds.length > 0 || priorSummaryMessageIds.length > 0)
    ) {
      try {
        const priorWhere = {
          imageDescription: { not: null },
          message: { threadId: owningThread.id },
        }
        const [priorAttachments, priorPageSummaries] = await Promise.all([
          prisma.chatAttachment.findMany({
            where: {
              ...priorWhere,
              ...IMAGE_ROW_FILTER,
              messageId: { in: priorMessageIds },
            },
            select: { messageId: true, imageDescription: true },
            orderBy: [{ messageId: 'asc' }, { position: 'asc' }],
          }),
          prisma.chatAttachment.findMany({
            where: {
              ...priorWhere,
              ...DOCUMENT_PAGE_SUMMARY_ROW_FILTER,
              messageId: { in: priorSummaryMessageIds },
            },
            select: { messageId: true, imageDescription: true },
            orderBy: [{ messageId: 'asc' }, { position: 'asc' }],
          }),
        ])
        const pageSummariesByMsgId = new Map<string, string[]>()
        for (const a of priorPageSummaries) {
          const existing = pageSummariesByMsgId.get(a.messageId) ?? []
          existing.push(a.imageDescription!)
          pageSummariesByMsgId.set(a.messageId, existing)
        }
        const descriptionsByMsgId = new Map<string, string[]>()
        for (const a of priorAttachments) {
          // get existing descriptions for this message, append if exist, or create new array
          const existing = descriptionsByMsgId.get(a.messageId) ?? []
          existing.push(a.imageDescription!)
          descriptionsByMsgId.set(a.messageId, existing)
        }
        for (let i = 0; i < messages.length; i++) {
          const descs = descriptionsByMsgId.get(messages[i].id)
          if (descs && descs.length > 0) {
            // append all descriptions for this message into the content
            const suffix =
              descs.length === 1
                ? `\n\n[Attached image description: ${descs[0]}]`
                : '\n\n' +
                  descs
                    .map(
                      (d, idx) =>
                        `[Attached image ${idx + 1} description: ${d}]`
                    )
                    .join('\n\n')
            modelMessages[i] = {
              ...modelMessages[i],
              content: appendTextToModelContent(
                modelMessages[i].content,
                suffix.trimStart()
              ),
            } as (typeof modelMessages)[number]
          }
          for (const summary of pageSummariesByMsgId.get(messages[i].id) ??
            []) {
            const marker = `[Visual summary of the attached document pages: ${summary}]`
            modelMessages[i] = {
              ...modelMessages[i],
              content: appendTextToModelContent(
                modelMessages[i].content,
                marker
              ),
            } as (typeof modelMessages)[number]
          }
        }
      } catch {
        log.warn(
          {
            event: 'chat.image.history_lookup_failed',
            outcome: 'continuing_without_history',
            err: toSafeError('Failed to fetch prior image descriptions'),
          },
          'Failed to fetch prior image descriptions'
        )
      }
    }

    // save user message to database (after effective model selection)
    if (
      currentThreadId &&
      owningThread &&
      lastMessage?.role === 'user' &&
      userMessageId
    ) {
      try {
        const metadata = {
          chatMode: selectedMode,
          modelId: selectedModelConfig.id,
          reasoningEffort: appliedReasoningEffort,
        }

        const persistAttachments = async (messageId: string) => {
          if (!hasNewAttachments) return

          // replace the attachment kinds this request brings anew; the page
          // summary row keeps only text, the page images are dropped
          await prisma.$transaction([
            prisma.chatAttachment.deleteMany({
              where: {
                messageId,
                ...(documentPageSummary == null ? IMAGE_ROW_FILTER : {}),
                ...(imageAttachments.length === 0
                  ? DOCUMENT_PAGE_SUMMARY_ROW_FILTER
                  : {}),
              },
            }),
            prisma.chatAttachment.createMany({
              data: [
                ...imageAttachments.map((att, position) => ({
                  type: 'IMAGE' as const,
                  messageId,
                  position,
                  imageBase64: att.imageBase64 ?? null,
                  imagePreviewBase64: att.imagePreviewBase64 ?? null,
                  imageDescription: att.imageDescription ?? null,
                })),
                ...(documentPageSummary != null
                  ? [
                      buildDocumentPageSummaryRow({
                        messageId,
                        position: imageAttachments.length,
                        summary: documentPageSummary,
                      }),
                    ]
                  : []),
              ],
            }),
          ])
        }

        const updated = await prisma.chatMessage.updateMany({
          where: { id: userMessageId, threadId: currentThreadId },
          data: metadata,
        })

        if (updated.count === 0) {
          const existingMessage = await prisma.chatMessage.findUnique({
            where: { id: userMessageId },
            select: { id: true },
          })
          if (existingMessage) {
            log.warn(
              {
                event: 'chat.message.persist_skipped',
                outcome: 'message_thread_mismatch',
                phase: 'persist.userMessage',
              },
              'Skipped user message update'
            )
          } else {
            await prisma.chatMessage.create({
              data: {
                id: lastMessage.id,
                threadId: currentThreadId,
                parentId: parentId || null,
                role: lastMessage.role,
                content: [{ type: 'text', text: lastMessage.content }],
                ...metadata,
                // New eLearning turns persist their verified snapshot with the
                // question; retries and regeneration keep the original.
                ...(persistElearningContext
                  ? { learningContext: persistElearningContext }
                  : {}),
              },
            })

            await persistAttachments(lastMessage.id)
          }
        } else {
          await persistAttachments(userMessageId)
        }

        // update thread's timestamp
        await prisma.chatThread.update({
          where: { id: currentThreadId },
          data: { updatedAt: new Date() },
        })
      } catch {
        log.error(
          {
            event: 'chat.message.persist_failed',
            phase: 'persist.userMessage',
            err: toSafeError('Failed to save user message'),
          },
          'Failed to save user message'
        )
        if (isElearningThread || assessment) {
          // Contextual generation requires durable question persistence; a
          // failed save returns a recoverable error without an answer. The
          // client retry reuses the original question identity, so the claim
          // and any open MCP handle are released first — the same cleanup the
          // outer request failure path performs — or the retry cannot reclaim
          // the turn.
          await closeMcpTools()
          await failOrDiscardUnstartedClaim('persist.userMessage')
          return NextResponse.json(
            {
              error: 'Unable to persist the question context',
              code: isElearningThread
                ? 'ELEARNING_CONTEXT_PERSIST_FAILED'
                : 'CHAT_QUESTION_PERSIST_FAILED',
            },
            { status: 503 }
          )
        }
      }
    } else if (currentThreadId && !owningThread && userMessageId) {
      log.warn(
        {
          event: 'chat.message.persist_skipped',
          outcome: 'thread_ownership_mismatch',
          phase: 'persist.userMessage',
        },
        'Skipped user message persistence'
      )
    }

    const normalizeCredits = (
      rawCreditsUsed: number | null,
      phase: 'complete' | 'abort' | 'metadata'
    ) => {
      if (rawCreditsUsed === null) {
        return { rawCreditsUsed: null, creditsUsed: null }
      }

      try {
        return {
          rawCreditsUsed,
          creditsUsed: roundChatUsageCredits(rawCreditsUsed).toNumber(),
        }
      } catch {
        log.warn(
          {
            event: 'chat.credits.normalize_failed',
            phase,
            err: toSafeError('Failed to normalize chat usage credits'),
          },
          'Failed to normalize chat usage credits'
        )
        return { rawCreditsUsed: null, creditsUsed: null }
      }
    }

    const streamStartedAtMs = Date.now()
    let hasLoggedFirstChunk = false
    let firstError: SerializedStreamError | null = null
    let sawAbort = false
    let sawFinish = false
    let finalEmitted = false
    // The gateway may answer with another model than requested (a fallback,
    // or the tier an Auto router picked); keep what it reported last.
    let servedModelId: string | null = null

    const finalizeAssistantLifecycle = async ({
      content,
      reasoningContent,
      rawCreditsUsed,
      phase,
      emptyResponse = false,
    }: {
      content: ReturnType<typeof mapAssistantStepContent>
      reasoningContent: string | null
      rawCreditsUsed: number | null
      phase: 'complete' | 'abort'
      emptyResponse?: boolean
    }) => {
      try {
        await finalizeChatTurn({
          ownerId: chatbot.ownerId,
          chatbotId,
          participantId,
          usageClass: selectedModelConfig.usageClass,
          threadId: owningThread.id,
          assistantMessageId,
          lifecycleAttemptId,
          parentId: userMessageId,
          ...(assessment ? { keepFailedMarker: true } : {}),
          // Exam answers that hit a stream error, the turn deadline or ended
          // without any visible answer are kept as failed, with what was
          // generated, so the record shows them.
          ...(assessment &&
          (firstError ||
            emptyResponse ||
            (phase === 'abort' && Date.now() >= turnDeadlineMs))
            ? { failed: true }
            : {}),
          content: content as Prisma.InputJsonValue,
          chatMode: selectedMode,
          modelId: selectedModelConfig.id,
          servedModelId,
          reasoningEffort: appliedReasoningEffort,
          reasoningContent,
          rawCreditsUsed,
        })
      } catch {
        log.error(
          {
            event: 'chat.turn.finalize_failed',
            phase,
            err: toSafeError(
              'Failed to finalize assistant message and account usage'
            ),
          },
          'Failed to finalize assistant message and account usage'
        )
        // The student already saw the streamed text; keep it on the failed
        // exam record.
        await failAssistantClaim(
          `finalize.${phase}`,
          partialContent,
          servedModelId
        )
      }
    }

    const emitFinalOnce = (
      status: 'success' | 'error' | 'aborted',
      payload: Record<string, unknown>
    ) => {
      if (finalEmitted) return
      finalEmitted = true
      logEvent('stream.final', {
        status,
        sawFinish,
        sawAbort,
        hadError: Boolean(firstError),
        ...payload,
      })
    }

    logEvent('stream.start', {
      elapsedMsFromRequestStart: Date.now() - requestStartedAtMs,
    })

    let langfuseContext: Awaited<
      ReturnType<typeof getChatTraceContext>
    > | null = null
    let langfuseAiSdkIntegration: ReturnType<
      typeof getLangfuseAiSdkIntegration
    > | null = null
    if (isAiTelemetryEnabled()) {
      try {
        const [context, integration] = await Promise.all([
          getChatTraceContext({
            assistantMessageId,
            chatbotId,
            threadId: owningThread.id,
          }),
          Promise.resolve(getLangfuseAiSdkIntegration()),
        ])
        langfuseContext = context
        langfuseAiSdkIntegration = integration
      } catch (error) {
        log.error(
          {
            event: 'chat.telemetry.prepare.failed',
            requestId,
            errorType: error instanceof Error ? error.name : typeof error,
          },
          'Failed to prepare Langfuse telemetry'
        )
      }
    }
    const langfuseTelemetryEnabled = Boolean(
      langfuseContext && langfuseAiSdkIntegration
    )
    if (langfuseTelemetryEnabled) {
      // Next keeps `after` work alive after the streamed response closes and
      // drains it during self-hosted graceful shutdown. At that point all AI
      // SDK child spans and the custom root have ended, so the batch is ready.
      try {
        after(flushLangfuseTelemetry)
      } catch (error) {
        log.error(
          {
            event: 'chat.telemetry.flush_schedule.failed',
            requestId,
            errorType: error instanceof Error ? error.name : typeof error,
          },
          'Failed to schedule a Langfuse flush'
        )
      }
    }

    const turnRequest = buildChatTurnRequest({
      stableSections,
      turnContextSections,
      history: modelMessages as ModelMessage[],
    })

    // Each feedback attempt is a step; three attempts plus retrieval and the
    // closing text need more than the usual five. An explanation call is one
    // step, because its writer repairs drafts inside the tool. One more step
    // is added for the text-only answer, so it never takes a tool call's slot.
    const maxSteps = (explanationToolActive || feedbackToolActive ? 7 : 5) + 1

    const startStream = () => {
      providerStreamStarted = true
      return streamText({
        model,
        maxOutputTokens,
        runtimeContext: {
          responseExampleRole: 'included',
          responseExampleSkillAvailable: Boolean(
            responseExampleTools[RESPONSE_EXAMPLE_SEARCH_TOOL_NAME]
          ),
          responseExampleSetDigest: responseExampleSetDigest ?? 'unavailable',
          responseExampleProjectionDigest:
            responseExampleProjectionDigest ?? 'unavailable',
        },
        telemetry: {
          isEnabled: langfuseTelemetryEnabled,
          recordInputs: false,
          recordOutputs: false,
          functionId: LANGFUSE_CHAT_TRACE_NAME,
          ...(langfuseAiSdkIntegration
            ? { integrations: [langfuseAiSdkIntegration] }
            : {}),
          includeRuntimeContext: {
            responseExampleRole: true,
            responseExampleSkillAvailable: true,
            responseExampleSetDigest: false,
            responseExampleProjectionDigest: false,
          },
        },
        providerOptions: {
          openai: {
            ...openAIProviderOptions,
            ...(promptCacheRequest
              ? { promptCacheKey: promptCacheRequest.promptCacheKey }
              : {}),
            ...(selectedModelConfig.usesResponsesApi && {
              store: getOpenAIResponsesStore(),
            }),
            ...(providerReasoningEffort && {
              // Deployment ids like klickeruzh/azure/gpt-6-luna defeat the
              // SDK's model-id based reasoning detection, which would drop
              // the reasoning options.
              forceReasoning: true,
              reasoningEffort: providerReasoningEffort,
              reasoningSummary: 'auto',
            }),
          },
        },
        messages: turnRequest.messages,
        tools: promptCacheRequest?.tools ?? modelTools,
        toolOrder: promptCacheRequest?.toolOrder,
        toolChoice: 'auto',
        // The feedback, precision and reply-language reminders end every step, after
        // tool output, so retrieved material cannot override them.
        allowSystemInMessages: true,
        prepareStep: ({
          stepNumber,
          steps,
          initialMessages,
          responseMessages,
        }) => {
          const prepared = {
            // The last allowed step must write the answer. Without this, a turn
            // that spends every step on tool calls ends with no text at all.
            ...(stepNumber === maxSteps - 1
              ? { toolChoice: 'none' as const }
              : {}),
            // Standard platform modes retrieve first, so the answer is grounded
            // before it is written. Custom modes keep the retrieval tool offered
            // but choose for themselves, so attaching a knowledge base never
            // forces a retrieval call ahead of the persona's own answer.
            ...(docQueryToolName &&
            Object.hasOwn(DEFAULT_PROMPT, selectedMode) &&
            stepNumber === 0
              ? {
                  toolChoice: {
                    type: 'tool' as const,
                    toolName: docQueryToolName,
                  },
                }
              : {}),
            ...((explanationToolActive && !explanationAttemptsLeft(steps)) ||
            (feedbackToolActive && !feedbackAttemptsLeft(steps))
              ? {
                  activeTools: Object.keys(modelTools).filter(
                    (name) =>
                      !(
                        (name === SHOW_EXPLANATION_TOOL_NAME &&
                          !explanationAttemptsLeft(steps)) ||
                        (name === SHOW_FEEDBACK_TOOL_NAME &&
                          !feedbackAttemptsLeft(steps))
                      )
                  ),
                }
              : {}),
            messages: [
              ...initialMessages,
              ...(docQueryToolName && stepNumber > 0
                ? withModelCitationIndices(responseMessages, steps)
                : responseMessages),
              stepReminder,
            ],
          }
          // Keep the off path synchronous and unchanged. Preview bytes exist
          // only in model input, never in persisted steps or streamed tool data.
          return courseImageVision
            ? courseImageVision
                .prepareMessages(prepared.messages, steps)
                .then(({ messages }) => ({ ...prepared, messages }))
            : prepared
        },
        stopWhen: isStepCount(maxSteps),
        // A provider's canned, unbilled refusal is replaced with a neutral
        // platform line, so no mode shows it and a persona keeps its role.
        experimental_transform: providerRefusalTransform(
          providerRefusalDeflection(
            turnSettings.replyLanguage ?? null,
            lastMessage?.role === 'user' ? lastMessage.content : null,
            req.cookies.get('NEXT_LOCALE')?.value
          ),
          () =>
            log.warn(
              { event: 'chat.provider_refusal.replaced' },
              'Provider refusal replaced'
            )
        ),
        instructions: turnRequest.instructions,

        // The self-hosted server does not enforce maxDuration. In assessment
        // mode the claim treats an older in-progress answer as abandoned, so
        // the stream must stop by then and finalize as a stopped answer.
        abortSignal: assessment
          ? AbortSignal.any([
              req.signal,
              AbortSignal.timeout(Math.max(0, turnDeadlineMs - Date.now())),
            ])
          : req.signal,

        onChunk: ({ chunk }) => {
          if (!hasLoggedFirstChunk) {
            hasLoggedFirstChunk = true
            logEvent('stream.chunk.first', {
              firstChunkType: chunk.type,
              elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
            })
          }

          if (chunk.type === 'text-delta' && chunk.text) {
            partialContent += chunk.text
            const previous = currentStepContent.at(-1)
            if (previous?.type === 'text') {
              previous.text += chunk.text
            } else {
              currentStepContent.push({ type: 'text', text: chunk.text })
            }
          }
          if (chunk.type === 'reasoning-delta' && chunk.text) {
            partialReasoningContent += chunk.text
            const previous = currentStepContent.at(-1)
            if (previous?.type === 'reasoning') {
              previous.text += chunk.text
            } else {
              currentStepContent.push({
                type: 'reasoning',
                text: chunk.text,
              })
            }
          }
        },

        onEnd: async (result) => {
          await closeMcpTools()
          sawFinish = true
          // ai@7 still flushes onEnd after an abort once at least one step
          // completed. onAbort already persisted the partial answer and charged
          // the per-step cost, so continuing here would overwrite it with
          // completed-steps-only content and re-run the credit deduction.
          if (sawAbort) {
            logEvent('stream.finish', {
              elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
              stepsCount: result.steps?.length ?? 0,
              hadPriorError: Boolean(firstError),
              hadAbort: true,
              skippedAfterAbort: true,
              // Keep the log shape stable for operators filtering on this
              // field; null means not-applicable on a cancelled turn.
              reasoningTokensIncludedInOutput: null,
            })
            return
          }
          const computedRawCreditsUsed = result.usage
            ? calcCost(
                selectedModelConfig.cost,
                result.usage.inputTokens || 0,
                result.usage.outputTokens || 0
              ) +
              imageDescriptionCost +
              explanationWriterCost
            : null
          const { rawCreditsUsed, creditsUsed } = normalizeCredits(
            computedRawCreditsUsed,
            'complete'
          )
          const finishedReasoningContent =
            normalizeReasoningContent(joinReasoningFromSteps(result.steps)) ??
            normalizeReasoningContent(
              result.reasoningText ||
                result.steps
                  .map((step) => step.reasoningText || '')
                  .filter((value) => value.length > 0)
                  .join('\n\n')
            ) ??
            normalizeReasoningContent(partialReasoningContent)
          assistantReasoningContent = finishedReasoningContent
          const providerReasoningTokens = extractReasoningTokens(
            asObject(result)?.providerMetadata
          )
          const finishOutputTokens = result.usage?.outputTokens || 0

          logEvent('stream.finish', {
            elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
            usage: result.usage
              ? {
                  inputTokens: result.usage.inputTokens || 0,
                  outputTokens: result.usage.outputTokens || 0,
                  totalTokens: result.usage.totalTokens || 0,
                }
              : null,
            creditsUsed,
            reasoningTokens: providerReasoningTokens,
            reasoningTokensIncludedInOutput:
              providerReasoningTokens !== null
                ? finishOutputTokens >= providerReasoningTokens
                : null,
            stepsCount: result.steps?.length ?? 0,
            partialTextLength: partialContent.length,
            partialReasoningLength: partialReasoningContent.length,
            hadPriorError: Boolean(firstError),
            hadAbort: sawAbort,
          })

          servedModelId = readServedModelId(result) ?? servedModelId
          const completedContent = mapAssistantStepContent(result.steps)
          const emptyResponse = !hasMeaningfulAssistantContent(completedContent)
          await finalizeAssistantLifecycle({
            content: withEmptyResponseError(completedContent),
            reasoningContent: finishedReasoningContent,
            rawCreditsUsed,
            phase: 'complete',
            emptyResponse,
          })

          if (!firstError) {
            emitFinalOnce(emptyResponse ? 'error' : 'success', {
              elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
              usage: result.usage
                ? {
                    inputTokens: result.usage.inputTokens || 0,
                    outputTokens: result.usage.outputTokens || 0,
                    totalTokens: result.usage.totalTokens || 0,
                  }
                : null,
              stepsCount: result.steps?.length ?? 0,
            })
            finishLangfuseTrace(emptyResponse ? 'error' : 'success', {
              responseLength: partialContent.length,
              reasoningLength: partialReasoningContent.length,
              stepsCount: result.steps?.length ?? 0,
            })
          }
        },

        onAbort: async (steps) => {
          await closeMcpTools()
          sawAbort = true
          let rawCreditsUsed: number | null = null
          if (steps && Array.isArray(steps.steps)) {
            let totalCost = 0
            let hasUsage = false
            const costBase = selectedModelConfig.cost

            for (const step of steps.steps) {
              if (step.usage) {
                hasUsage = true
                totalCost += calcCost(
                  costBase,
                  step.usage.inputTokens || 0,
                  step.usage.outputTokens || 0
                )
              }
            }

            // Writer drafts are charged even when the turn stopped before
            // finishing a step of its own.
            if (hasUsage || explanationWriterCost > 0) {
              rawCreditsUsed =
                totalCost + imageDescriptionCost + explanationWriterCost
            }
          }
          const { rawCreditsUsed: normalizedRawCreditsUsed, creditsUsed } =
            normalizeCredits(rawCreditsUsed, 'abort')

          if (Array.isArray(steps?.steps)) {
            servedModelId =
              readServedModelId(steps.steps.at(-1)) ?? servedModelId
          }
          const abortedAssistantContent = buildAbortedAssistantContent(
            Array.isArray(steps?.steps) ? steps.steps : undefined,
            currentStepContent
          )
          const abortedReasoningContent = normalizeReasoningContent(
            abortedAssistantContent
              .flatMap((part) => (part.type === 'reasoning' ? [part.text] : []))
              .join('\n\n')
          )
          assistantReasoningContent = abortedReasoningContent

          logEvent('stream.abort', {
            elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
            stepsCount: Array.isArray(steps?.steps) ? steps.steps.length : 0,
            creditsUsed,
            partialTextLength: partialContent.length,
            partialReasoningLength: partialReasoningContent.length,
          })
          // Production record of a stopped answer (the event above is
          // dev-only): a cut-off exam answer must be traceable in the pod log.
          // Metadata only, never answer text.
          log.warn(
            {
              event: 'chat.answer_stream.aborted',
              requestId,
              assistantMessageId,
              assessment,
              cause: req.signal.aborted
                ? 'client'
                : assessment && Date.now() >= turnDeadlineMs
                  ? 'turn_deadline'
                  : 'unknown',
              firstChunkReceived: hasLoggedFirstChunk,
              elapsedMsFromRequestStart: Date.now() - requestStartedAtMs,
              elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
              stepsCount: Array.isArray(steps?.steps) ? steps.steps.length : 0,
              partialTextLength: partialContent.length,
            },
            'Answer stream aborted'
          )

          // The marker-only result still closes an aborted lifecycle when the
          // provider reports no reliable usage.
          await finalizeAssistantLifecycle({
            content: abortedAssistantContent,
            reasoningContent: abortedReasoningContent,
            rawCreditsUsed: normalizedRawCreditsUsed,
            phase: 'abort',
          })

          emitFinalOnce('aborted', {
            elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
            stepsCount: Array.isArray(steps?.steps) ? steps.steps.length : 0,
          })
          finishLangfuseTrace('aborted', {
            responseLength: partialContent.length,
            reasoningLength: partialReasoningContent.length,
            stepsCount: Array.isArray(steps?.steps) ? steps.steps.length : 0,
          })
        },

        onStepEnd: async (step) => {
          currentStepContent = []
          servedModelId = readServedModelId(step) ?? servedModelId
          const diagnostics = collectStepToolDiagnostics(step)
          // Names and content-derived digests stay out of log fields; only
          // counts and byte sizes pass the sanitizers allowlist.
          const { toolCallsCount } = summarizeToolDiagnostics(diagnostics)
          const providerReasoningTokens = extractReasoningTokens(
            asObject(step)?.providerMetadata
          )
          const stepOutputTokens = step.usage?.outputTokens || 0
          logEvent('stream.step.finish', {
            elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
            finishReason: step.finishReason,
            warningsCount: step.warnings?.length ?? 0,
            usage: step.usage
              ? {
                  inputTokens: step.usage.inputTokens || 0,
                  outputTokens: step.usage.outputTokens || 0,
                  totalTokens: step.usage.totalTokens || 0,
                }
              : null,
            reasoningTokens: providerReasoningTokens,
            reasoningTokensIncludedInOutput:
              providerReasoningTokens !== null
                ? stepOutputTokens >= providerReasoningTokens
                : null,
            toolCallsCount,
            toolDiagnostics: diagnostics.map((diagnostic) => ({
              inputBytes: diagnostic.input?.bytes ?? null,
              outputBytes: diagnostic.output?.bytes ?? null,
            })),
          })
        },

        onError: async (error) => {
          await closeMcpTools()
          const serializedError = serializeStreamError(error)
          firstError = firstError ?? serializedError
          const classification = classifyStreamError(serializedError)

          logEvent(
            'stream.error',
            {
              elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
              classification: classification.classification,
              retryable: classification.retryable,
              suggestedAction: classification.suggestedAction,
            },
            'error'
          )

          log.error(
            {
              event: 'chat.stream.error',
              outcome: 'failed',
              classification: classification.classification,
              retryable: classification.retryable,
              err: toSafeError('Error during streaming response'),
            },
            'Error during streaming response'
          )

          emitFinalOnce('error', {
            elapsedMsFromStreamStart: Date.now() - streamStartedAtMs,
            classification: classification.classification,
          })
          finishLangfuseTrace('error', {
            errorClassification: classification.classification,
          })
          await failAssistantClaim(
            'stream.error',
            partialContent,
            servedModelId
          )
        },
      })
    }

    let result: ReturnType<typeof startStream>
    if (langfuseContext) {
      try {
        result = propagateAttributes(
          {
            traceName: LANGFUSE_CHAT_TRACE_NAME,
            sessionId: langfuseContext.sessionId,
            // Exam turns share the project; the tag separates them.
            tags: assessment ? ['chat', 'assessment'] : ['chat'],
            metadata: {
              requestId,
              chatbotId: langfuseContext.pseudonymousChatbotId,
              chatMode: selectedMode,
              modelId: selectedModelConfig.id,
              deploymentId: selectedModelConfig.deploymentId,
              routingSource: routing.source,
              reasoningEffort: appliedReasoningEffort ?? 'none',
              toolCount: String(Object.keys(modelTools).length),
              imageAttachmentCount: String(images.length),
              handoffSource: handoffSource ?? 'direct',
            },
          },
          () =>
            startActiveObservation(
              LANGFUSE_CHAT_TRACE_NAME,
              (observation) => {
                langfuseTrace = observation
                observation.update({
                  input: {
                    messageCount: messages.length,
                    imageAttachmentCount: images.length,
                  },
                })
                return startStream()
              },
              {
                parentSpanContext: langfuseContext.parentSpanContext,
                endOnExit: false,
              }
            )
        )
      } catch (error) {
        if (providerStreamStarted) throw error
        finishLangfuseTrace('error', { stage: 'telemetry-setup' })
        log.error(
          {
            event: 'chat.telemetry.trace_start.failed',
            requestId,
            errorType: error instanceof Error ? error.name : typeof error,
          },
          'Failed to start Langfuse trace'
        )
        result = startStream()
      }
    } else {
      result = startStream()
    }

    logEvent('response.stream.created', {
      stage: 'response-object-created',
      elapsedMsFromRequestStart: Date.now() - requestStartedAtMs,
    })

    const response = result.toUIMessageStreamResponse({
      sendReasoning: showReasoning,
      consumeSseStream: consumeStream,
      onError: (error) => {
        void closeMcpTools()
        const serializedError = serializeStreamError(error)
        const classification = classifyStreamError(serializedError)

        log.error(
          {
            event: 'chat.response.stream_error',
            outcome: 'failed',
            classification: classification.classification,
            retryable: classification.retryable,
            suggestedAction: classification.suggestedAction,
            err: toSafeError('Error while streaming chat response'),
          },
          'Error while streaming chat response'
        )
        // This races with streamText's onError, and only the first of the two
        // writes is stored, so both must carry the streamed text.
        void failAssistantClaim(
          'response.stream.error',
          partialContent,
          servedModelId
        )
        finishLangfuseTrace('error', {
          errorClassification: classification.classification,
        })

        return 'An error occurred while processing the request.'
      },
      messageMetadata: ({ part }) => {
        if (part.type === 'start' && meetingClockStartedAt) {
          return {
            meetingClockStartedAt: meetingClockStartedAt.toISOString(),
            serverNow: new Date().toISOString(),
          }
        }
        if (part.type !== 'finish') {
          return undefined
        }

        const computedRawCreditsUsed = part.totalUsage
          ? calcCost(
              selectedModelConfig.cost,
              part.totalUsage.inputTokens || 0,
              part.totalUsage.outputTokens || 0
            ) +
            imageDescriptionCost +
            explanationWriterCost
          : null
        const { creditsUsed } = normalizeCredits(
          computedRawCreditsUsed,
          'metadata'
        )

        return {
          finishReason: part.finishReason,
          chatMode: selectedMode,
          modelId: selectedModelConfig.id,
          reasoningEffort: appliedReasoningEffort,
          reasoningContent: showReasoning ? assistantReasoningContent : null,
          creditsUsed,
        }
      },
    })
    // Assessment answers can reason silently past the ingress idle timeout;
    // SSE comments keep the connection open without changing the message.
    return assessment ? withSseKeepaliveResponse(response) : response
  } catch (error) {
    await closeMcpTools()
    finishLangfuseTrace('error', { stage: 'request' })
    if (providerStreamStarted) await failAssistantClaim('request')
    else await failOrDiscardUnstartedClaim('request')
    throw error
  }
}

export function POST(
  req: NextRequest,
  context: { params: Promise<{ chatbotId: string }> }
) {
  return withRouteLogging(
    req,
    '/api/chatbots/:chatbotId/chat',
    (log, requestContext) =>
      handlePOST(req, context, log, requestContext.requestId)
  )
}

// Function to calculate cost based on token usage and model pricing
function calcCost(
  costBase: { input: number; output: number },
  inputTokens: number,
  outputTokens: number
) {
  return (
    (costBase.input * (inputTokens || 0) +
      costBase.output * (outputTokens || 0)) /
    1000000
  )
}
