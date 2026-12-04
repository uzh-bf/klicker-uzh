import {
  computeAwardedCorrectnessPoints,
  computeAwardedPoints,
  computeAwardedXp,
  gradeQuestionCaseStudy,
  gradeQuestionFreeText,
  gradeQuestionKPRIM,
  gradeQuestionMC,
  gradeQuestionNumerical,
  gradeQuestionSC,
  gradeQuestionSelection,
} from '@klicker-uzh/grading'
import type {
  FreeTextRestrictions,
  LiveQuizResponseInput,
  NumericalRestrictions,
} from '@klicker-uzh/types'
import type { ChainableCommander } from 'ioredis'
import {
  DEFAULT_CORRECT_POINTS,
  DEFAULT_POINTS,
  MAX_BONUS_POINTS,
  TIME_TO_ZERO_BONUS,
} from '../constants.js'

const MAX_SELECTION_ENTRIES = 100
const MAX_CASE_STUDY_CASES = 50
const MAX_CASE_STUDY_ITEMS = 100
const MAX_CASE_STUDY_CRITERIA = 50
const MAX_CASE_STUDY_TOTAL_CRITERIA = 500
const MAX_CASE_STUDY_KEY_LENGTH = 100

type LeaderboardUpdate = {
  key: string
  field: string
  increment: number
}

type LeaderboardInput = {
  participantId: string
  participantRole: string
  liveQuizKey: string
  sessionBlockId: string
  pointsAwarded: number
  xpAwarded: number
}

export function getLeaderboardUpdates({
  participantId,
  participantRole,
  liveQuizKey,
  sessionBlockId,
  pointsAwarded,
  xpAwarded,
}: LeaderboardInput): LeaderboardUpdate[] {
  // depending on the participant account type (permanent student account or
  // temporary pseudonym), set the correct points / experience points
  if (participantRole === 'PARTICIPANT') {
    return [
      {
        key: `${liveQuizKey}:b:${sessionBlockId}:lb`,
        field: participantId,
        increment: pointsAwarded,
      },
      {
        key: `${liveQuizKey}:lb`,
        field: participantId,
        increment: pointsAwarded,
      },
      {
        key: `${liveQuizKey}:xp`,
        field: participantId,
        increment: xpAwarded,
      },
    ]
  }
  if (participantRole === 'TEMPORARY_PARTICIPANT') {
    // temporary participants are only granted points, xp cannot be collected
    return [
      {
        key: `${liveQuizKey}:b:${sessionBlockId}:lbTemporary`,
        field: participantId,
        increment: pointsAwarded,
      },
      {
        key: `${liveQuizKey}:lbTemporary`,
        field: participantId,
        increment: pointsAwarded,
      },
    ]
  }
  return []
}

export function updateLeaderboards({
  redisMulti,
  ...input
}: { redisMulti: ChainableCommander } & LeaderboardInput) {
  for (const update of getLeaderboardUpdates(input)) {
    redisMulti.hincrby(update.key, update.field, update.increment)
  }
}

function getPointsWithDefaults(instanceInfo: Record<string, string>) {
  return {
    maxBonus: isNaN(
      parseInt(instanceInfo.maxBonusPoints ?? String(MAX_BONUS_POINTS), 10)
    )
      ? MAX_BONUS_POINTS
      : parseInt(instanceInfo.maxBonusPoints ?? String(MAX_BONUS_POINTS), 10),
    timeToZeroBonus: isNaN(
      parseInt(instanceInfo.timeToZeroBonus ?? String(TIME_TO_ZERO_BONUS), 10)
    )
      ? TIME_TO_ZERO_BONUS
      : parseInt(
          instanceInfo.timeToZeroBonus ?? String(TIME_TO_ZERO_BONUS),
          10
        ),
    defaultPoints: isNaN(
      parseInt(instanceInfo.defaultPoints ?? String(DEFAULT_POINTS), 10)
    )
      ? DEFAULT_POINTS
      : parseInt(instanceInfo.defaultPoints ?? String(DEFAULT_POINTS), 10),
    defaultCorrectPoints: isNaN(
      parseInt(
        instanceInfo.defaultCorrectPoints ?? String(DEFAULT_CORRECT_POINTS),
        10
      )
    )
      ? DEFAULT_CORRECT_POINTS
      : parseInt(
          instanceInfo.defaultCorrectPoints ?? String(DEFAULT_CORRECT_POINTS),
          10
        ),
  }
}

