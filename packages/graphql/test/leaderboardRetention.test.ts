import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import { UserRole } from '@klicker-uzh/prisma/client'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { ContextWithUser } from '../src/lib/context.js'
import { refreshParticipantGroupScores } from '../src/lib/groupScores.js'
import { deleteParticipantAccount } from '../src/services/accounts.js'
import {
  getStudentCourseLeaderboard,
  joinCourseLeaderboard,
  leaveCourseLeaderboard,
} from '../src/services/courses.js'
import {
  getParticipantGroups,
  handleUpdateGroupAverageScores,
  joinParticipantGroup,
  leaveParticipantGroup,
} from '../src/services/groups.js'
import {
  endLiveQuiz,
  getLiveQuizLeaderboard,
} from '../src/services/liveQuizzes.js'
import {
  getCourseStudentTimelines,
  updateWeeklyTimelineEntriesCourse,
} from '../src/services/participants.js'
import { respondToQuestion } from '../src/services/stacks.js'

const ownerId = randomUUID()
const participantId = randomUUID()
const groupPeerId = randomUUID()
const courseId = randomUUID()
const rankedIds = [randomUUID(), randomUUID(), randomUUID()]

vi.mock('@klicker-uzh/util', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@klicker-uzh/util')>()),
  sendTeamsNotification: vi.fn(),
}))

const ctx = {
  prisma,
  user: { sub: participantId, role: UserRole.PARTICIPANT },
  emitter: new EventEmitter(),
} as ContextWithUser

