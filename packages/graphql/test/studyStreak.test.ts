import { randomUUID } from 'node:crypto'
import { prisma } from '@klicker-uzh/prisma'
import {
  CourseAuthType,
  ElementInstanceType,
  ElementStackType,
  ElementType,
} from '@klicker-uzh/prisma/client'
import type {
  ElementData,
  ElementInstanceResults,
  SingleQuestionResponse,
} from '@klicker-uzh/types'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  computeStudyStreak,
  getStudyStreak,
  isBreakWeek,
} from '../src/services/studyStreak.js'

// 15-week semester from Monday to Friday; Easter Monday is 2027-03-29
const semester = { courseStart: '2027-02-22', courseEnd: '2027-06-04' }

function compute(practiceDates: string[], today: string, course = semester) {
  return computeStudyStreak({
    ...course,
    practiceDates: new Set(practiceDates),
    today,
  })
}

const firstThreeWeeks = [
  '2027-02-22',
  '2027-02-24',
  '2027-03-06', // Saturday
  '2027-03-07', // Sunday
  '2027-03-08',
  '2027-03-09',
]

describe('computeStudyStreak', () => {
  it('counts weeks with two practice days, weekends included', () => {
    expect(compute(firstThreeWeeks, '2027-03-10')).toEqual({
      currentWeeks: 3,
      longestWeeks: 3,
      skipsLeft: 2,
      practiceDaysThisWeek: 2,
    })
  })

  it('does not count a week with a single practice day', () => {
    expect(compute(['2027-02-22'], '2027-02-28')).toMatchObject({
      currentWeeks: 0,
      practiceDaysThisWeek: 1,
    })
  })

  it('treats a week as missed only once it is over', () => {
    expect(compute(firstThreeWeeks, '2027-03-21').skipsLeft).toBe(2)
    expect(compute(firstThreeWeeks, '2027-03-22').skipsLeft).toBe(1)
  })

  it('survives two missed weeks and ends with the third', () => {
    // missed are 15 March, 22 March and, after the break week, 5 April
    expect(compute(firstThreeWeeks, '2027-04-11')).toMatchObject({
      currentWeeks: 3,
      skipsLeft: 0,
    })
    expect(compute(firstThreeWeeks, '2027-04-12')).toEqual({
      currentWeeks: 0,
      longestWeeks: 3,
      skipsLeft: 2,
      practiceDaysThisWeek: 0,
    })
  })

  it('keeps the streak in a break week and still counts practice in it', () => {
    const beforeBreak = ['2027-03-22', '2027-03-23']
    expect(compute(beforeBreak, '2027-04-05')).toMatchObject({
      currentWeeks: 1,
      skipsLeft: 2,
    })
    expect(
      compute([...beforeBreak, '2027-03-30', '2027-04-01'], '2027-04-05')
        .currentWeeks
    ).toBe(2)
  })

  it('counts partly covered weeks but never treats them as missed', () => {
    // Thursday to Wednesday: only the week of 1 March can be missed
    expect(
      compute(['2027-02-25', '2027-02-26'], '2027-06-10', {
        courseStart: '2027-02-25',
        courseEnd: '2027-03-10',
      })
    ).toMatchObject({ currentWeeks: 1, skipsLeft: 1 })
  })

  it('ignores practice outside the course period', () => {
    expect(
      compute(
        ['2027-02-20', '2027-02-21', '2027-06-04', '2027-06-05'],
        '2027-06-10'
      ).longestWeeks
    ).toBe(0)
  })
})

describe('isBreakWeek', () => {
  it.each([
    ['2027-03-29', true], // Easter Monday
    ['2028-04-17', true], // Easter Monday
    ['2026-12-21', true], // Christmas Day
    ['2026-12-28', true], // New Year's Day
    ['2029-01-01', true], // New Year's Day on a Monday
    ['2027-03-22', false],
    ['2027-04-05', false],
    ['2027-01-04', false],
  ])('week of %s: %s', (monday, expected) => {
    expect(isBreakWeek(monday)).toBe(expected)
  })
})

