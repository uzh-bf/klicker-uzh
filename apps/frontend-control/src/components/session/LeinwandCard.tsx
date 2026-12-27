import { useMutation, useQuery } from '@apollo/client'
import { faLock, faPersonChalkboard } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  GetControlLiveQuizEvaluationDocument,
  GetLiveQuizEvaluationDisplayDocument,
  UpdateEvaluationDisplayDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  ACTIVE_CHART_TYPES,
  ChartType,
} from '@klicker-uzh/shared-components/src/constants'
import { Button, Switch } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import { refetchAfterPending } from '../../lib/apollo'
import { cardClass } from '../common/styles'

const PROJECTABLE_CHART_TYPES = [
  ChartType.BAR_CHART,
  ChartType.HISTOGRAM,
  ChartType.WORD_CLOUD,
  ChartType.TABLE,
]

interface LeinwandCardProps {
  quizId: string
  blockOrder: number
  selected: number
  live: boolean
  isAssessment?: boolean
  unavailable?: boolean
  runAction: (action: () => Promise<unknown>) => Promise<boolean>
}

// Controls the persisted evaluation display settings for the selected question.
function LeinwandCard({
  quizId,
  blockOrder,
  selected,
  live,
  isAssessment,
  unavailable = false,
  runAction,
}: LeinwandCardProps) {
  const t = useTranslations()
  const [projectionState, setProjectionState] = useState<
    'initial' | 'pending' | 'saved' | 'failed'
  >('initial')
  const refreshVersion = useRef(0)

  // the evaluation card keeps this query fresh; read the selected question from cache
  const {
    data: evaluationData,
    error: evaluationError,
    loading: evaluationLoading,
    refetch: refetchEvaluation,
  } = useQuery(GetControlLiveQuizEvaluationDocument, {
    variables: { id: quizId },
    fetchPolicy: 'cache-first',
  })
  const {
    data: displayData,
    error: displayError,
    loading: displayLoading,
    observable: displayQuery,
  } = useQuery(GetLiveQuizEvaluationDisplayDocument, {
    variables: { id: quizId },
    skip: isAssessment,
    pollInterval: 5000,
    fetchPolicy: 'cache-and-network',
  })
  const [updateDisplay, { loading: saving }] = useMutation(
    UpdateEvaluationDisplayDocument
  )
  const refreshProjection = useCallback(
    async (includeEvaluation = true) => {
      const version = ++refreshVersion.current
      setProjectionState('pending')
      try {
        const [displayResult, evaluationResult] = await Promise.all([
          refetchAfterPending(displayQuery),
          includeEvaluation ? refetchEvaluation() : undefined,
        ])
        if (version !== refreshVersion.current) return
        if (
          !navigator.onLine ||
          displayResult.error ||
          displayResult.errors?.length ||
          evaluationResult?.error ||
          evaluationResult?.errors?.length
        ) {
          setProjectionState('failed')
          return
        }
        setProjectionState('saved')
      } catch {
        if (version === refreshVersion.current) setProjectionState('failed')
      }
    },
    [displayQuery, refetchEvaluation]
  )

  useEffect(() => {
    if (
      !isAssessment &&
      projectionState === 'initial' &&
      displayData !== undefined &&
      !displayError &&
      !displayLoading
    ) {
      setProjectionState('saved')
    }
  }, [displayData, displayError, displayLoading, isAssessment, projectionState])

  useEffect(() => {
    if (evaluationError || displayError) setProjectionState('failed')
  }, [displayError, evaluationError])

  useEffect(() => {
    if (isAssessment) return

    const refresh = () => {
      if (navigator.onLine && document.visibilityState === 'visible') {
        void refreshProjection()
      }
    }

    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [isAssessment, refreshProjection])

  if (isAssessment) {
    return (
      <div
        className={twMerge(cardClass, 'flex gap-3 p-4')}
        data-cy="leinwand-locked"
      >
        <FontAwesomeIcon
          icon={faLock}
          className="text-ctrl-muted mt-0.5 h-4 w-4"
        />
        <div>
          <b className="text-ctrl-ink text-base">
            {t('control.liveQuiz.screen')}
          </b>
          <p className="text-ctrl-muted mt-1 text-sm">
            {t('control.liveQuiz.screenLocked')}
          </p>
        </div>
      </div>
    )
  }

  const stack = evaluationData?.liveQuizEvaluation?.results.find(
    (entry) => entry.stackOrder === blockOrder
  )
  const instance =
    stack?.instances[Math.min(selected, (stack?.instances.length ?? 1) - 1)]
  // the projected evaluation only stores these chart types (scatter plots
  // of case studies stay a choice in the manage app)
  const chartOptions = instance?.type
    ? ACTIVE_CHART_TYPES[instance.type].filter((option) =>
        PROJECTABLE_CHART_TYPES.includes(option.value)
      )
    : []
  if (!instance || chartOptions.length === 0) return null

  const setting = displayData?.liveQuizEvaluationDisplay?.find(
    (entry) => entry.instanceId === instance.id
  )
  const chartType = setting?.chartType ?? chartOptions[0]!.value
  const hasSolution =
    'hasSampleSolution' in instance && instance.hasSampleSolution
  const isChoices = instance.__typename === 'ChoicesActivityEvaluationData'
  const projectionSaved =
    !unavailable &&
    !evaluationError &&
    !displayError &&
    !evaluationLoading &&
    !displayLoading &&
    !saving &&
    projectionState === 'saved'
  const controlsUnavailable = !projectionSaved
  const projectionUnavailable =
    unavailable ||
    !!evaluationError ||
    !!displayError ||
    projectionState === 'failed'
  let projectionStatus = t('control.accessibility.saved')
  let projectionStatusClass = 'text-ctrl-good'
  let projectionStatusDotClass = 'bg-ctrl-good'
  if (projectionUnavailable) {
    projectionStatus = t('control.accessibility.unavailable')
    projectionStatusClass = 'text-ctrl-danger'
    projectionStatusDotClass = 'bg-ctrl-danger'
  } else if (!projectionSaved) {
    projectionStatus = saving
      ? t('control.accessibility.saving')
      : t('control.accessibility.loading')
    projectionStatusClass = 'text-ctrl-muted'
    projectionStatusDotClass = 'bg-ctrl-faint'
  }

  const save = async (changes: {
    chartType?: ChartType
    showSolution?: boolean
    showPercentages?: boolean
  }) => {
    if (controlsUnavailable) return

    ++refreshVersion.current
    setProjectionState('pending')
    const updated = await runAction(async () => {
      const result = await updateDisplay({
        variables: { quizId, instanceId: instance.id, ...changes },
      })
      if (!result.data?.updateEvaluationDisplay) {
        throw new Error('evaluation display setting was not updated')
      }
    })
    // On an uncertain command refresh both reads, including evaluation data.
    await refreshProjection(!updated)
  }

  return (
    <div className={twMerge(cardClass, 'p-4')} data-cy="leinwand-card">
      <div className="flex flex-wrap items-center gap-2">
        <FontAwesomeIcon
          icon={faPersonChalkboard}
          className="text-ctrl-ink h-4 w-4"
        />
        <b className="text-ctrl-ink flex-1 text-base">
          {t('control.liveQuiz.screen')}
        </b>
        <span
          className={twMerge(
            'flex items-center gap-1.5 text-[0.8125rem] font-semibold',
            projectionStatusClass
          )}
          aria-live="polite"
        >
          <span
            className={twMerge(
              'h-[0.4375rem] w-[0.4375rem] rounded-full',
              projectionStatusDotClass
            )}
          />
          {projectionStatus}
        </span>
      </div>
      {projectionUnavailable && (
        <Button
          onClick={() => void refreshProjection()}
          disabled={displayLoading || evaluationLoading}
          className={{ root: 'min-h-11 mt-2' }}
          data={{ cy: 'retry-projection-state' }}
        >
          {t('control.accessibility.retry')}
        </Button>
      )}
      <p className="text-ctrl-muted mt-1 text-[0.8125rem]">
        {t('control.liveQuiz.screenHint')}
      </p>

      {chartOptions.length > 1 && (
        <fieldset
          aria-label={t('control.liveQuiz.screenDisplay')}
          className="bg-ctrl-hair mt-3 flex min-w-0 flex-wrap gap-1 rounded-md border-0 p-1"
        >
          {chartOptions.map((option) => {
            const active = option.value === chartType
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                disabled={controlsUnavailable}
                onClick={() => save({ chartType: option.value })}
                data-cy={`leinwand-chart-${option.value}`}
                className={twMerge(
                  'text-ctrl-ink-2 min-h-11 flex-1 rounded px-2 py-2.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-hair focus-visible:outline-none',
                  active && 'shadow-ctrl text-ctrl-accent bg-ctrl-surface'
                )}
              >
                {t(option.label)}
              </button>
            )
          })}
        </fieldset>
      )}

      <div className="mt-3 flex flex-col gap-3">
        <div>
          <div className="flex min-h-11 items-center gap-3">
            <label
              htmlFor="leinwand-show-solution"
              className={twMerge(
                'text-ctrl-ink flex min-h-11 min-w-0 flex-1 cursor-pointer items-center py-2 text-[0.9375rem] font-bold',
                (controlsUnavailable || live || !hasSolution) &&
                  'cursor-not-allowed'
              )}
            >
              {t('control.liveQuiz.screenShowSolution')}
            </label>
            <Switch
              id="leinwand-show-solution"
              checked={(setting?.showSolution ?? false) && hasSolution}
              onCheckedChange={(value) => save({ showSolution: value })}
              disabled={controlsUnavailable || live || !hasSolution}
              className={{
                root: 'min-h-11',
                element:
                  'min-h-11 flex items-center focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none',
              }}
              data={{ cy: 'leinwand-show-solution' }}
            />
          </div>
          {live && hasSolution && (
            <p className="text-ctrl-muted mt-1 text-[0.8125rem]">
              {t('control.liveQuiz.screenSolutionAfterClose')}
            </p>
          )}
        </div>
        {isChoices && (
          <div className="flex min-h-11 items-center gap-3">
            <label
              htmlFor="leinwand-show-percentages"
              className={twMerge(
                'text-ctrl-ink flex min-h-11 min-w-0 flex-1 cursor-pointer items-center py-2 text-[0.9375rem] font-bold',
                controlsUnavailable && 'cursor-not-allowed'
              )}
            >
              {t('control.liveQuiz.screenShowPercentages')}
            </label>
            <Switch
              id="leinwand-show-percentages"
              checked={setting?.showPercentages ?? false}
              onCheckedChange={(value) => save({ showPercentages: value })}
              disabled={controlsUnavailable}
              className={{
                root: 'min-h-11',
                element:
                  'min-h-11 flex items-center focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none',
              }}
              data={{ cy: 'leinwand-show-percentages' }}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export default LeinwandCard
