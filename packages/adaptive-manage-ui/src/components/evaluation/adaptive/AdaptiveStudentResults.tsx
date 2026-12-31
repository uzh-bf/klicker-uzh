import { useMutation, useQuery } from '@apollo/client'
import {
  AdaptivePracticeQuizAssessmentResultStatus,
  MFinalizeExpiredAdaptivePracticeQuizAttemptsDocument,
  QAdaptivePracticeQuizAssessmentResultsDocument,
} from '@klicker-uzh/graphql/dist/ops'
import DataTable from '@klicker-uzh/shared-components/src/DataTable'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import TableSortingButton from '@klicker-uzh/shared-components/src/TableSortingButton'
import { Button, H3, UserNotification } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { type ComponentProps, useEffect, useMemo, useRef } from 'react'
import {
  buildStudentResultRows,
  competenceColumnKey,
  type StudentResultRow,
} from './studentResultRows'
import { useAdaptiveAbstractLevel } from './useAdaptiveAbstractLevel'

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
  const abstractLevel = useAdaptiveAbstractLevel()
  const { data, loading, error, refetch } = useQuery(
    QAdaptivePracticeQuizAssessmentResultsDocument,
    { variables: { practiceQuizId }, fetchPolicy: 'network-only' }
  )
  const [finalizeAttempts, { loading: finalizing, error: finalizeError }] =
    useMutation(MFinalizeExpiredAdaptivePracticeQuizAttemptsDocument, {
      variables: { practiceQuizId },
      onCompleted: () => void refetch(),
      onError: () => undefined,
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
            abstractLevel,
          })
        : [],
    [results, t, abstractLevel]
  )

  const column = (accessorKey: string, title: string) => ({
    accessorKey,
    displayName: title,
    header: ({ column }: Pick<SortingButtonProps, 'column'>) => (
      <TableSortingButton column={column} title={title} className="text-xs" />
    ),
  })
  const csvColumn = (accessorKey: string, displayName: string) => ({
    accessorKey,
    displayName,
    csvOnly: true,
  })

  const expiredCount =
    results?.students.filter(
      ({ status }) =>
        status === AdaptivePracticeQuizAssessmentResultStatus.Expired
    ).length ?? 0
  // Attempts whose time is up have no result until they are closed. Try once
  // per visit; the button below remains for a retry if that fails.
  const autoCloseTried = useRef(false)
  useEffect(() => {
    if (expiredCount === 0 || autoCloseTried.current) return
    autoCloseTried.current = true
    void finalizeAttempts()
  }, [expiredCount, finalizeAttempts])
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
          {expiredCount > 0 && finalizeError ? (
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
              <UserNotification type="error" message={t('finalizeError')} />
            </div>
          ) : null}
          <DataTable<StudentResultRow, unknown>
            csvFilename={`adaptive-quiz-results-${results.name}.csv`}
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
            ]}
            data={rows}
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
