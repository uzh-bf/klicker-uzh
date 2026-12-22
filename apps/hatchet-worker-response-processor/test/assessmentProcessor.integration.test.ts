import type {
  DurableContext,
  UnknownInputType,
} from '@hatchet-dev/typescript-sdk'
import { NonRetryableError } from '@hatchet-dev/typescript-sdk/index.js'
import {
  dispatchAssessmentAuditOutbox,
  PrismaAuditOutboxRepository,
} from '@klicker-uzh/audit'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import type {
  AssessmentResponseCommand,
  LiveQuizResponseInput,
} from '@klicker-uzh/types'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { getTerminalStageForCommand } from '../src/processors/assessmentAudit.js'
import { processAssessmentResponse } from '../src/processors/assessmentProcessor.js'

const USER_ID = '10000000-0000-4000-8000-000000000001'
const COURSE_ID = '10000000-0000-4000-8000-000000000002'
const LIVE_QUIZ_ID = '10000000-0000-4000-8000-000000000003'
const PARTICIPANT_ID = '10000000-0000-4000-8000-000000000004'
const UNKNOWN_PARTICIPANT_ID = '10000000-0000-4000-8000-000000000099'
const BASELINE_ID = '10000000-0000-4000-8000-000000000005'
const SUBMISSION_ID = '10000000-0000-4000-8000-000000000006'
const SECOND_SUBMISSION_ID = '10000000-0000-4000-8000-000000000008'

type ProcessorContext = DurableContext<UnknownInputType, {}>

const runDatabaseTests = Boolean(process.env.DATABASE_URL)

