import {
  ActionBarPrimitive,
  AttachmentPrimitive,
  AuiIf,
  ComposerPrimitive,
  ErrorPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAui,
  useAuiEvent,
  useAuiState,
} from '@assistant-ui/react'
import { Button } from '@uzh-bf/design-system'
import {
  ArrowDownIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  ImageIcon,
  LoaderCircleIcon,
  PaperclipIcon,
  PencilIcon,
  PencilOffIcon,
  RefreshCwIcon,
  SendHorizontalIcon,
  SquareIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Volume2Icon,
  XIcon,
} from 'lucide-react'
import Image from 'next/image'
import { useParams } from 'next/navigation'
import { useFormatter, useNow, useTranslations } from 'next-intl'
import {
  type ComponentType,
  createContext,
  type FC,
  type PropsWithChildren,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { twMerge } from 'tailwind-merge'
import {
  ExamResendButton,
  ExamStopButton,
  ExamWindowStatus,
  useExamDetailsHidden,
  useExamWindow,
  useExamWindowRefresh,
} from '@/src/components/exam-window-status'
import LearningContextCard from '@/src/components/learning-context-card'
import { ModeSessionStatus } from '@/src/components/mode-session-status'
import { useMessageSources } from '@/src/hooks/useMessageSources'
import {
  type DocumentOriginal,
  extractDocumentsForSending,
  getDocumentAttachmentKey,
  getDocumentOriginal,
  getImageAttachmentKey,
  hasAnyImageAttachmentData,
  parentMessageHasImageAttachment,
} from '@/src/lib/attachments/attachmentState'
import {
  canUseComposerAttachments,
  getAttachmentPreviewSrc,
} from '@/src/lib/attachments/attachmentUi'
import {
  DOCUMENT_ERROR_CODE,
  documentAttachmentAdapter,
} from '@/src/lib/attachments/documentAttachmentAdapter'
import {
  applyVisualReview,
  type DocumentAttachmentInfo,
  type ImageSupport,
  MAX_DOCUMENT_ATTACHMENTS,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_DOCUMENT_TOKENS,
  MAX_VISUAL_REVIEW_PAGES,
  parseMessageDocuments,
  type VisualReviewStatus,
  visualReviewWithoutPages,
} from '@/src/lib/attachments/documentText'
import {
  ATTACHMENT_ERROR_CODE,
  imageAttachmentAdapter,
} from '@/src/lib/attachments/imageAttachmentAdapter'
import type { ThreadSuggestion } from '@/src/lib/config/manageSuggestions'
import { getAssistantRuntimeRunOutcome } from '@/src/lib/runAnnouncements'
import {
  type ExtendedThreadMessageLike,
  useChatStore,
} from '@/src/stores/chatStore'
import {
  MAX_IMAGE_ATTACHMENTS,
  useComposerStore,
} from '@/src/stores/composerStore'
import {
  selectModelReadsDocumentPages,
  useSettingsStore,
} from '@/src/stores/settingsStore'
import {
  type ChatModeOptions,
  formatModeLabel,
  getComposerSubmitMode,
  getModeDescription,
  isKnownMode,
  resolveSelectedMode,
} from '../lib/config/modes'
import { formatReasoningEffort } from '../lib/config/reasoning'
import { getThreadSuggestions } from '../lib/config/suggestions'
import {
  getHistoryRailEntries,
  getHistoryRailMessageAnchor,
} from '../lib/history-rail'
import { BranchPicker } from './branch-picker'
import { useChatUi, useDisclaimerGateOpen } from './chat-ui-context'
import { ChatbotAvatar } from './chatbot-avatar'
import { CourseImagesSection } from './course-images-section'
import { useDictationContext } from './dictation-context'
import {
  DictationButton,
  DictationSheet,
  useDictationErrorMessage,
} from './dictation-controls'
import { DocumentNoticeGate } from './document-notice-modal'
import { DocumentPreviewModal } from './document-preview-modal'
import { HistoryRail } from './history-rail'
import { MessageAttachments } from './message-attachments'
import { AssistantMessageParts } from './message-parts'
import { hasChatError, isStoppedWithoutText } from './message-parts-state'
import { MessageSourcesProvider } from './message-sources-context'
import {
  useEffectiveModeOptions,
  useHasAvailableChatMode,
} from './mode-options-context'
import { ModeSwitcher } from './mode-switcher'
import { SourcesSection } from './sources-section'
import { formatCredits } from './thread-credits-format'
import {
  ThreadWelcomeCapabilities,
  type ThreadWelcomeCapability,
} from './thread-welcome-capabilities'
import { actionBarButtonClassName } from './ui/action-bar-button'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

// Re-exported for backward compatibility: callers (e.g. manage-assistant.tsx)
// import this type from './thread' — the type itself now lives in
// './thread-welcome-capabilities' alongside the component that uses it.
export type { ThreadWelcomeCapability }

type ThreadProps = {
  chatbotAvatar: string
  chatbotFallbackIcon?: ComponentType<{ className?: string }>
  chatbotName: string
  contextLabel?: string | null
  contextualSuggestions?: boolean
  // Fully resolved suggestion list (e.g. from `getManageSuggestions`). When
  // provided, this takes precedence over the default student suggestions.
  suggestions?: ThreadSuggestion[]
  // Friendly greeting shown above the suggestions (e.g. the manage assistant).
  // When unset, the welcome falls back to `Ask {chatbotName}`.
  welcomeMessage?: string
  // Short capability bullets (icon + text) shown between the greeting and the
  // suggestions (e.g. the manage assistant explaining what it can help with).
  // When unset/empty, nothing extra is rendered.
  capabilities?: ThreadWelcomeCapability[]
  // One-line note shown below the capability bullets (e.g. clarifying the
  // assistant's limits). Ignored when `capabilities` is unset/empty.
  limitsNote?: string
  maxImageAttachments?: number
  allowDocumentAttachments?: boolean
  initialModeOptions?: ChatModeOptions
  initialModeOptionsAreFallback?: boolean
}
const EMPTY_REMOVED_ATTACHMENT_KEYS: string[] = []
const EMPTY_MESSAGES: ExtendedThreadMessageLike[] = []
const ChatbotAvatarContext = createContext('')

type ImageAttachment = {
  id?: string
  type: 'image'
  position?: number
  imageBase64?: string | null
  imagePreviewBase64?: string | null
  imageDescription?: string | null
  hasFullImage?: boolean
}

type MessageWithCustomMetadata = {
  id: string
  parentId?: string | null
  content?: readonly { type: string; name?: string; text?: string }[]
  attachmentSourceMessageId?: string | null
  imageAttachments?: ImageAttachment[]
  metadata?: {
    custom?:
      | (Record<string, unknown> & {
          imageAttachments?: ImageAttachment[]
          documentAttachments?: DocumentChipInfo[]
        })
      | null
  } | null
}

type DocumentChipInfo = DocumentAttachmentInfo

const extractMessageText = (message: {
  content?: readonly { type: string; text?: string }[]
}): string =>
  (message.content ?? [])
    .filter((part) => part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text ?? '')
    .join('')

const useReadsDocumentPages = () =>
  useSettingsStore((state) =>
    selectModelReadsDocumentPages(state, state.selectedModel)
  )

const useSupportsImageAttachments = () => {
  const selectedModel = useSettingsStore((state) => state.selectedModel)
  return useSettingsStore(
    (state) =>
      state.modelOptions.find((model) => model.id === selectedModel)
        ?.supportsImageAttachments !== false
  )
}

const MessageMetadata: FC<{ includeCredits?: boolean }> = ({
  includeCredits = false,
}) => {
  const message = useAuiState((s) => s.message) as MessageWithCustomMetadata & {
    role: string
    status?: { type: string }
    // `useAuiState()` already returns `createdAt` at runtime (assistant-ui's
    // `ThreadMessage`); declared here only to widen the local cast, like
    // `role`/`status` above.
    createdAt: Date
  }
  const modelOptions = useSettingsStore((state) => state.modelOptions)
  const modeOptions = useEffectiveModeOptions()
  const t = useTranslations()
  const format = useFormatter()
  // A ticking `now`, not `new Date()`: the caption is rendered once and its
  // message only re-renders on its own state changes (a vote, an edit, a branch
  // switch), so a fixed `now` would freeze an answer at "less than a minute
  // ago" for as long as the student reads it. Passing `now` at all is also what
  // keeps next-intl from logging an ENVIRONMENT_FALLBACK error every render.
  const now = useNow({ updateInterval: 60_000 })

  // Hide metadata while the assistant is still streaming
  if (message.role === 'assistant' && message.status?.type === 'running') {
    return null
  }

  // A failed turn has its own localized callout and retry action, as does a
  // turn stopped before any text arrived. The normal answer timestamp and
  // feedback controls would make an incomplete response look like a finished
  // answer that is ready to rate. (A stopped turn WITH text is a real partial
  // answer and keeps them.)
  if (hasChatError(message) || isStoppedWithoutText(message)) return null

  const custom = message.metadata?.custom ?? {}
  const chatMode = typeof custom.chatMode === 'string' ? custom.chatMode : null
  const modelId = typeof custom.modelId === 'string' ? custom.modelId : null
  const reasoningEffort =
    typeof custom.reasoningEffort === 'string' ? custom.reasoningEffort : null
  const creditsUsed =
    typeof custom.creditsUsed === 'number' ? custom.creditsUsed : null

  // Same label the mode switcher shows, so the caption under an answer does not
  // read "Explainer" in German while the live pill reads "Erklärer", and a
  // custom mode shows its lecturer-given name rather than its internal key.
  const modeLabel = chatMode ? formatModeLabel(t, chatMode, modeOptions) : null
  const modelLabel = modelId
    ? modelOptions.find((option) => option.id === modelId)?.name || modelId
    : null
  const reasoningLabel = reasoningEffort
    ? formatReasoningEffort(t, reasoningEffort)
    : null
  const creditsLabel =
    includeCredits && typeof creditsUsed === 'number'
      ? // `count` selects the plural form and must be read off the
        // *displayed* value: a raw 1.2 renders as "1" but plural-selects as
        // `other`, so passing it through unrounded prints "1 credits".
        t('chat.message.creditsUsed', {
          count: Number(formatCredits(creditsUsed)),
          credits: formatCredits(creditsUsed),
        })
      : null

  // V6: the raw model id/name is dropped from the always-visible caption to
  // keep it terse — it still lives in the `title` tooltip below (hover to
  // reveal the full detail, including the model).
  const visibleParts = [modeLabel, reasoningLabel, creditsLabel].filter(Boolean)
  const fullParts = [
    modeLabel,
    modelLabel,
    reasoningLabel,
    creditsLabel,
  ].filter(Boolean)
  const hasCustomMetadata = fullParts.length > 0

  // Relative send time. `title` sits on the <time> so hovering it shows the
  // absolute date, while hovering the rest of the caption still shows the full
  // mode/model/reasoning/credits detail. It renders plain (no sr-only /
  // aria-hidden split) because there is only one version of this text.
  const absoluteTimestamp = format.dateTime(message.createdAt, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const timestamp = (
    <time dateTime={message.createdAt.toISOString()} title={absoluteTimestamp}>
      {format.relativeTime(
        message.createdAt,
        now < message.createdAt ? message.createdAt : now
      )}
    </time>
  )

  // The `title` tooltip is mouse-only; the sr-only copy keeps the full detail
  // (incl. model) reachable for screen readers. The timestamp always renders,
  // so this caption is never empty even with no custom metadata at all.
  //
  // The trailing separator hangs off each metadata span rather than sitting in
  // its own: `visibleParts` can be empty while `fullParts` is not — an answer
  // carrying only a model id, from a chatbot with no modes, a non-reasoning
  // model and credits off — and a standalone separator would then render the
  // caption as a dangling "— 5 minutes ago".
  return (
    <div
      className="text-muted-foreground mt-1 text-xs"
      title={hasCustomMetadata ? fullParts.join(' — ') : undefined}
    >
      {hasCustomMetadata && (
        <>
          {visibleParts.length > 0 && (
            <span aria-hidden="true">{visibleParts.join(' — ')} — </span>
          )}
          <span className="sr-only">{fullParts.join(' — ')} — </span>
        </>
      )}
      {timestamp}
    </div>
  )
}

export const Thread: FC<ThreadProps> = ({
  chatbotAvatar,
  chatbotFallbackIcon,
  chatbotName,
  contextLabel,
  contextualSuggestions,
  suggestions,
  welcomeMessage,
  capabilities,
  limitsNote,
  maxImageAttachments = MAX_IMAGE_ATTACHMENTS,
  allowDocumentAttachments = true,
  initialModeOptions = {},
  initialModeOptionsAreFallback = false,
}) => {
  const t = useTranslations()
  const { embedded, compact, headerless } = useChatUi()
  const resolvedSuggestions =
    suggestions ??
    getStudentThreadSuggestions(contextualSuggestions ?? Boolean(contextLabel))
  const isRunning = useAuiState((s) => s.thread.isRunning)
  const activeThread = useChatStore((state) =>
    state.threads.find((thread) => thread.id === state.activeThreadId)
  )
  const historyEntries = useMemo(
    () => getHistoryRailEntries(activeThread?.messages ?? EMPTY_MESSAGES),
    [activeThread?.messages]
  )
  const showHistoryRail = !embedded && historyEntries.length > 0
  const hasAvailableMode = useHasAvailableChatMode()
  // Exam chat: outside the window the status replaces the composer; the
  // server rejects any question sent anyway.
  const examWindow = useExamWindow()
  useExamWindowRefresh(examWindow?.phase ?? null)
  const examBlocked = examWindow !== null && examWindow.phase !== 'OPEN'

  return (
    <ThreadPrimitive.Root
      data-cy="chat-thread"
      data-compact={compact}
      className="group/thread bg-background relative box-border flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{
        ['--thread-max-width' as string]: embedded
          ? 'min(100%, 48rem)'
          : '60rem',
      }}
    >
      <ThreadRunAnnouncer />
      {!embedded && <HistoryRail entries={historyEntries} />}
      <ThreadPrimitive.Viewport
        data-cy="chat-thread-viewport"
        role="region"
        aria-label={t('chat.thread.viewportLabel')}
        tabIndex={0}
        // Follow content growth only while an answer is running. Sources mount
        // when the run becomes terminal; disabling resize-driven bottom
        // scrolling for that insertion prevents a large source grid from
        // jumping past the final answer.
        //
        // The viewport must not set scroll-smooth. The thread viewport
        // auto-scroll hook re-issues scrollTo({ behavior: 'auto' }) on every
        // content growth during a run, and CSS scroll-behavior makes that
        // "auto" resolve to an animated scroll. Each streamed chunk therefore
        // restarts the animation from the current position, so the viewport
        // falls progressively further behind the growing answer instead of
        // tracking it. Explicit smooth scrolling (citation jumps, history-rail
        // navigation) is requested per call and is unaffected by this.
        autoScroll={isRunning}
        className={twMerge(
          'focus-visible:ring-ring flex min-h-0 flex-1 flex-col items-center bg-inherit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset',
          embedded
            ? 'scrollbar-none overscroll-contain overflow-y-auto px-2 pb-2 pt-2'
            : twMerge(
                'overscroll-contain overflow-y-scroll px-2 pb-4 pt-2 sm:px-4 sm:pt-8',
                // `sm:pt-14` keeps the clearance between `sm` and `md`, where
                // the base `sm:pt-8` would otherwise put the first message
                // under the trigger.
                showHistoryRail && 'pt-14 sm:pt-14 md:pl-10 md:pt-8',
                // Below `md` the history rail sits above the messages and
                // needs the default top padding for its trigger; from `md` it
                // moves to the left gutter.
                compact && (showHistoryRail ? 'pb-2 md:pt-3' : 'pb-2 sm:pt-3'),
                // Without a header bar the first message must clear the
                // floating corner controls.
                headerless && 'md:pr-12 md:pt-12'
              )
        )}
      >
        <ThreadWelcome
          chatbotAvatar={chatbotAvatar}
          chatbotFallbackIcon={chatbotFallbackIcon}
          chatbotName={chatbotName}
          contextLabel={contextLabel}
          suggestions={resolvedSuggestions}
          welcomeMessage={welcomeMessage}
          capabilities={capabilities}
          limitsNote={limitsNote}
          initialModeOptions={initialModeOptions}
          initialModeOptionsAreFallback={initialModeOptionsAreFallback}
        />

        <ChatbotAvatarContext.Provider value={chatbotAvatar}>
          <ThreadPrimitive.Messages>
            {({ message }) => {
              if (message.composer.isEditing) {
                return (
                  <EditComposer
                    maxImageAttachments={maxImageAttachments}
                    allowDocumentAttachments={allowDocumentAttachments}
                  />
                )
              }
              if (message.role === 'user') return <UserMessage />
              return (
                <AssistantMessage
                  chatbotAvatar={chatbotAvatar}
                  chatbotFallbackIcon={chatbotFallbackIcon}
                />
              )
            }}
          </ThreadPrimitive.Messages>
        </ChatbotAvatarContext.Provider>
      </ThreadPrimitive.Viewport>

      <div
        className={twMerge(
          'z-10 flex w-full flex-col items-center justify-end',
          embedded
            ? 'relative shrink-0 px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]'
            : twMerge(
                'relative shrink-0 px-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-4',
                compact && 'pb-[max(0.375rem,env(safe-area-inset-bottom))]'
              )
        )}
      >
        <div className="from-background bg-linear-to-t pointer-events-none absolute inset-x-0 bottom-full h-12 to-transparent" />
        {!embedded && <ThreadScrollToBottom />}
        {examBlocked && examWindow ? (
          <>
            <ExamWindowStatus view={examWindow} prominent />
            {isRunning ? (
              <ExamStopButton />
            ) : examWindow.canResend && hasAvailableMode ? (
              <ExamResendButton
                questionId={examWindow.window.retryQuestionId}
              />
            ) : null}
          </>
        ) : hasAvailableMode ? (
          <Composer
            maxImageAttachments={maxImageAttachments}
            allowDocumentAttachments={allowDocumentAttachments}
          />
        ) : (
          <p
            role="status"
            data-cy="chat-mode-unavailable"
            className="border-border bg-muted text-foreground w-full max-w-3xl rounded-xl border px-4 py-3 text-center text-sm"
          >
            {t('chat.composer.modeUnavailable')}
          </p>
        )}
        {examWindow && !examBlocked && <ExamWindowStatus view={examWindow} />}
        {hasAvailableMode && <ModeSessionStatus />}
        {hasAvailableMode && !examBlocked && <ComposerHint />}
      </div>
    </ThreadPrimitive.Root>
  )
}

