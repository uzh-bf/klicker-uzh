import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  needsPin,
  shouldLoadRunningQuiz,
  shouldPollPreCheck,
} from './liveQuizPreCheck'

describe('live quiz participant-list pre-check', () => {
  it('loads the quiz once an eligible participant sees it running', () => {
    assert.equal(
      shouldLoadRunningQuiz({
        status: 'ELIGIBLE',
        quizStatus: 'RUNNING',
        errorMessages: [],
      }),
      true
    )
  })

  it('loads the quiz for a participant added to the list or group while it runs', () => {
    for (const message of [
      'MISSING_ASSESSMENT_COURSE_PARTICIPATION',
      'NOT_IN_VOTER_GROUP',
    ]) {
      assert.equal(
        shouldLoadRunningQuiz({
          status: 'ELIGIBLE',
          quizStatus: 'RUNNING',
          errorMessages: [message],
        }),
        true
      )
    }
  })

  it('stays on the card before the start, when not on the list, or on other errors', () => {
    for (const input of [
      { status: 'ELIGIBLE', quizStatus: 'NOT_STARTED', errorMessages: [] },
      { status: 'NOT_ELIGIBLE', quizStatus: null, errorMessages: [] },
      {
        status: 'ELIGIBLE',
        quizStatus: 'RUNNING',
        errorMessages: ['Internal server error'],
      },
    ]) {
      assert.equal(shouldLoadRunningQuiz(input), false)
    }
  })

  it('leaves PIN prompts to the quiz itself', () => {
    assert.equal(needsPin(['LIVE_QUIZ_PIN_MISSING_ASSESSMENT']), true)
    assert.equal(needsPin(['MISSING_ASSESSMENT_COURSE_PARTICIPATION']), false)
  })

  it('stops checking once the quiz has ended', () => {
    assert.equal(shouldPollPreCheck('NOT_STARTED'), true)
    assert.equal(shouldPollPreCheck(null), true)
    assert.equal(shouldPollPreCheck('ENDED'), false)
  })
})
