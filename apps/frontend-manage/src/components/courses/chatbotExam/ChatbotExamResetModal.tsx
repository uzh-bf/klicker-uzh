import { ApolloError, useMutation, useQuery } from '@apollo/client'
import {
  ChatConversationResetMode,
  type FChatbotExamStudentFragment,
  MResetChatbotExamConversationDocument,
  QGetChatbotExamConversationDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { resolveExamEnd } from '@klicker-uzh/util/exam-window'
import { Modal, NumberField, UserNotification } from '@uzh-bf/design-system'
import { useFormatter, useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { EXAM_TIME_ZONE } from '../../resources/chatbots/examScheduleTime'

const REASON_MAX_LENGTH = 500

type ExamSchedule = {
  opensAt?: string | null
  closesAt?: string | null
  durationMinutes?: number | null
}

const toDate = (value: string | null | undefined) =>
  value ? new Date(value) : null

const errorCode = (error: unknown) =>
  error instanceof ApolloError
    ? error.graphQLErrors[0]?.extensions?.code
    : undefined

/**
 * Resets the conversation of one student: choose what to remove, see exactly
 * what that is and when the student's time ends then, and confirm it with a
 * reason. The server refuses if the conversation changed since it was loaded.
 */
function ChatbotExamResetModal({
  courseId,
  chatbotId,
  participantId,
  student,
  schedule,
  now,
  onReset,
  onClose,
}: {
  courseId: string
  chatbotId: string
  participantId: string
  student: Pick<FChatbotExamStudentFragment, 'email'>
  schedule: ExamSchedule
  /** Server time of the latest refresh. */
  now: Date
  onReset: () => void
  onClose: () => void
}) {
  const t = useTranslations()
  const formatter = useFormatter()
  const reasonId = useId()
  const [mode, setMode] = useState(ChatConversationResetMode.LastQuestions)
  const [questionCount, setQuestionCount] = useState('1')
  const [extraMinutes, setExtraMinutes] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const {
    data,
    error: loadingError,
    refetch,
  } = useQuery(QGetChatbotExamConversationDocument, {
    variables: { courseId, chatbotId, participantId },
    fetchPolicy: 'no-cache',
  })
  const [resetConversation, { loading: resetting }] = useMutation(
    MResetChatbotExamConversationDocument
  )
  const conversation = data?.chatbotExamConversation

  const time = (value: Date | string) =>
    formatter.dateTime(new Date(value), {
      timeStyle: 'short',
      timeZone: EXAM_TIME_ZONE,
    })
  const title = t('manage.chatbotExam.reset.title', {
    student: student.email ?? '',
  })

  if (done) {
    return (
      <Modal
        open
        onClose={onClose}
        title={title}
        primaryLabel={t('shared.generic.close')}
        onPrimaryAction={onClose}
        dataPrimaryAction={{ cy: 'chatbot-exam-reset-close' }}
        className={{ content: 'h-max max-w-2xl' }}
      >
        <UserNotification
          type="success"
          message={t('manage.chatbotExam.reset.done')}
          data={{ cy: 'chatbot-exam-reset-done' }}
        />
      </Modal>
    )
  }

  if (!conversation) {
    return (
      <Modal
        open
        onClose={onClose}
        title={title}
        className={{ content: 'h-max max-w-2xl' }}
      >
        {loadingError || data ? (
          <UserNotification
            type="error"
            message={t('manage.chatbotExam.reset.loadingError')}
          />
        ) : (
          <Loader />
        )}
      </Modal>
    )
  }

  const { questions, maxExtraMinutes, extraTimeMinutes } = conversation
  const startOver = mode === ChatConversationResetMode.StartOver
  const count = startOver ? questions.length : Number(questionCount)
  const countValid =
    startOver ||
    (Number.isInteger(count) && count >= 1 && count <= questions.length)
  const removed = countValid ? questions.slice(questions.length - count) : []
  const added = Number(extraMinutes)
  const addedValid =
    Number.isInteger(added) && added >= 0 && added <= maxExtraMinutes

  const settings = {
    opensAt: toDate(schedule.opensAt),
    closesAt: toDate(schedule.closesAt),
    durationMinutes: schedule.durationMinutes ?? null,
  }
  // Without any question left, the time starts again with the next one.
  const restarts = removed.length === questions.length
  const endBefore = resolveExamEnd(
    settings,
    extraTimeMinutes,
    toDate(conversation.startedAt)
  )
  const endAfter = resolveExamEnd(
    settings,
    extraTimeMinutes + (addedValid ? added : 0),
    restarts ? now : toDate(conversation.startedAt)
  )

  const submit = async () => {
    setError(null)
    try {
      const result = await resetConversation({
        variables: {
          courseId,
          chatbotId,
          participantId,
          mode,
          questions: startOver ? null : count,
          version: conversation.version,
          reason: reason.trim(),
          extraMinutes: added,
        },
      })
      if (!result.data?.resetChatbotExamConversation) {
        setError(t('manage.chatbotExam.reset.failed'))
        return
      }
      setDone(true)
      onReset()
    } catch (resetError) {
      const code = errorCode(resetError)
      if (code === 'CONVERSATION_CHANGED' || code === 'ANSWER_IN_PROGRESS') {
        setError(t('manage.chatbotExam.reset.changed'))
        await refetch().catch(() => undefined)
      } else {
        setError(t('manage.chatbotExam.reset.failed'))
      }
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      primaryLabel={t('manage.chatbotExam.reset.confirm', {
        count: removed.length,
      })}
      primaryButtonStyle="destructive"
      primaryLoading={resetting}
      primaryDisabled={
        conversation.answerRunning ||
        removed.length === 0 ||
        !addedValid ||
        reason.trim() === ''
      }
      onPrimaryAction={() => void submit()}
      dataPrimaryAction={{ cy: 'chatbot-exam-reset-confirm' }}
      secondaryLabel={t('shared.generic.cancel')}
      onSecondaryAction={onClose}
      dataSecondaryAction={{ cy: 'chatbot-exam-reset-cancel' }}
      className={{ content: 'h-max max-h-[90vh] max-w-2xl overflow-y-auto' }}
    >
      <div className="flex flex-col gap-5">
        <p className="text-sm text-slate-600">
          {t('manage.chatbotExam.reset.description')}
        </p>

        {conversation.answerRunning ? (
          <UserNotification
            type="warning"
            message={t('manage.chatbotExam.reset.answerRunning')}
            data={{ cy: 'chatbot-exam-reset-answer-running' }}
          />
        ) : null}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">
            {t('manage.chatbotExam.reset.mode')}
          </legend>
          {(
            [
              ChatConversationResetMode.LastQuestions,
              ChatConversationResetMode.StartOver,
            ] as const
          ).map((option) => (
            <label key={option} className="flex items-start gap-2">
              <input
                type="radio"
                name="chatbot-exam-reset-mode"
                className="mt-1"
                checked={mode === option}
                onChange={() => setMode(option)}
                data-cy={`chatbot-exam-reset-mode-${option}`}
              />
              <span>
                {t(`manage.chatbotExam.reset.modes.${option}`)}
                <span className="block text-sm text-slate-600">
                  {t(`manage.chatbotExam.reset.modeHints.${option}`)}
                </span>
              </span>
            </label>
          ))}
          {startOver ? null : (
            <NumberField
              value={questionCount}
              onChange={setQuestionCount}
              label={t('manage.chatbotExam.reset.questionCount', {
                total: questions.length,
              })}
              precision={0}
              min={1}
              max={questions.length}
              className={{ field: 'w-24' }}
              data={{ cy: 'chatbot-exam-reset-question-count' }}
            />
          )}
        </fieldset>

        <section>
          <h3 className="mb-1 font-medium">
            {t('manage.chatbotExam.reset.removed')}
          </h3>
          <ul
            className="max-h-48 divide-y divide-slate-200 overflow-y-auto rounded-md border border-slate-200 text-sm"
            data-cy="chatbot-exam-reset-removed"
          >
            {removed.map((question) => (
              <li key={question.id} className="flex gap-3 px-3 py-2">
                <span className="shrink-0 tabular-nums">
                  {time(question.askedAt)}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {question.preview}
                </span>
                <span className="shrink-0 text-slate-600">
                  {t(`manage.chatbotExam.reset.outcomes.${question.outcome}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          {maxExtraMinutes > 0 ? (
            <NumberField
              value={extraMinutes}
              onChange={setExtraMinutes}
              label={t('manage.chatbotExam.reset.extraMinutes', {
                max: maxExtraMinutes,
              })}
              precision={0}
              min={0}
              max={maxExtraMinutes}
              className={{ field: 'w-24' }}
              data={{ cy: 'chatbot-exam-reset-extra-minutes' }}
            />
          ) : null}
          <p className="mt-2 text-sm" data-cy="chatbot-exam-reset-end">
            {endBefore || endAfter
              ? t(
                  restarts
                    ? 'manage.chatbotExam.reset.endRestarts'
                    : 'manage.chatbotExam.reset.end',
                  {
                    before: endBefore ? time(endBefore) : '—',
                    after: endAfter ? time(endAfter) : '—',
                  }
                )
              : t('manage.chatbotExam.reset.noEnd')}
          </p>
          {endAfter && endAfter <= now ? (
            <UserNotification
              type="warning"
              message={t('manage.chatbotExam.reset.endPassed')}
              className={{ root: 'mt-2' }}
              data={{ cy: 'chatbot-exam-reset-end-passed' }}
            />
          ) : null}
        </section>

        <div>
          <label htmlFor={reasonId} className="mb-1 block font-medium">
            {t('manage.chatbotExam.reset.reason')}
          </label>
          <textarea
            id={reasonId}
            aria-describedby={`${reasonId}-hint`}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            rows={2}
            maxLength={REASON_MAX_LENGTH}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            data-cy="chatbot-exam-reset-reason"
          />
          <p id={`${reasonId}-hint`} className="text-xs text-slate-600">
            {t('manage.chatbotExam.reset.reasonHint')}
          </p>
        </div>

        {error ? (
          <UserNotification
            type="error"
            message={error}
            data={{ cy: 'chatbot-exam-reset-error' }}
          />
        ) : null}
      </div>
    </Modal>
  )
}

export default ChatbotExamResetModal
