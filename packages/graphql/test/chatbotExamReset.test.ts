import { randomUUID } from 'node:crypto'
import type { EventEmitter } from 'node:events'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import {
  ChatConversationResetMode,
  ChatMessageLifecycleStatus,
  InvitationStatus,
  PermissionLevel,
  Prisma,
  type PrismaClient,
  UserLoginScope,
} from '@klicker-uzh/prisma/client'
import { createYoga } from 'graphql-yoga'
import { schema } from '../src/index.js'
import type { ContextWithUser } from '../src/lib/context.js'
import {
  type ConversationRow,
  conversationVersion,
  getChatbotExamConversation,
  planExamReset,
  resetChatbotExamConversation,
} from '../src/services/chatbotExamReset.js'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from './helpers.js'

const { COMPLETED, FAILED, IN_PROGRESS } = ChatMessageLifecycleStatus
const { LAST_QUESTIONS, START_OVER } = ChatConversationResetMode
const now = new Date('2027-01-15T08:30:00.000Z')
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000)

function row(
  id: string,
  parentId: string | null,
  secondsAgo: number,
  overrides: Partial<ConversationRow> = {}
): ConversationRow {
  return {
    id,
    parentId,
    role: id.startsWith('u') ? 'user' : 'assistant',
    lifecycleStatus: COMPLETED,
    content: [{ type: 'text', text: `Text ${id}` }],
    createdAt: ago(secondsAgo),
    updatedAt: ago(secondsAgo),
    ...overrides,
  }
}

const conversation = () => [
  row('u1', null, 1000),
  row('a1', 'u1', 990),
  row('u2', 'a1', 900),
  row('a2', 'u2', 890, { lifecycleStatus: FAILED }),
  row('u3', 'a2', 800),
  row('a3', 'u3', 790),
]

describe('exam reset plan', () => {
  it('removes the last questions with all that follows and keeps the start', () => {
    const plan = planExamReset({
      rows: conversation(),
      mode: LAST_QUESTIONS,
      questions: 2,
      now,
    })
    expect(plan.deleteIds.sort()).toEqual(['a2', 'a3', 'u2', 'u3'])
    expect(plan.startedAtBefore).toEqual(ago(1000))
    expect(plan.startedAtAfter).toEqual(ago(1000))
  })

  it('starts the time again when no question is left', () => {
    const all = {
      deleteIds: expect.objectContaining({ length: 6 }),
      removedQuestions: 3,
      startedAtBefore: ago(1000),
      startedAtAfter: null,
    }
    const rows = conversation()
    expect(planExamReset({ rows, mode: START_OVER, now })).toEqual(all)
    expect(
      planExamReset({ rows, mode: LAST_QUESTIONS, questions: 3, now })
    ).toEqual(all)
  })

  it('counts questions on the newest branch and removes its siblings', () => {
    const plan = planExamReset({
      rows: [...conversation(), row('a3b', 'u3', 700)],
      mode: LAST_QUESTIONS,
      questions: 1,
      now,
    })
    expect(plan.deleteIds.sort()).toEqual(['a3', 'a3b', 'u3'])
  })

  it.each([
    0,
    4,
    1.5,
    null,
  ])('refuses %s questions of a conversation with three', (questions) => {
    expect(() =>
      planExamReset({
        rows: conversation(),
        mode: LAST_QUESTIONS,
        questions,
        now,
      })
    ).toThrow(
      expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } })
    )
  })

  it('waits for a running answer until the chat gives up on it', () => {
    const running = (seconds: number) => () =>
      planExamReset({
        rows: [
          ...conversation(),
          row('u4', 'a3', seconds),
          row('a4', 'u4', seconds, { lifecycleStatus: IN_PROGRESS }),
        ],
        mode: START_OVER,
        now,
      })
    expect(running(150)).toThrow(
      expect.objectContaining({ extensions: { code: 'ANSWER_IN_PROGRESS' } })
    )
    expect(running(151)).not.toThrow()
  })

  it('identifies a conversation by its messages and their state', () => {
    const base = conversationVersion('thread', conversation())
    expect(conversationVersion('thread', conversation().reverse())).toBe(base)
    expect(conversationVersion('other', conversation())).not.toBe(base)
    expect(
      conversationVersion('thread', [...conversation(), row('u4', 'a3', 1)])
    ).not.toBe(base)
    for (const change of [{ lifecycleStatus: FAILED }, { updatedAt: ago(1) }]) {
      expect(
        conversationVersion(
          'thread',
          conversation().map((entry) =>
            entry.id === 'a3' ? { ...entry, ...change } : entry
          )
        )
      ).not.toBe(base)
    }
  })
})

