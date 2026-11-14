import type { PrismaClient } from '@klicker-uzh/prisma/client'
import * as DB from '@klicker-uzh/prisma/client'
import { getEscapeRoomLifecycleClaimKey } from '@klicker-uzh/types'
import { processElementData } from '@klicker-uzh/util'
import { describe, expect, it, vi } from 'vitest'
import { skipEscapeRoomStage } from '../src/services/escapeRooms.js'
import { cancelLiveQuiz } from '../src/services/liveQuizzes.js'
import {
  activateLiveQuizBlock,
  courseId,
  createCtx,
  createdElementIds,
  createdQuizIds,
  createUserCtx,
  getCockpitQuiz,
  getEscapeRoomProgress,
  getRunningLiveQuiz,
  lecturerCtx,
  manipulateGroupActivity,
  manipulateLiveQuiz,
  manipulateMicroLearning,
  manipulatePracticeQuiz,
  participantCtx,
  prisma,
  recomputeDerivedPermissions,
  requestEscapeRoomHint,
  resetEscapeRoomAttempt,
  scElement,
  schema,
  seedEscapeRoomLiveQuiz,
  seedEscapeRoomPracticeQuiz,
  seedEscapeRoomQuiz,
  seedLiveQuiz,
  seedParticipant,
  startEscapeRoomAttempt,
  TEST_PREFIX,
} from './escapeRoomTestHarness.js'

