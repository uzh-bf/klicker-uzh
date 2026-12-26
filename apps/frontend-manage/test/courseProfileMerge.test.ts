import assert from 'node:assert/strict'
import test from 'node:test'
import type {
  CourseProfileContentInput,
  CourseProfileGradedWorkRule,
  CourseProfileSourceInput,
  CourseProfileSourceStatus,
} from '@klicker-uzh/graphql/dist/ops'
import {
  applyProposal,
  editedSource,
  mergeExtraction,
} from '../src/components/courses/profile/courseProfileMerge.ts'

const STANDARD = 'STANDARD' as CourseProfileGradedWorkRule
const NO_HELP = 'NO_HELP' as CourseProfileGradedWorkRule

function source(
  documentName: string,
  page: number | null,
  status = 'FOUND'
): CourseProfileSourceInput {
  return { documentName, page, status: status as CourseProfileSourceStatus }
}

const current: CourseProfileContentInput = {
  goals: [{ id: 'g1', text: 'Goal', source: source('goals.pdf', 1) }],
  topics: [],
  audience: { text: 'Audience' },
  examFormat: null,
  gradedWorkRule: STANDARD,
  gradedWorkSource: null,
}

const proposal = {
  content: {
    goals: [{ id: 'g2', text: 'Vague goal', source: source('course.pdf', 1) }],
    topics: [{ id: 't1', title: 'Bonds', source: source('course.pdf', 2) }],
    audience: { text: 'Audience', source: source('course.pdf', 1) },
    examFormat: { text: 'Written exam', source: source('course.pdf', 3) },
    gradedWorkRule: NO_HELP,
    gradedWorkSource: source('course.pdf', 4),
  } satisfies CourseProfileContentInput,
  documentName: 'course.pdf',
}

test('a proposal fills empty fields and every entry keeps its own source', () => {
  const { content, pending } = mergeExtraction(current, proposal)

  assert.deepEqual(content, {
    ...proposal.content,
    goals: current.goals,
    audience: current.audience,
  })
  // The audience is the same in both, so there is nothing to decide.
  assert.deepEqual(Object.keys(pending), ['goals'])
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
    documentName: 'rules.pdf',
  })

  assert.equal(merged.content, current)
  assert.deepEqual(merged.pending, {})
})

test('a chosen proposal replaces the field together with its source', () => {
  const goals = applyProposal(current, 'goals', proposal.content)
  assert.deepEqual(goals, { ...current, goals: proposal.content.goals })

  const rule = applyProposal(current, 'gradedWorkRule', proposal.content)
  assert.deepEqual(rule.gradedWorkSource, proposal.content.gradedWorkSource)
})

test('an edit marks a found source and drops one that was never found', () => {
  assert.deepEqual(
    editedSource(source('a.pdf', 2)),
    source('a.pdf', 2, 'EDITED')
  )
  assert.equal(editedSource(source('a.pdf', null, 'NOT_FOUND')), null)
  assert.equal(editedSource(null), null)
})