export function validateStudentResponse({
  type,
  response,
  restrictions,
  choiceCount,
  numberOfInputs,
}: {
  // Number of answer options of a choices question; when known, every
  // submitted index must address one of them.
  choiceCount?: number
  // Number of blanks of a selection question; when known, a response cannot
  // contain more entries.
  numberOfInputs?: number
  type:
    | 'SC'
    | 'MC'
    | 'KPRIM'
    | 'NUMERICAL'
    | 'FREE_TEXT'
    | 'SELECTION'
    | 'CASE_STUDY'
    | 'CONTENT'
  response: LiveQuizResponseInput
  restrictions?: NumericalRestrictions | FreeTextRestrictions
}):
  | { valid: true; reasonCode?: never; message?: never }
  | { valid: false; reasonCode: string; message: string } {
  if (type === 'SC' || type === 'MC' || type === 'KPRIM') {
    // response should be of format { ix: number, selected: boolean | undefined }[]
    if (
      !Array.isArray(response.choices) ||
      response.choices.length === 0 ||
      !response.choices.every(
        (r) =>
          typeof r === 'object' &&
          r !== null &&
          typeof r.ix === 'number' &&
          (typeof r.selected === 'boolean' || typeof r.selected === 'undefined')
      )
    ) {
      return {
        valid: false,
        reasonCode: 'CHOICES_FORMAT_INVALID',
        message: 'Invalid response submitted for choices question',
      }
    }

    // indices must be distinct integers addressing an existing option, so a
    // crafted payload cannot add phantom options to the live result counts
    const indices = response.choices.map((r) => r.ix)
    const hasOptionCount =
      typeof choiceCount === 'number' &&
      Number.isSafeInteger(choiceCount) &&
      choiceCount > 0
    if (
      new Set(indices).size !== indices.length ||
      indices.some(
        (ix) =>
          !Number.isSafeInteger(ix) ||
          ix < 0 ||
          (hasOptionCount && ix >= choiceCount)
      )
    ) {
      return {
        valid: false,
        reasonCode: 'CHOICES_INDEX_INVALID',
        message: 'Invalid answer option submitted for choices question',
      }
    }

    // for single choice questions, only exactly one choice should be selected
    if (
      type === 'SC' &&
      response.choices.filter((r) => r.selected).length !== 1
    ) {
      return {
        valid: false,
        reasonCode: 'SINGLE_CHOICE_SELECTION_INVALID',
        message: 'Invalid response submitted for single choice question',
      }
    }

    // for multiple choice questions, at least one choice should be selected
    if (
      type === 'MC' &&
      response.choices.filter((r) => r.selected).length === 0
    ) {
      return {
        valid: false,
        reasonCode: 'MULTIPLE_CHOICE_SELECTION_INVALID',
        message: 'Invalid response submitted for multiple choice question',
      }
    }

    // for KPRIM questions, exactly four choices should be provided
    if (type === 'KPRIM' && response.choices.length !== 4) {
      return {
        valid: false,
        reasonCode: 'KPRIM_CHOICE_COUNT_INVALID',
        message: 'Invalid response submitted for KPRIM question',
      }
    }

    // if all cases are passed, choices response is considered to be valid
    return { valid: true }
  } else if (type === 'NUMERICAL') {
    // response should be a string and be parseable as a number (parsed with
    // Number() like the grading step, so trailing characters are rejected)
    if (
      typeof response.value !== 'string' ||
      !response.value.trim() ||
      !Number.isFinite(Number(response.value))
    ) {
      return {
        valid: false,
        reasonCode: 'NUMERICAL_FORMAT_INVALID',
        message: 'Invalid response submitted for numerical question',
      }
    }

    // if restrictions are defined, check that the parsed number is within the defined bounds
    const parsedResponse = Number(response.value)
    if (
      restrictions &&
      (('min' in restrictions &&
        typeof restrictions.min === 'number' &&
        parsedResponse < restrictions.min) ||
        ('max' in restrictions &&
          typeof restrictions.max === 'number' &&
          parsedResponse > restrictions.max))
    ) {
      return {
        valid: false,
        reasonCode: 'NUMERICAL_OUT_OF_BOUNDS',
        message: 'Numerical response is outside the allowed bounds',
      }
    }

    return { valid: true }
  } else if (type === 'FREE_TEXT') {
    // response should be a string
    if (!response.value || typeof response.value !== 'string') {
      return {
        valid: false,
        reasonCode: 'FREE_TEXT_FORMAT_INVALID',
        message: 'Invalid response submitted for free text question',
      }
    }

    // if restrictions are defined, check that the response satisfies them
    const trimmedResponse = response.value.trim()
    if (
      restrictions &&
      'maxLength' in restrictions &&
      typeof restrictions.maxLength === 'number' &&
      trimmedResponse.length > restrictions.maxLength
    ) {
      return {
        valid: false,
        reasonCode: 'FREE_TEXT_TOO_LONG',
        message: `Free text response exceeds maximum length of ${restrictions.maxLength} characters for free text question`,
      }
    }

    return { valid: true }
  } else if (type === 'SELECTION') {
    // response should be an array of integers; skipped fields are -1 / null /
    // undefined and at least one selection must be made
    const maxEntries =
      typeof numberOfInputs === 'number' &&
      Number.isSafeInteger(numberOfInputs) &&
      numberOfInputs > 0
        ? numberOfInputs
        : MAX_SELECTION_ENTRIES
    if (
      !Array.isArray(response.selection) ||
      response.selection.length === 0 ||
      response.selection.length > maxEntries ||
      !response.selection.every(
        (r) =>
          r === null ||
          typeof r === 'undefined' ||
          (typeof r === 'number' && Number.isSafeInteger(r) && r >= -1)
      ) ||
      response.selection.filter(
        (r) => r !== -1 && typeof r !== 'undefined' && r !== null
      ).length === 0
    ) {
      return {
        valid: false,
        reasonCode: 'SELECTION_FORMAT_INVALID',
        message: 'Invalid response submitted for selection question',
      }
    }

    return { valid: true }
  } else if (type === 'CASE_STUDY') {
    // response should be of the format { [caseId: string]: { [itemId: number]: { [criterionId: string]: number } } }
    // with bounded entry counts and key lengths
    const isBoundedObject = (value: unknown, maxKeys: number) =>
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      Object.keys(value).length > 0 &&
      Object.keys(value).length <= maxKeys &&
      Object.keys(value).every((key) => key.length <= MAX_CASE_STUDY_KEY_LENGTH)
    let criterionCount = 0
    if (
      !isBoundedObject(response.assessment, MAX_CASE_STUDY_CASES) ||
      !Object.values(response.assessment!).every(
        (caseObj) =>
          isBoundedObject(caseObj, MAX_CASE_STUDY_ITEMS) &&
          Object.values(caseObj).every(
            (itemObj) =>
              isBoundedObject(itemObj, MAX_CASE_STUDY_CRITERIA) &&
              Object.values(itemObj as Record<string, unknown>).every(
                (criterionResponse) => {
                  criterionCount += 1
                  return (
                    typeof criterionResponse === 'number' &&
                    Number.isFinite(criterionResponse)
                  )
                }
              )
          )
      ) ||
      criterionCount > MAX_CASE_STUDY_TOTAL_CRITERIA
    ) {
      return {
        valid: false,
        reasonCode: 'CASE_STUDY_FORMAT_INVALID',
        message: 'Invalid response submitted for case study question',
      }
    }

    return { valid: true }
  } else if (type === 'CONTENT') {
    // response should be boolean with value true
    if (!response.viewed) {
      return {
        valid: false,
        reasonCode: 'CONTENT_RESPONSE_INVALID',
        message: 'Invalid response submitted for content question',
      }
    }

    return { valid: true }
  }

  return {
    valid: false,
    reasonCode: 'ELEMENT_TYPE_UNSUPPORTED',
    message: 'Provided invalid question type in answer submission',
  }
}

