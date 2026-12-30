import { useMutation, useQuery } from '@apollo/client'
import {
  MFinalizeExpiredAdaptivePracticeQuizAttemptsDocument,
  QAdaptivePracticeQuizCourseAssessmentDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { H3, UserNotification } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useRef } from 'react'

// Adaptive quizzes on the assessment results page of a course. They have
// levels instead of points, so they are listed apart from the points table.
function AdaptiveCourseResults({ courseId }: { courseId: string }) {
  const t = useTranslations('manage.evaluation.adaptive.courseResults')
  const { data, error } = useQuery(
    QAdaptivePracticeQuizCourseAssessmentDocument,
    { variables: { courseId }, fetchPolicy: 'network-only' }
  )

  // Close attempts whose time is up so that counts and results are current.
  // A failure is not shown here: the quiz page reports it and offers a retry.
  const [finalizeAttempts] = useMutation(
    MFinalizeExpiredAdaptivePracticeQuizAttemptsDocument,
    {
      onError: () => undefined,
      // Refetches this list and the open student details.
      update: (cache, { data: result }) => {
        if (!result?.finalizeExpiredAdaptivePracticeQuizAttempts) return
        cache.evict({ fieldName: 'adaptivePracticeQuizCourseAssessment' })
        cache.evict({
          fieldName: 'adaptivePracticeQuizCourseAssessmentStudent',
        })
      },
    }
  )
  const closedForCourse = useRef<string | null>(null)
  useEffect(() => {
    const listed = data?.adaptivePracticeQuizCourseAssessment
    if (!listed || closedForCourse.current === courseId) return
    closedForCourse.current = courseId
    for (const { practiceQuizId, openCount } of listed) {
      if (openCount > 0)
        void finalizeAttempts({ variables: { practiceQuizId } })
    }
  }, [courseId, data, finalizeAttempts])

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
