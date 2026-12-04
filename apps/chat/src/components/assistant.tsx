'use client'

import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@uzh-bf/design-system'
import { Plus } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import { RuntimeProvider } from '../app/RuntimeProvider'
import { useChatGuestTokenBootstrap } from '../hooks/useChatGuestTokenBootstrap'
import { useEmbedded } from '../hooks/useEmbedded'
import { useEmbeddedChatContext } from '../hooks/useEmbeddedChatContext'
import { usePwaEmbedTokenBootstrap } from '../hooks/usePwaEmbedTokenBootstrap'
import { authedFetch } from '../lib/client/authedFetch'
import type { ChatModeOptions } from '../lib/config/modes'
import type { ChatDataUseState } from '../lib/dataUse'
import { getKlickerChatContextLabel } from '../services/chatContext'
import { useChatContextStore } from '../stores/chatContextStore'
import { useChatStore } from '../stores/chatStore'
import { AppSidebar } from './app-sidebar'
import { ChatUiProvider, useChatUi } from './chat-ui-context'
import { MobileCreditsBar } from './credits-footer'
import { DisclaimerModal } from './disclaimer-modal'
import { EmbeddedToolbar } from './embedded-settings'
import { HandoffPrefill } from './handoff-prefill'
import { ChatGraphModeSwitch } from './knowledge-graph/ChatGraphModeSwitch'
import { ModeSwitcher } from './mode-switcher'
import { OpenInNewTabButton } from './open-in-new-tab-button'
import {
  ParticipantDataUseGate,
  ParticipantDataUseSettings,
} from './ParticipantDataUse'
import { TutorPersonalizationOffer } from './tutor-personalization'
import { Thread } from './thread'
import { toolbarIconButtonClassName } from './ui/toolbar-icon-button'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'
import {
  ChatWorkspaceProvider,
  useChatWorkspace,
} from './workspace/chat-workspace-context'
import { ChatWorkspaceLayout } from './workspace/chat-workspace-layout'

interface ChatbotDisclaimer {
  id: string
  name: string
  title: string
  introText?: string
  mediaUrl?: string
  mediaType?: 'video' | 'image'
}

interface DisclaimerStatus {
  required: boolean
  accepted: boolean
  disclaimerId?: string
  acceptedAt?: string
  declined?: boolean
}

interface AssistantProps {
  readonly chatbot: { id: string; name: string; avatar?: string }
  readonly initialModeOptions: ChatModeOptions
  readonly initialModeOptionsAreFallback?: boolean
  readonly knowledgeGraphVisible: boolean
  /**
   * Resolved on the server so the gate can render before any chat request is
   * attempted; the same state is enforced again by every attributed route.
   */
  readonly dataUseState: ChatDataUseState
  readonly isGuest: boolean
  readonly pwaUrl: string
  readonly assessment?: boolean
}

interface ParticipationRequiredProps {
  readonly embedded: boolean
  readonly pwaUrl: string
  readonly message: string | null
}

interface DisclaimerDeclinedProps {
  readonly embedded: boolean
  readonly assessment: boolean
  readonly disclaimer: ChatbotDisclaimer | null
  readonly showDisclaimerModal: boolean
  readonly actionError: boolean
  readonly onShowDisclaimer: () => void
  readonly onAccept: () => Promise<void>
  readonly onDecline: () => Promise<void>
}

