import { gql, useApolloClient, useQuery } from '@apollo/client'
import {
  faArrowUpRightFromSquare,
  faComments,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  GetCourseChatbotsDocument,
  type GetCourseChatbotsQuery,
} from '@klicker-uzh/graphql/dist/ops'
import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import ActivityArtifactFrame from '@klicker-uzh/shared-components/src/ActivityArtifactFrame'
import type { HedgingExercise } from '@klicker-uzh/types'
import FloatingPanelResizeHandles from '@klicker-uzh/shared-components/src/FloatingPanelResizeHandles'
import type { KlickerChatContext } from '@klicker-uzh/types'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import { useRouter } from 'next/router'
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { twMerge } from 'tailwind-merge'

type CourseChatbot = NonNullable<
  GetCourseChatbotsQuery['courseChatbots']
>[number]

const assignmentDraftQuery = gql`query DrawerAssignmentDraft($id:Int!){artifactAssignmentDraft(instanceId:$id)}`
const assignmentTurnMutation = gql`mutation NativeCourseChatTurn($i:Int!,$b:String!,$bot:String!,$thread:String!,$user:String!,$reply:String!,$parent:String,$prompt:String!){
  courseChatAssignmentTurn(instanceId:$i,baseRevision:$b,chatbotId:$bot,threadId:$thread,messageId:$user,replyId:$reply,parentId:$parent,prompt:$prompt)}`
const selectRevision = gql`mutation SelectCourseChatRevision($i:Int!,$base:String!,$turn:String!){acceptArtifactAssignmentEdit(instanceId:$i,baseRevision:$base,turnId:$turn)}`

type CourseChatDrawerProps = {
  assignmentEnabled?: boolean
  assignmentOpenRequest?: number
  courseId: string
  context: KlickerChatContext
  enabled?: boolean
  embedded?: boolean
}

const CHAT_CONTEXT_MESSAGE_TYPE = 'klicker:chat-context'
const CHAT_CONTEXT_ACK_MESSAGE_TYPE = 'klicker:chat-context-ack'
const PWA_APP_ROOT_ID = '__next'
const COURSE_CHAT_DIALOG_ID = 'course-chatbot-dialog'

export function AssignmentCourseChatDrawer(props: CourseChatDrawerProps) {
  const enabled = useFeatureFlag('activity-artifacts')
  return <CourseChatDrawer {...props} assignmentEnabled={enabled} />
}

