import { ICaseStudyElementEvaluationResults } from '@/schema/evaluation.js'
import {
  computeAwardedXp,
  computeSimpleAwardedPoints,
  gradeQuestionCaseStudy,
  gradeQuestionFreeText,
  gradeQuestionKPRIM,
  gradeQuestionMC,
  gradeQuestionNumerical,
  gradeQuestionSC,
  gradeQuestionSelection,
} from '@klicker-uzh/grading'
import * as DB from '@klicker-uzh/prisma/client'
import { Prisma } from '@klicker-uzh/prisma/client'
import type {
  CaseStudyElementData,
  CaseStudySolutionsObject,
  Choice,
  ChoicesElementData,
  ChoicesResponse,
  ContentElementData,
  ElementData,
  ElementInstanceResults,
  ElementOptionsAnswerCollection,
  ElementOptionsCaseStudy,
  ElementOptionsChoices,
  ElementOptionsFreeText,
  ElementOptionsNumerical,
  ElementOptionsSelection,
  ElementResultsCaseStudy,
  ElementResultsChoices,
  ElementResultsContent,
  ElementResultsFlashcard,
  ElementResultsOpen,
  ElementResultsSelection,
  FlashcardElementData,
  FreeTextElementData,
  InstanceEvaluation,
  InstanceEvaluationCaseStudy,
  InstanceEvaluationChoices,
  InstanceEvaluationFreeText,
  InstanceEvaluationNumerical,
  InstanceEvaluationSelection,
  NumericalElementData,
  SelectionElementData,
  SingleCaseStudyResponse,
  SingleQuestionResponse,
  SingleQuestionResponseCaseStudy,
  SingleQuestionResponseChoices,
  SingleQuestionResponseContent,
  SingleQuestionResponseFlashcard,
  SingleQuestionResponseSelection,
  SingleQuestionResponseValue,
} from '@klicker-uzh/types'
import { FlashcardCorrectness, StackFeedbackStatus } from '@klicker-uzh/types'
import {
  getInitialInstanceResults,
  PrismaTransactionClient,
} from '@klicker-uzh/util'
import dayjs from 'dayjs'
import { GraphQLError } from 'graphql'
import { max, mean, median, min, quantileSeq, round, std } from 'mathjs'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { toLowerCase } from 'remeda'
import type { Context } from '../lib/context.js'
import { computeFsrsResult, type FsrsResult } from '../lib/spacedRepetition.js'
import type { CaseStudyElementOptions, ResponseInput } from '../ops.js'
import { upsertDailyTimelineEntry } from './participants.js'

type ExistingInstanceType = DB.ElementInstance & {
  elementStack?: {
    practiceQuizId?: string | null
    microLearningId?: string | null
  } | null
}

export const POINTS_PER_INSTANCE = 10
const POINTS_AWARD_TIMEFRAME_DAYS = 6
const XP_AWARD_TIMEFRAME_DAYS = 1

const flashcardResultMap: Record<FlashcardCorrectness, StackFeedbackStatus> = {
  [FlashcardCorrectness.INCORRECT]: StackFeedbackStatus.INCORRECT,
  [FlashcardCorrectness.PARTIAL]: StackFeedbackStatus.PARTIAL,
  [FlashcardCorrectness.CORRECT]: StackFeedbackStatus.CORRECT,
}

// ! Shared Helper Functions
// #region
interface CombineCorrectnessParamsInput {
  correct: boolean
  partial: boolean
  incorrect: boolean
  existingResponse?: DB.QuestionResponse | null
}

function combineNewCorrectnessParams({
  correct,
  partial,
  incorrect,
}: CombineCorrectnessParamsInput) {
  return {
    // track last answer date
    lastAnsweredAt: new Date(),

    // CORRECT
    correctCount: correct ? 1 : 0,
    correctCountStreak: correct ? 1 : 0,
    lastCorrectAt: correct ? new Date() : undefined,

    // PARTIALLY CORRECT
    partialCorrectCount: partial ? 1 : 0,
    lastPartialCorrectAt: partial ? new Date() : undefined,

    // WRONG
    wrongCount: incorrect ? 1 : 0,
    lastWrongAt: incorrect ? new Date() : undefined,
  }
}

function combineCorrectnessParams({
  correct,
  partial,
  incorrect,
  existingResponse,
}: CombineCorrectnessParamsInput) {
  return {
    // track last answer date
    lastAnsweredAt: new Date(),

    // CORRECT
    correctCount: {
      increment: correct ? 1 : 0,
    },
    correctCountStreak: {
      increment: correct
        ? 1
        : existingResponse
          ? -existingResponse.correctCountStreak
          : 0,
    },
    lastCorrectAt: correct ? new Date() : undefined,

    // PARTIALLY CORRECT
    partialCorrectCount: {
      increment: partial ? 1 : 0,
    },
    lastPartialCorrectAt: partial ? new Date() : undefined,

    // INCORRECT
    wrongCount: {
      increment: incorrect ? 1 : 0,
    },
    lastWrongAt: incorrect ? new Date() : undefined,
  }
}

function computeNewAverageTimes({
  existingInstance,
  existingResponse,
  answerTime,
}: {
  existingInstance: DB.ElementInstance & {
    instanceStatistics: DB.InstanceStatistics | null
  }
  existingResponse: DB.QuestionResponse | null
  answerTime: number
}): { newAverageResponseTime: number; newAverageInstanceTime: number } {
  const existingParticipantCount =
    existingInstance.instanceStatistics!.uniqueParticipantCount
  const existingInstanceTime =
    existingInstance.instanceStatistics!.averageTimeSpent
  const newAverageResponseTime = existingResponse
    ? (existingResponse.averageTimeSpent * existingResponse.trialsCount +
        answerTime) /
      (existingResponse.trialsCount + 1)
    : answerTime
  const newAverageInstanceTime = existingResponse
    ? (existingInstanceTime! * existingParticipantCount -
        existingResponse.averageTimeSpent +
        answerTime) /
      existingParticipantCount
    : ((existingInstanceTime ?? 0) * existingParticipantCount + answerTime) /
      (existingParticipantCount + 1)

  return { newAverageResponseTime, newAverageInstanceTime }
}

function computeUpdatedInstanceStatistics({
  participation,
  existingResponse,
  newAverageInstanceTime,
  answerCorrect,
  answerPartial,
  answerIncorrect,
  instanceInPracticeQuiz,
}: {
  participation: Pick<DB.Participation, 'id'> | null
  existingResponse: DB.QuestionResponse | null
  newAverageInstanceTime?: number
  answerCorrect: boolean
  answerPartial: boolean
  answerIncorrect: boolean
  instanceInPracticeQuiz: boolean
}) {
  return participation
    ? {
        update: {
          uniqueParticipantCount: {
            increment: Number(!existingResponse),
          },
          averageTimeSpent: newAverageInstanceTime ?? 0,
          correctCount: {
            increment: Number(answerCorrect),
          },
          partialCorrectCount: {
            increment: Number(answerPartial),
          },
          wrongCount: {
            increment: Number(answerIncorrect),
          },
          firstCorrectCount: {
            increment: Number(
              answerCorrect && !existingResponse && instanceInPracticeQuiz
            ),
          },
          firstPartialCorrectCount: {
            increment: Number(
              answerPartial && !existingResponse && instanceInPracticeQuiz
            ),
          },
          firstWrongCount: {
            increment: Number(
              answerIncorrect && !existingResponse && instanceInPracticeQuiz
            ),
          },
          lastCorrectCount: {
            increment:
              Number(answerCorrect && instanceInPracticeQuiz) -
              Number(
                existingResponse?.lastResponseCorrectness ===
                  DB.ResponseCorrectness.CORRECT
              ),
          },
          lastPartialCorrectCount: {
            increment:
              Number(answerPartial && instanceInPracticeQuiz) -
              Number(
                existingResponse?.lastResponseCorrectness ===
                  DB.ResponseCorrectness.PARTIAL
              ),
          },
          lastWrongCount: {
            increment:
              Number(answerIncorrect && instanceInPracticeQuiz) -
              Number(
                existingResponse?.lastResponseCorrectness ===
                  DB.ResponseCorrectness.WRONG
              ),
          },
        },
      }
    : {
        update: {
          anonymousCorrectCount: {
            increment: Number(answerCorrect),
          },
          anonymousPartialCorrectCount: {
            increment: Number(answerPartial),
          },
          anonymousWrongCount: {
            increment: Number(answerIncorrect),
          },
        },
      }
}

export function combineStackStatus({
  prevStatus,
  newStatus,
}: {
  prevStatus: StackFeedbackStatus
  newStatus: StackFeedbackStatus
}) {
  // if the new status is not valid, return the previous one
  if (
    newStatus !== StackFeedbackStatus.INCORRECT &&
    newStatus !== StackFeedbackStatus.PARTIAL &&
    newStatus !== StackFeedbackStatus.CORRECT
  ) {
    return prevStatus
  }

  if (prevStatus === StackFeedbackStatus.UNANSWERED) {
    // if this is the first response to the stack, set the feedback to the result
    return newStatus
  } else if (prevStatus === StackFeedbackStatus.CORRECT) {
    // only keep the value at correct, if the answer was correct (partial otherwise)
    return newStatus === StackFeedbackStatus.CORRECT
      ? StackFeedbackStatus.CORRECT
      : StackFeedbackStatus.PARTIAL
  } else if (prevStatus === StackFeedbackStatus.INCORRECT) {
    // if the result is correct or partially correct, switch to partial
    return newStatus === StackFeedbackStatus.INCORRECT
      ? StackFeedbackStatus.INCORRECT
      : StackFeedbackStatus.PARTIAL
  }

  // if the state before was partial, keep it as partial (independent of the grading result)
  return prevStatus
}
// #endregion

// A registered microlearning submission is one attempt across all elements.
// Other activities keep their existing per-element transactions.
type ResponseContext =
  | Context
  | { user: Context['user']; microLearningTx: PrismaTransactionClient }

function inResponseTransaction<T>(
  ctx: ResponseContext,
  write: (prisma: PrismaTransactionClient) => Promise<T>
) {
  return 'microLearningTx' in ctx
    ? write(ctx.microLearningTx)
    : ctx.prisma.$transaction(write)
}

// Serialize awards for this course without blocking foreign-key checks when
// another activity creates the student's first daily timeline.
async function lockParticipation(
  prisma: PrismaTransactionClient,
  courseId: string,
  participantId: string
) {
  const [locked] = await prisma.$queryRaw<{ id: number }[]>`
    SELECT "id" FROM "Participation"
    WHERE "courseId" = ${courseId}::uuid AND "participantId" = ${participantId}::uuid
    FOR NO KEY UPDATE
  `
  return locked?.id
}

// Serialize updates to shared totals while still allowing foreign-key checks.
async function lockElementInstance(
  prisma: PrismaTransactionClient,
  id: number
) {
  await prisma.$queryRaw`
    SELECT "id" FROM "ElementInstance" WHERE "id" = ${id} FOR NO KEY UPDATE
  `
}

// ! Flashcard Response Logic
// #region
async function getValidateFlashcardInstance({
  prisma,
  id,
  participantId,
  response,
}: {
  prisma: PrismaTransactionClient
  id: number
  participantId?: string
  response: FlashcardCorrectness
}) {
  const existingInstance = await prisma.elementInstance.findUnique({
    where: {
      id,
      elementType: DB.ElementType.FLASHCARD,
    },
    include: {
      elementStack: true,
      instanceStatistics: true,
      responses: participantId
        ? {
            where: {
              participantId,
            },
          }
        : false,
    },
  })

  // check if the instance exists and the response is valid
  if (
    !existingInstance ||
    existingInstance.elementType !== DB.ElementType.FLASHCARD ||
    ![
      FlashcardCorrectness.INCORRECT,
      FlashcardCorrectness.PARTIAL,
      FlashcardCorrectness.CORRECT,
    ].includes(response)
  ) {
    return null
  }

  return existingInstance
}

function updateFlashcardResults({
  previousResults,
  response,
}: {
  previousResults: ElementResultsFlashcard
  response: FlashcardCorrectness
}): ElementResultsFlashcard {
  return {
    ...previousResults,
    [response]: (previousResults[response] ?? 0) + 1,
    total: previousResults.total + 1,
  }
}

function computeFlashcardResponseContent({
  response,
  existingResponse,
  elementData,
}: {
  response: FlashcardCorrectness
  existingResponse: DB.QuestionResponse | null
  elementData: ElementData
}): {
  responseCorrectness: DB.ResponseCorrectness
  aggregatedResponses: ElementResultsFlashcard
  resultFsrs: FsrsResult | null
} {
  const prevResponses = existingResponse?.aggregatedResponses
  const aggregatedResponses =
    prevResponses && FlashcardCorrectness.CORRECT in prevResponses
      ? prevResponses
      : {
          [FlashcardCorrectness.INCORRECT]: 0,
          [FlashcardCorrectness.PARTIAL]: 0,
          [FlashcardCorrectness.CORRECT]: 0,
          total: 0,
        }

  const correctness =
    response === FlashcardCorrectness.CORRECT
      ? 1
      : response === FlashcardCorrectness.PARTIAL
        ? 0.5
        : 0
  const responseCorrectness =
    correctness === 1
      ? DB.ResponseCorrectness.CORRECT
      : correctness === 0
        ? DB.ResponseCorrectness.WRONG
        : DB.ResponseCorrectness.PARTIAL

  return {
    responseCorrectness,
    aggregatedResponses,
    resultFsrs: computeFsrsResult({
      elementData,
      existingResponse,
      correctness,
    }),
  }
}

