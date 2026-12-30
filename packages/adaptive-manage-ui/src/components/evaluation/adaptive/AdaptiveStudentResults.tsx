import { useMutation, useQuery } from '@apollo/client'
import {
  AdaptivePracticeQuizAssessmentResultStatus,
  MFinalizeExpiredAdaptivePracticeQuizAttemptsDocument,
  QAdaptivePracticeQuizAssessmentResultsWithIdentityDocument,
} from '@klicker-uzh/graphql/dist/ops'
import DataTable from '@klicker-uzh/shared-components/src/DataTable'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import TableSortingButton from '@klicker-uzh/shared-components/src/TableSortingButton'
import { Button, H3, UserNotification } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { type ComponentProps, useMemo } from 'react'
import {
  buildSafeAssessmentCsvRows,
  buildStudentResultRows,
  competenceColumnKey,
  escapeSpreadsheetCell,
  type StudentResultRow,
} from './studentResultRows'

const PAGE_SIZE = 30

type SortingButtonProps = ComponentProps<typeof TableSortingButton>

// Results by name of a quiz in assessment mode. Rendered for assessment
// quizzes only; the server returns nothing to users who do not administer the
// assessment course.
function AdaptiveStudentResults({
  practiceQuizId,
}: {
  practiceQuizId: string
}) {
  const t = useTranslations('manage.evaluation.adaptive.studentResults')
  const { data, loading, error, refetch } = useQuery(
    QAdaptivePracticeQuizAssessmentResultsWithIdentityDocument,
    {
      variables: { practiceQuizId },
      fetchPolicy: 'network-only',
      pollInterval: 15000,
    }
  )
  const [finalizeAttempts, { loading: finalizing, error: finalizeError }] =
    useMutation(MFinalizeExpiredAdaptivePracticeQuizAttemptsDocument, {
      variables: { practiceQuizId },
      onCompleted: () => void refetch(),
      onError: () => void refetch(),
    })

  const results = data?.adaptivePracticeQuizAssessmentResults
  const rows = useMemo(
    () =>
      results
        ? buildStudentResultRows(results, {
            status: (status) => t(`status.${status}`),
            timeRanOut: t('timeRanOut'),
            confidence: (confidence) => t(`confidence.${confidence as 'HIGH'}`),
            roughLevel: (level) => t('roughLevel', { level }),
            notDetermined: t('notDetermined'),
          })
        : [],
    [results, t]
  )

  const column = (accessorKey: string, title: string) => ({
    accessorKey,
    displayName: escapeSpreadsheetCell(title),
    header: ({ column }: Pick<SortingButtonProps, 'column'>) => (
      <TableSortingButton column={column} title={title} className="text-xs" />
    ),
  })
  const csvColumn = (accessorKey: string, displayName: string) => ({
    accessorKey,
    displayName: escapeSpreadsheetCell(displayName),
    csvOnly: true,
  })

  const expiredCount =
    results?.students.filter(
      ({ status }) =>
        status === AdaptivePracticeQuizAssessmentResultStatus.Expired
    ).length ?? 0
  const completedCount =
    results?.students.filter(
      ({ status }) =>
        status === AdaptivePracticeQuizAssessmentResultStatus.Completed
    ).length ?? 0

  return (
    <section
      className="border-t border-gray-200 py-6"
      data-cy="adaptive-student-results"
    >
      <H3>{t('title')}</H3>
      {loading && !results ? (
        <Loader />
      ) : error ? (
        <UserNotification type="error" message={t('loadError')} />
      ) : !results ? (
        <UserNotification
          type="info"
          message={t('noAccess')}
          data={{ cy: 'adaptive-student-results-no-access' }}
        />
      ) : (
        <>
          <p className="mb-3 text-sm text-gray-600">
            {t('summary', {
              completed: completedCount,
              total: results.students.length,
            })}
          </p>
          {expiredCount > 0 ? (
            <div className="mb-3 flex flex-col items-start gap-2">
              <UserNotification
                type="warning"
                message={t('expired', { count: expiredCount })}
                data={{ cy: 'adaptive-student-results-expired' }}
              />
              <Button
                loading={finalizing}
                disabled={finalizing}
                onClick={() => void finalizeAttempts()}
                data={{ cy: 'finalize-expired-adaptive-attempts' }}
              >
                <Button.Label>{t('finalize')}</Button.Label>
              </Button>
              {finalizeError && (
                <UserNotification type="error" message={t('finalizeError')} />
              )}
            </div>
          ) : null}
          <DataTable<StudentResultRow, unknown>
            csvFilename={
              expiredCount === 0 && !finalizing
                ? `adaptive-quiz-results-${results.name}.csv`
                : undefined
            }
            isPaginated={rows.length > PAGE_SIZE}
            initialPageSize={PAGE_SIZE}
            columns={[
              { ...column('name', t('columns.name')), csvHidden: true },
              csvColumn('surname', t('columns.surname')),
              csvColumn('givenName', t('columns.givenName')),
              column('email', t('columns.email')),
              column('matriculationNumber', t('columns.matriculationNumber')),
              column('status', t('columns.status')),
              column('level', t('columns.level')),
              column('confidence', t('columns.confidence')),
              ...results.competences.map(({ id, name }) =>
                column(competenceColumnKey(id), name)
              ),
              column('answeredQuestions', t('columns.answeredQuestions')),
              column('duration', t('columns.duration')),
              column('completedAt', t('columns.completedAt')),
              csvColumn('participantId', 'participantId'),
              csvColumn('attemptId', 'attemptId'),
              csvColumn('publicationId', 'publicationId'),
              csvColumn('rawStatus', 'statusCode'),
              csvColumn('rawConfidence', 'confidenceCode'),
              csvColumn('completedAtUtc', 'completedAtUtc'),
              csvColumn('durationSeconds', 'durationSeconds'),
              csvColumn('rawTimeRanOut', 'timeRanOut'),
              ...results.competences.flatMap(({ id }) => [
                csvColumn(
                  `${competenceColumnKey(id)}_classified`,
                  `${competenceColumnKey(id)}_classified`
                ),
                csvColumn(
                  `${competenceColumnKey(id)}_rough`,
                  `${competenceColumnKey(id)}_rough`
                ),
              ]),
            ]}
            data={rows}
            csvData={buildSafeAssessmentCsvRows(rows)}
            initialSorting={[{ id: 'name', desc: false }]}
            isResetSortingEnabled={false}
            className={{
              table: 'text-sm',
              tableHeader: 'bg-muted/40',
              tableCell: 'px-2 py-2 align-middle',
              buttons: 'text-sm',
            }}
          />
        </>
      )}
    </section>
  )
}

export default AdaptiveStudentResults
