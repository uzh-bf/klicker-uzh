import { randomUUID } from 'node:crypto'
import type { EventEmitter } from 'node:events'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import {
  ChatMessageLifecycleStatus,
  InvitationStatus,
  PermissionLevel,
  type PrismaClient,
} from '@klicker-uzh/prisma/client'
import { createYoga } from 'graphql-yoga'
import { schema } from '../src/index.js'
import type { ContextWithUser } from '../src/lib/context.js'
import {
  type ExamAnswerStats,
  getChatbotExamMonitor,
  resolveAnswerProblem,
  resolveExamHealth,
  resolveStudentState,
} from '../src/services/chatbotExamMonitor.js'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from './helpers.js'

const { COMPLETED, FAILED, IN_PROGRESS } = ChatMessageLifecycleStatus
const now = new Date('2027-01-15T08:30:00.000Z')
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000)

describe('exam student states', () => {
  const writing = {
    enrolled: true,
    opened: true,
    problem: null,
    lastQuestionAt: ago(30),
    endsAt: ago(-600),
    now,
  }

  it('treats a running answer as a problem only after 150 seconds', () => {
    const running = (seconds: number) =>
      resolveAnswerProblem(
        { status: IN_PROGRESS, interrupted: false, createdAt: ago(seconds) },
        now
      )
    expect(running(150)).toBeNull()
    expect(running(151)).toBe('OVERDUE')
  })

  it('needs help until two minutes after the personal end', () => {
    const failed = { ...writing, problem: 'FAILED' as const }
    expect(resolveStudentState(failed)).toBe('NEEDS_HELP')
    expect(resolveStudentState({ ...failed, endsAt: ago(119) })).toBe(
      'NEEDS_HELP'
    )
    expect(resolveStudentState({ ...failed, endsAt: ago(120) })).toBe(
      'FINISHED'
    )
    expect(resolveStudentState({ ...failed, endsAt: null })).toBe('NEEDS_HELP')
  })

  it('separates no access, not opened and ready before the first question', () => {
    const silent = { ...writing, lastQuestionAt: null }
    expect(resolveStudentState({ ...silent, enrolled: false })).toBe(
      'NO_ACCESS'
    )
    expect(resolveStudentState({ ...silent, opened: false })).toBe('NOT_OPENED')
    expect(resolveStudentState(silent)).toBe('READY')
  })

  it('becomes quiet after five minutes and finished at the personal end', () => {
    expect(resolveStudentState({ ...writing, lastQuestionAt: ago(300) })).toBe(
      'WRITING'
    )
    expect(resolveStudentState({ ...writing, lastQuestionAt: ago(301) })).toBe(
      'QUIET'
    )
    expect(resolveStudentState({ ...writing, endsAt: now })).toBe('FINISHED')
  })
})

describe('exam health', () => {
  const stats = (overrides: Partial<ExamAnswerStats>): ExamAnswerStats => ({
    completed: 0,
    failed: 0,
    interrupted: 0,
    running: 0,
    overdue: 0,
    medianSeconds: null,
    p95Seconds: null,
    ...overrides,
  })

  it.each([
    [{}, 'NO_ANSWERS'],
    [{ completed: 50, p95Seconds: 20 }, 'NORMAL'],
    [{ completed: 50, p95Seconds: 20.1 }, 'SLOW'],
    [{ completed: 2, failed: 1 }, 'SLOW'],
    [{ completed: 18, failed: 1, interrupted: 1 }, 'SLOW'],
    [{ completed: 17, failed: 1, interrupted: 1 }, 'DISRUPTED'],
    [{ completed: 50, running: 1, overdue: 1 }, 'DISRUPTED'],
  ] as const)('rates %o as %s', (overrides, state) => {
    expect(resolveExamHealth(stats(overrides))).toBe(state)
  })
})