async function createFlashcardResponseDetail({
  prisma,
  id,
  response,
  courseId,
  answerTime,
  existingInstance,
  participantId,
}: {
  prisma: PrismaTransactionClient
  id: number
  response: FlashcardCorrectness
  courseId: string
  answerTime: number
  existingInstance: ExistingInstanceType
  participantId: string
}) {
  await prisma.questionResponseDetail.create({
    data: {
      response: {
        correctness: response,
      },
      timeSpent: answerTime,
      participant: {
        connect: { id: participantId },
      },
      elementInstance: {
        connect: { id },
      },
      practiceQuiz: existingInstance.elementStack?.practiceQuizId
        ? {
            connect: {
              id: existingInstance.elementStack?.practiceQuizId,
            },
          }
        : undefined,
      microLearning: existingInstance.elementStack?.microLearningId
        ? {
            connect: {
              id: existingInstance.elementStack?.microLearningId,
            },
          }
        : undefined,
      participation: {
        connect: {
          courseId_participantId: {
            courseId,
            participantId: participantId,
          },
        },
      },
    },
  })
}

async function upsertFlashcardResponse({
  prisma,
  id,
  participantId,
  courseId,
  response,
  newAverageResponseTime,
  existingInstance,
  existingResponse,
  responseCorrectness,
  aggregatedResponses,
  resultFsrs,
}: {
  prisma: PrismaTransactionClient
  id: number
  participantId: string
  courseId: string
  response: FlashcardCorrectness
  newAverageResponseTime: number
  existingInstance: ExistingInstanceType
  existingResponse: DB.QuestionResponse | null
  responseCorrectness: DB.ResponseCorrectness
  aggregatedResponses: ElementResultsFlashcard
  resultFsrs: FsrsResult | null
}) {
  await prisma.questionResponse.upsert({
    where: {
      participantId_elementInstanceId: {
        participantId: participantId,
        elementInstanceId: id,
      },
    },
    create: {
      participant: {
        connect: { id: participantId },
      },
      averageTimeSpent: newAverageResponseTime ?? 0,
      elementInstance: {
        connect: { id },
      },
      practiceQuiz: existingInstance.elementStack?.practiceQuizId
        ? {
            connect: {
              id: existingInstance.elementStack?.practiceQuizId,
            },
          }
        : undefined,
      microLearning: existingInstance.elementStack?.microLearningId
        ? {
            connect: {
              id: existingInstance.elementStack?.microLearningId,
            },
          }
        : undefined,
      course: {
        connect: {
          id: courseId,
        },
      },
      participation: {
        connect: {
          courseId_participantId: {
            courseId,
            participantId: participantId,
          },
        },
      },
      // RESPONSE and aggregated response creation
      firstResponse: {
        correctness: response,
      },
      firstResponseCorrectness: responseCorrectness,
      lastResponse: {
        correctness: response,
      },
      lastResponseCorrectness: responseCorrectness,
      aggregatedResponses: {
        ...aggregatedResponses,
        total: 1,
        [response]: 1,
      },
      trialsCount: 1,

      ...combineNewCorrectnessParams({
        correct: response === FlashcardCorrectness.CORRECT,
        partial: response === FlashcardCorrectness.PARTIAL,
        incorrect: response === FlashcardCorrectness.INCORRECT,
      }),

      ...resultFsrs,
    },
    update: {
      // RESPONSE
      lastResponse: {
        correctness: response,
      },
      lastResponseCorrectness: responseCorrectness,
      averageTimeSpent: newAverageResponseTime ?? 0,
      aggregatedResponses: {
        ...aggregatedResponses,
        [response]: aggregatedResponses[response] + 1,
        total: aggregatedResponses.total + 1,
      },

      trialsCount: {
        increment: 1,
      },

      ...combineCorrectnessParams({
        correct: response === FlashcardCorrectness.CORRECT,
        partial: response === FlashcardCorrectness.PARTIAL,
        incorrect: response === FlashcardCorrectness.INCORRECT,
        existingResponse,
      }),

      ...resultFsrs,
    },
  })
}

async function respondToFlashcard(
  {
    id,
    courseId,
    response,
    answerTime,
    participation,
    skipTracking = false,
  }: {
    id: number
    courseId: string
    response: FlashcardCorrectness
    answerTime: number
    participation: Pick<DB.Participation, 'id'> | null
    skipTracking?: boolean
  },
  ctx: ResponseContext
) {
  // create result from flashcard response
  const result = {
    grading: flashcardResultMap[response],
    score: null,
  }

  if (skipTracking) {
    return result
  }

  // variable summaries for code readability
  const answerCorrect = response === FlashcardCorrectness.CORRECT
  const answerPartial = response === FlashcardCorrectness.PARTIAL
  const answerIncorrect = response === FlashcardCorrectness.INCORRECT

  const transactionResult = await inResponseTransaction(ctx, async (prisma) => {
    const existingInstance = await getValidateFlashcardInstance({
      prisma,
      id,
      participantId:
        ctx.user?.role === DB.UserRole.PARTICIPANT ? ctx.user.sub : undefined,
      response,
    })

    if (
      !existingInstance ||
      !(FlashcardCorrectness.CORRECT in existingInstance.results) ||
      !(FlashcardCorrectness.PARTIAL in existingInstance.anonymousResults)
    ) {
      return null
    }

    const existingResponse =
      existingInstance.responses &&
      existingInstance.responses.length > 0 &&
      existingInstance.responses[0]
        ? existingInstance.responses[0]
        : null

    // compute new aggregated results on element instance
    const newResults = updateFlashcardResults({
      previousResults: participation
        ? existingInstance.results
        : existingInstance.anonymousResults,
      response,
    })

    // average answer time computations if participant is logged in
    const { newAverageResponseTime, newAverageInstanceTime } = participation
      ? computeNewAverageTimes({
          existingInstance,
          existingResponse,
          answerTime,
        })
      : {
          newAverageInstanceTime: undefined,
          newAverageResponseTime: answerTime,
        }

    // compute updated instance statistics
    const instanceInPracticeQuiz =
      !!existingInstance.elementStack?.practiceQuizId
    const statisticsUpdate = computeUpdatedInstanceStatistics({
      participation,
      existingResponse,
      newAverageInstanceTime,
      answerCorrect,
      answerPartial,
      answerIncorrect,
      instanceInPracticeQuiz,
    })

    await prisma.elementInstance.update({
      where: {
        id,
      },
      data: {
        results: participation ? newResults : undefined,
        anonymousResults: participation ? undefined : newResults,
        instanceStatistics: statisticsUpdate,
      },
    })

    // early return: anonymous submissions (no login or login without participation in this course)
    if (
      !ctx.user?.sub ||
      ctx.user?.role !== DB.UserRole.PARTICIPANT ||
      !participation
    ) {
      return result
    }

    // create question detail response
    await createFlashcardResponseDetail({
      prisma,
      id,
      response,
      courseId,
      answerTime,
      existingInstance,
      participantId: ctx.user.sub,
    })

    // compute metrics for the aggregated user-specific response entry
    const { responseCorrectness, aggregatedResponses, resultFsrs } =
      computeFlashcardResponseContent({
        response,
        existingResponse,
        elementData: existingInstance.elementData,
      })

    // upsert the user-specific response entry
    await upsertFlashcardResponse({
      prisma,
      id,
      participantId: ctx.user.sub,
      courseId,
      response,
      newAverageResponseTime,
      existingInstance,
      existingResponse,
      responseCorrectness,
      aggregatedResponses,
      resultFsrs,
    })

    // return the results for evaluation illustration
    return result
  })

  return transactionResult
}
// #endregion

// ! Content Element Response Logic
// #region
async function getValidateContentInstance({
  prisma,
  id,
  participantId,
}: {
  prisma: PrismaTransactionClient
  id: number
  participantId?: string
}) {
  const existingInstance = await prisma.elementInstance.findUnique({
    where: {
      id,
      elementType: DB.ElementType.CONTENT,
    },
    include: {
      elementStack: true,
      instanceStatistics: true,
      responses: participantId
        ? {
            where: {
              participantId,
            },
          }
        : false,
    },
  })

  return existingInstance
}

async function createContentResponseDetail({
  prisma,
  id,
  courseId,
  answerTime,
  existingInstance,
  participantId,
}: {
  prisma: PrismaTransactionClient
  id: number
  courseId: string
  answerTime: number
  existingInstance: ExistingInstanceType
  participantId: string
}) {
  await prisma.questionResponseDetail.create({
    data: {
      response: {
        viewed: true,
      },
      timeSpent: answerTime,
      participant: {
        connect: { id: participantId },
      },
      elementInstance: {
        connect: { id },
      },
      practiceQuiz: existingInstance.elementStack?.practiceQuizId
        ? {
            connect: {
              id: existingInstance.elementStack?.practiceQuizId,
            },
          }
        : undefined,
      microLearning: existingInstance.elementStack?.microLearningId
        ? {
            connect: {
              id: existingInstance.elementStack?.microLearningId,
            },
          }
        : undefined,
      participation: {
        connect: {
          courseId_participantId: {
            courseId,
            participantId: participantId,
          },
        },
      },
    },
  })
}

async function upsertContentResponse({
  prisma,
  id,
  participantId,
  courseId,
  newAverageResponseTime,
  existingInstance,
  aggregatedResponses,
}: {
  prisma: PrismaTransactionClient
  id: number
  participantId: string
  courseId: string
  newAverageResponseTime: number
  existingInstance: ExistingInstanceType
  aggregatedResponses: ElementResultsContent
}) {
  await prisma.questionResponse.upsert({
    where: {
      participantId_elementInstanceId: {
        participantId,
        elementInstanceId: id,
      },
    },
    create: {
      participant: {
        connect: { id: participantId },
      },
      averageTimeSpent: newAverageResponseTime ?? 0,
      elementInstance: {
        connect: { id },
      },
      practiceQuiz: existingInstance.elementStack?.practiceQuizId
        ? {
            connect: {
              id: existingInstance.elementStack?.practiceQuizId,
            },
          }
        : undefined,
      microLearning: existingInstance.elementStack?.microLearningId
        ? {
            connect: {
              id: existingInstance.elementStack?.microLearningId,
            },
          }
        : undefined,
      course: {
        connect: {
          id: courseId,
        },
      },
      participation: {
        connect: {
          courseId_participantId: {
            courseId,
            participantId,
          },
        },
      },
      // RESPONSE and aggregated response creation
      firstResponse: {
        viewed: true,
      },
      firstResponseCorrectness: DB.ResponseCorrectness.CORRECT,
      lastResponse: {
        viewed: true,
      },
      lastResponseCorrectness: DB.ResponseCorrectness.CORRECT,
      trialsCount: 1,

      // AGGREGATED RESPONSES
      aggregatedResponses: {
        total: 1,
      },

      // CORRECT
      correctCount: 1,
      correctCountStreak: 1,
      lastAnsweredAt: new Date(),
      lastCorrectAt: new Date(),
    },
    update: {
      // RESPONSE
      averageTimeSpent: newAverageResponseTime ?? 0,
      lastResponse: {
        viewed: true,
      },
      lastResponseCorrectness: DB.ResponseCorrectness.CORRECT,
      trialsCount: {
        increment: 1,
      },

      // AGGREGATED RESPONSES
      aggregatedResponses: {
        total: aggregatedResponses.total + 1,
      },

      // CORRECT
      correctCount: {
        increment: 1,
      },
      correctCountStreak: {
        increment: 1,
      },
      lastAnsweredAt: new Date(),
      lastCorrectAt: new Date(),
    },
  })
}

async function respondToContent(
  {
    id,
    courseId,
    answerTime,
    participation,
    skipTracking = false,
  }: {
    id: number
    courseId: string
    answerTime: number
    participation: Pick<DB.Participation, 'id'> | null
    skipTracking?: boolean
  },
  ctx: ResponseContext
) {
  // context elements can only be "read" when submitted
  const result = {
    grading: StackFeedbackStatus.CORRECT,
    score: null,
  }

  if (skipTracking) {
    return result
  }

  const transactionResult = await inResponseTransaction(ctx, async (prisma) => {
    const existingInstance = await getValidateContentInstance({
      prisma,
      id,
      participantId:
        ctx.user?.role === DB.UserRole.PARTICIPANT ? ctx.user?.sub : undefined,
    })

    // check if the instance exists and the response is valid
    if (!existingInstance) {
      return null
    }

    const existingResponse =
      existingInstance.responses &&
      existingInstance.responses.length > 0 &&
      existingInstance.responses[0]
        ? existingInstance.responses[0]
        : null

    // average answer time computations if participant is logged in
    const { newAverageResponseTime, newAverageInstanceTime } = participation
      ? computeNewAverageTimes({
          existingInstance,
          existingResponse,
          answerTime,
        })
      : {
          newAverageInstanceTime: undefined,
          newAverageResponseTime: answerTime,
        }

    // compute updated instance statistics
    const instanceInPracticeQuiz =
      !!existingInstance.elementStack?.practiceQuizId
    const statisticsUpdate = computeUpdatedInstanceStatistics({
      participation,
      existingResponse,
      newAverageInstanceTime,
      answerCorrect: true,
      answerPartial: false,
      answerIncorrect: false,
      instanceInPracticeQuiz,
    })

    // update results on element instance
    const newResults = participation
      ? { total: existingInstance.results.total + 1 }
      : { total: existingInstance.anonymousResults.total + 1 }
    await prisma.elementInstance.update({
      where: {
        id,
      },
      data: {
        results: participation ? newResults : undefined,
        anonymousResults: participation ? undefined : newResults,
        instanceStatistics: statisticsUpdate,
      },
    })

    // early return: anonymous submissions (no login or login without participation in this course)
    if (
      !ctx.user?.sub ||
      ctx.user?.role !== DB.UserRole.PARTICIPANT ||
      !participation
    ) {
      return result
    }

    // create question detail response
    await createContentResponseDetail({
      prisma,
      id,
      courseId,
      answerTime,
      existingInstance,
      participantId: ctx.user.sub,
    })

    const aggregatedResponses = existingResponse?.aggregatedResponses ?? {
      total: 0,
    }

    // create / update question response
    await upsertContentResponse({
      prisma,
      id,
      participantId: ctx.user.sub,
      courseId,
      newAverageResponseTime,
      existingInstance,
      aggregatedResponses,
    })

    return result
  })

  return transactionResult
}
// #endregion

