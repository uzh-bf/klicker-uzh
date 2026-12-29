import { randomUUID } from 'node:crypto'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import * as DB from '@klicker-uzh/prisma/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Context, ContextWithUser } from '../src/lib/context.js'
import {
  activateLiveQuizBlock,
  getRunningLiveQuiz,
} from '../src/services/liveQuizzes.js'

const QUESTION = 'Synthetic question that only participants may read'

describe('access to the questions of a live quiz', () => {
  const owners: string[] = []
  const participants: string[] = []

  beforeAll(async () => {
    await requireDisposableDatabase(prisma)
    process.env.APP_SECRET ??= 'synthetic-secret'
    process.env.APP_ORIGIN_ASSESSMENT_API ??= 'http://127.0.0.1:3000'
  })

  afterEach(async () => {
    const ownerId = { in: owners.splice(0) }
    await prisma.liveQuiz.deleteMany({ where: { ownerId } })
    await prisma.element.deleteMany({ where: { ownerId } })
    await prisma.course.deleteMany({ where: { ownerId } })
    await prisma.participant.deleteMany({
      where: { id: { in: participants.splice(0) } },
    })
    await prisma.user.deleteMany({ where: { id: ownerId } })
  })

  async function createParticipant(courseId?: string) {
    const { id } = await prisma.participant.create({
      data: {
        username: `synthetic-${randomUUID()}`,
        password: '',
        ...(courseId ? { participations: { create: { courseId } } } : {}),
      },
    })
    participants.push(id)
    return id
  }

  // a running quiz with one block that is not opened yet
  async function createFixture({ isAssessmentEnabled = true } = {}) {
    const pinCode = randomUUID()
    const ownerId = randomUUID()
    owners.push(ownerId)
    await prisma.user.create({
      data: {
        id: ownerId,
        email: `${ownerId}@example.org`,
        shortname: `content-${ownerId.slice(0, 8)}`,
      },
    })
    const course = await prisma.course.create({
      data: {
        ownerId,
        name: 'Synthetic course',
        displayName: 'Synthetic course',
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T23:59:59.000Z'),
        groupDeadlineDate: new Date('2026-06-30T23:59:59.000Z'),
        authType: DB.CourseAuthType.SSO,
        isAssessmentEnabled,
      },
    })
    const options = {
      hasSampleSolution: false,
      hasAnswerFeedbacks: false,
      displayMode: 'LIST' as const,
      choices: [0, 1].map((ix) => ({ ix, value: `Synthetic choice ${ix}` })),
    }
    const element = await prisma.element.create({
      data: {
        ownerId,
        name: 'Synthetic element',
        content: QUESTION,
        type: DB.ElementType.SC,
        options,
      },
    })
    const results = { choices: { '0': 0, '1': 0 }, total: 0 }
    const quiz = await prisma.liveQuiz.create({
      data: {
        ownerId,
        courseId: course.id,
        name: 'Synthetic quiz',
        displayName: 'Synthetic quiz',
        status: DB.PublicationStatus.PUBLISHED,
        isAssessmentEnabled,
        pinCode,
        blocks: {
          create: {
            order: 0,
            elements: {
              create: {
                ownerId,
                type: DB.ElementInstanceType.LIVE_QUIZ,
                elementId: element.id,
                elementType: DB.ElementType.SC,
                order: 0,
                options: { basePoints: false, pointsMultiplier: 1 },
                elementData: {
                  id: `${element.id}-v1`,
                  elementId: element.id,
                  type: DB.ElementType.SC,
                  name: element.name,
                  content: element.content,
                  basePoints: false,
                  pointsMultiplier: 1,
                  options,
                } as never,
                results,
                anonymousResults: results,
              },
            },
          },
        },
      },
      include: { blocks: true },
    })

    const publish = vi.fn()
    const pipeline = { hmset: vi.fn(), hset: vi.fn(), exec: vi.fn() }
    const redis = { pipeline: () => pipeline }
    const open = () =>
      activateLiveQuizBlock({ quizId: quiz.id, blockId: quiz.blocks[0]!.id }, {
        prisma,
        redisExec: redis,
        redisAssessmentExec: redis,
        pubSub: { publish },
        emitter: { emit: vi.fn() },
        log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        user: { sub: ownerId, role: DB.UserRole.USER },
      } as unknown as ContextWithUser)
    const load = (participantId?: string) =>
      getRunningLiveQuiz({ id: quiz.id }, {
        prisma,
        req: { cookies: { [`live-quiz-pin-${quiz.id}`]: pinCode } },
        user: participantId && {
          sub: participantId,
          role: DB.UserRole.PARTICIPANT,
          scope: DB.UserLoginScope.EDUID,
        },
      } as unknown as Context)

    return { courseId: course.id, quizId: quiz.id, publish, open, load }
  }

  it('announces an opened assessment block without its questions', async () => {
    const { quizId, courseId, publish, open, load } = await createFixture()
    const member = await createParticipant(courseId)
    const outsider = await createParticipant()

    await open()

    expect(publish.mock.calls).toEqual([
      ['assessmentLiveQuizBlockChanged', { id: quizId }],
    ])
    const [instance] = (await load(member)).activeBlock.elements
    expect(instance.elementData.content).toBe(QUESTION)
    expect(instance.correlationKey).toEqual(expect.any(String))
    await expect(load(outsider)).rejects.toThrow(
      'MISSING_ASSESSMENT_COURSE_PARTICIPATION'
    )
    await expect(load()).rejects.toThrow('UNAUTHORIZED_ASSESSMENT')
  })

  it('still sends the questions of a regular live quiz to the open pages', async () => {
    const { publish, open } = await createFixture({
      isAssessmentEnabled: false,
    })

    await open()

    expect(publish).toHaveBeenCalledWith(
      'runningLiveQuizUpdated',
      expect.objectContaining({
        activeBlock: expect.objectContaining({
          elements: [
            expect.objectContaining({
              elementData: expect.objectContaining({ content: QUESTION }),
            }),
          ],
        }),
      })
    )
  })

  it.each([
    true,
    false,
  ])('withholds the questions of a block that is not open yet (assessment: %s)', async (isAssessmentEnabled) => {
    const { courseId, load } = await createFixture({ isAssessmentEnabled })

    const quiz = await load(await createParticipant(courseId))

    expect(quiz.blocks).toHaveLength(1)
    expect(JSON.stringify(quiz)).not.toContain(QUESTION)
  })
})