describe.runIf(runDatabaseTests)(
  'assessment submission materialization',
  () => {
    let blockId: number
    let instanceId: number

    beforeAll(async () => {
      await requireDisposableDatabase(prisma)
      await prisma.assessmentAuditOutboxEvent.deleteMany({
        where: { liveQuizId: LIVE_QUIZ_ID },
      })
      await prisma.assessmentAuditScope.deleteMany({
        where: { liveQuizId: LIVE_QUIZ_ID },
      })
      await prisma.user.deleteMany({ where: { id: USER_ID } })
      await prisma.participant.deleteMany({ where: { id: PARTICIPANT_ID } })

      const user = await prisma.user.create({
        data: {
          id: USER_ID,
          email: 'assessment-audit-layer5@example.org',
          shortname: 'assessment-audit-layer5',
        },
      })
      await prisma.course.create({
        data: {
          id: COURSE_ID,
          name: 'Assessment audit Layer 5 fixture',
          displayName: 'Assessment audit Layer 5 fixture',
          startDate: new Date('2026-01-01T00:00:00.000Z'),
          endDate: new Date('2027-01-01T00:00:00.000Z'),
          groupDeadlineDate: new Date('2026-12-01T00:00:00.000Z'),
          authType: 'SSO',
          isAssessmentEnabled: true,
          ownerId: user.id,
        },
      })
      await prisma.participant.create({
        data: {
          id: PARTICIPANT_ID,
          username: 'assessment-audit-layer5-participant',
          password: 'test-only',
        },
      })
      await prisma.participation.create({
        data: {
          isActive: true,
          courseId: COURSE_ID,
          participantId: PARTICIPANT_ID,
        },
      })
      await prisma.liveQuiz.create({
        data: {
          id: LIVE_QUIZ_ID,
          name: 'Assessment audit Layer 5 quiz',
          displayName: 'Assessment audit Layer 5 quiz',
          status: 'PUBLISHED',
          pinCode: 'L5AUDIT',
          isAssessmentEnabled: true,
          ownerId: USER_ID,
          courseId: COURSE_ID,
        },
      })
      const element = await prisma.element.create({
        data: {
          name: 'Layer 5 single choice',
          content: 'Synthetic assessment question',
          type: 'SC',
          options: {},
          ownerId: USER_ID,
        },
      })
      const block = await prisma.elementBlock.create({
        data: {
          order: 0,
          execution: 1,
          status: 'ACTIVE',
          liveQuizId: LIVE_QUIZ_ID,
        },
      })
      blockId = block.id
      const instance = await prisma.elementInstance.create({
        data: {
          type: 'LIVE_QUIZ',
          elementType: 'SC',
          order: 0,
          options: {},
          elementData: {},
          results: {},
          anonymousResults: {},
          elementId: element.id,
          elementBlockId: block.id,
          ownerId: USER_ID,
        },
      })
      instanceId = instance.id
      await prisma.assessmentAuditScope.create({
        data: {
          liveQuizId: LIVE_QUIZ_ID,
          lifecycleEpoch: 1,
          coverageState: 'COVERED',
          baselineId: BASELINE_ID,
          baselineKind: 'CREATION',
          activatedAt: new Date('2026-08-12T11:00:00.000Z'),
        },
      })
    })

    beforeEach(async () => {
      await requireDisposableDatabase(prisma)
      await prisma.assessmentAuditScope.deleteMany({
        where: { liveQuizId: LIVE_QUIZ_ID, lifecycleEpoch: { gt: 1 } },
      })
      await prisma.elementBlock.update({
        where: { id: blockId },
        data: { execution: 1, startedAt: null, closedAt: null },
      })
      await prisma.liveQuizResponse.deleteMany({
        where: { instanceId },
      })
      // The dispatcher intentionally claims from the global outbox. This
      // disposable integration database must therefore start each case empty,
      // including after another package's outbox tests ran in the same CI job.
      await prisma.assessmentAuditOutboxEvent.deleteMany()
    })

    afterAll(async () => {
      await requireDisposableDatabase(prisma)
      await prisma.assessmentAuditOutboxEvent.deleteMany({
        where: { liveQuizId: LIVE_QUIZ_ID },
      })
      await prisma.assessmentAuditScope.deleteMany({
        where: { liveQuizId: LIVE_QUIZ_ID },
      })
      await prisma.user.deleteMany({ where: { id: USER_ID } })
      await prisma.participant.deleteMany({ where: { id: PARTICIPANT_ID } })
      await prisma.$disconnect()
    })

    function command(
      overrides: Partial<AssessmentResponseCommand<LiveQuizResponseInput>> = {}
    ): AssessmentResponseCommand<LiveQuizResponseInput> {
      return {
        submissionId: SUBMISSION_ID,
        correlationId: SUBMISSION_ID,
        participantId: PARTICIPANT_ID,
        liveQuizId: LIVE_QUIZ_ID,
        instanceId: String(instanceId),
        blockExecution: 1,
        response: { choices: [{ ix: 0, selected: true }] },
        responseTimestamp: Date.parse('2026-08-12T12:00:00.000Z'),
        receivedAt: '2026-08-12T12:00:00.000Z',
        transportAttemptedAt: '2026-08-12T12:00:00.100Z',
        ...overrides,
      }
    }

    function harness(submissionId = SUBMISSION_ID) {
      const push = vi.fn().mockResolvedValue({ eventId: 'aggregation-event' })
      const info = {
        type: 'SC',
        solutions: JSON.stringify([0]),
        sessionBlockId: String(blockId),
        courseId: COURSE_ID,
        choiceCount: '2',
        basePoints: 'true',
        defaultPoints: '10',
        pointsMultiplier: '1',
        blockExecution: '1',
        isGamificationEnabled: 'false',
      }
      const redis = {
        hgetall: vi.fn().mockResolvedValue(info),
        hset: vi.fn().mockResolvedValue(1),
        hsetnx: vi.fn().mockResolvedValue(1),
      }
      const context = {
        additionalMetadata: () => ({ submissionId }),
        retryCount: () => 0,
        logger: {
          info: vi.fn(),
          error: vi.fn(),
        },
        v1: { events: { push } },
      } as unknown as ProcessorContext
      return {
        context,
        info,
        push,
        dependencies: {
          client: prisma,
          redis,
          now: () => new Date('2026-08-12T12:00:01.000Z'),
        },
      }
    }

    it('commits the response and authoritative evidence in one transaction', async () => {
      const testHarness = harness()

      const result = await processAssessmentResponse(
        command(),
        testHarness.context,
        testHarness.dependencies
      )

      expect(result.status).toBe(200)
      const response = await prisma.liveQuizResponse.findUniqueOrThrow({
        where: { submissionId: SUBMISSION_ID },
      })
      expect(response.basePoints).toBe(10)
      const events = await prisma.assessmentAuditOutboxEvent.findMany({
        where: { liveQuizId: LIVE_QUIZ_ID },
        orderBy: { eventType: 'asc' },
        select: { eventType: true, participantId: true },
      })
      expect(events.map(({ eventType }) => eventType)).toEqual([
        'SUBMISSION_PERSISTED',
        'SUBMISSION_SCORED',
        'SUBMISSION_SERVER_ACCEPTED',
        'SUBMISSION_VALIDATED',
      ])
      expect(
        events.every((event) => event.participantId === PARTICIPANT_ID)
      ).toBe(true)
    })

    it('preserves submission processing without audit provenance outside coverage', async () => {
      await prisma.assessmentAuditScope.delete({
        where: {
          liveQuizId_lifecycleEpoch: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
          },
        },
      })
      const testHarness = harness()

      try {
        const result = await processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )

        expect(result.status).toBe(200)
        expect(
          await prisma.liveQuizResponse.count({
            where: { submissionId: SUBMISSION_ID },
          })
        ).toBe(1)
        expect(
          await prisma.assessmentAuditOutboxEvent.count({
            where: { liveQuizId: LIVE_QUIZ_ID },
          })
        ).toBe(0)
      } finally {
        await prisma.assessmentAuditScope.create({
          data: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
            coverageState: 'COVERED',
            baselineId: BASELINE_ID,
            baselineKind: 'CREATION',
            activatedAt: new Date('2026-08-12T11:00:00.000Z'),
          },
        })
      }
    })

    it('recovers an uncovered submission after the response commits but its Redis marker fails', async () => {
      await prisma.assessmentAuditScope.delete({
        where: {
          liveQuizId_lifecycleEpoch: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
          },
        },
      })
      const testHarness = harness()
      testHarness.dependencies.redis.hgetall.mockResolvedValue({
        ...testHarness.info,
        firstResponseReceivedAt: '2026-08-12T12:00:00.000Z',
      })
      testHarness.dependencies.redis.hsetnx
        .mockRejectedValueOnce(new Error('synthetic post-commit Redis outage'))
        .mockResolvedValue(1)

      try {
        await expect(
          processAssessmentResponse(
            command(),
            testHarness.context,
            testHarness.dependencies
          )
        ).rejects.toThrow('synthetic post-commit Redis outage')
        expect(
          await prisma.liveQuizResponse.count({
            where: { submissionId: SUBMISSION_ID },
          })
        ).toBe(1)
        expect(testHarness.push).not.toHaveBeenCalled()

        const retry = await processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )

        expect(retry.status).toBe(200)
        expect(testHarness.push).toHaveBeenCalledTimes(1)
        expect(
          await prisma.liveQuizResponse.count({
            where: { submissionId: SUBMISSION_ID },
          })
        ).toBe(1)
      } finally {
        await prisma.assessmentAuditScope.create({
          data: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
            coverageState: 'COVERED',
            baselineId: BASELINE_ID,
            baselineKind: 'CREATION',
            activatedAt: new Date('2026-08-12T11:00:00.000Z'),
          },
        })
      }
    })

    it('recovers an uncovered submission after aggregation publication fails', async () => {
      await prisma.assessmentAuditScope.delete({
        where: {
          liveQuizId_lifecycleEpoch: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
          },
        },
      })
      const testHarness = harness()
      testHarness.push
        .mockRejectedValueOnce(
          new Error('synthetic aggregation publication outage')
        )
        .mockResolvedValue({ eventId: 'aggregation-event' })

      try {
        await expect(
          processAssessmentResponse(
            command(),
            testHarness.context,
            testHarness.dependencies
          )
        ).rejects.toThrow('synthetic aggregation publication outage')
        expect(
          await prisma.liveQuizResponse.count({
            where: { submissionId: SUBMISSION_ID },
          })
        ).toBe(1)

        const retry = await processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )

        expect(retry.status).toBe(200)
        expect(testHarness.push).toHaveBeenCalledTimes(2)
        expect(
          await prisma.liveQuizResponse.count({
            where: { submissionId: SUBMISSION_ID },
          })
        ).toBe(1)
      } finally {
        await prisma.assessmentAuditScope.create({
          data: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
            coverageState: 'COVERED',
            baselineId: BASELINE_ID,
            baselineKind: 'CREATION',
            activatedAt: new Date('2026-08-12T11:00:00.000Z'),
          },
        })
      }
    })

    it('does not replay a different answer that reuses an uncovered submission ID', async () => {
      await prisma.assessmentAuditScope.delete({
        where: {
          liveQuizId_lifecycleEpoch: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
          },
        },
      })
      const testHarness = harness()

      try {
        await processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
        await expect(
          processAssessmentResponse(
            command({ response: { choices: [{ ix: 1, selected: true }] } }),
            testHarness.context,
            testHarness.dependencies
          )
        ).rejects.toThrow('SUBMISSION_ID_SCOPE_MISMATCH')
        expect(testHarness.push).toHaveBeenCalledTimes(1)
      } finally {
        await prisma.assessmentAuditScope.create({
          data: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
            coverageState: 'COVERED',
            baselineId: BASELINE_ID,
            baselineKind: 'CREATION',
            activatedAt: new Date('2026-08-12T11:00:00.000Z'),
          },
        })
      }
    })

    it('is idempotent for a resend and records a second submission as duplicate', async () => {
      const first = harness()
      await processAssessmentResponse(
        command(),
        first.context,
        first.dependencies
      )
      // A resend of the same submission is a new Hatchet event with later
      // receipt times; it keeps the submission's audit identity.
      await processAssessmentResponse(
        command({
          receivedAt: '2026-08-12T12:00:00.500Z',
          transportAttemptedAt: '2026-08-12T12:00:00.600Z',
        }),
        first.context,
        first.dependencies
      )

      expect(
        await prisma.liveQuizResponse.count({
          where: { submissionId: SUBMISSION_ID },
        })
      ).toBe(1)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: { liveQuizId: LIVE_QUIZ_ID },
        })
      ).toBe(4)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            correlationId: SUBMISSION_ID,
            eventType: {
              in: [
                'SUBMISSION_REJECTED',
                'SUBMISSION_DUPLICATE',
                'SUBMISSION_PERSISTED',
              ],
            },
          },
        })
      ).toBe(1)

      const second = harness(SECOND_SUBMISSION_ID)
      const duplicate = await processAssessmentResponse(
        command({
          submissionId: SECOND_SUBMISSION_ID,
          correlationId: SECOND_SUBMISSION_ID,
        }),
        second.context,
        second.dependencies
      )
      expect(duplicate.status).toBe(208)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_DUPLICATE',
          },
        })
      ).toBe(1)
    })

    it('quarantines reuse of a submission ID with a different answer', async () => {
      const first = harness()
      await processAssessmentResponse(
        command(),
        first.context,
        first.dependencies
      )

      const changedAnswer = harness()
      await expect(
        processAssessmentResponse(
          command({ response: { choices: [{ ix: 1, selected: true }] } }),
          changedAnswer.context,
          changedAnswer.dependencies
        )
      ).rejects.toThrow('SUBMISSION_ID_ANSWER_MISMATCH')

      expect(
        await prisma.liveQuizResponse.count({
          where: { submissionId: SUBMISSION_ID },
        })
      ).toBe(1)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_REJECTED',
          },
        })
      ).toBe(0)
      const quarantine =
        await prisma.assessmentAuditOutboxEvent.findFirstOrThrow({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'AUDIT_DELIVERY_QUARANTINED',
          },
          select: { canonicalEnvelope: true },
        })
      expect(JSON.parse(quarantine.canonicalEnvelope).payload).toMatchObject({
        reasonCode: 'SUBMISSION_ID_ANSWER_MISMATCH',
      })
    })

    it('ends a later conflicting resend once its quarantine is recorded', async () => {
      const first = harness()
      await processAssessmentResponse(
        command(),
        first.context,
        first.dependencies
      )
      const changedAnswer = command({
        response: { choices: [{ ix: 1, selected: true }] },
      })
      const firstConflict = harness()
      await expect(
        processAssessmentResponse(
          changedAnswer,
          firstConflict.context,
          firstConflict.dependencies
        )
      ).rejects.toThrow('SUBMISSION_ID_ANSWER_MISMATCH')

      const laterConflict = harness()
      await expect(
        processAssessmentResponse(changedAnswer, laterConflict.context, {
          ...laterConflict.dependencies,
          now: () => new Date('2026-08-12T12:05:00.000Z'),
        })
      ).rejects.toBeInstanceOf(NonRetryableError)

      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'AUDIT_DELIVERY_QUARANTINED',
          },
        })
      ).toBe(1)
    })

    it('quarantines reuse of a submission ID in a different instance scope', async () => {
      const first = harness()
      await processAssessmentResponse(
        command(),
        first.context,
        first.dependencies
      )

      const changedScope = harness()
      await expect(
        processAssessmentResponse(
          command({ instanceId: '999999999' }),
          changedScope.context,
          changedScope.dependencies
        )
      ).rejects.toThrow('SUBMISSION_ID_SCOPE_MISMATCH')

      expect(
        await prisma.liveQuizResponse.count({
          where: { submissionId: SUBMISSION_ID },
        })
      ).toBe(1)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_REJECTED',
          },
        })
      ).toBe(0)
      const quarantine =
        await prisma.assessmentAuditOutboxEvent.findFirstOrThrow({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'AUDIT_DELIVERY_QUARANTINED',
          },
          select: { canonicalEnvelope: true },
        })
      expect(JSON.parse(quarantine.canonicalEnvelope).payload).toMatchObject({
        reasonCode: 'SUBMISSION_ID_SCOPE_MISMATCH',
      })
    })

    it('rejects a missing authoritative instance before persistence', async () => {
      const testHarness = harness()

      await expect(
        processAssessmentResponse(
          command({ instanceId: '999999999' }),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toBeDefined()

      expect(
        await prisma.liveQuizResponse.count({
          where: { submissionId: SUBMISSION_ID },
        })
      ).toBe(0)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_REJECTED',
          },
        })
      ).toBe(1)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_PERSISTED',
          },
        })
      ).toBe(0)
    })

    it.each([
      'delayed',
      'failed',
      'persisted',
      'persisted-failed',
    ] as const)('keeps a %s command in its original lifecycle after reopening', async (state) => {
      const testHarness = harness()
      if (state === 'failed') {
        testHarness.dependencies.redis.hgetall.mockRejectedValueOnce(
          new Error('redis temporarily unavailable')
        )
        await expect(
          processAssessmentResponse(
            command(),
            testHarness.context,
            testHarness.dependencies
          )
        ).rejects.toThrow('redis temporarily unavailable')
      } else if (state === 'persisted' || state === 'persisted-failed') {
        if (state === 'persisted-failed')
          testHarness.push.mockRejectedValueOnce(
            new Error('aggregation unavailable')
          )
        const first = processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
        if (state === 'persisted-failed')
          await expect(first).rejects.toThrow('aggregation unavailable')
        else await first
        await prisma.liveQuizResponse.deleteMany({ where: { instanceId } })
        testHarness.push.mockClear()
      }
      await prisma.assessmentAuditScope.create({
        data: {
          liveQuizId: LIVE_QUIZ_ID,
          lifecycleEpoch: 2,
          coverageState: 'COVERED',
          baselineId: '10000000-0000-4000-8000-000000000007',
          baselineKind: 'REOPENING',
          activatedAt: new Date('2026-08-12T13:00:00.000Z'),
        },
      })
      const replay = processAssessmentResponse(
        command(),
        testHarness.context,
        testHarness.dependencies
      )
      if (state === 'persisted' || state === 'persisted-failed')
        await expect(replay).resolves.toMatchObject({ status: 208 })
      else await expect(replay).rejects.toThrow('SUBMISSION_LIFECYCLE_CHANGED')
      expect(testHarness.push).not.toHaveBeenCalled()
      expect(
        await prisma.liveQuizResponse.count({ where: { instanceId } })
      ).toBe(0)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: { liveQuizId: LIVE_QUIZ_ID, lifecycleEpoch: 2 },
        })
      ).toBe(0)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 1,
            eventType:
              state === 'persisted' || state === 'persisted-failed'
                ? 'SUBMISSION_PERSISTED'
                : 'SUBMISSION_REJECTED',
          },
        })
      ).toBe(1)
      if (state === 'persisted-failed') {
        await processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
        expect(
          await prisma.assessmentAuditOutboxEvent.count({
            where: {
              liveQuizId: LIVE_QUIZ_ID,
              lifecycleEpoch: 1,
              eventType: 'SUBMISSION_PROCESSING_RECOVERED',
            },
          })
        ).toBe(1)
      }
    })

    it.each([
      'redis',
      'database',
      'reactivated',
    ] as const)('rejects an outdated block binding from %s', async (source) => {
      const testHarness = harness()
      if (source === 'database')
        await prisma.elementBlock.update({
          where: { id: blockId },
          data: { execution: 2 },
        })
      else
        testHarness.dependencies.redis.hgetall.mockResolvedValue({
          ...testHarness.info,
          ...(source === 'redis'
            ? { blockExecution: '2' }
            : {
                blockStartedAt: String(Date.parse('2026-08-12T13:00:00.000Z')),
              }),
        })
      await expect(
        processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('SUBMISSION_BLOCK_EXECUTION_CHANGED')
      expect(
        await prisma.liveQuizResponse.count({ where: { instanceId } })
      ).toBe(0)
      expect(testHarness.push).not.toHaveBeenCalled()
    })

    it('persists a fresh command in the reopened lifecycle', async () => {
      await prisma.assessmentAuditScope.create({
        data: {
          liveQuizId: LIVE_QUIZ_ID,
          lifecycleEpoch: 2,
          coverageState: 'COVERED',
          baselineId: '10000000-0000-4000-8000-000000000007',
          baselineKind: 'REOPENING',
          activatedAt: new Date('2026-08-12T13:00:00.000Z'),
        },
      })
      const testHarness = harness()
      await expect(
        processAssessmentResponse(
          command({
            receivedAt: '2026-08-12T14:00:00.000Z',
            responseTimestamp: Date.parse('2026-08-12T14:00:00.000Z'),
            transportAttemptedAt: '2026-08-12T14:00:00.100Z',
          }),
          testHarness.context,
          {
            ...testHarness.dependencies,
            now: () => new Date('2026-08-12T14:00:01.000Z'),
          }
        )
      ).resolves.toMatchObject({ status: 200 })
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            lifecycleEpoch: 2,
            eventType: 'SUBMISSION_PERSISTED',
          },
        })
      ).toBe(1)
    })

    it('rejects a legacy queued command without a signed execution binding', async () => {
      const testHarness = harness()
      await expect(
        processAssessmentResponse(
          command({ blockExecution: undefined as unknown as number }),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('SUBMISSION_BLOCK_EXECUTION_MISSING')
      expect(
        await prisma.liveQuizResponse.count({ where: { instanceId } })
      ).toBe(0)
    })

    it('rejects a response after database closure even while Redis is stale', async () => {
      await prisma.elementBlock.update({
        where: { id: blockId },
        data: { closedAt: new Date('2026-08-12T11:59:59.000Z') },
      })
      const testHarness = harness()
      await expect(
        processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('SUBMISSION_AFTER_BLOCK_CLOSE')
      expect(
        await prisma.liveQuizResponse.count({ where: { instanceId } })
      ).toBe(0)
    })

    it('rejects a response submitted after the block closed', async () => {
      const testHarness = harness()
      testHarness.dependencies.redis.hgetall.mockResolvedValue({
        ...testHarness.info,
        blockClosedAt: String(Date.parse('2026-08-12T11:59:59.000Z')),
      })

      await expect(
        processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('SUBMISSION_AFTER_BLOCK_CLOSE')

      expect(
        await prisma.liveQuizResponse.count({ where: { instanceId } })
      ).toBe(0)
      const rejection =
        await prisma.assessmentAuditOutboxEvent.findFirstOrThrow({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_REJECTED',
          },
          select: { canonicalEnvelope: true },
        })
      expect(rejection.canonicalEnvelope).toContain(
        'SUBMISSION_AFTER_BLOCK_CLOSE'
      )
    })

    it('persists an on-time original after its late resend was rejected first', async () => {
      await prisma.elementBlock.update({
        where: { id: blockId },
        data: { closedAt: new Date('2026-08-12T12:00:00.250Z') },
      })
      const testHarness = harness()
      const resend = command({
        responseTimestamp: Date.parse('2026-08-12T12:00:00.500Z'),
        receivedAt: '2026-08-12T12:00:00.500Z',
        transportAttemptedAt: '2026-08-12T12:00:00.600Z',
      })
      await expect(
        processAssessmentResponse(
          resend,
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('SUBMISSION_AFTER_BLOCK_CLOSE')

      const original = command()
      for (let delivery = 0; delivery < 2; delivery++) {
        // The second delivery is a Hatchet retry of the persisted original.
        const result = await processAssessmentResponse(
          original,
          testHarness.context,
          testHarness.dependencies
        )
        expect(result.status).toBe(200)
      }

      expect(
        await prisma.liveQuizResponse.count({
          where: { submissionId: SUBMISSION_ID },
        })
      ).toBe(1)
      expect(
        await getTerminalStageForCommand({ tx: prisma, message: original })
      ).toBe('SUBMISSION_PERSISTED')
      const persisted =
        await prisma.assessmentAuditOutboxEvent.findFirstOrThrow({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_PERSISTED',
          },
          select: { canonicalEnvelope: true },
        })
      expect(JSON.parse(persisted.canonicalEnvelope).receivedAt).toBe(
        original.receivedAt
      )
    })

    it('accepts a participant who opted out of the leaderboard', async () => {
      const testHarness = harness()
      // isActive is the leaderboard opt-in and must not gate assessment access.
      await prisma.participation.update({
        where: {
          courseId_participantId: {
            courseId: COURSE_ID,
            participantId: PARTICIPANT_ID,
          },
        },
        data: { isActive: false },
      })
      try {
        const result = await processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
        expect(result.status).toBe(200)
        expect(
          await prisma.liveQuizResponse.count({
            where: { submissionId: SUBMISSION_ID },
          })
        ).toBe(1)
        expect(
          await prisma.assessmentAuditOutboxEvent.count({
            where: {
              liveQuizId: LIVE_QUIZ_ID,
              participantId: PARTICIPANT_ID,
              eventType: 'SUBMISSION_REJECTED',
            },
          })
        ).toBe(0)
      } finally {
        await prisma.participation.update({
          where: {
            courseId_participantId: {
              courseId: COURSE_ID,
              participantId: PARTICIPANT_ID,
            },
          },
          data: { isActive: true },
        })
      }
    })

    it('rejects an unknown participant without persisting a response', async () => {
      const testHarness = harness()

      await expect(
        processAssessmentResponse(
          command({ participantId: UNKNOWN_PARTICIPANT_ID }),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('PARTICIPATION_NOT_FOUND')

      expect(
        await prisma.liveQuizResponse.count({ where: { instanceId } })
      ).toBe(0)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            participantId: UNKNOWN_PARTICIPANT_ID,
            eventType: 'SUBMISSION_REJECTED',
          },
        })
      ).toBe(1)
    })

    it('ends a resend as previously rejected after another submission took its answer slot', async () => {
      const participationKey = {
        courseId_participantId: {
          courseId: COURSE_ID,
          participantId: PARTICIPANT_ID,
        },
      }
      const rejectedHarness = harness(SECOND_SUBMISSION_ID)
      const rejectedCommand = (
        overrides: Partial<
          AssessmentResponseCommand<LiveQuizResponseInput>
        > = {}
      ) =>
        command({
          submissionId: SECOND_SUBMISSION_ID,
          correlationId: SECOND_SUBMISSION_ID,
          ...overrides,
        })

      await prisma.participation.delete({ where: participationKey })
      await expect(
        processAssessmentResponse(
          rejectedCommand(),
          rejectedHarness.context,
          rejectedHarness.dependencies
        )
      ).rejects.toThrow('PARTICIPATION_NOT_FOUND')

      await prisma.participation.create({
        data: {
          isActive: true,
          courseId: COURSE_ID,
          participantId: PARTICIPANT_ID,
        },
      })
      const persistedHarness = harness()
      await processAssessmentResponse(
        command({
          receivedAt: '2026-08-12T12:00:00.200Z',
          transportAttemptedAt: '2026-08-12T12:00:00.300Z',
        }),
        persistedHarness.context,
        persistedHarness.dependencies
      )
      const eventsBefore = await prisma.assessmentAuditOutboxEvent.count({
        where: { liveQuizId: LIVE_QUIZ_ID },
      })

      await expect(
        processAssessmentResponse(
          rejectedCommand({
            receivedAt: '2026-08-12T12:00:00.400Z',
            transportAttemptedAt: '2026-08-12T12:00:00.500Z',
          }),
          rejectedHarness.context,
          rejectedHarness.dependencies
        )
      ).rejects.toThrow('SUBMISSION_PREVIOUSLY_REJECTED')
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: { liveQuizId: LIVE_QUIZ_ID },
        })
      ).toBe(eventsBefore)
    })

    it('quarantines a command whose Hatchet metadata names another submission', async () => {
      const testHarness = harness(SECOND_SUBMISSION_ID)

      await expect(
        processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('SUBMISSION_METADATA_MISMATCH')

      const quarantine =
        await prisma.assessmentAuditOutboxEvent.findFirstOrThrow({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'AUDIT_DELIVERY_QUARANTINED',
          },
          select: { canonicalEnvelope: true, participantId: true },
        })
      expect(quarantine.participantId).toBeNull()
      expect(quarantine.canonicalEnvelope).toContain(
        'SUBMISSION_METADATA_MISMATCH'
      )
    })

    it('records recovery when a retry succeeds after transient processing failure', async () => {
      const testHarness = harness()
      testHarness.dependencies.redis.hgetall
        .mockRejectedValueOnce(new Error('synthetic Redis outage'))
        .mockResolvedValue(testHarness.info)

      await expect(
        processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toThrow('synthetic Redis outage')

      const result = await processAssessmentResponse(
        command(),
        testHarness.context,
        testHarness.dependencies
      )

      expect(result.status).toBe(200)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_PROCESSING_FAILED',
          },
        })
      ).toBe(1)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_PROCESSING_RECOVERED',
          },
        })
      ).toBe(1)
    })

    it('rolls back response persistence when authoritative evidence cannot be created', async () => {
      const testHarness = harness()
      const validNow = new Date('2026-08-12T12:00:01.000Z')
      testHarness.dependencies.now = vi
        .fn()
        .mockReturnValueOnce(validNow)
        .mockReturnValueOnce(validNow)
        .mockReturnValueOnce(new Date('2026-08-12T11:59:59.000Z'))
        .mockReturnValue(validNow)

      await expect(
        processAssessmentResponse(
          command(),
          testHarness.context,
          testHarness.dependencies
        )
      ).rejects.toBeDefined()

      expect(
        await prisma.liveQuizResponse.count({ where: { instanceId } })
      ).toBe(0)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_PERSISTED',
          },
        })
      ).toBe(0)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            eventType: 'SUBMISSION_PROCESSING_FAILED',
          },
        })
      ).toBe(1)
    })

    it('keeps submission evidence pending during an append outage and drains it after recovery', async () => {
      const testHarness = harness()
      await processAssessmentResponse(
        command(),
        testHarness.context,
        testHarness.dependencies
      )

      const repository = new PrismaAuditOutboxRepository(prisma)
      // The database schedules new rows using its wall clock, independently
      // of the historical timestamps used in the synthetic evidence.
      const dispatchAt = new Date(Date.now() + 60_000)
      const outage = await dispatchAssessmentAuditOutbox({
        repository,
        sink: {
          append: vi.fn().mockRejectedValue(new Error('synthetic outage')),
        },
        workerId: 'layer-5-outage-proof',
        now: () => dispatchAt,
        random: () => 0,
        maxBatches: 1,
      })

      expect(outage).toMatchObject({ claimed: 4, delivered: 0, retried: 4 })
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            deliveryState: 'PENDING',
          },
        })
      ).toBe(4)

      const append = vi.fn().mockResolvedValue({
        outcome: 'CREATED',
        durableReceiptId: 'synthetic',
      })
      const recovery = await dispatchAssessmentAuditOutbox({
        repository,
        sink: { append },
        workerId: 'layer-5-recovery-proof',
        now: () => new Date(dispatchAt.getTime() + 300_000),
        maxBatches: 1,
      })

      expect(recovery).toMatchObject({ claimed: 4, delivered: 4, retried: 0 })
      expect(append).toHaveBeenCalledTimes(4)
      expect(
        await prisma.assessmentAuditOutboxEvent.count({
          where: {
            liveQuizId: LIVE_QUIZ_ID,
            deliveryState: 'DELIVERED_UNSEALED',
          },
        })
      ).toBe(4)
    })

    it('discards a secret-vote submission before writing anything', async () => {
      await prisma.liveQuiz.update({
        where: { id: LIVE_QUIZ_ID },
        data: { isSecretVote: true },
      })
      try {
        const testHarness = harness()

        await expect(
          processAssessmentResponse(
            command(),
            testHarness.context,
            testHarness.dependencies
          )
        ).rejects.toBeInstanceOf(NonRetryableError)

        expect(
          await prisma.liveQuizResponse.count({ where: { instanceId } })
        ).toBe(0)
        expect(
          await prisma.assessmentAuditOutboxEvent.count({
            where: { liveQuizId: LIVE_QUIZ_ID },
          })
        ).toBe(0)
        expect(testHarness.dependencies.redis.hsetnx).not.toHaveBeenCalled()
        expect(testHarness.push).not.toHaveBeenCalled()
      } finally {
        await prisma.liveQuiz.update({
          where: { id: LIVE_QUIZ_ID },
          data: { isSecretVote: false },
        })
      }
    })
  }
)
