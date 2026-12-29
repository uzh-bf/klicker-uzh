import { useMutation, useQuery } from '@apollo/client'
import {
  AttachKbToChatbotWithKnowledgeBasesDocument,
  ChatbotStatus,
  DetachKbFromChatbotByBindingDocument,
  QGetKbChatbotBindingsWithSharingDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  Button,
  SelectField,
  Skeleton,
  UserNotification,
  toast,
} from '@uzh-bf/design-system'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import React, { useState } from 'react'
import { refreshAfterMutation } from '../refreshAfterMutation'

function KnowledgeBaseChatbotBindings({
  kbId,
  onChanged,
}: {
  kbId: string
  onChanged: () => Promise<unknown>
}) {
  const t = useTranslations()
  const [selectedChatbotId, setSelectedChatbotId] = useState<
    string | undefined
  >()
  const { data, loading, error } = useQuery(
    QGetKbChatbotBindingsWithSharingDocument,
    {
      variables: { kbId },
      fetchPolicy: 'network-only',
    }
  )
  const [attachKb, { loading: attaching }] = useMutation(
    AttachKbToChatbotWithKnowledgeBasesDocument
  )
  const [detachKb, { loading: detaching }] = useMutation(
    DetachKbFromChatbotByBindingDocument
  )
  const bindings = data?.getKbChatbotBindings ?? []
  const selectedBinding = bindings.find(
    ({ chatbotId }) => chatbotId === selectedChatbotId
  )
  const linkedBindings = bindings.filter(({ enabledKbs }) =>
    enabledKbs.some(({ id }) => id === kbId)
  )
  const replacementKb = selectedBinding?.enabledKbs.find(
    ({ id }) => id !== kbId
  )
  const replacing = replacementKb != null
  function replacementWarning() {
    if ((selectedBinding?.enabledKbs.length ?? 0) > 1) {
      return t('kb.chatbotReplacementAllWarning')
    }
    return replacementKb?.name
      ? t('kb.chatbotReplacementWarning', { kbName: replacementKb.name })
      : t('kb.chatbotReplacementHiddenWarning')
  }
  const mutating = attaching || detaching
  const summary = loading
    ? t('shared.generic.loading')
    : error
      ? t('kb.chatbotsLoadError')
      : linkedBindings.length > 0
        ? t('kb.linkedChatbots')
        : t('kb.noLinkedChatbots')

  const refetchQueries = [
    {
      query: QGetKbChatbotBindingsWithSharingDocument,
      variables: { kbId },
    },
  ]

  const handleAttach = async () => {
    if (!selectedBinding?.canAttach || mutating) return

    try {
      await attachKb({
        variables: { kbId, chatbotId: selectedBinding.chatbotId },
        refetchQueries,
      })
    } catch (mutationError) {
      console.error('Failed to attach KB to chatbot', mutationError)
      toast({ type: 'error', message: t('kb.chatbotAttachError') })
      return
    }

    await refreshAfterMutation(onChanged, 'KB chatbot bindings after attach')
    setSelectedChatbotId(undefined)
    toast({ type: 'success', message: t('kb.chatbotAttachSuccess') })
  }

  const handleDetach = async (chatbotId: string) => {
    if (mutating) return

    try {
      await detachKb({
        variables: { kbId, chatbotId },
        refetchQueries,
      })
    } catch (mutationError) {
      console.error('Failed to detach KB from chatbot', mutationError)
      toast({ type: 'error', message: t('kb.chatbotDetachError') })
      return
    }

    await refreshAfterMutation(onChanged, 'KB chatbot bindings after detach')
    toast({ type: 'success', message: t('kb.chatbotDetachSuccess') })
  }

  return (
    <details className="mt-6" data-cy="kb-chatbot-settings">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2">
        <span
          className="font-semibold text-slate-900"
          role="heading"
          aria-level={2}
        >
          {t('kb.chatbotsTitle')}
        </span>
        <span className="text-sm text-slate-600" data-cy="kb-chatbot-summary">
          {summary}
        </span>
        <span className="text-sm font-medium text-primary-100">
          {t('kb.configure')}
        </span>
      </summary>
      <section className="mt-3" data-cy="kb-chatbot-bindings">
        <p className="text-sm text-slate-600">{t('kb.chatbotsDescription')}</p>
        {/* The chatbot page checks current KB Read access for this link. */}
        <Link
          href={`/resources/chatbots?createForKb=${encodeURIComponent(kbId)}`}
          className="mt-2 inline-block text-sm font-medium text-primary-100 hover:underline"
          data-cy="kb-create-chatbot"
        >
          {t('manage.resources.chatbotKnowledgeBaseCreateChatbot')}
        </Link>

        {loading ? (
          <Skeleton
            className="mt-4 h-20 w-full motion-reduce:animate-none"
            aria-hidden="true"
          />
        ) : error ? (
          <UserNotification
            type="error"
            className={{ root: 'mt-4' }}
            message={t('kb.chatbotsLoadError')}
            data={{ cy: 'kb-chatbot-bindings-error' }}
          />
        ) : bindings.length === 0 ? (
          <UserNotification
            className={{ root: 'mt-4' }}
            message={t('kb.noChatbots')}
            data={{ cy: 'kb-chatbot-bindings-empty' }}
          />
        ) : (
          <>
            <div
              className="mt-4 flex flex-col items-end gap-3 sm:flex-row"
              data-cy="kb-chatbot-attach-form"
            >
              <div className="w-full flex-1">
                <SelectField
                  label={t('kb.chatbotSelectLabel')}
                  items={bindings.map((binding) => ({
                    value: binding.chatbotId,
                    label: binding.canAttach
                      ? binding.chatbotName
                      : t('kb.chatbotOwnerNeedsRead', {
                          name: binding.chatbotName,
                        }),
                    disabled: !binding.canAttach,
                  }))}
                  value={selectedChatbotId}
                  onChange={setSelectedChatbotId}
                  placeholder={t('kb.chatbotSelectPlaceholder')}
                  disabled={mutating}
                />
              </div>
              <Button
                primary
                disabled={!selectedBinding?.canAttach || mutating}
                onClick={handleAttach}
                data={{ cy: 'attach-kb-chatbot' }}
              >
                <Button.Label>
                  {replacing ? t('kb.replaceChatbot') : t('kb.attachChatbot')}
                </Button.Label>
              </Button>
            </div>

            {replacing ? (
              <UserNotification
                type="warning"
                className={{ root: 'mt-3' }}
                message={replacementWarning()}
                data={{ cy: 'kb-chatbot-replacement-warning' }}
              />
            ) : null}
            {/* Connections are not part of a chatbot revision, so a change for
                a published chatbot reaches students without review. */}
            {selectedBinding?.chatbotStatus === ChatbotStatus.Published ? (
              <UserNotification
                type="warning"
                className={{ root: 'mt-3' }}
                message={t('kb.chatbotLiveChangeWarning')}
                data={{ cy: 'kb-chatbot-live-change-warning' }}
              />
            ) : null}

            <div className="mt-5">
              <div className="text-sm font-medium text-slate-700">
                {t('kb.linkedChatbots')}
              </div>
              {linkedBindings.length === 0 ? (
                <p
                  className="mt-2 text-sm text-slate-600"
                  data-cy="kb-no-linked-chatbots"
                >
                  {t('kb.noLinkedChatbots')}
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-200">
                  {linkedBindings.map((binding) => (
                    <li
                      key={binding.chatbotId}
                      className="flex items-center justify-between gap-3 py-3"
                      data-cy={`kb-linked-chatbot-${binding.chatbotId}`}
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="break-words font-medium">
                          {binding.chatbotName}
                        </span>
                        {binding.chatbotStatus === ChatbotStatus.Published ? (
                          <span
                            className="text-sm text-amber-700"
                            data-cy={`kb-linked-chatbot-live-${binding.chatbotId}`}
                          >
                            {t('kb.linkedChatbotLiveNote')}
                          </span>
                        ) : null}
                      </span>
                      <Button
                        disabled={mutating}
                        onClick={() => handleDetach(binding.chatbotId)}
                        data={{ cy: `detach-kb-chatbot-${binding.chatbotId}` }}
                      >
                        <Button.Label>{t('kb.detachChatbot')}</Button.Label>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </section>
    </details>
  )
}

export default KnowledgeBaseChatbotBindings
