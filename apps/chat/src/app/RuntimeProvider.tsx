'use client'

import {
  AssistantRuntimeProvider,
  CompositeAttachmentAdapter,
  type ThreadMessageLike,
  useExternalStoreRuntime,
} from '@assistant-ui/react'
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
} from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useChatResponse } from '@/src/hooks/useChatResponse'
import { useThreadManagement } from '@/src/hooks/useThreadManagement'
import {
  type ExtendedThreadMessageLike,
  useChatStore,
} from '@/src/stores/chatStore'
import {
  selectModelReadsDocumentPages,
  useSettingsStore,
} from '@/src/stores/settingsStore'
import { useChatUi } from '../components/chat-ui-context'
import {
  DictationProvider,
  useOnDeviceDictation,
} from '../components/dictation-context'
import { ModeOptionsProvider } from '../components/mode-options-context'
import {
  documentAttachmentAdapter,
  isReadingDocument,
  pendingDocumentAttachmentAdapter,
  subscribeDocumentReading,
  visualDocumentAttachmentAdapter,
} from '../lib/attachments/documentAttachmentAdapter'
import { parseMessageDocuments } from '../lib/attachments/documentText'
import { imageAttachmentAdapter } from '../lib/attachments/imageAttachmentAdapter'
import { generateId } from '../lib/utils/chatUtils'
import {
  type ApprovedPlan,
  getPlanStatusInMessages,
  PersonalElementsProvider,
} from '../components/personal-elements/runtime-context'
import { type ChatModeOptions, resolveSelectedMode } from '../lib/config/modes'
import { useLocalSpeechSynthesis } from '../lib/speech/localSpeechSynthesis'

const EMPTY_MESSAGES: ExtendedThreadMessageLike[] = []

const getPlainText = (content: ThreadMessageLike['content']): string =>
  typeof content === 'string'
    ? content
    : content.map((part) => (part.type === 'text' ? part.text : '')).join('')

