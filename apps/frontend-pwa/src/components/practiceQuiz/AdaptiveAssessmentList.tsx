import { useQuery } from '@apollo/client'
import {
  AdaptivePracticeQuizAssessmentResultStatus,
  QStudentAdaptiveAssessmentQuizzesDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { H3, UserNotification } from '@uzh-bf/design-system'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

/** Only the signed-in student's own named diagnostic assessments. */
export default function AdaptiveAssessmentList({
  courseId,
}: {
  courseId: string
}) {
  const t = useTranslations('pwa.practiceQuiz.adaptive.assessmentAccess')
  const { data, loading, error } = useQuery(
    QStudentAdaptiveAssessmentQuizzesDocument,
    { variables: { courseId }, fetchPolicy: 'network-only' }
  )
  if (loading) return <Loader />
  if (error) return <UserNotification type="error" message={t('loadError')} />
  const quizzes = data?.studentAdaptiveAssessmentQuizzes ?? []
  if (!quizzes.length) return null
  return (
    <section className="mb-6" data-cy="student-adaptive-assessments">
      <H3>{t('title')}</H3>
      <ul className="divide-y rounded-md border">
        {quizzes.map((quiz) => (
          <li
            key={quiz.practiceQuizId}
            className="flex flex-wrap items-center justify-between gap-2 p-3"
          >
            <div>
              <div className="font-medium">{quiz.displayName}</div>
              <div className="text-sm">
                {t(quiz.status)}
                {quiz.levelLabel ? ` · ${quiz.levelLabel}` : ''}
              </div>
            </div>
            <Link
              className="text-primary-100 font-medium underline"
              data-cy={`adaptive-assessment-${quiz.practiceQuizId}`}
              href={`/course/${courseId}/practiceQuizzes/${quiz.practiceQuizId}`}
            >
              {t(
                quiz.status ===
                  AdaptivePracticeQuizAssessmentResultStatus.NotStarted
                  ? 'start'
                  : quiz.status ===
                      AdaptivePracticeQuizAssessmentResultStatus.InProgress
                    ? 'resume'
                    : quiz.status ===
                        AdaptivePracticeQuizAssessmentResultStatus.Expired
                      ? 'expired'
                      : 'result'
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
