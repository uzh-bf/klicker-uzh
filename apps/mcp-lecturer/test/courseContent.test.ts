import { describe, expect, it, vi } from 'vitest'
import { LecturerMcpAuthorizationError } from '../src/authorization.js'
import {
  type CourseContentPrisma,
  createCourseContentService,
} from '../src/courseContent.js'

const session = {
  bearerToken: 'test-token',
  scopes: ['manage:read' as const],
  userId: 'lecturer-a',
}
const COURSE_ID = '11111111-1111-4111-8111-111111111111'
const PRACTICE_QUIZ_ID = '22222222-2222-4222-8222-222222222222'
const LIVE_QUIZ_ID = '33333333-3333-4333-8333-333333333333'

const permissions = [{ permissionLevel: 'READ', userId: session.userId }]

function activity(id: string, createdAt: string) {
  return {
    availableFrom: null,
    courseId: COURSE_ID,
    createdAt: new Date(createdAt),
    description: null,
    displayName: `Activity ${id}`,
    finishedAt: null,
    id,
    name: `Activity ${id}`,
    permissions,
    startedAt: null,
    status: 'PUBLISHED',
    updatedAt: new Date(createdAt),
  }
}

const question = {
  basePoints: true,
  content: 'What is a mean?',
  explanation: null,
  name: 'Mean',
  options: { choices: [{ correct: true, value: 'An average' }] },
  pointsMultiplier: 1,
}

function instance(
  copiedVersion: number,
  element: Record<string, unknown> = {},
  copy: Record<string, unknown> = {}
) {
  return {
    element: {
      ...question,
      isDeleted: false,
      permissions,
      type: 'SC',
      version: 1,
      ...element,
    },
    elementBlock: null,
    elementData: { ...question, id: `7-v${copiedVersion}`, ...copy },
    elementId: 7,
    elementStack: { order: 0, practiceQuizId: PRACTICE_QUIZ_ID },
    elementType: 'SC',
  }
}

function makeService(
  rows: {
    course?: unknown
    instances?: unknown[]
    liveQuizzes?: unknown[]
    practiceQuizzes?: unknown[]
  } = {}
) {
  const findMany = (result: unknown[] = []) => ({
    findMany: vi.fn().mockResolvedValue(result),
  })
  const prisma = {
    course: { findFirst: vi.fn().mockResolvedValue(rows.course ?? null) },
    elementInstance: findMany(rows.instances),
    groupActivity: findMany(),
    liveQuiz: findMany(rows.liveQuizzes),
    microLearning: findMany(),
    practiceQuiz: findMany(rows.practiceQuizzes),
  }
  return {
    prisma,
    service: createCourseContentService(
      prisma as unknown as CourseContentPrisma
    ),
  }
}

const getPracticeQuiz = {
  activityId: PRACTICE_QUIZ_ID,
  activityType: 'PRACTICE_QUIZ',
}

describe('lecturer MCP course content', () => {
  it('lists the newest activities first and counts outdated copies', async () => {
    const { prisma, service } = makeService({
      course: { permissions },
      instances: [instance(1), instance(1, { version: 2 })],
      liveQuizzes: [activity(LIVE_QUIZ_ID, '2026-02-01')],
      practiceQuizzes: [activity(PRACTICE_QUIZ_ID, '2026-03-01')],
    })

    const all = await service.listCourseActivities(
      { courseId: COURSE_ID },
      session
    )
    expect(all).toMatchObject({
      activities: [
        { id: PRACTICE_QUIZ_ID, outdatedQuestionCount: 1, questionCount: 2 },
        { id: LIVE_QUIZ_ID, outdatedQuestionCount: 0, questionCount: 0 },
      ],
      hasMore: false,
      totalCount: 2,
    })
    expect(prisma.practiceQuiz.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          courseId: COURSE_ID,
          isDeleted: false,
          permissions: { some: { userId: session.userId } },
        },
      })
    )

    const firstPage = await service.listCourseActivities(
      { courseId: COURSE_ID, limit: 1 },
      session
    )
    expect(firstPage).toMatchObject({
      activities: [{ id: PRACTICE_QUIZ_ID }],
      hasMore: true,
      totalCount: 2,
    })
  })

  it('refuses a course the lecturer cannot read before loading activities', async () => {
    const { prisma, service } = makeService({
      practiceQuizzes: [activity(PRACTICE_QUIZ_ID, '2026-03-01')],
    })

    await expect(
      service.listCourseActivities({ courseId: COURSE_ID }, session)
    ).rejects.toBeInstanceOf(LecturerMcpAuthorizationError)
    expect(prisma.practiceQuiz.findMany).not.toHaveBeenCalled()
  })

  it('refuses an activity the lecturer cannot read', async () => {
    const { prisma, service } = makeService()

    await expect(
      service.getActivity(getPracticeQuiz, session)
    ).rejects.toBeInstanceOf(LecturerMcpAuthorizationError)
    expect(prisma.elementInstance.findMany).not.toHaveBeenCalled()
  })

  it('says which fields of an outdated copy differ from the question pool', async () => {
    const { service } = makeService({
      instances: [
        instance(1),
        instance(1, {
          content: 'What is a median?',
          options: { choices: [] },
          version: 2,
        }),
        instance(1, { isDeleted: true, version: 2 }),
      ],
      practiceQuizzes: [activity(PRACTICE_QUIZ_ID, '2026-03-01')],
    })

    const { questions } = await service.getActivity(getPracticeQuiz, session)
    expect(questions).toMatchObject([
      { changedFields: null, copyState: 'UP_TO_DATE', position: 1 },
      {
        changedFields: ['content', 'options'],
        contentSnippet: 'What is a mean?',
        copyState: 'OUTDATED',
        position: 2,
      },
      { changedFields: null, copyState: 'QUESTION_DELETED', position: 3 },
    ])

    const differing = await service.getActivity(
      { ...getPracticeQuiz, limit: 1, onlyDiffering: true },
      session
    )
    expect(differing).toMatchObject({
      activity: { questionCount: 3 },
      hasMore: true,
      matchingCount: 2,
      questions: [{ position: 2 }],
    })
  })

  it('does not describe a pool question the lecturer cannot read', async () => {
    const { service } = makeService({
      instances: [
        instance(1, { content: 'Changed', permissions: [], version: 2 }),
      ],
      practiceQuizzes: [activity(PRACTICE_QUIZ_ID, '2026-03-01')],
    })

    const { questions } = await service.getActivity(getPracticeQuiz, session)
    expect(questions).toMatchObject([
      { changedFields: null, copyState: 'OUTDATED' },
    ])
    expect(JSON.stringify(questions)).not.toContain('Changed')
  })

  it('does not compare options that hold a copied answer collection', async () => {
    const { service } = makeService({
      instances: [
        instance(
          1,
          { name: 'Average', type: 'SELECTION', version: 2 },
          { options: { answerCollection: { entries: [] } } }
        ),
      ],
      practiceQuizzes: [activity(PRACTICE_QUIZ_ID, '2026-03-01')],
    })

    const { questions } = await service.getActivity(getPracticeQuiz, session)
    expect(questions).toMatchObject([{ changedFields: ['name'] }])
  })
})