export function Assistant({
  chatbot,
  initialModeOptions,
  initialModeOptionsAreFallback = false,
  knowledgeGraphVisible,
  dataUseState,
  isGuest,
  pwaUrl,
  assessment = false,
}: AssistantProps) {
  // Stuff `?_t=<token>` (CHIPS-unsupported-browser fallback) into
  // sessionStorage and strip it from the URL on first render.
  useChatGuestTokenBootstrap()

  const t = useTranslations()
  usePwaEmbedTokenBootstrap()
  const embedded = useEmbedded()
  const participationRequired = useChatStore(
    (state) => state.participationRequired
  )
  const participationMessage = useChatStore(
    (state) => state.participationMessage
  )
  const {
    disclaimer,
    disclaimerStatus,
    showDisclaimerModal,
    isLoading,
    disclaimerActionError,
    setShowDisclaimerModal,
    handleAcceptDisclaimer,
    handleDeclineDisclaimer,
  } = useDisclaimerGate(
    chatbot.id,
    participationRequired,
    dataUseState.complete
  )

  if (participationRequired) {
    return (
      <ParticipationRequired
        embedded={embedded}
        pwaUrl={pwaUrl}
        message={
          participationMessage ??
          t('chat.assistant.participationRequiredDefaultMessage')
        }
      />
    )
  }

  if (!dataUseState.complete) {
    return (
      <ParticipantDataUseGate
        chatbotId={chatbot.id}
        assessment={assessment}
        isGuest={isGuest}
        pwaUrl={pwaUrl}
        state={dataUseState}
      />
    )
  }

  // Show loading state while fetching disclaimer information
  if (isLoading) {
    return <ChatLoading embedded={embedded} />
  }

  // Show blocked message if disclaimer was declined
  if (disclaimerStatus?.required && disclaimerStatus?.declined) {
    return (
      <DisclaimerDeclined
        embedded={embedded}
        assessment={assessment}
        disclaimer={disclaimer}
        showDisclaimerModal={showDisclaimerModal}
        actionError={disclaimerActionError}
        onShowDisclaimer={() => setShowDisclaimerModal(true)}
        onAccept={handleAcceptDisclaimer}
        onDecline={handleDeclineDisclaimer}
      />
    )
  }

  return (
    <>
      <ChatUiProvider assessment={assessment}>
        <RuntimeProvider
          chatbotId={chatbot.id}
          initialModeOptions={initialModeOptions}
        >
          <HandoffPrefill />
          <ChatWorkspaceProvider
            chatbotId={chatbot.id}
            graphEnabled={knowledgeGraphVisible}
          >
            <AssistantLayout
              chatbot={chatbot}
              initialModeOptions={initialModeOptions}
              initialModeOptionsAreFallback={initialModeOptionsAreFallback}
              knowledgeGraphVisible={knowledgeGraphVisible}
            />
          </ChatWorkspaceProvider>
        </RuntimeProvider>
      </ChatUiProvider>

      {/* Disclaimer Modal */}
      {disclaimer && (
        <DisclaimerModal
          disclaimer={disclaimer}
          isOpen={showDisclaimerModal}
          assessment={assessment}
          onAccept={handleAcceptDisclaimer}
          onDecline={handleDeclineDisclaimer}
          errorMessage={
            disclaimerActionError ? t('chat.disclaimer.actionError') : null
          }
        />
      )}
    </>
  )
}