describe('LiveQuiz block attempt start/reset contract', () => {
  it('does not broadcast escape-room question content when a block activates', async () => {
    const { liveQuiz, block } = await seedEscapeRoomLiveQuiz({
      active: false,
    })
    const publish = vi.fn()
    const del = vi.fn().mockResolvedValue(0)
    const redisPipeline = {
      hmset: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    }

    await activateLiveQuizBlock(
      { quizId: liveQuiz.id, blockId: block.id },
      {
        ...lecturerCtx,
        pubSub: { ...lecturerCtx.pubSub, publish } as any,
        redisExec: { pipeline: () => redisPipeline, del } as any,
      }
    )

    expect(publish).toHaveBeenCalledWith(
      'runningLiveQuizUpdated',
      expect.objectContaining({
        activeBlock: expect.objectContaining({
          elements: [],
          escapeRoomTotalInstances: 1,
          escapeRoomClearedInstances: 0,
        }),
      })
    )
    // a gate left over from an earlier run would reject every answer
    expect(del).toHaveBeenCalledWith(
      `escape-room:liveQuizBlock:${block.id}:closing`,
      `escape-room:liveQuizBlock:${block.id}:pending-events`
    )
  })

  it('lets a participant start again after the quiz was aborted', async () => {
    const { liveQuiz, block } = await seedEscapeRoomLiveQuiz()
    // aborting resets the results from the element data of each instance
    await prisma.elementInstance.updateMany({
      where: { elementBlockId: block.id },
      data: { elementData: processElementData(scElement) as any },
    })
    const participant = await seedParticipant('live-abort-restart')
    await startEscapeRoomAttempt(
      { elementBlockId: block.id },
      participantCtx(participant.id)
    )

    await cancelLiveQuiz(
      { id: liveQuiz.id },
      {
        ...lecturerCtx,
        redisExec: {
          keys: vi.fn().mockResolvedValue([]),
          multi: () => ({ exec: vi.fn().mockResolvedValue([]) }),
        } as any,
      }
    )

    expect(
      await prisma.escapeRoomAttempt.count({
        where: { elementBlockId: block.id },
      })
    ).toBe(0)
  })

  it('returns no locked question content and only the current live escape stage', async () => {
    const { liveQuiz, block } = await seedEscapeRoomLiveQuiz({
      includeSecondInstance: true,
    })
    const participant = await seedParticipant('live-stage-mask')
    const clearedIds: string[] = []
    const participantContext = participantCtx(participant.id)
    const ctx = {
      ...participantContext,
      redisExec: {
        ...participantContext.redisExec,
        smembers: vi.fn().mockImplementation(async () => clearedIds),
      } as any,
    }

    const beforeStart = await getRunningLiveQuiz({ id: liveQuiz.id }, ctx)
    expect(beforeStart?.activeBlock?.elements).toEqual([])
    expect(beforeStart?.activeBlock).toMatchObject({
      escapeRoomTotalInstances: 2,
      escapeRoomClearedInstances: 0,
    })
    const anonymous = await getRunningLiveQuiz(
      { id: liveQuiz.id },
      createCtx(undefined)
    )
    expect(anonymous?.activeBlock?.elements).toEqual([])
    const temporary = await getRunningLiveQuiz(
      { id: liveQuiz.id },
      createUserCtx('temporary-viewer', DB.UserRole.TEMPORARY_PARTICIPANT)
    )
    expect(temporary?.activeBlock?.elements).toEqual([])

    const attempt = await startEscapeRoomAttempt(
      { elementBlockId: block.id },
      ctx
    )
    const firstInstanceId = block.elements[0]!.id
    const secondInstanceId = block.elements[1]!.id
    const firstStage = await getRunningLiveQuiz({ id: liveQuiz.id }, ctx)
    expect(firstStage?.activeBlock?.elements?.map(({ id }) => id)).toEqual([
      firstInstanceId,
    ])

    clearedIds.push(String(firstInstanceId))
    const secondStage = await getRunningLiveQuiz({ id: liveQuiz.id }, ctx)
    expect(secondStage?.activeBlock?.elements?.map(({ id }) => id)).toEqual([
      secondInstanceId,
    ])
    expect(secondStage?.activeBlock).toMatchObject({
      escapeRoomTotalInstances: 2,
      escapeRoomClearedInstances: 1,
    })
    expect(
      await prisma.escapeRoomAttempt.findUnique({ where: { id: attempt.id } })
    ).not.toBeNull()
  })

  it('rejects a future LiveQuiz hint until the preceding stage is cleared', async () => {
    const { block } = await seedEscapeRoomLiveQuiz({
      includeSecondInstance: true,
      firstHint: 'first hint',
      secondHint: 'future hint',
      hintPenalty: 30,
    })
    const participant = await seedParticipant('live-hint-gate')
    const clearedIds: string[] = []
    const participantContext = participantCtx(participant.id)
    const ctx = {
      ...participantContext,
      redisExec: {
        ...participantContext.redisExec,
        smembers: vi.fn().mockImplementation(async () => clearedIds),
      } as any,
    }
    const attempt = await startEscapeRoomAttempt(
      { elementBlockId: block.id },
      ctx
    )

    await expect(
      requestEscapeRoomHint(
        { elementBlockId: block.id, instanceId: block.elements[1]!.id },
        ctx
      )
    ).rejects.toThrow(
      'You must answer all preceding questions correctly before requesting this hint'
    )
    expect(
      await prisma.escapeRoomAttempt.findUniqueOrThrow({
        where: { id: attempt.id },
      })
    ).toMatchObject({ penaltySeconds: 0, hintsUsed: [] })

    await expect(
      requestEscapeRoomHint(
        { elementBlockId: block.id, instanceId: block.elements[0]!.id },
        ctx
      )
    ).resolves.toMatchObject({ hint: 'first hint' })

    clearedIds.push(String(block.elements[0]!.id))
    await expect(
      requestEscapeRoomHint(
        { elementBlockId: block.id, instanceId: block.elements[1]!.id },
        ctx
      )
    ).resolves.toMatchObject({ hint: 'future hint' })
  })

  it('round-trips escape-room block configuration through create and edit', async () => {
    await recomputeDerivedPermissions(
      { elementId: scElement.id, userId: lecturerCtx.user.sub },
      prisma
    )
    const common = {
      name: `${TEST_PREFIX}-live-authoring`,
      displayName: 'Escape LiveQuiz',
      multiplier: 1,
      isGamificationEnabled: false,
      isPinProtected: false,
      isConfusionFeedbackEnabled: false,
      isLiveQAEnabled: false,
      isModerationEnabled: false,
      courseId,
    }
    const created = await manipulateLiveQuiz(
      {
        ...common,
        blocks: [
          {
            order: 0,
            isEscapeRoom: true,
            escapeRoomTimeLimit: 420,
            escapeRoomHintPenalty: 45,
            escapeRoomIntroText: 'Find the key.',
            escapeRoomRules: {
              hintPenalties: [10, 20],
              wrongAnswerPenalty: 5,
              maxWrongAttempts: 3,
              revealPenalty: 60,
              skipPenalty: 90,
              bonusSeconds: 120,
            },
            elements: [
              {
                elementId: scElement.id,
                order: 0,
                existingInstanceId: null,
                duplicateInstance: false,
                escapeRoomHints: [
                  { text: 'Look closely.' },
                  { text: 'Check the second shelf.' },
                ],
              },
            ],
          },
        ],
      },
      lecturerCtx
    )
    createdQuizIds.push(created.id)

    const createdBlock = await prisma.elementBlock.findFirstOrThrow({
      where: { liveQuizId: created.id },
      include: { escapeRoomConfig: true, elements: true },
    })
    expect(createdBlock.escapeRoomConfig).toMatchObject({
      timeLimit: 420,
      hintPenalty: 45,
      introText: 'Find the key.',
      hintPenalties: [10, 20],
      wrongAnswerPenalty: 5,
      maxWrongAttempts: 3,
      revealPenalty: 60,
      skipPenalty: 90,
      bonusSeconds: 120,
    })
    expect(createdBlock.elements[0]?.options.escapeRoomHints).toMatchObject([
      { text: 'Look closely.' },
      { text: 'Check the second shelf.' },
    ])

    await manipulateLiveQuiz(
      {
        ...common,
        id: created.id,
        displayName: 'Edited Escape LiveQuiz',
        blocks: [
          {
            order: 0,
            isEscapeRoom: true,
            escapeRoomTimeLimit: 600,
            escapeRoomHintPenalty: 30,
            escapeRoomIntroText: 'Open the vault.',
            escapeRoomRules: {
              hintPenalties: [15, 25],
              wrongAnswerPenalty: 8,
              maxWrongAttempts: 2,
              revealPenalty: 70,
              skipPenalty: 80,
              bonusSeconds: 100,
            },
            elements: [
              {
                elementId: scElement.id,
                order: 0,
                existingInstanceId: createdBlock.elements[0]!.id,
                duplicateInstance: false,
                escapeRoomHints: [
                  { text: 'Try the first digit.' },
                  { text: 'Check the second shelf.' },
                ],
              },
            ],
          },
        ],
      },
      lecturerCtx
    )

    const editedBlock = await prisma.elementBlock.findFirstOrThrow({
      where: { liveQuizId: created.id },
      include: { escapeRoomConfig: true, elements: true },
    })
    expect(editedBlock.escapeRoomConfig).toMatchObject({
      timeLimit: 600,
      hintPenalty: 30,
      introText: 'Open the vault.',
      hintPenalties: [15, 25],
      wrongAnswerPenalty: 8,
      maxWrongAttempts: 2,
      revealPenalty: 70,
      skipPenalty: 80,
      bonusSeconds: 100,
    })
    expect(editedBlock.elements[0]?.options.escapeRoomHints).toMatchObject([
      { text: 'Try the first digit.' },
      { text: 'Check the second shelf.' },
    ])
    expect(editedBlock.elements[0]?.options.escapeRoomHint).toBe(
      'Try the first digit.'
    )
  })

  it('rejects empty and unsupported escape-room blocks', async () => {
    await recomputeDerivedPermissions(
      { elementId: scElement.id, userId: lecturerCtx.user.sub },
      prisma
    )
    const common = {
      name: `${TEST_PREFIX}-invalid-live-escape`,
      displayName: 'Invalid Escape LiveQuiz',
      multiplier: 1,
      isGamificationEnabled: false,
      isPinProtected: false,
      isConfusionFeedbackEnabled: false,
      isLiveQAEnabled: false,
      isModerationEnabled: false,
      courseId,
    }
    await expect(
      manipulateLiveQuiz(
        {
          ...common,
          blocks: [{ order: 0, isEscapeRoom: true, elements: [] }],
        },
        lecturerCtx
      )
    ).rejects.toThrow('at least one question')
    await expect(
      manipulateLiveQuiz(
        {
          ...common,
          courseId: null,
          blocks: [
            {
              order: 0,
              isEscapeRoom: true,
              elements: [
                {
                  elementId: scElement.id,
                  order: 0,
                  existingInstanceId: null,
                  duplicateInstance: false,
                },
              ],
            },
          ],
        },
        lecturerCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })

    const content = await prisma.element.create({
      data: {
        type: DB.ElementType.CONTENT,
        name: `${TEST_PREFIX}-content-element`,
        content: 'Unsupported content',
        explanation: '',
        options: {},
        ownerId: lecturerCtx.user.sub,
      },
    })
    createdElementIds.push(content.id)
    await recomputeDerivedPermissions(
      { elementId: content.id, userId: lecturerCtx.user.sub },
      prisma
    )
    await expect(
      manipulateLiveQuiz(
        {
          ...common,
          blocks: [
            {
              order: 0,
              isEscapeRoom: true,
              elements: [
                {
                  elementId: content.id,
                  order: 0,
                  existingInstanceId: null,
                  duplicateInstance: false,
                },
              ],
            },
          ],
        },
        lecturerCtx
      )
    ).rejects.toThrow('only support')

    const originalCourseAuth = await prisma.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { authType: true, pinCode: true },
    })
    await prisma.course.update({
      where: { id: courseId },
      data: {
        isAssessmentEnabled: true,
        authType: DB.CourseAuthType.SSO,
        pinCode: null,
      },
    })
    try {
      await expect(
        manipulateLiveQuiz(
          {
            ...common,
            courseId,
            blocks: [
              {
                order: 0,
                isEscapeRoom: true,
                elements: [
                  {
                    elementId: scElement.id,
                    order: 0,
                    existingInstanceId: null,
                    duplicateInstance: false,
                  },
                ],
              },
            ],
          },
          lecturerCtx
        )
      ).rejects.toThrow('not supported in assessment')
    } finally {
      await prisma.course.update({
        where: { id: courseId },
        data: {
          isAssessmentEnabled: false,
          authType: originalCourseAuth.authType,
          pinCode: originalCourseAuth.pinCode,
        },
      })
    }
  })

  it('requires a regular participant start and permits only an authorized reset', async () => {
    const liveQuiz = await seedLiveQuiz(
      {
        elements: [{ id: scElement.id, type: scElement.type }],
        status: DB.PublicationStatus.PUBLISHED,
        courseId,
      },
      lecturerCtx
    )
    const block = liveQuiz.blocks[0]!
    await prisma.escapeRoomConfig.create({
      data: { elementBlockId: block.id, timeLimit: 300 },
    })
    await prisma.liveQuiz.update({
      where: { id: liveQuiz.id },
      data: {
        activeBlockId: block.id,
        blocks: {
          update: {
            where: { id: block.id },
            data: { status: DB.ElementBlockStatus.ACTIVE },
          },
        },
      },
    })
    await recomputeDerivedPermissions(
      { liveQuizId: liveQuiz.id, userId: lecturerCtx.user.sub },
      prisma
    )
    const redisPipeline = {
      hgetall: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([[null, { participants: '0' }]]),
    }
    const cockpit = await getCockpitQuiz(
      { id: liveQuiz.id },
      {
        ...lecturerCtx,
        redisExec: { pipeline: () => redisPipeline } as any,
      }
    )
    expect(cockpit).toMatchObject({
      canResetEscapeRoom: true,
      activeBlock: {
        id: block.id,
        escapeRoomConfig: { timeLimit: 300 },
      },
    })
    const participant = await seedParticipant('live-block-start')
    const notStartedParticipant = await seedParticipant(
      'live-block-not-started'
    )

    await expect(
      startEscapeRoomAttempt(
        { elementBlockId: block.id },
        createUserCtx(participant.id, DB.UserRole.TEMPORARY_PARTICIPANT)
      )
    ).rejects.toThrow('Only participants can start escape room attempts')

    const started = await startEscapeRoomAttempt(
      { elementBlockId: block.id },
      participantCtx(participant.id)
    )
    expect(started).toMatchObject({
      participantId: participant.id,
      elementBlockId: block.id,
      status: DB.EscapeRoomStatus.IN_PROGRESS,
    })

    const stage = await prisma.elementInstance.findFirstOrThrow({
      where: { elementBlockId: block.id },
      select: { id: true },
    })
    const clearedSets = new Map<string, string[]>([
      [`escape-attempt:${started.id}:cleared`, [String(stage.id)]],
    ])
    const progressPipeline = {
      keys: [] as string[],
      smembers(key: string) {
        this.keys.push(key)
        return this
      },
      exec: vi.fn(async () =>
        progressPipeline.keys.map((key) => [null, clearedSets.get(key) ?? []])
      ),
    }
    const progress = await getEscapeRoomProgress(
      { liveQuizId: liveQuiz.id, elementBlockId: block.id },
      {
        ...lecturerCtx,
        redisExec: {
          ...lecturerCtx.redisExec,
          pipeline: () => progressPipeline,
        } as any,
      }
    )
    expect(progress).toMatchObject({
      activityId: String(block.id),
      totalStacks: 1,
    })
    expect(progress?.attempts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: started.id,
          participantId: participant.id,
          status: DB.EscapeRoomStatus.IN_PROGRESS,
          clearedStacks: 1,
        }),
        expect.objectContaining({
          id: null,
          participantId: notStartedParticipant.id,
          status: 'NOT_STARTED',
          clearedStacks: 0,
        }),
      ])
    )

    await prisma.escapeRoomAttempt.update({
      where: { id: started.id },
      data: {
        status: DB.EscapeRoomStatus.COMPLETED,
        completedAt: new Date(),
      },
    })
    const completedProgress = await getEscapeRoomProgress(
      { liveQuizId: liveQuiz.id, elementBlockId: block.id },
      lecturerCtx
    )
    expect(
      completedProgress?.attempts.find(
        (entry) => entry.participantId === participant.id
      )?.clearedStacks
    ).toBe(1)

    const foreignQuiz = await seedLiveQuiz(
      {
        elements: [{ id: scElement.id, type: scElement.type }],
        status: DB.PublicationStatus.PUBLISHED,
        courseId,
      },
      lecturerCtx
    )
    const foreignBlock = foreignQuiz.blocks[0]!
    await prisma.escapeRoomConfig.create({
      data: { elementBlockId: foreignBlock.id, timeLimit: 300 },
    })
    await expect(
      getEscapeRoomProgress(
        { liveQuizId: liveQuiz.id, elementBlockId: foreignBlock.id },
        lecturerCtx
      )
    ).resolves.toBeNull()

    await prisma.escapeRoomAttempt.update({
      where: { id: started.id },
      data: { status: DB.EscapeRoomStatus.IN_PROGRESS, completedAt: null },
    })

    await expect(
      resetEscapeRoomAttempt(
        { elementBlockId: block.id, participantId: participant.id },
        participantCtx(participant.id)
      )
    ).rejects.toThrow('Only lecturers can reset escape room attempts')

    await expect(
      resetEscapeRoomAttempt(
        { elementBlockId: block.id, participantId: participant.id },
        lecturerCtx
      )
    ).resolves.toBe(true)
    expect(
      await prisma.escapeRoomAttempt.findUnique({
        where: { id: started.id },
      })
    ).toBeNull()
  })
})