interface SharedQuestionPointsParams {
  response: LiveQuizResponseInput
  instanceInfo: Record<string, string>
  firstResponseReceivedAt?: string
  responseTimestamp: number
  basePoints?: string
  pointsMultiplier?: string
  parsedSolutions: any
}

export function getChoicesQuestionPoints({
  type,
  choiceCount,
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  basePoints,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams & {
  type: 'SC' | 'MC' | 'KPRIM'
  choiceCount?: string
}) {
  let pointsPercentage: number | null
  if (type === 'SC') {
    pointsPercentage = gradeQuestionSC({
      responseCount: Number(choiceCount),
      response: response.choices!,
      solution: parsedSolutions,
    })
  } else if (type === 'MC') {
    pointsPercentage = gradeQuestionMC({
      responseCount: Number(choiceCount),
      response: response.choices!,
      solution: parsedSolutions,
    })
  } else {
    pointsPercentage = gradeQuestionKPRIM({
      responseCount: Number(choiceCount),
      response: response.choices!,
      solution: parsedSolutions,
    })
  }

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const pointsAwarded = computeAwardedPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    pointsPercentage,
    basePoints: basePoints === 'true' ? true : false,
    pointsMultiplier,
    roundedResult: true,
  })
  const xpAwarded = computeAwardedXp({ pointsPercentage })

  return { pointsAwarded, xpAwarded, pointsPercentage }
}

