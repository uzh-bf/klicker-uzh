import * as DB from '@klicker-uzh/prisma/client'
import type { HatchetHandlers } from '@klicker-uzh/types'
import {
  type PrismaTransactionClient,
  SECRET_VOTE_ADVISORY_LOCK,
  SECRET_VOTE_DRAIN_SECONDS,
  SECRET_VOTE_FINALISATION_DELAY_SECONDS,
  secretVoteKeys,
} from '@klicker-uzh/util'
import type { Redis } from 'ioredis'

// Secret-vote live quizzes (ADR 0058) record who voted and what was voted in
// two unrelated places. This module owns their block lifecycle on the
// backend: validating a round, freezing its electorate, closing it,
// finalising its result, and discarding its data with the quiz.

type SecretVoteQuiz = Pick<
  DB.LiveQuiz,
  'id' | 'courseId' | 'isAssessmentEnabled' | 'isSecretVote' | 'secretVoteLabel'
>

// Who may vote in a secret-vote quiz of the given course: every course
// participation, or, when the quiz names a label, only the participations
// whose accepted list entry carries that label. The electorate freeze and the
// participant pre-check share this predicate.
export function secretVoteElectorateFilter({
  courseId,
  secretVoteLabel,
}: {
  courseId: string
  secretVoteLabel: string | null
}): DB.Prisma.ParticipationWhereInput {
  return {
    courseId,
    ...(secretVoteLabel
      ? {
          participant: {
            invitations: {
              some: {
                courseId,
                status: DB.InvitationStatus.ACCEPTED,
                labels: { has: secretVoteLabel },
              },
            },
          },
        }
      : {}),
  }
}

// Whether a course participant belongs to the voter group of the quiz. Always
// true for a quiz that is not restricted to a label.
export async function isInVoterGroup(
  {
    quiz,
    participantId,
  }: {
    quiz: Pick<DB.LiveQuiz, 'courseId' | 'isSecretVote' | 'secretVoteLabel'>
    participantId: string
  },
  prisma: DB.PrismaClient
): Promise<boolean> {
  if (!quiz.isSecretVote || !quiz.secretVoteLabel) return true
  if (!quiz.courseId) return false
  const member = await prisma.participation.findFirst({
    where: {
      participantId,
      ...secretVoteElectorateFilter({
        courseId: quiz.courseId,
        secretVoteLabel: quiz.secretVoteLabel,
      }),
    },
    select: { id: true },
  })
  return member !== null
}

// Validates that a block can run as a secret-vote round and freezes the
// electorate and the choice counts in the assessment Redis. Runs before the
// block is activated, so no participant can receive the block (and its
// correlation keys) before the response API can check eligibility. Returns a
// rejection reason, or null when the round is ready.
export async function prepareSecretVoteBlock({
  quiz,
  block,
  prisma,
  redis,
}: {
  quiz: SecretVoteQuiz
  block: Pick<DB.ElementBlock, 'id' | 'status' | 'timeLimit' | 'execution'>
  prisma: DB.PrismaClient
  redis: Redis
}): Promise<string | null> {
  if (!quiz.isAssessmentEnabled || !quiz.courseId) {
    return 'SECRET_VOTE_REQUIRES_ASSESSMENT_COURSE'
  }
  // a closed round must never be reopened: late voters would become visible
  // as the difference between two published results
  if (block.status !== DB.ElementBlockStatus.SCHEDULED) {
    return 'SECRET_VOTE_BLOCK_ALREADY_EXECUTED'
  }
  // a timed block submits automatically on expiry without awaiting the result
  if (block.timeLimit) return 'SECRET_VOTE_BLOCK_HAS_TIME_LIMIT'

  const instances = await prisma.elementInstance.findMany({
    where: { elementBlockId: block.id },
    select: { id: true, elementType: true, elementData: true },
  })
  if (
    instances.length === 0 ||
    instances.some((instance) => instance.elementType !== DB.ElementType.SC)
  ) {
    return 'SECRET_VOTE_REQUIRES_SINGLE_CHOICE'
  }

  // the existing assessment access predicate: a participation in the course,
  // narrowed to the label of the quiz when it has one
  const participations = await prisma.participation.findMany({
    where: secretVoteElectorateFilter({
      courseId: quiz.courseId,
      secretVoteLabel: quiz.secretVoteLabel,
    }),
    select: { participantId: true },
  })
  const electorate = participations.map((p) => p.participantId)
  // a label nobody carries is a typo or a missing list upload, not a vote
  if (quiz.secretVoteLabel && electorate.length === 0) {
    return 'SECRET_VOTE_LABEL_WITHOUT_VOTERS'
  }

  for (const instance of instances) {
    const keys = secretVoteKeys({
      liveQuizId: quiz.id,
      instanceId: instance.id,
      execution: block.execution,
    })
    const elementData = instance.elementData as {
      options: { choices: unknown[] }
    }
    const prepared = await redis.eval(
      PREPARE_ROUND_SCRIPT,
      5,
      keys.meta,
      keys.eligible,
      keys.voted,
      keys.accepted,
      keys.closed,
      elementData.options.choices.length,
      ...electorate
    )
    // a concurrent activation already opened this round: rebuilding it would
    // forget who voted
    if (prepared !== 1) return 'SECRET_VOTE_BLOCK_ALREADY_EXECUTED'
  }

  return null
}

