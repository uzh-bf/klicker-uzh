import * as DB from '@klicker-uzh/prisma/client'
import type { ElementData, ResponseInput } from '@klicker-uzh/types'
import {
  computeFsrsResult,
  type FsrsResult,
  hasRecallInformation,
} from '../../lib/spacedRepetition.js'
import {
  evaluateCaseStudyAnswerCorrectness,
  evaluateChoicesAnswerCorrectness,
  evaluateFreeTextAnswerCorrectness,
  evaluateNumericalAnswerCorrectness,
  evaluateSelectionAnswerCorrectness,
} from '../../services/stacks.js'

// Logic of the one-time FSRS backfill
// (../2026-12-02_backfill_fsrs_state.ts), kept apart from the script so that it
// is type-checked (tsconfig.fsrs-backfill.json) and unit-tested.

// Convert a stored choice answer to the current format, if it is an array of
// numbers (indices of the selected choices). Otherwise, return it unchanged.
export function toCurrentChoicesFormat(response: ResponseInput): ResponseInput {
  const choices: unknown = response.choices
  if (
    !Array.isArray(choices) ||
    choices.length === 0 ||
    !choices.every((choice) => typeof choice === 'number')
  ) {
    return response
  }
  return {
    ...response,
    choices: (choices as number[]).map((ix) => ({ ix, selected: true })),
  }
}

// correctness of a stored practice answer as computed when it was submitted:
// flashcards by their self-rating, content, QR scans and questions without a
// sample solution as correct, ungradable answers as wrong
export function storedAnswerCorrectness(
  elementData: ElementData,
  storedResponse: unknown
): number {
  const stored =
    storedResponse && typeof storedResponse === 'object' ? storedResponse : {}

  if (elementData.type === DB.ElementType.FLASHCARD) {
    const { correctness } = stored as { correctness?: unknown }
    if (correctness === 'CORRECT') return 1
    if (correctness === 'PARTIAL') return 0.5
    return 0
  }
  if (
    elementData.type === DB.ElementType.CONTENT ||
    elementData.type === DB.ElementType.QR_SCAN
  ) {
    return 1
  }
  if (!elementData.options.hasSampleSolution) return 1

  const response = toCurrentChoicesFormat(stored as ResponseInput)
  switch (elementData.type) {
    case DB.ElementType.SC:
    case DB.ElementType.MC:
    case DB.ElementType.KPRIM:
      return evaluateChoicesAnswerCorrectness({ elementData, response }) ?? 0
    case DB.ElementType.NUMERICAL:
      return evaluateNumericalAnswerCorrectness({ elementData, response }) ?? 0
    case DB.ElementType.FREE_TEXT:
      return evaluateFreeTextAnswerCorrectness({ elementData, response }) ?? 0
    case DB.ElementType.SELECTION:
      return evaluateSelectionAnswerCorrectness({ elementData, response }) ?? 0
    case DB.ElementType.CASE_STUDY:
      return evaluateCaseStudyAnswerCorrectness({ elementData, response }) ?? 0
  }
}

// replay the graded answers of a response, oldest first, from an empty FSRS
// state; null for elements without recall information or without answers
export function replayFsrsResult({
  elementData,
  answers,
}: {
  elementData: ElementData
  answers: { correctness: number; answeredAt: Date }[]
}): FsrsResult | null {
  let result: FsrsResult | null = null
  let lastAnsweredAt: Date | null = null
  for (const { correctness, answeredAt } of answers) {
    result = computeFsrsResult({
      elementData,
      existingResponse: result ? { ...result, lastAnsweredAt } : null,
      correctness,
      answeredAt,
    })
    if (!result) return null
    lastAnsweredAt = answeredAt
  }
  return result
}

export type FsrsFieldValues = {
  fsrsStability: number | null
  fsrsStabilityFast: number | null
  fsrsDifficulty: number | null
  nextDueAt: Date | null
}

export type BackfillResponse = FsrsFieldValues & {
  id: number
  participantId: string
  trialsCount: number
  updatedAt: Date
}

export type BackfillAnswer = {
  id: number
  participantId: string
  createdAt: Date
  response: unknown
}

export type BackfillOutcome =
  | {
      status: 'update'
      responseId: number
      updatedAt: Date
      before: FsrsFieldValues
      after: FsrsResult
      // answer attempts counted on the response without a stored answer
      missingAnswers: number
    }
  | { status: 'unchanged'; responseId: number; missingAnswers: number }
  | { status: 'no recall information' | 'no answers'; responseId: number }

// compare the FSRS values of a response before and after replaying its answers
function sameFsrsValues(before: FsrsFieldValues, after: FsrsResult): boolean {
  return (
    before.fsrsStability === after.fsrsStability &&
    before.fsrsStabilityFast === after.fsrsStabilityFast &&
    before.fsrsDifficulty === after.fsrsDifficulty &&
    before.nextDueAt?.getTime() === after.nextDueAt.getTime()
  )
}

// Recomputes the FSRS state of every response to one element instance by
// replaying its stored answers
export function planFsrsBackfill({
  elementData,
  responses,
  answers,
}: {
  elementData: ElementData
  responses: BackfillResponse[]
  answers: BackfillAnswer[]
}): BackfillOutcome[] {
  if (!hasRecallInformation(elementData)) {
    return responses.map((response) => ({
      status: 'no recall information',
      responseId: response.id,
    }))
  }

  // map participantId -> list of answers
  const answersByParticipant = new Map<string, BackfillAnswer[]>()
  for (const answer of answers) {
    const list = answersByParticipant.get(answer.participantId) ?? []
    list.push(answer)
    answersByParticipant.set(answer.participantId, list)
  }

  return responses.map((response): BackfillOutcome => {
    const history = (answersByParticipant.get(response.participantId) ?? [])
      .slice()
      // sort answers by creation time, then by id to break ties
      .sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id
      )
    if (history.length === 0) {
      return { status: 'no answers', responseId: response.id }
    }
    const missingAnswers = Math.max(response.trialsCount - history.length, 0)

    // replay the history of this student's answers to the element: regrade
    // each stored answer and apply them in order, starting without FSRS state
    // after: the FSRS state and due date the response should hold
    const after = replayFsrsResult({
      elementData,
      answers: history.map((answer) => ({
        correctness: storedAnswerCorrectness(elementData, answer.response),
        answeredAt: answer.createdAt,
      })),
    })!
    // before: the FSRS state and due date currently stored on the response
    const before: FsrsFieldValues = {
      fsrsStability: response.fsrsStability,
      fsrsStabilityFast: response.fsrsStabilityFast,
      fsrsDifficulty: response.fsrsDifficulty,
      nextDueAt: response.nextDueAt,
    }
    return sameFsrsValues(before, after)
      ? { status: 'unchanged', responseId: response.id, missingAnswers }
      : {
          status: 'update',
          responseId: response.id,
          updatedAt: response.updatedAt,
          before,
          after,
          missingAnswers,
        }
  })
}