// ! Question Response Logic
// #region
type SharedEvaluationProps =
  | 'elementType'
  | 'feedbacks'
  | 'numAnswers'
  | 'score'
  | 'xp'
  | 'percentile'
  | 'pointsMultiplier'
  | 'explanation'

type ChoicesEvaluationReturnType = Pick<
  InstanceEvaluationChoices,
  SharedEvaluationProps | 'choices'
>
type NumericalEvaluationReturnType = Pick<
  InstanceEvaluationNumerical,
  SharedEvaluationProps | 'solutionRanges' | 'exactSolutions' | 'responses'
>
type FreeTextEvaluationReturnType = Pick<
  InstanceEvaluationFreeText,
  SharedEvaluationProps | 'solutions' | 'answers'
>
type SelectionEvaluationReturnType = Pick<
  InstanceEvaluationSelection,
  SharedEvaluationProps | 'answerSolutionIds' | 'selectionResponses'
>
type CaseStudyEvaluationReturnType = Pick<
  InstanceEvaluationCaseStudy,
  SharedEvaluationProps | 'assessments' | 'studySolutions'
>

function stackInCourse(courseId: string) {
  // Use the activity's course because the stack's courseId is optional.
  return {
    OR: [
      { type: 'PRACTICE_QUIZ', practiceQuiz: { courseId } },
      { type: 'MICROLEARNING', microLearning: { courseId } },
    ],
  } satisfies Prisma.ElementStackWhereInput
}

async function getValidateElementInstance({
  prisma,
  id,
  stackId,
  courseId,
  participantId,
}: {
  prisma: PrismaTransactionClient
  id: number
  stackId: number
  courseId: string
  participantId?: string
}) {
  const existingInstance = await prisma.elementInstance.findUnique({
    where: {
      id,
      elementStackId: stackId,
      elementStack: stackInCourse(courseId),
    },
    include: {
      elementStack: true,
      instanceStatistics: true,
      responses: participantId
        ? {
            where: {
              participantId,
            },
          }
        : false,
    },
  })

  return existingInstance
}

function questionGrade(
  type: DB.ElementType,
  correctness: number | null,
  multiplier?: number
) {
  const pointsMultiplier = multiplier ?? 1
  const percentile = correctness ?? 0
  const score =
    type === DB.ElementType.NUMERICAL || type === DB.ElementType.FREE_TEXT
      ? percentile * POINTS_PER_INSTANCE * pointsMultiplier
      : computeSimpleAwardedPoints({
          points: POINTS_PER_INSTANCE,
          pointsPercentage: correctness,
          pointsMultiplier,
        })

  return {
    score,
    xp: computeAwardedXp({ pointsPercentage: correctness }),
    percentile,
    pointsMultiplier,
  }
}

function evaluateChoicesElementResponse({
  elementData,
  results,
  anonymousResults,
  grade,
}: {
  elementData: ChoicesElementData
  results: ElementResultsChoices
  anonymousResults: ElementResultsChoices
  grade: ReturnType<typeof questionGrade>
}): ChoicesEvaluationReturnType | null {
  return {
    elementType: elementData.type,
    feedbacks: elementData.options.choices,
    numAnswers: results.total + anonymousResults.total,
    choices: combineChoicesResults({
      choices: elementData.options.choices,
      results: results.choices,
      anonymousResults: anonymousResults.choices,
    }),
    ...grade,
    explanation: elementData.explanation,
  }
}

function evaluateNumericalElementResponse({
  elementData,
  results,
  anonymousResults,
  grade,
}: {
  elementData: NumericalElementData
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
  grade: ReturnType<typeof questionGrade>
}): NumericalEvaluationReturnType | null {
  return {
    elementType: DB.ElementType.NUMERICAL,
    feedbacks: [],
    numAnswers: results.total + anonymousResults.total,
    responses: combineNumericalResults({
      results,
      anonymousResults,
    }),
    ...grade,
    explanation: elementData.explanation,
    solutionRanges: elementData.options.solutionRanges ?? [],
    exactSolutions: elementData.options.exactSolutions ?? [],
  }
}

function evaluateFreeTextElementResponse({
  elementData,
  results,
  anonymousResults,
  grade,
}: {
  elementData: FreeTextElementData
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
  grade: ReturnType<typeof questionGrade>
}): FreeTextEvaluationReturnType | null {
  return {
    elementType: DB.ElementType.FREE_TEXT,
    feedbacks: [],
    numAnswers: results.total + anonymousResults.total,
    answers: combineFreeTextResults({
      results,
      anonymousResults,
    }),
    ...grade,
    explanation: elementData.explanation,
    solutions: elementData.options.solutions ?? [],
  }
}

function evaluateSelectionElementResponse({
  elementData,
  results,
  anonymousResults,
  grade,
}: {
  elementData: SelectionElementData
  results: ElementResultsSelection
  anonymousResults: ElementResultsSelection
  grade: ReturnType<typeof questionGrade>
}): SelectionEvaluationReturnType | null {
  return {
    elementType: DB.ElementType.SELECTION,
    feedbacks: [],
    numAnswers: results.total + anonymousResults.total,
    selectionResponses: combineSelectionResults({
      results,
      anonymousResults,
      answerOptions: elementData.options.answerCollection!,
    }),
    ...grade,
    explanation: elementData.explanation,
    answerSolutionIds: elementData.options.answerCollectionSolutionIds ?? [],
  }
}

function evaluateCaseStudyElementResponse({
  elementData,
  results,
  anonymousResults,
  grade,
}: {
  elementData: CaseStudyElementData
  results: ElementResultsCaseStudy
  anonymousResults: ElementResultsCaseStudy
  grade: ReturnType<typeof questionGrade>
}): CaseStudyEvaluationReturnType | null {
  return {
    elementType: DB.ElementType.CASE_STUDY,
    feedbacks: [],
    numAnswers: results.total + anonymousResults.total,
    assessments: reduceCaseStudyResults({
      results,
      anonymousResults,
      options: elementData.options,
    }),
    studySolutions: elementData.options.cases.map((c) => ({
      caseId: c.id,
      solutions: elementData.options.hasSampleSolution ? c.solutions! : [],
    })),
    ...grade,
    explanation: elementData.explanation,
  }
}

function computeQuestionEvaluation({
  elementData,
  results,
  anonymousResults,
  grade,
}: {
  elementData: ElementData
  results: ElementInstanceResults
  anonymousResults: ElementInstanceResults
  grade: ReturnType<typeof questionGrade>
}) {
  if (
    (elementData.type === DB.ElementType.SC ||
      elementData.type === DB.ElementType.MC ||
      elementData.type === DB.ElementType.KPRIM) &&
    'choices' in results &&
    'choices' in anonymousResults
  ) {
    return evaluateChoicesElementResponse({
      elementData,
      results,
      anonymousResults,
      grade,
    })
  } else if (
    elementData.type === DB.ElementType.NUMERICAL &&
    'responses' in results &&
    'responses' in anonymousResults
  ) {
    return evaluateNumericalElementResponse({
      elementData,
      results,
      anonymousResults,
      grade,
    })
  } else if (
    elementData.type === DB.ElementType.FREE_TEXT &&
    'responses' in results &&
    'responses' in anonymousResults
  ) {
    return evaluateFreeTextElementResponse({
      elementData,
      results,
      anonymousResults,
      grade,
    })
  } else if (
    elementData.type === DB.ElementType.SELECTION &&
    'selections' in results &&
    'selections' in anonymousResults
  ) {
    return evaluateSelectionElementResponse({
      elementData,
      results,
      anonymousResults,
      grade,
    })
  } else if (
    elementData.type === DB.ElementType.CASE_STUDY &&
    'assessments' in results &&
    'assessments' in anonymousResults
  ) {
    return evaluateCaseStudyElementResponse({
      elementData,
      results,
      anonymousResults,
      grade,
    })
  } else {
    return null
  }
}

export function evaluateChoicesAnswerCorrectness({
  elementData,
  response,
}: {
  elementData: ChoicesElementData
  response: ResponseInput
}) {
  if (
    !('choices' in response) ||
    response.choices === null ||
    typeof response.choices === 'undefined' ||
    ((elementData.type === DB.ElementType.SC ||
      elementData.type === DB.ElementType.MC) &&
      response.choices.length === 0)
  ) {
    return null
  }

  const elementOptions = elementData.options
  const solution = elementOptions.choices.reduce<number[]>((acc, choice) => {
    if (choice.correct) return [...acc, choice.ix]
    return acc
  }, [])

  if (elementData.type === DB.ElementType.SC) {
    const correctness = gradeQuestionSC({
      responseCount: elementOptions.choices.length,
      response: response.choices,
      solution,
    })
    return correctness
  } else if (elementData.type === DB.ElementType.MC) {
    const correctness = gradeQuestionMC({
      responseCount: elementOptions.choices.length,
      response: response.choices,
      solution,
    })
    return correctness
  } else {
    const correctness = gradeQuestionKPRIM({
      responseCount: elementOptions.choices.length,
      response: response.choices,
      solution,
    })
    return correctness
  }
}

export function evaluateNumericalAnswerCorrectness({
  elementData,
  response,
}: {
  elementData: NumericalElementData
  response: ResponseInput
}) {
  if (
    !('value' in response) ||
    response.value === null ||
    typeof response.value === 'undefined'
  ) {
    return null
  }

  const correctness = gradeQuestionNumerical({
    response: parseFloat(String(response.value)),
    solutionRanges: elementData.options.solutionRanges ?? [],
    exactSolutions: elementData.options.exactSolutions ?? [],
  })
  return correctness
}

export function evaluateFreeTextAnswerCorrectness({
  elementData,
  response,
  treatFTDefaultCorrect = false,
}: {
  elementData: FreeTextElementData
  response: ResponseInput
  treatFTDefaultCorrect?: boolean
}) {
  // if the corresponding option is activated, treat FT questions without a sample solution always as correct
  if (treatFTDefaultCorrect && !elementData.options.hasSampleSolution) {
    return 1
  }

  if (
    !('value' in response) ||
    response.value === null ||
    typeof response.value === 'undefined'
  ) {
    return null
  }

  const correctness = gradeQuestionFreeText({
    response: response.value,
    solutions: elementData.options.solutions ?? [],
  })
  return correctness
}

export function evaluateSelectionAnswerCorrectness({
  elementData,
  response,
}: {
  elementData: SelectionElementData
  response: ResponseInput
}) {
  if (!elementData.options.hasSampleSolution) {
    return 1
  }

  if (
    !('selection' in response) ||
    !response.selection ||
    response.selection.length === 0
  ) {
    return null
  }

  const correctness = gradeQuestionSelection({
    numberOfInputs: elementData.options.numberOfInputs!,
    response: response.selection,
    correctAnswers: elementData.options.answerCollectionSolutionIds,
  })
  return correctness
}

export function evaluateCaseStudyAnswerCorrectness({
  elementData,
  response,
}: {
  elementData: CaseStudyElementData
  response: ResponseInput
}) {
  if (!elementData.options.hasSampleSolution) {
    return 1
  }

  if (
    !('assessment' in response) ||
    !response.assessment ||
    response.assessment.length === 0
  ) {
    return null
  }

  const hasSolutions = elementData.options.cases.every(
    (caseItem) => caseItem.solutions && caseItem.solutions.length > 0
  )
  const correctness = hasSolutions
    ? gradeQuestionCaseStudy({
        response: response.assessment,
        solutions: elementData.options.cases.map((caseItem) => ({
          caseId: caseItem.id,
          itemSolutions: caseItem.solutions!,
        })),
      })
    : null
  return correctness
}

export function updateChoicesResults({
  previousResults,
  response,
}: {
  previousResults: ElementResultsChoices
  response: ResponseInput
}): { results: ElementResultsChoices; modified: boolean } {
  const results = previousResults
  let updatedResults = results

  if (
    !('choices' in response) ||
    response.choices === null ||
    typeof response.choices === 'undefined'
  ) {
    return { results, modified: false }
  }

  updatedResults.choices = (
    response as SingleQuestionResponseChoices
  ).choices.reduce((acc, choiceResponse) => {
    acc[choiceResponse.ix] = (acc[choiceResponse.ix] ?? 0) + 1
    return acc
  }, results.choices)
  updatedResults.total = results.total + 1
  return { results: updatedResults, modified: true }
}