// Rebuilds the eligible set and metadata of a round that has not yet seen a
// ballot or a close. KEYS: meta, eligible, voted, accepted, closed. ARGV:
// choice count, then the participant IDs of the electorate.
const PREPARE_ROUND_SCRIPT = `
if redis.call('EXISTS', KEYS[3], KEYS[4], KEYS[5]) > 0 then
  return 0
end
redis.call('DEL', KEYS[1], KEYS[2])
for i = 2, #ARGV do
  redis.call('ZADD', KEYS[2], 0, ARGV[i])
end
redis.call('HSET', KEYS[1], 'choiceCount', ARGV[1])
return 1
`

// Marks every instance of a closing secret-vote block as closed, so the
// response API accepts no further ballot. Runs before the block is closed in
// PostgreSQL.
export async function markSecretVoteBlockClosed({
  liveQuizId,
  block,
  redis,
}: {
  liveQuizId: string
  block: Pick<DB.ElementBlock, 'execution'> & {
    elements: Pick<DB.ElementInstance, 'id'>[]
  }
  redis: Redis
}) {
  const multi = redis.multi()
  for (const instance of block.elements) {
    const keys = secretVoteKeys({
      liveQuizId,
      instanceId: instance.id,
      execution: block.execution,
    })
    multi.set(keys.closed, '1')
  }
  const results = await multi.exec()
  if (!results || results.some(([error]) => error)) {
    throw new Error('Secret vote round could not be closed')
  }
}

// Discards all secret-vote data of the given instances, used where a quiz
// discards its responses (reset, cancel).
export async function deleteSecretVoteData({
  tx,
  instanceIds,
}: {
  tx: Pick<
    PrismaTransactionClient,
    'secretBallot' | 'secretVoteParticipation' | 'secretVoteRound'
  >
  instanceIds: number[]
}) {
  if (instanceIds.length === 0) return
  const where = { instanceId: { in: instanceIds } }
  await tx.secretBallot.deleteMany({ where })
  await tx.secretVoteParticipation.deleteMany({ where })
  await tx.secretVoteRound.deleteMany({ where })
}

// Keeps only the blocks whose secret-vote rounds are all finalised in their
// current execution. Results of any other block must not be shown: they are
// either empty or not yet complete.
export async function filterFinalisedSecretVoteBlocks<
  Block extends Pick<DB.ElementBlock, 'execution'> & {
    elements: Pick<DB.ElementInstance, 'id'>[]
  },
>(
  prisma: Pick<DB.PrismaClient, 'secretVoteRound'>,
  blocks: Block[]
): Promise<Block[]> {
  const instanceIds = blocks.flatMap((block) =>
    block.elements.map((instance) => instance.id)
  )
  if (instanceIds.length === 0) return []
  const rounds = await prisma.secretVoteRound.findMany({
    where: { instanceId: { in: instanceIds } },
    select: { instanceId: true, elementBlockExecution: true },
  })
  const finalised = new Set(
    rounds.map((round) => `${round.instanceId}:${round.elementBlockExecution}`)
  )
  return blocks.filter(
    (block) =>
      block.elements.length > 0 &&
      block.elements.every((instance) =>
        finalised.has(`${instance.id}:${block.execution}`)
      )
  )
}

// Counts of the current execution of each given (finalised) block.
export async function getSecretVoteRoundCounts(
  prisma: Pick<DB.PrismaClient, 'secretVoteRound'>,
  blocks: (Pick<DB.ElementBlock, 'execution'> & {
    elements: Pick<DB.ElementInstance, 'id'>[]
  })[]
) {
  if (blocks.length === 0) return []
  const rounds = await prisma.secretVoteRound.findMany({
    where: {
      OR: blocks.map((block) => ({
        elementBlockExecution: block.execution,
        instanceId: { in: block.elements.map((instance) => instance.id) },
      })),
    },
    select: {
      instanceId: true,
      voters: true,
      accepted: true,
      counted: true,
      late: true,
    },
    orderBy: { instanceId: 'asc' },
  })
  return rounds
}

export type SecretVoteFinalisationOutcome = 'finalised' | 'stale' | 'not_closed'

