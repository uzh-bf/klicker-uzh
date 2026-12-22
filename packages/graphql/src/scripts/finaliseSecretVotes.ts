// Recovers secret-vote rounds whose finalisation never ran (ADR 0058), for
// example because Hatchet could not schedule it when the block was closed.
//
// Usage: tsx src/scripts/finaliseSecretVotes.ts <liveQuizId> [--apply]
//
// Without --apply the script lists the closed blocks of the quiz that still
// lack their counts. With --apply it finalises them; a finalised round is
// left unchanged, so the script is safe to repeat. It needs DATABASE_URL and
// the REDIS_ASSESSMENT_* variables of the target environment.

import { prisma } from '@klicker-uzh/prisma'
import * as DB from '@klicker-uzh/prisma/client'
import { Redis } from 'ioredis'
import { finaliseSecretVoteBlock } from '../services/secretVotes.js'

async function run(liveQuizId: string, apply: boolean) {
  const quiz = await prisma.liveQuiz.findUnique({
    where: { id: liveQuizId },
    include: {
      blocks: {
        where: { status: DB.ElementBlockStatus.EXECUTED },
        include: { elements: { select: { id: true } } },
        orderBy: { order: 'asc' },
      },
    },
  })
  if (!quiz) throw new Error('Live quiz not found')
  if (!quiz.isSecretVote) throw new Error('The quiz is not a secret vote')

  const pending = []
  for (const block of quiz.blocks) {
    const rounds = await prisma.secretVoteRound.count({
      where: {
        elementBlockExecution: block.execution,
        instanceId: { in: block.elements.map((instance) => instance.id) },
      },
    })
    if (rounds < block.elements.length) pending.push(block)
  }
  if (pending.length === 0) {
    console.log('Every closed block of the quiz is finalised')
    return
  }
  console.log(
    `Blocks without counts: ${pending.map((block) => block.id).join(', ')}`
  )
  if (!apply) {
    console.log('Rerun with --apply to finalise them')
    return
  }

  const redis = new Redis({
    family: 4,
    host: process.env.REDIS_ASSESSMENT_HOST,
    password: process.env.REDIS_ASSESSMENT_PASS ?? '',
    port: Number(process.env.REDIS_ASSESSMENT_PORT ?? 6381),
    tls: process.env.REDIS_ASSESSMENT_TLS ? {} : undefined,
  })
  try {
    for (const block of pending) {
      const outcome = await finaliseSecretVoteBlock(
        { liveQuizId, blockId: block.id, execution: block.execution },
        { prisma, redis }
      )
      console.log(`Block ${block.id}: ${outcome}`)
    }
  } finally {
    redis.disconnect()
  }
}

const [liveQuizId, flag] = process.argv.slice(2)
if (!liveQuizId) {
  console.error('Usage: finaliseSecretVotes.ts <liveQuizId> [--apply]')
  process.exit(1)
}

await run(liveQuizId, flag === '--apply').finally(() => prisma.$disconnect())
