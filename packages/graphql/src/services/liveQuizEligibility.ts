import * as DB from '@klicker-uzh/prisma/client'
import { GraphQLError } from 'graphql'
import type { Context } from '../lib/context.js'
import { liveQuizCourseVisibilityFilter } from './activities.js'
import { secretVoteElectorateFilter } from './secretVotes.js'

export type LiveQuizEligibilityStatus =
  | 'ELIGIBLE'
  | 'NOT_ELIGIBLE'
  | 'NOT_IN_GROUP'
export type LiveQuizEligibilityQuizStatus = 'NOT_STARTED' | 'RUNNING' | 'ENDED'

export interface ILiveQuizEligibility {
  status: LiveQuizEligibilityStatus
  displayName: string | null
  quizStatus: LiveQuizEligibilityQuizStatus | null
  checkedEmails: string[]
}

// Self-service pre-check for assessment live quizzes: tells the signed-in
// participant, and only them, whether they are on the quiz's participant list,
// also before the quiz runs. It answers about nobody else and never reveals
// the list or its size. An ineligible participant learns neither the quiz
// name nor its state, only the verified addresses that were matched against
// the list, so they can tell the organiser which one to add. A participant on
// the list who lacks the label of a secret vote learns that this vote is not
// for their group; the label itself is not revealed. Returns null for unknown
// and non-assessment quizzes.
export async function getLiveQuizEligibility(
  { id }: { id: string },
  ctx: Context
): Promise<ILiveQuizEligibility | null> {
  const quiz = await ctx.prisma.liveQuiz.findUnique({
    where: { id, ...liveQuizCourseVisibilityFilter },
    select: {
      displayName: true,
      status: true,
      courseId: true,
      isAssessmentEnabled: true,
      isSecretVote: true,
      secretVoteLabel: true,
    },
  })
  if (!quiz?.isAssessmentEnabled || !quiz.courseId) return null

  // the same sign-in requirement as taking part in the quiz
  if (
    !ctx.user?.sub ||
    ctx.user.role !== DB.UserRole.PARTICIPANT ||
    ctx.user.scope !== DB.UserLoginScope.EDUID
  ) {
    throw new GraphQLError('UNAUTHORIZED_ASSESSMENT', {
      extensions: { code: 'FORBIDDEN' },
    })
  }
  const participantId = ctx.user.sub

  // the same access predicate as taking part and as the secret-vote roster
  const participation = await ctx.prisma.participation.findUnique({
    where: {
      courseId_participantId: { courseId: quiz.courseId, participantId },
    },
    select: { id: true },
  })

  // the institutional addresses that sign-in and list uploads match against
  const accounts = await ctx.prisma.participantAccount.findMany({
    where: {
      participantId,
      type: 'affiliation',
      isVerified: true,
      ssoEmail: { not: null },
    },
    select: { ssoEmail: true },
  })
  const checkedEmails = [
    ...new Set(accounts.map((account) => account.ssoEmail!.toLowerCase())),
  ].sort()

  if (!participation) {
    return {
      status: 'NOT_ELIGIBLE',
      displayName: null,
      quizStatus: null,
      checkedEmails,
    }
  }

  const inGroup =
    !quiz.isSecretVote ||
    !quiz.secretVoteLabel ||
    (await ctx.prisma.participation.count({
      where: {
        participantId,
        ...secretVoteElectorateFilter({
          courseId: quiz.courseId,
          secretVoteLabel: quiz.secretVoteLabel,
        }),
      },
    })) > 0

  return {
    status: inGroup ? 'ELIGIBLE' : 'NOT_IN_GROUP',
    displayName: quiz.displayName,
    quizStatus:
      quiz.status === DB.PublicationStatus.PUBLISHED
        ? 'RUNNING'
        : quiz.status === DB.PublicationStatus.ENDED ||
            quiz.status === DB.PublicationStatus.GRADED
          ? 'ENDED'
          : 'NOT_STARTED',
    checkedEmails,
  }
}