/**
 * The thread's single polite live region for the response lifecycle. Only the
 * four state transitions are announced — never the streamed tokens, which
 * would talk over the reader for the whole answer.
 *
 * Participant chat reads the store's `lastRunOutcome`; owner preview maps the
 * assistant runtime's terminal message status. Both avoid treating a cleared
 * running flag as a completed answer when the run was stopped or failed.
 */
const ThreadRunAnnouncer: FC = () => {
  const { variant } = useChatUi()
  return variant === 'owner-preview' ? (
    <AssistantRuntimeRunAnnouncer />
  ) : (
    <ParticipantRunAnnouncer />
  )
}

const AssistantRuntimeRunAnnouncer: FC = () => {
  const t = useTranslations()
  const isRunning = useAuiState((state) => state.thread.isRunning)
  const lastMessageStatus = useAuiState(
    (state) => state.thread.messages.at(-1)?.status ?? null
  )
  const [announcement, setAnnouncement] = useState('')
  const wasRunningRef = useRef(false)

  useEffect(() => {
    if (isRunning) {
      if (!wasRunningRef.current) {
        setAnnouncement(t('chat.thread.runStarted'))
      }
      wasRunningRef.current = true
      return
    }

    if (!wasRunningRef.current) return
    wasRunningRef.current = false

    const outcome = getAssistantRuntimeRunOutcome(lastMessageStatus)
    if (!outcome) {
      setAnnouncement('')
      return
    }

    const messageKey = {
      completed: 'chat.thread.runCompleted',
      error: 'chat.thread.runFailed',
      stopped: 'chat.thread.runStopped',
    } as const
    setAnnouncement(t(messageKey[outcome]))
  }, [isRunning, lastMessageStatus, t])

  return (
    <div data-cy="chat-run-status" role="status" className="sr-only">
      {announcement}
    </div>
  )
}

const ParticipantRunAnnouncer: FC = () => {
  const t = useTranslations()
  const activeThreadId = useChatStore((state) => state.activeThreadId)
  const isRunning = useChatStore(
    (state) =>
      state.threads.find((thread) => thread.id === state.activeThreadId)
        ?.isRunning ?? false
  )
  const lastRunOutcome = useChatStore(
    (state) =>
      state.threads.find((thread) => thread.id === state.activeThreadId)
        ?.lastRunOutcome ?? null
  )
  const [announcement, setAnnouncement] = useState('')
  // Which thread the last announcement decision was made for; undefined until
  // the first one.
  const announcedThreadIdRef = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    const announcedThreadId = announcedThreadIdRef.current
    announcedThreadIdRef.current = activeThreadId

    // The first render and a switch to a different thread both surface
    // existing state rather than a transition, and must stay silent. Sending
    // the first message of a new chat activates a thread where there was
    // none — that is the same view continuing, not a switch, and swallowing
    // it would leave the first turn of every new chat unannounced.
    const isThreadSwitch =
      announcedThreadId === undefined ||
      (announcedThreadId !== null && announcedThreadId !== activeThreadId)

    if (isThreadSwitch) {
      setAnnouncement('')
      return
    }

    if (isRunning) {
      setAnnouncement(t('chat.thread.runStarted'))
      return
    }

    // A cancelled run clears `isRunning` before its outcome lands, so the
    // empty string here is a real intermediate state, not a missing case.
    setAnnouncement(
      lastRunOutcome === 'completed'
        ? t('chat.thread.runCompleted')
        : lastRunOutcome === 'stopped'
          ? t('chat.thread.runStopped')
          : lastRunOutcome === 'error'
            ? t('chat.thread.runFailed')
            : ''
    )
  }, [activeThreadId, isRunning, lastRunOutcome, t])

  return (
    <div data-cy="chat-run-status" role="status" className="sr-only">
      {announcement}
    </div>
  )
}

const ThreadScrollToBottom: FC = () => {
  const t = useTranslations()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <ThreadPrimitive.ScrollToBottom asChild>
          <button className="border-border bg-background/80 hover:bg-accent absolute bottom-full mb-4 inline-flex h-11 w-11 items-center justify-center whitespace-nowrap rounded-full border text-sm font-medium shadow-[0_0_12px_rgba(0,0,0,0.06)] backdrop-blur-md transition-[opacity,color,background-color] duration-200 ease-in focus-visible:outline-none focus-visible:ring-1 disabled:pointer-events-none disabled:invisible disabled:opacity-0 disabled:[transition:opacity_200ms,visibility_0s_200ms] motion-reduce:transition-none fine-pointer:h-9 fine-pointer:w-9">
            <ArrowDownIcon aria-hidden="true" className="size-4" />
            <span className="sr-only">{t('chat.thread.scrollToBottom')}</span>
          </button>
        </ThreadPrimitive.ScrollToBottom>
      </TooltipTrigger>
      <TooltipContent>{t('chat.thread.scrollToBottom')}</TooltipContent>
    </Tooltip>
  )
}

