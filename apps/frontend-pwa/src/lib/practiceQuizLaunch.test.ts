import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolvePracticeQuizLaunch } from './practiceQuizLaunch'

const args = {
  courseId: 'synthetic-course',
  path: '/de/course/synthetic-course/practiceQuizzes/synthetic-quiz',
  practiceOrigin: 'https://pwa.example.test',
  assessmentOrigin: 'https://assessment.example.test',
  isAssessmentApp: false,
  previewRequested: false,
}
const named = {
  courseId: args.courseId,
  mode: 'ADAPTIVE',
  isAssessmentEnabled: true,
}
const normal = { ...named, isAssessmentEnabled: false }

test('named and ordinary quizzes redirect to the correct origin, without query tokens', () => {
  assert.deepEqual(resolvePracticeQuizLaunch({ ...args, quiz: named }), {
    kind: 'redirect',
    destination: `${args.assessmentOrigin}${args.path}`,
  })
  assert.deepEqual(
    resolvePracticeQuizLaunch({ ...args, isAssessmentApp: true, quiz: normal }),
    { kind: 'redirect', destination: `${args.practiceOrigin}${args.path}` }
  )
  assert.deepEqual(
    resolvePracticeQuizLaunch({ ...args, isAssessmentApp: true, quiz: named }),
    { kind: 'continue', named: true }
  )
})
test('reject mismatched course IDs and unresolved target hosts; a preview hint does not change the quiz mode', () => {
  assert.deepEqual(
    resolvePracticeQuizLaunch({
      ...args,
      quiz: { ...named, courseId: 'different' },
    }),
    { kind: 'not-found' }
  )
  assert.deepEqual(
    resolvePracticeQuizLaunch({
      ...args,
      quiz: named,
      assessmentOrigin: undefined,
    }),
    { kind: 'not-found' }
  )
  assert.deepEqual(
    resolvePracticeQuizLaunch({ ...args, quiz: named, previewRequested: true }),
    { kind: 'continue', named: true }
  )
})
