import {
  faFont,
  faMinus,
  faPlus,
  faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  type ElementInstanceEvaluation,
  ElementType,
  LocaleType,
  type SecretVoteRoundEvaluation,
} from '@klicker-uzh/graphql/dist/ops'
import {
  ACTIVE_CHART_TYPES,
  type ChartType,
} from '@klicker-uzh/shared-components/src/constants'
import Footer from '@klicker-uzh/shared-components/src/Footer'
import { Button, Select, Switch, Tooltip } from '@uzh-bf/design-system'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import type { Dispatch, SetStateAction } from 'react'
import { twMerge } from 'tailwind-merge'
import type { ActiveStackType } from './ActivityEvaluation'
import type { TextSizeType } from './textSizes'

interface EvaluationFooterProps {
  type: 'LiveQuiz' | 'Asynchronous'
  currentInstance?: ElementInstanceEvaluation
  activeStack: ActiveStackType
  isStackActive: boolean
  textSize: TextSizeType
  setTextSize: Dispatch<{ type: string }>
  showSolution: boolean
  setShowSolution: Dispatch<SetStateAction<boolean>>
  showExplanation: boolean
  setShowExplanation: Dispatch<SetStateAction<boolean>>
  chartType: ChartType
  setChartType: (newValue: ChartType) => void
  secretVoteRound?: SecretVoteRoundEvaluation
}