// Pulsing-dot treatment for the pending assistant turn. The external-store
// runtime injects a synthetic empty assistant message as soon as `isRunning`
// flips true (before `useChatResponse` streams its first part), so the
// indicator renders inside that message's content area — the row itself
// already exists, meaning nothing jumps when real content replaces the dots.
const THINKING_DOT_DELAYS = [
  '[animation-delay:0ms]',
  '[animation-delay:150ms]',
  '[animation-delay:300ms]',
]

const ThinkingDots: FC = () => {
  const t = useTranslations()
  return (
    <div
      data-cy="chat-thinking-indicator"
      className="flex min-h-7 items-center gap-1 py-2"
    >
      {THINKING_DOT_DELAYS.map((delayClassName, index) => (
        <span
          key={index}
          className={twMerge(
            'bg-muted-foreground/40 size-1.5 animate-[pulse_1s_ease-in-out_infinite] rounded-full motion-reduce:animate-none',
            delayClassName
          )}
        />
      ))}
      {/* A label, not a live region: ThreadRunAnnouncer already announces the
          same transition, and two polite regions firing on one event read the
          start of an answer twice. */}
      <span className="sr-only">{t('chat.thread.thinking')}</span>
    </div>
  )
}

const ThreadWelcome: FC<{
  chatbotAvatar: string
  chatbotFallbackIcon?: ComponentType<{ className?: string }>
  chatbotName: string
  contextLabel?: string | null
  suggestions?: ThreadSuggestion[]
  welcomeMessage?: string
  capabilities?: ThreadWelcomeCapability[]
  limitsNote?: string
  initialModeOptions?: ChatModeOptions
  initialModeOptionsAreFallback?: boolean
}> = ({
  chatbotAvatar,
  chatbotFallbackIcon,
  chatbotName,
  contextLabel,
  suggestions,
  welcomeMessage,
  capabilities,
  limitsNote,
  initialModeOptions = {},
  initialModeOptionsAreFallback = false,
}) => {
  const t = useTranslations()
  const { embedded, compact } = useChatUi()
  const selectedMode = useSettingsStore((state) => state.selectedMode)
  const modeOptions = useEffectiveModeOptions()
  const activeMode = resolveSelectedMode(modeOptions, selectedMode)
  const modeLabel = activeMode
    ? formatModeLabel(t, activeMode, modeOptions)
    : null
  const modeDescription = activeMode
    ? getModeDescription(t, activeMode, modeOptions)
    : null
  // Before an exam opens, the mode's welcome, description and starters stay
  // hidden: they can reveal the scenario.
  const examDetailsHidden = useExamDetailsHidden()
  const customModeWelcome =
    !welcomeMessage && !isKnownMode(activeMode) && !examDetailsHidden
      ? modeOptions[activeMode]?.welcomeMessage
      : undefined
  return (
    <AuiIf condition={(s) => s.thread.isEmpty}>
      <div
        className={twMerge(
          'aui-thread-welcome-root mx-auto my-0 flex w-full max-w-[var(--thread-max-width)] flex-grow flex-col sm:my-auto',
          embedded ? 'px-2' : ''
        )}
      >
        <div
          className={twMerge(
            'aui-thread-welcome-center relative flex w-full flex-none flex-col items-center justify-center py-8 sm:flex-grow sm:py-0',
            compact && 'py-4'
          )}
        >
          {/* Faint branded accent behind the greeting — restrained, no new assets. */}
          <div
            aria-hidden
            className="bg-primary/5 pointer-events-none absolute left-1/2 top-1/2 size-64 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
          />
          <div
            data-cy="chat-welcome-message"
            className="aui-thread-welcome-message relative flex size-full flex-col items-center justify-center px-4 text-center sm:px-8"
          >
            {/* `ChatbotAvatar` (not a bare `Image`): the manage assistant has
                no avatar asset and renders its fallback icon instead. */}
            <ChatbotAvatar
              avatar={chatbotAvatar}
              fallbackIcon={chatbotFallbackIcon}
              className={twMerge(
                'text-uzh-blue ring-border animate-in fade-in slide-in-from-bottom-2 mb-4 bg-white ring-1 duration-300 motion-reduce:animate-none',
                embedded ? 'size-14' : 'size-16',
                compact && 'mb-3 size-12'
              )}
              iconClassName={embedded || compact ? 'size-6' : 'size-7'}
            />
            {welcomeMessage && (
              <div
                className={twMerge(
                  'animate-in fade-in slide-in-from-bottom-2 font-semibold duration-300 motion-reduce:animate-none',
                  embedded ? 'text-base' : 'text-3xl sm:text-4xl'
                )}
              >
                {welcomeMessage}
              </div>
            )}
            {customModeWelcome && (
              <>
                <h2 className="text-2xl font-semibold text-pretty sm:text-3xl">
                  {chatbotName}
                </h2>
                <div
                  data-cy="chat-custom-mode-welcome"
                  className="mt-4 max-w-xl whitespace-pre-wrap break-words text-left text-base"
                >
                  {customModeWelcome}
                </div>
              </>
            )}
            {!welcomeMessage && !customModeWelcome && !embedded && (
              <>
                <h2
                  className={twMerge(
                    'animate-in fade-in slide-in-from-bottom-2 text-3xl font-semibold text-pretty duration-300 motion-reduce:animate-none sm:text-4xl',
                    compact && 'text-2xl sm:text-2xl'
                  )}
                >
                  {t('chat.thread.welcomeTitle')}
                </h2>
                <p
                  data-cy="chat-welcome-chatbot"
                  className={twMerge(
                    'text-muted-foreground animate-in fade-in slide-in-from-bottom-2 mt-2 text-lg text-pretty delay-75 duration-300 motion-reduce:animate-none',
                    compact && 'mt-1 text-base'
                  )}
                >
                  {t('chat.thread.welcomeTo', { chatbot: chatbotName })}
                </p>
                {isKnownMode(activeMode) && !examDetailsHidden && (
                  <p
                    className={twMerge(
                      'text-muted-foreground animate-in fade-in slide-in-from-bottom-2 mt-1 text-base text-pretty delay-100 duration-300 motion-reduce:animate-none',
                      compact && 'text-sm'
                    )}
                  >
                    {t('chat.thread.welcomeSubtitle')}
                  </p>
                )}
              </>
            )}
            {!welcomeMessage &&
              !embedded &&
              modeLabel &&
              !examDetailsHidden && (
                <div
                  data-cy="chat-welcome-mode"
                  className={twMerge(
                    'border-border bg-muted/60 text-foreground animate-in fade-in slide-in-from-bottom-2 mt-5 max-w-md rounded-xl border px-4 py-3 text-left text-sm shadow-sm delay-150 duration-300 motion-reduce:animate-none',
                    compact && 'mt-3 py-2'
                  )}
                >
                  <p className="font-medium">
                    {t('chat.thread.welcomeMode', { mode: modeLabel })}
                  </p>
                  {Object.keys(modeOptions).length > 1 && (
                    <div className="mt-3 flex justify-center">
                      <ModeSwitcher
                        modeOptions={modeOptions}
                        testIdPrefix="chat-welcome-mode"
                      />
                    </div>
                  )}
                  {modeDescription ? (
                    <p className="text-muted-foreground mt-1 text-pretty">
                      {modeDescription}
                    </p>
                  ) : null}
                </div>
              )}
            {contextLabel && (
              <p className="text-muted-foreground mt-1 max-w-xs text-xs">
                {contextLabel}
              </p>
            )}
            {capabilities && capabilities.length > 0 && (
              <ThreadWelcomeCapabilities
                capabilities={capabilities}
                limitsNote={limitsNote}
              />
            )}
          </div>
        </div>
        {!examDetailsHidden && (
          <ThreadWelcomeSuggestions
            suggestions={suggestions}
            initialModeOptions={initialModeOptions}
            initialModeOptionsAreFallback={initialModeOptionsAreFallback}
          />
        )}
      </div>
    </AuiIf>
  )
}

const SUGGESTION_DELAY_CLASSNAMES = ['delay-150', 'delay-200']

const ThreadWelcomeSuggestions: FC<{
  suggestions?: ThreadSuggestion[]
  initialModeOptions: ChatModeOptions
  initialModeOptionsAreFallback?: boolean
}> = ({ suggestions: customSuggestions }) => {
  const t = useTranslations()
  const { compact } = useChatUi()
  const selectedMode = useSettingsStore((state) => state.selectedMode)
  const modeOptions = useEffectiveModeOptions()

  if (!customSuggestions && Object.keys(modeOptions).length === 0) return null

  const activeMode = resolveSelectedMode(modeOptions, selectedMode)
  const modeSuggestions = !isKnownMode(activeMode)
    ? modeOptions[activeMode]?.starterPrompts?.map((prompt, index) => ({
        id: `${activeMode}-starter-${index}`,
        text: prompt,
        prompt,
      }))
    : undefined
  const items: ThreadSuggestion[] =
    customSuggestions ??
    modeSuggestions ??
    getThreadSuggestions(activeMode).map((suggestion) => ({
      id: suggestion.id,
      text: t(`chat.suggestions.${suggestion.id}`),
      prompt: t(`chat.suggestions.${suggestion.id}Prompt`),
    }))

  // Modes without starters render no section: a heading and editing hint
  // above an empty grid would promise cards that are not there.
  if (items.length === 0) return null

  return (
    <section
      aria-label={t('chat.suggestions.sectionLabel')}
      data-cy="chat-welcome-suggestions"
      className={twMerge('mt-4 w-full px-4 sm:px-8', compact && 'mt-2')}
    >
      <p
        data-cy="chat-welcome-suggestion-hint"
        className="text-muted-foreground mb-2 text-center text-xs"
      >
        {t('chat.suggestions.editHint')}
      </p>
      <div
        className={twMerge(
          'grid w-full grid-cols-1 gap-3 sm:grid-cols-2',
          compact && 'gap-2'
        )}
      >
        {items.map((suggestion, index) => (
          <ThreadPrimitive.Suggestion
            key={suggestion.id}
            data-cy="chat-welcome-suggestion"
            className={twMerge(
              'border-foreground/15 bg-background hover:border-primary/30 hover:bg-accent animate-in fade-in slide-in-from-bottom-2 min-h-11 whitespace-pre-wrap break-words rounded-lg border p-3 text-left text-sm shadow-sm transition-colors duration-300 motion-reduce:animate-none',
              compact && 'px-3 py-2',
              SUGGESTION_DELAY_CLASSNAMES[index] ?? 'delay-200'
            )}
            prompt={suggestion.prompt}
            send={false}
            clearComposer
            onClick={() => {
              // The suggestion only fills the composer text and leaves focus
              // on the card itself — send it to the composer input so a
              // student can start typing straight away.
              document
                .querySelector<HTMLTextAreaElement>(
                  '[data-cy="chat-composer-input"]'
                )
                ?.focus()
            }}
          >
            {suggestion.text}
          </ThreadPrimitive.Suggestion>
        ))}
      </div>
    </section>
  )
}

