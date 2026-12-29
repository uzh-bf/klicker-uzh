import { useApolloClient, useMutation, useQuery } from '@apollo/client'
import { faFileLines, faLink } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  AttachKbToChatbotWithKnowledgeBasesDocument,
  ChatbotStatus,
  DetachKbFromChatbotByBindingDocument,
  GetKbResourcesWithFailureDetailDocument,
  GetUserCoursesDocument,
  GetUserKbsWithPermissionLevelDocument,
  KbIngestionStatus,
  KbResourceType,
  QGetChatbotsInfoWithKnowledgeBaseMetadataDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  CreateKnowledgeBaseModal,
  domainGenerationLanguageForLocale,
  KnowledgeBaseAddResourceModal,
  RunStatusBadge,
  RunStatusMessage,
} from '@klicker-uzh/kb-management'
import {
  Button,
  SelectField,
  toast,
  UserNotification,
} from '@uzh-bf/design-system'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useFormatter, useTranslations } from 'next-intl'
import { type RefObject, useEffect, useRef, useState } from 'react'
import ChatbotKnowledgeBaseLabel from './ChatbotKnowledgeBaseLabel'

// The largest page the knowledge-base list accepts in one request.
const KB_LIST_PAGE_SIZE = 50

const refetchQueries = [
  { query: QGetChatbotsInfoWithKnowledgeBaseMetadataDocument },
]

// The select value that stands for answering without a knowledge base.
const NO_KNOWLEDGE_BASE = 'no-knowledge-base'
const HIDDEN_KNOWLEDGE_BASE = 'hidden-knowledge-base'

// How many of the newest resources the knowledge base card lists.
const RECENT_RESOURCE_COUNT = 5

// The knowledge base page refreshes running resources at this interval too.
const ACTIVE_RESOURCE_POLL_MS = 2000

type MaterialsReadiness = {
  visibleResourceCount: number
  servingResourceCount: number
  processingResourceCount: number
  failedResourceCount: number
  lastChangedAt?: string | null
}

type ConnectedKnowledgeBase = {
  bindingId: string
  id?: string | null
  name?: string | null
  available: boolean
  canEdit: boolean
  materialsReadiness?: MaterialsReadiness | null
}

type ReadableConnectedKnowledgeBase = ConnectedKnowledgeBase & {
  id: string
  name: string
}

type KnowledgeBaseOption = {
  id: string
  name: string
  available: boolean
}