function EvaluationFooter({
  type,
  currentInstance,
  activeStack,
  isStackActive,
  textSize,
  setTextSize,
  showSolution,
  setShowSolution,
  showExplanation,
  setShowExplanation,
  chartType,
  setChartType,
  secretVoteRound,
}: EvaluationFooterProps) {
  const t = useTranslations()
  const router = useRouter()
  const hasSolution = currentInstance?.hasSampleSolution ?? false
  const hasExplanation =
    currentInstance?.explanation &&
    currentInstance?.explanation !== '' &&
    !currentInstance?.explanation.match(/^(<br>(\n)*)$/g)
  const hasSolutionAndExplanation = hasSolution && hasExplanation

  return (
    <Footer>
      {typeof activeStack === 'number' && (
        <div className="m-0 flex flex-row items-center justify-between py-2.5">
          {secretVoteRound ? (
            <SecretVoteCounts round={secretVoteRound} />
          ) : (
            <div className="text-lg" data-cy="live-quiz-total-participants">
              {(currentInstance?.results.anonymousAnswers ?? 0) > 0 &&
              type === 'Asynchronous'
                ? t('manage.evaluation.totalParticipantsInclAnon', {
                    number: currentInstance?.results.totalAnswers ?? 0,
                    anonymous: currentInstance?.results.anonymousAnswers ?? 0,
                  })
                : t('manage.evaluation.totalParticipants', {
                    number: currentInstance?.results.totalAnswers ?? 0,
                  })}
            </div>
          )}
          <div className="flex flex-row items-center gap-7">
            <div className="ml-2 flex flex-row items-center gap-2">
              <Button
                onClick={() => {
                  setTextSize({ type: 'decrease' })
                }}
                disabled={textSize.size === 'sm'}
                className={{
                  root: 'h-8 w-8',
                }}
                data={{ cy: 'decrease-font-size' }}
              >
                <Button.Icon withoutLabel icon={faMinus} />
              </Button>
              <Button
                onClick={() => {
                  setTextSize({ type: 'increase' })
                }}
                disabled={textSize.size === 'xl'}
                className={{
                  root: 'h-8 w-8',
                }}
                data={{ cy: 'increase-font-size' }}
              >
                <Button.Icon withoutLabel icon={faPlus} />
              </Button>
              <FontAwesomeIcon icon={faFont} size="lg" />
              {t('manage.evaluation.fontSize')}
            </div>
            {hasSolution || hasExplanation ? (
              <div className="flex flex-row items-center gap-2">
                <div className="flex flex-col gap-1">
                  {hasSolution && (
                    <Switch
                      disabled={isStackActive}
                      size={hasSolutionAndExplanation ? 'sm' : undefined}
                      checked={!isStackActive && showSolution}
                      label={t('manage.evaluation.showSolution')}
                      onCheckedChange={(newValue) => setShowSolution(newValue)}
                      data={{ cy: 'evaluation-footer-show-solution' }}
                      className={{
                        label: twMerge(hasSolutionAndExplanation && 'text-sm'),
                      }}
                    />
                  )}
                  {hasExplanation &&
                    currentInstance.type !== ElementType.Flashcard && (
                      <Switch
                        disabled={isStackActive}
                        size={hasSolutionAndExplanation ? 'sm' : undefined}
                        checked={!isStackActive && showExplanation}
                        label={t('manage.evaluation.showExplanation')}
                        onCheckedChange={(newValue) =>
                          setShowExplanation(newValue)
                        }
                        data={{ cy: 'evaluation-footer-show-explanation' }}
                        className={{
                          label: twMerge(
                            hasSolutionAndExplanation && 'text-sm'
                          ),
                        }}
                      />
                    )}
                </div>
                {isStackActive && (
                  <Tooltip
                    tooltip={t('manage.evaluation.solutionHiddenWhileActive')}
                  >
                    <FontAwesomeIcon
                      icon={faTriangleExclamation}
                      className="text-orange-500"
                    />
                  </Tooltip>
                )}
              </div>
            ) : null}
            {currentInstance?.type &&
            ACTIVE_CHART_TYPES[currentInstance.type].length > 1 ? (
              <Select
                contentPosition="popper"
                className={{ trigger: 'w-44 border-slate-400' }}
                items={ACTIVE_CHART_TYPES[currentInstance.type].map((item) => ({
                  label: t(item.label),
                  value: item.value,
                  data: { cy: `change-chart-type-${item.label}` },
                }))}
                value={chartType}
                onChange={(newValue) => setChartType(newValue as ChartType)}
                data={{ cy: 'change-chart-type' }}
              />
            ) : null}
            {!router.query.hmac ? (
              <Select
                value={router.locale}
                contentPosition="popper"
                className={{ trigger: '-ml-3 w-16 border-slate-400' }}
                items={Object.values(LocaleType).map((language) => ({
                  label: t(`shared.generic.${language}`),
                  shortLabel: t(`shared.generic.${language}Short`),
                  value: language,
                }))}
                onChange={(language) => {
                  router.push(
                    { pathname: router.pathname, query: router.query },
                    undefined,
                    { locale: language }
                  )
                }}
              />
            ) : null}
          </div>
        </div>
      )}
    </Footer>
  )
}

// Counts of a finalised secret-vote round (ADR 0058). Any difference is
// flagged, but never resolved here: whether to repeat the vote is the chair's
// decision.
function SecretVoteCounts({ round }: { round: SecretVoteRoundEvaluation }) {
  const t = useTranslations()
  const isConsistent =
    round.voters === round.accepted &&
    round.accepted === round.counted &&
    round.late === 0

  return (
    <div
      className="flex flex-row items-center gap-2 text-lg"
      data-cy="secret-vote-counts"
    >
      {t('manage.evaluation.secretVoteCounts', {
        voters: round.voters,
        accepted: round.accepted,
        counted: round.counted,
      })}
      {round.late > 0 &&
        ` · ${t('manage.evaluation.secretVoteLate', { late: round.late })}`}
      {!isConsistent && (
        <Tooltip tooltip={t('manage.evaluation.secretVoteCountsDiffer')}>
          <FontAwesomeIcon
            icon={faTriangleExclamation}
            className="text-orange-500"
            data-cy="secret-vote-counts-differ"
          />
        </Tooltip>
      )}
    </div>
  )
}

export default EvaluationFooter