export function getChoicesQuestionPointsDetails({
  type,
  choiceCount,
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams & {
  type: 'SC' | 'MC' | 'KPRIM'
  choiceCount?: string
}) {
  let pointsPercentage: number | null
  if (type === 'SC') {
    pointsPercentage = gradeQuestionSC({
      responseCount: Number(choiceCount),
      response: response.choices!,
      solution: parsedSolutions,
    })
  } else if (type === 'MC') {
    pointsPercentage = gradeQuestionMC({
      responseCount: Number(choiceCount),
      response: response.choices!,
      solution: parsedSolutions,
    })
  } else {
    pointsPercentage = gradeQuestionKPRIM({
      responseCount: Number(choiceCount),
      response: response.choices!,
      solution: parsedSolutions,
    })
  }

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const { correctnessPoints, bonusPoints } = computeAwardedCorrectnessPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    pointsPercentage,
    pointsMultiplier,
  })
  const xpAwarded = computeAwardedXp({ pointsPercentage })

  return { correctnessPoints, bonusPoints, xpAwarded, pointsPercentage }
}

export function getNumericalQuestionPoints({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  basePoints,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const exactSolutionsDefined =
    typeof parsedSolutions !== 'undefined' &&
    parsedSolutions.length > 0 &&
    (typeof parsedSolutions[0] === 'number' ||
      typeof parsedSolutions[0] === 'string')

  const pointsPercentage = gradeQuestionNumerical({
    response: Number(response.value),
    solutionRanges: exactSolutionsDefined ? undefined : parsedSolutions,
    exactSolutions: exactSolutionsDefined ? parsedSolutions : undefined,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const pointsAwarded = computeAwardedPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    getsMaxPoints: parsedSolutions && pointsPercentage === 1,
    basePoints: basePoints === 'true' ? true : false,
    pointsMultiplier,
    roundedResult: true,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage: pointsPercentage ?? 0,
  })

  return { pointsAwarded, xpAwarded, pointsPercentage }
}

export function getNumericalQuestionPointsDetails({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const exactSolutionsDefined =
    typeof parsedSolutions !== 'undefined' &&
    parsedSolutions.length > 0 &&
    (typeof parsedSolutions[0] === 'number' ||
      typeof parsedSolutions[0] === 'string')

  const pointsPercentage = gradeQuestionNumerical({
    response: Number(response.value),
    solutionRanges: exactSolutionsDefined ? undefined : parsedSolutions,
    exactSolutions: exactSolutionsDefined ? parsedSolutions : undefined,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const { correctnessPoints, bonusPoints } = computeAwardedCorrectnessPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    getsMaxPoints: parsedSolutions && pointsPercentage === 1,
    pointsMultiplier,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage: pointsPercentage ?? 0,
  })

  return { correctnessPoints, bonusPoints, xpAwarded, pointsPercentage }
}

export function getFreeTextQuestionPoints({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  basePoints,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const pointsPercentage = gradeQuestionFreeText({
    response: response.value!.trim(),
    solutions: parsedSolutions,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const pointsAwarded = computeAwardedPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    getsMaxPoints: Boolean(pointsPercentage),
    basePoints: basePoints === 'true' ? true : false,
    pointsMultiplier,
    roundedResult: true,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage: pointsPercentage ?? 0,
  })

  return { pointsAwarded, xpAwarded, pointsPercentage }
}

export function getFreeTextQuestionPointsDetails({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const pointsPercentage = gradeQuestionFreeText({
    response: response.value!.trim(),
    solutions: parsedSolutions,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const { correctnessPoints, bonusPoints } = computeAwardedCorrectnessPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    getsMaxPoints: Boolean(pointsPercentage),
    pointsMultiplier,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage: pointsPercentage ?? 0,
  })

  return { correctnessPoints, bonusPoints, xpAwarded, pointsPercentage }
}

export function getSelectionQuestionPoints({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  basePoints,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const pointsPercentage = gradeQuestionSelection({
    numberOfInputs: parseInt(instanceInfo.numberOfInputs!, 10),
    response: response.selection!.filter(
      (r: number) => r !== -1 && typeof r !== 'undefined' && r !== null
    ), // filter out skipped response fields
    correctAnswers: parsedSolutions,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const pointsAwarded = computeAwardedPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    pointsPercentage,
    basePoints: basePoints === 'true' ? true : false,
    pointsMultiplier,
    roundedResult: true,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage,
  })

  return { pointsAwarded, xpAwarded, pointsPercentage }
}

export function getSelectionQuestionPointsDetails({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const pointsPercentage = gradeQuestionSelection({
    numberOfInputs: parseInt(instanceInfo.numberOfInputs!, 10),
    response: response.selection!.filter(
      (r: number) => r !== -1 && typeof r !== 'undefined' && r !== null
    ), // filter out skipped response fields
    correctAnswers: parsedSolutions,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const { correctnessPoints, bonusPoints } = computeAwardedCorrectnessPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    pointsPercentage,
    pointsMultiplier,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage,
  })

  return { correctnessPoints, bonusPoints, xpAwarded, pointsPercentage }
}

export function getCaseStudyQuestionPoints({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  basePoints,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const pointsPercentage = gradeQuestionCaseStudy({
    response: response.assessment!,
    solutions: parsedSolutions,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const pointsAwarded = computeAwardedPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    pointsPercentage,
    basePoints: basePoints === 'true' ? true : false,
    pointsMultiplier,
    roundedResult: true,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage,
  })

  return { pointsAwarded, xpAwarded, pointsPercentage }
}

export function getCaseStudyQuestionPointsDetails({
  response,
  instanceInfo,
  firstResponseReceivedAt,
  responseTimestamp,
  pointsMultiplier,
  parsedSolutions,
}: SharedQuestionPointsParams) {
  const pointsPercentage = gradeQuestionCaseStudy({
    response: response.assessment!,
    solutions: parsedSolutions,
  })

  const pointsWithDefaults = getPointsWithDefaults(instanceInfo)
  const { correctnessPoints, bonusPoints } = computeAwardedCorrectnessPoints({
    ...pointsWithDefaults,
    firstResponseReceivedAt,
    responseTimestamp,
    pointsPercentage,
    pointsMultiplier,
  })
  const xpAwarded = computeAwardedXp({
    pointsPercentage,
  })

  return { correctnessPoints, bonusPoints, xpAwarded, pointsPercentage }
}