describe('Integration tests for the exam reset', () => {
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

  async function seedConversation({
    isAssessmentEnabled = true,
    invited = true,
  } = {}) {
    const course = await seedCourse({ isAssessmentEnabled }, ownerCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Exam bot',
        courseId: course.id,
        ownerId: ownerCtx.user.sub,
      },
    })
    const participant = await prisma.participant.create({
      data: { username: `student-${randomUUID()}`, password: 'not-used' },
    })
    if (invited) {
      await prisma.participantInvitation.create({
        data: {
          courseId: course.id,
          email: 'student@example.org',
          status: InvitationStatus.ACCEPTED,
          participantId: participant.id,
          extraTimeMinutes: 10,
        },
      })
    }
    const thread = await prisma.chatThread.create({
      data: { chatbotId: chatbot.id, participantId: participant.id },
    })
    let parentId: string | null = null
    for (const [index, [role, secondsAgo, lifecycleStatus]] of (
      [
        ['user', 600, COMPLETED],
        ['assistant', 600, COMPLETED],
        ['user', 300, COMPLETED],
        ['assistant', 300, FAILED],
      ] as const
    ).entries()) {
      const message: { id: string } = await prisma.chatMessage.create({
        data: {
          threadId: thread.id,
          parentId,
          role,
          lifecycleStatus,
          content: [
            { type: 'text', text: `Message ${index} ${'x'.repeat(80)}` },
          ],
          creditsUsed: role === 'assistant' ? '1.5' : null,
          createdAt: ago(secondsAgo - index),
        },
      })
      parentId = message.id
    }
    return {
      threadId: thread.id,
      args: {
        courseId: course.id,
        chatbotId: chatbot.id,
        participantId: participant.id,
        now,
      },
    }
  }

  const messagesOf = async (threadId: string) =>
    await prisma.chatMessage.findMany({
      where: { threadId },
      include: { attachments: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    })

  it('removes the failed question, keeps a full copy and adds time', async () => {
    const { args, threadId } = await seedConversation()
    const before = await messagesOf(threadId)
    const preview = await getChatbotExamConversation(args, ownerCtx)
    expect(preview).toMatchObject({
      answerRunning: false,
      extraTimeMinutes: 10,
      maxExtraMinutes: 230,
      questions: [{ outcome: 'ANSWERED' }, { outcome: 'FAILED' }],
    })
    expect(preview.questions[0]!.preview).toHaveLength(60)

    await resetChatbotExamConversation(
      {
        ...args,
        mode: LAST_QUESTIONS,
        questions: 1,
        version: preview.version,
        reason: ' Answer failed twice ',
        extraMinutes: 5,
      },
      ownerCtx
    )

    expect(await messagesOf(threadId)).toEqual(before.slice(0, 2))
    const resets = await prisma.chatConversationReset.findMany()
    expect(resets).toEqual([
      expect.objectContaining({
        chatbotId: args.chatbotId,
        participantId: args.participantId,
        userId: ownerCtx.user.sub,
        threadId,
        mode: LAST_QUESTIONS,
        removedQuestions: 1,
        reason: 'Answer failed twice',
        extraMinutes: 5,
        startedAtBefore: before[0]!.createdAt,
        startedAtAfter: before[0]!.createdAt,
        removedMessages: JSON.parse(JSON.stringify(before.slice(2))),
      }),
    ])
    expect(
      await prisma.participantInvitation.findMany({
        select: { extraTimeMinutes: true },
      })
    ).toEqual([{ extraTimeMinutes: 15 }])
  })

  it('starts over in the same thread', async () => {
    const { args, threadId } = await seedConversation()
    const { version } = await getChatbotExamConversation(args, ownerCtx)
    await resetChatbotExamConversation(
      { ...args, mode: START_OVER, version, reason: 'Broken conversation' },
      ownerCtx
    )
    expect(await messagesOf(threadId)).toEqual([])
    expect(await prisma.chatThread.count({ where: { id: threadId } })).toBe(1)
    expect(await prisma.chatConversationReset.findFirst()).toMatchObject({
      removedQuestions: 2,
      startedAtAfter: null,
      extraMinutes: 0,
    })
  })

  it('refuses a question that arrives while the reset is waiting', async () => {
    const { args, threadId } = await seedConversation()
    const { version } = await getChatbotExamConversation(args, ownerCtx)
    const before = await messagesOf(threadId)

    let reset!: Promise<unknown>
    // The exam chat stores a question under this lock.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`chat-thread:${threadId}`}))`
      )
      reset = resetChatbotExamConversation(
        { ...args, mode: START_OVER, version, reason: 'Race' },
        ownerCtx
      ).then(
        () => 'committed',
        (error) => error.extensions.code
      )
      await expect
        .poll(
          async () =>
            await prisma.$queryRaw`SELECT 1 AS "waiting" FROM pg_locks WHERE "locktype" = 'advisory' AND NOT "granted"`
        )
        .toHaveLength(1)
      await tx.chatMessage.create({
        data: {
          threadId,
          parentId: before.at(-1)!.id,
          role: 'user',
          content: [{ type: 'text', text: 'New question' }],
        },
      })
    })

    expect(await reset).toBe('CONVERSATION_CHANGED')
    expect(await messagesOf(threadId)).toHaveLength(before.length + 1)
    expect(await prisma.chatConversationReset.count()).toBe(0)
  })

  it('adds the minutes of two resets that run at the same time', async () => {
    const { args } = await seedConversation()
    const otherChatbot = await prisma.chatbot.create({
      data: {
        name: 'Second exam bot',
        courseId: args.courseId,
        ownerId: ownerCtx.user.sub,
        threads: {
          create: {
            participantId: args.participantId,
            messages: { create: { role: 'user', content: [] } },
          },
        },
      },
    })
    const invitation = await prisma.participantInvitation.findFirstOrThrow()

    let resets!: Promise<unknown>
    // Both resets reach the invitation before either can change it.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "ParticipantInvitation" WHERE "id" = ${invitation.id} FOR UPDATE`
      )
      resets = Promise.all(
        [args.chatbotId, otherChatbot.id].map(async (chatbotId) => {
          const target = { ...args, chatbotId }
          const { version } = await getChatbotExamConversation(target, ownerCtx)
          await resetChatbotExamConversation(
            {
              ...target,
              mode: START_OVER,
              version,
              reason: 'Parallel',
              extraMinutes: 30,
            },
            ownerCtx
          )
        })
      )
      await expect
        .poll(
          async () =>
            await prisma.$queryRaw`SELECT DISTINCT "pid" FROM pg_locks WHERE NOT "granted"`
        )
        .toHaveLength(2)
    })
    await resets

    expect(
      await prisma.participantInvitation.findFirst({
        select: { extraTimeMinutes: true },
      })
    ).toEqual({ extraTimeMinutes: 70 })
  })

  it('changes nothing when the input does not fit', async () => {
    const { args, threadId } = await seedConversation({ invited: false })
    const { version, maxExtraMinutes } = await getChatbotExamConversation(
      args,
      ownerCtx
    )
    expect(maxExtraMinutes).toBe(0)
    const valid = { ...args, mode: START_OVER, version, reason: 'Reason' }
    for (const invalid of [
      { reason: '   ' },
      { extraMinutes: 5 },
      { extraMinutes: -1 },
    ]) {
      await expect(
        resetChatbotExamConversation({ ...valid, ...invalid }, ownerCtx)
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    }
    expect(await messagesOf(threadId)).toHaveLength(4)
    expect(await prisma.chatConversationReset.count()).toBe(0)
  })

  it('needs an assessment course and exactly one conversation', async () => {
    const regular = await seedConversation({ isAssessmentEnabled: false })
    await expect(
      getChatbotExamConversation(regular.args, ownerCtx)
    ).rejects.toMatchObject({ extensions: { code: 'COURSE_NOT_ASSESSMENT' } })

    const { args } = await seedConversation({ invited: false })
    await prisma.chatThread.create({
      data: { chatbotId: args.chatbotId, participantId: args.participantId },
    })
    await expect(
      getChatbotExamConversation(args, ownerCtx)
    ).rejects.toMatchObject({ extensions: { code: 'CONVERSATION_NOT_FOUND' } })
  })

  it('is open to course admins with a full-access login only', async () => {
    const { args, threadId } = await seedConversation()
    await prisma.derivedPermission.createMany({
      data: [
        { user: adminCtx, permissionLevel: PermissionLevel.ADMIN },
        { user: editorCtx, permissionLevel: PermissionLevel.WRITE },
      ].map(({ user, permissionLevel }) => ({
        courseId: args.courseId,
        userId: user.user.sub,
        permissionLevel,
      })),
    })
    const { version } = await getChatbotExamConversation(args, ownerCtx)
    const ids = `courseId: "${args.courseId}", chatbotId: "${args.chatbotId}", participantId: "${args.participantId}"`
    async function run(ctx: ContextWithUser, query: string) {
      const yoga = createYoga({ schema, context: () => ctx, logging: false })
      const response = await yoga.fetch('http://localhost/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query }),
      })
      return (await response.json()).data
    }
    const read = `query { result: chatbotExamConversation(${ids}) { version } }`
    const reset = `mutation { result: resetChatbotExamConversation(${ids}, mode: START_OVER, version: "${version}", reason: "Test") { id } }`

    const limitedAdminCtx = {
      ...adminCtx,
      user: { ...adminCtx.user, scope: UserLoginScope.SESSION_EXEC },
    }
    for (const ctx of [editorCtx, strangerCtx, limitedAdminCtx]) {
      expect(await run(ctx, read)).toEqual({ result: null })
      expect(await run(ctx, reset)).toEqual({ result: null })
    }
    expect(await messagesOf(threadId)).toHaveLength(4)

    // Admin rights on one course do not reach the chatbot of another.
    const other = await seedCourse({ isAssessmentEnabled: true }, adminCtx)
    const mixed = { ...args, courseId: other.id }
    await expect(
      getChatbotExamConversation(mixed, adminCtx)
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_NOT_FOUND' } })
    await expect(
      resetChatbotExamConversation(
        { ...mixed, mode: START_OVER, version, reason: 'Test' },
        adminCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_NOT_FOUND' } })
    expect(await messagesOf(threadId)).toHaveLength(4)

    expect(await run(adminCtx, read)).toEqual({ result: { version } })
    expect(await run(adminCtx, reset)).toEqual({
      result: { id: expect.any(String) },
    })
    expect(await messagesOf(threadId)).toHaveLength(0)
  })
})
