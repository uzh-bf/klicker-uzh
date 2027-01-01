import { ElementType } from '@klicker-uzh/prisma/client'
import { describe, expect, it } from 'vitest'
import { normalizeAssessmentAnswer } from '../src/processors/assessmentAudit.js'
import { validateStudentResponse } from '../src/processors/helpers.js'

describe('assessment response validation', () => {
  it.each([
    ['SC', { choices: [{ ix: 0, selected: true }] }],
    [
      'MC',
      {
        choices: [
          { ix: 0, selected: true },
          { ix: 1, selected: false },
        ],
      },
    ],
    [
      'KPRIM',
      {
        choices: [0, 1, 2, 3].map((ix) => ({ ix, selected: ix === 0 })),
      },
    ],
    ['NUMERICAL', { value: '2.5' }],
    ['FREE_TEXT', { value: 'answer' }],
    ['SELECTION', { selection: [17] }],
    ['CASE_STUDY', { assessment: { case: { 1: { criterion: 2 } } } }],
    ['CONTENT', { viewed: true }],
  ] as const)('accepts a valid %s response', (type, response) => {
    expect(
      validateStudentResponse({ type, response, restrictions: undefined })
    ).toEqual({ valid: true })
  })

  it.each([
    [
      'SC',
      { choices: [{ ix: 0, selected: false }] },
      'SINGLE_CHOICE_SELECTION_INVALID',
    ],
    [
      'MC',
      { choices: [{ ix: 0, selected: false }] },
      'MULTIPLE_CHOICE_SELECTION_INVALID',
    ],
    [
      'KPRIM',
      { choices: [{ ix: 0, selected: true }] },
      'KPRIM_CHOICE_COUNT_INVALID',
    ],
    ['NUMERICAL', { value: 'not-a-number' }, 'NUMERICAL_FORMAT_INVALID'],
    ['FREE_TEXT', { value: '' }, 'FREE_TEXT_FORMAT_INVALID'],
    ['SELECTION', { selection: [-1] }, 'SELECTION_FORMAT_INVALID'],
    ['CASE_STUDY', { assessment: {} }, 'CASE_STUDY_FORMAT_INVALID'],
    ['CONTENT', { viewed: false }, 'CONTENT_RESPONSE_INVALID'],
  ] as const)('rejects an invalid %s response with a stable reason', (type, response, reasonCode) => {
    expect(validateStudentResponse({ type, response })).toMatchObject({
      valid: false,
      reasonCode,
    })
  })

  it.each([
    ['out-of-range', 'MC', [{ ix: 4, selected: true }]],
    ['negative', 'MC', [{ ix: -1, selected: true }]],
    ['fractional', 'MC', [{ ix: 0.5, selected: true }]],
    [
      'duplicate',
      'MC',
      [
        { ix: 1, selected: true },
        { ix: 1, selected: false },
      ],
    ],
    ['duplicate', 'KPRIM', [0, 0, 1, 2].map((ix) => ({ ix, selected: true }))],
  ] as const)('rejects a %s %s option index', (_label, type, choices) => {
    expect(
      validateStudentResponse({
        type,
        response: { choices: [...choices] },
        choiceCount: 4,
      })
    ).toMatchObject({ valid: false, reasonCode: 'CHOICES_INDEX_INVALID' })
  })

  it('rejects a malformed choices entry instead of throwing', () => {
    expect(
      validateStudentResponse({
        type: 'MC',
        response: { choices: [null] } as never,
      })
    ).toMatchObject({ valid: false, reasonCode: 'CHOICES_FORMAT_INVALID' })
  })

  it.each([
    ['non-integer entries', { selection: [1.5] }, 4],
    ['more entries than inputs', { selection: [1, 2, 3] }, 2],
    ['non-numeric entries', { selection: ['x'] } as never, 4],
  ])('rejects a selection with %s', (_label, response, numberOfInputs) => {
    expect(
      validateStudentResponse({ type: 'SELECTION', response, numberOfInputs })
    ).toMatchObject({ valid: false, reasonCode: 'SELECTION_FORMAT_INVALID' })
  })

  it('rejects an oversized case-study answer', () => {
    const items = Object.fromEntries(
      Array.from({ length: 101 }, (_, ix) => [ix, { criterion: 1 }])
    )
    expect(
      validateStudentResponse({
        type: 'CASE_STUDY',
        response: { assessment: { case: items } },
      })
    ).toMatchObject({ valid: false, reasonCode: 'CASE_STUDY_FORMAT_INVALID' })
  })

  it('accepts the sparse choices payload the PWA sends', () => {
    expect(
      validateStudentResponse({
        type: 'MC',
        response: { choices: [{ ix: 2, selected: true }] },
        choiceCount: 4,
      })
    ).toEqual({ valid: true })
  })

  it('returns a stable reason without embedding the raw answer', () => {
    const rawAnswer = 'sensitive-answer-value'
    const result = validateStudentResponse({
      type: 'SC',
      response: { value: rawAnswer },
    })

    expect(result).toEqual({
      valid: false,
      reasonCode: 'CHOICES_FORMAT_INVALID',
      message: 'Invalid response submitted for choices question',
    })
    expect(JSON.stringify(result)).not.toContain(rawAnswer)
  })
})

describe('assessment answer normalization', () => {
  it('sorts selected choice IDs and strips unselected choices', () => {
    expect(
      normalizeAssessmentAnswer({
        type: ElementType.MC,
        response: {
          choices: [
            { ix: 4, selected: true },
            { ix: 1, selected: false },
            { ix: 2, selected: true },
          ],
        },
      })
    ).toEqual({ kind: 'MC', selectedOptionIds: [2, 4] })
  })

  it('canonicalizes numerical answers to finite numbers with restrictions', () => {
    expect(
      normalizeAssessmentAnswer({
        type: ElementType.NUMERICAL,
        response: { value: '2.50' },
        restrictions: { min: 0, max: 10 },
      })
    ).toEqual({
      kind: 'NUMERICAL',
      value: 2.5,
      restriction: { minimum: 0, maximum: 10, precision: null },
    })
  })

  it.each([
    ['0x10', 16],
    ['1e2', 100],
  ])('records the graded value for the accepted numerical answer %s', (value, expected) => {
    const response = { value }
    expect(validateStudentResponse({ type: 'NUMERICAL', response }).valid).toBe(
      true
    )
    expect(
      normalizeAssessmentAnswer({ type: ElementType.NUMERICAL, response })
    ).toMatchObject({ kind: 'NUMERICAL', value: expected })
  })

  it('orders nested case-study answers deterministically', () => {
    expect(
      normalizeAssessmentAnswer({
        type: ElementType.CASE_STUDY,
        response: {
          assessment: {
            b: { 2: { z: 1, a: 0 } },
            a: { 1: { c: 2 } },
          },
        },
      })
    ).toEqual({
      kind: 'CASE_STUDY',
      cases: [
        {
          caseId: 'a',
          items: [{ itemId: 1, criteria: [{ criterionId: 'c', response: 2 }] }],
        },
        {
          caseId: 'b',
          items: [
            {
              itemId: 2,
              criteria: [
                { criterionId: 'a', response: 0 },
                { criterionId: 'z', response: 1 },
              ],
            },
          ],
        },
      ],
    })
  })
})
