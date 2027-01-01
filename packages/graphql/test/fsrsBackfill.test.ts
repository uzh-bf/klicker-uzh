import type { ElementData } from '@klicker-uzh/types'
import { describe, expect, it } from 'vitest'
import { computeFsrsResult } from '../src/lib/spacedRepetition.js'
import {
  type BackfillResponse,
  toCurrentChoicesFormat,
  planFsrsBackfill,
  storedAnswerCorrectness,
} from '../src/scripts/fsrsBackfill/replay.js'

const DAY_MS = 24 * 60 * 60 * 1000
const start = new Date('2025-03-01T10:00:00Z')
const day = (n: number) => new Date(start.getTime() + n * DAY_MS)

function elementData(type: string, options: object = {}) {
  return { type, options } as unknown as ElementData
}

const choices = (ixs: number[]) =>
  [0, 1, 2, 3].map((ix) => ({ ix, selected: ixs.includes(ix) }))
const sc = elementData('SC', {
  hasSampleSolution: true,
  choices: [0, 1, 2, 3].map((ix) => ({ ix, correct: ix === 1 })),
})

function response(overrides: Partial<BackfillResponse> = {}): BackfillResponse {
  return {
    id: 1,
    participantId: 'p1',
    trialsCount: 2,
    updatedAt: day(10),
    fsrsStability: null,
    fsrsStabilityFast: null,
    fsrsDifficulty: null,
    nextDueAt: null,
    ...overrides,
  }
}

const answers = [
  { id: 1, participantId: 'p1', createdAt: day(0), response: { choices: [2] } },
  {
    id: 2,
    participantId: 'p1',
    createdAt: day(3),
    response: { choices: choices([1]) },
  },
]

describe('stored answer correctness', () => {
  it('converts choices stored as selected indices', () => {
    expect(toCurrentChoicesFormat({ choices: [0, 2] as never })).toEqual({
      choices: [
        { ix: 0, selected: true },
        { ix: 2, selected: true },
      ],
    })
    const current = { choices: choices([1]) }
    expect(toCurrentChoicesFormat(current)).toBe(current)
  })

  it('grades both choice formats like production', () => {
    expect(storedAnswerCorrectness(sc, { choices: [1] })).toBe(1)
    expect(storedAnswerCorrectness(sc, { choices: choices([1]) })).toBe(1)
    expect(storedAnswerCorrectness(sc, { choices: [2] })).toBe(0)
  })

  it('maps flashcards and questions without a sample solution', () => {
    const flashcard = elementData('FLASHCARD')
    expect(storedAnswerCorrectness(flashcard, { correctness: 'PARTIAL' })).toBe(
      0.5
    )
    expect(storedAnswerCorrectness(flashcard, {})).toBe(0)
    expect(
      storedAnswerCorrectness(elementData('SC', { hasSampleSolution: false }), {
        choices: [],
      })
    ).toBe(1)
  })
})

describe('FSRS backfill plan', () => {
  it('replays the stored answers like the live write path', () => {
    const [outcome] = planFsrsBackfill({
      elementData: sc,
      responses: [response()],
      answers: [...answers].reverse(),
    })

    const first = computeFsrsResult({
      elementData: sc,
      existingResponse: null,
      correctness: 0,
      answeredAt: day(0),
    })!
    const live = computeFsrsResult({
      elementData: sc,
      existingResponse: { ...first, lastAnsweredAt: day(0) },
      correctness: 1,
      answeredAt: day(3),
    })

    expect(outcome).toMatchObject({ status: 'update', after: live })
  })

  it('replays incomplete histories and leaves correct responses alone', () => {
    const [update] = planFsrsBackfill({
      elementData: sc,
      responses: [response()],
      answers,
    })
    if (update?.status !== 'update') throw new Error('expected an update')

    const outcomes = planFsrsBackfill({
      elementData: sc,
      responses: [
        response({ ...update.after }),
        response({ id: 2, trialsCount: 3 }),
        response({ id: 3, participantId: 'p2' }),
      ],
      answers,
    })
    expect(
      outcomes.map((outcome) => ({
        status: outcome.status,
        missingAnswers:
          'missingAnswers' in outcome ? outcome.missingAnswers : undefined,
      }))
    ).toEqual([
      { status: 'unchanged', missingAnswers: 0 },
      // one answer attempt without a stored answer: replay what is stored
      { status: 'update', missingAnswers: 1 },
      { status: 'no answers', missingAnswers: undefined },
    ])
  })

  it('skips elements without recall information', () => {
    const [outcome] = planFsrsBackfill({
      elementData: elementData('CONTENT'),
      responses: [response()],
      answers,
    })
    expect(outcome?.status).toBe('no recall information')
  })
})