function KnowledgeBaseCard({
  chatbotId,
  knowledgeBase,
  addFilesRef,
  onAddFiles,
}: {
  chatbotId: string
  knowledgeBase: ReadableConnectedKnowledgeBase
  addFilesRef: RefObject<HTMLDivElement | null>
  // Without it the card only shows the knowledge base.
  onAddFiles?: () => void
}) {
  const t = useTranslations()
  const format = useFormatter()
  const apolloClient = useApolloClient()
  const readiness = knowledgeBase.materialsReadiness
  const { data, startPolling, stopPolling } = useQuery(
    GetKbResourcesWithFailureDetailDocument,
    {
      variables: { kbId: knowledgeBase.id, first: RECENT_RESOURCE_COUNT },
      fetchPolicy: 'cache-and-network',
    }
  )
  const resources = data?.getKbResources.items ?? []
  // Counted over every resource of the knowledge base, not only the listed
  // ones, so a large upload keeps polling until all of it has settled.
  const activeCount = data?.getKbResources.inProgressCount ?? 0
  // The counts come from the chatbot list, so they are refreshed once every
  // resource has finished processing.
  const previousActiveCount = useRef(activeCount)
  useEffect(() => {
    if (activeCount > 0) startPolling(ACTIVE_RESOURCE_POLL_MS)
    else stopPolling()
    if (previousActiveCount.current > 0 && activeCount === 0) {
      void apolloClient.refetchQueries({
        include: [QGetChatbotsInfoWithKnowledgeBaseMetadataDocument],
      })
    }
    previousActiveCount.current = activeCount
    return () => stopPolling()
  }, [activeCount, apolloClient, startPolling, stopPolling])

  const counts = [
    {
      key: 'resources',
      label: t('manage.resources.chatbotKnowledgeBaseCardResources'),
      value: readiness?.visibleResourceCount ?? 0,
    },
    {
      key: 'ready',
      label: t('manage.resources.chatbotKnowledgeBaseCardReady'),
      value: readiness?.servingResourceCount ?? 0,
    },
    {
      key: 'processing',
      label: t('manage.resources.chatbotKnowledgeBaseCardProcessing'),
      value: readiness?.processingResourceCount ?? 0,
    },
    {
      key: 'failed',
      label: t('manage.resources.chatbotKnowledgeBaseCardFailed'),
      value: readiness?.failedResourceCount ?? 0,
    },
  ]

  return (
    <div
      className="space-y-4 rounded-md border border-slate-200 bg-white p-4"
      data-cy="chatbot-kb-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4
            className="break-words font-semibold text-slate-900"
            data-cy="chatbot-enabled-knowledge-base"
          >
            {knowledgeBase.name}
          </h4>
          <p className="mt-1 text-sm text-slate-600">
            {t('manage.resources.chatbotKnowledgeBaseCardReusable')}
          </p>
        </div>
        <Link
          href={`/resources/knowledgeBases/${encodeURIComponent(knowledgeBase.id)}?chatbotId=${encodeURIComponent(chatbotId)}`}
          className="text-primary-100 shrink-0 text-sm hover:underline"
          data-cy="chatbot-kb-open"
        >
          {t('manage.resources.chatbotKnowledgeBaseCardOpen')}
        </Link>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map(({ key, label, value }) => (
          <div key={key} data-cy={`chatbot-kb-card-${key}`}>
            <dt className="text-xs text-slate-600">{label}</dt>
            <dd className="text-lg font-semibold text-slate-900">
              {format.number(value)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-slate-600" data-cy="chatbot-kb-card-changed">
        {readiness?.lastChangedAt
          ? t('manage.resources.chatbotKnowledgeBaseCardLastChanged', {
              date: format.dateTime(new Date(readiness.lastChangedAt), {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
            })
          : t('manage.resources.chatbotKnowledgeBaseCardEmpty')}
      </p>
      {resources.length > 0 ? (
        <div>
          <h5 className="text-sm font-medium text-slate-900">
            {t('manage.resources.chatbotKnowledgeBaseCardRecent')}
          </h5>
          <ul className="mt-2 divide-y divide-slate-100">
            {resources.map((resource) => (
              <li
                key={resource.id}
                className="py-2"
                data-cy={`chatbot-kb-card-resource-${resource.id}`}
              >
                <div className="flex items-center gap-2">
                  <FontAwesomeIcon
                    icon={
                      resource.type === KbResourceType.Blob
                        ? faFileLines
                        : faLink
                    }
                    className="h-4 w-4 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-800">
                    {resource.title}
                  </span>
                  {resource.latestIngestionRun ? (
                    <RunStatusBadge
                      status={resource.latestIngestionRun.status}
                      dataCy={`chatbot-kb-card-resource-status-${resource.id}`}
                    />
                  ) : null}
                </div>
                {resource.latestIngestionRun?.status ===
                KbIngestionStatus.Failed ? (
                  <RunStatusMessage
                    status={resource.latestIngestionRun.status}
                    errorCode={resource.latestIngestionRun.errorCode}
                    statusMessage={resource.latestIngestionRun.statusMessage}
                    className="mt-1 pl-6 text-xs text-red-700"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {onAddFiles ? (
        <div ref={addFilesRef} className="w-max">
          <Button onClick={onAddFiles} data={{ cy: 'chatbot-kb-add-files' }}>
            <Button.Label>
              {t('manage.resources.chatbotKnowledgeBaseAddFiles')}
            </Button.Label>
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function ChatbotKnowledgeBaseSetup({
  chatbotId,
  chatbotStatus,
  courseIds,
  connectedKnowledgeBases,
  knowledgeBaseOptions,
  connectOnSelect = false,
  proposedKnowledgeBaseName,
  readOnly = false,
}: {
  chatbotId: string
  chatbotStatus: ChatbotStatus
  courseIds: string[]
  connectedKnowledgeBases: readonly ConnectedKnowledgeBase[]
  knowledgeBaseOptions?: readonly KnowledgeBaseOption[]
  // The setup page connects on select, shows the knowledge base card, and
  // keeps creating and adding materials on the chatbot.
  connectOnSelect?: boolean
  proposedKnowledgeBaseName?: string
  // Shows the connected knowledge base without ways to change it.
  readOnly?: boolean
}) {
  const t = useTranslations()
  const router = useRouter()
  const apolloClient = useApolloClient()
  const [selectedKbId, setSelectedKbId] = useState<string | undefined>()
  const [createOpen, setCreateOpen] = useState(false)
  // The knowledge base that materials are being added to, either the
  // connected one or one just created here.
  const [addResourceKb, setAddResourceKb] = useState<
    { id: string; name: string } | undefined
  >()
  const addResourceTriggerRef = useRef<HTMLElement | null>(null)
  const addFilesRef = useRef<HTMLDivElement | null>(null)
  // Bindings sit outside the chatbot revision, so a choice only has a live
  // effect on a published chatbot. Elsewhere the host may connect on select,
  // and choosing no knowledge base is then one of the options instead of a
  // separate Disconnect button.
  // A new single selection replaces the entire set. Keep an explicit
  // Replace action and individual Disconnect buttons for multi-KB bots.
  const multiple = connectedKnowledgeBases.length > 1
  const connectedKnowledgeBase = multiple
    ? undefined
    : connectedKnowledgeBases[0]
  const connectsOnSelect =
    connectOnSelect && !multiple && chatbotStatus !== ChatbotStatus.Published
  // A knowledge base created here whose connection failed. It stays listed and
  // selected so the lecturer can retry the connection instead of creating a
  // second knowledge base.
  const [unconnectedKb, setUnconnectedKb] = useState<
    { id: string; name: string; available: true } | undefined
  >()
  const { data, error, refetch } = useQuery(
    GetUserKbsWithPermissionLevelDocument,
    {
      variables: { first: KB_LIST_PAGE_SIZE },
    }
  )
  const { data: courseData } = useQuery(GetUserCoursesDocument, {
    fetchPolicy: 'cache-first',
  })
  // A knowledge base created for this chatbot is proposed in the language of
  // the chatbot's course. Courses that disagree, or a language the knowledge
  // graph cannot generate in, leave the ordinary proposal in place.
  const courseLanguages = new Set(
    (courseData?.userCourses ?? [])
      .filter(({ id }) => courseIds.includes(id))
      .map(({ language }) => domainGenerationLanguageForLocale(language))
  )
  const proposedLanguage =
    courseLanguages.size === 1 ? [...courseLanguages][0] : undefined
  const [attachKb, { loading: attaching }] = useMutation(
    AttachKbToChatbotWithKnowledgeBasesDocument
  )
  const [detachKb, { loading: detaching }] = useMutation(
    DetachKbFromChatbotByBindingDocument
  )
  const mutating = attaching || detaching

  const knowledgeBases = data?.getUserKbsConnection.items ?? []
  const pickerOptions =
    knowledgeBaseOptions ??
    knowledgeBases.map((knowledgeBase) => ({
      ...knowledgeBase,
      available: true,
    }))
  const seenKbIds = new Set<string>()
  const selectItems = [
    ...pickerOptions,
    ...(unconnectedKb ? [unconnectedKb] : []),
    ...(connectedKnowledgeBase?.id &&
    connectedKnowledgeBase.name &&
    connectedKnowledgeBase.bindingId
      ? [
          {
            id: connectedKnowledgeBase.id,
            name: connectedKnowledgeBase.name,
            available: connectedKnowledgeBase.available,
          },
        ]
      : []),
  ]
    .filter((knowledgeBase) => {
      if (seenKbIds.has(knowledgeBase.id)) return false
      seenKbIds.add(knowledgeBase.id)
      return true
    })
    .map((knowledgeBase) => ({
      value: knowledgeBase.id,
      label: knowledgeBase.available
        ? knowledgeBase.name
        : t('manage.resources.chatbotKnowledgeBaseOwnerNeedsReadOption', {
            kbName: knowledgeBase.name,
          }),
      disabled: !knowledgeBase.available,
    }))
  if (connectsOnSelect) {
    selectItems.unshift({
      value: NO_KNOWLEDGE_BASE,
      label: t('manage.resources.chatbotNoKnowledgeBaseOption'),
      disabled: false,
    })
  }
  const redactedKnowledgeBase =
    connectedKnowledgeBase != null &&
    (!connectedKnowledgeBase.id || !connectedKnowledgeBase.name)
  if (redactedKnowledgeBase) {
    selectItems.unshift({
      value: HIDDEN_KNOWLEDGE_BASE,
      label: t('manage.resources.chatbotListKnowledgeBaseRedacted'),
      disabled: true,
    })
  }
  const currentValue = redactedKnowledgeBase
    ? HIDDEN_KNOWLEDGE_BASE
    : connectedKnowledgeBase?.id
  const selectedValue =
    selectedKbId ??
    currentValue ??
    (connectsOnSelect ? NO_KNOWLEDGE_BASE : undefined)
  const replacing =
    connectedKnowledgeBases.length > 0 &&
    selectedValue != null &&
    selectedValue !== currentValue
  const retrying =
    unconnectedKb != null &&
    selectedValue === unconnectedKb.id &&
    selectedValue !== connectedKnowledgeBase?.id
  const isSelectable = (kbId: string) =>
    selectItems.some(({ value, disabled }) => value === kbId && !disabled)
  const canConnect =
    selectedValue != null &&
    selectedValue !== NO_KNOWLEDGE_BASE &&
    selectedValue !== currentValue &&
    isSelectable(selectedValue) &&
    !mutating
  const unavailableKnowledgeBase =
    connectedKnowledgeBase?.available === false && !redactedKnowledgeBase
  const readableConnectedKnowledgeBase =
    connectedKnowledgeBase?.id && connectedKnowledgeBase.name
      ? {
          ...connectedKnowledgeBase,
          id: connectedKnowledgeBase.id,
          name: connectedKnowledgeBase.name,
        }
      : undefined
  const hasUnavailableOptions = pickerOptions.some(
    ({ available }) => !available
  )

  const attach = async (kbId: string) => {
    try {
      await attachKb({ variables: { kbId, chatbotId }, refetchQueries })
      return true
    } catch (mutationError) {
      console.error('Failed to attach KB to chatbot', mutationError)
      return false
    }
  }

  const connect = async (kbId: string) => {
    if (!(await attach(kbId))) {
      toast({
        type: 'error',
        message: t('manage.resources.chatbotKnowledgeBaseConnectError'),
      })
      return
    }

    setSelectedKbId(undefined)
    setUnconnectedKb(undefined)
    toast({
      type: 'success',
      message: t('manage.resources.chatbotKnowledgeBaseConnectSuccess'),
    })
  }

  const handleConnect = async () => {
    if (!canConnect || !selectedValue) return
    await connect(selectedValue)
  }

  const handleSelect = (kbId: string) => {
    if (!isSelectable(kbId)) return
    if (kbId === NO_KNOWLEDGE_BASE) {
      setSelectedKbId(undefined)
      if (connectedKnowledgeBase) void handleDisconnect(connectedKnowledgeBase)
      return
    }
    setSelectedKbId(kbId)
    if (connectsOnSelect && kbId !== connectedKnowledgeBase?.id && !mutating) {
      void connect(kbId)
    }
  }

  const handleDisconnect = async (binding: ConnectedKnowledgeBase) => {
    if (mutating) return

    try {
      await detachKb({
        variables: { bindingId: binding.bindingId, chatbotId },
        refetchQueries,
        awaitRefetchQueries: true,
      })
    } catch (mutationError) {
      console.error('Failed to detach KB from chatbot', mutationError)
      toast({
        type: 'error',
        message: t('manage.resources.chatbotKnowledgeBaseDisconnectError'),
      })
      return
    }

    setSelectedKbId(undefined)
    toast({
      type: 'success',
      message: t('manage.resources.chatbotKnowledgeBaseDisconnectSuccess'),
    })
  }

  const handleCreated = async (createdKb: { id: string; name: string }) => {
    const { id } = createdKb
    // Every cached page of the lecturer's knowledge-base lists now misses the
    // new entry, including the list on the knowledge-base overview page.
    apolloClient.cache.evict({ fieldName: 'getUserKbsConnection' })
    apolloClient.cache.gc()

    if (!(await attach(id))) {
      setUnconnectedKb({ ...createdKb, available: true })
      setSelectedKbId(id)
      await refetch()
      return
    }

    if (connectOnSelect) {
      setSelectedKbId(undefined)
      // Closing the dialog leads to the new knowledge base's card.
      addResourceTriggerRef.current = null
      setAddResourceKb(createdKb)
      return
    }

    await router.push(
      `/resources/knowledgeBases/${encodeURIComponent(id)}?chatbotId=${encodeURIComponent(chatbotId)}`
    )
  }

  // New materials change the card's list and the chatbot's materials counts.
  const refreshMaterials = () =>
    apolloClient.refetchQueries({
      include: [
        QGetChatbotsInfoWithKnowledgeBaseMetadataDocument,
        GetKbResourcesWithFailureDetailDocument,
      ],
    })

  const connections = multiple ? (
    <ul className="space-y-2">
      {connectedKnowledgeBases.map((binding) => (
        <li
          key={binding.bindingId}
          className="flex flex-wrap items-center justify-between gap-2 text-sm"
          data-cy="chatbot-kb-connection"
        >
          <span
            className={
              binding.available ? undefined : 'font-medium text-amber-800'
            }
          >
            <ChatbotKnowledgeBaseLabel knowledgeBase={binding} />
          </span>
          {!readOnly ? (
            <Button
              disabled={mutating}
              onClick={() => handleDisconnect(binding)}
              data={{ cy: 'chatbot-kb-disconnect' }}
            >
              <Button.Label>
                {t('manage.resources.chatbotKnowledgeBaseDisconnect')}
              </Button.Label>
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  ) : null

  if (readOnly) {
    return (
      <div className="space-y-3" data-cy="chatbot-kb-setup">
        {connections}
        {redactedKnowledgeBase ? (
          <UserNotification
            type="warning"
            message={t(
              'manage.resources.chatbotKnowledgeBaseRedactedUnavailable'
            )}
            data={{ cy: 'chatbot-kb-redacted-unavailable' }}
          />
        ) : unavailableKnowledgeBase ? (
          <UserNotification
            type="warning"
            message={t(
              'manage.resources.chatbotKnowledgeBaseOwnerReadRequired'
            )}
            data={{ cy: 'chatbot-kb-owner-read-required' }}
          />
        ) : null}
        {readableConnectedKnowledgeBase ? (
          <KnowledgeBaseCard
            chatbotId={chatbotId}
            knowledgeBase={readableConnectedKnowledgeBase}
            addFilesRef={addFilesRef}
          />
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-3" data-cy="chatbot-kb-setup">
      {chatbotStatus === ChatbotStatus.Published ? (
        // Knowledge-base bindings are not part of the chatbot revision, so a
        // change here reaches a published chatbot without review.
        <UserNotification
          type="warning"
          message={t('manage.resources.chatbotKnowledgeBaseLiveChangeNote')}
          data={{ cy: 'chatbot-kb-live-change-note' }}
        />
      ) : null}
      {connections}
      {multiple ? (
        <UserNotification
          type="warning"
          message={t('manage.resources.chatbotKnowledgeBaseReplaceAllWarning')}
          data={{ cy: 'chatbot-kb-replace-all-warning' }}
        />
      ) : null}
      {error ? (
        <UserNotification
          type="error"
          message={t('manage.resources.chatbotKnowledgeBaseListError')}
          data={{ cy: 'chatbot-kb-list-error' }}
        />
      ) : null}
      {redactedKnowledgeBase ? (
        <UserNotification
          type="warning"
          message={t(
            'manage.resources.chatbotKnowledgeBaseRedactedUnavailable'
          )}
          data={{ cy: 'chatbot-kb-redacted-unavailable' }}
        />
      ) : unavailableKnowledgeBase ? (
        <UserNotification
          type="warning"
          message={t('manage.resources.chatbotKnowledgeBaseOwnerReadRequired')}
          data={{ cy: 'chatbot-kb-owner-read-required' }}
        />
      ) : null}
      {hasUnavailableOptions ? (
        <UserNotification
          type="info"
          message={t('manage.resources.chatbotKnowledgeBaseUnavailableOptions')}
          data={{ cy: 'chatbot-kb-unavailable-options' }}
        />
      ) : null}
      <div className="flex flex-col items-end gap-3 sm:flex-row">
        <div className="w-full flex-1">
          <SelectField
            label={t('manage.resources.knowledgeBase')}
            items={selectItems}
            value={selectedValue}
            onChange={handleSelect}
            placeholder={t(
              'manage.resources.chatbotKnowledgeBaseSelectPlaceholder'
            )}
            disabled={mutating || selectItems.length === 0}
            data={{ cy: 'chatbot-kb-select' }}
          />
        </div>
        {!connectsOnSelect || canConnect ? (
          // Without a live effect the button only remains to retry a
          // connection that failed.
          <Button
            primary
            disabled={!canConnect}
            onClick={handleConnect}
            data={{ cy: 'chatbot-kb-connect' }}
          >
            <Button.Label>
              {retrying
                ? t('manage.resources.chatbotKnowledgeBaseRetryConnection')
                : replacing
                  ? t('manage.resources.chatbotKnowledgeBaseReplace')
                  : t('manage.resources.chatbotKnowledgeBaseConnect')}
            </Button.Label>
          </Button>
        ) : null}
        {connectedKnowledgeBase &&
        (!connectsOnSelect ||
          redactedKnowledgeBase ||
          unavailableKnowledgeBase) ? (
          <Button
            disabled={mutating}
            onClick={() => handleDisconnect(connectedKnowledgeBase)}
            data={{ cy: 'chatbot-kb-disconnect' }}
          >
            <Button.Label>
              {t('manage.resources.chatbotKnowledgeBaseDisconnect')}
            </Button.Label>
          </Button>
        ) : null}
        <Button
          disabled={mutating}
          onClick={() => setCreateOpen(true)}
          data={{ cy: 'chatbot-kb-create' }}
        >
          <Button.Label>{t('kb.create')}</Button.Label>
        </Button>
      </div>
      {unconnectedKb ? (
        <UserNotification
          type="error"
          message={t(
            'manage.resources.chatbotKnowledgeBaseCreatedNotConnected',
            { kbName: unconnectedKb.name }
          )}
          data={{ cy: 'chatbot-kb-created-not-connected' }}
        />
      ) : null}
      {replacing && !multiple && !connectsOnSelect ? (
        <UserNotification
          type="warning"
          message={
            connectedKnowledgeBase?.name
              ? t('manage.resources.chatbotKnowledgeBaseReplacementWarning', {
                  kbName: connectedKnowledgeBase.name,
                })
              : t(
                  'manage.resources.chatbotKnowledgeBaseReplacementHiddenWarning'
                )
          }
          data={{ cy: 'chatbot-kb-replacement-warning' }}
        />
      ) : null}
      {connectOnSelect && readableConnectedKnowledgeBase ? (
        <KnowledgeBaseCard
          chatbotId={chatbotId}
          knowledgeBase={readableConnectedKnowledgeBase}
          addFilesRef={addFilesRef}
          onAddFiles={
            readableConnectedKnowledgeBase.canEdit
              ? () => {
                  addResourceTriggerRef.current =
                    document.activeElement as HTMLElement
                  setAddResourceKb(readableConnectedKnowledgeBase)
                }
              : undefined
          }
        />
      ) : null}
      {createOpen ? (
        <CreateKnowledgeBaseModal
          onClose={() => setCreateOpen(false)}
          onCreated={handleCreated}
          proposedLanguage={proposedLanguage}
          proposedName={connectOnSelect ? proposedKnowledgeBaseName : undefined}
        />
      ) : null}
      {addResourceKb ? (
        <KnowledgeBaseAddResourceModal
          kbId={addResourceKb.id}
          kbName={addResourceKb.name}
          triggerRef={addResourceTriggerRef}
          onClose={() => {
            setAddResourceKb(undefined)
            if (!addResourceTriggerRef.current) {
              window.requestAnimationFrame(() =>
                addFilesRef.current?.querySelector('button')?.focus()
              )
            }
          }}
          onResourceCreated={refreshMaterials}
        />
      ) : null}
    </div>
  )
}

export default ChatbotKnowledgeBaseSetup
