import { useParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useRef } from 'react'
import {
  hasAllImageAttachmentsHydrated,
  setPendingDocumentPages,
  takePendingDocumentPages,
} from '../lib/attachments/attachmentState'
import {
  type ImageSupport,
  withoutPageReview,
} from '../lib/attachments/documentText'
import { authedFetch } from '../lib/client/authedFetch'
import type { ReasoningEffort } from '../lib/config/reasoning'
import { historyTextFromParts } from '../lib/feedback'
import { readHandoffSource } from '../lib/handoff'
import {
  hasMeaningfulAssistantContent,
  withEmptyResponseError,
} from '../lib/server/persistedAssistantContent'
import { normalizeLiveToolOutput } from '../lib/toolOutput'
import { generateId } from '../lib/utils/chatUtils'
import { useChatContextStore } from '../stores/chatContextStore'
import {
  type ExtendedThreadMessageLike,
  type MeetingClockAnchor,
  type ThreadRunOutcome,
  useChatStore,
} from '../stores/chatStore'
import {
  selectModelReadsDocumentPages,
  useSettingsStore,
} from '../stores/settingsStore'
import { requestFreshElearningChatContext } from './useEmbeddedChatContext'

async function submitAssignmentPrompt(
  input: {
    instanceId: number
    chatbotId: string
    threadId: string
    messageId: string
    replyId: string
    parentId?: string | null
    prompt: string
  },
  signal: AbortSignal
): Promise<Response> {
  const origin = process.env.NEXT_PUBLIC_PWA_URL
  if (!origin || window.parent === window)
    throw new Error('Open this assignment from the course.')
  const channel = new MessageChannel()
  try {
    const text = await new Promise<string>((resolve, reject) => {
      const finish = (cb: () => void) => {
        clearTimeout(timeout)
        signal.removeEventListener('abort', abort)
        cb()
      }
      const abort = () =>
        finish(() => reject(new Error('Assignment request cancelled')))
      const timeout = setTimeout(
        () => finish(() => reject(new Error('The assignment did not respond'))),
        12000
      )
      channel.port1.onmessage = (e) =>
        finish(() =>
          typeof e.data?.message === 'string'
            ? resolve(e.data.message)
            : reject(new Error('Could not save the assignment turn'))
        )
      signal.addEventListener('abort', abort, { once: true })
      if (signal.aborted) {
        abort()
        return
      }
      window.parent.postMessage(
        { type: 'klicker:assignment-turn', ...input },
        new URL(origin).origin,
        [channel.port2]
      )
    })
    return new Response(
      'data: ' +
        JSON.stringify({ type: 'text-delta', delta: text }) +
        '\n\ndata: ' +
        JSON.stringify({
          type: 'finish',
          messageMetadata: {
            finishReason: 'stop',
            creditsUsed: 0,
            chatMode: 'tutor',
          },
        }) +
        '\n\ndata: [DONE]\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } }
    )
  } finally {
    channel.port1.close()
  }
}

type GenerateChatResponseOptions = {
  allowRegeneration?: boolean
}

/**
 * Hook for handling streaming chat responses from the backend.
 *
 * This hook manages the streaming logic including:
 * - HTTP request handling with abort controller
 * - Streaming response parsing (SSE format)
 * - Real-time message updates with text deltas
 * - Tool call handling (start, input, output, errors)
 * - Message state management in the chat store
 *
 * @param selectedModel - The AI model to use for responses
 * @param chatMode - The chat mode/configuration
 * @param selectedReasoningEffort - Requested reasoning effort
 * @returns Object containing generateChatResponse function and abort controller ref
 */