// Contextual suggestions for the student/pwa assistant while a question is
// active. The manage assistant derives its suggestions from the active manage
// surface instead (see `getManageSuggestions` in
// `@/src/lib/config/manageSuggestions`), and the default (non-contextual)
// student set comes from i18n via `getThreadSuggestions` above.
function getStudentThreadSuggestions(
  contextual: boolean
): ThreadSuggestion[] | undefined {
  // `undefined` (not `[]`) so ThreadWelcomeSuggestions falls back to the
  // default i18n student set.
  if (!contextual) return undefined

  return [
    {
      id: 'explain-question',
      text: 'Explain this question',
      prompt:
        'Explain the current question in simpler terms without revealing the answer.',
    },
    {
      id: 'small-hint',
      text: 'Give me a hint',
      prompt:
        'Give me a small hint for the current question without giving away the answer.',
    },
    {
      id: 'connect-concept',
      text: 'Connect the concept',
      prompt: 'How does the current question connect to the course material?',
    },
  ]
}

const AttachmentErrorBanner: FC<{
  error: string | null
  onDismiss: () => void
  className?: string
}> = ({ error, onDismiss, className }) => {
  const t = useTranslations()
  if (!error) return null
  return (
    <div className={className}>
      <div className="bg-destructive/10 text-destructive inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs">
        <span>{error}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="hover:bg-destructive/20 inline-flex size-11 items-center justify-center rounded touch-manipulation fine-pointer:size-6"
          aria-label={t('chat.composer.dismissError')}
        >
          <XIcon className="size-3" />
        </button>
      </div>
    </div>
  )
}

const Composer: FC<{
  maxImageAttachments: number
  allowDocumentAttachments: boolean
}> = ({ maxImageAttachments, allowDocumentAttachments }) => {
  const t = useTranslations()
  const { embedded, compact } = useChatUi()
  const disclaimerGateOpen = useDisclaimerGateOpen()
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const { clearError: clearDictationError } = useDictationContext()
  const dictationError = useDictationErrorMessage()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // Whether the gate was open the last time this ran, so only the *closing*
  // transition hands focus back — the ordinary, no-disclaimer mount is
  // already covered by `autoFocus` below and must not be duplicated here.
  const gateWasOpenRef = useRef(false)

  // `autoFocus` only ever fires once, on mount, so it cannot react to the
  // disclaimer gate closing later — hand focus back to the input explicitly
  // once `disclaimerGateOpen` (see chat-ui-context.tsx) flips from true to
  // false.
  useEffect(() => {
    if (disclaimerGateOpen) {
      gateWasOpenRef.current = true
      return
    }
    if (gateWasOpenRef.current) {
      gateWasOpenRef.current = false
      inputRef.current?.focus()
    }
  }, [disclaimerGateOpen])

  return (
    <ComposerDropzone
      setError={setAttachmentError}
      maxImageAttachments={maxImageAttachments}
      allowDocumentAttachments={allowDocumentAttachments}
      className={twMerge(
        'w-full max-w-3xl',
        embedded && 'max-w-[var(--thread-max-width)]'
      )}
      roundedClass="rounded-3xl"
    >
      <ComposerPrimitive.Root
        data-cy="chat-composer"
        className="focus-within:border-primary/40 focus-within:ring-primary/10 bg-background border-border flex w-full flex-col rounded-3xl border px-2.5 shadow-[0_0_12px_rgba(0,0,0,0.06)] transition-colors ease-in focus-within:ring-2"
      >
        <ComposerAttachments />

        <AttachmentErrorBanner
          error={attachmentError ?? dictationError}
          onDismiss={() => {
            if (attachmentError) setAttachmentError(null)
            else clearDictationError()
          }}
          className="px-2 pt-2"
        />

        <div className="flex w-full items-center">
          <ComposerAttachButton
            setError={setAttachmentError}
            maxImageAttachments={maxImageAttachments}
            allowDocumentAttachments={allowDocumentAttachments}
            dataCy="chat-composer"
          />
          <ComposerPrimitive.Input
            data-cy="chat-composer-input"
            ref={inputRef}
            rows={1}
            autoFocus={!embedded && !disclaimerGateOpen}
            placeholder={t('chat.composer.placeholder')}
            className={twMerge(
              'placeholder:text-muted-foreground flex-grow cursor-text resize-none border-none bg-transparent px-2 text-base outline-none focus:ring-0 disabled:cursor-not-allowed',
              embedded ? 'max-h-20 py-1.5 text-sm leading-6' : 'max-h-40 py-4',
              compact && 'max-h-32 py-2'
            )}
          />
          <DictationButton />
          <ComposerAction />
        </div>
      </ComposerPrimitive.Root>
      <DictationSheet />
    </ComposerDropzone>
  )
}

// Deliberately carries only the accuracy caveat. A per-message credit cost
// belongs nowhere near here: `calcCost` in the chat route prices each answer
// from input/output tokens, so the figure varies by model and exchange length —
// which is exactly what `chat.credits.costHint` already says, in the credits
// surfaces that can also show the balance it applies to.
//
// A framed chat has little height, so there the caveat is shown while the
// thread is empty and yields its line to the conversation afterwards.
const ComposerHint: FC = () => {
  const t = useTranslations()
  const { compact } = useChatUi()
  const threadIsEmpty = useAuiState((s) => s.thread.isEmpty)

  if (compact && !threadIsEmpty) return null

  return (
    <p
      data-cy="chat-composer-hint"
      className="text-muted-foreground mt-1 w-full max-w-3xl px-2 text-center text-xs"
    >
      {t('chat.composer.disclaimerHint')}
    </p>
  )
}

const useComposerAttachmentLimit = ({
  setError,
  currentCount,
  currentDocumentCount,
  maxImageAttachments,
}: {
  setError: (msg: string | null) => void
  currentCount?: number
  currentDocumentCount?: number
  maxImageAttachments: number
}) => {
  const t = useTranslations()
  const aui = useAui()
  const attachments = useAuiState((s) => s.composer.attachments)
  const composerImageCount = attachments.filter(isImageAttachment).length
  const existingImageCount =
    currentCount == null ? 0 : Math.max(0, currentCount - composerImageCount)
  const maxComposerImageCount = Math.max(
    0,
    maxImageAttachments - existingImageCount
  )
  const composerDocumentCount = attachments.length - composerImageCount
  const existingDocumentCount =
    currentDocumentCount == null
      ? 0
      : Math.max(0, currentDocumentCount - composerDocumentCount)
  const maxComposerDocumentCount = Math.max(
    0,
    MAX_DOCUMENT_ATTACHMENTS - existingDocumentCount
  )

  useEffect(() => {
    const imageIndexes = attachments.flatMap((attachment, index) =>
      isImageAttachment(attachment) ? [index] : []
    )
    const documentIndexes = attachments.flatMap((attachment, index) =>
      isImageAttachment(attachment) ? [] : [index]
    )
    const overflowImageIndexes = imageIndexes.slice(maxComposerImageCount)
    const overflowDocumentIndexes = documentIndexes.slice(
      maxComposerDocumentCount
    )
    if (
      overflowImageIndexes.length === 0 &&
      overflowDocumentIndexes.length === 0
    ) {
      return
    }

    setError(
      overflowImageIndexes.length > 0
        ? t('chat.composer.attachmentLimitError', {
            max: maxImageAttachments,
          })
        : t('chat.composer.documentLimitError', {
            max: MAX_DOCUMENT_ATTACHMENTS,
          })
    )

    const overflowAttachmentIndexes = [
      ...overflowImageIndexes,
      ...overflowDocumentIndexes,
    ].sort((a, b) => b - a)

    void Promise.all(
      overflowAttachmentIndexes.map((index) =>
        aui.composer.attachment({ index }).remove()
      )
    )
  }, [
    attachments,
    aui,
    maxComposerDocumentCount,
    maxComposerImageCount,
    maxImageAttachments,
    setError,
    t,
  ])
}

const isImageAttachment = (attachment: { type: string }): boolean =>
  attachment.type === 'image'

// Adapter errors carry stable codes as their message, which map to localized
// text (a FileReader failure would otherwise read "[object ProgressEvent]");
// other adapter errors already carry a readable message.
const getAttachmentErrorMessage = (
  t: ReturnType<typeof useTranslations<never>>,
  code: string
): string => {
  switch (code) {
    case ATTACHMENT_ERROR_CODE.readFailed:
      return t('chat.composer.attachmentReadError')
    case DOCUMENT_ERROR_CODE.tooLarge:
      return t('chat.composer.documentTooLarge', {
        max: MAX_DOCUMENT_SIZE_BYTES / 1024 / 1024,
      })
    case DOCUMENT_ERROR_CODE.noText:
      return t('chat.composer.documentNoText')
    case DOCUMENT_ERROR_CODE.pdfNoText:
      return t('chat.composer.documentPdfNoText')
    case DOCUMENT_ERROR_CODE.presentation:
      return t('chat.composer.documentPresentation')
    case DOCUMENT_ERROR_CODE.readFailed:
      return t('chat.composer.documentReadError')
    default:
      return code
  }
}

/**
 * Drag and drop swallows adapter errors, and a document that fails after it
 * started reading stays behind as an incomplete chip. Show the error and drop
 * the failed chip so it can never be sent empty.
 */
const useAttachmentErrorHandling = (setError: (msg: string | null) => void) => {
  const t = useTranslations()
  const aui = useAui()
  const supportsImages = useSupportsImageAttachments()
  const failedIndexes = useAuiState((s) =>
    s.composer.attachments
      .flatMap((attachment, index) =>
        attachment.status.type === 'incomplete' ? [index] : []
      )
      .join(',')
  )

  useAuiEvent('composer.attachmentAddError', ({ reason, message }) => {
    setError(
      reason === 'not-accepted' || reason === 'no-adapter'
        ? t(
            supportsImages
              ? 'chat.composer.attachmentTypeError'
              : 'chat.composer.documentOnlyTypeError'
          )
        : getAttachmentErrorMessage(t, message)
    )
  })

  useEffect(() => {
    if (!failedIndexes) return
    const indexes = failedIndexes.split(',').map(Number).reverse()
    void Promise.all(
      indexes.map((index) => aui.composer.attachment({ index }).remove())
    )
  }, [aui, failedIndexes])
}

const ComposerDropzone: FC<
  PropsWithChildren<{
    setError: (msg: string | null) => void
    currentCount?: number
    currentDocumentCount?: number
    maxImageAttachments: number
    allowDocumentAttachments: boolean
    className?: string
    roundedClass: string
  }>
> = ({
  setError,
  currentCount,
  currentDocumentCount,
  maxImageAttachments,
  allowDocumentAttachments,
  className,
  roundedClass,
  children,
}) => {
  useComposerAttachmentLimit({
    setError,
    currentCount,
    currentDocumentCount,
    maxImageAttachments,
  })
  useAttachmentErrorHandling(setError)
  const supportsImages = useSupportsImageAttachments()
  const attachmentsEnabled = canUseComposerAttachments({
    supportsImages,
    maxImageAttachments,
    supportsDocuments: allowDocumentAttachments,
  })

  // Document-capable runtimes accept text independently of image support.
  return (
    <ComposerPrimitive.AttachmentDropzone
      data-testid="composer-dropzone"
      disabled={!attachmentsEnabled}
      className={twMerge(
        'data-[dragging]:ring-primary/40 group relative transition-colors data-[dragging]:ring-2',
        roundedClass,
        className
      )}
    >
      {children}
      {attachmentsEnabled && (
        <ComposerDropOverlay
          roundedClass={roundedClass}
          allowDocumentAttachments={allowDocumentAttachments}
        />
      )}
    </ComposerPrimitive.AttachmentDropzone>
  )
}

const ComposerDropOverlay: FC<{
  roundedClass: string
  allowDocumentAttachments: boolean
}> = ({ roundedClass, allowDocumentAttachments }) => {
  const t = useTranslations()
  return (
    <div
      className={twMerge(
        'border-primary/60 text-primary bg-background/85 pointer-events-none absolute inset-0 z-10 hidden items-center justify-center border-2 border-dashed px-4 text-center text-sm font-medium shadow-inner backdrop-blur-sm group-data-[dragging]:flex',
        roundedClass
      )}
    >
      {t(
        allowDocumentAttachments
          ? 'chat.composer.dropFiles'
          : 'chat.composer.dropImages'
      )}
    </div>
  )
}

