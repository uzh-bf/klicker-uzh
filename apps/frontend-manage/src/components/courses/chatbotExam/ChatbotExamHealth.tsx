import {
  ChatbotExamHealthState,
  type QGetChatbotExamMonitorQuery,
} from '@klicker-uzh/graphql/dist/ops'
import { useFormatter, useTranslations } from 'next-intl'
import { twMerge } from 'tailwind-merge'

const SUPPORT_EMAIL = 'klicker@df.uzh.ch'

const HEALTH_STYLES: Record<ChatbotExamHealthState, string> = {
  [ChatbotExamHealthState.NoAnswers]: 'border-slate-300 bg-slate-50',
  [ChatbotExamHealthState.Normal]: 'border-green-600 bg-green-50',
  [ChatbotExamHealthState.Slow]: 'border-amber-500 bg-amber-50',
  [ChatbotExamHealthState.Disrupted]: 'border-red-600 bg-red-50',
}

/** Whether the exam is running normally, with the numbers for IT folded away. */
function ChatbotExamHealth({
  health,
}: {
  health: NonNullable<
    QGetChatbotExamMonitorQuery['chatbotExamMonitor']
  >['health']
}) {
  const t = useTranslations()
  const formatter = useFormatter()
  const seconds = (value: number | null | undefined) =>
    value === null || value === undefined
      ? '—'
      : t('manage.chatbotExam.secondsValue', {
          seconds: formatter.number(value, { maximumFractionDigits: 1 }),
        })

  return (
    <section
      className={twMerge(
        'rounded-md border-l-4 px-4 py-3',
        HEALTH_STYLES[health.state]
      )}
      data-cy="chatbot-exam-health"
      data-state={health.state}
    >
      <p className="text-lg font-semibold" role="status">
        {t(`manage.chatbotExam.health.${health.state}`)}
      </p>
      {health.state !== ChatbotExamHealthState.NoAnswers ? (
        <p className="text-sm text-slate-700">
          {t('manage.chatbotExam.healthSummary', {
            completed: health.completed,
            failed: health.failed,
            interrupted: health.interrupted,
          })}{' '}
          {typeof health.p95Seconds === 'number'
            ? t('manage.chatbotExam.healthP95', {
                seconds: Math.ceil(health.p95Seconds),
              })
            : null}
        </p>
      ) : null}
      {health.state === ChatbotExamHealthState.Disrupted ? (
        <p className="mt-1 text-sm font-medium" data-cy="chatbot-exam-fallback">
          {t('manage.chatbotExam.fallback', { email: SUPPORT_EMAIL })}
        </p>
      ) : null}
      <details className="mt-2 text-sm">
        <summary
          className="cursor-pointer text-slate-600"
          data-cy="chatbot-exam-technical-details"
        >
          {t('manage.chatbotExam.technicalDetails')}
        </summary>
        <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2">
          {[
            {
              label: t('manage.chatbotExam.medianSeconds'),
              value: seconds(health.medianSeconds),
            },
            {
              label: t('manage.chatbotExam.p95Seconds'),
              value: seconds(health.p95Seconds),
            },
            {
              label: t('manage.chatbotExam.runningAnswers'),
              value: health.running,
            },
            {
              label: t('manage.chatbotExam.overdueAnswers'),
              value: health.overdue,
            },
            {
              label: t('manage.chatbotExam.servedModels'),
              value:
                health.servedModels
                  .map(({ modelId, answers }) =>
                    t('manage.chatbotExam.servedModelValue', {
                      model: modelId ?? t('manage.chatbotExam.unknownModel'),
                      answers,
                    })
                  )
                  .join(', ') || '—',
            },
          ].map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs text-slate-600">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  )
}

export default ChatbotExamHealth
