import {
  ActionBarPrimitive,
  groupPartByType,
  MessagePrimitive,
  type ReasoningMessagePartProps,
  useAuiState,
} from '@assistant-ui/react'
import { Markdown } from '@klicker-uzh/markdown'
import {
  AlertCircleIcon,
  BrainIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleStopIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  type FC,
  type PropsWithChildren,
  type ReactNode,
  useState,
} from 'react'
import { twMerge } from 'tailwind-merge'

import {
  MarkdownText,
  normalizeCustomMathTags,
} from '@/src/components/markdown-text'
import { formatReasoningEffort } from '@/src/lib/config/reasoning'
import {
  getPersonalElementToolPresentation,
  isInternalChatTool,
  resolveDisclosureOpen,
} from './message-parts-state'
import {
  CandidateCards,
  SavedRevisionCard,
} from './personal-elements/CandidateCards'
import { PlanCard } from './personal-elements/PlanCard'
import { SHOW_EXPLANATION_TOOL_NAME } from '@/src/lib/explanations'
import { SHOW_FEEDBACK_TOOL_NAME } from '@/src/lib/feedback'
import { isRejectedExplanation } from './explanation-card'
import { isRejectedFeedback } from './feedback-card'
import { useChatUi } from './chat-ui-context'
import { useHasAvailableChatMode } from './mode-options-context'
import { ResponseExampleCaptureAction } from './response-example-capture-action'
import { ToolFallback } from './tool-fallback'

type MessageWithCustomMetadata = {
  metadata?: {
    custom?: Record<string, unknown> | null
  } | null
}

const GroupedDisclosure: FC<
  PropsWithChildren<{
    active: boolean
    autoOpen?: boolean
    contentClassName: string
    dataCy: string
    icon?: ReactNode
    label: string
  }>
> = ({
  active,
  autoOpen = false,
  children,
  contentClassName,
  dataCy,
  icon,
  label,
}) => {
  const [manualOpen, setManualOpen] = useState<boolean | null>(null)
  const isOpen = resolveDisclosureOpen(manualOpen, autoOpen, active)

  return (
    <div>
      <button
        type="button"
        data-cy={dataCy}
        aria-expanded={isOpen}
        onClick={() => setManualOpen(!isOpen)}
        className="text-muted-foreground hover:text-foreground inline-flex min-h-6 items-center gap-1 rounded-full px-2 text-xs transition-colors touch-manipulation [@media(pointer:coarse)]:min-h-11"
      >
        {isOpen ? (
          <ChevronDownIcon className="size-3" />
        ) : (
          <ChevronRightIcon className="size-3" />
        )}
        <span
          className="inline-flex size-3 shrink-0 items-center justify-center"
          aria-hidden
        >
          {active ? (
            <LoaderCircleIcon className="text-primary size-3 animate-spin" />
          ) : (
            icon
          )}
        </span>
        {label}
      </button>
      {isOpen ? <div className={contentClassName}>{children}</div> : null}
    </div>
  )
}

const ReasoningPart: FC<ReasoningMessagePartProps> = ({ text }) => {
  const normalizedText = text?.replace(
    /([^\n])(\*\*[^*\n]+\*\*\n)/g,
    '$1\n\n$2'
  )

  if (!normalizedText || normalizedText.trim().length === 0) {
    return null
  }

  return (
    <Markdown
      content={normalizeCustomMathTags(normalizedText)}
      singleDollarTextMath
    />
  )
}

const ReasoningGroup: FC<
  PropsWithChildren<{
    active: boolean
  }>
> = ({ active, children }) => {
  const t = useTranslations()
  const message = useAuiState((s) => s.message) as MessageWithCustomMetadata
  const reasoningEffort = message.metadata?.custom?.reasoningEffort
  const effortLabel =
    typeof reasoningEffort === 'string'
      ? ` (${formatReasoningEffort(t, reasoningEffort)})`
      : ''

  return (
    <GroupedDisclosure
      active={active}
      autoOpen
      dataCy="chat-reasoning-toggle"
      icon={<BrainIcon className="size-3" aria-hidden />}
      label={`${t('chat.message.reasoningToggle')}${effortLabel}`}
      contentClassName="text-muted-foreground border-border mb-2 border-l-2 pl-3 text-sm"
    >
      {children}
    </GroupedDisclosure>
  )
}