describe('LiveQuiz block ranking in the cockpit progress', () => {
  it('ranks Live attempts by solved stages, penalties and bonus credit, with legacy attempts by completion time', async () => {
    const { liveQuiz, block } = await seedEscapeRoomLiveQuiz({
      includeSecondInstance: true,
    })
    const [first, second] = block.elements.map((element) => String(element.id))
    const startedAt = new Date('2026-01-01T10:00:00.000Z')
    const at = (seconds: number) =>
      new Date(startedAt.getTime() + seconds * 1000).toISOString()
    const outcome = (
      stageKey: string,
      value: string,
      seconds: number,
      creditSeconds?: number
    ) => ({
      stageKey,
      wrongAttempts: 0,
      outcome: value,
      at: at(seconds),
      ...(creditSeconds ? { creditSeconds } : {}),
    })
    const seedAttempt = async (
      name: string,
      penaltySeconds: number,
      stageOutcomes: unknown[] | undefined,
      completedSeconds: number
    ) => {
      const participant = await seedParticipant(name)
      await prisma.escapeRoomAttempt.create({
        data: {
          participantId: participant.id,
          elementBlockId: block.id,
          status: DB.EscapeRoomStatus.COMPLETED,
          timeLimit: 300,
          startedAt,
          completedAt: new Date(at(completedSeconds)),
          penaltySeconds,
          ...(stageOutcomes ? { stageOutcomes: stageOutcomes as any } : {}),
        },
      })
      return participant.id
    }

    const fastest = await seedAttempt(
      'rank-live-fastest',
      0,
      [outcome(first!, 'SOLVED', 60), outcome(second!, 'SOLVED', 120)],
      120
    )
    const bonus = await seedAttempt(
      'rank-live-bonus',
      20,
      [
        outcome(first!, 'SOLVED', 100),
        outcome(second!, 'BONUS_CORRECT', 150, 50),
      ],
      100
    )
    const bonusWrong = await seedAttempt(
      'rank-live-bonus-wrong',
      0,
      [outcome(first!, 'SOLVED', 80), outcome(second!, 'BONUS_WRONG', 140)],
      80
    )
    const assisted = await seedAttempt(
      'rank-live-assisted',
      15,
      [outcome(first!, 'REVEALED', 20), outcome(second!, 'SKIPPED', 30)],
      30
    )
    const legacy = await seedAttempt('rank-live-legacy', 10, undefined, 200)

    const progress = await getEscapeRoomProgress(
      { liveQuizId: liveQuiz.id, elementBlockId: block.id },
      lecturerCtx
    )
    const byParticipant = (id: string) =>
      progress?.attempts.find((entry) => entry.participantId === id)

    expect(byParticipant(fastest)).toMatchObject({
      rank: 1,
      solvedStages: 2,
      rankedSeconds: 120,
    })
    expect(byParticipant(legacy)).toMatchObject({
      rank: 2,
      solvedStages: 2,
      rankedSeconds: 210,
    })
    // The bonus credit puts the slower attempt ahead of the one with a wrong
    // bonus answer.
    expect(byParticipant(bonus)).toMatchObject({
      rank: 3,
      solvedStages: 1,
      bonusCorrect: true,
      rankedSeconds: 70,
    })
    expect(byParticipant(bonusWrong)).toMatchObject({
      rank: 4,
      solvedStages: 1,
      bonusCorrect: false,
      rankedSeconds: 80,
    })
    expect(byParticipant(assisted)).toMatchObject({
      rank: 5,
      solvedStages: 0,
      revealedStages: 1,
      skippedStages: 1,
      rankedSeconds: 45,
    })
  })
})

