import { randomUUID } from 'node:crypto'
import { NonRetryableError } from '@hatchet-dev/typescript-sdk/index.js'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import type { SecretBallotCommand } from '@klicker-uzh/types'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { processSecretBallot } from '../src/processors/secretBallotProcessor.js'

// Secret-vote ballots (ADR 0058) against a disposable PostgreSQL database.
describe.runIf(Boolean(process.env.DATABASE_URL))(
  'secret-vote ballot storage',
  () => {
    const ownerId = randomUUID()
    const liveQuizId = randomUUID()
    let instanceId: number
    let blockExecution: number

    function ballot(overrides: Partial<SecretBallotCommand> = {}) {
      return {
        liveQuizId,
        instanceId,
        blockExecution,
        choice: 1,
        submissionId: randomUUID(),
        ...overrides,
      }
    }

    beforeAll(async () => {
      await requireDisposableDatabase(prisma)
      await prisma.user.create({
        data: {
          id: ownerId,
          email: `${ownerId}@example.org`,
          shortname: `secret-${ownerId.slice(0, 8)}`,
        },
      })
      const options = {
        choices: [0, 1, 2].map((ix) => ({
          ix,
          value: `Synthetic choice ${ix}`,
          correct: false,
        })),
        displayMode: 'LIST',
        hasSampleSolution: false,
      }
      const element = await prisma.element.create({
        data: {
          ownerId,
          name: 'Synthetic secret question',
          content: 'Synthetic secret question',
          type: 'SC',
          options,
        },
      })
      const quiz = await prisma.liveQuiz.create({
        data: {
          id: liveQuizId,
          ownerId,
          name: 'Synthetic secret vote',
          displayName: 'Synthetic secret vote',
          status: 'PUBLISHED',
          isAssessmentEnabled: true,
          isSecretVote: true,
          pinCode: randomUUID(),
          blocks: { create: { order: 0, status: 'ACTIVE' } },
        },
        include: { blocks: true },
      })
      const block = quiz.blocks[0]!
      blockExecution = block.execution
      const instance = await prisma.elementInstance.create({
        data: {
          ownerId,
          elementId: element.id,
          elementBlockId: block.id,
          type: 'LIVE_QUIZ',
          elementType: 'SC',
          order: 0,
          options: {},
          elementData: {
            ...element,
            id: `${element.id}-v${element.version}`,
            elementId: element.id,
            type: 'SC',
            options,
          },
          results: { choices: {}, total: 0 },
          anonymousResults: { choices: {}, total: 0 },
        },
      })
      instanceId = instance.id
    })

    beforeEach(async () => {
      await prisma.secretBallot.deleteMany({ where: { instanceId } })
      await prisma.secretVoteRound.deleteMany({ where: { instanceId } })
      await prisma.liveQuiz.update({
        where: { id: liveQuizId },
        data: { isSecretVote: true },
      })
    })

    afterAll(async () => {
      await prisma.user.deleteMany({ where: { id: ownerId } })
      await prisma.$disconnect()
    })

    it('stores a ballot once across retries and resends', async () => {
      const command = ballot()

      expect(await processSecretBallot(command)).toEqual({ outcome: 'stored' })
      expect(await processSecretBallot(command)).toEqual({
        outcome: 'duplicate',
      })

      expect(
        await prisma.secretBallot.findMany({ where: { instanceId } })
      ).toEqual([
        {
          submissionId: command.submissionId,
          instanceId,
          elementBlockExecution: blockExecution,
          choice: 1,
        },
      ])
    })

    it.each([
      ['a choice out of range', { choice: 3 }],
      ['a malformed submission ID', { submissionId: 'not-a-uuid' }],
      ['another quiz', { liveQuizId: randomUUID() }],
    ])('discards a ballot with %s', async (_label, overrides) => {
      await expect(processSecretBallot(ballot(overrides))).rejects.toThrow(
        NonRetryableError
      )
      expect(await prisma.secretBallot.count({ where: { instanceId } })).toBe(0)
    })

    it('discards a ballot for a quiz that is not a secret vote', async () => {
      await prisma.liveQuiz.update({
        where: { id: liveQuizId },
        data: { isSecretVote: false },
      })
      await expect(processSecretBallot(ballot())).rejects.toThrow(
        'SECRET_BALLOT_NOT_A_SECRET_VOTE'
      )
      expect(await prisma.secretBallot.count({ where: { instanceId } })).toBe(0)
    })

    it('counts a ballot that arrives after the finalisation as late', async () => {
      await prisma.secretVoteRound.create({
        data: {
          instanceId,
          elementBlockExecution: blockExecution,
          voters: 1,
          accepted: 1,
          counted: 1,
        },
      })
      expect(await processSecretBallot(ballot())).toEqual({ outcome: 'late' })
      expect(await prisma.secretBallot.count({ where: { instanceId } })).toBe(0)
      expect(
        await prisma.secretVoteRound.findMany({
          where: { instanceId },
          select: { counted: true, late: true },
        })
      ).toEqual([{ counted: 1, late: 1 }])
    })

    it('discards a ballot of another block execution', async () => {
      await expect(
        processSecretBallot(ballot({ blockExecution: blockExecution + 1 }))
      ).rejects.toThrow('SECRET_BALLOT_STALE_EXECUTION')
      expect(await prisma.secretBallot.count({ where: { instanceId } })).toBe(0)
    })
  }
)
