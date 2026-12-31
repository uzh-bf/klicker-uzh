import { useMutation, useQuery } from '@apollo/client'
import { faDownload, faRotate } from '@fortawesome/free-solid-svg-icons'
import {
  MBackfillAdaptivePracticeQuizAttemptEstimatesDocument,
  QAdaptivePracticeQuizAttemptDiagnosticsDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, H3, Select, UserNotification } from '@uzh-bf/design-system'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import { useAdaptiveAbstractLevel } from '../useAdaptiveAbstractLevel'
import { useVisibleRowsHeight, VISIBLE_ROWS } from '../useVisibleRowsHeight'
import AdaptiveAttemptAccuracy from './AdaptiveAttemptAccuracy'
import AdaptiveAttemptDiagnosticDetail from './AdaptiveAttemptDiagnosticDetail'
import AdaptiveAttemptRating from './AdaptiveAttemptRating'
import AdaptiveAttemptVersions from './AdaptiveAttemptVersions'
import {
  type AdaptiveAttemptSummaryData,
  buildAttemptAnswersCsv,
  downloadCsv,
} from './adaptiveAttemptCsv'
import { formatAdaptiveLevelRange } from './formatAdaptiveLevelRange'
import { verdictKey } from './reviewVerdicts'

const FILTERS = [
  'ALL',
  'NOT_REVIEWED',
  'REVIEWED',
  'UNRELIABLE',
  'CHECK',
  'GOOD',
] as const
type Filter = (typeof FILTERS)[number]

const matchesFilter = (attempt: AdaptiveAttemptSummaryData, filter: Filter) => {
  switch (filter) {
    case 'ALL':
      return true
    case 'NOT_REVIEWED':
      return !attempt.review
    case 'REVIEWED':
      return Boolean(attempt.review)
    default:
      return attempt.rating === filter
  }
}