// ! SEC#1: status gate on escape attempt start/hint
// #region
describe('escape attempt status gate (SEC#1)', () => {
  it('rejects a start request that binds more than one activity', async () => {
    const practiceQuiz = await seedEscapeRoomQuiz(1)
    const { block } = await seedEscapeRoomLiveQuiz()
    const participant = await seedParticipant('start-multi-id')

    await expect(
      startEscapeRoomAttempt(
        { practiceQuizId: practiceQuiz.id, elementBlockId: block.id },
        participantCtx(participant.id)
      )
    ).rejects.toThrow('Exactly one activity ID must be specified')

    expect(
      await prisma.escapeRoomAttempt.count({
        where: { participantId: participant.id },
      })
    ).toBe(0)
  })

  it('rejects starting or hinting on an unpublished practice quiz for an enrolled participant', async () => {
    // an enrolled participant is authorized for the course but must still be
    // blocked from a scheduled (not-yet-published) escape room; the status
    // gate makes it indistinguishable from a missing quiz
    const quiz = await seedEscapeRoomPracticeQuiz(
      {
        elements: [scElement],
        courseId,
        status: DB.PublicationStatus.SCHEDULED,
      },
      lecturerCtx
    )
    createdQuizIds.push(quiz.id)
    const instanceId = quiz.stacks[0]!.elements[0]!.id
    const participant = await seedParticipant('gate-unpublished-pq')

    await expect(
      startEscapeRoomAttempt(
        { practiceQuizId: quiz.id },
        participantCtx(participant.id)
      )
    ).rejects.toThrow('Practice quiz not found')

    // the hint path carries the same gate, so no hint leaks before publish
    await expect(
      requestEscapeRoomHint(
        { practiceQuizId: quiz.id, instanceId },
        participantCtx(participant.id)
      )
    ).rejects.toThrow('Practice quiz not found')

    expect(
      await prisma.escapeRoomAttempt.count({
        where: { practiceQuizId: quiz.id },
      })
    ).toBe(0)
  })

  it('rejects starting an escape attempt on a LiveQuiz block that is not active', async () => {
    // ElementBlock.id is a globally sequential, guessable integer. A block
    // that carries an escapeRoomConfig but has not been activated must reject
    // an attempt - existence of the config alone must never open the timer.
    const liveQuiz = await seedLiveQuiz(
      {
        elements: [{ id: scElement.id, type: scElement.type }],
        status: DB.PublicationStatus.PUBLISHED,
        courseId,
      },
      lecturerCtx
    )
    const block = liveQuiz.blocks[0]!
    await prisma.escapeRoomConfig.create({
      data: { elementBlockId: block.id, timeLimit: 300 },
    })
    // deliberately leave the block in its default (non-ACTIVE) status
    const participant = await seedParticipant('gate-inactive-block')

    await expect(
      startEscapeRoomAttempt(
        { elementBlockId: block.id },
        participantCtx(participant.id)
      )
    ).rejects.toThrow('Block not found')

    expect(
      await prisma.escapeRoomAttempt.count({
        where: { elementBlockId: block.id },
      })
    ).toBe(0)
  })
})
// #endregion