const ComposerImageAttachment: FC<{
  variant?: 'thread' | 'edit'
}> = ({ variant }) => {
  const imageSrc = useAuiState((s) => selectAttachmentImageSrc(s.attachment))
  const attachmentName = useAuiState((s) => selectAttachmentName(s.attachment))
  return (
    <ComposerAttachmentView
      imageSrc={imageSrc}
      attachmentName={attachmentName}
      variant={variant}
    />
  )
}

const ComposerAttachments: FC<{
  source?: 'thread' | 'edit'
  inline?: boolean
}> = ({ source = 'thread', inline = false }) => {
  const primitive = (
    <ComposerPrimitive.Attachments>
      {({ attachment }) =>
        attachment.type === 'document' ? (
          <ComposerDocumentAttachment />
        ) : (
          <ComposerImageAttachment variant={source} />
        )
      }
    </ComposerPrimitive.Attachments>
  )

  if (inline) {
    return (
      <>
        {primitive}
        <DocumentNoticeGate />
      </>
    )
  }

  return (
    <>
      <div className="flex w-full flex-wrap gap-2 py-2 empty:hidden">
        {primitive}
      </div>
      <DocumentNoticeGate />
    </>
  )
}

type AttachmentImagePart = {
  type: 'image'
  image: string
  imagePreview?: string
}

const isAttachmentImagePart = (part: unknown): part is AttachmentImagePart =>
  typeof part === 'object' &&
  part !== null &&
  'type' in part &&
  (part as { type: unknown }).type === 'image' &&
  'image' in part &&
  typeof (part as { image: unknown }).image === 'string'

type ComposerAttachmentLike = {
  name: string
  content?: readonly unknown[]
}

const selectAttachmentImageSrc = (
  attachment: ComposerAttachmentLike
): string | null => {
  const imagePart = attachment.content?.find(isAttachmentImagePart)
  return imagePart?.imagePreview ?? imagePart?.image ?? null
}

const selectAttachmentName = (attachment: ComposerAttachmentLike): string =>
  attachment.name

const selectAttachmentDocument = (
  attachment: ComposerAttachmentLike
): string | null => {
  const textPart = attachment.content?.find(
    (part): part is { type: 'text'; text: string } =>
      typeof part === 'object' &&
      part !== null &&
      (part as { type?: unknown }).type === 'text' &&
      typeof (part as { text?: unknown }).text === 'string'
  )
  return textPart?.text ?? null
}

const getVisualReviewLabel = (
  t: ReturnType<typeof useTranslations<never>>,
  status: VisualReviewStatus,
  pages: number | null
): string => {
  const count = pages ?? 2
  switch (status) {
    case 'reviewed':
      return t('chat.composer.documentVisualReviewed', { count })
    case 'too-many-pages':
      return t('chat.composer.documentVisualTooManyPages', {
        count,
        max: MAX_VISUAL_REVIEW_PAGES,
      })
    case 'no-image-support':
      return t('chat.composer.documentVisualNoImageSupport', { count })
    case 'skipped':
      return t('chat.composer.documentVisualSkipped', { count })
  }
}

const DocumentChip: FC<{
  name: string
  document?: DocumentChipInfo
  reading?: boolean
  removable?: boolean
  onPreview?: () => void
  children?: ReactNode
}> = ({
  name,
  document,
  reading = false,
  removable = false,
  onPreview,
  children,
}) => {
  const t = useTranslations()
  const format = useFormatter()
  const details = reading
    ? t('chat.composer.documentReading')
    : document
      ? [
          document.pages != null
            ? t('chat.composer.documentPages', { count: document.pages })
            : null,
          t('chat.composer.documentTokens', {
            count: format.number(document.tokenEstimate),
          }),
        ]
          .filter(Boolean)
          .join(' · ')
      : null
  const chipContent = (
    <>
      <span
        aria-hidden
        className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded"
      >
        {reading ? (
          <LoaderCircleIcon className="size-4 animate-spin motion-reduce:animate-none" />
        ) : (
          <FileTextIcon className="size-4" />
        )}
      </span>
      <span className="min-w-0">
        <span
          className="text-foreground block truncate font-medium"
          title={name}
        >
          {name}
        </span>
        {details && (
          <span className="text-muted-foreground block truncate">
            {details}
          </span>
        )}
        {document?.shortened && (
          <span
            data-cy="chat-document-shortened"
            className="block text-amber-800"
          >
            {t('chat.composer.documentShortened', {
              max: format.number(MAX_DOCUMENT_TOKENS),
            })}
          </span>
        )}
        {!reading && document?.visualReview && (
          <span
            data-cy="chat-document-visual-review"
            data-status={document.visualReview}
            className="text-muted-foreground block whitespace-normal"
          >
            {getVisualReviewLabel(t, document.visualReview, document.pages)}
          </span>
        )}
      </span>
    </>
  )

  return (
    <div
      data-cy="chat-document-attachment"
      className={twMerge(
        'bg-background relative flex max-w-64 min-w-0 items-center gap-2 rounded-lg border py-1.5 pl-2 pr-3 text-left text-xs',
        removable && 'pr-14 fine-pointer:pr-9',
        document?.shortened && 'border-amber-500/50 bg-amber-50'
      )}
    >
      {onPreview && !reading ? (
        <button
          type="button"
          data-cy="chat-document-preview-open"
          onClick={onPreview}
          aria-haspopup="dialog"
          title={t('chat.documentPreview.open', { name })}
          className="focus-visible:ring-ring flex min-w-0 items-center gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2"
        >
          {chipContent}
        </button>
      ) : (
        chipContent
      )}
      {children}
    </div>
  )
}

/**
 * A document chip that opens the document preview. `resolveOriginal` returns
 * the original file while it is still in this tab, and a release callback for
 * an object URL created just for this preview.
 */
const PreviewableDocumentChip: FC<{
  name: string
  document?: DocumentChipInfo
  reading?: boolean
  removable?: boolean
  resolveOriginal: () => {
    original: DocumentOriginal | null
    release?: () => void
  }
  children?: ReactNode
}> = ({ resolveOriginal, children, ...chipProps }) => {
  const [preview, setPreview] = useState<{
    original: DocumentOriginal | null
    release?: () => void
  } | null>(null)
  // Frees an object URL created for the preview when it closes or unmounts.
  useEffect(() => () => preview?.release?.(), [preview])

  return (
    <>
      <DocumentChip
        {...chipProps}
        onPreview={
          chipProps.document ? () => setPreview(resolveOriginal()) : undefined
        }
      >
        {children}
      </DocumentChip>
      {chipProps.document && (
        <DocumentPreviewModal
          name={chipProps.name}
          text={chipProps.document.text}
          original={preview?.original ?? null}
          isOpen={preview != null}
          onClose={() => setPreview(null)}
        />
      )}
    </>
  )
}

type ComposerAttachmentList = readonly (NonNullable<
  Parameters<typeof extractDocumentsForSending>[0]
>[number] & { id: string })[]

// Every document chip needs the projection of all composer documents. It is
// computed once per attachments array and model capability, not per chip.
const composerDocumentProjections = new WeakMap<
  object,
  { supportsImages: ImageSupport; blocks: Map<string, string> }
>()

function projectComposerDocuments(
  attachments: ComposerAttachmentList,
  supportsImages: ImageSupport
): Map<string, string> {
  const cached = composerDocumentProjections.get(attachments)
  if (cached?.supportsImages === supportsImages) return cached.blocks
  const documents = attachments
    .filter((attachment) => attachment.type === 'document')
    .slice(0, MAX_DOCUMENT_ATTACHMENTS)
  // A document still being read has no block yet and keeps its place.
  const { blocks } = applyVisualReview(
    documents.map(
      (attachment) =>
        extractDocumentsForSending([attachment])[0] ?? {
          block: '',
          pageImages: [],
        }
    ),
    { supportsImages }
  )
  const blocksById = new Map<string, string>()
  documents.forEach((attachment, index) => {
    if (blocks[index]) blocksById.set(attachment.id, blocks[index])
  })
  composerDocumentProjections.set(attachments, {
    supportsImages,
    blocks: blocksById,
  })
  return blocksById
}

const ComposerDocumentAttachment: FC = () => {
  const name = useAuiState((s) => selectAttachmentName(s.attachment))
  const reading = useAuiState((s) => s.attachment.status.type === 'running')
  const blockText = useAuiState((s) => selectAttachmentDocument(s.attachment))
  const file = useAuiState((s) => s.attachment.file)
  const supportsImages = useReadsDocumentPages()
  // The status the pages will get when the message is sent: the model may
  // have changed since the file was read, and earlier documents may already
  // use up the page budget.
  const attachmentId = useAuiState((s) => s.attachment.id)
  // The attachments array keeps its identity between stream updates, so the
  // projection below only reruns when the composer's attachments change.
  const composerAttachments = useAuiState((s) => s.composer.attachments)
  const sendBlockText = useMemo(
    () =>
      projectComposerDocuments(composerAttachments, supportsImages).get(
        attachmentId
      ) ?? null,
    [attachmentId, composerAttachments, supportsImages]
  )
  const document = useMemo(() => {
    const text = sendBlockText ?? blockText
    return text ? parseMessageDocuments(text).documents[0] : undefined
  }, [blockText, sendBlockText])

  return (
    <AttachmentPrimitive.Root className="relative">
      <PreviewableDocumentChip
        name={name}
        document={document}
        reading={reading}
        removable
        resolveOriginal={() => {
          if (!(file instanceof Blob)) return { original: null }
          const url = URL.createObjectURL(file)
          return {
            original: { url, type: file.type, size: file.size },
            release: () => URL.revokeObjectURL(url),
          }
        }}
      >
        <AttachmentPrimitive.Remove asChild>
          <AttachmentRemoveButton />
        </AttachmentPrimitive.Remove>
      </PreviewableDocumentChip>
    </AttachmentPrimitive.Root>
  )
}

const getMessageDocuments = (
  message: MessageWithCustomMetadata
): DocumentChipInfo[] => {
  const documents = message.metadata?.custom?.documentAttachments
  return Array.isArray(documents) ? documents : []
}

const AttachmentTile: FC<{
  imageSrc: string | null
  label: string
  sizeClasses: string
  children: ReactNode
}> = ({ imageSrc, label, sizeClasses, children }) => {
  const t = useTranslations()
  return (
    <>
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={label || t('chat.composer.attachmentPreviewAlt')}
          className={twMerge('rounded-lg border object-cover', sizeClasses)}
        />
      ) : (
        <div
          className={twMerge(
            'text-foreground bg-muted flex items-center justify-center rounded-lg border px-2 text-[10px]',
            sizeClasses
          )}
        >
          {label}
        </div>
      )}
      {children}
    </>
  )
}

const AttachmentRemoveButton: FC<{ onClick?: () => void }> = ({ onClick }) => {
  const t = useTranslations()
  return (
    <button
      type="button"
      data-cy="chat-attachment-remove"
      onClick={onClick}
      className="bg-background text-muted-foreground hover:text-foreground absolute right-1 top-1 inline-flex size-11 items-center justify-center rounded-full border touch-manipulation fine-pointer:size-6"
      aria-label={t('chat.composer.removeAttachment')}
    >
      ×
    </button>
  )
}