function useDisclaimerGate(
  chatbotId: string,
  participationRequired: boolean,
  dataUseComplete: boolean
) {
  const [disclaimer, setDisclaimer] = useState<ChatbotDisclaimer | null>(null)
  const [disclaimerStatus, setDisclaimerStatus] =
    useState<DisclaimerStatus | null>(null)
  const [showDisclaimerModal, setShowDisclaimerModal] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [disclaimerActionError, setDisclaimerActionError] = useState(false)

  useEffect(() => {
    const fetchDisclaimerInfo = async () => {
      try {
        const response = await authedFetch(
          `/api/chatbots/${chatbotId}/disclaimer`
        )
        if (response.ok) {
          const data = await response.json()
          setDisclaimer(data.disclaimer)
          setDisclaimerStatus(data.status)

          if (
            data.status.required &&
            !data.status.accepted &&
            !data.status.declined
          ) {
            setShowDisclaimerModal(true)
          }
        } else {
          console.error('Failed to fetch disclaimer information')
        }
      } catch (error) {
        console.error('Error fetching disclaimer information:', error)
      } finally {
        setIsLoading(false)
      }
    }

    // Both blocking steps keep the gate from fetching: the disclaimer route
    // denies an account that has not completed the data-use disclosure, so the
    // request could only fail until the completion step is behind us.
    if (participationRequired || !dataUseComplete) {
      setIsLoading(true)
      return
    }

    setIsLoading(true)
    void fetchDisclaimerInfo()
  }, [chatbotId, participationRequired, dataUseComplete])

  const handleAcceptDisclaimer = async () => {
    if (!disclaimer) return

    setDisclaimerActionError(false)

    try {
      const response = await authedFetch(
        `/api/chatbots/${chatbotId}/disclaimer`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'accept',
            disclaimerId: disclaimer.id,
          }),
        }
      )

      if (response.ok) {
        setDisclaimerStatus((prev) => ({
          ...(prev ?? {}),
          required: prev?.required ?? true,
          accepted: true,
          declined: false,
          disclaimerId: disclaimer.id,
          acceptedAt: new Date().toISOString(),
        }))
        setShowDisclaimerModal(false)
      } else {
        console.error('Failed to accept disclaimer')
        setDisclaimerActionError(true)
      }
    } catch (error) {
      console.error('Error accepting disclaimer:', error)
      setDisclaimerActionError(true)
    }
  }

  const handleDeclineDisclaimer = async () => {
    setDisclaimerActionError(false)

    try {
      const response = await authedFetch(
        `/api/chatbots/${chatbotId}/disclaimer`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'decline',
          }),
        }
      )

      if (response.ok) {
        setDisclaimerStatus((prev) => ({
          ...(prev ?? {}),
          required: prev?.required ?? true,
          accepted: false,
          declined: true,
          acceptedAt: undefined,
        }))
        setShowDisclaimerModal(false)
      } else {
        console.error('Failed to decline disclaimer')
        setDisclaimerActionError(true)
      }
    } catch (error) {
      console.error('Error declining disclaimer:', error)
      setDisclaimerActionError(true)
    }
  }

  return {
    disclaimer,
    disclaimerStatus,
    showDisclaimerModal,
    isLoading,
    disclaimerActionError,
    setShowDisclaimerModal,
    handleAcceptDisclaimer,
    handleDeclineDisclaimer,
  }
}

function ParticipationRequired({
  embedded,
  message,
  pwaUrl,
}: ParticipationRequiredProps) {
  const t = useTranslations()

  return (
    <main
      id="main-content"
      tabIndex={-1}
      data-cy="chat-participation-required"
      className={twMerge(
        'bg-muted flex w-full items-center justify-center px-4',
        embedded ? 'h-full p-4' : 'min-h-screen'
      )}
    >
      <div
        className={twMerge(
          'bg-card w-full rounded-lg border text-center shadow-sm',
          embedded ? 'max-w-sm p-4' : 'max-w-lg p-8'
        )}
      >
        <h1
          className={twMerge(
            'text-foreground font-semibold',
            embedded ? 'text-lg' : 'text-2xl'
          )}
        >
          {t('chat.assistant.participationRequiredTitle')}
        </h1>
        <p
          className={twMerge(
            'text-muted-foreground',
            embedded ? 'mt-2 text-sm' : 'mt-4 text-base'
          )}
        >
          {message}
        </p>
        {!embedded && (
          <Link
            href={pwaUrl}
            className="bg-primary hover:bg-primary/90 focus-visible:outline-primary/40 mt-8 inline-flex w-full items-center justify-center rounded-md px-4 py-2 text-base font-semibold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            prefetch={false}
          >
            {t('chat.assistant.openKlickerUzh')}
          </Link>
        )}
      </div>
    </main>
  )
}

function ChatLoading({ embedded }: { readonly embedded: boolean }) {
  const t = useTranslations()

  return (
    <main
      id="main-content"
      tabIndex={-1}
      data-cy="chat-loading"
      className={twMerge(
        'bg-muted flex items-center justify-center px-4',
        embedded ? 'h-full' : 'min-h-screen'
      )}
    >
      <output
        aria-live="polite"
        className={twMerge(
          'bg-card flex w-full items-center gap-4 rounded-xl border p-6 shadow-sm',
          embedded ? 'max-w-xs p-4' : 'max-w-sm'
        )}
      >
        <Image
          src="/KlickerLogo.png"
          alt=""
          width={48}
          height={48}
          priority
          className="size-12 shrink-0 object-contain"
        />
        <span className="min-w-0 flex-1 space-y-2">
          <span
            aria-hidden="true"
            className="bg-muted block h-3 w-28 animate-pulse rounded-full motion-reduce:animate-none"
          />
          <span
            aria-hidden="true"
            className="bg-muted block h-3 w-full animate-pulse rounded-full motion-reduce:animate-none"
          />
          <span className="text-muted-foreground block text-sm">
            {t('chat.assistant.loading')}
          </span>
        </span>
      </output>
    </main>
  )
}

