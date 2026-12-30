import { useQuery } from '@apollo/client'
import { QAdaptivePracticeQuizCourseAssessmentDocument } from '@klicker-uzh/graphql/dist/ops'
import { H3, UserNotification } from '@uzh-bf/design-system'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

// Adaptive quizzes on the assessment results page of a course. They have
// levels instead of points, so they are listed apart from the points table.
function AdaptiveCourseResults({ courseId }: { courseId: string }) {
  const t = useTranslations('manage.evaluation.adaptive.courseResults')
  const { data, error } = useQuery(
    QAdaptivePracticeQuizCourseAssessmentDocument,
    {
      variables: { courseId },
      fetchPolicy: 'network-only',
      pollInterval: 15000,
    }
  )

  if (error) {
    return (
      <UserNotification
        type="error"
        message={t('loadError')}
        className={{ root: 'mb-4' }}
      />
    )
  }

  const quizzes = data?.adaptivePracticeQuizCourseAssessment ?? []
  if (quizzes.length === 0) return null

  return (
    <section className="mb-4" data-cy="adaptive-course-results">
      <H3>{t('title')}</H3>
      <p className="mb-2 text-sm text-gray-600">{t('description')}</p>
      <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
        {quizzes.map((quiz) => (
          <li
            key={quiz.practiceQuizId}
            className="flex flex-col gap-x-4 gap-y-1 px-3 py-2 text-sm sm:flex-row sm:items-center"
          >
            <span className="flex-1 font-medium">{quiz.displayName}</span>
            <span className="text-gray-600">
              {t('finished', {
                completed: quiz.completedCount,
                total: quiz.participantCount,
              })}
            </span>
            <Link
              className="text-primary-100 hover:underline"
              href={`/practiceQuiz/${quiz.practiceQuizId}/evaluation`}
              data-cy={`adaptive-course-results-open-${quiz.displayName}`}
            >
              {t('open')}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default AdaptiveCourseResults