const ComposerAttachmentView: FC<{
  imageSrc: string | null
  attachmentName: string
  variant?: 'thread' | 'edit'
}> = ({ imageSrc, attachmentName, variant = 'thread' }) => {
  const { embedded } = useChatUi()

  const sizeClasses =
    variant === 'edit'
      ? 'size-16 sm:size-20'
      : twMerge('size-14', embedded ? 'max-h-20 max-w-20' : 'max-h-28 max-w-28')

  return (
    <AttachmentPrimitive.Root
      data-cy="chat-composer-attachment"
      className="relative"
    >
      <AttachmentTile
        imageSrc={imageSrc}
        label={attachmentName}
        sizeClasses={sizeClasses}
      >
        <AttachmentPrimitive.Remove asChild>
          <AttachmentRemoveButton />
        </AttachmentPrimitive.Remove>
      </AttachmentTile>
    </AttachmentPrimitive.Root>
  )
}

const ComposerAttachButton: FC<{
  setError: (msg: string | null) => void
  currentCount?: number
  currentDocumentCount?: number
  maxImageAttachments: number
  allowDocumentAttachments: boolean
  dataCy?: string
}> = ({
  setError,
  currentCount,
  currentDocumentCount,
  maxImageAttachments,
  allowDocumentAttachments,
  dataCy,
}) => {
  const t = useTranslations()
  const { embedded, compact } = useChatUi()
  const aui = useAui()
  const composerImageCount = useAuiState(
    (s) => s.composer.attachments.filter(isImageAttachment).length
  )
  const composerDocumentCount = useAuiState(
    (s) =>
      s.composer.attachments.filter(
        (attachment) => !isImageAttachment(attachment)
      ).length
  )
  const imageCount = currentCount ?? composerImageCount
  const documentCount = currentDocumentCount ?? composerDocumentCount
  const inputRef = useRef<HTMLInputElement | null>(null)
  const supportsImages = useSupportsImageAttachments()
  const canAddImages = supportsImages && imageCount < maxImageAttachments
  const canAddDocuments =
    allowDocumentAttachments && documentCount < MAX_DOCUMENT_ATTACHMENTS

  if (!canAddImages && !canAddDocuments) return null

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    // Limits are checked here, before any file is read.
    let remainingImages = canAddImages
      ? Math.max(0, maxImageAttachments - imageCount)
      : 0
    let remainingDocuments = Math.max(
      0,
      MAX_DOCUMENT_ATTACHMENTS - documentCount
    )
    let rejectedImages = 0
    let rejectedDocuments = 0
    const accepted = Array.from(files).filter((file) => {
      if (supportsImages && file.type.startsWith('image/')) {
        if (remainingImages > 0) {
          remainingImages--
          return true
        }
        rejectedImages++
        return false
      }
      if (canAddDocuments && remainingDocuments > 0) {
        remainingDocuments--
        return true
      }
      rejectedDocuments++
      return false
    })

    setError(null)

    // Adapter errors reach the banner through `useAttachmentErrorHandling`.
    for (const file of accepted) {
      try {
        await aui.composer.addAttachment(file)
      } catch {}
    }

    if (rejectedImages > 0) {
      setError(
        t('chat.composer.attachmentLimitError', { max: maxImageAttachments })
      )
    } else if (rejectedDocuments > 0) {
      setError(
        t('chat.composer.documentLimitError', { max: MAX_DOCUMENT_ATTACHMENTS })
      )
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        data-cy={dataCy ? `${dataCy}-attach-input` : 'chat-attach-input'}
        type="file"
        accept={[
          canAddImages ? imageAttachmentAdapter.accept : null,
          canAddDocuments ? documentAttachmentAdapter.accept : null,
        ]
          .filter(Boolean)
          .join(',')}
        multiple
        className="hidden"
        onChange={(event) => {
          const files = event.target.files
          void handleFiles(files)
          // reset so selecting the same file twice still triggers change
          event.target.value = ''
        }}
      />
      <button
        type="button"
        data-cy={dataCy ? `${dataCy}-attach-button` : 'chat-attach-button'}
        onClick={() => inputRef.current?.click()}
        className={twMerge(
          'text-muted-foreground hover:text-foreground inline-flex items-center justify-center rounded-md touch-manipulation',
          embedded
            ? 'size-11 fine-pointer:size-8'
            : 'size-11 fine-pointer:size-9',
          compact && 'fine-pointer:size-8'
        )}
        aria-label={t(
          allowDocumentAttachments
            ? 'chat.composer.attachFile'
            : 'chat.composer.attachImage'
        )}
      >
        <PaperclipIcon className={embedded || compact ? 'size-4' : 'size-5'} />
      </button>
    </>
  )
}

const ComposerAction: FC = () => {
  const t = useTranslations()
  const { embedded, compact } = useChatUi()
  // M6: a single persistent circular shell — both buttons always mount and
  // stack in the same slot, so there is no layout jump between send and stop.
  // `Send`/`Cancel` already self-disable via their own hooks (disabled when
  // running/empty for Send, disabled when not running for Cancel — see
  // `@assistant-ui/react`'s `createActionButton`), so `isRunning` here only
  // drives which one is *visible*; it never duplicates that disabled logic.
  const isRunning = useAuiState((s) => s.thread.isRunning)
  const sendButtonRef = useRef<HTMLButtonElement>(null)
  const cancelButtonRef = useRef<HTMLButtonElement>(null)
  // Focus bookkeeping via events, not a render-phase `document.activeElement`
  // read (which react-hooks/refs forbids): `onFocus` records which shell
  // button holds focus, and `onBlur` clears the record only when focus moved
  // to a real target — a `null` relatedTarget means the browser evicted focus
  // (the button just went `inert` below), which is exactly the case the
  // effect must still see.
  const focusedShellButtonRef = useRef<'send' | 'cancel' | null>(null)
  const handleShellFocus = (event: React.FocusEvent<HTMLButtonElement>) => {
    focusedShellButtonRef.current =
      event.currentTarget.dataset.cy === 'chat-send-button' ? 'send' : 'cancel'
  }
  const handleShellBlur = (event: React.FocusEvent<HTMLButtonElement>) => {
    if (event.relatedTarget) focusedShellButtonRef.current = null
  }

  useEffect(() => {
    const outgoing = isRunning ? 'send' : 'cancel'
    if (focusedShellButtonRef.current !== outgoing) return
    focusedShellButtonRef.current = null
    // Only rescue focus the `inert` swap actually evicted; if the user has
    // meanwhile focused something real (e.g. the composer), leave it alone.
    const active = document.activeElement
    if (active && active !== document.body) return
    const incoming = isRunning ? cancelButtonRef.current : sendButtonRef.current
    // Send stays `disabled` (self-disabled by `createActionButton`, see
    // above) while the composer is empty, which it normally is right after
    // sending — a disabled button can't take focus, so fall back to the
    // composer input rather than leaving focus stranded on <body>.
    if (incoming && !incoming.disabled) {
      incoming.focus()
      return
    }
    document
      .querySelector<HTMLTextAreaElement>('[data-cy="chat-composer-input"]')
      ?.focus()
  }, [isRunning])

  const iconSize = embedded || compact ? 'size-4' : 'size-5'
  // Shared shape/focus for both action buttons; the design-system `Button`'s
  // focus ring is lost when swapping to a plain <button> (see Send note below),
  // so restore an equivalent `focus-visible` ring here.
  const baseAction = twMerge(
    'focus-visible:ring-ring absolute inset-0 flex items-center justify-center rounded-full transition-[opacity,transform,background-color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed motion-reduce:transition-none motion-reduce:transform-none'
  )
  const crossfade = (visible: boolean) =>
    visible ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0'

  return (
    <div
      className={twMerge(
        'relative shrink-0',
        embedded
          ? 'm-1 size-11 fine-pointer:size-8'
          : 'm-2 size-11 fine-pointer:size-9',
        compact && 'm-1 fine-pointer:size-8'
      )}
    >
      <ComposerPrimitive.Send asChild>
        {/*
         * Plain button, not the design-system `Button`: the `Send asChild`
         * Slot merges a className *string*, which clobbers `Button`'s object
         * `className.root`. A raw <button> takes the class string cleanly, so
         * the `bg-primary` fill and `disabled:` (empty-composer) states apply.
         */}
        <button
          ref={sendButtonRef}
          type="button"
          data-cy="chat-send-button"
          aria-hidden={isRunning}
          inert={isRunning}
          tabIndex={isRunning ? -1 : 0}
          aria-label={t('chat.composer.send')}
          onFocus={handleShellFocus}
          onBlur={handleShellBlur}
          className={twMerge(
            baseAction,
            'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm',
            'disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none',
            crossfade(!isRunning)
          )}
        >
          <SendHorizontalIcon aria-hidden="true" className={iconSize} />
        </button>
      </ComposerPrimitive.Send>
      <ComposerPrimitive.Cancel asChild>
        <button
          ref={cancelButtonRef}
          type="button"
          data-cy="chat-cancel-button"
          aria-hidden={!isRunning}
          inert={!isRunning}
          tabIndex={isRunning ? 0 : -1}
          aria-label={t('chat.composer.stop')}
          onFocus={handleShellFocus}
          onBlur={handleShellBlur}
          className={twMerge(
            baseAction,
            'text-foreground hover:bg-accent disabled:opacity-50',
            crossfade(isRunning)
          )}
        >
          <SquareIcon
            aria-hidden="true"
            className={twMerge(iconSize, 'fill-current')}
          />
        </button>
      </ComposerPrimitive.Cancel>
    </div>
  )
}

const getMessageAttachments = (
  message: MessageWithCustomMetadata
): ImageAttachment[] => {
  const direct = message.imageAttachments
  if (Array.isArray(direct) && direct.length > 0) return direct
  const fromMeta = message.metadata?.custom?.imageAttachments
  if (Array.isArray(fromMeta) && fromMeta.length > 0) return fromMeta
  return []
}

function getEditTooltip(
  t: ReturnType<typeof useTranslations<never>>,
  hasAvailableMode: boolean,
  editDisabled: boolean
): string {
  if (!hasAvailableMode) return t('chat.composer.modeUnavailable')
  return editDisabled
    ? t('chat.message.editDisabledTooltip')
    : t('chat.message.edit')
}

const UserMessage: FC = () => {
  const message = useAuiState((s) => s.message) as MessageWithCustomMetadata
  const { embedded, compact } = useChatUi()
  const attachments = getMessageAttachments(message)
  const documents = getMessageDocuments(message)

  return (
    <MessagePrimitive.Root
      data-cy="chat-user-message"
      data-history-rail-anchor={getHistoryRailMessageAnchor(message.id)}
      tabIndex={-1}
      className={twMerge(
        'animate-in fade-in slide-in-from-bottom-2 focus-visible:ring-ring flex w-full max-w-[var(--thread-max-width)] flex-col items-end gap-y-1 py-2 duration-300 motion-reduce:animate-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-offset-0 sm:py-4',
        embedded && 'py-1 sm:py-1.5',
        compact && 'py-1 sm:py-1'
      )}
    >
      <div
        data-cy="chat-user-message-content"
        className={twMerge(
          'bg-muted text-foreground break-words rounded-2xl px-5 py-2.5',
          embedded
            ? 'max-w-[80%] px-3.5 py-1.5 text-sm leading-6'
            : 'max-w-[calc(var(--thread-max-width)*0.8)]'
        )}
      >
        {attachments.length > 0 && (
          <MessageAttachments
            attachments={attachments}
            messageId={message.id}
            hydrationSourceMessageId={message.attachmentSourceMessageId}
            className="mb-2"
          />
        )}
        {documents.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {documents.map((document, index) => (
              <PreviewableDocumentChip
                // biome-ignore lint/suspicious/noArrayIndexKey: documents have no id and keep their order
                key={index}
                name={document.name}
                document={document}
                resolveOriginal={() => ({
                  original: getDocumentOriginal(message.id, index),
                })}
              />
            ))}
          </div>
        )}
        <MessagePrimitive.Content />
      </div>

      <LearningContextCard message={message} />

      <div className="flex min-h-6 items-center">
        <UserActionBar />
      </div>
    </MessagePrimitive.Root>
  )
}