export function updateNumericalResults({
  previousResults,
  elementData,
  response,
  correct,
}: {
  previousResults: ElementResultsOpen
  elementData: ElementData
  response: ResponseInput
  correct?: boolean
}): { results: ElementResultsOpen; modified: boolean } {
  // verify the input types
  if (elementData.type !== DB.ElementType.NUMERICAL) {
    return { results: previousResults, modified: false }
  }

  const MD5 = createHash('md5')
  const results = previousResults
  let updatedResults = results

  // validate format of response
  if (
    !('value' in response) ||
    typeof response.value === 'undefined' ||
    response.value === null ||
    response.value === ''
  ) {
    return { results, modified: false }
  }

  // make sure that restrictions are fulfilled
  const parsedValue = parseFloat(response.value)
  if (
    isNaN(parsedValue) ||
    (typeof elementData.options.restrictions?.min === 'number' &&
      parsedValue < elementData.options.restrictions.min) ||
    (typeof elementData.options.restrictions?.max === 'number' &&
      parsedValue > elementData.options.restrictions.max) ||
    parsedValue > 1e30 || // prevent overflow
    parsedValue < -1e30 // prevent underflow
  ) {
    return { results, modified: false }
  }

  const value = String(parsedValue)
  MD5.update(value)
  const hashedValue = MD5.digest('hex')

  if (Object.keys(results.responses).includes(hashedValue)) {
    updatedResults.responses = {
      ...results.responses,
      [hashedValue]: {
        ...results.responses[hashedValue]!,
        count: results.responses[hashedValue]!.count + 1,
      },
    }
  } else {
    updatedResults.responses = {
      ...results.responses,
      [hashedValue]: { value: value, count: 1, correct: correct },
    }
  }
  updatedResults.total = results.total + 1
  return { results: updatedResults, modified: true }
}

export function updateFreeTextResults({
  previousResults,
  elementData,
  response,
  correct,
}: {
  previousResults: ElementResultsOpen
  elementData: ElementData
  response: ResponseInput
  correct?: boolean
}): { results: ElementResultsOpen; modified: boolean } {
  // verify the input types
  if (elementData.type !== DB.ElementType.FREE_TEXT) {
    return { results: previousResults, modified: false }
  }

  const MD5 = createHash('md5')
  const results = previousResults
  let updatedResults = results

  // validate format of response and check that restrictions are fulfilled
  if (
    !('value' in response) ||
    typeof response.value === 'undefined' ||
    response.value === null ||
    response.value === '' ||
    (typeof elementData.options.restrictions?.maxLength === 'number' &&
      response.value.length > elementData.options.restrictions?.maxLength)
  ) {
    return { results, modified: false }
  }

  const value = toLowerCase(response.value.trim())
  MD5.update(value)
  const hashedValue = MD5.digest('hex')

  if (Object.keys(results.responses).includes(hashedValue)) {
    updatedResults.responses = {
      ...results.responses,
      [hashedValue]: {
        ...results.responses[hashedValue]!,
        count: results.responses[hashedValue]!.count + 1,
      },
    }
  } else {
    updatedResults.responses = {
      ...results.responses,
      [hashedValue]: {
        value: value,
        count: 1,
        correct: correct,
      },
    }
  }
  updatedResults.total = results.total + 1
  return { results: updatedResults, modified: true }
}

export function updateSelectionResults({
  previousResults,
  response,
}: {
  previousResults: ElementResultsSelection
  response: ResponseInput
}) {
  if (
    !('selection' in response) ||
    !response.selection ||
    response.selection.length === 0
  ) {
    return { results: previousResults, modified: false }
  }

  // increment all values in updatedSelections that are contained in response.selection
  let updatedSelections = { ...previousResults.selections }
  response.selection.forEach((ix) => {
    if (ix in updatedSelections && typeof updatedSelections[ix] === 'number') {
      updatedSelections[ix] = updatedSelections[ix] + 1
    }
  })

  return {
    results: {
      selections: updatedSelections,
      total: previousResults.total + 1,
    },
    modified: true,
  }
}

function convertCaseStudySolutionsObject({
  instance,
}: {
  instance: DB.ElementInstance
}): CaseStudySolutionsObject | undefined {
  // convert case study solutions to object for faster access (if sample solution is defined)
  const options = instance.elementData.options as CaseStudyElementOptions
  const caseStudySolutions = options.hasSampleSolution
    ? options.cases.reduce<CaseStudySolutionsObject>((acc, caseObj) => {
        acc[caseObj.id] = caseObj.solutions!.reduce(
          (itemAcc, { itemId, criteriaSolutions }) => {
            itemAcc[String(itemId)] = criteriaSolutions.reduce(
              (criterionAcc, { criterionId, min, max }) => {
                criterionAcc[criterionId] = { min, max }
                return criterionAcc
              },
              {}
            )
            return itemAcc
          },
          {}
        )
        return acc
      }, {})
    : undefined

  return caseStudySolutions
}

export function updateCaseStudyResults({
  previousResults,
  response,
  solutions,
}: {
  previousResults: ElementResultsCaseStudy
  response: ResponseInput
  solutions?: CaseStudySolutionsObject
}) {
  if (
    !('assessment' in response) ||
    !response.assessment ||
    response.assessment.length === 0
  ) {
    return { results: previousResults, modified: false }
  }

  // update aggregated assessments wherever new values are provided
  const newAssessments = { ...previousResults.assessments }
  response.assessment.forEach((caseResponse) => {
    const caseId = caseResponse.caseId

    caseResponse.itemResponses.forEach((itemResponse) => {
      const itemId = itemResponse.itemId

      itemResponse.criterionResponses.forEach((criterionResponse) => {
        const criterionId = criterionResponse.criterionId
        const responseValue = criterionResponse.response

        // hash response value for efficient access (as done for open results)
        const MD5 = createHash('md5')
        MD5.update(String(responseValue))
        const responseHash = MD5.digest('hex')

        // get existing responses for this case, item, and criterion
        const existingCombinedResponses =
          newAssessments[caseId]?.[String(itemId)]?.[criterionId]

        // compute correctness of new response value
        const sampleSolution =
          solutions?.[caseId]?.[String(itemId)]?.[criterionId]
        const responseCorrectness = sampleSolution
          ? responseValue >= sampleSolution.min - Number.EPSILON &&
            responseValue <= sampleSolution.max + Number.EPSILON
          : undefined

        // update existing response or create new response
        if (!existingCombinedResponses) {
          // even on initialization, all keys should already be set correctly
          throw new Error('Existing combined responses are missing')
        } else {
          // increment counter of existing identical response or create new entry otherwise
          if (Object.keys(existingCombinedResponses).includes(responseHash)) {
            newAssessments[caseId]![String(itemId)]![criterionId]![
              responseHash
            ] = {
              ...existingCombinedResponses[responseHash]!,
              count: existingCombinedResponses[responseHash]!.count + 1,
            }
          } else {
            newAssessments[caseId]![String(itemId)]![criterionId]![
              responseHash
            ] = {
              value: responseValue,
              count: 1,
              correct: responseCorrectness,
            }
          }
        }
      })
    })
  })

  return {
    results: {
      assessments: newAssessments,
      total: previousResults.total + 1,
    },
    modified: true,
  }
}

// Grade the immutable answer once. The personal history and the class
// distribution each apply that answer to their own current counts.
function prepareQuestionAnswer(
  instance: DB.ElementInstance,
  response: ResponseInput
) {
  const { elementData } = instance
  switch (elementData.type) {
    case DB.ElementType.SC:
    case DB.ElementType.MC:
    case DB.ElementType.KPRIM:
      return {
        correctness: elementData.options.hasSampleSolution
          ? evaluateChoicesAnswerCorrectness({ elementData, response })
          : 1,
        apply: (previousResults: ElementInstanceResults) =>
          'choices' in previousResults
            ? updateChoicesResults({ previousResults, response })
            : null,
      }
    case DB.ElementType.NUMERICAL:
    case DB.ElementType.FREE_TEXT: {
      const correctness = !elementData.options.hasSampleSolution
        ? 1
        : elementData.type === DB.ElementType.NUMERICAL
          ? evaluateNumericalAnswerCorrectness({ elementData, response })
          : evaluateFreeTextAnswerCorrectness({ elementData, response })
      const update =
        elementData.type === DB.ElementType.NUMERICAL
          ? updateNumericalResults
          : updateFreeTextResults
      return {
        correctness,
        apply: (previousResults: ElementInstanceResults) =>
          'responses' in previousResults
            ? update({
                previousResults,
                elementData,
                response,
                correct: correctness === 1,
              })
            : null,
      }
    }
    case DB.ElementType.SELECTION:
      return {
        correctness: evaluateSelectionAnswerCorrectness({
          elementData,
          response,
        }),
        apply: (previousResults: ElementInstanceResults) =>
          'selections' in previousResults
            ? updateSelectionResults({ previousResults, response })
            : null,
      }
    case DB.ElementType.CASE_STUDY: {
      const solutions = convertCaseStudySolutionsObject({ instance })
      return {
        correctness: evaluateCaseStudyAnswerCorrectness({
          elementData,
          response,
        }),
        apply: (previousResults: ElementInstanceResults) =>
          'assessments' in previousResults
            ? updateCaseStudyResults({ previousResults, response, solutions })
            : null,
      }
    }
    default:
      return null
  }
}

function computeAwardedPointsAndXP({
  score,
  xp,
  existingResponse,
  participation,
  instance,
}: {
  score: number
  xp: number
  existingResponse: DB.QuestionResponse | null
  participation: Pick<DB.Participation, 'id'> | null
  instance: DB.ElementInstance
}): {
  pointsAwarded: number | null
  newPointsFrom: Date | undefined
  lastAwardedAt: Date | undefined
  lastXpAwardedAt: Date
  xpAwarded: number
  newXpFrom: Date
} {
  const hasParticipation = participation !== null

  // award points and xp based on the previous response being outside the timeframe
  if (existingResponse) {
    // update points for registered course participants
    const pointsOutsideTimeframe =
      !existingResponse.lastAwardedAt ||
      dayjs(existingResponse.lastAwardedAt).isBefore(
        dayjs().subtract(
          instance?.options.resetTimeDays ?? POINTS_AWARD_TIMEFRAME_DAYS,
          'days'
        )
      )

    let pointsAwarded: number | null
    let lastAwardedAt: Date | undefined
    let newPointsFrom: Date | undefined

    if (hasParticipation) {
      pointsAwarded = pointsOutsideTimeframe ? score : 0
      lastAwardedAt =
        pointsOutsideTimeframe || !existingResponse.lastAwardedAt
          ? new Date()
          : existingResponse.lastAwardedAt
      newPointsFrom = dayjs(lastAwardedAt)
        .add(
          instance?.options.resetTimeDays ?? POINTS_AWARD_TIMEFRAME_DAYS,
          'days'
        )
        .toDate()
    } else {
      pointsAwarded = null
      lastAwardedAt = undefined
      newPointsFrom = undefined
    }

    // update experience points (independent of active participation -> stored directly on participant)
    const xpOutsideTimeframe =
      !existingResponse.lastXpAwardedAt ||
      dayjs(existingResponse.lastXpAwardedAt).isBefore(
        dayjs().subtract(XP_AWARD_TIMEFRAME_DAYS, 'days')
      )

    const xpAwarded = xpOutsideTimeframe ? xp : 0
    const lastXpAwardedAt =
      xpOutsideTimeframe || !existingResponse.lastXpAwardedAt
        ? new Date()
        : existingResponse.lastXpAwardedAt
    const newXpFrom = dayjs(lastXpAwardedAt)
      .add(XP_AWARD_TIMEFRAME_DAYS, 'days')
      .toDate()

    return {
      pointsAwarded,
      newPointsFrom,
      lastAwardedAt,
      xpAwarded,
      newXpFrom,
      lastXpAwardedAt,
    }
  }

  // no previous response exists -> award points and xp based on the current response and if participation exists
  const lastAwardedAt = hasParticipation ? new Date() : undefined
  const newPointsFrom = hasParticipation
    ? dayjs(lastAwardedAt)
        .add(
          instance?.options.resetTimeDays ?? POINTS_AWARD_TIMEFRAME_DAYS,
          'days'
        )
        .toDate()
    : undefined
  const newXpFrom = dayjs(lastAwardedAt)
    .add(XP_AWARD_TIMEFRAME_DAYS, 'days')
    .toDate()

  return {
    pointsAwarded: hasParticipation ? score : null,
    newPointsFrom,
    lastAwardedAt,
    xpAwarded: xp,
    newXpFrom,
    lastXpAwardedAt: new Date(),
  }
}

