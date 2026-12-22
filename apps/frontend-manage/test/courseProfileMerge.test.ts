import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  CourseProfileContentInput,
  CourseProfileGradedWorkRule,
} from '@klicker-uzh/graphql/dist/ops'
import {
  applyProposal,
  mergeExtraction,
} from '../src/components/courses/profile/extractCourseProfile.ts'

const STANDARD = 'STANDARD' as CourseProfileGradedWorkRule
const NO_HELP = 'NO_HELP' as CourseProfileGradedWorkRule

const current = {
  content: {
    goals: [{ id: 'g1', text: 'Goal' }],
    topics: [],
    audience: { text: 'Audience' },
    examFormat: null,
    gradedWorkRule: STANDARD,
    sourceFileName: 'goals.md',
  } satisfies CourseProfileContentInput as CourseProfileContentInput,
  unsupported: ['g1', 'audience'],
}

const proposal = {
  content: {
    goals: [{ id: 'g2', text: 'Vague goal' }],
    topics: [{ id: 't1', period: 'Week 1', title: 'Bonds' }],
    audience: { text: 'Audience' },
    examFormat: { text: 'Written exam' },
    gradedWorkRule: NO_HELP,
  },
  unsupported: ['g2', 't1', 'gradedWorkRule'],
  fileName: 'course.pdf',
}

test('a proposal fills empty fields and leaves filled ones to the lecturer', () => {
  const { content, unsupported, pending } = mergeExtraction(current, proposal)

  assert.deepEqual(content, {
    ...proposal.content,
    goals: current.content.goals,
    sourceFileName: 'goals.md, course.pdf',
  })
  // The audience is the same in both, so there is nothing to decide.
  assert.deepEqual(Object.keys(pending), ['goals'])
  assert.deepEqual(unsupported, ['g1', 'audience', 't1', 'gradedWorkRule'])
})

test('a document without new entries changes nothing', () => {
  const merged = mergeExtraction(current, {
    content: {
      goals: [],
      topics: [],
      audience: null,
      examFormat: null,
      gradedWorkRule: STANDARD,
    },
    unsupported: [],
    fileName: 'rules.pdf',
  })

  assert.equal(merged.content, current.content)
  assert.deepEqual(merged.pending, {})
})

test('a chosen proposal replaces the field together with its marks', () => {
  const { content, unsupported } = applyProposal(current, 'goals', proposal)

  assert.deepEqual(content.goals, proposal.content.goals)
  assert.deepEqual(content.audience, current.content.audience)
  assert.deepEqual(unsupported, ['audience', 'g2'])
})