const ToolGroup: FC<
  PropsWithChildren<{
    active: boolean
    count: number
  }>
> = ({ active, children, count }) => {
  const t = useTranslations()

  return (
    <GroupedDisclosure
      active={active}
      dataCy="chat-tool-group-toggle"
      label={t('chat.message.toolCallsGroupLabel', { count })}
      contentClassName="border-border mt-1 border-l-2 pl-3"
    >
      {children}
    </GroupedDisclosure>
  )
}

type ChatErrorPartData = {
  errorLabel?: string
  message?: string
}

/**
 * Visually distinct callout for a stream/send failure (`useChatResponse.ts`
 * pushes it as a `data`/`chat-error` content part instead of markdown text,
 * so it can't be confused with model output). Reuses the failed-tool-chip
 * treatment (`bg-destructive/10 text-foreground`) from `tool-fallback.tsx`.
 */
const ChatErrorPart: FC<{ data: ChatErrorPartData }> = ({ data }) => {
  const t = useTranslations()
  const hasAvailableMode = useHasAvailableChatMode()
  // The exam conversation has no regeneration; the student retypes instead.
  const { assessment } = useChatUi()

  return (
    <div
      data-cy="chat-message-error"
      role="alert"
      className="bg-destructive/10 text-foreground mt-2 flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-sm"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertCircleIcon
          className="text-destructive mt-0.5 size-4 shrink-0"
          aria-hidden
        />
        <p>
          <span className="font-medium">
            {data.errorLabel ?? t('chat.response.errorLabel')}
          </span>
          {`: ${data.message ?? t('chat.response.genericError')}`}
        </p>
      </div>
      {hasAvailableMode && !assessment && (
        <ActionBarPrimitive.Reload asChild>
          <button
            type="button"
            data-cy="chat-retry-message-button"
            className="hover:bg-destructive/15 focus-visible:ring-ring inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 font-medium touch-manipulation focus-visible:outline-none focus-visible:ring-1 fine-pointer:min-h-8"
          >
            <RefreshCwIcon className="size-4" aria-hidden />
            {t('chat.message.retry')}
          </button>
        </ActionBarPrimitive.Reload>
      )}
    </div>
  )
}

type ChatStoppedPartData = {
  by?: string
}

/**
 * Callout for a turn that ended before the answer finished (persisted as a
 * `data`/`chat-stopped` marker part). The server stores the same marker for
 * a deliberate stop and for a dropped connection, because both reach it as
 * an aborted request. Only the client that pressed stop knows it was
 * deliberate and says so with `by: 'participant'` on its local marker; that
 * case keeps the neutral treatment, since stopping is a normal action. A
 * marker without it (any reloaded turn) has an unknown cause and is shown as
 * an interruption, which in the exam chat is a failure the student has to
 * see: there the turn cannot be regenerated, so the notice says to send the
 * message again. All strings come from the client's translations.
 */