export function CourseChatDrawer({
  courseId,
  context,
  assignmentOpenRequest,
  assignmentEnabled = false,
  enabled = true,
  embedded = false,
}: CourseChatDrawerProps) {
  const client = useApolloClient()
  const instanceId =
    assignmentEnabled &&
    context.surface === 'microlearning' &&
    context.question?.type === 'ARTIFACT_ASSIGNMENT'
      ? context.question.elementInstanceId
      : undefined
  const [proposal, setProposal] = useState<{
    id: string
    base: string
    model: HedgingExercise
  } | null>(null)
  const [reviewError, setReviewError] = useState('')
  const [ackInstance, setAckInstance] = useState<number | null>(null)
  const t = useTranslations()
  const router = useRouter()
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const shouldRestoreFocusRef = useRef(false)
  const nextMessageIdRef = useRef(0)
  const ackedMessageIdRef = useRef(0)
  const [open, setOpen] = useState(false)
  const [selectedChatbotId, setSelectedChatbotId] = useState<string | null>(
    null
  )
  const [panelSize, setPanelSize] = useState<{
    width: number
    height: number
  } | null>(null)
  const [frameLoaded, setFrameLoaded] = useState(false)

  const { data, loading } = useQuery(GetCourseChatbotsDocument, {
    variables: { courseId },
    skip: !enabled || embedded,
  })

  const chatbots = useMemo(() => data?.courseChatbots ?? [], [data])
  // Embedding hosts (for example the eLearning practice-quiz block) render
  // their own chatbot next to the framed page, so a launcher inside the frame
  // would duplicate it. The drawer stays a standalone-PWA surface.
  const available = enabled && !embedded && !loading && chatbots.length > 0
  const selectedChatbot =
    chatbots.find((chatbot) => chatbot.id === selectedChatbotId) ?? chatbots[0]
  const chatOrigin = useMemo(() => getChatOrigin(), [])

  const contextLabel = useMemo(() => {
    if (instanceId) return t('shared.ARTIFACT_ASSIGNMENT.typeLabel')
    const { currentStep, totalSteps } = context.question ?? {}
    if (currentStep != null && totalSteps != null && totalSteps > 0) {
      return t('pwa.chatbot.questionContext', { currentStep, totalSteps })
    }

    return t('pwa.chatbot.activeContext')
  }, [context.question, instanceId, t])

  const localePrefix = router.locale ? `/${router.locale}` : ''
  const chatbotPath = selectedChatbot
    ? `${localePrefix}/course/${encodeURIComponent(
        courseId
      )}/chatbot/${encodeURIComponent(selectedChatbot.id)}`
    : null
  const iframeSrc = chatbotPath ? `${chatbotPath}?embed=true` : null
  const newTabHref = chatbotPath

  useEffect(() => {
    if (!selectedChatbotId && chatbots.length > 0) {
      setSelectedChatbotId(chatbots[0].id)
    }
  }, [chatbots, selectedChatbotId])

  const { data: assignmentData } = useQuery(assignmentDraftQuery, {
    variables: { id: instanceId },
    skip: !open || !instanceId,
    fetchPolicy: 'network-only',
  })
  const draft = assignmentData?.artifactAssignmentDraft
  useEffect(() => {
    if (assignmentOpenRequest && instanceId && available) setOpen(true)
  }, [assignmentOpenRequest, instanceId, available])
  useEffect(() => {
    setProposal(null)
    setReviewError('')
  }, [instanceId, open])

  const closeWidget = useCallback(() => {
    shouldRestoreFocusRef.current = true
    setOpen(false)
    setAckInstance(null)
    setFrameLoaded(false)
    ackedMessageIdRef.current = 0
  }, [])

  useEffect(() => {
    if (open || !shouldRestoreFocusRef.current) return
    shouldRestoreFocusRef.current = false
    triggerRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open || !available) return
    const panel = panelRef.current
    if (!panel) return

    const target = getFocusableElements(panel)[0] ?? panel
    target.focus()
  }, [available, open])

  useEffect(() => {
    if (!open || !available) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeWidget()
        return
      }

      if (event.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return

      const focusables = getFocusableElements(panel)
      if (focusables.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement

      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [available, closeWidget, open])

  useEffect(() => {
    if (!open || !available) return

    const appRoot = document.getElementById(PWA_APP_ROOT_ID)
    if (!appRoot) return

    const wasInert = appRoot.inert
    const previousAriaHidden = appRoot.getAttribute('aria-hidden')
    appRoot.inert = true
    appRoot.setAttribute('aria-hidden', 'true')

    return () => {
      appRoot.inert = wasInert
      if (previousAriaHidden === null) {
        appRoot.removeAttribute('aria-hidden')
      } else {
        appRoot.setAttribute('aria-hidden', previousAriaHidden)
      }
    }
  }, [available, open])

  useEffect(() => {
    if (!open || available) return
    closeWidget()
  }, [available, closeWidget, open])

  useEffect(() => {
    if (!open) return

    router.events.on('routeChangeStart', closeWidget)
    return () => router.events.off('routeChangeStart', closeWidget)
  }, [closeWidget, open, router.events])

  useEffect(() => {
    if (!open || !chatOrigin) return

    function handleMessage(event: MessageEvent) {
      if (event.origin !== chatOrigin) return

      const frameWindow = iframeRef.current?.contentWindow
      if (!frameWindow || event.source !== frameWindow) return
      if (event.data?.type === 'klicker:chat-context-ready') {
        postContext(
          iframeRef.current,
          context,
          chatOrigin!,
          ++nextMessageIdRef.current
        )
        return
      }
      if (
        event.data?.type === 'klicker:assignment-turn' &&
        event.ports.length === 1
      ) {
        const port = event.ports[0]!
        const request = event.data
        if (
          !instanceId ||
          request.instanceId !== instanceId ||
          !draft ||
          request.chatbotId !== selectedChatbot?.id
        ) {
          port.postMessage({
            error: 'Assignment unavailable. Reopen course chat.',
          })
          port.close()
          return
        }
        void client
          .mutate({
            mutation: assignmentTurnMutation,
            variables: {
              i: instanceId,
              b: draft.revisionId,
              bot: selectedChatbot.id,
              thread: request.threadId,
              user: request.messageId,
              reply: request.replyId,
              parent: request.parentId,
              prompt: request.prompt,
            },
          })
          .then(({ data }) => {
            const result = data.courseChatAssignmentTurn
            setProposal(
              result.model
                ? {
                    id: result.turnId,
                    base: draft.revisionId,
                    model: result.model,
                  }
                : null
            )
            port.postMessage({ message: result.message })
          })
          .catch(() =>
            port.postMessage({
              error: 'This turn could not be saved. Reopen the assignment.',
            })
          )
          .finally(() => port.close())
        return
      }

      if (isContextAckMessage(event.data)) {
        const messageId = event.data.payload.messageId
        if (typeof messageId === 'number') {
          if (messageId === nextMessageIdRef.current && instanceId)
            setAckInstance(instanceId)
          ackedMessageIdRef.current = Math.max(
            ackedMessageIdRef.current,
            messageId
          )
        }
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [
    chatOrigin,
    open,
    client,
    instanceId,
    draft,
    selectedChatbot?.id,
    context,
  ])

  useEffect(() => {
    if (!open || !frameLoaded || !chatOrigin || !iframeRef.current) return

    const messageId = nextMessageIdRef.current + 1
    nextMessageIdRef.current = messageId
    postContext(iframeRef.current, context, chatOrigin, messageId)

    const timeouts = [300, 1000, 2500].map((delay) =>
      window.setTimeout(() => {
        if (ackedMessageIdRef.current >= messageId) return
        postContext(iframeRef.current, context, chatOrigin, messageId)
      }, delay)
    )

    return () => {
      timeouts.forEach((timeout) => window.clearTimeout(timeout))
    }
  }, [chatOrigin, context, frameLoaded, open])

  if (!available) {
    return null
  }

  return (
    <>
      {!open && (
        <button
          ref={triggerRef}
          type="button"
          aria-controls={COURSE_CHAT_DIALOG_ID}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={t('pwa.chatbot.openCourseChat')}
          onClick={() => {
            setFrameLoaded(false)
            ackedMessageIdRef.current = 0
            setOpen(true)
          }}
          className="bg-uzh-blue hover:bg-uzh-blue-80 focus-visible:outline-uzh-blue-40 bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 fixed z-30 inline-flex h-14 min-w-14 items-center justify-center gap-3 rounded-full px-3 text-white shadow-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 md:bottom-6 md:px-4"
          data-cy="course-chatbot-open"
        >
          <ChatbotAvatar
            chatbot={selectedChatbot}
            className="text-uzh-blue size-10 border border-white/40 bg-white"
          />
          <span className="hidden pr-1 text-sm font-semibold sm:inline">
            {t('pwa.chatbot.openCourseChat')}
          </span>
        </button>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={COURSE_CHAT_DIALOG_ID}
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('pwa.chatbot.courseChat')}
            tabIndex={-1}
            className={twMerge(
              'fixed z-[60] flex flex-col overflow-hidden border-gray-200 bg-white shadow-2xl focus:outline-none',
              'inset-x-0 bottom-0 h-[min(85dvh,44rem)] min-h-0 max-h-dvh [@media(max-height:32rem)]:h-dvh border-t md:inset-x-auto md:bottom-6 md:right-4 md:h-[min(42rem,calc(100dvh-3rem))] md:w-[27rem] md:rounded-md md:border',
              panelSize &&
                'md:min-h-0 md:w-[min(var(--course-chat-width),calc(100vw-3rem))] md:h-[min(var(--course-chat-height),calc(100dvh-3rem))]'
            )}
            style={
              panelSize
                ? ({
                    '--course-chat-width': `${panelSize.width}px`,
                    '--course-chat-height': `${panelSize.height}px`,
                  } as CSSProperties)
                : undefined
            }
            data-cy="course-chatbot-drawer"
          >
            <FloatingPanelResizeHandles
              panelRef={panelRef}
              active={open}
              label={t('manage.assistant.resize')}
              minWidth={320}
              minHeight={448}
              margin={48}
              breakpoint={768}
              onResize={setPanelSize}
            />
            <div className="flex shrink-0 items-start gap-3 border-b bg-white px-3 py-3">
              <ChatbotAvatar
                chatbot={selectedChatbot}
                className="text-uzh-blue mt-0.5 size-11 border border-gray-200 bg-gray-50"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">
                  {selectedChatbot?.name ?? t('pwa.chatbot.courseChat')}
                </div>
                <div className="mt-1 inline-flex max-w-full items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                  <span className="truncate">{contextLabel}</span>
                </div>
                {chatbots.length > 1 && (
                  <select
                    value={selectedChatbot?.id ?? ''}
                    onChange={(event) => {
                      setSelectedChatbotId(event.target.value)
                      setFrameLoaded(false)
                      ackedMessageIdRef.current = 0
                    }}
                    className="focus:border-uzh-blue focus:ring-uzh-blue mt-2 w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs focus:outline-none focus:ring-1"
                    aria-label={t('pwa.chatbot.selectChatbot')}
                    data-cy="course-chatbot-selector"
                  >
                    {chatbots.map((chatbot) => (
                      <option key={chatbot.id} value={chatbot.id}>
                        {chatbot.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {newTabHref && (
                <a
                  href={newTabHref}
                  target="_blank"
                  rel="noreferrer"
                  className="text-uzh-blue hover:text-uzh-blue-80 inline-flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                  aria-label={t('pwa.chatbot.openInNewTab')}
                  data-cy="course-chatbot-new-tab"
                >
                  <FontAwesomeIcon
                    icon={faArrowUpRightFromSquare}
                    aria-hidden
                  />
                </a>
              )}
              <button
                type="button"
                onClick={closeWidget}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-label={t('shared.generic.close')}
                data-cy="course-chatbot-close"
              >
                <FontAwesomeIcon icon={faXmark} aria-hidden />
              </button>
            </div>

            <div className="relative min-h-0 flex-1 bg-white">
              {instanceId && (ackInstance !== instanceId || !draft) && (
                <p role="status" className="absolute inset-0 p-3">
                  Opening the assignment in course chat…
                </p>
              )}
              {iframeSrc && (
                <iframe
                  key={selectedChatbot?.id}
                  ref={iframeRef}
                  src={iframeSrc}
                  style={
                    instanceId && (ackInstance !== instanceId || !draft)
                      ? { visibility: 'hidden' }
                      : undefined
                  }
                  title={t('pwa.chatbot.courseChat')}
                  className="block h-full min-h-0 w-full border-0"
                  data-cy="course-chatbot-frame"
                  onLoad={() => {
                    setFrameLoaded(true)
                  }}
                />
              )}
            </div>
            {instanceId && draft && proposal && (
              <section className="flex max-h-[40%] min-h-0 shrink-0 flex-col items-start border-t bg-white p-3">
                <details className="min-h-0 w-full overflow-y-auto">
                  <summary className="cursor-pointer font-medium">
                    Preview model change
                  </summary>
                  {draft.frameUrl && (
                    <ActivityArtifactFrame
                      canonicalUrl={draft.url}
                      frameUrl={draft.frameUrl}
                      exercise={proposal.model}
                      title="Proposed model"
                      className="h-48 w-full"
                    />
                  )}
                </details>
                <button
                  className="mt-2 shrink-0 rounded bg-blue-800 px-3 py-2 text-white"
                  onClick={async () => {
                    try {
                      await client.mutate({
                        mutation: selectRevision,
                        variables: {
                          i: instanceId,
                          base: proposal.base,
                          turn: proposal.id,
                        },
                        refetchQueries: ['AssignmentDraft'],
                        awaitRefetchQueries: true,
                      })
                      closeWidget()
                    } catch {
                      setReviewError(
                        'The draft changed. Reopen the assignment to try again.'
                      )
                    }
                  }}
                >
                  Use this version
                </button>
                {reviewError && <p role="alert">{reviewError}</p>}
              </section>
            )}
          </div>,
          document.body
        )}
    </>
  )
}

function ChatbotAvatar({
  chatbot,
  className,
}: {
  chatbot?: CourseChatbot
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const avatarSrc = getChatbotAvatarSrc(chatbot?.avatar)

  useEffect(() => {
    setFailed(false)
  }, [avatarSrc])

  return (
    <span
      className={twMerge(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full',
        className
      )}
      aria-hidden
    >
      {avatarSrc && !failed ? (
        <Image
          src={avatarSrc}
          alt=""
          width={48}
          height={48}
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <FontAwesomeIcon icon={faComments} className="size-5" />
      )}
    </span>
  )
}

function postContext(
  iframe: HTMLIFrameElement | null,
  context: KlickerChatContext,
  chatOrigin: string,
  messageId: number
) {
  if (!iframe?.contentWindow) return

  iframe.contentWindow.postMessage(
    {
      type: CHAT_CONTEXT_MESSAGE_TYPE,
      payload: context,
      messageId,
    },
    chatOrigin
  )
}

function isContextAckMessage(data: unknown): data is {
  type: typeof CHAT_CONTEXT_ACK_MESSAGE_TYPE
  payload: { messageId?: unknown }
} {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { type?: unknown }).type === CHAT_CONTEXT_ACK_MESSAGE_TYPE &&
    typeof (data as { payload?: unknown }).payload === 'object' &&
    (data as { payload?: unknown }).payload !== null
  )
}

function getChatbotAvatarSrc(avatar?: string | null): string | null {
  const basePath = process.env.NEXT_PUBLIC_AVATAR_BASE_PATH
  if (!avatar || !basePath) return null
  return `${basePath}/${avatar}.svg`
}

function getChatOrigin(): string | null {
  try {
    return process.env.NEXT_PUBLIC_CHAT_URL
      ? new URL(process.env.NEXT_PUBLIC_CHAT_URL).origin
      : null
  } catch {
    return null
  }
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), select:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])'

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
}