describe('Integration tests for the exam monitor', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let ownerCtx: ContextWithUser
  let adminCtx: ContextWithUser
  let editorCtx: ContextWithUser
  let strangerCtx: ContextWithUser

  beforeAll(async () => {
    ;({ prisma, hatchet, emitter } = await initializePrisma())
  })

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
  })

  beforeEach(async () => {
    const contexts = await testInitialization(prisma, hatchet, emitter)
    ownerCtx = contexts.userOneCtx
    adminCtx = contexts.userTwoCtx
    editorCtx = contexts.userThreeCtx
    strangerCtx = contexts.userFourCtx
  })

  afterEach(async () => await testCleanup(prisma))

  async function seedExam(isAssessmentEnabled = true) {
    const course = await seedCourse({ isAssessmentEnabled }, ownerCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Exam bot',
        courseId: course.id,
        ownerId: ownerCtx.user.sub,
        examDurationMinutes: 30,
      },
    })
    return { courseId: course.id, chatbotId: chatbot.id }
  }

  async function addStudent(
    exam: { courseId: string; chatbotId: string },
    name: string,
    options: {
      matriculationNumber?: string
      extraTimeMinutes?: number
      isTestAccount?: boolean
      opened?: boolean
      messages?: {
        role: 'user' | 'assistant'
        secondsAgo: number
        status?: ChatMessageLifecycleStatus
        seconds?: number
        stopped?: boolean
      }[]
    } = {}
  ) {
    const participant = await prisma.participant.create({
      data: { username: `${name}-${randomUUID()}`, password: 'not-used' },
    })
    await prisma.participation.create({
      data: { courseId: exam.courseId, participantId: participant.id },
    })
    await prisma.participantInvitation.create({
      data: {
        courseId: exam.courseId,
        email: `${name}@example.org`,
        status: InvitationStatus.ACCEPTED,
        participantId: participant.id,
        matriculationNumber: options.matriculationNumber,
        extraTimeMinutes: options.extraTimeMinutes,
        isTestAccount: options.isTestAccount,
      },
    })
    if (options.opened) {
      await prisma.chatUsageCredits.create({
        data: { chatbotId: exam.chatbotId, participantId: participant.id },
      })
    }
    if (options.messages) {
      await prisma.chatThread.create({
        data: {
          chatbotId: exam.chatbotId,
          participantId: participant.id,
          messages: {
            create: options.messages.map((message) => ({
              role: message.role,
              content: message.stopped
                ? [{ type: 'data', name: 'chat-stopped', data: {} }]
                : [{ type: 'text', text: 'Synthetic secret text' }],
              servedModelId: message.role === 'assistant' ? 'model-a' : null,
              lifecycleStatus: message.status ?? COMPLETED,
              createdAt: ago(message.secondsAgo),
              updatedAt: ago(message.secondsAgo - (message.seconds ?? 0)),
            })),
          },
        },
      })
    }
    return participant
  }

  it('places every student and counts from their own first message', async () => {
    const exam = await seedExam()
    await addStudent(exam, 'writing', {
      opened: true,
      extraTimeMinutes: 10,
      messages: [
        { role: 'user', secondsAgo: 1200 },
        { role: 'assistant', secondsAgo: 1200, seconds: 8 },
        { role: 'user', secondsAgo: 60 },
        { role: 'assistant', secondsAgo: 60, seconds: 10 },
      ],
    })
    await addStudent(exam, 'failed', {
      opened: true,
      messages: [
        { role: 'user', secondsAgo: 100 },
        { role: 'assistant', secondsAgo: 100, status: FAILED },
      ],
    })
    await addStudent(exam, 'stopped', {
      opened: true,
      messages: [
        { role: 'user', secondsAgo: 200 },
        { role: 'assistant', secondsAgo: 200, stopped: true },
      ],
    })
    await addStudent(exam, 'recovered', {
      opened: true,
      messages: [
        { role: 'user', secondsAgo: 500 },
        { role: 'assistant', secondsAgo: 500, status: FAILED },
        { role: 'user', secondsAgo: 20 },
        { role: 'assistant', secondsAgo: 20, status: IN_PROGRESS },
      ],
    })
    await addStudent(exam, 'ready', { opened: true })
    await addStudent(exam, 'absent', { matriculationNumber: '11111111' })
    await prisma.participantInvitation.createMany({
      data: [
        { courseId: exam.courseId, email: 'pending@example.org' },
        {
          courseId: exam.courseId,
          email: 'second@example.org',
          matriculationNumber: '11111111',
        },
      ],
    })
    await addStudent(exam, 'staff', {
      isTestAccount: true,
      messages: [{ role: 'user', secondsAgo: 4000 }],
    })

    const monitor = await getChatbotExamMonitor({ ...exam, now }, ownerCtx)

    expect(
      monitor.students.map((row) => [row.email, row.state, row.problem])
    ).toEqual([
      ['failed@example.org', 'NEEDS_HELP', 'FAILED'],
      ['stopped@example.org', 'NEEDS_HELP', 'INTERRUPTED'],
      ['pending@example.org', 'NO_ACCESS', null],
      ['absent@example.org', 'NOT_OPENED', null],
      ['ready@example.org', 'READY', null],
      ['recovered@example.org', 'WRITING', null],
      ['writing@example.org', 'WRITING', null],
    ])
    expect(monitor.students.at(-1)).toMatchObject({
      questionCount: 2,
      startedAt: ago(1200),
      lastQuestionAt: ago(60),
      // 30 minutes from the first message plus 10 minutes extra time
      endsAt: ago(1200 - 40 * 60),
    })
    expect(monitor).toMatchObject({ studentCount: 7, startedCount: 4 })
    expect(monitor.testAccounts.map((row) => row.email)).toEqual([
      'staff@example.org',
    ])
    expect(monitor.unusedInvitations.map((row) => row.email)).toEqual([
      'second@example.org',
    ])
    expect(monitor.health).toMatchObject({
      state: 'DISRUPTED',
      completed: 1,
      failed: 1,
      interrupted: 1,
      running: 1,
      overdue: 0,
      p95Seconds: 10,
      servedModels: [{ modelId: 'model-a', answers: 1 }],
    })
    expect(JSON.stringify(monitor)).not.toContain('Synthetic secret text')
  })

  it('merges several invitations of one student like the chat does', async () => {
    const exam = await seedExam()
    const student = await addStudent(exam, 'first', {
      extraTimeMinutes: 5,
      messages: [{ role: 'user', secondsAgo: 60 }],
    })
    await prisma.participantInvitation.create({
      data: {
        courseId: exam.courseId,
        email: 'other-address@example.org',
        status: InvitationStatus.ACCEPTED,
        participantId: student.id,
        extraTimeMinutes: 15,
      },
    })
    const read = async () =>
      await getChatbotExamMonitor({ ...exam, now }, ownerCtx)

    // The longest extra time counts: 30 plus 15 minutes.
    expect((await read()).students).toMatchObject([
      { endsAt: ago(60 - 45 * 60) },
    ])

    await prisma.participantInvitation.update({
      where: {
        email_courseId: { email: 'first@example.org', courseId: exam.courseId },
      },
      data: { isTestAccount: true },
    })
    expect(await read()).toMatchObject({ students: [], studentCount: 0 })
  })

  it('serves course admins and nobody below them', async () => {
    const exam = await seedExam()
    await prisma.derivedPermission.createMany({
      data: [
        { user: adminCtx, permissionLevel: PermissionLevel.ADMIN },
        { user: editorCtx, permissionLevel: PermissionLevel.WRITE },
      ].map(({ user, permissionLevel }) => ({
        courseId: exam.courseId,
        userId: user.user.sub,
        permissionLevel,
      })),
    })
    async function read(ctx: ContextWithUser, courseId = exam.courseId) {
      const yoga = createYoga({ schema, context: () => ctx, logging: false })
      const response = await yoga.fetch('http://localhost/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          query: `query {
            chatbotExamMonitor(courseId: "${courseId}", chatbotId: "${exam.chatbotId}") { id }
            assessmentCourseChatbots(courseId: "${courseId}") { id }
          }`,
        }),
      })
      return (await response.json()).data
    }

    expect(await read(adminCtx)).toEqual({
      chatbotExamMonitor: { id: exam.chatbotId },
      assessmentCourseChatbots: [{ id: exam.chatbotId }],
    })
    for (const ctx of [editorCtx, strangerCtx]) {
      expect(await read(ctx)).toEqual({
        chatbotExamMonitor: null,
        assessmentCourseChatbots: null,
      })
    }

    // Admin rights on one course do not open the chatbot of another.
    const other = await seedCourse({ isAssessmentEnabled: true }, adminCtx)
    await expect(
      getChatbotExamMonitor(
        { courseId: other.id, chatbotId: exam.chatbotId },
        adminCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_NOT_FOUND' } })
  })

  it('refuses courses that are not assessment-enabled', async () => {
    const exam = await seedExam(false)
    await expect(getChatbotExamMonitor(exam, ownerCtx)).rejects.toMatchObject({
      extensions: { code: 'COURSE_NOT_ASSESSMENT' },
    })
  })
})