async function upsertQuestionResponse({
  prisma,
  id,
  participantId,
  participationId,
  courseId,
  response,
  correctness,
  score,
  pointsAwarded,
  lastAwardedAt,
  xpAwarded,
  lastXpAwardedAt,
  newAverageResponseTime,
  existingResponse,
  newAggResponses,
  practiceQuizId,
  microLearningId,
  resultFsrs,
}: {
  prisma: PrismaTransactionClient
  id: number
  participantId: string
  participationId: number
  courseId: string
  response: ResponseInput
  correctness: number
  score: number
  pointsAwarded: number | null
  lastAwardedAt: Date
  xpAwarded: number
  lastXpAwardedAt: Date
  newAverageResponseTime: number
  existingResponse: DB.QuestionResponse | null
  newAggResponses: ElementInstanceResults
  practiceQuizId?: string
  microLearningId?: string
  resultFsrs: FsrsResult | null
}) {
  const responseCorrectness =
    correctness === 1
      ? DB.ResponseCorrectness.CORRECT
      : correctness === 0
        ? DB.ResponseCorrectness.WRONG
        : DB.ResponseCorrectness.PARTIAL

  await prisma.questionResponse.upsert({
    select: { id: true },
    where: {
      participantId_elementInstanceId: {
        participantId,
        elementInstanceId: id,
      },
    },
    create: {
      totalScore: score,
      totalPointsAwarded: pointsAwarded,
      totalXpAwarded: xpAwarded,
      trialsCount: 1,
      averageTimeSpent: newAverageResponseTime ?? 0,
      lastAwardedAt,
      lastXpAwardedAt,
      firstResponse: response as SingleQuestionResponse,
      firstResponseCorrectness: responseCorrectness,
      lastResponse: response as SingleQuestionResponse,
      lastResponseCorrectness: responseCorrectness,
      aggregatedResponses: newAggResponses,
      participantId,
      participationId,
      elementInstanceId: id,
      practiceQuizId,
      microLearningId,
      courseId,

      // compute and store new correctness parameters
      ...combineNewCorrectnessParams({
        correct: correctness === 1,
        partial: correctness > 0 && correctness < 1,
        incorrect: correctness === 0,
      }),

      ...resultFsrs,
    },
    update: {
      lastResponse: response as SingleQuestionResponse,
      lastResponseCorrectness: responseCorrectness,
      aggregatedResponses: newAggResponses,
      lastAwardedAt,
      lastXpAwardedAt,
      trialsCount: {
        increment: 1,
      },
      averageTimeSpent: newAverageResponseTime ?? 0,
      totalScore: {
        increment: score,
      },
      totalPointsAwarded:
        typeof pointsAwarded === 'number' ? { increment: pointsAwarded } : null,
      totalXpAwarded: {
        increment: xpAwarded,
      },

      ...combineCorrectnessParams({
        correct: correctness === 1,
        partial: correctness > 0 && correctness < 1,
        incorrect: correctness === 0,
        existingResponse,
      }),

      ...resultFsrs,
    },
  })
}

async function createQuestionResponseDetail({
  prisma,
  id,
  participantId,
  participationId,
  response,
  score,
  pointsAwarded,
  xpAwarded,
  answerTime,
  practiceQuizId,
  microLearningId,
}: {
  prisma: PrismaTransactionClient
  id: number
  participantId: string
  participationId: number
  response: ResponseInput
  score: number
  pointsAwarded: number | null
  xpAwarded: number
  answerTime: number
  practiceQuizId?: string
  microLearningId?: string
}) {
  await prisma.questionResponseDetail.create({
    select: { id: true },
    data: {
      score,
      pointsAwarded,
      xpAwarded,
      timeSpent: answerTime,
      response: response as SingleQuestionResponse,
      participantId,
      participationId,
      elementInstanceId: id,
      practiceQuizId,
      microLearningId,
    },
  })
}

async function incrementParticipantXp({
  prisma,
  participantId,
  xpAwarded,
}: {
  prisma: PrismaTransactionClient
  participantId: string
  xpAwarded: number
}) {
  await prisma.participant.update({
    where: {
      id: participantId,
    },
    data: {
      xp: {
        increment: xpAwarded,
      },
    },
  })
}

async function updateLeaderboardOnQuestionResponse({
  prisma,
  participantId,
  courseId,
  pointsAwarded,
}: {
  prisma: PrismaTransactionClient
  participantId: string
  courseId: string
  pointsAwarded: number
}) {
  return prisma.leaderboardEntry.upsert({
    where: {
      type_participantId_courseId: { type: 'COURSE', courseId, participantId },
    },
    create: { type: 'COURSE', courseId, participantId, score: pointsAwarded },
    update: { score: { increment: pointsAwarded } },
    select: { id: true },
  })
}

export async function respondToQuestion(
  {
    id,
    stackId,
    courseId,
    response,
    answerTime,
    participation,
    skipTracking,
  }: {
    id: number
    stackId: number
    courseId: string
    response: ResponseInput
    answerTime: number
    participation: Pick<DB.Participation, 'id'> | null
    skipTracking?: boolean
  },
  ctx: ResponseContext
) {
  return inResponseTransaction(ctx, async (prisma) => {
    const participantId =
      participation && ctx.user?.role === DB.UserRole.PARTICIPANT
        ? ctx.user.sub
        : undefined

    if (!skipTracking && !('microLearningTx' in ctx)) {
      if (participantId && participation) {
        const lockedId = await lockParticipation(
          prisma,
          courseId,
          participantId
        )
        if (lockedId !== participation.id) return null
      } else {
        // Anonymous answers have only the shared aggregate to update.
        await lockElementInstance(prisma, id)
      }
    }

    const existingInstance = await getValidateElementInstance({
      prisma,
      id,
      stackId,
      courseId,
      participantId,
    })
    if (!existingInstance?.elementData) return null

    const existingResponse = existingInstance.responses?.[0] ?? null
    const answer = prepareQuestionAnswer(existingInstance, response)
    if (!answer) return null
    const grade = questionGrade(
      existingInstance.elementData.type,
      answer.correctness,
      existingInstance.options.pointsMultiplier
    )
    const { percentile, score } = grade
    const awards =
      participantId && participation
        ? computeAwardedPointsAndXP({
            score,
            xp: grade.xp,
            existingResponse,
            participation,
            instance: existingInstance,
          })
        : undefined

    if (participantId && participation && awards && !skipTracking) {
      const personal = answer.apply(
        existingResponse?.aggregatedResponses ??
          getInitialInstanceResults(existingInstance.elementData)
      )
      if (!personal?.modified) return null
      const { pointsAwarded, lastAwardedAt, lastXpAwardedAt, xpAwarded } =
        awards
      const { newAverageResponseTime } = computeNewAverageTimes({
        existingInstance,
        existingResponse,
        answerTime,
      })
      const resultFsrs = computeFsrsResult({
        elementData: existingInstance.elementData,
        existingResponse,
        correctness: percentile,
      })

      // Use the locked enrollment and the validated activity keys directly.
      await createQuestionResponseDetail({
        prisma,
        id,
        participantId,
        participationId: participation.id,
        response,
        score,
        pointsAwarded,
        xpAwarded,
        answerTime,
        practiceQuizId:
          existingInstance.elementStack?.practiceQuizId ?? undefined,
        microLearningId:
          existingInstance.elementStack?.microLearningId ?? undefined,
      })

      // upsert the question response
      await upsertQuestionResponse({
        prisma,
        id,
        participantId,
        participationId: participation.id,
        courseId,
        response,
        correctness: percentile,
        score,
        pointsAwarded,
        lastAwardedAt: lastAwardedAt ?? new Date(),
        xpAwarded,
        lastXpAwardedAt: lastXpAwardedAt ?? new Date(),
        newAverageResponseTime,
        existingResponse,
        newAggResponses: personal.results,
        practiceQuizId:
          existingInstance.elementStack?.practiceQuizId ?? undefined,
        microLearningId:
          existingInstance.elementStack?.microLearningId ?? undefined,
        resultFsrs,
      })

      // increment participant xp
      if (xpAwarded > 0) {
        await incrementParticipantXp({
          prisma,
          participantId,
          xpAwarded,
        })
      }

      const balance =
        pointsAwarded === null
          ? null
          : await updateLeaderboardOnQuestionResponse({
              prisma,
              participantId,
              courseId,
              pointsAwarded,
            })
      if (xpAwarded > 0 || pointsAwarded !== null) {
        await upsertDailyTimelineEntry({
          prisma,
          participantId,
          courseId,
          xpAwarded,
          pointsAwarded: pointsAwarded ?? undefined,
        })
      }

      // Linking a first balance upgrades the participation lock. Do this
      // after the timeline so concurrent group awards can check its foreign key.
      if (balance) {
        await prisma.participation.updateMany({
          where: { id: participation.id, courseLeaderboardId: null },
          data: { courseLeaderboardId: balance.id },
        })
      }
    }

    let current = existingInstance
    if (participantId && !skipTracking) {
      // Only the aggregate update needs a shared lock. Another student can
      // finish while we record personal history, points, XP and the timeline.
      await lockElementInstance(prisma, id)
      const latest = await getValidateElementInstance({
        prisma,
        id,
        stackId,
        courseId,
      })
      if (
        !latest ||
        latest.elementId !== existingInstance.elementId ||
        latest.elementType !== existingInstance.elementType ||
        latest.elementStackId !== existingInstance.elementStackId ||
        latest.elementStack?.practiceQuizId !==
          existingInstance.elementStack?.practiceQuizId ||
        latest.elementStack?.microLearningId !==
          existingInstance.elementStack?.microLearningId ||
        !isDeepStrictEqual(latest.elementData, existingInstance.elementData) ||
        !isDeepStrictEqual(latest.options, existingInstance.options)
      ) {
        throw new Error('The question changed during submission')
      }
      current = latest
    }

    const shared = answer.apply(
      participation ? current.results : current.anonymousResults
    )
    if (!shared?.modified) {
      if (participantId && !skipTracking)
        throw new Error('The question results changed during submission')
      return null
    }
    const evaluation = computeQuestionEvaluation({
      elementData: current.elementData,
      results:
        participation && !skipTracking ? shared.results : current.results,
      anonymousResults:
        !participation && !skipTracking
          ? shared.results
          : current.anonymousResults,
      grade,
    })
    if (!evaluation) throw new Error('Unexpected question result format')

    // Both rows are covered by the same transaction and instance lock.
    // Direct updates avoid reloading the stack and statistics on this path.
    let updatedInstance: DB.ElementInstance = current
    if (!skipTracking) {
      updatedInstance = await prisma.elementInstance.update({
        where: { id },
        data: participation
          ? { results: shared.results }
          : { anonymousResults: shared.results },
      })
      await prisma.instanceStatistics.update({
        where: { elementInstanceId: id },
        data: computeUpdatedInstanceStatistics({
          participation,
          existingResponse,
          newAverageInstanceTime: participation
            ? computeNewAverageTimes({
                existingInstance: current,
                existingResponse,
                answerTime,
              }).newAverageInstanceTime
            : undefined,
          answerCorrect: answer.correctness === 1,
          answerPartial:
            (answer.correctness ?? 0) < 1 && (answer.correctness ?? 0) > 0,
          answerIncorrect: answer.correctness === 0,
          instanceInPracticeQuiz: !!current.elementStack?.practiceQuizId,
        }).update,
        select: { elementInstanceId: true },
      })
    }

    return {
      ...updatedInstance,
      elementStack: current.elementStack,
      evaluation: {
        ...evaluation,
        pointsAwarded: awards?.pointsAwarded,
        newPointsFrom: awards?.newPointsFrom,
        xpAwarded: awards?.xpAwarded,
        newXpFrom: awards?.newXpFrom,
      },
      status:
        percentile === 0
          ? StackFeedbackStatus.INCORRECT
          : percentile === 1
            ? StackFeedbackStatus.CORRECT
            : StackFeedbackStatus.PARTIAL,
    }
  })
}
// #endregion

// ! Element & Stack Response & Combination Logic
// #region
interface ElementResponseInput {
  instanceId: number
  type: DB.ElementType
  flashcardResponse?: FlashcardCorrectness | null
  contentReponse?: boolean | null
  choicesResponse?: ChoicesResponse[] | null
  numericalResponse?: number | null
  freeTextResponse?: string | null
  selectionResponse?: number[] | null
  caseStudyResponse?:
    | {
        caseId: string
        itemResponses: {
          itemId: number
          criterionResponses: { criterionId: string; response: number }[]
        }[]
      }[]
    | null
}

