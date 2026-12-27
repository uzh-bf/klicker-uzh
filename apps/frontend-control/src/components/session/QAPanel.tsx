import { useMutation } from '@apollo/client'
import { faArrowUp, faCheck } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  ChangeLiveQuizSettingsDocument,
  DeleteFeedbackDocument,
  GetControlLiveQuizFeedbacksDocument,
  type GetControlLiveQuizFeedbacksQuery,
  PinFeedbackDocument,
  PublishFeedbackDocument,
  ResolveFeedbackDocument,
  RespondToFeedbackDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { Button, Switch } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import ResponsiveSheet from '../common/ResponsiveSheet'
import {
  cardClass,
  dangerButtonClass,
  outlineButtonClass,
  primaryButtonClass,
  sheetButtonClass,
  smallButtonClass,
} from '../common/styles'

type QAData = NonNullable<
  GetControlLiveQuizFeedbacksQuery['controlLiveQuizFeedbacks']
>
type Question = NonNullable<QAData['feedbacks']>[number]
type Filter = 'pending' | 'open' | 'answered'

// questions asked within this window are flagged as new
const NEW_QUESTION_MS = 2 * 60 * 1000

function questionState(question: Question): Filter {
  if (question.isResolved) return 'answered'
  return question.isPublished ? 'open' : 'pending'
}

// without moderation there is nothing to review; otherwise default to the
// review list while it has entries
function resolveFilter(
  filter: Filter | null,
  isModerationEnabled: boolean,
  pendingCount: number
): Filter {
  if (filter && (filter !== 'pending' || isModerationEnabled)) return filter
  if (isModerationEnabled && pendingCount > 0) return 'pending'
  return 'open'
}