describe('escape-room configuration validation', () => {
  const databaseAccessError = new Error('database accessed before validation')
  const rejectingPrisma = new Proxy({} as PrismaClient, {
    get() {
      throw databaseAccessError
    },
  })
  const rejectingCtx = () => ({
    ...lecturerCtx,
    prisma: rejectingPrisma,
  })
  const baseBlock = {
    order: 0,
    elements: [],
    isEscapeRoom: true,
  }

  const invalidInputs = [
    { timeLimit: 0, hintPenalty: 0 },
    { timeLimit: 300, hintPenalty: 3601 },
  ]

  for (const invalid of invalidInputs) {
    it.each([
      [
        'PracticeQuiz',
        () =>
          manipulatePracticeQuiz(
            {
              name: 'invalid escape room',
              displayName: 'invalid escape room',
              stacks: [],
              courseId,
              multiplier: 1,
              order: DB.ElementOrderType.SEQUENTIAL,
              resetTimeDays: 1,
              isEscapeRoom: true,
              escapeRoomTimeLimit: invalid.timeLimit,
              escapeRoomHintPenalty: invalid.hintPenalty,
            },
            rejectingCtx()
          ),
      ],
      [
        'MicroLearning',
        () =>
          manipulateMicroLearning(
            {
              name: 'invalid escape room',
              displayName: 'invalid escape room',
              stacks: [],
              courseId,
              multiplier: 1,
              startDate: new Date(),
              endDate: new Date(Date.now() + 60_000),
              isEscapeRoom: true,
              escapeRoomTimeLimit: invalid.timeLimit,
              escapeRoomHintPenalty: invalid.hintPenalty,
            },
            rejectingCtx()
          ),
      ],
      [
        'GroupActivity',
        () =>
          manipulateGroupActivity(
            {
              name: 'invalid escape room',
              displayName: 'invalid escape room',
              courseId,
              multiplier: 1,
              startDate: new Date(),
              endDate: new Date(Date.now() + 60_000),
              clues: [],
              stack: { order: 0, elements: [] },
              isEscapeRoom: true,
              escapeRoomTimeLimit: invalid.timeLimit,
              escapeRoomHintPenalty: invalid.hintPenalty,
            },
            rejectingCtx()
          ),
      ],
      [
        'LiveQuiz',
        () =>
          manipulateLiveQuiz(
            {
              name: 'invalid escape room',
              displayName: 'invalid escape room',
              blocks: [
                {
                  ...baseBlock,
                  escapeRoomTimeLimit: invalid.timeLimit,
                  escapeRoomHintPenalty: invalid.hintPenalty,
                },
              ],
              multiplier: 1,
              isGamificationEnabled: false,
              isPinProtected: false,
              isConfusionFeedbackEnabled: false,
              isLiveQAEnabled: false,
              isModerationEnabled: false,
            },
            rejectingCtx()
          ),
      ],
    ])('rejects invalid numeric settings for %s before database access', async (_mode, action) => {
      await expect(action()).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      })
    })
  }

  it('returns BAD_USER_INPUT through the public GraphQL mutation resolver', async () => {
    const resolver = schema.getMutationType()!.getFields().createPracticeQuiz!
      .resolve!
    const context = {
      ...lecturerCtx,
      user: {
        ...lecturerCtx.user,
        catalystIndividual: true,
      },
    }

    await expect(
      resolver(
        {},
        {
          name: 'invalid-escape-room',
          displayName: 'Invalid escape room',
          stacks: [],
          courseId: 'not-read-before-validation',
          multiplier: 1,
          order: DB.ElementOrderType.SEQUENTIAL,
          resetTimeDays: 1,
          isEscapeRoom: true,
          escapeRoomTimeLimit: 0,
          escapeRoomHintPenalty: 0,
        },
        context,
        {} as any
      )
    ).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    })
  })
})

