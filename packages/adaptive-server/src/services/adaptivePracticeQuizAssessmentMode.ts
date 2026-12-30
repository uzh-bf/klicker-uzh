import type { ContextWithUser } from '@klicker-uzh/graphql/adaptive-context-types'
import * as DB from '@klicker-uzh/prisma/client'
import type { PrismaTransactionClient } from '@klicker-uzh/util'
import { adaptivePracticeQuizError } from './adaptivePracticeQuizErrors.js'

/**
 * An adaptive quiz is in assessment mode when it belongs to an assessment
 * course: one attempt per student, results by name for course admins.
 *
 * The mode follows the course only until the first attempt. From then on it is
 * fixed, because students were told at the start who can see their result; an
 * attempt given anonymously must never become visible by name.
 *
 * Call it with the quiz locked FOR UPDATE and after its configuration is
 * written, so no attempt can start in between and the publication snapshot
 * takes over the single-attempt policy.
 */
export async function syncAdaptiveAssessmentMode(
  practiceQuizId: string,
  prisma: PrismaTransactionClient
): Promise<boolean> {
  const quiz = await prisma.practiceQuiz.findUniqueOrThrow({
    where: { id: practiceQuizId },
    select: {
      isAssessmentEnabled: true,
      course: { select: { isAssessmentEnabled: true } },
      adaptiveConfig: {
        select: {
          id: true,
          preset: true,
          measurementVersion: true,
          attemptSelectionPolicy: true,
          _count: { select: { attempts: true } },
        },
      },
    },
  })
  const config = quiz.adaptiveConfig
  if (config && config._count.attempts > 0) return quiz.isAssessmentEnabled

  const isAssessmentEnabled = quiz.course.isAssessmentEnabled
  if (isAssessmentEnabled && config) {
    if (
      config.preset !== DB.AdaptivePracticeQuizPreset.DIAGNOSTIC ||
      config.measurementVersion !== DB.AdaptiveMeasurementVersion.IRT_V1
    ) {
      throw adaptivePracticeQuizError(
        'Assessment courses support only the diagnostic preset without a calibrated scale.',
        'ADAPTIVE_ASSESSMENT_CONFIG_UNSUPPORTED'
      )
    }
    if (
      config.attemptSelectionPolicy !==
      DB.AdaptiveAttemptSelectionPolicy.FIRST_COMPLETED
    ) {
      await prisma.practiceQuizAdaptiveConfig.update({
        where: { id: config.id },
        data: {
          attemptSelectionPolicy:
            DB.AdaptiveAttemptSelectionPolicy.FIRST_COMPLETED,
        },
      })
    }
  }
  if (quiz.isAssessmentEnabled !== isAssessmentEnabled) {
    await prisma.practiceQuiz.update({
      where: { id: practiceQuizId },
      data: { isAssessmentEnabled },
    })
  }
  return isAssessmentEnabled
}

/**
 * Starting uses the one attempt, whatever became of it. Access follows the
 * accepted course invitation, like every other assessment result. The caller
 * holds the participant-quiz lock, so simultaneous starts are decided here.
 */
export async function assertAdaptiveAssessmentAccess({
  prisma,
  quiz,
  user,
}: {
  prisma: ContextWithUser['prisma'] | PrismaTransactionClient
  quiz: Pick<DB.PracticeQuiz, 'courseId' | 'isAssessmentEnabled'>
  user: ContextWithUser['user']
}): Promise<void> {
  if (!quiz.isAssessmentEnabled) {
    if (process.env.ASSESSMENT_MODE === 'true') {
      throw adaptivePracticeQuizError(
        'Normal practice is not available in the assessment app.',
        'ADAPTIVE_ASSESSMENT_MODE_MISMATCH'
      )
    }
    return
  }
  if (
    user.role !== DB.UserRole.PARTICIPANT ||
    user.scope !== DB.UserLoginScope.EDUID
  ) {
    throw adaptivePracticeQuizError(
      'Edu-ID authentication is required for this assessment.',
      'ADAPTIVE_ASSESSMENT_AUTH_REQUIRED'
    )
  }
  const participantId = user.sub

  const invited = await prisma.participation.findFirst({
    where: {
      courseId: quiz.courseId,
      participantId,
      participant: { isActive: true },
      course: {
        isAssessmentEnabled: true,
        participantInvitations: {
          some: {
            participantId,
            status: DB.InvitationStatus.ACCEPTED,
            acceptedAt: { not: null },
          },
        },
      },
    },
    select: { id: true },
  })
  if (!invited) {
    throw adaptivePracticeQuizError(
      'An accepted course invitation is required for this assessment.',
      'ADAPTIVE_ASSESSMENT_INVITATION_REQUIRED'
    )
  }
}

/** Call only after checking assessment access and taking the participant lock. */
export async function assertAdaptiveAssessmentStartAllowed({
  prisma,
  quiz,
  participantId,
}: {
  prisma: PrismaTransactionClient
  quiz: Pick<DB.PracticeQuiz, 'id' | 'isAssessmentEnabled'>
  participantId: string
}): Promise<void> {
  if (!quiz.isAssessmentEnabled) return
  const previousAttempt = await prisma.adaptivePracticeQuizAttempt.findFirst({
    where: { practiceQuizId: quiz.id, participantId },
    select: { id: true },
  })
  if (previousAttempt) throw singleAttemptError()
}

/** Restarting or abandoning would discard the only attempt. */
export async function assertAdaptiveAttemptDiscardable(
  practiceQuizId: string,
  prisma: PrismaTransactionClient
): Promise<void> {
  const quiz = await prisma.practiceQuiz.findUniqueOrThrow({
    where: { id: practiceQuizId },
    select: { isAssessmentEnabled: true },
  })
  if (quiz.isAssessmentEnabled) throw singleAttemptError()
  if (process.env.ASSESSMENT_MODE === 'true')
    throw adaptivePracticeQuizError(
      'Normal practice is not available in the assessment app.',
      'ADAPTIVE_ASSESSMENT_MODE_MISMATCH'
    )
}

function singleAttemptError() {
  return adaptivePracticeQuizError(
    'This assessment allows one attempt only.',
    'ADAPTIVE_ASSESSMENT_SINGLE_ATTEMPT'
  )
}