describe('leaderboard publication retains private balances', () => {
  afterAll(async () => {
    await requireDisposableDatabase(prisma)
    await prisma.course.deleteMany({ where: { id: courseId } })
    await prisma.participant.deleteMany({
      where: { id: { in: [participantId, groupPeerId, ...rankedIds] } },
    })
    await prisma.achievement.deleteMany({ where: { icon: courseId } })
    await prisma.user.deleteMany({ where: { id: ownerId } })
  })

  it('preserves course, session and timeline points through leave and rejoin', async () => {
    await requireDisposableDatabase(prisma)
    await prisma.user.create({
      data: {
        id: ownerId,
        email: `${ownerId}@example.invalid`,
        shortname: ownerId,
      },
    })
    await prisma.participant.create({
      data: { id: participantId, username: participantId, password: 'unused' },
    })
    await prisma.course.create({
      data: {
        id: courseId,
        name: 'Synthetic retention test',
        displayName: 'Synthetic retention test',
        ownerId,
        authType: 'SSO',
        startDate: new Date(),
        endDate: new Date(),
        groupDeadlineDate: new Date(),
      },
    })
    const participation = await prisma.participation.create({
      data: { participantId, courseId, isActive: false },
    })
    const quiz = await prisma.liveQuiz.create({
      data: {
        name: 'Synthetic retention quiz',
        displayName: 'Synthetic retention quiz',
        ownerId,
        courseId,
        isGamificationEnabled: true,
      },
    })
    const courseEntry = await prisma.leaderboardEntry.create({
      data: {
        type: 'COURSE',
        participantId,
        courseId,
        score: 125,
        participation: { connect: { id: participation.id } },
      },
    })
    const sessionEntry = await prisma.leaderboardEntry.create({
      data: {
        type: 'SESSION',
        participantId,
        liveQuizId: quiz.id,
        score: 25,
        sessionParticipationId: participation.id,
      },
    })
    const timeline = await prisma.timelineEntry.create({
      data: {
        type: 'DAILY',
        timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000),
        participationId: participation.id,
        courseId,
        collectedPoints: 125,
        collectedXp: 30,
      },
    })
    const getWeeklyTimelineEntries = () =>
      prisma.timelineEntry.findMany({
        where: {
          courseId,
          participationId: participation.id,
          type: 'WEEKLY',
        },
        orderBy: { timestamp: 'asc' },
      })
    expect(await updateWeeklyTimelineEntriesCourse({ courseId }, prisma)).toBe(
      true
    )
    const weeklyTimelineEntries = await getWeeklyTimelineEntries()
    expect(weeklyTimelineEntries).toEqual([
      expect.objectContaining({
        courseId,
        participationId: participation.id,
        type: 'WEEKLY',
        collectedPoints: 125,
        collectedXp: 30,
      }),
    ])
    await updateWeeklyTimelineEntriesCourse({ courseId }, prisma)
    expect(await getWeeklyTimelineEntries()).toEqual(weeklyTimelineEntries)
    vi.useFakeTimers({
      now: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      toFake: ['Date'],
    })
    try {
      expect(await getCourseStudentTimelines(ctx)).toEqual([
        expect.objectContaining({
          courseId,
          timelineEntries: expect.arrayContaining([
            expect.objectContaining({
              collectedPoints: 125,
              collectedXp: 30,
              totalPoints: 125,
              totalXp: 30,
            }),
          ]),
        }),
      ])
    } finally {
      vi.useRealTimers()
    }

    await prisma.participant.create({
      data: { id: groupPeerId, username: groupPeerId, password: 'unused' },
    })
    const peerParticipation = await prisma.participation.create({
      data: { participantId: groupPeerId, courseId, isActive: true },
    })
    await prisma.leaderboardEntry.create({
      data: {
        type: 'COURSE',
        participantId: groupPeerId,
        courseId,
        score: 75,
        participation: { connect: { id: peerParticipation.id } },
      },
    })
    const group = await prisma.participantGroup.create({
      data: {
        name: 'Synthetic group',
        code: 123456,
        courseId,
        groupActivityScore: 20,
        averageMemberScore: 100,
        participants: { connect: [{ id: participantId }, { id: groupPeerId }] },
      },
    })
    const refreshGroup = () =>
      prisma.$transaction((tx) =>
        refreshParticipantGroupScores(tx, { id: group.id })
      )
    const groupState = () =>
      prisma.participantGroup.findUniqueOrThrow({ where: { id: group.id } })
    await refreshGroup()
    expect(await groupState()).toMatchObject({
      averageMemberScore: 100,
      groupActivityScore: 20,
    })
    const publicGroups = await getParticipantGroups(
      { courseId },
      { ...ctx, user: { ...ctx.user, sub: groupPeerId } }
    )
    expect(
      publicGroups[0]?.participants.find(
        (member) => member.id === participantId
      )?.score
    ).toBe(0)

    const publicCourse = () =>
      getStudentCourseLeaderboard({ courseId, mode: 'course' }, ctx)
    const publicSession = () => getLiveQuizLeaderboard({ quizId: quiz.id }, ctx)
    expect(
      (await publicCourse()).leaderboard.some(
        (entry) => entry.participantId === participantId
      )
    ).toBe(false)
    expect(await publicSession()).toEqual([])

    const joined = await joinCourseLeaderboard({ courseId }, ctx)
    expect(joined?.lbEntry.score).toBe(125)
    expect(await groupState()).toMatchObject({
      averageMemberScore: 100,
      groupActivityScore: 20,
    })
    expect((await publicCourse()).leaderboard).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ participantId, score: 125 }),
      ])
    )
    expect(await publicSession()).toEqual([
      expect.objectContaining({ participantId, score: 25 }),
    ])

    await leaveCourseLeaderboard({ courseId }, ctx)
    await leaveCourseLeaderboard({ courseId }, ctx)
    expect(await groupState()).toMatchObject({
      averageMemberScore: 100,
      groupActivityScore: 20,
    })
    await Promise.all([
      refreshGroup(),
      joinCourseLeaderboard({ courseId }, ctx),
    ])
    expect(await groupState()).toMatchObject({ averageMemberScore: 100 })
    await Promise.all([
      refreshGroup(),
      leaveCourseLeaderboard({ courseId }, ctx),
    ])
    expect(await groupState()).toMatchObject({ averageMemberScore: 100 })
    const invalidations = vi.spyOn(ctx.emitter, 'emit')
    await leaveParticipantGroup({ groupId: group.id, courseId }, ctx)
    expect(invalidations).toHaveBeenCalledWith('invalidate', {
      typename: 'ParticipantGroup',
      id: group.id,
    })
    expect(await groupState()).toMatchObject({ averageMemberScore: 0 })
    await joinCourseLeaderboard({ courseId }, ctx)
    invalidations.mockClear()
    await joinParticipantGroup({ courseId, code: group.code }, ctx)
    expect(invalidations).toHaveBeenCalledWith('invalidate', {
      typename: 'ParticipantGroup',
      id: group.id,
    })
    await Promise.all([
      joinParticipantGroup({ courseId, code: group.code }, ctx),
      leaveCourseLeaderboard({ courseId }, ctx),
    ])
    expect(await groupState()).toMatchObject({ averageMemberScore: 100 })
    const peerCtx = { ...ctx, user: { ...ctx.user, sub: groupPeerId } }
    await leaveCourseLeaderboard({ courseId }, peerCtx)
    expect(await groupState()).toMatchObject({
      averageMemberScore: 100,
      groupActivityScore: 20,
    })
    await joinCourseLeaderboard({ courseId }, peerCtx)
    expect(await groupState()).toMatchObject({ averageMemberScore: 100 })
    const failingPrisma = prisma.$extends({
      query: {
        leaderboardEntry: {
          async upsert() {
            throw new Error('Synthetic score storage failure')
          },
        },
      },
    })
    await expect(
      joinCourseLeaderboard({ courseId }, {
        ...ctx,
        prisma: failingPrisma,
      } as ContextWithUser)
    ).rejects.toThrow('Synthetic score storage failure')
    expect(
      await prisma.participation.findUnique({
        where: { id: participation.id },
      })
    ).toMatchObject({ isActive: false })
    expect(
      (await publicCourse()).leaderboard.some(
        (entry) => entry.participantId === participantId
      )
    ).toBe(false)
    expect(await publicSession()).toEqual([])
    expect(
      await prisma.leaderboardEntry.findUnique({
        where: { id: sessionEntry.id },
      })
    ).toEqual(sessionEntry)
    expect(
      await prisma.timelineEntry.findUnique({ where: { id: timeline.id } })
    ).toEqual(timeline)

    await Promise.all([
      joinCourseLeaderboard({ courseId }, ctx),
      prisma.leaderboardEntry.update({
        where: { id: courseEntry.id },
        data: { score: { increment: 15 } },
      }),
    ])
    const rejoined = await joinCourseLeaderboard({ courseId }, ctx)
    expect(rejoined?.lbEntry.score).toBe(140)
    await leaveCourseLeaderboard({ courseId }, ctx)
    const inactiveParticipation = await prisma.participation.findUniqueOrThrow({
      where: { id: participation.id },
      include: { participant: true },
    })
    const element = await prisma.element.create({
      data: {
        ownerId,
        name: 'Synthetic question',
        content: 'Select the correct option',
        type: 'SC',
        options: {
          hasSampleSolution: true,
          displayMode: 'LIST',
          choices: [
            { ix: 0, value: 'A', correct: true },
            { ix: 1, value: 'B', correct: false },
          ],
        },
      },
    })
    const instance = await prisma.elementInstance.create({
      data: {
        ownerId,
        elementId: element.id,
        type: 'PRACTICE_QUIZ',
        elementType: 'SC',
        order: 0,
        options: { resetTimeDays: 1 },
        elementData: {
          ...element,
          id: String(element.id),
          elementId: element.id,
        } as any,
        results: { choices: {}, total: 0 },
        anonymousResults: { choices: {}, total: 0 },
        instanceStatistics: { create: {} },
      },
    })
    const respond = (client = prisma) =>
      respondToQuestion(
        {
          id: instance.id,
          courseId,
          answerTime: 1000,
          participation: inactiveParticipation,
          response: {
            choices: [
              { ix: 0, selected: true },
              { ix: 1, selected: false },
            ],
          },
        },
        { ...ctx, prisma: client }
      )
    const anonymousResponse = () =>
      respondToQuestion(
        {
          id: instance.id,
          courseId,
          answerTime: 1000,
          participation: null,
          response: {
            choices: [
              { ix: 0, selected: true },
              { ix: 1, selected: false },
            ],
          },
        },
        { ...ctx, user: undefined }
      )

    // A lecturer edit racing with private writes must abort the whole answer.
    const edited = prisma.$extends({
      query: {
        participant: {
          async update({ args, query }) {
            await prisma.elementInstance.update({
              where: { id: instance.id },
              data: { options: { ...instance.options, pointsMultiplier: 2 } },
            })
            return query(args)
          },
        },
      },
    })
    await expect(respond(edited as typeof prisma)).rejects.toThrow()
    expect(
      await prisma.questionResponseDetail.count({
        where: { elementInstanceId: instance.id },
      })
    ).toBe(0)
    expect(
      await prisma.questionResponse.count({
        where: { elementInstanceId: instance.id },
      })
    ).toBe(0)
    expect(
      await prisma.leaderboardEntry.findUniqueOrThrow({
        where: { id: courseEntry.id },
      })
    ).toMatchObject({ score: 140 })
    expect(
      await prisma.participant.findUniqueOrThrow({
        where: { id: participantId },
      })
    ).toMatchObject({ xp: inactiveParticipation.participant.xp })
    await prisma.elementInstance.update({
      where: { id: instance.id },
      data: { options: instance.options },
    })

    // Until this student's own writes finish, another answer to the same
    // question must be able to commit. Its count must survive both updates.
    let interleaved = false
    const concurrent = prisma.$extends({
      query: {
        participant: {
          async update({ args, query }) {
            await anonymousResponse()
            interleaved = true
            return query(args)
          },
        },
      },
    })
    const responses = await Promise.all([
      respond(concurrent as typeof prisma),
      respond(concurrent as typeof prisma),
    ])
    expect(interleaved).toBe(true)
    expect(responses.map((r) => r?.evaluation?.numAnswers).sort()).toEqual([
      2, 3,
    ])
    const awarded = responses.map(
      (result) => result?.evaluation?.pointsAwarded ?? 0
    )
    expect(awarded.filter((points) => points > 0)).toHaveLength(1)
    const points = Math.max(...awarded)
    expect(points).toBeGreaterThan(0)
    await Promise.all([anonymousResponse(), anonymousResponse()])
    expect(
      await prisma.elementInstance.findUniqueOrThrow({
        where: { id: instance.id },
      })
    ).toMatchObject({ results: { total: 2 }, anonymousResults: { total: 3 } })
    expect(
      await prisma.timelineEntry.findFirst({
        where: {
          participationId: participation.id,
          type: 'DAILY',
          id: { not: timeline.id },
        },
      })
    ).toMatchObject({ collectedPoints: points })
    expect(
      (await publicCourse()).leaderboard.some(
        (entry) => entry.participantId === participantId
      )
    ).toBe(false)
    expect(
      await prisma.leaderboardEntry.findUnique({
        where: { id: courseEntry.id },
      })
    ).toMatchObject({ score: 140 + points })
    const xpAfterFirst = (
      await prisma.participant.findUniqueOrThrow({
        where: { id: participantId },
      })
    ).xp
    expect(xpAfterFirst).toBeGreaterThan(0)
    await prisma.questionResponse.updateMany({
      where: { participantId, elementInstanceId: instance.id },
      data: { lastAwardedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) },
    })
    expect((await respond())?.evaluation?.pointsAwarded).toBe(points)
    expect(
      (
        await prisma.participant.findUniqueOrThrow({
          where: { id: participantId },
        })
      ).xp
    ).toBe(xpAfterFirst)
    expect(
      (await joinCourseLeaderboard({ courseId }, ctx))?.lbEntry.score
    ).toBe(140 + 2 * points)
    await leaveCourseLeaderboard({ courseId }, ctx)
    // The highest score is private. Only the other three students can
    // receive rank rewards, even if two requests finish the quiz together.
    await prisma.participant.createMany({
      data: rankedIds.map((id) => ({ id, username: id, password: 'unused' })),
    })
    await prisma.participation.createMany({
      data: rankedIds.map((id) => ({
        courseId,
        participantId: id,
        isActive: true,
      })),
    })
    await prisma.achievement.createMany({
      data: [5, 6, 7].map((id) => ({
        id,
        icon: courseId,
        type: 'PARTICIPANT' as const,
      })),
      skipDuplicates: true,
    })
    const block = await prisma.elementBlock.create({
      data: { liveQuizId: quiz.id, order: 0 },
    })
    await prisma.elementInstance.create({
      data: {
        ownerId,
        elementId: element.id,
        elementBlockId: block.id,
        type: 'LIVE_QUIZ',
        elementType: 'SC',
        order: 0,
        options: {},
        elementData: instance.elementData,
        results: { choices: {}, total: 0 },
        anonymousResults: { choices: {}, total: 0 },
      },
    })
    await prisma.liveQuiz.update({
      where: { id: quiz.id },
      data: { status: 'PUBLISHED' },
    })
    const closingCtx = {
      ...ctx,
      redisExec: {
        hgetall: async (key: string) => ({
          [participantId]: key.endsWith(':lb') ? '25' : '5',
          ...Object.fromEntries(
            rankedIds.map((id, index) => [
              id,
              key.endsWith(':lb') ? String(20 - index) : '5',
            ])
          ),
        }),
      },
    } as unknown as ContextWithUser
    await Promise.all([
      endLiveQuiz({ id: quiz.id }, closingCtx),
      endLiveQuiz({ id: quiz.id }, closingCtx),
    ])
    expect(
      await prisma.participant.findUniqueOrThrow({
        where: { id: participantId },
        select: { xp: true },
      })
    ).toEqual({ xp: xpAfterFirst + 5 })
    const published = await prisma.participation.findMany({
      where: { courseId, participantId: { in: rankedIds } },
      select: {
        courseLeaderboard: { select: { score: true } },
        timelineEntries: {
          where: { type: 'DAILY' },
          select: { collectedPoints: true, collectedXp: true },
        },
        participant: { select: { xp: true } },
      },
    })
    expect(published).toHaveLength(rankedIds.length)
    for (const member of published) {
      expect(member.courseLeaderboard).not.toBeNull()
      expect(member.timelineEntries).toEqual([
        {
          collectedPoints: member.courseLeaderboard!.score,
          collectedXp: member.participant.xp,
        },
      ])
    }
    expect(
      await prisma.participantAchievementInstance.findMany({
        where: { participantId: { in: [participantId, ...rankedIds] } },
        select: {
          participantId: true,
          achievementId: true,
          achievedCount: true,
        },
        orderBy: { achievementId: 'asc' },
      })
    ).toEqual(
      rankedIds.map((id, index) => ({
        participantId: id,
        achievementId: 5 + index,
        achievedCount: 1,
      }))
    )
    expect(
      (await joinCourseLeaderboard({ courseId }, ctx))?.lbEntry.score
    ).toBe(165 + 2 * points)
    await leaveCourseLeaderboard({ courseId }, ctx)
    await prisma.leaderboardEntry.delete({ where: { id: courseEntry.id } })
    await prisma.questionResponse.updateMany({
      where: { participantId, elementInstanceId: instance.id },
      data: { lastAwardedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) },
    })
    await Promise.all([respond(), joinCourseLeaderboard({ courseId }, ctx)])
    expect(
      (await joinCourseLeaderboard({ courseId }, ctx))?.lbEntry.score
    ).toBe(points)
    expect(
      await prisma.awardEntry.count({ where: { participantId, courseId } })
    ).toBe(0)
    expect(
      await prisma.participantAchievementInstance.count({
        where: { participantId },
      })
    ).toBe(0)

    await leaveCourseLeaderboard({ courseId }, ctx)
    expect((await groupState()).averageMemberScore).toBeGreaterThan(0)
    await expect(
      deleteParticipantAccount({
        ...ctx,
        res: { cookie: vi.fn() } as unknown as ContextWithUser['res'],
      })
    ).resolves.toBe(true)
    expect(
      await prisma.leaderboardEntry.count({ where: { participantId } })
    ).toBe(0)
    expect(await groupState()).toMatchObject({
      averageMemberScore: 0,
      groupActivityScore: 20,
    })
  }, 60000)

  it('refreshes eligible groups in bounded transactions and invalidates only changed groups', async () => {
    await requireDisposableDatabase(prisma)
    const owner = randomUUID()
    const ongoing = randomUUID()
    const ended = randomUUID()
    const groups = Array.from({ length: 101 }, () => randomUUID())
    const expiredGroup = randomUUID()
    const unchanged = randomUUID()
    const emitter = new EventEmitter()
    const invalidated: string[] = []
    emitter.on('invalidate', ({ id }) => invalidated.push(id))
    const scoped = prisma.$extends({
      query: {
        participantGroup: {
          async findMany({ args, query }) {
            return query({
              ...args,
              where: {
                AND: [args.where ?? {}, { courseId: { in: [ongoing, ended] } }],
              },
            })
          },
        },
      },
    })
    let transactions = 0
    let inFlight = 0
    let peak = 0
    const transaction = scoped.$transaction.bind(scoped)
    const db = {
      participantGroup: scoped.participantGroup,
      async $transaction(work: Parameters<typeof transaction>[0]) {
        transactions++
        peak = Math.max(peak, ++inFlight)
        try {
          return await transaction(work)
        } finally {
          inFlight--
        }
      },
    }
    const logger = { info: vi.fn(), error: vi.fn() }
    vi.stubEnv('HEARTBEAT_DAILY_GROUP_SCORES', undefined)
    try {
      await prisma.user.create({
        data: {
          id: owner,
          shortname: owner,
          email: `${owner}@example.invalid`,
        },
      })
      await prisma.course.createMany({
        data: [ongoing, ended].map((id) => ({
          id,
          ownerId: owner,
          name: 'Group refresh',
          displayName: 'Group refresh',
          authType: 'SSO' as const,
          startDate: new Date(Date.now() - 86400000),
          endDate: new Date(
            Date.now() + (id === ongoing ? 86400000 : -3600000)
          ),
          groupDeadlineDate: new Date(),
        })),
      })
      await prisma.participantGroup.createMany({
        data: [...groups, expiredGroup, unchanged].map((id, code) => ({
          id,
          code,
          name: 'Synthetic group',
          courseId: id === expiredGroup ? ended : ongoing,
          averageMemberScore: id === unchanged ? 0 : 20,
        })),
      })
      const success = await handleUpdateGroupAverageScores(
        {},
        { prisma: db, emitter } as unknown as Parameters<
          typeof handleUpdateGroupAverageScores
        >[1],
        { logger } as unknown as Parameters<
          typeof handleUpdateGroupAverageScores
        >[2]
      )
      expect(success).toBe(true)
      expect(peak).toBe(1)
      expect(transactions).toBeGreaterThan(1)
      expect(transactions).toBeLessThan(groups.length)
      expect(invalidated.sort()).toEqual(groups.sort())
      expect(
        await prisma.participantGroup.count({
          where: { courseId: ongoing, averageMemberScore: { not: 0 } },
        })
      ).toBe(0)
      expect(
        await prisma.participantGroup.findUniqueOrThrow({
          where: { id: expiredGroup },
        })
      ).toMatchObject({ averageMemberScore: 20 })
    } finally {
      vi.unstubAllEnvs()
      await prisma.user.deleteMany({ where: { id: owner } })
    }
  })
})