// A Redis stand-in with the commands the escape-room skip uses: the lifecycle
// claim, the block's response slot (rejected while the block is closing) and
// the participant's cleared set.
function createLiveRedis() {
  const values = new Map<string, string>()
  const cleared = new Set<string>()
  const state = { closing: false }
  const redisExec = {
    set: vi.fn(async (key: string, token: string) => {
      if (values.has(key)) return null
      values.set(key, token)
      return 'OK'
    }),
    get: vi.fn(async (key: string) => values.get(key) ?? null),
    del: vi.fn(async (key: string) => (values.delete(key) ? 1 : 0)),
    eval: vi.fn(async (script: string, _keys: number, ...args: string[]) => {
      if (script.includes('escape-room-response-acquire')) {
        return state.closing ? 0 : 1
      }
      if (script.includes('escape-room-response-')) return 0
      if (values.get(args[0]!) !== args[1]) return 0
      values.delete(args[0]!)
      return 1
    }),
    zrem: vi.fn(async () => 1),
    smembers: vi.fn(async () => [...cleared]),
    sadd: vi.fn(async (_key: string, member: string) => {
      cleared.add(member)
      return 1
    }),
    expire: vi.fn(async () => 1),
  }
  return { redisExec, cleared, values, state }
}

let liveSkipSeeds = 0