async function respondToElement({
  ctx,
  participation,
  response,
  stackId,
  courseId,
  answerTime,
  skipTracking = false,
}: {
  ctx: ResponseContext
  participation: Pick<DB.Participation, 'id'> | null
  response: ElementResponseInput
  stackId: number
  courseId: string
  answerTime: number
  skipTracking?: boolean
}): Promise<{
  grading: StackFeedbackStatus | null
  score: number | null
  evaluation: InstanceEvaluation | null
}> {
  if (response.type === DB.ElementType.FLASHCARD) {
    const result = await respondToFlashcard(
      {
        id: response.instanceId,
        courseId,
        response: response.flashcardResponse!,
        answerTime,
        participation,
        skipTracking,
      },
      ctx
    )

    // only update status as no points are awarded for flashcards
    if (
      result !== null &&
      (result.grading === StackFeedbackStatus.CORRECT ||
        result.grading === StackFeedbackStatus.PARTIAL ||
        result.grading === StackFeedbackStatus.INCORRECT)
    ) {
      return {
        grading: result.grading,
        score: null,
        evaluation: null,
      }
    } else {
      return {
        grading: null,
        score: null,
        evaluation: null,
      }
    }
  } else if (
    response.type === DB.ElementType.CONTENT &&
    response.contentReponse === true
  ) {
    const result = await respondToContent(
      {
        id: response.instanceId,
        courseId,
        answerTime,
        participation,
        skipTracking,
      },
      ctx
    )

    // only update status as no points are awarded for content elements
    if (
      result !== null &&
      (result.grading === StackFeedbackStatus.CORRECT ||
        result.grading === StackFeedbackStatus.PARTIAL ||
        result.grading === StackFeedbackStatus.INCORRECT)
    ) {
      return {
        grading: result.grading,
        score: null,
        evaluation: null,
      }
    } else {
      return {
        grading: null,
        score: null,
        evaluation: null,
      }
    }
  } else if (
    response.type === DB.ElementType.SC ||
    response.type === DB.ElementType.MC ||
    response.type === DB.ElementType.KPRIM
  ) {
    const result = await respondToQuestion(
      {
        id: response.instanceId,
        stackId,
        courseId,
        response: { choices: response.choicesResponse },
        answerTime,
        participation,
        skipTracking,
      },
      ctx
    )

    if (result) {
      return {
        grading: result.status,
        score: result.evaluation?.score ?? 0,
        evaluation: {
          instanceId: response.instanceId,
          ...result.evaluation,
        } as InstanceEvaluation,
      }
    } else {
      return {
        grading: null,
        score: null,
        evaluation: null,
      }
    }
  } else if (response.type === DB.ElementType.NUMERICAL) {
    const result = await respondToQuestion(
      {
        id: response.instanceId,
        stackId,
        courseId,
        response: { value: String(response.numericalResponse) },
        answerTime,
        participation,
        skipTracking,
      },
      ctx
    )

    if (result) {
      return {
        grading: result.status,
        score: result.evaluation?.score ?? 0,
        evaluation: {
          instanceId: response.instanceId,
          ...result.evaluation,
        } as InstanceEvaluation,
      }
    } else {
      return {
        grading: null,
        score: null,
        evaluation: null,
      }
    }
  } else if (response.type === DB.ElementType.FREE_TEXT) {
    const result = await respondToQuestion(
      {
        id: response.instanceId,
        stackId,
        courseId,
        response: { value: response.freeTextResponse },
        answerTime,
        participation,
        skipTracking,
      },
      ctx
    )

    if (result) {
      return {
        grading: result.status,
        score: result.evaluation?.score ?? 0,
        evaluation: {
          instanceId: response.instanceId,
          ...result.evaluation,
        } as InstanceEvaluation,
      }
    } else {
      return {
        grading: null,
        score: null,
        evaluation: null,
      }
    }
  } else if (response.type === DB.ElementType.SELECTION) {
    const result = await respondToQuestion(
      {
        id: response.instanceId,
        stackId,
        courseId,
        response: {
          selection: response.selectionResponse?.filter(
            (r) => r !== -1 && typeof r !== 'undefined' && r !== null
          ), // only forward valid responses
        },
        answerTime,
        participation,
        skipTracking,
      },
      ctx
    )

    if (result) {
      return {
        grading: result.status,
        score: result.evaluation?.score ?? 0,
        evaluation: {
          instanceId: response.instanceId,
          ...result.evaluation,
        } as InstanceEvaluation,
      }
    } else {
      return {
        grading: null,
        score: null,
        evaluation: null,
      }
    }
  } else if (response.type === DB.ElementType.CASE_STUDY) {
    const result = await respondToQuestion(
      {
        id: response.instanceId,
        stackId,
        courseId,
        response: {
          assessment: response.caseStudyResponse,
        },
        answerTime,
        participation,
        skipTracking,
      },
      ctx
    )

    if (result) {
      return {
        grading: result.status,
        score: result.evaluation?.score ?? 0,
        evaluation: {
          instanceId: response.instanceId,
          ...result.evaluation,
        } as InstanceEvaluation,
      }
    } else {
      return {
        grading: null,
        score: null,
        evaluation: null,
      }
    }
  } else {
    throw new Error(
      'Submission of practice quiz stack answers not implemented for type ' +
        response.type
    )
  }
}

export interface RespondToElementStackInput {
  stackId: number
  courseId: string
  responses: ElementResponseInput[]
  stackAnswerTime: number
  isOwner?: boolean
}

// A class can submit one practice question simultaneously. Queue before
// acquiring connections, leaving room in the default ten-connection pool
// for other work. Live votes never pass through the stack service.
const MAX_CONCURRENT_STACK_SUBMISSIONS = 6
// Allow two 501-student bursts, without retaining requests indefinitely.
const MAX_WAITING_STACK_SUBMISSIONS = 1024
const STACK_WAIT_MS = 10_000
const waitingStackSubmissions = new Set<() => void>()
let activeStackSubmissions = 0

function stackBusy() {
  return new GraphQLError('Stack submission queue is busy', {
    extensions: { code: 'STACK_SUBMISSION_BUSY' },
  })
}

function waitForStackSlot(res: Context['res']) {
  if (waitingStackSubmissions.size >= MAX_WAITING_STACK_SUBMISSIONS)
    throw stackBusy()

  return new Promise<boolean>((resolve, reject) => {
    function cleanup() {
      waitingStackSubmissions.delete(start)
      clearTimeout(timer)
      res?.off('close', cancel)
    }
    function start() {
      cleanup()
      resolve(true)
    }
    function cancel() {
      cleanup()
      resolve(false)
    }
    const timer = setTimeout(() => {
      cleanup()
      reject(stackBusy())
    }, STACK_WAIT_MS)
    res?.once('close', cancel)
    waitingStackSubmissions.add(start)
  })
}

export async function respondToElementStack(
  input: RespondToElementStackInput,
  ctx: Context
) {
  // Queueing must not turn a submission received before the deadline into
  // a late answer. Use server time, never the client's answer duration.
  const receivedAt = Date.now()
  if (ctx.res?.destroyed) return null
  if (activeStackSubmissions < MAX_CONCURRENT_STACK_SUBMISSIONS) {
    activeStackSubmissions++
  } else if (!(await waitForStackSlot(ctx.res))) {
    return null
  }
  try {
    if (ctx.res?.destroyed) return null
    if (Date.now() - receivedAt >= STACK_WAIT_MS) throw stackBusy()
    return await submitElementStack(input, ctx, receivedAt)
  } finally {
    // Hand the slot directly to the oldest waiter, including on rollback.
    const [next] = waitingStackSubmissions
    if (next) next()
    else activeStackSubmissions--
  }
}

async function submitElementStack(
  input: RespondToElementStackInput,
  ctx: Context,
  receivedAt: number
) {
  const { stackId, courseId, responses, isOwner } = input
  // Validate the whole submission before writing the first answer. An
  // instance cannot be credited through a different course or stack.
  const participantId =
    ctx.user?.role === DB.UserRole.PARTICIPANT && !isOwner
      ? ctx.user.sub
      : undefined
  const stack = await ctx.prisma.elementStack.findUnique({
    where: { id: stackId, ...stackInCourse(courseId) },
    select: {
      microLearning: { select: { scheduledEndAt: true } },
      elements: { select: { id: true, elementType: true } },
    },
  })
  if (!stack) return null
  const types = new Map(
    stack.elements.map(({ id, elementType }) => [id, elementType])
  )
  if (responses.some(({ instanceId, type }) => types.get(instanceId) !== type))
    return null

  if (
    participantId &&
    stack.microLearning &&
    (dayjs(receivedAt).isAfter(dayjs(stack.microLearning.scheduledEndAt)) ||
      new Set(responses.map((response) => response.instanceId)).size !==
        responses.length)
  ) {
    return null
  }

  const participation =
    ctx.user?.sub && ctx.user.role === DB.UserRole.PARTICIPANT
      ? await ctx.prisma.participation.findUnique({
          where: {
            courseId_participantId: {
              courseId,
              participantId: ctx.user.sub,
            },
          },
          select: { id: true },
        })
      : null

  if (!participantId || !participation || !stack.microLearning) {
    return recordStackResponses(input, participation, ctx)
  }

  return ctx.prisma.$transaction(async (prisma) => {
    const lockedId = await lockParticipation(prisma, courseId, participantId)
    if (lockedId !== participation.id) return null

    // A request waiting for the lock must see the previous commit, including
    // when the two submissions contain different subsets of this stack.
    const answered = await prisma.questionResponse.findFirst({
      where: {
        participantId,
        elementInstanceId: { in: stack.elements.map(({ id }) => id) },
      },
      select: { id: true },
    })
    if (answered) return null

    return recordStackResponses(input, participation, {
      user: ctx.user,
      microLearningTx: prisma,
    })
  })
}

async function recordStackResponses(
  {
    stackId,
    courseId,
    responses,
    stackAnswerTime,
    isOwner,
  }: RespondToElementStackInput,
  participation: Pick<DB.Participation, 'id'> | null,
  ctx: ResponseContext
) {
  let stackScore: number | undefined = undefined
  let stackFeedback = StackFeedbackStatus.UNANSWERED
  const evaluationsArr: InstanceEvaluation[] = []

  // compute average answer time per element / question by dividing the
  // answer time for the entire stack through the number of responses
  const elementAnswerTime = round(stackAnswerTime / responses.length)

  // A stack transaction holds question locks until commit. Take them in
  // a consistent order across students and return feedback in input order.
  const entries = responses.entries()
  const ordered =
    'microLearningTx' in ctx
      ? Array.from(entries).sort(([, a], [, b]) => a.instanceId - b.instanceId)
      : entries
  for (const [index, response] of ordered) {
    // Unlike graded questions, these elements read their totals only once.
    if (
      'microLearningTx' in ctx &&
      (response.type === DB.ElementType.FLASHCARD ||
        response.type === DB.ElementType.CONTENT)
    ) {
      await lockElementInstance(ctx.microLearningTx, response.instanceId)
    }
    const { grading, score, evaluation } = await respondToElement({
      ctx,
      participation,
      response,
      stackId,
      courseId,
      answerTime: elementAnswerTime,
      skipTracking: isOwner,
    })

    // update stack status
    if (grading) {
      stackFeedback = combineStackStatus({
        prevStatus: stackFeedback,
        newStatus: grading,
      })
    }

    // update stack score
    if (score !== null) {
      stackScore =
        typeof stackScore === 'undefined' ? score : stackScore + score
    }

    // add evaluation to the array
    if (evaluation) {
      evaluationsArr[index] = evaluation
    }
  }

  return {
    id: stackId,
    status: stackFeedback,
    score: stackScore,
    evaluations: evaluationsArr.filter(Boolean),
  }
}
// #endregion

// ! Functions for Evaluation Fetching & Computation
// #region
type CommonEvaluationProps = {
  id: number
  type: DB.ElementType
  name: string
  content: string
  explanation: string | null
  hasSampleSolution: boolean
  hasAnswerFeedbacks: boolean
}

function combineChoicesResults({
  choices,
  results,
  anonymousResults,
}: {
  choices: Choice[]
  results: ElementResultsChoices['choices']
  anonymousResults: ElementResultsChoices['choices']
}) {
  return choices.map((choice) => ({
    ix: choice.ix,
    value: choice.value,
    count: (results[choice.ix] ?? 0) + (anonymousResults[choice.ix] ?? 0),
    correct: choice.correct,
    feedback: choice.feedback,
  }))
}

function combineNumericalResults({
  results,
  anonymousResults,
}: {
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
}) {
  return [
    ...Object.values(results.responses),
    ...Object.values(anonymousResults.responses),
  ].reduce<{ value: number; count: number; correct?: boolean | null }[]>(
    (acc, response) => {
      const responseValue = parseFloat(response.value)
      const ix = acc.findIndex(
        (r) => Math.abs(r.value - responseValue) < Number.EPSILON
      )
      if (ix === -1) {
        acc.push({
          value: responseValue,
          count: response.count,
          correct: response.correct,
        })
      } else {
        acc[ix] = {
          ...acc[ix]!,
          count: acc[ix]!.count + response.count,
        }
      }
      return acc
    },
    []
  )
}

function combineFreeTextResults({
  results,
  anonymousResults,
}: {
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
}) {
  return [
    ...Object.values(results.responses),
    ...Object.values(anonymousResults.responses),
  ].reduce<{ value: string; count: number; correct?: boolean | null }[]>(
    (acc, response) => {
      const ix = acc.findIndex((r) => r.value === response.value)
      if (ix === -1) {
        acc.push({
          value: response.value,
          count: response.count,
          correct: response.correct,
        })
      } else {
        acc[ix] = {
          ...acc[ix]!,
          count: acc[ix]!.count + response.count,
        }
      }
      return acc
    },
    []
  )
}

function combineSelectionResults({
  results,
  anonymousResults,
  answerOptions,
}: {
  results: ElementResultsSelection
  anonymousResults: ElementResultsSelection
  answerOptions: ElementOptionsAnswerCollection
}) {
  return answerOptions.entries.map((option) => ({
    answerId: option.id,
    value: option.value,
    count:
      (results.selections[option.id] ?? 0) +
      (anonymousResults.selections[option.id] ?? 0),
  }))
}

function reduceCaseStudyResults({
  results,
  anonymousResults,
  options,
}: {
  results: ElementResultsCaseStudy
  anonymousResults: ElementResultsCaseStudy
  options: ElementOptionsCaseStudy
}): SingleCaseStudyResponse[] {
  const combinedResponses = options.cases.flatMap((caseObj) =>
    options.items
      ? options.items.flatMap((item) =>
          options.criteria.map((criterion) => {
            const caseId = caseObj.id
            const itemId = item.id
            const criterionId = criterion.id

            // extract result and anonymous result values
            const resultValues = Object.values(
              results.assessments[caseId]?.[itemId]?.[criterionId] ?? {}
            ).map((r) => r.value)
            const anonymousResultValues = Object.values(
              anonymousResults.assessments[caseId]?.[itemId]?.[criterionId] ??
                {}
            ).map((r) => r.value)

            // combine the values into a single array with unique values
            const combinedResultValues = [
              ...new Set([...resultValues, ...anonymousResultValues]),
            ]

            return {
              caseId,
              itemId,
              criterionId,
              responseValues: combinedResultValues,
            }
          })
        )
      : []
  )

  return combinedResponses
}

