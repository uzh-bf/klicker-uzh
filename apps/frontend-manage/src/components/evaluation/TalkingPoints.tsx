import { faComments } from '@fortawesome/free-regular-svg-icons'
import { ElementInstanceEvaluation } from '@klicker-uzh/graphql/dist/ops'
import { Markdown } from '@klicker-uzh/markdown'
import type { ManageTalkingPoints } from '@klicker-uzh/types'
import { Button, Modal } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { requestManageSuggestions } from '../../lib/manageSuggestions'

type ChoicesEvaluation = Extract<
  ElementInstanceEvaluation,
  { __typename?: 'ChoicesActivityEvaluationData' }
>

/** Only the question and its aggregated counts are sent to the model. */
function TalkingPoints({ evaluation }: { evaluation: ChoicesEvaluation }) {
  const t = useTranslations()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<'RATE_LIMITED' | 'FAILED'>()
  const [result, setResult] = useState<ManageTalkingPoints>()
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortControllerRef.current?.abort(), [])

  const requestTalkingPoints = async () => {
    abortControllerRef.current?.abort()
    const abortController = new AbortController()
    abortControllerRef.current = abortController

    setLoading(true)
    setError(undefined)
    setResult(undefined)
    const response = await requestManageSuggestions(
      {
        task: 'talkingPoints',
        type: evaluation.type as 'SC' | 'MC' | 'KPRIM',
        content: evaluation.content,
        explanation: evaluation.explanation ?? null,
        totalAnswers: evaluation.results.totalAnswers,
        options: evaluation.results.choices.map((choice) => ({
          text: choice.value,
          correct: evaluation.hasSampleSolution
            ? (choice.correct ?? false)
            : null,
          count: choice.count,
        })),
      },
      abortController.signal
    )
    if (abortController.signal.aborted) return

    setLoading(false)
    if (response.ok) setResult(response.suggestions)
    else setError(response.error)
  }

  return (
    <>
      <Button
        className={{ root: 'h-8 text-sm' }}
        onClick={() => {
          setOpen(true)
          void requestTalkingPoints()
        }}
        data={{ cy: 'open-talking-points' }}
      >
        <Button.Icon icon={faComments} />
        <Button.Label>
          {t('manage.evaluation.talkingPoints.title')}
        </Button.Label>
      </Button>
      <Modal
        open={open}
        onClose={() => {
          abortControllerRef.current?.abort()
          setOpen(false)
        }}
        title={t('manage.evaluation.talkingPoints.title')}
        className={{ content: 'max-w-2xl' }}
      >
        <div
          aria-live="polite"
          className="flex flex-col gap-3"
          data-cy="talking-points"
        >
          {loading ? (
            <p>{t('manage.evaluation.talkingPoints.loading')}</p>
          ) : null}
          {error ? (
            <div role="alert" className="flex flex-col items-start gap-2">
              <p className="text-red-700">
                {error === 'RATE_LIMITED'
                  ? t('manage.evaluation.talkingPoints.rateLimited')
                  : t('manage.evaluation.talkingPoints.failed')}
              </p>
              <Button
                onClick={() => void requestTalkingPoints()}
                data={{ cy: 'retry-talking-points' }}
              >
                {t('manage.evaluation.talkingPoints.retry')}
              </Button>
            </div>
          ) : null}
          {result ? (
            <>
              <ul className="ml-5 flex list-disc flex-col gap-2">
                {result.talkingPoints.map((point) => (
                  <li key={point}>
                    <Markdown content={point} />
                  </li>
                ))}
              </ul>
              {result.followUpQuestion ? (
                <div>
                  <h3 className="font-bold">
                    {t('manage.evaluation.talkingPoints.followUp')}
                  </h3>
                  <Markdown content={result.followUpQuestion} />
                </div>
              ) : null}
            </>
          ) : null}
          <p className="text-sm text-slate-600">
            {t('manage.evaluation.talkingPoints.disclaimer')}
          </p>
        </div>
      </Modal>
    </>
  )
}

export default TalkingPoints
