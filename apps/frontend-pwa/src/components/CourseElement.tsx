import { faCalendar } from '@fortawesome/free-regular-svg-icons'
import { faBolt, faCheck, faFire } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { StudyStreak } from '@klicker-uzh/graphql/dist/ops'
import dayjs from 'dayjs'
import { useTranslations } from 'next-intl'
import { twMerge } from 'tailwind-merge'
import LinkButton from './common/LinkButton'

interface CourseElementProps {
  disabled?: boolean
  course: {
    id: string
    startDate: string
    endDate: string
    isSubscribed: boolean
    displayName: string
    studyStreak?: StudyStreak | null
  }
  pushDisabled?: boolean
  onSubscribeClick?: (subscribed: boolean, courseId: string) => void
}

function CourseElement({ disabled, course }: CourseElementProps) {
  const t = useTranslations()
  const isFuture = dayjs(course.startDate).isAfter(dayjs())
  const isPast = dayjs().isAfter(course.endDate)
  const studyStreak = course.studyStreak
  const isStreakVisible =
    !!studyStreak?.isGoalActive &&
    (studyStreak.currentWeeks > 0 || studyStreak.practiceDaysThisWeek > 0)
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat('de-CH', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Europe/Zurich',
    }).format(new Date(date))

  return (
    <div key={course.id} className="flex w-full flex-row items-stretch">
      <LinkButton
        disabled={disabled}
        icon={(isFuture && faCalendar) || (isPast && faCheck) || faBolt}
        className={{
          root: twMerge(
            'h-full flex-1',
            // !!onSubscribeClick && 'rounded-r-none border-r-0',
            isPast && 'text-slate-600',
            disabled && 'text-slate-600 hover:bg-slate-200'
          ),
        }}
        href={disabled ? '' : `/course/${course.id}`}
        data={{ cy: `course-button-${course.displayName}` }}
      >
        <div className="flex w-full items-center justify-between gap-3">
          <div className="min-w-0">
            <div>{course.displayName}</div>
            <div className="whitespace-nowrap text-xs text-slate-500">
              {formatDate(course.startDate)} - {formatDate(course.endDate)}
            </div>
          </div>
          {isStreakVisible && studyStreak.currentWeeks > 0 && (
            <div
              className="flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-orange-700"
              data-cy={`course-study-streak-${course.id}`}
            >
              <FontAwesomeIcon icon={faFire} aria-hidden="true" />
              <span>
                {t('pwa.general.studyStreakWeeks', {
                  weeks: studyStreak.currentWeeks,
                })}
              </span>
            </div>
          )}
        </div>
        {isStreakVisible && (
          <div
            className="mt-1 text-left text-xs text-slate-600"
            data-cy={`course-study-streak-status-${course.id}`}
          >
            {studyStreak.practiceDaysThisWeek >= studyStreak.practiceDaysPerWeek
              ? t('pwa.general.studyStreakWeekReached')
              : studyStreak.isBreakWeek
                ? t('pwa.general.studyStreakBreakWeek')
                : t('pwa.general.studyStreakThisWeek', {
                    days: studyStreak.practiceDaysThisWeek,
                    goal: studyStreak.practiceDaysPerWeek,
                  })}
          </div>
        )}
      </LinkButton>
      {/* // TODO: re-introduce icon for push notifications once they have been fixed */}
      {/* {onSubscribeClick && (
        <div className="self-stretch">
          <Button
            className={{
              root: twMerge(
                'rounded-l-none! h-full p-3',
                pushDisabled
                  ? 'border-slate-400 bg-slate-400 hover:bg-slate-500'
                  : 'border-slate-600 bg-slate-600 hover:bg-slate-500',
                !course.isSubscribed && !pushDisabled && 'cursor-pointer'
              ),
            }}
            disabled={!!pushDisabled}
            onClick={() => {
              if (disabled) return
              onSubscribeClick(course.isSubscribed, course.id)
            }}
            data={{ cy: `course-${course.displayName}-subscribe` }}
          >
            {course.isSubscribed ? (
              <FontAwesomeIcon
                className="text-uzh-yellow-100"
                icon={faBell}
                fixedWidth
              />
            ) : (
              <FontAwesomeIcon
                icon={faBellSlash}
                fixedWidth
                flip="horizontal"
                className="text-red-500"
              />
            )}
          </Button>
        </div>
      )} */}
    </div>
  )
}

export default CourseElement
