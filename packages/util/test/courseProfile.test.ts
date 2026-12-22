import {
  COURSE_PROFILE_MAX_GOALS,
  type CourseProfileContent,
} from '@klicker-uzh/types'
import { describe, expect, it } from 'vitest'
import { parseCourseProfileContent } from '../src/courseProfile.js'

const content: CourseProfileContent = {
  goals: [
    {
      id: 'g1',
      module: 'Module',
      text: 'Goal',
      bloomLevel: 'apply',
      sourcePage: 2,
    },
  ],
  topics: [{ id: 't1', period: 'Week 1', title: 'Topic', sourcePage: null }],
  audience: { text: 'Audience', sourcePage: 1 },
  examFormat: null,
  gradedWorkRule: 'HINTS_ONLY',
  sourceFileName: 'syllabus.pdf',
}

describe('parseCourseProfileContent', () => {
  it('trims text, turns empty optional text into null and drops unknown keys', () => {
    expect(
      parseCourseProfileContent({
        ...content,
        goals: [{ ...content.goals[0], text: ' Goal\r\n', extra: true }],
        topics: [{ ...content.topics[0], period: '  ' }],
        audience: { text: '  ', sourcePage: 1 },
      })
    ).toEqual({
      ...content,
      topics: [{ ...content.topics[0], period: null }],
      audience: null,
    })
  })

  it.each([
    ['an empty goal', { goals: [{ ...content.goals[0], text: ' ' }] }],
    ['duplicate ids', { goals: [content.goals[0], content.goals[0]] }],
    [
      'too many goals',
      {
        goals: Array.from(
          { length: COURSE_PROFILE_MAX_GOALS + 1 },
          (_, ix) => ({
            ...content.goals[0],
            id: `g${ix}`,
          })
        ),
      },
    ],
    [
      'an over-long goal',
      { goals: [{ ...content.goals[0], text: 'a'.repeat(501) }] },
    ],
    ['an unknown rule', { gradedWorkRule: 'FULL_HELP' }],
    ['an invalid page', { audience: { text: 'Audience', sourcePage: 0 } }],
  ])('rejects %s', (_, change) => {
    expect(() => parseCourseProfileContent({ ...content, ...change })).toThrow()
  })
})