function combineCaseStudyResults({
  results,
  anonymousResults,
  options,
}: {
  results: ElementResultsCaseStudy
  anonymousResults: ElementResultsCaseStudy
  options: ElementOptionsCaseStudy
}): ICaseStudyElementEvaluationResults['caseResults'] {
  return options.cases.map((caseObj) => {
    const caseSolutions = caseObj.solutions

    return {
      caseId: caseObj.id,
      items:
        options.items?.map((item) => {
          const itemSolutions = caseSolutions?.find((s) => s.itemId === item.id)

          return {
            itemId: item.id,
            criteria: options.criteria.map((criterion) => {
              const criterionSolution = itemSolutions?.criteriaSolutions.find(
                (c) => c.criterionId === criterion.id
              )
              const criterionResults =
                results.assessments[caseObj.id]?.[item.id]?.[criterion.id]
              const criterionAnonymousResults =
                anonymousResults.assessments[caseObj.id]?.[item.id]?.[
                  criterion.id
                ]

              // merge the results and anonymous results into a single object
              const mergedResults = [
                ...Object.entries(criterionResults ?? {}),
                ...Object.entries(criterionAnonymousResults ?? {}),
              ].reduce<{
                [valueHash: string]: {
                  value: number
                  count: number
                  correct?: boolean
                }
              }>((acc, [key, entry]) => {
                // if the key already exists in acc, sum up the counts
                if (acc[key]) {
                  acc[key] = {
                    value: acc[key]!.value,
                    count: acc[key]!.count + entry.count,
                    correct: acc[key]!.correct ?? entry.correct,
                  }
                } else {
                  acc[key] = entry
                }
                return acc
              }, {})

              // extract values from merged results
              const responses = Object.values(mergedResults)

              // if the criterion is a liker criterion, make sure the entire valid bar is included in the solution interval
              const isLikertCriterion = !!criterion.labels

              return {
                criterionId: criterion.id,
                name: criterion.name,
                min: criterion.min,
                max: criterion.max,
                step: criterion.step,
                unit: criterion.unit,
                labels: criterion.labels,

                solutionMin: criterionSolution?.min
                  ? isLikertCriterion
                    ? criterionSolution?.min - 0.5
                    : criterionSolution?.min
                  : undefined,
                solutionMax: criterionSolution?.max
                  ? isLikertCriterion
                    ? criterionSolution?.max + 0.5
                    : criterionSolution?.max
                  : undefined,

                statistics:
                  responses && responses.length > 0
                    ? (computeNumericalStatistics(responses) ?? undefined)
                    : undefined,
                responses,
              }
            }),
          }
        }) ?? [],
    }
  })
}

function computeChoicesEvaluation({
  options,
  results,
  anonymousResults,
  common,
}: {
  options: ElementOptionsChoices
  results: ElementResultsChoices
  anonymousResults: ElementResultsChoices
  common: CommonEvaluationProps
}) {
  // combine anonymous and participant results into new format
  const choices = combineChoicesResults({
    choices: options.choices,
    results: results.choices,
    anonymousResults: anonymousResults.choices,
  })

  return {
    ...common,
    results: {
      totalAnswers: results.total + anonymousResults.total,
      anonymousAnswers: anonymousResults.total,
      choices,
    },
  }
}

function computeNumericalStatistics(
  results: {
    value: number
    count: number
    correct?: boolean | null
  }[]
) {
  const valueArray = results.reduce<number[]>((acc, { count, value }) => {
    const elements = Array(count).fill(value)
    return acc.concat(elements)
  }, [])

  return valueArray.length > 0
    ? {
        max: max(valueArray),
        mean: mean(valueArray),
        median: median(valueArray),
        min: min(valueArray),
        q1: quantileSeq(valueArray, 0.25) as number,
        q3: quantileSeq(valueArray, 0.75) as number,
        sd: std(valueArray) as unknown as number, // since arrays are guaranteed to be flat -> return type always number
      }
    : null
}

function computeNumericalEvaluation({
  options,
  results,
  anonymousResults,
  common,
}: {
  options: ElementOptionsNumerical
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
  common: CommonEvaluationProps
}) {
  const combinedResults = combineNumericalResults({
    results,
    anonymousResults,
  })

  return {
    ...common,
    results: {
      totalAnswers: results.total + anonymousResults.total,
      anonymousAnswers: anonymousResults.total,
      maxValue: options.restrictions?.max,
      minValue: options.restrictions?.min,
      solutionRanges: options.solutionRanges,
      exactSolutions: options.exactSolutions,
      responseValues: combinedResults,
    },
    statistics: computeNumericalStatistics(combinedResults),
  }
}

function computeFreeTextEvaluation({
  options,
  results,
  anonymousResults,
  common,
}: {
  options: ElementOptionsFreeText
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
  common: CommonEvaluationProps
}) {
  return {
    ...common,
    results: {
      totalAnswers: results.total + anonymousResults.total,
      anonymousAnswers: anonymousResults.total,
      maxLength: options.restrictions?.maxLength,
      solutions: options.solutions,
      responses: combineFreeTextResults({
        results,
        anonymousResults,
      }),
    },
  }
}

function computeSelectionEvaluation({
  options,
  results,
  anonymousResults,
  common,
}: {
  options: ElementOptionsSelection
  results: ElementResultsSelection
  anonymousResults: ElementResultsSelection
  common: CommonEvaluationProps
}) {
  return {
    ...common,
    results: {
      totalAnswers: results.total + anonymousResults.total,
      anonymousAnswers: anonymousResults.total,
      numberOfInputs: options.numberOfInputs,
      answerSolutionIds: options.answerCollectionSolutionIds,
      selectionResponses: combineSelectionResults({
        results,
        anonymousResults,
        answerOptions: options.answerCollection!,
      }),
    },
  }
}

function computeCaseStudyEvaluation({
  options,
  results,
  anonymousResults,
  common,
}: {
  options: ElementOptionsCaseStudy
  results: ElementResultsCaseStudy
  anonymousResults: ElementResultsCaseStudy
  common: CommonEvaluationProps
}) {
  return {
    ...common,
    cases: options.cases.map((caseObj) => ({
      id: caseObj.id,
      name: caseObj.title,
      description: caseObj.description,
    })),
    items:
      options.items?.map((item) => ({
        id: item.id,
        name: item.value,
      })) ?? [],
    criteria: options.criteria.map((criterion) => ({
      id: criterion.id,
      name: criterion.name,
      labels: criterion.labels,
    })),
    results: {
      totalAnswers: results.total + anonymousResults.total,
      anonymousAnswers: anonymousResults.total,
      caseResults: combineCaseStudyResults({
        results,
        anonymousResults,
        options,
      }),
    },
  }
}

function computeFlashcardEvaluation({
  results,
  anonymousResults,
  common,
}: {
  results: ElementResultsFlashcard
  anonymousResults: ElementResultsFlashcard
  common: CommonEvaluationProps
}) {
  return {
    ...common,
    results: {
      totalAnswers: results.total + anonymousResults.total,
      anonymousAnswers: anonymousResults.total,
      correctCount:
        results[FlashcardCorrectness.CORRECT] +
        anonymousResults[FlashcardCorrectness.CORRECT],
      partialCount:
        results[FlashcardCorrectness.PARTIAL] +
        anonymousResults[FlashcardCorrectness.PARTIAL],
      incorrectCount:
        results[FlashcardCorrectness.INCORRECT] +
        anonymousResults[FlashcardCorrectness.INCORRECT],
    },
  }
}

function computeContentEvaluation({
  results,
  anonymousResults,
  common,
}: {
  results: ElementResultsContent
  anonymousResults: ElementResultsContent
  common: CommonEvaluationProps
}) {
  return {
    ...common,
    results: {
      totalAnswers: results.total + anonymousResults.total,
      anonymousAnswers: anonymousResults.total,
    },
  }
}

function computeInstanceEvaluation({
  instance,
}: {
  instance: DB.ElementInstance
}) {
  const hasSampleSolution =
    'options' in instance.elementData &&
    'hasSampleSolution' in instance.elementData.options
      ? (instance.elementData.options.hasSampleSolution ?? false)
      : false
  const hasAnswerFeedbacks =
    'options' in instance.elementData &&
    'hasAnswerFeedbacks' in instance.elementData.options
      ? (instance.elementData.options.hasAnswerFeedbacks ?? false)
      : false

  const instanceType = instance.elementData.type
  const commonInstanceData = {
    id: instance.id,
    type: instanceType,
    name: instance.elementData.name,
    content: instance.elementData.content,
    explanation: instance.elementData.explanation,
    hasSampleSolution,
    hasAnswerFeedbacks,
  }

  if (
    (instanceType === DB.ElementType.SC ||
      instanceType === DB.ElementType.MC ||
      instanceType === DB.ElementType.KPRIM) &&
    'choices' in instance.results &&
    'choices' in instance.anonymousResults
  ) {
    return computeChoicesEvaluation({
      options: instance.elementData.options,
      results: instance.results,
      anonymousResults: instance.anonymousResults,
      common: commonInstanceData,
    })
  } else if (
    instanceType === DB.ElementType.NUMERICAL &&
    'responses' in instance.results &&
    'responses' in instance.anonymousResults
  ) {
    return computeNumericalEvaluation({
      options: instance.elementData.options,
      results: instance.results,
      anonymousResults: instance.anonymousResults,
      common: commonInstanceData,
    })
  } else if (
    instanceType === DB.ElementType.FREE_TEXT &&
    'responses' in instance.results &&
    'responses' in instance.anonymousResults
  ) {
    return computeFreeTextEvaluation({
      options: instance.elementData.options,
      results: instance.results,
      anonymousResults: instance.anonymousResults,
      common: commonInstanceData,
    })
  } else if (
    instanceType === DB.ElementType.SELECTION &&
    'selections' in instance.results &&
    'selections' in instance.anonymousResults
  ) {
    return computeSelectionEvaluation({
      options: instance.elementData.options,
      results: instance.results,
      anonymousResults: instance.anonymousResults,
      common: commonInstanceData,
    })
  } else if (
    instanceType === DB.ElementType.CASE_STUDY &&
    'assessments' in instance.results &&
    'assessments' in instance.anonymousResults
  ) {
    return computeCaseStudyEvaluation({
      options: instance.elementData.options,
      results: instance.results,
      anonymousResults: instance.anonymousResults,
      common: commonInstanceData,
    })
  } else if (
    instanceType === DB.ElementType.FLASHCARD &&
    FlashcardCorrectness.CORRECT in instance.results &&
    FlashcardCorrectness.CORRECT in instance.anonymousResults
  ) {
    return computeFlashcardEvaluation({
      results: instance.results,
      anonymousResults: instance.anonymousResults,
      common: commonInstanceData,
    })
  } else if (instanceType === DB.ElementType.CONTENT) {
    return computeContentEvaluation({
      results: instance.results,
      anonymousResults: instance.anonymousResults,
      common: commonInstanceData,
    })
  }

  return undefined
}

export function computeStackEvaluation(
  stacks: (
    | (DB.ElementStack & { elements: DB.ElementInstance[]; active?: boolean })
    | (DB.ElementBlock & { elements: DB.ElementInstance[]; active?: boolean })
  )[]
) {
  return stacks.map((stack) => ({
    stackId: stack.id!,
    stackName: 'displayName' in stack ? stack.displayName : null,
    stackDescription: 'description' in stack ? stack.description : null,
    stackOrder: stack.order,
    stackActive: stack.active ?? false,
    status: 'status' in stack ? stack.status : null,
    expiresAt: 'expiresAt' in stack ? stack.expiresAt : null,
    timeLimit: 'timeLimit' in stack ? stack.timeLimit : null,
    instances: stack.elements
      .map((instance) => computeInstanceEvaluation({ instance }))
      .filter((instance) => typeof instance !== 'undefined'),
  }))
}

type EvaluationAggregationReturn = {
  evaluation: InstanceEvaluation | undefined
  newStatus: StackFeedbackStatus
  stackScore: number | undefined
}

function getPreviousEvaluationFlashcard({
  instanceId,
  elementData,
  lastResponse,
}: {
  instanceId: number
  elementData: FlashcardElementData
  lastResponse: SingleQuestionResponseFlashcard
}): EvaluationAggregationReturn {
  return {
    evaluation: {
      ...elementData,
      instanceId,
      elementType: DB.ElementType.FLASHCARD,
      score: 0,
      correctness: null,
      lastResponse,
    },
    newStatus: flashcardResultMap[lastResponse.correctness],
    stackScore: undefined,
  }
}

function getPreviousEvaluationContent({
  instanceId,
  elementData,
  lastResponse,
}: {
  instanceId: number
  elementData: ContentElementData
  lastResponse: SingleQuestionResponseContent
}): EvaluationAggregationReturn {
  return {
    evaluation: {
      ...elementData,
      instanceId,
      elementType: DB.ElementType.CONTENT,
      score: 0,
      correctness: 1,
      lastResponse,
    },
    newStatus: StackFeedbackStatus.CORRECT,
    stackScore: undefined,
  }
}

function getPreviousEvaluationChoices({
  instanceId,
  elementData,
  multiplier,
  results,
  anonymousResults,
  lastResponse,
}: {
  instanceId: number
  elementData: ChoicesElementData
  multiplier: number | undefined
  results: ElementResultsChoices
  anonymousResults: ElementResultsChoices
  lastResponse: SingleQuestionResponseChoices
}): EvaluationAggregationReturn {
  const correctness = evaluateChoicesAnswerCorrectness({
    elementData,
    response: lastResponse,
  })

  const instanceEvaluation = evaluateChoicesElementResponse({
    elementData,
    results,
    anonymousResults,
    grade: questionGrade(elementData.type, correctness, multiplier),
  })

  // if evaluation cannot be computed, return early
  if (!instanceEvaluation) {
    return {
      evaluation: undefined,
      newStatus: StackFeedbackStatus.UNANSWERED,
      stackScore: undefined,
    }
  }

  return {
    evaluation: {
      ...instanceEvaluation,
      ...elementData,
      instanceId,
      pointsAwarded: instanceEvaluation.score,
      xpAwarded: instanceEvaluation.xp ?? undefined,
      correctness,
      lastResponse,
    },
    newStatus:
      correctness === 1
        ? StackFeedbackStatus.CORRECT
        : correctness === 0
          ? StackFeedbackStatus.INCORRECT
          : StackFeedbackStatus.PARTIAL,
    stackScore: instanceEvaluation.score,
  }
}

