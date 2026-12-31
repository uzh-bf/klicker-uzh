import {
  COURSE_PROFILE_MAX_GOALS,
  type CourseProfileContent,
  type CourseProfileSource,
} from '@klicker-uzh/types'
import { describe, expect, it } from 'vitest'
import { parseCourseProfileContent } from '../src/courseProfile.js'

const source: CourseProfileSource = {
  documentName: 'syllabus.pdf',
  page: 2,
  line: null,
  status: 'FOUND',
}

const content: CourseProfileContent = {
  goals: [
    {
      id: 'g1',
      module: 'Module',
      text: 'Goal',
      bloomLevel: 'apply',
      source,
    },
  ],
  topics: [{ id: 't1', period: 'Week 1', title: 'Topic', source: null }],
  audience: { text: 'Audience', source },
  examFormat: null,
  gradedWorkRule: 'HINTS_ONLY',
  gradedWorkSource: { ...source, page: null, status: 'NOT_FOUND' },
  catalogueUrl:
    'https://studentservices.uzh.ch/uzh/anonym/vvz/index.html#/details/2026/003/SM/51144540',
}

describe('parseCourseProfileContent', () => {
  it('trims text, turns empty optional text into null and drops unknown keys', () => {
    expect(
      parseCourseProfileContent({
        ...content,
        goals: [{ ...content.goals[0], text: ' Goal\r\n', extra: true }],
        topics: [{ ...content.topics[0], period: '  ' }],
        audience: { text: '  ', source },
      })
    ).toEqual({
      ...content,
      topics: [{ ...content.topics[0], period: null }],
      audience: null,
    })
  })

  it('keeps no source for the standard rule', () => {
    expect(
      parseCourseProfileContent({ ...content, gradedWorkRule: 'STANDARD' })
        .gradedWorkSource
    ).toBeNull()
  })

  it('accepts stored profiles without a catalogue link', () => {
    const { catalogueUrl: _, ...older } = content
    expect(parseCourseProfileContent(older).catalogueUrl).toBeNull()
  })

  it.each([
    ['a link to another site', { catalogueUrl: 'https://example.com/' }],
    [
      'a catalogue link without a semester',
      { catalogueUrl: content.catalogueUrl!.replace('/2026/003', '') },
    ],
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
    [
      'an invalid page',
      { audience: { text: 'Audience', source: { ...source, page: 0 } } },
    ],
  ])('rejects %s', (_, change) => {
    expect(() => parseCourseProfileContent({ ...content, ...change })).toThrow()
  })
})