const UserActionBar: FC = () => {
  const t = useTranslations()
  const { showMessageActions, assessment } = useChatUi()
  const message = useAuiState((s) => s.message) as MessageWithCustomMetadata
  const supportsImages = useSupportsImageAttachments()
  const hasAvailableMode = useHasAvailableChatMode()

  if (!showMessageActions) return null

  const attachments = getMessageAttachments(message)
  const hasImages = hasAnyImageAttachmentData(attachments)
  const editDisabled = !hasAvailableMode || (hasImages && !supportsImages)

  return (
    <ActionBarPrimitive.Root
      hideWhenRunning
      className="text-muted-foreground flex items-center gap-1"
    >
      {!assessment && (
        <Tooltip>
          <TooltipTrigger asChild>
            {editDisabled ? (
              <button
                type="button"
                aria-disabled="true"
                className={twMerge(
                  actionBarButtonClassName,
                  'cursor-not-allowed opacity-50'
                )}
              >
                <PencilOffIcon />
                <span className="sr-only">
                  {t('chat.message.editUnavailable')}
                </span>
              </button>
            ) : (
              <ActionBarPrimitive.Edit asChild>
                <button
                  data-cy="chat-edit-message-button"
                  className={actionBarButtonClassName}
                >
                  <PencilIcon />
                  <span className="sr-only">{t('chat.message.edit')}</span>
                </button>
              </ActionBarPrimitive.Edit>
            )}
          </TooltipTrigger>
          <TooltipContent>
            {getEditTooltip(t, hasAvailableMode, editDisabled)}
          </TooltipContent>
        </Tooltip>
      )}

      <Tooltip>
        <TooltipTrigger asChild>
          <ActionBarPrimitive.Copy asChild>
            <button className={actionBarButtonClassName}>
              <AuiIf condition={(s) => s.message.isCopied}>
                <CheckIcon />
              </AuiIf>
              <AuiIf condition={(s) => !s.message.isCopied}>
                <CopyIcon />
              </AuiIf>
              <span className="sr-only">{t('chat.message.copy')}</span>
            </button>
          </ActionBarPrimitive.Copy>
        </TooltipTrigger>
        <TooltipContent>{t('chat.message.copy')}</TooltipContent>
      </Tooltip>

      <BranchPickerWrapper />
    </ActionBarPrimitive.Root>
  )
}

const EditComposer: FC<{
  maxImageAttachments: number
  allowDocumentAttachments: boolean
}> = ({ maxImageAttachments, allowDocumentAttachments }) => {
  const t = useTranslations()
  const { showMessageActions } = useChatUi()
  const message = useAuiState((s) => s.message) as MessageWithCustomMetadata
  const readsDocumentPages = useReadsDocumentPages()
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const attachments = getMessageAttachments(message)
  const documents = getMessageDocuments(message)
  const removedAttachmentKeys = useComposerStore(
    (state) =>
      state.editRemovedAttachmentKeysByMessageId[message.id] ??
      EMPTY_REMOVED_ATTACHMENT_KEYS
  )
  const addEditRemovedAttachmentKey = useComposerStore(
    (state) => state.addEditRemovedAttachmentKey
  )
  const clearEditRemovedAttachmentKeys = useComposerStore(
    (state) => state.clearEditRemovedAttachmentKeys
  )
  const pendingAttachmentCount = useAuiState(
    (s) => s.message.composer.attachments.length
  )
  const pendingImageCount = useAuiState(
    (s) => s.message.composer.attachments.filter(isImageAttachment).length
  )
  const pendingDocumentCount = pendingAttachmentCount - pendingImageCount
  const readingDocument = useAuiState((s) =>
    s.message.composer.attachments.some(
      (attachment) => attachment.status.type === 'running'
    )
  )
  const composerText = useAuiState((s) => s.message.composer.text)
  const originalText = extractMessageText(message)
  const aui = useAui()
  const hasAvailableMode = useHasAvailableChatMode()

  useEffect(() => {
    return () => {
      clearEditRemovedAttachmentKeys(message.id)
    }
  }, [clearEditRemovedAttachmentKeys, message.id])

  if (!showMessageActions) return null

  const removedAttachmentKeySet = new Set(removedAttachmentKeys)
  const attachmentEntries = attachments.map((attachment, index) => ({
    attachment,
    key: getImageAttachmentKey(attachment, index),
  }))
  const visibleAttachmentEntries = attachmentEntries.filter(
    ({ key }) => !removedAttachmentKeySet.has(key)
  )
  // Kept documents are sent again without page images, so their chips show
  // the status the edited message will get.
  const visibleDocumentEntries = documents
    .map((document, index) => ({
      document:
        document.visualReview == null
          ? document
          : {
              ...document,
              visualReview: visualReviewWithoutPages(document.visualReview, {
                supportsImages: readsDocumentPages,
              }),
            },
      key: getDocumentAttachmentKey(index),
      index,
    }))
    .filter(({ key }) => !removedAttachmentKeySet.has(key))
  const totalAttachmentCount =
    visibleAttachmentEntries.length +
    visibleDocumentEntries.length +
    pendingAttachmentCount
  const totalImageCount = visibleAttachmentEntries.length + pendingImageCount
  const totalDocumentCount =
    visibleDocumentEntries.length + pendingDocumentCount

  // require text or attachment change to enable send
  const textChanged = composerText !== originalText
  const attachmentsChanged =
    pendingAttachmentCount > 0 ||
    attachmentEntries.length !== visibleAttachmentEntries.length ||
    documents.length !== visibleDocumentEntries.length
  const canSubmit =
    hasAvailableMode &&
    !readingDocument &&
    composerText.trim().length + totalAttachmentCount > 0 &&
    (textChanged || attachmentsChanged)

  const handleSend = async () => {
    if (!canSubmit) return

    try {
      // The edit MUST go through the edit composer's own send: it is the
      // only path that submits the composer's captured `parentId` without
      // loss, so editing a thread's first message (parentId `null`) still
      // reaches the store's `onEdit` and creates a sibling branch. The
      // public `threadRuntime.append()` normalizes a `null` parentId to
      // "last message in the current path" (@assistant-ui/core
      // thread-runtime `toAppendMessage`), which made the external store
      // treat root edits as brand-new turns — the bug that kept the
      // BranchPicker permanently hidden.
      //
      // `startRun: true` because the vendor's own change gate
      // (`text !== previous || attachmentsChanged`) cannot see the *kept*
      // original attachments this app tracks outside the composer
      // (`editRemovedAttachmentKeysByMessageId`), and would silently
      // no-op a kept-attachment-only edit. `canSubmit` above is the real
      // change gate; once it passes, the run should start unconditionally.
      aui.message.composer().send({ startRun: true })
    } catch (error) {
      setAttachmentError(error instanceof Error ? error.message : String(error))
    }
  }

  return (
    <ComposerDropzone
      setError={setAttachmentError}
      currentCount={totalImageCount}
      currentDocumentCount={totalDocumentCount}
      maxImageAttachments={maxImageAttachments}
      allowDocumentAttachments={allowDocumentAttachments}
      className="my-4 w-full max-w-[var(--thread-max-width)]"
      roundedClass="rounded-2xl"
    >
      <ComposerPrimitive.Root
        data-cy="chat-edit-composer"
        className="bg-muted flex w-full flex-col gap-2 rounded-2xl border-none outline-none focus-within:outline-none focus-within:ring-0"
      >
        <ComposerPrimitive.Input
          data-cy="chat-edit-composer-input"
          autoFocus
          submitMode={getComposerSubmitMode(
            hasAvailableMode && !readingDocument
          )}
          className="text-foreground flex min-h-[2.5rem] w-full resize-none border-0 bg-transparent px-4 pt-4 outline-none focus:border-0 focus:shadow-none focus:outline-none focus:ring-0"
        />

        <AttachmentErrorBanner
          error={attachmentError}
          onDismiss={() => setAttachmentError(null)}
          className="px-4"
        />

        <div className="mx-4 mb-2 flex items-end gap-2 pb-2">
          {(visibleAttachmentEntries.length > 0 ||
            visibleDocumentEntries.length > 0 ||
            pendingAttachmentCount > 0) && (
            <div className="flex flex-wrap gap-2">
              {visibleDocumentEntries.map(({ document, key, index }) => (
                <PreviewableDocumentChip
                  key={key}
                  name={document.name}
                  document={document}
                  removable
                  resolveOriginal={() => ({
                    original: getDocumentOriginal(message.id, index),
                  })}
                >
                  <AttachmentRemoveButton
                    onClick={() => addEditRemovedAttachmentKey(message.id, key)}
                  />
                </PreviewableDocumentChip>
              ))}
              {visibleAttachmentEntries.map(({ attachment, key }) => {
                const previewSrc = getAttachmentPreviewSrc(attachment, 'edit')
                const label =
                  attachment.imageDescription?.trim() ||
                  t('chat.composer.attachmentFallbackLabel')

                return (
                  <div key={key} className="relative">
                    <AttachmentTile
                      imageSrc={previewSrc ?? null}
                      label={label}
                      sizeClasses="size-16 sm:size-20"
                    >
                      <AttachmentRemoveButton
                        onClick={() =>
                          addEditRemovedAttachmentKey(message.id, key)
                        }
                      />
                    </AttachmentTile>
                  </div>
                )
              })}
              <ComposerAttachments source="edit" inline />
            </div>
          )}
          <ComposerAttachButton
            setError={setAttachmentError}
            currentCount={totalImageCount}
            currentDocumentCount={totalDocumentCount}
            maxImageAttachments={maxImageAttachments}
            allowDocumentAttachments={allowDocumentAttachments}
            dataCy="chat-edit-composer"
          />
          <div className="ml-auto flex items-center justify-center gap-2">
            {/* Cancel keeps the design-system default (outline) variant. */}
            <Button
              data-cy="chat-edit-cancel-button"
              onClick={() => {
                clearEditRemovedAttachmentKeys(message.id)
                aui.message.composer().cancel()
              }}
              className={{ root: 'rounded-full font-semibold' }}
            >
              <Button.Label>{t('chat.composer.editCancel')}</Button.Label>
            </Button>
            {/*
             * Send is the primary action → UZH-blue fill, applied by hand: the
             * design-system `primary` prop paints `bg-primary-100`, a token this
             * app never defines. Overriding through `className.root` means every
             * class the `outline` variant sets must be answered explicitly, since
             * twMerge only drops classes in the same conflict group — hence
             * `hover:text-primary-foreground` (without it the label keeps the
             * variant's `hover:text-accent-foreground`, i.e. black on blue).
             */}
            <Button
              data-cy="chat-edit-send-button"
              onClick={() => void handleSend()}
              disabled={!canSubmit}
              className={{
                root: 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground disabled:hover:bg-primary rounded-full border-transparent font-semibold',
              }}
            >
              <Button.Label>{t('chat.composer.editSend')}</Button.Label>
            </Button>
          </div>
        </div>
      </ComposerPrimitive.Root>
    </ComposerDropzone>
  )
}

/**
 * Friendly activity chip, styled like the doc-query tool chips in
 * `tool-fallback.tsx`, shown on an assistant reply whose parent user
 * message (one hop up the active branch's `parentId` chain) attached at
 * least one image. There is no async "analyzing" state to track — the
 * image was already sent with the request — so this is a static badge,
 * not a running/done toggle like the tool chips.
 */
