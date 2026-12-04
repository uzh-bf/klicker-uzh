import * as DB from '@klicker-uzh/prisma/client'
import { type PrismaTransactionClient, secretVoteKeys } from '@klicker-uzh/util'
import type { Redis } from 'ioredis'

// Secret-vote live quizzes (ADR 0058) record who voted and what was voted in
// two unrelated places. This module owns their block lifecycle on the
// backend: validating a round, freezing its electorate, closing it, and
// discarding its data with the quiz.

type SecretVoteQuiz = Pick<
  DB.LiveQuiz,
  'id' | 'courseId' | 'isAssessmentEnabled' | 'isSecretVote'
>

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

  // the existing assessment access predicate: a participation in the course
  const participations = await prisma.participation.findMany({
    where: { courseId: quiz.courseId },
    select: { participantId: true },
  })
  const electorate = participations.map((p) => p.participantId)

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
