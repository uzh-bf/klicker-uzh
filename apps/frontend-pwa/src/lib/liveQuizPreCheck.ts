// Decisions of the session page's participant-list pre-check, kept free of
// React and Apollo so they can be tested on their own.

const NOT_ON_LIST = 'MISSING_ASSESSMENT_COURSE_PARTICIPATION'
const NOT_IN_GROUP = 'NOT_IN_VOTER_GROUP'

// A PIN prompt answers for an eligible participant of a running quiz, so the
// pre-check is not needed there
export function needsPin(errorMessages: string[]) {
  return errorMessages.some((message) => message.startsWith('LIVE_QUIZ_PIN_'))
}

// Reload once the pre-check sees the quiz running for an eligible participant:
// after the start, or after the organiser corrected the list while it was
// running.
// Any other error of the quiz query keeps the page as is, so a failing
// backend cannot cause a reload loop.
export function shouldLoadRunningQuiz({
  status,
  quizStatus,
  errorMessages,
}: {
  status?: string | null
  quizStatus?: string | null
  errorMessages: string[]
}) {
  return (
    status === 'ELIGIBLE' &&
    quizStatus === 'RUNNING' &&
    errorMessages.every((message) =>
      [NOT_ON_LIST, NOT_IN_GROUP].includes(message)
    )
  )
}

// Keep checking while the answer can still change
export function shouldPollPreCheck(quizStatus?: string | null) {
  return quizStatus !== 'ENDED'
}

export function isNotOnList(errorMessages: string[]) {
  return errorMessages.includes(NOT_ON_LIST)
}
