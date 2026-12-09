import {
  faArrowsRotate,
  faCircleCheck,
  faCircleInfo,
  faCircleXmark,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  type LiveQuizEligibility,
  LiveQuizEligibilityQuizStatus,
  LiveQuizEligibilityStatus,
} from '@klicker-uzh/graphql/dist/ops'
import { Button, H1 } from '@uzh-bf/design-system'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'

// Self-service pre-check of an assessment live quiz: tells the signed-in
// participant whether they are on the participant list before the quiz runs
function LiveQuizEligibilityCard({
  eligibility,
}: {
  eligibility: Pick<
    LiveQuizEligibility,
    'status' | 'displayName' | 'quizStatus' | 'checkedEmails'
  >
}) {
  const t = useTranslations()
  const router = useRouter()
  const isEligible = eligibility.status === LiveQuizEligibilityStatus.Eligible
  // on the list, but this secret vote is for another group of the list
  const isNotInGroup =
    eligibility.status === LiveQuizEligibilityStatus.NotInGroup

  return (
    <div
      className="mx-auto flex h-full max-w-lg flex-col items-center justify-center gap-4 px-4 py-8 text-center"
      data-cy="live-quiz-eligibility"
    >
      <div
        className={`flex flex-row items-center gap-4 ${isEligible ? 'text-green-700' : isNotInGroup ? 'text-slate-700' : 'text-red-600'}`}
      >
        <FontAwesomeIcon
          icon={
            isEligible
              ? faCircleCheck
              : isNotInGroup
                ? faCircleInfo
                : faCircleXmark
          }
          size="3x"
        />
        <H1 className={{ root: 'mb-0' }}>
          {isEligible
            ? t('pwa.liveQuiz.eligibleTitle')
            : isNotInGroup
              ? t('pwa.liveQuiz.notInGroupTitle')
              : t('pwa.liveQuiz.notEligibleTitle')}
        </H1>
      </div>

      {isNotInGroup ? (
        <>
          <p className="text-gray-700" data-cy="live-quiz-eligibility-name">
            {t('pwa.liveQuiz.notInGroupDescription', {
              name: eligibility.displayName ?? '',
            })}
          </p>
          <p className="text-gray-600">
            {t('pwa.liveQuiz.notInGroupNextSteps')}
          </p>
        </>
      ) : isEligible ? (
        <>
          <p className="text-gray-700" data-cy="live-quiz-eligibility-name">
            {t('pwa.liveQuiz.eligibleDescription', {
              name: eligibility.displayName ?? '',
            })}
          </p>
          <p className="text-gray-600">
            {eligibility.quizStatus === LiveQuizEligibilityQuizStatus.Ended
              ? t('pwa.liveQuiz.eligibleEnded')
              : eligibility.quizStatus === LiveQuizEligibilityQuizStatus.Running
                ? t('pwa.liveQuiz.eligibleRunning')
                : t('pwa.liveQuiz.eligibleNotStarted')}
          </p>
        </>
      ) : (
        <>
          <p className="text-gray-700">
            {t('pwa.liveQuiz.notEligibleDescription')}
          </p>
          {eligibility.checkedEmails.length > 0 ? (
            <>
              <p className="text-gray-600">
                {t('pwa.liveQuiz.notEligibleCheckedEmails')}
              </p>
              <ul
                className="font-mono text-sm text-gray-800"
                data-cy="live-quiz-eligibility-emails"
              >
                {eligibility.checkedEmails.map((email) => (
                  <li key={email}>{email}</li>
                ))}
              </ul>
              <p className="text-gray-600">
                {t('pwa.liveQuiz.notEligibleNextSteps')}
              </p>
            </>
          ) : (
            <p className="text-gray-600">
              {t('pwa.liveQuiz.notEligibleNoEmails')}
            </p>
          )}
        </>
      )}

      {eligibility.quizStatus !== LiveQuizEligibilityQuizStatus.Ended && (
        <Button
          onClick={() => router.reload()}
          className={{ root: 'h-8' }}
          data={{ cy: 'live-quiz-eligibility-refresh' }}
        >
          <Button.Icon icon={faArrowsRotate} />
          <Button.Label>{t('pwa.liveQuiz.refreshPage')}</Button.Label>
        </Button>
      )}
    </div>
  )
}

export default LiveQuizEligibilityCard