export function useChatResponse(
  selectedModel: string,
  selectedMode: string,
  selectedReasoningEffort: ReasoningEffort
) {
  const { chatbotId } = useParams<{ chatbotId: string }>()
  const chatContext = useChatContextStore((state) => state.context)
  const t = useTranslations()

  const loadCredits = useSettingsStore((state) => state.loadCredits)
  const answerStyle = useSettingsStore((state) => state.answerStyle)
  const answerTone = useSettingsStore((state) => state.answerTone)
  const modelReadsImages = useSettingsStore((state) =>
    selectModelReadsDocumentPages(state, selectedModel)
  )

  // AbortController to handle request cancellation
  const abortControllerRef = useRef<AbortController | null>(null)

  /**
   * Streaming chat response from the backend API.
   *
   * Process flow:
   * 1. Setup abort controller for cancellation
   * 2. Send POST request to /api/chat with messages and config
   * 3. Parse streaming response:
   *    - Handle different message types: text-delta, tool-calls, etc.
   *    - Update UI in real-time with partial responses
   *    - Finalize message when stream completes
   *
   * @param messagesToSend - Array of messages to send to the API
   * @param threadId - ID of the current chat thread
   */
  const generateChatResponse = useCallback(
    async (
      messagesToSend: ExtendedThreadMessageLike[],
      threadId: string,
      options: GenerateChatResponseOptions = {}
    ) => {
      const abortController = new AbortController()
      abortControllerRef.current = abortController

      // Thread-specific helpers that target threadId directly,
      // bypassing activeThreadId which may be stale during race conditions
      const updateThreadMessages = (messages: ExtendedThreadMessageLike[]) => {
        useChatStore.setState((state) => ({
          threads: state.threads.map((thread) =>
            thread.id === threadId ? { ...thread, messages } : thread
          ),
        }))
      }

      const updateThreadRunning = (isRunning: boolean) => {
        useChatStore.setState((state) => ({
          threads: state.threads.map((thread) =>
            thread.id === threadId ? { ...thread, isRunning } : thread
          ),
        }))
      }

      // Records how the run ended so the thread can announce a stopped run
      // distinctly: cancelling clears `isRunning` before this hook reaches its
      // abort branch, so the running flag alone reads a stop as a completion.
      const updateThreadRunOutcome = (outcome: ThreadRunOutcome | null) => {
        useChatStore.setState((state) => ({
          threads: state.threads.map((thread) =>
            thread.id === threadId
              ? { ...thread, lastRunOutcome: outcome }
              : thread
          ),
        }))
      }

      updateThreadRunning(true)
      updateThreadRunOutcome(null)

      const triggerMessage = messagesToSend[messagesToSend.length - 1]
      const parentId = triggerMessage?.parentId
      let resolvedTriggerMessage = triggerMessage
      let resolvedMessagesToSend = messagesToSend
      // Taken up front so no early return can strand them; given back when
      // the request failed for a transient reason, so "Try again" sends them.
      // A model switched to one without image support drops them.
      const takenDocumentPages = takePendingDocumentPages(triggerMessage?.id)
      const documentPages = modelReadsImages ? takenDocumentPages : []
      let requestAccepted = false
      const restoreDocumentPages = () => {
        if (!requestAccepted && triggerMessage?.id && documentPages.length) {
          setPendingDocumentPages(triggerMessage.id, documentPages)
        }
      }

      // generate assistant message ID; also sent to backend for consistency
      const assistantMessageId = generateId()

      // Declared outside the try so the network-failure catch can preserve
      // whatever already streamed instead of replacing it with the error
      // bubble alone.
      const orderedContentParts: any[] = []

      try {
        const serializeMessageContent = (
          message: ExtendedThreadMessageLike
        ): string => {
          if (!Array.isArray(message.content)) {
            return String(message.content ?? '')
          }

          return historyTextFromParts(message.content)
        }

        // Pages that will not be sent must not stay announced as reviewed.
        const dropPageReview = (
          supportsImages: ImageSupport = modelReadsImages
        ) => {
          const message = resolvedTriggerMessage
          if (message?.role !== 'user' || !Array.isArray(message.content)) {
            return
          }
          const updated: ExtendedThreadMessageLike = {
            ...message,
            content: message.content.map((part) =>
              part.type === 'text'
                ? {
                    ...part,
                    text: withoutPageReview(part.text, { supportsImages }),
                  }
                : part
            ),
          }
          resolvedTriggerMessage = updated
          resolvedMessagesToSend = [
            ...resolvedMessagesToSend.slice(0, -1),
            updated,
          ]
          // Both arrays carry the message; branch switches rebuild the
          // visible path from allMessages.
          useChatStore.setState((state) => ({
            threads: state.threads.map((thread) =>
              thread.id === threadId
                ? {
                    ...thread,
                    messages: resolvedMessagesToSend,
                    allMessages: thread.allMessages.map((existing) =>
                      existing.id === updated.id ? updated : existing
                    ),
                  }
                : thread
            ),
          }))
        }
        // Runs before image hydration, which may return early.
        if (documentPages.length === 0) {
          dropPageReview()
        }

        if (
          resolvedTriggerMessage?.role === 'user' &&
          resolvedTriggerMessage.imageAttachments?.length &&
          !hasAllImageAttachmentsHydrated(
            resolvedTriggerMessage.imageAttachments
          )
        ) {
          const attachmentSourceMessageId =
            resolvedTriggerMessage.attachmentSourceMessageId ??
            resolvedTriggerMessage.id
          const hydratedTriggerMessage =
            chatbotId && resolvedTriggerMessage.id
              ? attachmentSourceMessageId === resolvedTriggerMessage.id
                ? await useChatStore
                    .getState()
                    .ensureFullImageAttachments(
                      chatbotId,
                      threadId,
                      resolvedTriggerMessage.id
                    )
                : await useChatStore
                    .getState()
                    .ensureFullImageAttachments(
                      chatbotId,
                      threadId,
                      resolvedTriggerMessage.id,
                      attachmentSourceMessageId
                    )
              : undefined

          if (
            !hydratedTriggerMessage?.imageAttachments?.length ||
            !hasAllImageAttachmentsHydrated(
              hydratedTriggerMessage.imageAttachments
            )
          ) {
            console.error(
              'Image attachments for this message could not be loaded.'
            )
            restoreDocumentPages()
            return
          }

          resolvedTriggerMessage = hydratedTriggerMessage
          resolvedMessagesToSend = [
            ...messagesToSend.slice(0, -1),
            hydratedTriggerMessage,
          ]
        }

        // Hydration can restore stored headers from an earlier attempt.
        if (documentPages.length === 0) dropPageReview()
        // A new embedded eLearning question re-requests the page snapshot from
        // the host: the launch snapshot can expire or describe a page the
        // student has left, and a completion change arrives without navigation.
        // Edits and regenerations keep the server-side historical context.
        const isBranchOrRegeneration = Boolean(
          options.allowRegeneration ||
            resolvedTriggerMessage?.attachmentSourceMessageId
        )
        const requestChatContext =
          !isBranchOrRegeneration &&
          (chatContext?.source === 'elearning' || chatContext == null)
            ? await requestFreshElearningChatContext()
            : chatContext

        // send request to API with streaming enabled
        const handoffSource = readHandoffSource()
        const assignmentId =
          requestChatContext?.source === 'pwa' &&
          requestChatContext.surface === 'microlearning' &&
          requestChatContext.question?.type === 'ARTIFACT_ASSIGNMENT'
            ? requestChatContext.question.elementInstanceId
            : undefined
        const response =
          assignmentId && resolvedTriggerMessage?.id
            ? await submitAssignmentPrompt(
                {
                  instanceId: assignmentId,
                  chatbotId,
                  threadId,
                  messageId: resolvedTriggerMessage.id,
                  replyId: assistantMessageId,
                  parentId,
                  prompt: serializeMessageContent(resolvedTriggerMessage),
                },
                abortController.signal
              )
            : await authedFetch(`/api/chatbots/${chatbotId}/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: abortController.signal,
                body: JSON.stringify({
                  // Assistant turns that carry no text — stopped-before-output or
                  // error-only turns hold just a data marker part — would serialize
                  // to empty assistant messages, which some upstream models reject
                  // and none benefit from.
                  messages: resolvedMessagesToSend
                    .filter(
                      (m) =>
                        m.role !== 'assistant' ||
                        serializeMessageContent(m).trim() !== ''
                    )
                    .map((m) => ({
                      id: m.id,
                      role: m.role,
                      content: serializeMessageContent(m),
                    })),
                  threadId,
                  selectedModel,
                  selectedMode,
                  reasoningEffort: selectedReasoningEffort,
                  answerStyle,
                  answerTone,
                  chatContext: requestChatContext ?? undefined,
                  parentId: parentId || undefined,
                  // A branch (edit) keeps the original question's learning context
                  // instead of the page that happens to be live now.
                  sourceMessageId:
                    resolvedTriggerMessage?.attachmentSourceMessageId ||
                    undefined,
                  assistantMessageId,
                  ...(options.allowRegeneration
                    ? { allowRegeneration: true }
                    : {}),
                  ...(handoffSource ? { handoffSource } : {}),
                  images: (resolvedTriggerMessage?.imageAttachments ?? [])
                    .filter(
                      (
                        attachment
                      ): attachment is {
                        type: 'image'
                        imageBase64: string
                      } => typeof attachment.imageBase64 === 'string'
                    )
                    .map((attachment) => attachment.imageBase64),
                  ...(documentPages.length > 0 ? { documentPages } : {}),
                }),
              })

        if (!response.ok) {
          // raw server-provided error detail is console-only; the student sees a
          // localized generic message instead (server text may be unlocalized or
          // leak implementation detail)
          let errorDetail = `HTTP error! status: ${response.status}`
          let errorCode: string | null = null
          try {
            const errorPayload = await response.json()
            errorCode =
              typeof errorPayload?.code === 'string' ? errorPayload.code : null
            if (errorPayload?.error) {
              errorDetail = `${errorPayload.error}`
            } else if (errorPayload?.message) {
              errorDetail = `${errorPayload.message}`
            }
          } catch {
            try {
              const errorText = await response.text()
              if (errorText) {
                errorDetail = errorText
              }
            } catch {
              // ignore parsing errors and fall back to status message
            }
          }
          console.error('Chat request failed:', errorDetail)

          // Only a rejection of the pages themselves repeats on every retry:
          // a model that cannot read them, a body that failed validation or a
          // request that is too large. After any other error, such as missing
          // credits or a concurrent run, "Try again" sends them again.
          const pagesRejected =
            errorCode === 'DOCUMENT_PAGES_NOT_SUPPORTED' ||
            response.status === 413 ||
            (response.status === 400 && errorDetail === 'Invalid request body')
          if (!pagesRejected) {
            restoreDocumentPages()
          } else if (documentPages.length > 0) {
            dropPageReview(
              errorCode === 'DOCUMENT_PAGES_NOT_SUPPORTED' ? false : undefined
            )
          }

          const assistantMessage: ExtendedThreadMessageLike = {
            id: assistantMessageId,
            role: 'assistant',
            content: [
              {
                type: 'data',
                name: 'chat-error',
                data: {
                  errorLabel: t('chat.response.errorLabel'),
                  message: t('chat.response.genericError'),
                },
              },
            ],
            createdAt: new Date(),
            parentId: triggerMessage?.id || null,
          }
          updateThreadMessages([...resolvedMessagesToSend, assistantMessage])
          updateThreadRunOutcome('error')
          return
        }

        // setup streaming response parsing
        requestAccepted = true
        const reader = response.body?.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        // state management for streaming content assembly
        let currentTextContent = ''
        let currentReasoningContent = ''
        const toolCallsMap: Map<string, any> = new Map()
        const completedToolCalls = new Set<string>()
        let finishReason: string | null = null
        let messageMetadata: {
          chatMode?: string | null
          modelId?: string | null
          reasoningEffort?: ReasoningEffort | null
          reasoningContent?: string | null
          creditsUsed?: number | null
        } | null = null
        let hasFinishEvent = false
        let hasStreamError = false
        let meetingClock: MeetingClockAnchor | null = null

        const buildAssistantMessage = (): ExtendedThreadMessageLike => ({
          id: assistantMessageId,
          role: 'assistant',
          content: orderedContentParts,
          createdAt: new Date(),
          parentId: triggerMessage?.id || null,
          chatMode: messageMetadata?.chatMode ?? null,
          modelId: messageMetadata?.modelId ?? null,
          reasoningEffort: messageMetadata?.reasoningEffort ?? null,
          reasoningContent:
            (messageMetadata?.reasoningContent ?? currentReasoningContent) ||
            null,
          creditsUsed: messageMetadata?.creditsUsed ?? null,
          meetingClock,
        })

        if (reader) {
          /**
           * STREAMING PROTOCOL:
           *
           * The AI SDK streams responses using SSE format:
           * - Each chunk may contain partial lines that need buffering
           * - Lines start with "data: " prefix followed by JSON
           * - Special line "data: [DONE]" signals stream completion
           *
           * SSE types:
           * - 'start': indicates beginning of new message
           * - 'finish': indicates end of message
           * - '[DONE]': indicates stream completion
           *
           * - 'text-start': text generation started
           * - 'text-delta': incremental text content
           * - 'text-end': text generation ended
           *
           * - 'tool-input-start': tool call started (shows "Loading...")
           * - 'tool-input-delta': incremental chunks of tool input (can be ignored)
           * - 'tool-input-available': tool arguments ready (shows "Executing...")
           * - 'tool-output-available': contains result of tool execution
           * - 'tool-output-error': tool execution failed; contains error details
           *
           * UI Update strategy:
           * - update UI after each meaningful event
           * - maintain ordered content parts (text + tool calls in sequence)
           * - use map to track tool calls by ID for updates
           */
          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            // buffer management for incomplete chunks
            const chunk = decoder.decode(value, { stream: true })
            buffer += chunk

            // split by lines and process each complete line
            const lines = buffer.split('\n')
            buffer = lines.pop() || '' // keep incomplete line in buffer for next chunk

            for (const line of lines) {
              if (!line.trim()) continue
              if (line === 'data: [DONE]') continue

              try {
                // standard SSE format: "data: {json}" or raw JSON
                let jsonData
                if (line.startsWith('data: ')) {
                  const jsonString = line.substring(6) // Remove "data: " prefix
                  jsonData = JSON.parse(jsonString)
                } else {
                  jsonData = JSON.parse(line)
                }

                if (jsonData.type === 'text-delta') {
                  // INCREMENTAL TEXT
                  currentTextContent += jsonData.delta || ''

                  // maintain ordered parts (text + tools mixed)
                  if (
                    orderedContentParts.length === 0 ||
                    orderedContentParts[orderedContentParts.length - 1].type !==
                      'text'
                  ) {
                    // create new text part if none exists or last part was tool
                    orderedContentParts.push({
                      type: 'text',
                      text: currentTextContent,
                    })
                  } else {
                    // update existing text part with accumulated content
                    const lastPart =
                      orderedContentParts[orderedContentParts.length - 1]
                    if (lastPart.type === 'text') {
                      lastPart.text = currentTextContent
                    }
                  }

                  updateThreadMessages([
                    ...resolvedMessagesToSend,
                    buildAssistantMessage(),
                  ])
                } else if (jsonData.type === 'reasoning-delta') {
                  const reasoningDelta = jsonData.text || jsonData.delta || ''
                  if (reasoningDelta) {
                    currentReasoningContent += reasoningDelta

                    if (
                      orderedContentParts.length === 0 ||
                      orderedContentParts[orderedContentParts.length - 1]
                        .type !== 'reasoning'
                    ) {
                      orderedContentParts.push({
                        type: 'reasoning',
                        text: reasoningDelta,
                      })
                    } else {
                      const lastPart =
                        orderedContentParts[orderedContentParts.length - 1]
                      if (lastPart.type === 'reasoning') {
                        lastPart.text += reasoningDelta
                      }
                    }

                    updateThreadMessages([
                      ...resolvedMessagesToSend,
                      buildAssistantMessage(),
                    ])
                  }
                } else if (jsonData.type === 'tool-input-start') {
                  // TOOL-CALL INITIALIZATION
                  if (
                    currentTextContent.trim() &&
                    (orderedContentParts.length === 0 ||
                      orderedContentParts[orderedContentParts.length - 1]
                        .type !== 'text')
                  ) {
                    // finalize any pending text before starting tool call
                    orderedContentParts.push({
                      type: 'text',
                      text: currentTextContent,
                    })
                  }
                  // Text after the tool starts a new part, so it must not
                  // repeat the text before it.
                  currentTextContent = ''

                  // create tool call object and track by ID
                  const toolCall = {
                    type: 'tool-call',
                    toolCallId: jsonData.toolCallId,
                    toolName: jsonData.toolName,
                    args: {},
                    result: 'Loading...',
                  }

                  toolCallsMap.set(jsonData.toolCallId, toolCall)
                  orderedContentParts.push(toolCall)

                  updateThreadMessages([
                    ...resolvedMessagesToSend,
                    buildAssistantMessage(),
                  ])
                } else if (jsonData.type === 'tool-input-available') {
                  // TOOL-CALL ARGS READY
                  const existingToolCall = toolCallsMap.get(jsonData.toolCallId)
                  if (existingToolCall) {
                    existingToolCall.args = jsonData.input
                    existingToolCall.result = 'Executing...'

                    updateThreadMessages([
                      ...resolvedMessagesToSend,
                      buildAssistantMessage(),
                    ])
                  }
                } else if (jsonData.type === 'tool-output-available') {
                  // TOOL-CALL RESULT READY
                  const existingToolCall = toolCallsMap.get(jsonData.toolCallId)
                  if (existingToolCall) {
                    const output = normalizeLiveToolOutput(jsonData.output)
                    completedToolCalls.add(jsonData.toolCallId)
                    existingToolCall.result = output.result
                    existingToolCall.isError = output.isError

                    updateThreadMessages([
                      ...resolvedMessagesToSend,
                      buildAssistantMessage(),
                    ])
                  }
                } else if (jsonData.type === 'tool-output-error') {
                  // TOOL-CALL FAILURE
                  const existingToolCall = toolCallsMap.get(jsonData.toolCallId)
                  if (existingToolCall) {
                    const output = normalizeLiveToolOutput(undefined, true)
                    completedToolCalls.add(jsonData.toolCallId)
                    existingToolCall.result = output.result
                    existingToolCall.isError = output.isError

                    updateThreadMessages([
                      ...resolvedMessagesToSend,
                      buildAssistantMessage(),
                    ])
                  }
                } else if (jsonData.type === 'error') {
                  // STREAM ERROR
                  console.error(
                    'Stream error:',
                    jsonData.errorText || 'Unknown error',
                    jsonData
                  )

                  hasStreamError = true

                  const errorContent = {
                    type: 'data',
                    name: 'chat-error',
                    data: {
                      errorLabel: t('chat.response.errorLabel'),
                      message: t('chat.response.genericError'),
                    },
                  }

                  orderedContentParts.push(errorContent)

                  updateThreadMessages([
                    ...resolvedMessagesToSend,
                    buildAssistantMessage(),
                  ])

                  // stop processing this chunk's remaining lines on error; the
                  // outer read loop is also stopped below so the
                  // connection-interrupted suffix doesn't stack on top of this
                  break
                } else if (jsonData.type === 'finish') {
                  finishReason = jsonData.messageMetadata?.finishReason ?? null
                  if (
                    typeof jsonData.messageMetadata === 'object' &&
                    jsonData.messageMetadata !== null
                  ) {
                    const metadata = jsonData.messageMetadata as Record<
                      string,
                      unknown
                    >
                    const reasoningEffort =
                      typeof metadata.reasoningEffort === 'string' &&
                      metadata.reasoningEffort.length > 0
                        ? metadata.reasoningEffort
                        : null

                    messageMetadata = {
                      chatMode:
                        typeof metadata.chatMode === 'string'
                          ? metadata.chatMode
                          : null,
                      modelId:
                        typeof metadata.modelId === 'string'
                          ? metadata.modelId
                          : null,
                      reasoningEffort,
                      reasoningContent:
                        typeof metadata.reasoningContent === 'string'
                          ? metadata.reasoningContent
                          : null,
                      creditsUsed:
                        typeof metadata.creditsUsed === 'number'
                          ? metadata.creditsUsed
                          : null,
                    }
                  } else {
                    messageMetadata = null
                  }
                  if (messageMetadata?.reasoningContent) {
                    currentReasoningContent = messageMetadata.reasoningContent
                  }
                  hasFinishEvent = true
                } else if (jsonData.type === 'message-metadata') {
                  // No UI update needed
                } else if (
                  jsonData.type === 'start' &&
                  typeof jsonData.messageMetadata?.meetingClockStartedAt ===
                    'string' &&
                  typeof jsonData.messageMetadata?.serverNow === 'string'
                ) {
                  meetingClock = {
                    startedAt: jsonData.messageMetadata.meetingClockStartedAt,
                    skewMs:
                      Date.parse(jsonData.messageMetadata.serverNow) -
                      Date.now(),
                  }
                } else if (
                  [
                    'start', // stream started
                    'start-step', // processing step started
                    'finish-step', // processing step completed
                    'tool-input-delta', // tool argument building
                    'text-start', // text generation started
                    'text-end', // text generation ended
                    'reasoning-start', // reasoning generation started
                    'reasoning-end', // reasoning generation ended
                  ].includes(jsonData.type)
                ) {
                  // STREAM LIFECYCLE: No action needed for these events
                } else {
                  // UNKNOWN EVENT
                  console.error('Unknown stream type:', jsonData.type, jsonData)
                }
              } catch (error) {
                console.warn('Failed to parse stream line:', line, error)
              }
            }

            // a stream 'error' part already surfaced its own error bubble;
            // stop reading further chunks so the interrupted-connection
            // suffix below doesn't also stack onto the same message
            if (hasStreamError) break
          }

          // finalize any remaining text content; skipped on a stream error
          // since the error part pushed above is now the last entry (its
          // type isn't 'text'), and the accumulated text is already synced
          // into its own part from the last text-delta — re-pushing it here
          // would duplicate it after the error block
          if (
            !hasStreamError &&
            currentTextContent.trim() &&
            (orderedContentParts.length === 0 ||
              orderedContentParts[orderedContentParts.length - 1].type !==
                'text')
          ) {
            orderedContentParts.push({ type: 'text', text: currentTextContent })
          }

          if (
            currentReasoningContent.trim() &&
            !orderedContentParts.some((part) => part.type === 'reasoning')
          ) {
            orderedContentParts.unshift({
              type: 'reasoning',
              text: currentReasoningContent,
            })
          }

          if (
            hasFinishEvent &&
            !hasStreamError &&
            !hasMeaningfulAssistantContent(
              orderedContentParts.filter(
                (part) =>
                  part.type !== 'tool-call' ||
                  completedToolCalls.has(part.toolCallId)
              )
            )
          ) {
            hasStreamError = true
            orderedContentParts.push(...withEmptyResponseError([]))
          }

          if (finishReason === 'length' && !hasStreamError) {
            orderedContentParts.push({
              type: 'text',
              text: `\n\n_(${t('chat.response.truncated')})_`,
            })
          } else if (!hasFinishEvent && !hasStreamError) {
            // Treat a silent stream cutoff like an explicit stream error so
            // the incomplete answer keeps the same retry-only presentation.
            orderedContentParts.push({
              type: 'data',
              name: 'chat-error',
              data: {
                errorLabel: t('chat.response.errorLabel'),
                message: t('chat.response.connectionInterrupted'),
              },
            })
          }

          // create final message and update store
          if (orderedContentParts.length > 0) {
            const finalAssistantMessage: ExtendedThreadMessageLike = {
              id: assistantMessageId,
              role: 'assistant',
              content: orderedContentParts,
              createdAt: new Date(),
              parentId: triggerMessage?.id || null,
              chatMode: messageMetadata?.chatMode ?? null,
              modelId: messageMetadata?.modelId ?? null,
              reasoningEffort: messageMetadata?.reasoningEffort ?? null,
              reasoningContent:
                (messageMetadata?.reasoningContent ??
                  currentReasoningContent) ||
                null,
              creditsUsed: messageMetadata?.creditsUsed ?? null,
            }

            const updatedUserMessage = resolvedTriggerMessage
              ? {
                  ...resolvedTriggerMessage,
                  chatMode:
                    messageMetadata?.chatMode ??
                    resolvedTriggerMessage.chatMode,
                  modelId:
                    messageMetadata?.modelId ?? resolvedTriggerMessage.modelId,
                  reasoningEffort:
                    messageMetadata?.reasoningEffort ??
                    resolvedTriggerMessage.reasoningEffort,
                }
              : null

            const newCurrentPath = updatedUserMessage
              ? [
                  ...resolvedMessagesToSend.slice(0, -1),
                  updatedUserMessage,
                  finalAssistantMessage,
                ]
              : [...resolvedMessagesToSend, finalAssistantMessage]

            // update both current message path and complete message history
            const { threads } = useChatStore.getState()
            const activeThread = threads.find((t) => t.id === threadId)
            const baseAllMessages = activeThread
              ? activeThread.allMessages.map((message) =>
                  updatedUserMessage && message.id === updatedUserMessage.id
                    ? updatedUserMessage
                    : message
                )
              : newCurrentPath

            const updatedAllMessages = baseAllMessages.some(
              (message) => message.id === finalAssistantMessage.id
            )
              ? baseAllMessages.map((message) =>
                  message.id === finalAssistantMessage.id
                    ? finalAssistantMessage
                    : message
                )
              : [...baseAllMessages, finalAssistantMessage]

            // persist final state to store
            useChatStore.setState((state) => ({
              threads: state.threads.map((thread) =>
                thread.id === threadId
                  ? {
                      ...thread,
                      messages: newCurrentPath,
                      allMessages: updatedAllMessages,
                    }
                  : thread
              ),
            }))
          }
        }

        // A stream error and a silent cutoff both pushed a `chat-error` part
        // above, and a missing reader means no answer arrived at all — none of
        // those may announce as a completed answer.
        updateThreadRunOutcome(
          hasStreamError || !hasFinishEvent ? 'error' : 'completed'
        )
      } catch (error) {
        restoreDocumentPages()
        if (error instanceof Error && error.name === 'AbortError') {
          // request was cancelled by user — keep the turn: whatever streamed
          // plus a `chat-stopped` marker (mirrors what the server persists in
          // its own onAbort path, so a reload shows the same stopped turn)
          const stoppedAssistantMessage: ExtendedThreadMessageLike = {
            id: assistantMessageId,
            role: 'assistant',
            content: [
              ...orderedContentParts,
              { type: 'data', name: 'chat-stopped', data: {} },
            ],
            createdAt: new Date(),
            parentId: triggerMessage?.id || null,
          }

          // assistant-ui's `cancelRun` synchronously removes the trailing
          // user turn, restores it as the composer draft, and re-syncs its
          // view of the store in a `setTimeout(0)` scheduled before this
          // catch runs — a synchronous write here would be overwritten by
          // that resync. Defer one macrotask (FIFO puts this after the
          // resync) and rebuild both the current path and the full history.
          setTimeout(() => {
            const { threads } = useChatStore.getState()
            const activeThread = threads.find(
              (thread) => thread.id === threadId
            )
            if (!activeThread) return

            const newCurrentPath = [
              ...resolvedMessagesToSend,
              stoppedAssistantMessage,
            ]

            const withUserMessage =
              resolvedTriggerMessage &&
              !activeThread.allMessages.some(
                (message) => message.id === resolvedTriggerMessage.id
              )
                ? [...activeThread.allMessages, resolvedTriggerMessage]
                : activeThread.allMessages

            // The stopped turn's id is generated fresh for this run and no
            // other writer touches `allMessages` before this deferred
            // callback, so a plain append cannot duplicate it.
            const updatedAllMessages = [
              ...withUserMessage,
              stoppedAssistantMessage,
            ]

            useChatStore.setState((state) => ({
              threads: state.threads.map((thread) =>
                thread.id === threadId
                  ? {
                      ...thread,
                      messages: newCurrentPath,
                      allMessages: updatedAllMessages,
                    }
                  : thread
              ),
            }))
          }, 0)

          updateThreadRunOutcome('stopped')
        } else {
          console.error('Chat error:', error)

          // network-level send failure (fetch itself rejected, e.g. offline
          // or DNS/connection error) — show the same localized error bubble
          // as the !response.ok path instead of failing silently; any parts
          // that already streamed before a mid-stream drop are kept.
          const assistantMessage: ExtendedThreadMessageLike = {
            id: assistantMessageId,
            role: 'assistant',
            content: [
              ...orderedContentParts,
              {
                type: 'data',
                name: 'chat-error',
                data: {
                  errorLabel: t('chat.response.errorLabel'),
                  message: t('chat.response.networkError'),
                },
              },
            ],
            createdAt: new Date(),
            parentId: triggerMessage?.id || null,
          }
          updateThreadMessages([...resolvedMessagesToSend, assistantMessage])
          updateThreadRunOutcome('error')
        }
      } finally {
        updateThreadRunning(false)
        abortControllerRef.current = null

        // refresh credits after chat completion
        if (chatbotId) {
          try {
            await loadCredits(chatbotId)
          } catch (error) {
            console.error('Failed to refresh credits after chat:', error)
          }
        }
      }
    },
    [
      modelReadsImages,
      selectedModel,
      selectedMode,
      selectedReasoningEffort,
      answerStyle,
      answerTone,
      chatbotId,
      chatContext,
      loadCredits,
      t,
    ]
  )

  return {
    generateChatResponse,
    abortControllerRef,
  }
}