export const ChatStoppedPart: FC<{ data?: ChatStoppedPartData }> = ({
  data,
}) => {
  const t = useTranslations()
  const hasAvailableMode = useHasAvailableChatMode()
  // The exam conversation has no regeneration; the student retypes instead.
  const { assessment } = useChatUi()
  const stoppedByParticipant = data?.by === 'participant'
  const shownAsFailure = assessment && !stoppedByParticipant

  return (
    <div
      data-cy={
        stoppedByParticipant
          ? 'chat-message-stopped'
          : 'chat-message-interrupted'
      }
      role={shownAsFailure ? 'alert' : undefined}
      className={twMerge(
        'mt-2 flex flex-wrap items-center gap-2 rounded-md px-3 py-2 text-sm',
        shownAsFailure
          ? 'bg-destructive/10 text-foreground'
          : 'bg-muted text-muted-foreground'
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {stoppedByParticipant ? (
          <CircleStopIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        ) : (
          <AlertCircleIcon
            className={twMerge(
              'mt-0.5 size-4 shrink-0',
              shownAsFailure && 'text-destructive'
            )}
            aria-hidden
          />
        )}
        <p>
          {stoppedByParticipant
            ? t('chat.message.stoppedNotice')
            : assessment
              ? t('chat.message.interruptedNoticeAssessment')
              : t('chat.message.interruptedNotice')}
        </p>
      </div>
      {hasAvailableMode && !assessment && (
        <ActionBarPrimitive.Reload asChild>
          <button
            type="button"
            data-cy="chat-retry-stopped-button"
            className="hover:bg-accent hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 font-medium touch-manipulation focus-visible:outline-none focus-visible:ring-1 fine-pointer:min-h-8"
          >
            <RefreshCwIcon className="size-4" aria-hidden />
            {t('chat.message.retry')}
          </button>
        </ActionBarPrimitive.Reload>
      )}
    </div>
  )
}

const groupByType = groupPartByType({
  reasoning: ['group-reasoning'],
  'tool-call': ['group-tool'],
})

// An interactive explanation or a feedback card is the answer itself, so it
// stays visible instead of collapsing into the tool-call group. A rejected
// explanation or feedback draft is only a trace of an attempt and joins the
// group.
// Personal card tools are interactive results, and the internal response
// selector renders nothing, so neither joins the group.
const groupAssistantParts: typeof groupByType = (part, context) =>
  part.type === 'tool-call' &&
  (isInternalChatTool(part.toolName) ||
    getPersonalElementToolPresentation(part.toolName) !== null ||
    (part.toolName === SHOW_EXPLANATION_TOOL_NAME &&
      !isRejectedExplanation(part.result, part.isError)) ||
    (part.toolName === SHOW_FEEDBACK_TOOL_NAME &&
      !isRejectedFeedback(part.result, part.isError)))
    ? []
    : groupByType(part, context)

export const AssistantMessageParts: FC = () => {
  const message = useAuiState((s) => s.message)
  const hasGeneratedCards = message.content.some(
    (part) =>
      part.type === 'tool-call' &&
      getPersonalElementToolPresentation(part.toolName) ===
        'generated-candidates'
  )

  return (
    <MessagePrimitive.GroupedParts
      indicator="never"
      groupBy={groupAssistantParts}
    >
      {({ part, children }) => {
        switch (part.type) {
          case 'group-reasoning':
            return (
              <div className="focus-visible:ring-ring rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
                <ReasoningGroup active={part.status.type === 'running'}>
                  {children}
                </ReasoningGroup>
              </div>
            )
          case 'group-tool':
            return part.indices.length <= 1 ? (
              children
            ) : (
              <ToolGroup
                active={part.status.type === 'running'}
                count={part.indices.length}
              >
                {children}
              </ToolGroup>
            )
          case 'text':
            return hasGeneratedCards ? null : <MarkdownText />
          case 'reasoning':
            return <ReasoningPart {...part} />
          case 'tool-call': {
            if (isInternalChatTool(part.toolName)) return null
            const personalElementPresentation =
              getPersonalElementToolPresentation(part.toolName)
            return (
              <div className="focus-visible:ring-ring rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
                {personalElementPresentation === 'plan' ? (
                  <PlanCard part={part} />
                ) : personalElementPresentation === 'generated-candidates' ? (
                  <CandidateCards part={part} />
                ) : personalElementPresentation === 'saved-revision' ? (
                  <SavedRevisionCard part={part} />
                ) : (
                  (part.toolUI ?? <ToolFallback {...part} />)
                )}
              </div>
            )
          }
          case 'data':
            return part.name === 'response-example-receipt' ? (
              <div className="focus-visible:ring-ring rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
                <ResponseExampleCaptureAction data={part.data} />
              </div>
            ) : part.name === 'chat-error' ? (
              <div className="focus-visible:ring-ring rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
                <ChatErrorPart data={part.data as ChatErrorPartData} />
              </div>
            ) : part.name === 'chat-stopped' ? (
              <div className="focus-visible:ring-ring rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
                <ChatStoppedPart data={part.data as ChatStoppedPartData} />
              </div>
            ) : null
          default:
            return null
        }
      }}
    </MessagePrimitive.GroupedParts>
  )
}