// Per-attempt debugging for testing environments. The server returns null
// unless ADAPTIVE_QUIZ_SHOW_SOLUTIONS=true, and then nothing is rendered:
// production evaluations stay group-only, as students are told.
function AdaptiveAttemptDiagnostics({
  practiceQuizId,
}: {
  practiceQuizId: string
}) {
  const t = useTranslations()
  const formatter = useFormatter()
  const abstractLevel = useAdaptiveAbstractLevel()
  const [filter, setFilter] = useState<Filter>('ALL')
  const [openCode, setOpenCode] = useState<string | null>(null)
  const { data, loading, error, refetch } = useQuery(
    QAdaptivePracticeQuizAttemptDiagnosticsDocument,
    { variables: { practiceQuizId }, fetchPolicy: 'network-only' }
  )
  const [backfill, backfillState] = useMutation(
    MBackfillAdaptivePracticeQuizAttemptEstimatesDocument
  )
  // The latest attempts (newest first); older ones are a scroll away, and an
  // opened attempt adds its detail to the height.
  const attemptCount =
    data?.adaptivePracticeQuizAttemptDiagnostics?.attempts.filter((attempt) =>
      matchesFilter(attempt, filter)
    ).length ?? 0
  const attemptList = useVisibleRowsHeight({
    rowCount: attemptCount,
    rowSelector: 'tbody tr[data-attempt-row]',
    expandedSelector: 'tbody tr[data-attempt-detail]',
  })

  if (loading && !data) return <Loader />
  if (error) {
    return <UserNotification type="error" message={error.message} />
  }
  const diagnostics = data?.adaptivePracticeQuizAttemptDiagnostics
  if (!diagnostics) return null

  const attempts = diagnostics.attempts.filter((attempt) =>
    matchesFilter(attempt, filter)
  )
  const backfillResult =
    backfillState.data?.backfillAdaptivePracticeQuizAttemptEstimates

  return (
    <section
      className="border-t border-gray-200 py-6"
      data-cy="adaptive-attempts"
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <H3 className={{ root: 'mb-1' }}>
            {t('manage.evaluation.adaptive.attemptDiagnostics.title')}
          </H3>
          <p className="max-w-3xl text-sm text-gray-600">
            {t('manage.evaluation.adaptive.attemptDiagnostics.description')}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <Select
            value={filter}
            onChange={(value) => setFilter(value as Filter)}
            items={FILTERS.map((value) => ({
              value,
              label: t(
                `manage.evaluation.adaptive.attemptDiagnostics.filter.${value}`
              ),
            }))}
            data={{ cy: 'adaptive-attempts-filter' }}
          />
          <Button
            disabled={attempts.length === 0}
            onClick={() =>
              downloadCsv(
                `adaptive-answers-${practiceQuizId.slice(0, 8)}.csv`,
                buildAttemptAnswersCsv(attempts)
              )
            }
            data={{ cy: 'adaptive-attempts-export' }}
          >
            <Button.Icon icon={faDownload} />
            <Button.Label>
              {t('manage.evaluation.adaptive.attemptDiagnostics.exportAll')}
            </Button.Label>
          </Button>
        </div>
      </div>

      <AdaptiveAttemptAccuracy accuracy={diagnostics.accuracy} />
      <AdaptiveAttemptVersions versions={diagnostics.versions} />

      {diagnostics.incompleteEstimateAttemptCount > 0 ? (
        <div
          className="my-3 flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          data-cy="adaptive-attempts-backfill"
        >
          <span>
            {t(
              'manage.evaluation.adaptive.attemptDiagnostics.backfill.notice',
              {
                count: diagnostics.incompleteEstimateAttemptCount,
              }
            )}
          </span>
          <Button
            loading={backfillState.loading}
            onClick={async () => {
              await backfill({ variables: { practiceQuizId } })
              await refetch()
            }}
            data={{ cy: 'adaptive-attempts-backfill-run' }}
          >
            <Button.Icon icon={faRotate} />
            <Button.Label>
              {t('manage.evaluation.adaptive.attemptDiagnostics.backfill.run')}
            </Button.Label>
          </Button>
        </div>
      ) : null}
      {backfillResult ? (
        <p className="mb-3 text-xs text-gray-600">
          {t('manage.evaluation.adaptive.attemptDiagnostics.backfill.result', {
            updated: backfillResult.attemptsUpdated,
            failed: backfillResult.attemptsFailed,
            differing: backfillResult.attemptsReplayDiffering,
          })}
        </p>
      ) : null}
      {diagnostics.earlierPublicationAttemptCount > 0 ? (
        <p className="mb-2 text-xs text-gray-600">
          {t(
            'manage.evaluation.adaptive.attemptDiagnostics.earlierPublications',
            { count: diagnostics.earlierPublicationAttemptCount }
          )}
        </p>
      ) : null}

      {attempts.length > VISIBLE_ROWS ? (
        <p className="mb-1 text-xs text-gray-600">
          {t('manage.evaluation.adaptive.attemptDiagnostics.scrollHint', {
            visible: VISIBLE_ROWS,
            older: attempts.length - VISIBLE_ROWS,
          })}
        </p>
      ) : null}
      {attempts.length === 0 ? (
        <p className="text-sm text-gray-600">
          {t('manage.evaluation.adaptive.attemptDiagnostics.empty')}
        </p>
      ) : (
        <div
          ref={attemptList.ref}
          className="overflow-auto rounded border border-gray-200"
          style={
            attemptList.height ? { maxHeight: attemptList.height } : undefined
          }
          data-cy="adaptive-attempts-scroll"
        >
          <table className="w-full min-w-[60rem] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-gray-50 text-xs text-gray-700">
              <tr>
                <th className="px-3 py-2">
                  {t('manage.evaluation.adaptive.attemptDiagnostics.attempt')}
                </th>
                <th className="px-3 py-2">
                  {t(
                    'manage.evaluation.adaptive.attemptDiagnostics.completedAt'
                  )}
                </th>
                <th className="px-3 py-2 text-right">
                  {t('manage.evaluation.adaptive.attemptDiagnostics.answers')}
                </th>
                <th className="px-3 py-2">
                  {t('manage.evaluation.adaptive.attemptDiagnostics.overall')}
                </th>
                <th className="px-3 py-2">
                  {t(
                    'manage.evaluation.adaptive.attemptDiagnostics.competences'
                  )}
                </th>
                <th className="px-3 py-2">
                  {t('manage.evaluation.adaptive.attemptDiagnostics.rating')}
                </th>
                <th className="px-3 py-2">
                  {t(
                    'manage.evaluation.adaptive.attemptDiagnostics.review.column'
                  )}
                </th>
              </tr>
            </thead>
            <tbody>
              {attempts.map((attempt) => {
                const open = openCode === attempt.attemptCode
                return [
                  <tr
                    key={attempt.attemptCode}
                    className="cursor-pointer border-t border-gray-100 align-top hover:bg-gray-50"
                    onClick={() =>
                      setOpenCode(open ? null : attempt.attemptCode)
                    }
                    aria-expanded={open}
                    data-attempt-row
                    data-cy={`adaptive-attempt-row-${attempt.attemptCode}`}
                  >
                    <td className="px-3 py-2 font-mono text-xs">
                      {attempt.participantCode}
                      <div className="text-gray-500">
                        {t(
                          'manage.evaluation.adaptive.attemptDiagnostics.attemptOf',
                          {
                            code: attempt.attemptCode,
                            number: attempt.attemptNumber,
                          }
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {attempt.completedAt
                        ? formatter.dateTime(new Date(attempt.completedAt), {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })
                        : '–'}
                      {attempt.engineRevision ? (
                        <div
                          className="font-mono text-gray-500"
                          title={attempt.engineRevision}
                        >
                          {t(
                            'manage.evaluation.adaptive.attemptDiagnostics.engineShort',
                            { revision: attempt.engineRevision.slice(0, 9) }
                          )}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {attempt.answerCount}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium">
                        {attempt.overall.levelLabel ?? '–'}
                      </div>
                      {abstractLevel(attempt.overall) ? (
                        <div className="text-xs">
                          {abstractLevel(attempt.overall)}
                        </div>
                      ) : null}
                      <div className="text-xs text-gray-600">
                        {formatAdaptiveLevelRange(attempt.overall)}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {attempt.competences.map((competence) => (
                        <div key={competence.nodeId ?? competence.name}>
                          <span className="font-medium">{competence.name}</span>
                          {`: ${competence.levelLabel ?? '–'}`}
                          {abstractLevel(competence)
                            ? ` (${abstractLevel(competence)})`
                            : ''}
                        </div>
                      ))}
                    </td>
                    <td className="px-3 py-2">
                      <AdaptiveAttemptRating
                        rating={attempt.rating}
                        reasons={attempt.ratingReasons}
                      />
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {attempt.review
                        ? t(
                            `manage.evaluation.adaptive.attemptDiagnostics.review.verdicts.${verdictKey(attempt.review.verdict)}`
                          )
                        : t(
                            'manage.evaluation.adaptive.attemptDiagnostics.review.none'
                          )}
                    </td>
                  </tr>,
                  open ? (
                    <tr
                      key={`${attempt.attemptCode}-detail`}
                      data-attempt-detail
                    >
                      <td colSpan={7} className="bg-gray-50 px-3 py-4">
                        <AdaptiveAttemptDiagnosticDetail
                          practiceQuizId={practiceQuizId}
                          attempt={attempt}
                          levelLabels={diagnostics.levelLabels}
                          onReviewSaved={() => refetch()}
                        />
                      </td>
                    </tr>
                  ) : null,
                ]
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default AdaptiveAttemptDiagnostics