describe.skipIf(!process.env.DATABASE_URL)('getStudyStreak', () => {
  const ownerId = randomUUID()
  const participantId = randomUUID()
  const courseId = randomUUID()
  let elementIds: number[] = []
  let questionIds: number[] = []
  let contentId: number
  let participationId: number
  let practiceQuizId: string

  async function answer(elementInstanceIds: number[], createdAt: string) {
    await prisma.questionResponseDetail.createMany({
      data: elementInstanceIds.map((elementInstanceId) => ({
        score: 0,
        timeSpent: 1,
        response: {} as SingleQuestionResponse,
        participantId,
        participationId,
        elementInstanceId,
        practiceQuizId,
        createdAt: new Date(createdAt),
      })),
    })
  }

  beforeAll(async () => {
    await prisma.user.create({
      data: {
        id: ownerId,
        email: `${ownerId}@example.com`,
        shortname: ownerId,
      },
    })
    await prisma.participant.create({
      data: {
        id: participantId,
        username: participantId,
        password: 'test-password',
      },
    })
    await prisma.course.create({
      data: {
        id: courseId,
        name: courseId,
        displayName: courseId,
        startDate: new Date('2027-02-21T23:00:00.000Z'),
        endDate: new Date('2027-06-04T21:59:59.000Z'),
        groupDeadlineDate: new Date('2027-06-04T21:59:59.000Z'),
        isGamificationEnabled: true,
        authType: CourseAuthType.PIN,
        pinCode:
          (Number.parseInt(ownerId.replaceAll('-', '').slice(0, 8), 16) %
            900000) +
          100000,
        ownerId,
      },
    })
    const participation = await prisma.participation.create({
      // the streak must not depend on taking part in the leaderboard
      data: { courseId, participantId, isActive: false },
    })
    participationId = participation.id

    const elements = await Promise.all(
      [...Array(5).fill(ElementType.SC), ElementType.CONTENT].map(
        (type, index) =>
          prisma.element.create({
            data: {
              type,
              name: `${courseId}-${index}`,
              content: 'test content',
              options: {},
              ownerId,
            },
          })
      )
    )
    elementIds = elements.map(({ id }) => id)

    const practiceQuiz = await prisma.practiceQuiz.create({
      data: {
        name: courseId,
        displayName: courseId,
        courseId,
        ownerId,
        stacks: {
          create: elements.map((element, index) => ({
            order: index,
            type: ElementStackType.PRACTICE_QUIZ,
            elements: {
              create: {
                order: 0,
                elementId: element.id,
                type: ElementInstanceType.PRACTICE_QUIZ,
                elementType: element.type,
                options: {},
                elementData: {} as ElementData,
                results: {} as ElementInstanceResults,
                anonymousResults: {} as ElementInstanceResults,
                ownerId,
              },
            },
          })),
        },
      },
      include: {
        stacks: { include: { elements: true }, orderBy: { order: 'asc' } },
      },
    })
    practiceQuizId = practiceQuiz.id
    const instanceIds = practiceQuiz.stacks.map(
      ({ elements }) => elements[0]!.id
    )
    questionIds = instanceIds.slice(0, 5)
    contentId = instanceIds[5]!

    vi.useFakeTimers({
      now: new Date('2027-02-24T12:00:00.000Z'),
      toFake: ['Date'],
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  afterAll(async () => {
    vi.useRealTimers()
    await prisma.questionResponseDetail.deleteMany({ where: { participantId } })
    await prisma.course.deleteMany({ where: { id: courseId } })
    await prisma.element.deleteMany({ where: { id: { in: elementIds } } })
    await prisma.participant.deleteMany({ where: { id: participantId } })
    await prisma.user.deleteMany({ where: { id: ownerId } })
  })

  it('offers no goal until the course has enough practice questions', async () => {
    await expect(
      getStudyStreak({ prisma }, participationId)
    ).resolves.toBeNull()

    // publishing a practice quiz links its stacks to the course
    await prisma.elementStack.updateMany({
      where: { practiceQuizId },
      data: { courseId },
    })
    await expect(
      getStudyStreak({ prisma }, participationId)
    ).resolves.toMatchObject({ isGoalActive: true, currentWeeks: 0 })
  })

  it('counts different questions per Zurich day without repeats and content', async () => {
    // 00:30 in Zurich on 23 February
    await answer(questionIds, '2027-02-22T23:30:00.000Z')
    await answer(
      [...questionIds.slice(0, 4), questionIds[0]!, contentId],
      '2027-02-24T09:00:00.000Z'
    )
    await expect(
      getStudyStreak({ prisma }, participationId)
    ).resolves.toMatchObject({
      practiceDaysThisWeek: 1,
      questionsToday: 4,
      currentWeeks: 0,
    })

    await answer([questionIds[4]!], '2027-02-24T10:00:00.000Z')
    await expect(
      getStudyStreak({ prisma }, participationId)
    ).resolves.toMatchObject({
      practiceDaysThisWeek: 2,
      questionsToday: 5,
      currentWeeks: 1,
    })
  })

  it('returns nothing when switched off or when the read fails', async () => {
    vi.stubEnv('STUDY_STREAKS_ENABLED', 'false')
    await expect(
      getStudyStreak({ prisma }, participationId)
    ).resolves.toBeNull()
    vi.unstubAllEnvs()

    const consoleError = vi.spyOn(console, 'error').mockReturnValue()
    const failingPrisma = {
      participation: prisma.participation,
      elementInstance: prisma.elementInstance,
      questionResponseDetail: {
        findMany: () => Promise.reject(new Error('read failed')),
      },
    } as unknown as typeof prisma
    await expect(
      getStudyStreak({ prisma: failingPrisma }, participationId)
    ).resolves.toBeNull()
    expect(consoleError).toHaveBeenCalledOnce()
    consoleError.mockRestore()
  })
})
