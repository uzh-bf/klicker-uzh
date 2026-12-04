import { NonRetryableError } from '@hatchet-dev/typescript-sdk/index.js'
import { prisma } from '@klicker-uzh/prisma'
import { ElementType } from '@klicker-uzh/prisma/client'
import type { SecretBallotCommand } from '@klicker-uzh/types'
import { SECRET_VOTE_ADVISORY_LOCK } from '@klicker-uzh/util'

// Stores one identity-free ballot of a secret-vote live quiz (ADR 0058). The
// ballot is keyed on its submissionId, so a Hatchet retry or a PWA resend is
// stored once. Nothing about the ballot is logged: the submissionId is a
// receipt the voter holds.

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export type SecretBallotOutcome = 'stored' | 'duplicate'

export async function processSecretBallot(
  ballot: SecretBallotCommand,
  _ctx?: unknown,
  client: typeof prisma = prisma
): Promise<{ outcome: SecretBallotOutcome }> {
  if (
    typeof ballot.liveQuizId !== 'string' ||
    !UUID_PATTERN.test(ballot.liveQuizId) ||
    !isNonNegativeInteger(ballot.instanceId) ||
    !isNonNegativeInteger(ballot.blockExecution) ||
    !isNonNegativeInteger(ballot.choice) ||
    typeof ballot.submissionId !== 'string' ||
    !UUID_PATTERN.test(ballot.submissionId)
  ) {
    throw new NonRetryableError('SECRET_BALLOT_INVALID')
  }

  return client.$transaction(async (tx) => {
    // shared with other ballots, exclusive against the finalisation, so a
    // ballot is either counted by it or rejected as late
    await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(${SECRET_VOTE_ADVISORY_LOCK}::int, ${ballot.instanceId}::int)`

    const instance = await tx.elementInstance.findUnique({
      where: { id: ballot.instanceId },
      select: {
        elementType: true,
        elementData: true,
        elementBlock: {
          select: {
            liveQuizId: true,
            liveQuiz: { select: { isSecretVote: true } },
          },
        },
      },
    })
    if (
      !instance?.elementBlock ||
      instance.elementBlock.liveQuizId !== ballot.liveQuizId ||
      !instance.elementBlock.liveQuiz?.isSecretVote ||
      instance.elementType !== ElementType.SC
    ) {
      throw new NonRetryableError('SECRET_BALLOT_NOT_A_SECRET_VOTE')
    }
    const { choices } = (
      instance.elementData as { options: { choices: unknown[] } }
    ).options
    if (ballot.choice >= choices.length) {
      throw new NonRetryableError('SECRET_BALLOT_INVALID')
    }

    const finalised = await tx.secretVoteRound.findUnique({
      where: {
        instanceId_elementBlockExecution: {
          instanceId: ballot.instanceId,
          elementBlockExecution: ballot.blockExecution,
        },
      },
      select: { instanceId: true },
    })
    if (finalised) {
      // shows up as accepted > counted in the round's counts
      throw new NonRetryableError('SECRET_BALLOT_AFTER_FINALISATION')
    }

    const { count } = await tx.secretBallot.createMany({
      data: [
        {
          submissionId: ballot.submissionId,
          instanceId: ballot.instanceId,
          elementBlockExecution: ballot.blockExecution,
          choice: ballot.choice,
        },
      ],
      skipDuplicates: true,
    })
    return { outcome: count === 1 ? 'stored' : 'duplicate' }
  })
}
