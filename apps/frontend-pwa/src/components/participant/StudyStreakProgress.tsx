import { faFire } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { StudyStreak } from '@klicker-uzh/graphql/dist/ops'
import { useTranslations } from 'next-intl'

function StudyStreakProgress({ studyStreak }: { studyStreak: StudyStreak }) {
  const t = useTranslations()
  const {
    practiceDaysThisWeek,
    practiceDaysPerWeek,
    questionsToday,
    questionsPerPracticeDay,
  } = studyStreak

  return (
    <div
      className="flex items-center gap-2 rounded border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-900"
      data-cy="study-streak-practice-progress"
      role="status"
    >
      <FontAwesomeIcon
        icon={faFire}
        className="text-orange-600"
        aria-hidden="true"
      />
      <span>
        {questionsToday < questionsPerPracticeDay
          ? t('pwa.general.studyStreakQuestionsToday', {
              answered: questionsToday,
              questions: questionsPerPracticeDay,
            })
          : t('pwa.general.studyStreakTodayCounts')}{' '}
        {practiceDaysThisWeek >= practiceDaysPerWeek
          ? t('pwa.general.studyStreakWeekReached')
          : t('pwa.general.studyStreakThisWeek', {
              days: practiceDaysThisWeek,
              goal: practiceDaysPerWeek,
            })}
      </span>
    </div>
  )
}

export default StudyStreakProgress