export function RuntimeProvider({
  chatbotId,
  initialModeOptions,
  children,
}: Readonly<{
  chatbotId: string
  initialModeOptions: ChatModeOptions
  children: React.ReactNode
}>) {
  const { embedded, assessment } = useChatUi()
  const { threadId: routeThreadId } = useParams<{
    chatbotId: string
    threadId?: string
  }>()
  const pathname = usePathname()
  // Native history changes keep the authenticated embed mounted. Dynamic
  // route params still describe its original server route, so read the path.
  const threadId = embedded
    ? pathname.match(/^\/[^/]+\/threads\/([^/]+)\/?$/)?.[1]
    : routeThreadId
  const activeThreadId = useChatStore((state) => state.activeThreadId)
  const activeThread = useChatStore((state) =>
    state.threads.find((thread) => thread.id === state.activeThreadId)
  )
  const existingThread = useChatStore((state) =>
    threadId
      ? (state.threads.find((thread) => thread.id === threadId) ?? null)
      : null
  )
  const setMessagesInternal = useChatStore((state) => state.setMessages)
  const loadThreads = useChatStore((state) => state.loadThreads)
  const switchToThread = useChatStore((state) => state.switchToThread)
  const resyncModeFromThread = useChatStore(
    (state) => state.resyncModeFromThread
  )
  const resetSession = useChatStore((state) => state.resetSession)
  const addMessage = useChatStore((state) => state.addMessage)
  const selectedModel = useSettingsStore((state) => state.selectedModel)
  const selectedMode = useSettingsStore((state) => state.selectedMode)
  const loadedModeOptions = useSettingsStore((state) => state.modeOptions)
  const modeOptionsChatbotId = useSettingsStore(
    (state) => state.modeOptionsChatbotId
  )
  const selectedReasoningEffort = useSettingsStore(
    (state) => state.selectedReasoningEffort
  )
  const supportsImageAttachments = useSettingsStore(
    (state) =>
      state.modelOptions.find((model) => model.id === selectedModel)
        ?.supportsImageAttachments !== false
  )
  const readsDocumentPages = useSettingsStore((state) =>
    selectModelReadsDocumentPages(state, selectedModel)
  )
  const activeModeOptions =
    modeOptionsChatbotId === chatbotId ? loadedModeOptions : initialModeOptions
  const effectiveSelectedMode = resolveSelectedMode(
    activeModeOptions,
    selectedMode
  )
  const loadCredits = useSettingsStore((state) => state.loadCredits)
  const loadModeOptions = useSettingsStore((state) => state.loadModeOptions)
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryString = searchParams.toString()
  const missingThreadRedirectPath = queryString
    ? `/${chatbotId}?${queryString}`
    : `/${chatbotId}`
  const [threadsLoaded, setThreadsLoaded] = useState(false)
  const lastSyncedThreadId = useRef<string | null>(null)
  const modeResyncedForThread = useRef<string | null>(null)
  const syncInFlight = useRef<string | null>(null)
  const syncRetryCount = useRef(0)
  const loadGeneration = useRef(0)
  const [syncRetryTrigger, setSyncRetryTrigger] = useState(0)
  const previousRuntimeContext = useRef<{
    chatbotId: string
    embedded: boolean
    threadId?: string
  } | null>(null)

  // get current thread state
  const messages = activeThread?.messages ?? EMPTY_MESSAGES
  const isRunning = activeThread?.isRunning ?? false

  // reset session for embedded mode without a thread
  useEffect(() => {
    if (embedded && !threadId) {
      resetSession()
    }
  }, [embedded, resetSession, threadId])

  // load runtime data on component mount / chatbot changes
  useEffect(() => {
    const previousContext = previousRuntimeContext.current

    if (embedded && !threadId) {
      // No thread yet: skip thread loading, but chatbot-scoped settings
      // (mode options, credits) are still needed for the embedded chrome.
      previousRuntimeContext.current = { chatbotId, embedded, threadId }
      void (async () => {
        await loadModeOptions(chatbotId, initialModeOptions)
        await loadCredits(chatbotId)
      })()
      return
    }

    const chatbotChanged = previousContext?.chatbotId !== chatbotId
    const embeddedThreadBecameAvailable =
      embedded &&
      !!threadId &&
      previousContext?.embedded &&
      !previousContext.threadId

    const shouldLoadRuntimeData =
      !previousContext || chatbotChanged || embeddedThreadBecameAvailable

    previousRuntimeContext.current = { chatbotId, embedded, threadId }

    if (!shouldLoadRuntimeData) return
    if (
      embeddedThreadBecameAvailable &&
      useChatStore.getState().activeThreadId === threadId
    ) {
      setThreadsLoaded(true)
      return
    }

    const currentGen = ++loadGeneration.current

    setThreadsLoaded(false)
    lastSyncedThreadId.current = null

    void (async () => {
      try {
        await loadThreads(chatbotId)
      } catch (error) {
        console.error('Failed to load threads:', error)
      } finally {
        if (loadGeneration.current === currentGen) setThreadsLoaded(true)
      }
    })()

    void (async () => {
      await loadModeOptions(chatbotId, initialModeOptions)
      await loadCredits(chatbotId)
    })()
  }, [
    chatbotId,
    embedded,
    initialModeOptions,
    loadCredits,
    loadModeOptions,
    loadThreads,
    threadId,
  ])

  // sync active thread with URL params
  useEffect(() => {
    if (!threadsLoaded) return

    if (!threadId) {
      // The exam conversation is the student's only thread: reopen it.
      const examThread = assessment
        ? useChatStore.getState().threads[0]
        : undefined
      if (examThread) {
        router.replace(
          `/${chatbotId}/threads/${examThread.id}${queryString ? `?${queryString}` : ''}`
        )
        return
      }
      if (activeThreadId !== null) {
        useChatStore.setState({ activeThreadId: null })
      }
      lastSyncedThreadId.current = null
      modeResyncedForThread.current = null
      syncInFlight.current = null
      syncRetryCount.current = 0
      return
    }

    if (!existingThread) {
      router.replace(missingThreadRedirectPath)
      lastSyncedThreadId.current = null
      syncInFlight.current = null
      syncRetryCount.current = 0
      return
    }

    if (activeThreadId === threadId) {
      if (
        existingThread.allMessages.length > 0 ||
        existingThread.messages.length > 0
      ) {
        // A direct URL load (bookmark/reload) can restore a persisted
        // `activeThreadId` that already matches the URL with messages
        // already cached, so `switchToThread` below never runs for this
        // thread and its mode-resync would otherwise be skipped entirely.
        // Resync at most once per thread activation: this effect re-runs on
        // every `threads` update (streaming, rating, rename), and repeating
        // the resync then would snap back a mode the user picked manually
        // while viewing the thread.
        if (modeResyncedForThread.current !== threadId) {
          modeResyncedForThread.current = threadId
          resyncModeFromThread(threadId)
        }
        lastSyncedThreadId.current = threadId
        return
      }

      if (embedded || lastSyncedThreadId.current === threadId) {
        lastSyncedThreadId.current = threadId
        return
      }
    }

    if (
      lastSyncedThreadId.current === threadId &&
      activeThreadId === threadId
    ) {
      return
    }

    if (syncInFlight.current === threadId) {
      return
    }

    syncInFlight.current = threadId

    void switchToThread(chatbotId, threadId).then((success) => {
      if (success) {
        lastSyncedThreadId.current = threadId
        // switchToThread already resynced the mode for this activation.
        modeResyncedForThread.current = threadId
        syncRetryCount.current = 0
      } else if (syncRetryCount.current < 2) {
        syncRetryCount.current++
        setTimeout(() => setSyncRetryTrigger((c) => c + 1), 2000)
      }

      if (syncInFlight.current === threadId) {
        syncInFlight.current = null
      }
    })
  }, [
    activeThreadId,
    assessment,
    chatbotId,
    missingThreadRedirectPath,
    queryString,
    resyncModeFromThread,
    router,
    switchToThread,
    syncRetryTrigger,
    threadId,
    existingThread,
    threadsLoaded,
  ])

  // init chat response handling hook
  const { generateChatResponse, abortControllerRef } = useChatResponse(
    selectedModel,
    effectiveSelectedMode,
    selectedReasoningEffort
  )

  // init thread management hooks
  const { onNew, onEdit, onReload, onCancel } = useThreadManagement(
    generateChatResponse,
    abortControllerRef,
    effectiveSelectedMode
  )

  const approvePlan = useCallback(
    async (plan: ApprovedPlan, content: string) => {
      const state = useChatStore.getState()
      const threadId = state.activeThreadId
      if (!threadId) return
      const thread = state.threads.find(
        (candidate) => candidate.id === threadId
      )
      if (!thread) return
      const message: ExtendedThreadMessageLike = {
        id: generateId(),
        role: 'user',
        content,
        createdAt: new Date(),
        parentId: thread.messages.at(-1)?.id ?? null,
        chatMode: effectiveSelectedMode,
        modelId: selectedModel,
        reasoningEffort: selectedReasoningEffort,
      }
      await addMessage(chatbotId, message, threadId)
      const messagesForRequest =
        useChatStore
          .getState()
          .threads.find((candidate) => candidate.id === threadId)?.messages ??
        []
      await generateChatResponse(messagesForRequest, threadId, {
        approvedPlan: plan,
      })
    },
    [
      addMessage,
      chatbotId,
      effectiveSelectedMode,
      generateChatResponse,
      selectedModel,
      selectedReasoningEffort,
    ]
  )

  const getPlanStatus = useCallback((plan: ApprovedPlan) => {
    const state = useChatStore.getState()
    const thread = state.threads.find(
      (candidate) => candidate.id === state.activeThreadId
    )
    if (!thread) return 'superseded' as const
    return getPlanStatusInMessages(plan, thread.messages, thread.allMessages)
  }, [])

  const convertMessage = useCallback(
    (message: ExtendedThreadMessageLike): ThreadMessageLike => {
      const {
        chatMode,
        modelId,
        reasoningEffort,
        creditsUsed,
        learningContext,
        imageAttachments,
        meetingClock,
        metadata,
        ...rest
      } = message
      delete rest.rating
      // A user message stores attached documents as text after the question.
      // The runtime only sees the question, so the bubble, copy and the edit
      // composer work on what the student typed; the documents become chips.
      const { question, documents } =
        rest.role === 'user'
          ? parseMessageDocuments(getPlainText(rest.content))
          : { question: '', documents: [] }
      const custom = {
        ...(metadata?.custom ?? {}),
        chatMode: chatMode ?? null,
        modelId: modelId ?? null,
        reasoningEffort: reasoningEffort ?? null,
        creditsUsed: creditsUsed ?? null,
        learningContext: learningContext ?? null,
        imageAttachments: imageAttachments ?? [],
        // The text stays with the chip for the document preview.
        documentAttachments: documents,
        meetingClock: meetingClock ?? null,
      }

      return {
        ...rest,
        ...(documents.length > 0
          ? { content: [{ type: 'text' as const, text: question }] }
          : {}),
        metadata: {
          ...metadata,
          custom,
        },
      }
    },
    []
  )

  // Wrap setMessages to handle readonly array from useExternalStoreRuntime
  const setMessages = useCallback(
    (messages: readonly ExtendedThreadMessageLike[]) => {
      setMessagesInternal([...messages])
    },
    [setMessagesInternal]
  )

  const dictation = useOnDeviceDictation({ disabled: embedded })
  const t = useTranslations()
  const locale = useLocale()
  const speechAdapter = useLocalSpeechSynthesis({
    locale,
    formulaLabel: t('chat.message.readAloudFormula'),
    disabled: embedded,
  })
  // Documents are read as text in the browser, so they work with every model;
  // images, and PDF pages rendered as images, only join when the selected
  // model accepts them.
  const adapters = useMemo(
    () => ({
      attachments: supportsImageAttachments
        ? new CompositeAttachmentAdapter([
            imageAttachmentAdapter,
            readsDocumentPages
              ? visualDocumentAttachmentAdapter
              : readsDocumentPages === false
                ? documentAttachmentAdapter
                : pendingDocumentAttachmentAdapter,
          ])
        : documentAttachmentAdapter,
      ...(dictation.adapter ? { dictation: dictation.adapter } : {}),
      ...(speechAdapter ? { speech: speechAdapter } : {}),
    }),
    [
      supportsImageAttachments,
      readsDocumentPages,
      dictation.adapter,
      speechAdapter,
    ]
  )

  const readingDocument = useSyncExternalStore(
    subscribeDocumentReading,
    isReadingDocument,
    () => false
  )

  // runtime config for assistant UI
  const runtime = useExternalStoreRuntime({
    messages,
    isRunning,
    isSendDisabled: readingDocument,
    setMessages,
    onNew,
    onEdit,
    onReload,
    onCancel,
    convertMessage,
    adapters,
  })

  // A new answer, a thread switch, or leaving the chat stops read-aloud;
  // otherwise the voice keeps talking with no stop button in view.
  useEffect(() => {
    const stopSpeaking = () => {
      if (runtime.thread.getState().speech) runtime.thread.stopSpeaking()
    }
    if (isRunning) stopSpeaking()
    return stopSpeaking
  }, [runtime, isRunning, activeThreadId])

  return (
    <ModeOptionsProvider modeOptions={activeModeOptions}>
      <AssistantRuntimeProvider runtime={runtime}>
        <PersonalElementsProvider
          value={{ approvePlan, getPlanStatus, isThreadRunning: isRunning }}
        >
          <DictationProvider value={dictation}>{children}</DictationProvider>
        </PersonalElementsProvider>
      </AssistantRuntimeProvider>
    </ModeOptionsProvider>
  )
}