function QuestionCard({
  question,
  quizId,
  now,
  onDelete,
  unavailable,
  runAction,
}: {
  question: Question
  quizId: string
  now: number
  onDelete: (question: Question) => void
  unavailable: boolean
  runAction: (action: () => Promise<unknown>) => Promise<boolean>
}) {
  const t = useTranslations()
  const [composing, setComposing] = useState(false)
  const [answer, setAnswer] = useState('')

  // the returned flags update the normalized Feedback entry in the cache
  const [publishFeedback] = useMutation(PublishFeedbackDocument)
  const [pinFeedback] = useMutation(PinFeedbackDocument)
  const [resolveFeedback] = useMutation(ResolveFeedbackDocument)
  const [respondToFeedback, { loading: responding }] = useMutation(
    RespondToFeedbackDocument
  )

  const questionAge = (minutes: number) => {
    if (minutes === 0) return t('control.liveQuiz.qaJustNow')
    if (minutes < 60) return t('control.liveQuiz.qaMinutesAgo', { minutes })
    return t('control.liveQuiz.qaHoursAgo', { hours: Math.floor(minutes / 60) })
  }
  const state = questionState(question)
  const minutes = Math.max(
    0,
    Math.floor((now - new Date(question.createdAt).getTime()) / 60000)
  )
  const isNew =
    state !== 'answered' &&
    now - new Date(question.createdAt).getTime() < NEW_QUESTION_MS
  const variables = { id: question.id, liveQuizId: quizId }
  const outline = `${smallButtonClass} ${outlineButtonClass}`

  return (
    <div
      className={twMerge(
        cardClass,
        'p-3.5',
        question.isPinned && state === 'open' && 'border-ctrl-accent',
        isNew && !question.isPinned && 'border-ctrl-danger'
      )}
      data-cy={`qa-question-${question.id}`}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-8 flex-col items-center pt-0.5">
          <FontAwesomeIcon
            icon={faArrowUp}
            aria-hidden
            className="text-ctrl-accent h-4 w-4"
          />
          <b
            aria-hidden
            className="text-ctrl-ink text-[0.9375rem] tabular-nums"
          >
            {question.votes}
          </b>
          <span className="sr-only">
            {t('control.liveQuiz.qaVotes', { count: question.votes })}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-ctrl-ink text-[0.9375rem] leading-[1.4] break-words">
            {question.content}
          </div>
          <div className="text-ctrl-muted mt-1 flex flex-wrap gap-2 text-[0.8125rem]">
            <span>{questionAge(minutes)}</span>
            {question.isPinned && state === 'open' && (
              <span className="text-ctrl-accent font-semibold">
                · {t('control.liveQuiz.qaPinned')}
              </span>
            )}
            {isNew && (
              <span className="text-ctrl-danger font-semibold">
                · {t('control.liveQuiz.qaNew')}
              </span>
            )}
          </div>
          {question.responses?.map((response) => (
            <div
              key={response.id}
              className="bg-ctrl-bg text-ctrl-ink-2 mt-2 rounded-md px-2.5 py-2 text-sm break-words"
            >
              <b className="text-ctrl-ink">{t('control.liveQuiz.qaAnswer')}</b>{' '}
              {response.content}
            </div>
          ))}
        </div>
      </div>

      {composing ? (
        <div className="mt-3 flex flex-col gap-2">
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={3}
            // biome-ignore lint/a11y/noAutofocus: opened by an explicit tap on "Antworten"
            autoFocus
            aria-label={t('control.liveQuiz.qaAnswerPlaceholder')}
            placeholder={t('control.liveQuiz.qaAnswerPlaceholder')}
            data-cy={`qa-answer-input-${question.id}`}
            className="border-ctrl-accent text-ctrl-ink bg-ctrl-surface resize-y rounded-md border p-2.5 text-base focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              onClick={() => setComposing(false)}
              className={{ root: outline }}
              data={{ cy: `qa-answer-cancel-${question.id}` }}
            >
              {t('shared.generic.cancel')}
            </Button>
            <Button
              loading={responding}
              disabled={unavailable || !answer.trim()}
              onClick={async () => {
                const sent = await runAction(async () => {
                  const { data } = await respondToFeedback({
                    variables: { ...variables, responseContent: answer.trim() },
                  })
                  if (data?.respondToFeedback?.id !== question.id) {
                    throw new Error('Feedback response was not confirmed')
                  }
                })
                if (sent) {
                  setComposing(false)
                  setAnswer('')
                }
              }}
              className={{ root: `${smallButtonClass} ${primaryButtonClass}` }}
              data={{ cy: `qa-answer-send-${question.id}` }}
            >
              {t('control.liveQuiz.qaSend')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {state === 'pending' && (
            <>
              <Button
                disabled={unavailable}
                onClick={() =>
                  runAction(() =>
                    publishFeedback({
                      variables: { ...variables, isPublished: true },
                      optimisticResponse: {
                        publishFeedback: {
                          __typename: 'Feedback',
                          id: question.id,
                          isPublished: true,
                        },
                      },
                    })
                  )
                }
                className={{
                  root: `${smallButtonClass} ${primaryButtonClass} gap-1.5`,
                }}
                data={{ cy: `qa-publish-${question.id}` }}
              >
                <FontAwesomeIcon icon={faCheck} className="h-3.5 w-3.5" />
                {t('control.liveQuiz.qaPublish')}
              </Button>
              <Button
                disabled={unavailable}
                onClick={() => onDelete(question)}
                className={{ root: outline }}
                data={{ cy: `qa-reject-${question.id}` }}
              >
                {t('control.liveQuiz.qaReject')}
              </Button>
            </>
          )}
          {state === 'open' && (
            <>
              <Button
                disabled={unavailable}
                onClick={() => setComposing(true)}
                className={{ root: outline }}
                data={{ cy: `qa-respond-${question.id}` }}
              >
                {t('control.liveQuiz.qaRespond')}
              </Button>
              <Button
                disabled={unavailable}
                onClick={() =>
                  runAction(() =>
                    resolveFeedback({
                      variables: { ...variables, isResolved: true },
                      optimisticResponse: {
                        resolveFeedback: {
                          __typename: 'Feedback',
                          id: question.id,
                          isResolved: true,
                        },
                      },
                    })
                  )
                }
                className={{ root: `${outline} gap-1.5` }}
                data={{ cy: `qa-resolve-${question.id}` }}
              >
                <FontAwesomeIcon icon={faCheck} className="h-3.5 w-3.5" />
                {t('control.liveQuiz.qaResolve')}
              </Button>
              <Button
                disabled={unavailable}
                onClick={() =>
                  runAction(() =>
                    pinFeedback({
                      variables: { ...variables, isPinned: !question.isPinned },
                      optimisticResponse: {
                        pinFeedback: {
                          __typename: 'Feedback',
                          id: question.id,
                          isPinned: !question.isPinned,
                        },
                      },
                    })
                  )
                }
                className={{ root: outline }}
                data={{ cy: `qa-pin-${question.id}` }}
              >
                {question.isPinned
                  ? t('control.liveQuiz.qaUnpin')
                  : t('control.liveQuiz.qaPin')}
              </Button>
              <Button
                disabled={unavailable}
                onClick={() => onDelete(question)}
                className={{ root: `${outline} text-ctrl-muted` }}
                data={{ cy: `qa-hide-${question.id}` }}
              >
                {t('control.liveQuiz.qaHide')}
              </Button>
            </>
          )}
          {state === 'answered' && (
            <Button
              disabled={unavailable}
              onClick={() =>
                runAction(() =>
                  resolveFeedback({
                    variables: { ...variables, isResolved: false },
                    optimisticResponse: {
                      resolveFeedback: {
                        __typename: 'Feedback',
                        id: question.id,
                        isResolved: false,
                      },
                    },
                  })
                )
              }
              className={{ root: outline }}
              data={{ cy: `qa-reopen-${question.id}` }}
            >
              {t('control.liveQuiz.qaReopen')}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

interface QAPanelProps {
  quizId: string
  data: QAData
  unavailable: boolean
  runAction: (action: () => Promise<unknown>) => Promise<boolean>
}

// Live Q&A moderation: approve, answer, pin, resolve and remove questions
function QAPanel({ quizId, data, unavailable, runAction }: QAPanelProps) {
  const t = useTranslations()
  const filterRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [filter, setFilter] = useState<Filter | null>(null)
  // the question stays set while the sheet animates closed
  const [deleting, setDeleting] = useState<Question | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const confirmDelete = (question: Question) => {
    setDeleting(question)
    setDeleteOpen(true)
  }
  const [confirmModerationOff, setConfirmModerationOff] = useState(false)
  // clock for the relative times and the "new" flag
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(interval)
  }, [])

  const [changeSettings, { loading: changingSettings }] = useMutation(
    ChangeLiveQuizSettingsDocument,
    // switching moderation off publishes pending questions on the server
    { refetchQueries: [GetControlLiveQuizFeedbacksDocument] }
  )
  const [deleteFeedback, { loading: deletingFeedback }] = useMutation(
    DeleteFeedbackDocument,
    { refetchQueries: [GetControlLiveQuizFeedbacksDocument] }
  )

  const { isLiveQAEnabled, isModerationEnabled } = data
  const questions = data.feedbacks ?? []
  const counts = { pending: 0, open: 0, answered: 0 }
  for (const question of questions) counts[questionState(question)]++

  // without moderation there is nothing to review; otherwise default to the
  // review list while it has entries
  const activeFilter = resolveFilter(
    filter,
    isModerationEnabled,
    counts.pending
  )
  const filters: Filter[] = isModerationEnabled
    ? ['pending', 'open', 'answered']
    : ['open', 'answered']
  const filterLabels: Record<Filter, string> = {
    pending: t('control.liveQuiz.qaFilterPending'),
    open: t('control.liveQuiz.qaFilterOpen'),
    answered: t('control.liveQuiz.qaFilterAnswered'),
  }
  const selectFilter = (index: number) => {
    const entry = filters[index]
    if (!entry) return

    setFilter(entry)
    filterRefs.current[index]?.focus()
  }
  const onFilterKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = filters.indexOf(activeFilter)
    let nextIndex: number

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % filters.length
        break
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + filters.length) % filters.length
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = filters.length - 1
        break
      default:
        return
    }

    event.preventDefault()
    selectFilter(nextIndex)
  }

  // pinned first, then by votes; the review list stays in arrival order
  const list = questions
    .filter((question) => questionState(question) === activeFilter)
    .sort((a, b) => {
      if (activeFilter === 'pending') return 0
      if (activeFilter === 'answered') {
        return (
          new Date(b.resolvedAt ?? 0).getTime() -
          new Date(a.resolvedAt ?? 0).getTime()
        )
      }
      return Number(b.isPinned) - Number(a.isPinned) || b.votes - a.votes
    })

  const setModeration = (isModerationEnabled: boolean) =>
    runAction(() =>
      changeSettings({ variables: { id: quizId, isModerationEnabled } })
    )

  return (
    <div className="flex flex-col gap-3" data-cy="qa-panel">
      <div className={twMerge(cardClass, 'flex flex-col gap-3 px-4 py-3')}>
        <div className="flex min-h-11 items-center gap-3">
          <label
            htmlFor="qa-enabled-switch"
            className={twMerge(
              'text-ctrl-ink flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col justify-center py-2',
              changingSettings && 'cursor-not-allowed'
            )}
          >
            <span className="text-[0.9375rem] font-bold">
              {t('control.liveQuiz.qaEnabled')}
            </span>
            <span className="text-ctrl-muted text-[0.8125rem]">
              {isLiveQAEnabled
                ? t('control.liveQuiz.qaEnabledHint')
                : t('control.liveQuiz.qaDisabledHint')}
            </span>
          </label>
          <Switch
            checked={isLiveQAEnabled}
            disabled={unavailable || changingSettings}
            onCheckedChange={(value) =>
              runAction(() =>
                changeSettings({
                  variables: { id: quizId, isLiveQAEnabled: value },
                })
              )
            }
            id="qa-enabled-switch"
            className={{
              root: 'min-h-11',
              element:
                'min-h-11 flex items-center focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none',
            }}
            data={{ cy: 'qa-toggle-enabled' }}
          />
        </div>
        {isLiveQAEnabled && (
          <div className="border-ctrl-border flex min-h-11 items-center gap-3 border-t pt-3">
            <label
              htmlFor="qa-moderation-switch"
              className={twMerge(
                'text-ctrl-ink flex min-h-11 min-w-0 flex-1 cursor-pointer flex-col justify-center py-2',
                changingSettings && 'cursor-not-allowed'
              )}
            >
              <span className="text-[0.9375rem] font-bold">
                {t('control.liveQuiz.qaModeration')}
              </span>
              <span className="text-ctrl-muted text-[0.8125rem]">
                {isModerationEnabled
                  ? t('control.liveQuiz.qaModerationOnHint')
                  : t('control.liveQuiz.qaModerationOffHint')}
              </span>
            </label>
            <Switch
              checked={isModerationEnabled}
              disabled={unavailable || changingSettings}
              onCheckedChange={(value) => {
                // switching moderation off publishes everything still pending
                if (!value && counts.pending > 0) {
                  setConfirmModerationOff(true)
                } else {
                  void setModeration(value)
                }
              }}
              id="qa-moderation-switch"
              className={{
                root: 'min-h-11',
                element:
                  'min-h-11 flex items-center focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none',
              }}
              data={{ cy: 'qa-toggle-moderation' }}
            />
          </div>
        )}
      </div>

      {(isLiveQAEnabled || questions.length > 0) && (
        <>
          <div
            role="tablist"
            aria-label={t('control.liveQuiz.qaEnabled')}
            onKeyDown={onFilterKeyDown}
            className="flex flex-wrap gap-1"
          >
            {filters.map((entry, index) => {
              const active = entry === activeFilter
              return (
                <button
                  key={entry}
                  ref={(node) => {
                    filterRefs.current[index] = node
                  }}
                  id={`qa-filter-tab-${entry}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`qa-filter-panel-${entry}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => selectFilter(index)}
                  data-cy={`qa-filter-${entry}`}
                  className={twMerge(
                    'border-ctrl-border text-ctrl-ink-2 bg-ctrl-surface min-h-11 min-w-0 flex-[1_1_auto] rounded-md border px-2 py-2.5 text-sm font-semibold [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none',
                    active && 'border-ctrl-accent bg-ctrl-hair text-ctrl-accent'
                  )}
                >
                  {`${filterLabels[entry]} (${counts[entry]})`}
                </button>
              )
            })}
          </div>

          <div
            role="tabpanel"
            id={`qa-filter-panel-${activeFilter}`}
            aria-labelledby={`qa-filter-tab-${activeFilter}`}
            className="flex flex-col gap-3"
          >
            {list.length > 0 ? (
              list.map((question) => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  unavailable={unavailable}
                  runAction={runAction}
                  quizId={quizId}
                  now={now}
                  onDelete={confirmDelete}
                />
              ))
            ) : (
              <div
                className="text-ctrl-muted p-6 text-center text-sm"
                data-cy="qa-empty"
              >
                {t('control.liveQuiz.qaEmpty')}
              </div>
            )}
          </div>
        </>
      )}

      <ResponsiveSheet
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('control.liveQuiz.qaDeleteTitle')}
        dataCy="qa-delete-sheet"
        actions={
          <>
            <Button
              onClick={() => setDeleteOpen(false)}
              className={{ root: `${sheetButtonClass} ${outlineButtonClass}` }}
              data={{ cy: 'qa-delete-cancel' }}
            >
              {t('shared.generic.cancel')}
            </Button>
            <Button
              disabled={unavailable}
              loading={deletingFeedback}
              onClick={async () => {
                if (!deleting) return
                const ok = await runAction(() =>
                  deleteFeedback({
                    variables: { id: deleting.id, liveQuizId: quizId },
                  })
                )
                // keep the sheet open on failure so the user can retry
                if (ok) setDeleteOpen(false)
              }}
              className={{ root: `${sheetButtonClass} ${dangerButtonClass}` }}
              data={{ cy: 'qa-delete-confirm' }}
            >
              {t('control.liveQuiz.qaDeleteConfirm')}
            </Button>
          </>
        }
      >
        {deleting && (
          <>
            <p className="text-ctrl-ink bg-ctrl-bg mb-3 rounded-md p-3 text-[0.9375rem] break-words">
              {deleting.content}
            </p>
            <p>{t('control.liveQuiz.qaDeleteBody')}</p>
          </>
        )}
      </ResponsiveSheet>

      <ResponsiveSheet
        open={confirmModerationOff}
        onClose={() => setConfirmModerationOff(false)}
        title={t('control.liveQuiz.qaModerationOffTitle')}
        dataCy="qa-moderation-off-sheet"
        actions={
          <>
            <Button
              onClick={() => setConfirmModerationOff(false)}
              className={{ root: `${sheetButtonClass} ${outlineButtonClass}` }}
              data={{ cy: 'qa-moderation-off-cancel' }}
            >
              {t('shared.generic.cancel')}
            </Button>
            <Button
              disabled={unavailable}
              loading={changingSettings}
              onClick={async () => {
                const ok = await setModeration(false)
                if (ok) setConfirmModerationOff(false)
              }}
              className={{ root: `${sheetButtonClass} ${primaryButtonClass}` }}
              data={{ cy: 'qa-moderation-off-confirm' }}
            >
              {t('control.liveQuiz.qaModerationOffConfirm')}
            </Button>
          </>
        }
      >
        {t('control.liveQuiz.qaModerationOffBody', { count: counts.pending })}
      </ResponsiveSheet>
    </div>
  )
}

export default QAPanel
