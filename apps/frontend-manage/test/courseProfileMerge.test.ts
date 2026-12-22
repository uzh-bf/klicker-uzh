import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  CourseProfileContentInput,
  CourseProfileGradedWorkRule,
} from '@klicker-uzh/graphql/dist/ops'
import { mergeExtraction } from '../src/components/courses/profile/extractCourseProfile.ts'

const current: CourseProfileContentInput = {
  goals: [{ id: 'g1', text: 'Goal' }],
  topics: [],
  audience: { text: 'Audience' },
  examFormat: null,
  gradedWorkRule: 'NO_HELP' as CourseProfileGradedWorkRule,
  sourceFileName: 'goals.md',
}

test('a second document keeps the fields it says nothing about', () => {
  const { content, keptKeys } = mergeExtraction(
    current,
    {
      profile: {
        goals: [],
        topics: [],
        audience: null,
        examFormat: { text: 'Written exam' },
        gradedWorkRule: 'STANDARD' as CourseProfileGradedWorkRule,
      },
    },
    'exam.pdf'
  )

  assert.deepEqual(content, {
    ...current,
    examFormat: { text: 'Written exam' },
    sourceFileName: 'goals.md, exam.pdf',
  })
  assert.deepEqual(keptKeys, new Set(['g1', 'audience', 'gradedWorkRule']))
})

test('a document that covers every filled field replaces them', () => {
  const profile = {
    goals: [{ id: 'g2', text: 'New goal' }],
    topics: [{ id: 't1', title: 'Topic' }],
    audience: { text: 'New audience' },
    examFormat: null,
    gradedWorkRule: 'HINTS_ONLY' as CourseProfileGradedWorkRule,
  }
  const { content, keptKeys } = mergeExtraction(
    current,
    { profile },
    'syllabus.pdf'
  )

  assert.deepEqual(content, { ...profile, sourceFileName: 'syllabus.pdf' })
  assert.equal(keptKeys.size, 0)
})

test('an outline without weeks does not replace a week plan', () => {
  const weekPlan = [{ id: 't1', period: 'Week 1', title: 'Bonds' }]
  const merge = (topics: CourseProfileContentInput['topics']) =>
    mergeExtraction(
      { ...current, topics: weekPlan },
      {
        profile: {
          goals: [],
          topics,
          audience: null,
          examFormat: null,
          gradedWorkRule: 'STANDARD' as CourseProfileGradedWorkRule,
        },
      },
      'other.pdf'
    )

  const outline = merge([{ id: 't2', period: null, title: 'Module 1' }])
  assert.deepEqual(outline.content.topics, weekPlan)
  assert.ok(outline.keptKeys.has('t1'))

  const newPlan = [{ id: 't3', period: 'Week 1', title: 'Shares' }]
  assert.deepEqual(merge(newPlan).content.topics, newPlan)
})