function DisclaimerDeclined({
  embedded,
  assessment,
  disclaimer,
  showDisclaimerModal,
  actionError,
  onShowDisclaimer,
  onAccept,
  onDecline,
}: DisclaimerDeclinedProps) {
  const t = useTranslations()

  return (
    <>
      <main
        id="main-content"
        tabIndex={-1}
        data-cy="chat-disclaimer-declined"
        className={twMerge(
          'flex items-center justify-center',
          embedded ? 'h-full p-4' : 'h-screen'
        )}
      >
        <div
          className={twMerge(
            'bg-destructive/10 rounded-lg text-center',
            embedded ? 'max-w-sm p-4' : 'max-w-md p-6'
          )}
        >
          <h2
            className={twMerge(
              'text-foreground font-semibold',
              embedded ? 'mb-2 text-base' : 'mb-4 text-xl'
            )}
          >
            {t('chat.assistant.disclaimerDeclinedTitle')}
          </h2>
          <p className={twMerge('text-foreground', embedded && 'text-sm')}>
            {t('chat.assistant.disclaimerDeclinedMessage')}
          </p>
          {!embedded && (
            <button
              type="button"
              data-cy="chat-show-disclaimer-again"
              onClick={onShowDisclaimer}
              className="bg-primary hover:bg-primary/90 focus-visible:outline-primary/40 mt-4 min-h-11 touch-manipulation rounded-md px-4 py-2 text-base font-semibold text-white transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 fine-pointer:min-h-8"
            >
              {t('chat.assistant.showDisclaimerAgain')}
            </button>
          )}
        </div>
      </main>

      {!embedded && disclaimer && (
        <DisclaimerModal
          disclaimer={disclaimer}
          isOpen={showDisclaimerModal}
          assessment={assessment}
          onAccept={onAccept}
          onDecline={onDecline}
          errorMessage={actionError ? t('chat.disclaimer.actionError') : null}
        />
      )}
    </>
  )
}

/**
 * M4: stand-in for the thread pane while the initial disclaimer/thread fetch
 * is in flight. Shaped like a couple of message bubbles rather than a bare
 * spinner so the layout the real thread will occupy is already legible.
 */
function ThreadSkeleton() {
  const t = useTranslations()
  return (
    <div data-cy="chat-thread-skeleton" role="status" className="p-4">
      <span className="sr-only">{t('chat.thread.loading')}</span>
      <div
        aria-hidden="true"
        className="animate-pulse space-y-4 motion-reduce:animate-none"
      >
        <div className="flex justify-end">
          <div className="bg-muted h-8 w-1/3 rounded-lg" />
        </div>
        <div className="flex justify-start">
          <div className="bg-muted h-20 w-2/3 rounded-lg" />
        </div>
        <div className="flex justify-end">
          <div className="bg-muted h-8 w-1/4 rounded-lg" />
        </div>
      </div>
    </div>
  )
}