const ImageAnalyzedChip: FC = () => {
  const t = useTranslations()
  const message = useAuiState((s) => s.message) as MessageWithCustomMetadata
  const hasImageAttachment = useChatStore((state) => {
    const activeThread = state.threads.find(
      (thread) => thread.id === state.activeThreadId
    )
    return parentMessageHasImageAttachment(
      activeThread?.messages ?? EMPTY_MESSAGES,
      message.id
    )
  })

  if (!hasImageAttachment) return null

  return (
    <div className="mb-1">
      <span
        data-cy="chat-image-analyzed"
        className="text-muted-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
      >
        <ImageIcon className="size-3" aria-hidden />
        {t('chat.tools.imageAnalyzed')}
      </span>
    </div>
  )
}

// A failed assistant turn (mid-stream provider error, or a stream that never
// produced any content at all) leaves the message in
// status: {type: "incomplete", reason: "error"}. MessagePrimitive.Error only
// renders its children for that exact state, so this note stays invisible
// for every other message. Deliberately minimal: a muted inline note, no
// retry button (the composer already accepts a new message) and no toast.
// The raw SDK error text is not shown here — it can contain internal details
// (e.g. a JSON parse error) that are not meant for end users.
const AssistantMessageError: FC = () => (
  <MessagePrimitive.Error>
    <ErrorPrimitive.Root
      data-cy="chat-assistant-message-error"
      className="mt-1.5 inline-flex items-center rounded-md bg-red-50 px-2 py-1 text-xs text-red-600"
    >
      <ErrorPrimitive.Message>
        Something went wrong. Please try again.
      </ErrorPrimitive.Message>
    </ErrorPrimitive.Root>
  </MessagePrimitive.Error>
)

const AssistantMessage: FC<{
  chatbotAvatar: string
  chatbotFallbackIcon?: ComponentType<{ className?: string }>
}> = ({ chatbotAvatar: explicitAvatar, chatbotFallbackIcon }) => {
  const contextAvatar = useContext(ChatbotAvatarContext)
  const chatbotAvatar = explicitAvatar || contextAvatar
  const { embedded, compact } = useChatUi()
  const messageId = useAuiState((s) => s.message.id)
  // True only for the synthetic empty assistant message the runtime injects
  // while a response is pending (before the first streamed part arrives).
  const isPendingEmpty = useAuiState(
    (s) =>
      s.message.role === 'assistant' &&
      s.message.status?.type === 'running' &&
      s.message.content.length === 0
  )
  // Keep source cards out of layout for the complete run, even after tool
  // results and the first answer chunks arrive. The viewport can then follow
  // the growing answer instead of jumping over it to a large source grid.
  // Terminal tool-only turns still show their completed sources.
  const showSources = useAuiState((s) => {
    const status = s.message.status?.type
    return status !== 'running' && status !== 'requires-action'
  })
  // Computed once here (not inside SourcesSection/MarkdownText) and shared
  // via context, so the sources grid and the inline `[n]` citation chips
  // read the same normalized list instead of each re-parsing the tool JSON.
  const messageSources = useMessageSources()

  return (
    <MessagePrimitive.Root
      data-cy="chat-assistant-message"
      data-history-rail-anchor={getHistoryRailMessageAnchor(messageId)}
      tabIndex={-1}
      className={twMerge(
        'animate-in fade-in slide-in-from-bottom-2 focus-visible:ring-ring relative grid w-full max-w-[var(--thread-max-width)] grid-rows-[auto_1fr] py-2 duration-300 motion-reduce:animate-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-offset-0 sm:py-4',
        embedded
          ? 'grid-cols-[auto_1fr] gap-x-2 py-1 sm:py-1.5'
          : 'grid-cols-[auto_auto_1fr]',
        compact && 'py-1 sm:py-1'
      )}
    >
      {embedded ? (
        // Compact fallback-capable avatar for the embedded widget (the manage
        // assistant has no avatar asset and renders its icon instead).
        <div className="col-start-1 row-span-2 row-start-1 mt-2 flex items-start">
          <ChatbotAvatar
            avatar={chatbotAvatar}
            fallbackIcon={chatbotFallbackIcon}
            className="text-uzh-blue size-7 border border-gray-200 bg-white"
            iconClassName="size-3.5"
          />
        </div>
      ) : (
        // Same avatar component as the welcome screen and the embedded
        // widget, so a chatbot without its own avatar shows the bot icon
        // instead of a generic person silhouette.
        <div className="col-start-1 row-span-2 row-start-1 mr-2 mt-2 flex items-start sm:mr-3 sm:mt-2.5">
          <ChatbotAvatar
            avatar={chatbotAvatar}
            fallbackIcon={chatbotFallbackIcon}
            className="text-uzh-blue ring-border size-6 bg-white ring-1 sm:size-8"
            iconClassName="size-3.5 sm:size-4"
          />
        </div>
      )}
      <div
        data-cy="chat-assistant-message-content"
        className={twMerge(
          'text-foreground row-start-1 my-1.5 break-words leading-7',
          embedded
            ? 'col-start-2 my-0.5 max-w-full text-sm leading-6'
            : 'col-span-2 col-start-2 max-w-[calc(var(--thread-max-width)*0.8)] has-[[data-explanation-card]]:max-w-none has-[[data-feedback-card]]:max-w-none'
        )}
      >
        {isPendingEmpty && <ThinkingDots />}
        <ImageAnalyzedChip />
        <MessageSourcesProvider
          key={messageSources.messageId}
          value={messageSources}
        >
          <AssistantMessageParts />
          {showSources && <SourcesSection />}
          {showSources && <CourseImagesSection />}
        </MessageSourcesProvider>
        <MessageMetadata includeCredits />
        <AssistantMessageError />
      </div>

      <AssistantActionBar embedded={embedded} />
    </MessagePrimitive.Root>
  )
}

const AssistantActionBar: FC<{ embedded?: boolean }> = ({ embedded }) => {
  const t = useTranslations()
  const { showMessageActions, assessment } = useChatUi()
  const message = useAuiState((s) => s.message) as MessageWithCustomMetadata
  const hasAvailableMode = useHasAvailableChatMode()
  if (!showMessageActions) return null
  // Failed and stopped-without-text callouts carry their own retry action,
  // and an incomplete turn has no answer to rate.
  const hideAnswerActions =
    hasChatError(message) || isStoppedWithoutText(message)

  return (
    <div
      className={twMerge(
        'row-start-2 min-h-11 fine-pointer:min-h-8 fine-pointer:group-data-[compact=true]/thread:min-h-7',
        embedded ? 'col-start-2' : 'col-start-3'
      )}
    >
      <ActionBarPrimitive.Root
        hideWhenRunning
        className="text-muted-foreground -ml-1 flex gap-1"
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <ActionBarPrimitive.Copy asChild>
              <button
                data-cy="chat-copy-message-button"
                className={actionBarButtonClassName}
              >
                <AuiIf condition={(s) => s.message.isCopied}>
                  <CheckIcon />
                </AuiIf>
                <AuiIf condition={(s) => !s.message.isCopied}>
                  <CopyIcon />
                </AuiIf>
                <span className="sr-only">{t('chat.message.copy')}</span>
              </button>
            </ActionBarPrimitive.Copy>
          </TooltipTrigger>
          <TooltipContent>{t('chat.message.copy')}</TooltipContent>
        </Tooltip>
        <AuiIf
          condition={(s) =>
            s.thread.capabilities.speech && s.message.speech == null
          }
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <ActionBarPrimitive.Speak asChild>
                <button
                  data-cy="chat-read-aloud-button"
                  aria-pressed={false}
                  className={actionBarButtonClassName}
                >
                  <Volume2Icon />
                  <span className="sr-only">{t('chat.message.readAloud')}</span>
                </button>
              </ActionBarPrimitive.Speak>
            </TooltipTrigger>
            <TooltipContent>{t('chat.message.readAloud')}</TooltipContent>
          </Tooltip>
        </AuiIf>
        <AuiIf condition={(s) => s.message.speech != null}>
          <Tooltip>
            <TooltipTrigger asChild>
              <ActionBarPrimitive.StopSpeaking asChild>
                <button
                  data-cy="chat-stop-read-aloud-button"
                  aria-pressed={true}
                  className={actionBarButtonClassName}
                >
                  <SquareIcon />
                  <span className="sr-only">
                    {t('chat.message.stopReadAloud')}
                  </span>
                </button>
              </ActionBarPrimitive.StopSpeaking>
            </TooltipTrigger>
            <TooltipContent>{t('chat.message.stopReadAloud')}</TooltipContent>
          </Tooltip>
        </AuiIf>
        {!hideAnswerActions && hasAvailableMode && !assessment && (
          <Tooltip>
            <TooltipTrigger asChild>
              <ActionBarPrimitive.Reload asChild>
                <button
                  data-cy="chat-reload-message-button"
                  className={actionBarButtonClassName}
                >
                  <RefreshCwIcon />
                  <span className="sr-only">{t('chat.message.retry')}</span>
                </button>
              </ActionBarPrimitive.Reload>
            </TooltipTrigger>
            <TooltipContent>{t('chat.message.retry')}</TooltipContent>
          </Tooltip>
        )}

        {/* Exam answers get no ratings: same controls for all. */}
        {!hideAnswerActions && !assessment && <MessageRatingButtons />}

        <BranchPickerWrapper />
      </ActionBarPrimitive.Root>
    </div>
  )
}

const MessageRatingButtons: FC = () => {
  const t = useTranslations()
  const message = useAuiState((s) => s.message)
  const { chatbotId } = useParams<{ chatbotId: string }>()
  const rateMessage = useChatStore((state) => state.rateMessage)
  const submittedRating = useChatStore((state) => {
    const activeThread = state.threads.find(
      (thread) => thread.id === state.activeThreadId
    )
    return (
      activeThread?.messages.find((candidate) => candidate.id === message.id)
        ?.rating ?? null
    )
  })
  const ratingFailed = useChatStore(
    (state) => state.ratingErrors[message.id] === true
  )

  if (!chatbotId) return null

  const options = [
    {
      value: 'UP' as const,
      Icon: ThumbsUpIcon,
      label: t('chat.message.rateUp'),
    },
    {
      value: 'DOWN' as const,
      Icon: ThumbsDownIcon,
      label: t('chat.message.rateDown'),
    },
  ]

  return (
    <>
      {options.map(({ value, Icon, label }) => {
        const isActive = submittedRating === value
        return (
          <Tooltip key={value}>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-cy={`chat-rate-${value.toLowerCase()}-button`}
                aria-pressed={isActive}
                onClick={() => {
                  void rateMessage(
                    chatbotId,
                    message.id,
                    isActive ? null : value
                  )
                }}
                className={twMerge(
                  actionBarButtonClassName,
                  isActive && 'text-primary'
                )}
              >
                {/* The cast icon is filled, not merely recoloured: primary
                    against muted-foreground is only ~2.4:1 (~2.0:1 in dark
                    mode), so colour alone would leave the active vote
                    indistinguishable under WCAG 1.4.1/1.4.11. */}
                <Icon className={isActive ? 'fill-current' : undefined} />
                <span className="sr-only">{label}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        )
      })}
      {/* The optimistic vote is rolled back on a rejected POST; without this
          the icon just snaps back, which reads as a mis-click rather than a
          failure. Mounted on failure only — insertion is what makes an alert
          announce. */}
      {ratingFailed && (
        <span
          data-cy="chat-rating-error"
          role="alert"
          className="text-destructive self-center text-xs"
        >
          {t('chat.message.ratingError')}
        </span>
      )}
    </>
  )
}

const BranchPickerWrapper: FC = () => {
  const message = useAuiState((s) => s.message)
  const { assessment } = useChatUi()
  if (assessment) return null
  return <BranchPicker messageId={message.id} />
}
