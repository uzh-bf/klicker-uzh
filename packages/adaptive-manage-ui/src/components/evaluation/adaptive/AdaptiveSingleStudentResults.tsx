import { useQuery } from '@apollo/client'
import {
  AdaptivePracticeQuizAssessmentResultStatus,
  QAdaptivePracticeQuizCourseAssessmentStudentDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { H3, UserNotification } from '@uzh-bf/design-system'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { useAdaptiveAbstractLevel } from './useAdaptiveAbstractLevel'

// Adaptive quizzes of the student selected on the assessment results page.
function AdaptiveSingleStudentResults({
  courseId,
  participantId,
}: {
  courseId: string
  participantId: string
}) {
  const t = useTranslations('manage.evaluation.adaptive')
  const formatter = useFormatter()
  const abstractLevel = useAdaptiveAbstractLevel()
  const { data, loading, error } = useQuery(
    QAdaptivePracticeQuizCourseAssessmentStudentDocument,
    { variables: { courseId, participantId }, fetchPolicy: 'network-only' }
  )

  if (loading) return <Loader />
  if (error) {
    return (
      <UserNotification type="error" message={t('courseResults.loadError')} />
    )
  }

  const quizzes = data?.adaptivePracticeQuizCourseAssessmentStudent ?? []
  if (quizzes.length === 0) return null

  return (
    <section className="mt-6" data-cy="adaptive-single-student-results">
      <H3>{t('courseResults.title')}</H3>
      <div className="space-y-3">
        {quizzes.map((quiz) => {
          const completed =
            quiz.status === AdaptivePracticeQuizAssessmentResultStatus.Completed
          return (
            <div
              key={quiz.practiceQuizId}
              className="bg-background rounded-md border border-slate-200 p-3 text-sm shadow-sm"
            >
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium">{quiz.displayName}</span>
                <span className="text-muted-foreground text-xs">
                  {completed && quiz.completedAt
                    ? t(
                        quiz.timeRanOut
                          ? 'courseResults.timeRanOutOn'
                          : 'courseResults.completedOn',
                        {
                          date: formatter.dateTime(new Date(quiz.completedAt), {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          }),
                        }
                      )
                    : t(`studentResults.status.${quiz.status}`)}
                </span>
              </div>
              {completed ? (
                <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="bg-muted/50 rounded border border-slate-100 px-2 py-1">
                    <dt className="text-muted-foreground text-[0.65rem] uppercase tracking-wide">
                      {t('studentResults.columns.level')}
                    </dt>
                    <dd className="font-medium">
                      {quiz.levelLabel ?? t('studentResults.notDetermined')}
                      {quiz.levelLabel && abstractLevel(quiz) ? (
                        <div className="text-muted-foreground text-xs font-normal">
                          {abstractLevel(quiz)}
                        </div>
                      ) : null}
                    </dd>
                  </div>
                  <div className="bg-muted/50 rounded border border-slate-100 px-2 py-1">
                    <dt className="text-muted-foreground text-[0.65rem] uppercase tracking-wide">
                      {t('studentResults.columns.confidence')}
                    </dt>
                    <dd className="font-medium">
                      {quiz.confidence
                        ? t(
                            `studentResults.confidence.${quiz.confidence as 'HIGH'}`
                          )
                        : '-'}
                    </dd>
                  </div>
                </dl>
              ) : null}
              <Link
                className="text-primary-100 mt-2 block text-right hover:underline"
                href={`/practiceQuiz/${quiz.practiceQuizId}/evaluation`}
              >
                {t('courseResults.open')}
              </Link>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default AdaptiveSingleStudentResults
