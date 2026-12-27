import { faFire } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { StudyStreak } from '@klicker-uzh/graphql/dist/ops'
import { H3 } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import LinkButton from '../common/LinkButton'

interface StudyStreakCardProps {
  courseId: string
  studyStreak: StudyStreak
}

function StudyStreakCard({ courseId, studyStreak }: StudyStreakCardProps) {
  const t = useTranslations()
  const {
    currentWeeks,
    longestWeeks,
    skipsLeft,
    isGoalActive,
    isBreakWeek,
    practiceDaysThisWeek,
    practiceDaysPerWeek,
    questionsToday,
    questionsPerPracticeDay,
  } = studyStreak

  const weeklyGoalReached = practiceDaysThisWeek >= practiceDaysPerWeek
  const remainingToday = Math.max(0, questionsPerPracticeDay - questionsToday)

  return (
    <section
      className="flex flex-col gap-4 rounded-lg border border-orange-200 bg-orange-50 p-4 text-sm text-slate-700 shadow-sm md:flex-row md:items-center md:justify-between"
      data-cy="study-streak-card"
    >
      <div className="min-w-0">
        <H3 className={{ root: 'mb-1 flex items-center gap-2 text-lg' }}>
          <FontAwesomeIcon
            icon={faFire}
            className="text-orange-600"
            aria-hidden="true"
          />
          <span>{t('pwa.general.studyStreakCard')}</span>
        </H3>
        {currentWeeks > 0 && (
          <div className="text-3xl font-bold tabular-nums text-orange-700">
            {t('pwa.general.studyStreakWeeks', { weeks: currentWeeks })}
          </div>
        )}
        {isGoalActive && (
          <div className="mt-1 font-medium text-slate-900">
            {weeklyGoalReached
              ? t('pwa.general.studyStreakWeekReached')
              : isBreakWeek
                ? t('pwa.general.studyStreakBreakWeek')
                : t('pwa.general.studyStreakThisWeek', {
                    days: practiceDaysThisWeek,
                    goal: practiceDaysPerWeek,
                  })}
          </div>
        )}
        {isGoalActive && !weeklyGoalReached && !isBreakWeek && (
          <div>
            {remainingToday === 0
              ? t('pwa.general.studyStreakTodayCounts')
              : t('pwa.general.studyStreakRemainingToday', {
                  remaining: remainingToday,
                })}
          </div>
        )}
        <div className="mt-2 text-xs text-slate-600">
          {t('pwa.general.studyStreakExplanation', {
            goal: practiceDaysPerWeek,
            questions: questionsPerPracticeDay,
          })}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 md:w-64">
        {longestWeeks > 0 && (
          <div>
            {t('pwa.general.studyStreakLongest', { weeks: longestWeeks })}
          </div>
        )}
        {isGoalActive && currentWeeks > 0 && (
          <div>{t('pwa.general.studyStreakSkips', { skips: skipsLeft })}</div>
        )}
        {isGoalActive && (
          <LinkButton
            href={`/course/${courseId}/practice`}
            data={{ cy: 'study-streak-practice' }}
            className={{ root: 'text-base', label: 'text-center' }}
          >
            {t('pwa.general.studyStreakPractice')}
          </LinkButton>
        )}
      </div>
    </section>
  )
}

export default StudyStreakCard