async function seedSkippableLiveQuiz({
  skipPenalty = 40,
  bonusSeconds = null,
}: {
  skipPenalty?: number | null
  bonusSeconds?: number | null
} = {}) {
  const seeded = await seedEscapeRoomLiveQuiz({ includeSecondInstance: true })
  await prisma.escapeRoomConfig.update({
    where: { elementBlockId: seeded.block.id },
    data: { skipPenalty, bonusSeconds },
  })
  const participant = await seedParticipant(`live-skip-${++liveSkipSeeds}`)
  const redis = createLiveRedis()
  const ctx = { ...participantCtx(participant.id), redisExec: redis.redisExec }
  const attempt = await startEscapeRoomAttempt(
    { elementBlockId: seeded.block.id },
    ctx as any
  )
  return { ...seeded, participant, redis, ctx: ctx as any, attempt }
}

describe('LiveQuiz escape-room skip', () => {
  it('charges the skip penalty, records the outcome and completes with the last regular stage', async () => {
    const { block, attempt, redis, ctx } = await seedSkippableLiveQuiz()
    const [first, second] = block.elements

    const afterFirst = await skipEscapeRoomStage(
      { elementBlockId: block.id },
      ctx
    )
    expect(afterFirst).toMatchObject({
      status: DB.EscapeRoomStatus.IN_PROGRESS,
      penaltySeconds: 40,
    })
    expect(afterFirst.stageOutcomes).toMatchObject([
      { stageKey: String(first!.id), outcome: 'SKIPPED' },
    ])
    expect(redis.cleared).toEqual(new Set([String(first!.id)]))

    const afterSecond = await skipEscapeRoomStage(
      { elementBlockId: block.id },
      ctx
    )
    expect(afterSecond).toMatchObject({
      status: DB.EscapeRoomStatus.COMPLETED,
      penaltySeconds: 80,
    })
    expect(afterSecond.completedAt).not.toBeNull()
    expect(redis.cleared).toEqual(
      new Set([String(first!.id), String(second!.id)])
    )
    expect(
      (
        await prisma.escapeRoomAttempt.findUniqueOrThrow({
          where: { id: attempt.id },
        })
      ).penaltySeconds
    ).toBe(80)
  })

  it('refuses to skip when skipping is off', async () => {
    const { block, ctx, attempt } = await seedSkippableLiveQuiz({
      skipPenalty: null,
    })
    await expect(
      skipEscapeRoomStage({ elementBlockId: block.id }, ctx)
    ).rejects.toMatchObject({
      extensions: { code: 'ESCAPE_ROOM_SKIP_DISABLED' },
    })
    expect(
      (
        await prisma.escapeRoomAttempt.findUniqueOrThrow({
          where: { id: attempt.id },
        })
      ).penaltySeconds
    ).toBe(0)
  })

  it('rejects a skip while another response holds the lifecycle claim', async () => {
    const { block, participant, redis, ctx, attempt } =
      await seedSkippableLiveQuiz()
    const claimKey = getEscapeRoomLifecycleClaimKey(
      'liveQuizBlock',
      block.id,
      participant.id
    )
    await redis.redisExec.set(claimKey, 'in-flight-response')

    await expect(
      skipEscapeRoomStage({ elementBlockId: block.id }, ctx)
    ).rejects.toMatchObject({
      extensions: { code: 'ESCAPE_ROOM_RESPONSE_PROCESSING' },
    })
    const persisted = await prisma.escapeRoomAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    })
    expect(persisted.penaltySeconds).toBe(0)
    expect(redis.cleared.size).toBe(0)
    // The holder's claim survives the rejected skip.
    expect(redis.values.get(claimKey)).toBe('in-flight-response')
  })

  it('rejects a skip once the block is closing and releases the claim', async () => {
    const { block, participant, redis, ctx, attempt } =
      await seedSkippableLiveQuiz()
    redis.state.closing = true

    await expect(
      skipEscapeRoomStage({ elementBlockId: block.id }, ctx)
    ).rejects.toMatchObject({
      extensions: { code: 'ESCAPE_ROOM_BLOCK_CLOSED' },
    })
    expect(
      (
        await prisma.escapeRoomAttempt.findUniqueOrThrow({
          where: { id: attempt.id },
        })
      ).penaltySeconds
    ).toBe(0)
    expect(
      redis.values.has(
        getEscapeRoomLifecycleClaimKey(
          'liveQuizBlock',
          block.id,
          participant.id
        )
      )
    ).toBe(false)
  })

  it('does not skip the bonus stage and shows it only after completion', async () => {
    const { liveQuiz, block, ctx, redis } = await seedSkippableLiveQuiz({
      bonusSeconds: 60,
    })
    const [regular, bonus] = block.elements

    const running = await getRunningLiveQuiz({ id: liveQuiz.id }, ctx)
    expect(running?.activeBlock?.elements?.map(({ id }) => id)).toEqual([
      regular!.id,
    ])

    const completed = await skipEscapeRoomStage(
      { elementBlockId: block.id },
      ctx
    )
    // Skipping the only regular stage completes the attempt; the bonus is
    // still unanswered and is not skippable.
    expect(completed.status).toBe(DB.EscapeRoomStatus.COMPLETED)
    expect(redis.cleared).toEqual(new Set([String(regular!.id)]))
    await expect(
      skipEscapeRoomStage({ elementBlockId: block.id }, ctx)
    ).rejects.toMatchObject({ extensions: { code: 'ESCAPE_ROOM_GATED' } })

    const bonusOffer = await getRunningLiveQuiz({ id: liveQuiz.id }, ctx)
    expect(bonusOffer?.activeBlock?.elements?.map(({ id }) => id)).toEqual([
      bonus!.id,
    ])
    expect(bonusOffer?.activeBlock).toMatchObject({
      escapeRoomTotalInstances: 2,
      escapeRoomClearedInstances: 1,
    })

    // Once the bonus is answered it is no longer offered.
    await prisma.escapeRoomAttempt.update({
      where: { id: completed.id },
      data: {
        stageOutcomes: [
          ...(completed.stageOutcomes as any[]),
          {
            stageKey: String(bonus!.id),
            wrongAttempts: 0,
            outcome: 'BONUS_WRONG',
            at: new Date().toISOString(),
            creditSeconds: 0,
          },
        ],
      },
    })
    const answered = await getRunningLiveQuiz({ id: liveQuiz.id }, ctx)
    expect(answered?.activeBlock?.elements).toEqual([])
  })
})