function SidebarMain({
  chatbot,
  knowledgeGraphVisible,
  initialModeOptions,
  initialModeOptionsAreFallback,
}: {
  chatbot: { id: string; name: string; avatar?: string }
  knowledgeGraphVisible: boolean
  initialModeOptions: ChatModeOptions
  initialModeOptionsAreFallback: boolean
}) {
  const t = useTranslations()
  const { open } = useSidebar()
  const { assessment, headerless } = useChatUi()
  const { chatbotId } = useParams<{ chatbotId: string }>()
  const router = useRouter()
  const createThread = useChatStore((state) => state.createThread)
  const participationRequired = useChatStore(
    (state) => state.participationRequired
  )
  const isLoading = useChatStore((state) => state.isLoading)
  const graphPanel = useChatWorkspace().graph

  const handleNewThread = async () => {
    if (participationRequired) return
    try {
      const threadId = await createThread(chatbotId)
      router.push(`/${chatbotId}/threads/${threadId}`)
    } catch {
      /* handled centrally */
    }
  }

  const assessmentSettings = assessment ? (
    <ParticipantDataUseSettings chatbotId={chatbot.id} assessment compact />
  ) : null

  // The exam chat keeps one conversation per student, so it offers no new chat.
  const newChatButton = assessment ? null : (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={handleNewThread}
          disabled={participationRequired}
          className={twMerge(toolbarIconButtonClassName, open && 'md:hidden')}
        >
          <Plus aria-hidden="true" className="size-4" />
          <span className="sr-only">{t('chat.sidebar.newChat')}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent>{t('chat.sidebar.newChat')}</TooltipContent>
    </Tooltip>
  )

  return (
    <SidebarInset className="relative min-w-0">
      {headerless ? (
        // A framed chat keeps its height for the conversation: no header bar.
        // The page heading stays for assistive tech and the mode menu moves
        // into the sidebar. From md up the remaining controls float over the
        // thread corners; below md they share one slim row with the credits,
        // which would otherwise sit underneath them.
        <>
          <h1 className="sr-only">{chatbot.name}</h1>
          <div
            data-cy="chat-overlay-controls"
            className="flex shrink-0 items-center gap-1 border-b px-1 py-0.5 md:contents"
          >
            <div
              data-cy="chat-overlay-controls-start"
              className={twMerge(
                'flex shrink-0 items-center gap-1 md:bg-background/85 md:absolute md:left-1 md:top-1 md:z-20 md:rounded-lg md:border md:shadow-sm md:backdrop-blur-sm',
                open && 'md:hidden'
              )}
            >
              {assessment ? null : (
                <SidebarTrigger
                  className={toolbarIconButtonClassName}
                  aria-label={t('chat.sidebar.openSidebar')}
                />
              )}
              {newChatButton}
            </div>
            {/* Below md the sidebar is a drawer, so the mode stays reachable
                here. */}
            <ModeSwitcher className="md:hidden" testIdPrefix="chat-row-mode" />
            <MobileCreditsBar inline />
            <div
              data-cy="chat-overlay-controls-end"
              className="ml-auto flex shrink-0 items-center gap-1 empty:hidden md:bg-background/85 md:absolute md:right-1 md:top-1 md:z-20 md:rounded-lg md:border md:shadow-sm md:backdrop-blur-sm"
            >
              {knowledgeGraphVisible ? (
                <ChatGraphModeSwitch
                  open={graphPanel.open}
                  onToggle={graphPanel.toggle}
                />
              ) : null}
              {assessmentSettings}
              <OpenInNewTabButton />
            </div>
          </div>
        </>
      ) : (
        <header
          data-cy="chat-header"
          className="bg-muted/50 flex shrink-0 items-center gap-2 border-b px-2 py-1.5"
        >
          {/* Only visible when the sidebar is closed — once it's open, the
            sidebar's own trigger closes it, so this stays the single toggle
            on screen at any given time. A flex row (not a fixed grid) keeps
            the title truncating in the remaining width when this trigger and
            the new-chat action are hidden. */}
          {assessment ? null : (
            <SidebarTrigger
              className={twMerge(
                toolbarIconButtonClassName,
                open && 'md:hidden'
              )}
              aria-label={t('chat.sidebar.openSidebar')}
            />
          )}
          {/* Persistent header identity (V3): name (+ avatar) stays visible
            here regardless of sidebar open/closed state, so the sidebar's own
            header no longer repeats it (see app-sidebar.tsx). */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {chatbot.avatar && (
              <Image
                src={`${process.env.NEXT_PUBLIC_AVATAR_BASE_PATH}/${chatbot.avatar}.svg`}
                alt=""
                width={24}
                height={24}
                unoptimized
                className="ring-border hidden size-6 shrink-0 rounded-full bg-white ring-1 sm:block"
              />
            )}
            <h1 className="min-w-0 truncate text-sm">{chatbot.name}</h1>
          </div>
          <ModeSwitcher />
          {newChatButton}
          {assessmentSettings}
          <div className="flex items-center gap-2">
            {knowledgeGraphVisible ? (
              <ChatGraphModeSwitch
                open={graphPanel.open}
                onToggle={graphPanel.toggle}
              />
            ) : null}
            <OpenInNewTabButton />
          </div>
        </header>
      )}
      {headerless ? null : <MobileCreditsBar />}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="relative flex min-h-0 flex-1 flex-col">
          {isLoading && (
            <div className="bg-background absolute inset-0 z-10 overflow-y-auto">
              <ThreadSkeleton />
            </div>
          )}
          <TutorPersonalizationOffer
            chatbotId={chatbot.id}
            tutorAvailable={Object.hasOwn(initialModeOptions, 'tutor')}
          />
          <ChatWorkspaceLayout>
            <Thread
              chatbotAvatar={chatbot.avatar ?? ''}
              chatbotName={chatbot.name}
              initialModeOptions={initialModeOptions}
              initialModeOptionsAreFallback={initialModeOptionsAreFallback}
              {...(assessment
                ? { maxImageAttachments: 0, allowDocumentAttachments: false }
                : {})}
            />
          </ChatWorkspaceLayout>
        </div>
      </main>
    </SidebarInset>
  )
}

// Exported for the exam layout test.
export function AssistantLayout({
  chatbot,
  initialModeOptions,
  initialModeOptionsAreFallback,
  knowledgeGraphVisible,
}: {
  chatbot: { id: string; name: string; avatar?: string }
  initialModeOptions: ChatModeOptions
  initialModeOptionsAreFallback: boolean
  knowledgeGraphVisible: boolean
}) {
  const t = useTranslations('chat.thread.learningContext')
  const { showSidebar, assessment } = useChatUi()
  const isLoading = useChatStore((state) => state.isLoading)
  useEmbeddedChatContext()
  const context = useChatContextStore((state) => state.context)
  const contextUnavailable = useChatContextStore(
    (state) => state.contextUnavailable
  )
  const contextLabel = getKlickerChatContextLabel(context)
  const hasQuestionContext =
    context?.source === 'pwa' && Boolean(context.question)

  if (showSidebar) {
    return (
      <SidebarProvider className="h-dvh overflow-hidden">
        {/* The exam chat has one conversation and a fixed model, so the
            sidebar would offer nothing to do. */}
        {assessment ? null : <AppSidebar />}
        <SidebarMain
          chatbot={chatbot}
          knowledgeGraphVisible={knowledgeGraphVisible}
          initialModeOptions={initialModeOptions}
          initialModeOptionsAreFallback={initialModeOptionsAreFallback}
        />
      </SidebarProvider>
    )
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden">
      <div className="bg-muted/50 flex shrink-0 items-center gap-2 border-b px-3 py-2">
        <EmbeddedToolbar />
        <ParticipantDataUseSettings
          chatbotId={chatbot.id}
          assessment={assessment}
          compact
        />
      </div>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col"
      >
        {contextUnavailable && (
          <p
            role="status"
            className="text-muted-foreground border-b px-4 py-2 text-xs"
          >
            {t('refreshUnavailable')}
          </p>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col">
          {isLoading && (
            <div className="bg-background absolute inset-0 z-10 overflow-y-auto">
              <ThreadSkeleton />
            </div>
          )}
          <TutorPersonalizationOffer
            chatbotId={chatbot.id}
            tutorAvailable={Object.hasOwn(initialModeOptions, 'tutor')}
          />
          {/* Embedded mode shows no graph toggle, but the /graph deep link
              stays reachable for direct embedding of the graph pane. */}
          <ChatWorkspaceLayout>
            <Thread
              chatbotAvatar={chatbot.avatar ?? ''}
              chatbotName={chatbot.name}
              contextLabel={contextLabel}
              contextualSuggestions={hasQuestionContext}
              initialModeOptions={initialModeOptions}
              initialModeOptionsAreFallback={initialModeOptionsAreFallback}
              {...(assessment
                ? { maxImageAttachments: 0, allowDocumentAttachments: false }
                : {})}
            />
          </ChatWorkspaceLayout>
        </div>
      </main>
    </div>
  )
}