// Finalises every instance of a closed secret-vote block: waits until the
// counted ballots reach the accepted count (at most until the drain deadline),
// then, under the lock that ballot inserts share, records who voted, writes
// the tally into the instance results, stores the counts, and deletes the
// ballots. Idempotent: a finalised instance only has its Redis state removed.
// A ballot arriving later is discarded by the response worker and counted as
// late on the round.
export async function finaliseSecretVoteBlock(
  {
    liveQuizId,
    blockId,
    execution,
  }: { liveQuizId: string; blockId: number; execution: number },
  {
    prisma,
    redis,
    now = () => new Date(),
    sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
    pollMs = 2_000,
  }: {
    prisma: DB.PrismaClient
    redis: Pick<Redis, 'get' | 'zrange' | 'unlink'>
    now?: () => Date
    sleep?: (ms: number) => Promise<unknown>
    pollMs?: number
  }
): Promise<SecretVoteFinalisationOutcome> {
  const block = await prisma.elementBlock.findUnique({
    where: { id: blockId },
    select: {
      liveQuizId: true,
      status: true,
      execution: true,
      closedAt: true,
      liveQuiz: { select: { isSecretVote: true } },
      elements: { select: { id: true, elementData: true } },
    },
  })
  // a reset (new execution) or a foreign block makes the request obsolete
  if (
    !block ||
    block.liveQuizId !== liveQuizId ||
    !block.liveQuiz.isSecretVote ||
    block.execution !== execution
  ) {
    return 'stale'
  }
  if (block.status !== DB.ElementBlockStatus.EXECUTED || !block.closedAt) {
    return 'not_closed'
  }

  const closedAt = block.closedAt.getTime()
  const earliest = closedAt + SECRET_VOTE_FINALISATION_DELAY_SECONDS * 1000
  const deadline = closedAt + SECRET_VOTE_DRAIN_SECONDS * 1000

  for (const instance of block.elements) {
    const round = { instanceId: instance.id, elementBlockExecution: execution }
    const keys = secretVoteKeys({
      liveQuizId,
      instanceId: instance.id,
      execution,
    })
    const removeRedisState = () =>
      redis.unlink(
        keys.meta,
        keys.eligible,
        keys.voted,
        keys.accepted,
        keys.closed
      )
    const finalised = await prisma.secretVoteRound.findUnique({
      where: { instanceId_elementBlockExecution: round },
      select: { instanceId: true },
    })
    if (finalised) {
      // a retry after the commit still removes what a failed unlink left
      await removeRedisState()
      continue
    }

    // wait for in-flight submissions and outstanding ballots
    for (;;) {
      const current = now().getTime()
      if (current >= earliest) {
        const accepted = Number((await redis.get(keys.accepted)) ?? 0)
        const counted = await prisma.secretBallot.count({ where: round })
        if (counted >= accepted) break
      }
      if (current >= deadline) break
      await sleep(Math.min(pollMs, deadline - current))
    }

    // lexical order, as stored; never arrival order
    const voters = await redis.zrange(keys.voted, 0, -1)
    const accepted = Number((await redis.get(keys.accepted)) ?? 0)
    const choiceIndices = (
      instance.elementData as { options: { choices: { ix: number }[] } }
    ).options.choices.map((choice) => choice.ix)

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SECRET_VOTE_ADVISORY_LOCK}::int, ${instance.id}::int)`
      const existing = await tx.secretVoteRound.findUnique({
        where: { instanceId_elementBlockExecution: round },
        select: { instanceId: true },
      })
      if (existing) return

      const tallies = await tx.secretBallot.groupBy({
        by: ['choice'],
        where: round,
        _count: { _all: true },
      })
      const choices: Record<string, number> = Object.fromEntries(
        choiceIndices.map((ix) => [ix, 0])
      )
      let counted = 0
      for (const tally of tallies) {
        choices[tally.choice] = (choices[tally.choice] ?? 0) + tally._count._all
        counted += tally._count._all
      }

      // a participant deleted since voting keeps counting as a voter
      const existingVoters = new Set(
        (
          await tx.participant.findMany({
            where: { id: { in: voters } },
            select: { id: true },
          })
        ).map((participant) => participant.id)
      )
      await tx.secretVoteParticipation.createMany({
        data: voters
          .filter((participantId) => existingVoters.has(participantId))
          .map((participantId) => ({ ...round, participantId })),
        skipDuplicates: true,
      })
      await tx.elementInstance.update({
        where: { id: instance.id },
        data: { results: { choices, total: counted } },
      })
      await tx.secretVoteRound.create({
        data: { ...round, voters: voters.length, accepted, counted },
      })
      await tx.secretBallot.deleteMany({ where: round })
    })

    await removeRedisState()
  }

  return 'finalised'
}

export const handleSecretVoteFinalisation: HatchetHandlers['handleSecretVoteFinalisation'] =
  async (input, globalCtx, executionCtx) => {
    const outcome = await finaliseSecretVoteBlock(input, {
      prisma: globalCtx.prisma,
      redis: globalCtx.redisAssessmentExec,
    })
    executionCtx.logger.info(
      `Secret-vote finalisation of block ${input.blockId} in live quiz ${input.liveQuizId}: ${outcome}`
    )
    return outcome !== 'not_closed'
  }
