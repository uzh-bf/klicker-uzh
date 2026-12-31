import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import { UserRole } from '@klicker-uzh/prisma/client'
import { FlashcardCorrectness } from '@klicker-uzh/types'
import {
  getInitialInstanceResults,
  processElementData,
} from '@klicker-uzh/util'
import { afterAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { ContextWithUser } from '../src/lib/context.js'
import { refreshParticipantGroupScores } from '../src/lib/groupScores.js'
import { deleteParticipantAccount } from '../src/services/accounts.js'
import {
  getStudentCourseLeaderboard,
  joinCourseLeaderboard,
  leaveCourseLeaderboard,
} from '../src/services/courses.js'
import {
  finalizeGroupActivityGrading,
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
import {
  respondToElementStack,
  respondToQuestion,
} from '../src/services/stacks.js'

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

// Simulate a second worker attempting to acquire the same group rows.
async function availableGroups(ids: string[]) {
  return prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "ParticipantGroup"
    WHERE "id" = ANY(${ids}::uuid[]) ORDER BY "id" FOR UPDATE SKIP LOCKED
  `
}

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
    const practice = await prisma.practiceQuiz.create({
      data: {
        ownerId,
        courseId,
        name: 'Practice',
        displayName: 'Practice',
        stacks: { create: { courseId, order: 0, type: 'PRACTICE_QUIZ' } },
      },
      include: { stacks: true },
    })
    const stackId = practice.stacks[0]!.id
    const instance = await prisma.elementInstance.create({
      data: {
        ownerId,
        elementStackId: stackId,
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
          stackId,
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
          stackId,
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
    const other = await prisma.course.create({
      data: {
        name: 'Second course',
        displayName: 'Second course',
        ownerId,
        authType: 'SSO',
        startDate: new Date(),
        endDate: new Date(),
        groupDeadlineDate: new Date(),
        participations: { create: { participantId } },
      },
    })
    const submission = {
      stackId,
      courseId,
      stackAnswerTime: 1000,
      responses: [
        {
          type: 'SC' as const,
          instanceId: instance.id,
          choicesResponse: [{ ix: 0, selected: true }],
        },
      ],
    }
    const [accepted, rejected] = await Promise.all([
      respondToElementStack(submission, ctx),
      respondToElementStack({ ...submission, courseId: other.id }, ctx),
    ])
    expect(rejected).toBeNull()
    expect(accepted?.evaluations[0]?.pointsAwarded).toBe(points)
    expect(
      await prisma.leaderboardEntry.count({ where: { courseId: other.id } })
    ).toBe(0)
    expect(
      await prisma.questionResponseDetail.count({
        where: { participantId, elementInstanceId: instance.id },
      })
    ).toBe(3)
    await expect(
      respondToElementStack(
        {
          ...submission,
          stackId: -1,
        },
        ctx
      )
    ).resolves.toBeNull()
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
    const solo = await prisma.participantGroup.create({
      data: {
        courseId: other.id,
        code: 1,
        name: 'Solo',
        participants: { connect: { id: participantId } },
      },
    })
    const deleting = prisma.$extends({
      query: {
        participantGroup: {
          async deleteMany({ args, query }) {
            expect(await availableGroups([group.id, solo.id])).toEqual([])
            return query(args)
          },
        },
      },
    })
    const cookie = vi.fn()
    invalidations.mockClear()
    vi.stubEnv('KLICKER_COOKIE_NAMESPACE', 'points-test')
    try {
      await expect(
        deleteParticipantAccount({
          ...ctx,
          prisma: deleting as typeof prisma,
          res: { cookie } as unknown as ContextWithUser['res'],
        })
      ).resolves.toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
    expect(cookie).toHaveBeenCalledExactlyOnceWith(
      'klicker-points-test.participant_token',
      expect.any(String),
      expect.objectContaining({ maxAge: 0, path: '/' })
    )
    for (const id of [group.id, solo.id]) {
      expect(invalidations).toHaveBeenCalledWith('invalidate', {
        typename: 'ParticipantGroup',
        id,
      })
    }
    expect(
      await prisma.leaderboardEntry.count({ where: { participantId } })
    ).toBe(0)
    expect(await groupState()).toMatchObject({
      averageMemberScore: 0,
      groupActivityScore: 20,
    })
    expect(
      await prisma.participantGroup.findUnique({ where: { id: solo.id } })
    ).toBeNull()
  }, 60000)

  describe('stack submissions', () => {
    async function seedScoringStack(
      type: 'PRACTICE_QUIZ' | 'MICROLEARNING',
      {
        elements = ['FREE_TEXT'],
        anonymousAnswers = 0,
      }: {
        elements?: ('FREE_TEXT' | 'FLASHCARD' | 'CONTENT')[]
        anonymousAnswers?: number
      } = {}
    ) {
      await requireDisposableDatabase(prisma)
      const ownerId = randomUUID()
      const participantId = randomUUID()
      const courseId = randomUUID()
      const now = new Date()
      const options = {
        hasSampleSolution: true,
        solutions: ['correct'],
        restrictions: { maxLength: 20 },
      }
      onTestFinished(async () => {
        await prisma.course.deleteMany({ where: { id: courseId } })
        await prisma.participant.deleteMany({ where: { id: participantId } })
        await prisma.achievement.deleteMany({ where: { icon: ownerId } })
        await prisma.user.deleteMany({ where: { id: ownerId } })
      })

      await prisma.user.create({
        data: {
          id: ownerId,
          email: ownerId + '@example.invalid',
          shortname: ownerId,
        },
      })
      await prisma.participant.create({
        data: {
          id: participantId,
          username: participantId,
          password: 'unused',
          xp: 0,
        },
      })
      await prisma.course.create({
        data: {
          id: courseId,
          name: 'Concurrent awards',
          displayName: 'Concurrent awards',
          ownerId,
          authType: 'SSO',
          startDate: now,
          endDate: new Date(Date.now() + 86400000),
          groupDeadlineDate: now,
          participations: { create: { participantId } },
        },
      })
      const parent = {
        ownerId,
        courseId,
        name: 'Open question',
        displayName: 'Open question',
      }
      const { id: stackId } = await prisma.elementStack.create({
        data: {
          type,
          order: 0,
          ...(type === 'PRACTICE_QUIZ'
            ? { practiceQuiz: { create: parent } }
            : {
                microLearning: {
                  create: {
                    ...parent,
                    scheduledStartAt: now,
                    scheduledEndAt: new Date(Date.now() + 86400000),
                  },
                },
              }),
        },
      })
      const instances = await Promise.all(
        elements.map(async (elementType, order) => {
          const element = await prisma.element.create({
            data: {
              ownerId,
              name: elementType,
              content: 'Answer',
              type: elementType,
              options: elementType === 'FREE_TEXT' ? options : {},
            },
          })
          const elementData = processElementData(element)
          const results = getInitialInstanceResults(elementData)
          return prisma.elementInstance.create({
            data: {
              ownerId,
              elementId: element.id,
              elementStackId: stackId,
              order,
              type,
              elementType,
              options: { pointsMultiplier: 2 },
              elementData,
              results,
              anonymousResults:
                anonymousAnswers === 0
                  ? results
                  : {
                      total: anonymousAnswers,
                      responses: Object.fromEntries(
                        Array.from({ length: anonymousAnswers }, (_, i) => [
                          i,
                          { value: 'answer ' + i, count: 1 },
                        ])
                      ),
                    },
              instanceStatistics: { create: {} },
            },
          })
        })
      )
      const student = { ...ctx, user: { ...ctx.user, sub: participantId } }
      return { ownerId, courseId, participantId, stackId, instances, student }
    }

    async function seedGradingActivity({
      passed = false,
      ownerId,
      courseId,
      participantId,
    }: {
      passed?: boolean
      ownerId: string
      courseId: string
      participantId: string
    }) {
      const ids = [randomUUID(), randomUUID()].sort().reverse()
      const now = new Date()
      await prisma.achievement.createMany({
        data: [
          { id: 8, icon: ownerId, type: 'PARTICIPANT' },
          { id: 9, icon: ownerId, type: 'PARTICIPANT' },
        ],
        skipDuplicates: true,
      })
      const activity = await prisma.groupActivity.create({
        data: {
          ownerId,
          courseId,
          name: 'Groups',
          displayName: 'Groups',
          scheduledStartAt: now,
          scheduledEndAt: now,
          activityInstances: {
            create: ids.map((id, code) => ({
              group: {
                create: {
                  id,
                  courseId,
                  code,
                  name: 'Group',
                  participants:
                    code === 0 ? { connect: { id: participantId } } : undefined,
                },
              },
              decisions: [],
              results: { passed, points: 1, grading: [] },
            })),
          },
        },
      })
      return { ids, activity }
    }

    it.each([
      { type: 'PRACTICE_QUIZ', correct: true },
      { type: 'MICROLEARNING', correct: true },
      { type: 'PRACTICE_QUIZ', correct: false },
      { type: 'MICROLEARNING', correct: false },
    ] as const)('lets group grading create the first daily timeline during a $type answer (correct=$correct)', async ({
      type,
      correct,
    }) => {
      const size = 500
      const { ownerId, courseId, participantId, stackId, instances, student } =
        await seedScoringStack(type, { anonymousAnswers: size })
      const instance = instances[0]!
      const { ids, activity } = await seedGradingActivity({
        ownerId,
        courseId,
        participantId,
      })
      const grading = prisma.$extends({
        query: {
          participantGroup: {
            async update({ args, query }) {
              expect(await availableGroups(ids)).toEqual([])
              return query(args)
            },
          },
        },
      })
      const grade = () =>
        finalizeGroupActivityGrading(
          { id: activity.id },
          { ...ctx, prisma: grading as typeof prisma }
        )
      // An incorrect answer awards no XP. In that case, interleave after the
      // first private balance has been inserted but before timeline creation.
      const concurrent = prisma.$extends({
        query: {
          participant: {
            async update({ args, query }) {
              if (correct) await grade()
              return query(args)
            },
          },
          timelineEntry: {
            async upsert({ args, query }) {
              if (!correct) await grade()
              return query(args)
            },
          },
        },
      })
      const points = correct ? 20 : 0
      const xp = correct ? 10 : 0
      const response = {
        type: 'FREE_TEXT' as const,
        instanceId: instance.id,
        freeTextResponse: correct ? 'Correct' : 'Other',
      }
      const input = {
        stackId,
        courseId,
        stackAnswerTime: 1000,
        responses: [response],
      }
      const preview = await respondToElementStack(
        { ...input, isOwner: true },
        student
      )
      expect(preview?.score).toBe(points)
      await expect(
        respondToElementStack(
          {
            ...input,
            responses: [response, { ...response, instanceId: -1 }],
          },
          student
        )
      ).resolves.toBeNull()
      await respondToElementStack(
        {
          ...input,
          responses: [{ ...response, freeTextResponse: 'x'.repeat(21) }],
        },
        student
      )
      expect(
        await prisma.questionResponse.count({
          where: { elementInstanceId: instance.id },
        })
      ).toBe(0)
      const answer = await respondToElementStack(input, {
        ...student,
        prisma: concurrent as typeof prisma,
      })
      expect(answer?.evaluations[0]).toMatchObject({
        numAnswers: size + 1,
        pointsAwarded: points,
        xpAwarded: xp,
      })
      expect(
        await prisma.participation.findUniqueOrThrow({
          where: { courseId_participantId: { courseId, participantId } },
          select: {
            isActive: true,
            courseLeaderboard: { select: { score: true } },
          },
        })
      ).toEqual({ isActive: false, courseLeaderboard: { score: points } })
      if (type === 'MICROLEARNING') {
        await expect(respondToElementStack(input, student)).resolves.toBeNull()
      }
      expect(
        await prisma.participant.findUniqueOrThrow({
          where: { id: participantId },
        })
      ).toMatchObject({ xp: 250 + xp })
      expect(
        await prisma.timelineEntry.findMany({
          where: { courseId },
          select: { collectedPoints: true, collectedXp: true },
        })
      ).toEqual([{ collectedPoints: points, collectedXp: 250 + xp }])
      expect(
        await prisma.participantGroup.count({
          where: { courseId, groupActivityScore: 1 },
        })
      ).toBe(2)
    }, 15000)

    it.each([
      'roster',
      'result',
    ])('rolls back stale grading after a %s change', async (change) => {
      const fixture = await seedScoringStack('PRACTICE_QUIZ')
      const { activity, ids } = await seedGradingActivity({
        ...fixture,
        passed: true,
      })
      const groupId = ids[0]!
      const competing = prisma.$extends({
        query: {
          groupActivity: {
            async findUnique({ args, query }) {
              const snapshot = await query(args)
              if (change === 'roster') {
                await prisma.participantGroup.update({
                  where: { id: groupId },
                  data: {
                    participants: { disconnect: { id: fixture.participantId } },
                  },
                })
              } else {
                await prisma.groupActivityInstance.update({
                  where: {
                    groupActivityId_groupId: {
                      groupActivityId: activity.id,
                      groupId,
                    },
                  },
                  data: { results: { passed: false, points: 0, grading: [] } },
                })
              }
              return snapshot
            },
          },
        },
      })
      await expect(
        finalizeGroupActivityGrading(
          { id: activity.id },
          {
            ...ctx,
            prisma: competing as typeof prisma,
          }
        )
      ).resolves.toBeNull()
      expect(
        await prisma.groupActivityInstance.count({
          where: {
            groupActivityId: activity.id,
            resultsComputedAt: { not: null },
          },
        })
      ).toBe(0)
      expect(
        await prisma.participant.findUniqueOrThrow({
          where: { id: fixture.participantId },
          select: { xp: true },
        })
      ).toEqual({ xp: 0 })
    })

    it('lets the last member leave while grading and rejects the stale awards', async () => {
      const fixture = await seedScoringStack('PRACTICE_QUIZ')
      const { activity, ids } = await seedGradingActivity({
        ...fixture,
        passed: true,
      })
      const groupId = ids[0]!
      let beginGrading!: () => void
      let continueLeaving!: () => void
      const leaving = new Promise<void>((resolve) => {
        beginGrading = resolve
      })
      const grading = new Promise<void>((resolve) => {
        continueLeaving = resolve
      })

      // Pause the real leave immediately before deleting the locked group.
      // Grading reads the original membership, then reaches its first lock.
      const removing = prisma.$extends({
        query: {
          participantGroup: {
            async delete({ args, query }) {
              beginGrading()
              await grading
              return query(args)
            },
          },
        },
      })
      const awarding = prisma.$extends({
        query: {
          async $queryRaw({ args, query }) {
            continueLeaving()
            return query(args)
          },
        },
      })
      const [left, finalized] = await Promise.all([
        leaveParticipantGroup(
          { courseId: fixture.courseId, groupId },
          {
            ...fixture.student,
            prisma: removing as typeof prisma,
          }
        ),
        leaving.then(() =>
          finalizeGroupActivityGrading(
            { id: activity.id },
            { ...ctx, prisma: awarding as typeof prisma }
          )
        ),
      ])
      expect(left?.id).toBe(groupId)
      expect(finalized).toBeNull()
      expect(
        await prisma.groupActivity.findUniqueOrThrow({
          where: { id: activity.id },
          select: { status: true },
        })
      ).toEqual({ status: activity.status })
      expect(
        await prisma.timelineEntry.count({
          where: { courseId: fixture.courseId },
        })
      ).toBe(0)
      await expect(
        finalizeGroupActivityGrading({ id: activity.id }, ctx)
      ).resolves.toMatchObject({ status: 'GRADED' })
    }, 15000)

    it.each([
      null,
      75,
    ])('retains a passing group award with an initial private balance of %s', async (initialScore) => {
      const fixture = await seedScoringStack('PRACTICE_QUIZ')
      const { courseId, participantId, student } = fixture
      const { activity } = await seedGradingActivity({
        ...fixture,
        passed: true,
      })
      if (initialScore !== null) {
        await prisma.leaderboardEntry.create({
          data: {
            type: 'COURSE',
            participantId,
            courseId,
            score: initialScore,
          },
        })
      }

      const failing = prisma.$extends({
        query: {
          timelineEntry: {
            async upsert() {
              throw new Error('Synthetic group award failure')
            },
          },
        },
      })
      await expect(
        finalizeGroupActivityGrading(
          { id: activity.id },
          { ...ctx, prisma: failing as typeof prisma }
        )
      ).rejects.toThrow('Synthetic group award failure')
      expect(
        await prisma.groupActivity.findUniqueOrThrow({
          where: { id: activity.id },
          select: { status: true },
        })
      ).toEqual({ status: activity.status })

      const results = await Promise.all([
        finalizeGroupActivityGrading({ id: activity.id }, ctx),
        finalizeGroupActivityGrading({ id: activity.id }, ctx),
      ])
      expect(results.map((result) => result?.status)).toEqual([
        'GRADED',
        'GRADED',
      ])
      const score = (initialScore ?? 0) + 500
      expect(
        await prisma.participation.findUniqueOrThrow({
          where: { courseId_participantId: { courseId, participantId } },
          select: {
            isActive: true,
            courseLeaderboard: { select: { score: true } },
            participant: { select: { xp: true } },
          },
        })
      ).toEqual({
        isActive: false,
        courseLeaderboard: { score },
        participant: { xp: 1250 },
      })
      expect(
        await prisma.timelineEntry.findMany({
          where: { courseId },
          select: { collectedPoints: true, collectedXp: true },
        })
      ).toEqual([{ collectedPoints: 500, collectedXp: 1250 }])
      const published = await joinCourseLeaderboard({ courseId }, student)
      expect(published?.lbEntry.score).toBe(score)
    })

    it('preserves both awards when group grading overlaps a wrong then correct microlearning answer', async () => {
      const fixture = await seedScoringStack('MICROLEARNING', {
        elements: ['FREE_TEXT', 'FREE_TEXT'],
      })
      const { courseId, participantId, stackId, instances, student } = fixture
      const { activity } = await seedGradingActivity(fixture)

      // Start grading after the first answer has written its zero-point
      // timeline. Continue the stack as grading starts to update the same XP.
      let startGrading!: () => void
      let resumeStack!: () => void
      const timelineWritten = new Promise<void>((resolve) => {
        startGrading = resolve
      })
      const gradingStarted = new Promise<void>((resolve) => {
        resumeStack = resolve
      })
      const submission = prisma.$extends({
        query: {
          timelineEntry: {
            async upsert({ args, query }) {
              const row = await query(args)
              startGrading()
              await gradingStarted
              return row
            },
          },
        },
      })
      const grading = prisma.$extends({
        query: {
          participant: {
            async update({ args, query }) {
              resumeStack()
              return query(args)
            },
          },
        },
      })
      const responses = instances
        .sort((a, b) => a.id - b.id)
        .map(({ id }, index) => ({
          instanceId: id,
          type: 'FREE_TEXT' as const,
          freeTextResponse: index === 0 ? 'other' : 'correct',
        }))
      const [answer, graded] = await Promise.all([
        respondToElementStack(
          { courseId, stackId, stackAnswerTime: 1000, responses },
          { ...student, prisma: submission as typeof prisma }
        ),
        timelineWritten.then(() =>
          finalizeGroupActivityGrading(
            { id: activity.id },
            { ...ctx, prisma: grading as typeof prisma }
          )
        ),
      ])
      expect(answer?.score).toBe(20)
      expect(graded?.status).toBe('GRADED')
      expect(
        await prisma.participant.findUniqueOrThrow({
          where: { id: participantId },
          select: { xp: true },
        })
      ).toEqual({ xp: 260 })
      expect(
        await prisma.timelineEntry.findMany({
          where: { courseId },
          select: { collectedPoints: true, collectedXp: true },
        })
      ).toEqual([{ collectedPoints: 20, collectedXp: 260 }])
    }, 15000)

    async function microLearningAttempt() {
      const { student, instances, courseId, participantId, stackId } =
        await seedScoringStack('MICROLEARNING', {
          elements: ['FREE_TEXT', 'FREE_TEXT'],
        })
      const input = {
        stackId,
        courseId,
        stackAnswerTime: 1000,
        responses: instances.map(({ id }) => ({
          instanceId: id,
          type: 'FREE_TEXT' as const,
          freeTextResponse: 'correct',
        })),
      }
      return { input, student, participantId }
    }

    it('rolls back a failed microlearning attempt and permits a retry', async () => {
      const { input, student, participantId } = await microLearningAttempt()
      await expect(
        respondToElementStack(
          {
            ...input,
            responses: [input.responses[0]!, input.responses[0]!],
          },
          student
        )
      ).resolves.toBeNull()

      // A failure on the second answer must leave the entire attempt retryable.
      let writes = 0
      const failing = prisma.$extends({
        query: {
          questionResponseDetail: {
            async create({ args, query }) {
              if (++writes === 2)
                throw new Error('Synthetic second answer failure')
              return query(args)
            },
          },
        },
      })
      await expect(
        respondToElementStack(input, {
          ...student,
          prisma: failing as typeof prisma,
        })
      ).rejects.toThrow('Synthetic second answer failure')
      expect(
        await prisma.questionResponse.count({ where: { participantId } })
      ).toBe(0)

      const responses = [...input.responses].sort(
        (a, b) => b.instanceId - a.instanceId
      )
      const retry = await respondToElementStack(
        { ...input, responses },
        student
      )
      expect(retry?.score).toBe(40)
      expect(retry?.evaluations.map(({ instanceId }) => instanceId)).toEqual(
        responses.map(({ instanceId }) => instanceId)
      )
    })

    it('rolls back an invalid second microlearning answer before a corrected retry', async () => {
      const { input, student, participantId } = await microLearningAttempt()
      const responses = [...input.responses].sort(
        (a, b) => a.instanceId - b.instanceId
      )
      const rejected = await respondToElementStack(
        {
          ...input,
          responses: [
            responses[0]!,
            { ...responses[1]!, freeTextResponse: 'x'.repeat(21) },
          ],
        },
        student
      )
      expect(
        await prisma.questionResponse.count({ where: { participantId } })
      ).toBe(0)
      expect(rejected).toBeNull()
      expect(
        await prisma.leaderboardEntry.count({ where: { participantId } })
      ).toBe(0)
      expect((await respondToElementStack(input, student))?.score).toBe(40)
    })

    it('accepts only one concurrent microlearning submission per student and stack', async () => {
      const { input, student, participantId } = await microLearningAttempt()
      // Force both requests to observe the same unanswered stack.
      let reads = 0
      let release!: () => void
      const bothRead = new Promise<void>((resolve) => {
        release = resolve
      })
      const client = prisma.$extends({
        query: {
          elementStack: {
            async findUnique({ args, query }) {
              const result = await query(args)
              if (++reads === 2) release()
              await bothRead
              return result
            },
          },
        },
      })
      const concurrent = { ...student, prisma: client as typeof prisma }
      const results = await Promise.all([
        respondToElementStack(input, concurrent),
        respondToElementStack(
          { ...input, responses: [...input.responses].reverse() },
          concurrent
        ),
      ])
      const instances = await prisma.elementInstance.findMany({
        where: { elementStackId: input.stackId },
        include: {
          responses: true,
          instanceStatistics: true,
          _count: { select: { detailResponses: true } },
        },
      })
      expect(results.filter(Boolean)).toHaveLength(1)
      expect(results).toContain(null)
      expect(instances).toHaveLength(2)
      for (const instance of instances) {
        expect(instance.responses).toMatchObject([
          {
            trialsCount: 1,
            totalScore: 20,
            totalPointsAwarded: 20,
            totalXpAwarded: 10,
          },
        ])
        expect(instance._count.detailResponses).toBe(1)
        expect(instance.results.total).toBe(1)
        expect(instance.instanceStatistics).toMatchObject({
          uniqueParticipantCount: 1,
          correctCount: 1,
        })
      }
      expect(
        await prisma.participant.findUniqueOrThrow({
          where: { id: participantId },
          select: { xp: true, leaderboards: { select: { score: true } } },
        })
      ).toEqual({ xp: 20, leaderboards: [{ score: 40 }] })
      expect(
        await prisma.timelineEntry.findMany({
          where: { courseId: input.courseId },
          select: { collectedPoints: true, collectedXp: true },
        })
      ).toEqual([{ collectedPoints: 40, collectedXp: 20 }])
    })

    it('counts flashcard and content responses once per student', async () => {
      const { courseId, stackId, participantId, instances } =
        await seedScoringStack('MICROLEARNING', {
          elements: ['FLASHCARD', 'CONTENT'],
        })
      const peers = Array.from({ length: 5 }, () => randomUUID())
      onTestFinished(async () => {
        await prisma.participant.deleteMany({ where: { id: { in: peers } } })
      })
      await prisma.participant.createMany({
        data: peers.map((id) => ({ id, username: id, password: 'unused' })),
      })
      await prisma.participation.createMany({
        data: peers.map((id) => ({ participantId: id, courseId })),
      })
      const ids = [participantId, ...peers]
      const responses = [
        {
          instanceId: instances[0]!.id,
          type: 'FLASHCARD' as const,
          flashcardResponse: FlashcardCorrectness.CORRECT,
        },
        {
          instanceId: instances[1]!.id,
          type: 'CONTENT' as const,
          contentReponse: true,
        },
      ]
      await Promise.all(
        ids.map(async (sub, i) => {
          const student = { ...ctx, user: { ...ctx.user, sub } }
          const input = {
            stackId,
            courseId,
            stackAnswerTime: 1000,
            responses: i % 2 ? responses : [...responses].reverse(),
          }
          await expect(
            respondToElementStack(input, student)
          ).resolves.toMatchObject({ id: stackId })
          await expect(
            respondToElementStack(input, student)
          ).resolves.toBeNull()
        })
      )
      for (const { id } of instances) {
        const result = await prisma.elementInstance.findUniqueOrThrow({
          where: { id },
          include: {
            _count: { select: { responses: true, detailResponses: true } },
          },
        })
        expect(result.results.total).toBe(ids.length)
        expect(result._count).toEqual({
          responses: ids.length,
          detailResponses: ids.length,
        })
      }
    })
  })

  it('bounds simultaneous stack submissions and releases capacity after errors', async () => {
    const attempts: number[] = []
    let active = 0
    let peak = 0
    const burst = Array.from({ length: 30 }, (_, id) => id)
    const db = {
      elementStack: {
        async findUnique({ where }: { where: { id: number } }) {
          attempts.push(where.id)
          peak = Math.max(peak, ++active)
          await Promise.resolve()
          active--
          if (where.id % 2 === 0) throw new Error('Synthetic read failure')
          return null
        },
      },
    }
    const answers = await Promise.allSettled(
      burst.map((stackId) =>
        respondToElementStack(
          { stackId, courseId, responses: [], stackAnswerTime: 0 },
          { ...ctx, prisma: db as unknown as typeof prisma }
        )
      )
    )
    expect(peak).toBeGreaterThan(1)
    expect(peak).toBeLessThan(10)
    expect(attempts).toEqual(burst)
    expect(answers.map((r) => r.status)).toEqual(
      burst.map((i) => (i % 2 === 0 ? 'rejected' : 'fulfilled'))
    )
  })

  it('drops abandoned and expired waiters before any query and preserves on-time microlearning submissions', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    const started: number[] = []
    let release!: () => void
    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })
    const end = new Date(Date.now() + 10_500)
    const db = {
      elementStack: {
        async findUnique({ where }: { where: { id: number } }) {
          started.push(where.id)
          await blocked
          return { microLearning: { scheduledEndAt: end }, elements: [] }
        },
      },
      participation: { findUnique: async () => null },
    }
    const submit = (stackId: number, res = new EventEmitter()) =>
      respondToElementStack(
        { stackId, courseId, responses: [], stackAnswerTime: 0 },
        {
          ...ctx,
          prisma: db as unknown as typeof prisma,
          res: res as ContextWithUser['res'],
        }
      )
    const running = Array.from({ length: 6 }, (_, i) => submit(i))
    const abandoned = new EventEmitter()
    try {
      const cancelled = submit(6, abandoned)
      const expired = Promise.allSettled(
        Array.from({ length: 1023 }, (_, i) => submit(i + 7))
      )
      await expect(submit(1030)).rejects.toMatchObject({
        extensions: { code: 'STACK_SUBMISSION_BUSY' },
      })
      abandoned.emit('close')
      await expect(cancelled).resolves.toBeNull()
      expect(abandoned.listenerCount('close')).toBe(0)
      vi.advanceTimersByTime(10_000)
      expect(
        (await expired).every(
          (r) =>
            r.status === 'rejected' &&
            r.reason.extensions.code === 'STACK_SUBMISSION_BUSY'
        )
      ).toBe(true)
      const onTime = submit(1031)
      vi.advanceTimersByTime(1000)
      const late = submit(1032)
      release()
      await Promise.all(running)
      await expect(onTime).resolves.toMatchObject({ id: 1031 })
      await expect(late).resolves.toBeNull()
      expect(started).toEqual([0, 1, 2, 3, 4, 5, 1031, 1032])
    } finally {
      release()
      vi.useRealTimers()
    }
  })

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
    let failMiddleBatch = true
    let transactions = 0
    const scoped = prisma.$extends({
      query: {
        participantGroup: {
          async update({ args, query }) {
            const updated = await query(args)
            if (failMiddleBatch && transactions === 2)
              throw new Error('Synthetic batch failure')
            return updated
          },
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
    const heartbeat = vi.fn().mockResolvedValue(new Response())
    vi.stubGlobal('fetch', heartbeat)
    vi.stubEnv(
      'HEARTBEAT_DAILY_GROUP_SCORES',
      'https://example.invalid/heartbeat'
    )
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
      const runSweep = () =>
        handleUpdateGroupAverageScores(
          {},
          { prisma: db, emitter } as unknown as Parameters<
            typeof handleUpdateGroupAverageScores
          >[1],
          { logger } as unknown as Parameters<
            typeof handleUpdateGroupAverageScores
          >[2]
        )
      await expect(runSweep()).rejects.toThrow('Synthetic batch failure')
      expect(heartbeat).not.toHaveBeenCalled()
      const committed = await prisma.participantGroup.findMany({
        where: { id: { in: groups }, averageMemberScore: 0 },
        select: { id: true },
      })
      expect(committed.length).toBeGreaterThan(0)
      expect(committed.length).toBeLessThan(groups.length)
      expect(invalidated.sort()).toEqual(committed.map(({ id }) => id).sort())
      failMiddleBatch = false
      await expect(runSweep()).resolves.toBe(true)
      expect(heartbeat).toHaveBeenCalledTimes(1)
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
      vi.unstubAllGlobals()
      await prisma.user.deleteMany({ where: { id: owner } })
    }
  })
})