function getPreviousEvaluationNumerical({
  instanceId,
  elementData,
  multiplier,
  results,
  anonymousResults,
  lastResponse,
}: {
  instanceId: number
  elementData: NumericalElementData
  multiplier: number | undefined
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
  lastResponse: SingleQuestionResponseValue
}) {
  const correctness = evaluateNumericalAnswerCorrectness({
    elementData,
    response: lastResponse,
  })

  const instanceEvaluation = evaluateNumericalElementResponse({
    elementData,
    results,
    anonymousResults,
    grade: questionGrade(elementData.type, correctness, multiplier),
  })

  // if evaluation cannot be computed, return early
  if (!instanceEvaluation) {
    return {
      evaluation: undefined,
      newStatus: StackFeedbackStatus.UNANSWERED,
      stackScore: undefined,
    }
  }

  return {
    evaluation: {
      ...instanceEvaluation,
      ...elementData,
      instanceId,
      pointsAwarded: instanceEvaluation.score,
      xpAwarded: instanceEvaluation.xp ?? undefined,
      solutionRanges:
        elementData.options.hasSampleSolution &&
        elementData.options.solutionRanges
          ? elementData.options.solutionRanges
          : [],
      exactSolutions:
        elementData.options.hasSampleSolution &&
        elementData.options.exactSolutions
          ? elementData.options.exactSolutions
          : [],
      correctness,
      lastResponse,
    },
    newStatus:
      correctness === 1
        ? StackFeedbackStatus.CORRECT
        : correctness === 0
          ? StackFeedbackStatus.INCORRECT
          : StackFeedbackStatus.PARTIAL,
    stackScore: instanceEvaluation.score,
  }
}

function getPreviousEvaluationFreeText({
  instanceId,
  elementData,
  multiplier,
  results,
  anonymousResults,
  lastResponse,
}: {
  instanceId: number
  elementData: FreeTextElementData
  multiplier: number | undefined
  results: ElementResultsOpen
  anonymousResults: ElementResultsOpen
  lastResponse: SingleQuestionResponseValue
}) {
  const correctness = evaluateFreeTextAnswerCorrectness({
    elementData,
    response: lastResponse,
  })

  const instanceEvaluation = evaluateFreeTextElementResponse({
    elementData,
    results,
    anonymousResults,
    grade: questionGrade(elementData.type, correctness, multiplier),
  })

  // if evaluation cannot be computed, return early
  if (!instanceEvaluation) {
    return {
      evaluation: undefined,
      newStatus: StackFeedbackStatus.UNANSWERED,
      stackScore: undefined,
    }
  }

  return {
    evaluation: {
      ...instanceEvaluation,
      ...elementData,
      instanceId,
      pointsAwarded: instanceEvaluation.score,
      xpAwarded: instanceEvaluation.xp ?? undefined,
      solutions:
        elementData.options.hasSampleSolution && elementData.options.solutions
          ? elementData.options.solutions
          : [],
      correctness,
      lastResponse,
    },
    newStatus:
      correctness === 1
        ? StackFeedbackStatus.CORRECT
        : correctness === 0
          ? StackFeedbackStatus.INCORRECT
          : StackFeedbackStatus.PARTIAL,
    stackScore: instanceEvaluation.score,
  }
}

function getPreviousEvaluationSelection({
  instanceId,
  elementData,
  multiplier,
  results,
  anonymousResults,
  lastResponse,
}: {
  instanceId: number
  elementData: SelectionElementData
  multiplier: number | undefined
  results: ElementResultsSelection
  anonymousResults: ElementResultsSelection
  lastResponse: SingleQuestionResponseSelection
}) {
  const correctness = evaluateSelectionAnswerCorrectness({
    elementData,
    response: lastResponse,
  })

  const instanceEvaluation = evaluateSelectionElementResponse({
    elementData,
    results,
    anonymousResults,
    grade: questionGrade(elementData.type, correctness, multiplier),
  })

  // if evaluation cannot be computed, return early
  if (!instanceEvaluation) {
    return {
      evaluation: undefined,
      newStatus: StackFeedbackStatus.UNANSWERED,
      stackScore: undefined,
    }
  }

  return {
    evaluation: {
      ...instanceEvaluation,
      ...elementData,
      instanceId,
      pointsAwarded: instanceEvaluation.score,
      xpAwarded: instanceEvaluation.xp ?? undefined,
      correctness,
      lastResponse,
    },
    newStatus:
      correctness === 1
        ? StackFeedbackStatus.CORRECT
        : correctness === 0
          ? StackFeedbackStatus.INCORRECT
          : StackFeedbackStatus.PARTIAL,
    stackScore: instanceEvaluation.score,
  }
}

function getPreviousEvaluationCaseStudy({
  instanceId,
  elementData,
  multiplier,
  results,
  anonymousResults,
  lastResponse,
}: {
  instanceId: number
  elementData: CaseStudyElementData
  multiplier: number | undefined
  results: ElementResultsCaseStudy
  anonymousResults: ElementResultsCaseStudy
  lastResponse: SingleQuestionResponseCaseStudy
}) {
  const correctness = evaluateCaseStudyAnswerCorrectness({
    elementData,
    response: lastResponse,
  })

  const instanceEvaluation = evaluateCaseStudyElementResponse({
    elementData,
    results,
    anonymousResults,
    grade: questionGrade(elementData.type, correctness, multiplier),
  })

  // if evaluation cannot be computed, return early
  if (!instanceEvaluation) {
    return {
      evaluation: undefined,
      newStatus: StackFeedbackStatus.UNANSWERED,
      stackScore: undefined,
    }
  }

  return {
    evaluation: {
      ...instanceEvaluation,
      ...elementData,
      instanceId,
      pointsAwarded: instanceEvaluation.score,
      xpAwarded: instanceEvaluation.xp ?? undefined,
      correctness,
      lastResponse,
    },
    newStatus:
      correctness === 1
        ? StackFeedbackStatus.CORRECT
        : correctness === 0
          ? StackFeedbackStatus.INCORRECT
          : StackFeedbackStatus.PARTIAL,
    stackScore: instanceEvaluation.score,
  }
}

export async function getPreviousStackEvaluation(
  { stackId }: { stackId: number },
  ctx: Context
) {
  // previous results only exist for logged in users
  if (!ctx.user?.sub || ctx.user?.role !== DB.UserRole.PARTICIPANT) {
    return null
  }

  const stack = await ctx.prisma.elementStack.findUnique({
    where: { id: stackId, type: DB.ElementStackType.MICROLEARNING },
    include: {
      elements: {
        include: {
          responses: {
            where: {
              participantId: ctx.user.sub,
            },
          },
        },
      },
    },
  })

  // if no previous response exists, return null
  if (
    !stack ||
    !stack.elements ||
    !stack.elements[0] ||
    !stack.elements[0].responses
  ) {
    return null
  }

  // aggregate the evaluation content from the responses
  const { evaluations, stackScore, stackFeedback } = stack.elements.reduce<{
    evaluations: InstanceEvaluation[]
    stackScore: number | undefined
    stackFeedback: StackFeedbackStatus
  }>(
    (acc, element) => {
      if (
        !element.responses ||
        element.responses.length === 0 ||
        element.responses[0] === null ||
        typeof element.responses[0] === 'undefined'
      ) {
        return acc
      }

      if (element.elementData.type === DB.ElementType.FLASHCARD) {
        const { evaluation, newStatus } = getPreviousEvaluationFlashcard({
          instanceId: element.id,
          elementData: element.elementData as FlashcardElementData,
          lastResponse: element.responses[0]
            .lastResponse as SingleQuestionResponseFlashcard,
        })

        if (typeof evaluation !== 'undefined') {
          acc.evaluations.push(evaluation)
          acc.stackFeedback = combineStackStatus({
            prevStatus: acc.stackFeedback,
            newStatus,
          })
        }
      } else if (element.elementData.type === DB.ElementType.CONTENT) {
        const { evaluation, newStatus } = getPreviousEvaluationContent({
          instanceId: element.id,
          elementData: element.elementData,
          lastResponse: element.responses[0]
            .lastResponse as SingleQuestionResponseContent,
        })

        if (typeof evaluation !== 'undefined') {
          acc.evaluations.push(evaluation)
          acc.stackFeedback = combineStackStatus({
            prevStatus: acc.stackFeedback,
            newStatus,
          })
        }
      } else if (
        (element.elementData.type === DB.ElementType.SC ||
          element.elementData.type === DB.ElementType.MC ||
          element.elementData.type === DB.ElementType.KPRIM) &&
        'choices' in element.results &&
        'choices' in element.anonymousResults
      ) {
        const { evaluation, newStatus, stackScore } =
          getPreviousEvaluationChoices({
            instanceId: element.id,
            elementData: element.elementData,
            multiplier: element.options.pointsMultiplier,
            results: element.results,
            anonymousResults: element.anonymousResults,
            lastResponse: element.responses[0]
              .lastResponse as SingleQuestionResponseChoices,
          })

        if (evaluation) {
          acc.evaluations.push(evaluation)
          acc.stackFeedback = combineStackStatus({
            prevStatus: acc.stackFeedback,
            newStatus,
          })
          acc.stackScore = (acc.stackScore ?? 0) + (stackScore ?? 0)
        }
      } else if (
        element.elementData.type === DB.ElementType.NUMERICAL &&
        'responses' in element.results &&
        'responses' in element.anonymousResults
      ) {
        const { evaluation, newStatus, stackScore } =
          getPreviousEvaluationNumerical({
            instanceId: element.id,
            elementData: element.elementData,
            multiplier: element.options.pointsMultiplier,
            results: element.results,
            anonymousResults: element.anonymousResults,
            lastResponse: element.responses[0]
              .lastResponse as SingleQuestionResponseValue,
          })

        if (evaluation) {
          acc.evaluations.push(evaluation)
          acc.stackFeedback = combineStackStatus({
            prevStatus: acc.stackFeedback,
            newStatus,
          })
          acc.stackScore = (acc.stackScore ?? 0) + (stackScore ?? 0)
        }
      } else if (
        element.elementData.type === DB.ElementType.FREE_TEXT &&
        'responses' in element.results &&
        'responses' in element.anonymousResults
      ) {
        const { evaluation, newStatus, stackScore } =
          getPreviousEvaluationFreeText({
            instanceId: element.id,
            elementData: element.elementData,
            multiplier: element.options.pointsMultiplier,
            results: element.results,
            anonymousResults: element.anonymousResults,
            lastResponse: element.responses[0]
              .lastResponse as SingleQuestionResponseValue,
          })

        if (evaluation) {
          acc.evaluations.push(evaluation)
          acc.stackFeedback = combineStackStatus({
            prevStatus: acc.stackFeedback,
            newStatus,
          })
          acc.stackScore = (acc.stackScore ?? 0) + (stackScore ?? 0)
        }
      } else if (
        element.elementData.type === DB.ElementType.SELECTION &&
        'selections' in element.results &&
        'selections' in element.anonymousResults
      ) {
        const { evaluation, newStatus, stackScore } =
          getPreviousEvaluationSelection({
            instanceId: element.id,
            elementData: element.elementData,
            multiplier: element.options.pointsMultiplier,
            results: element.results,
            anonymousResults: element.anonymousResults,
            lastResponse: element.responses[0]
              .lastResponse as SingleQuestionResponseSelection,
          })

        if (evaluation) {
          acc.evaluations.push(evaluation)
          acc.stackFeedback = combineStackStatus({
            prevStatus: acc.stackFeedback,
            newStatus,
          })
          acc.stackScore = (acc.stackScore ?? 0) + (stackScore ?? 0)
        }
      } else if (
        element.elementData.type === DB.ElementType.CASE_STUDY &&
        'assessments' in element.results &&
        'assessments' in element.anonymousResults
      ) {
        const { evaluation, newStatus, stackScore } =
          getPreviousEvaluationCaseStudy({
            instanceId: element.id,
            elementData: element.elementData,
            multiplier: element.options.pointsMultiplier,
            results: element.results,
            anonymousResults: element.anonymousResults,
            lastResponse: element.responses[0]
              .lastResponse as SingleQuestionResponseCaseStudy,
          })

        if (evaluation) {
          acc.evaluations.push(evaluation)
          acc.stackFeedback = combineStackStatus({
            prevStatus: acc.stackFeedback,
            newStatus,
          })
          acc.stackScore = (acc.stackScore ?? 0) + (stackScore ?? 0)
        }
      } else {
        throw new Error(
          `Evaluation aggregation for element type ${element.elementData.type} not implemented`
        )
      }

      return acc
    },
    {
      evaluations: [],
      stackScore: undefined,
      stackFeedback: StackFeedbackStatus.UNANSWERED,
    }
  )

  return {
    id: stack.id,
    status: stackFeedback,
    score: stackScore,
    evaluations,
  }
}
// #endregion
