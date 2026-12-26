import type { EventEmitter } from 'node:events'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import { PermissionLevel, type PrismaClient } from '@klicker-uzh/prisma/client'
import type { ContextWithUser } from '../src/lib/context.js'
import {
  adjustChatbotExamSchedule,
  updateChatbotExamSchedule,
} from '../src/services/chatbots.js'
import { setAssessmentParticipantInvitationExtraTime } from '../src/services/participantInvitations.js'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from './helpers.js'

describe('Integration tests for the chatbot exam window', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let userOneCtx: ContextWithUser
  let userTwoCtx: ContextWithUser

  beforeAll(async () => {
    const {
      prisma: newPrisma,
      hatchet: newHatchet,
      emitter: newEmitter,
    } = await initializePrisma()
    prisma = newPrisma
    hatchet = newHatchet
    emitter = newEmitter
  })

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
  })

  beforeEach(async () => {
    const { userOneCtx: ctx1, userTwoCtx: ctx2 } = await testInitialization(
      prisma,
      hatchet,
      emitter
    )
    userOneCtx = ctx1
    userTwoCtx = ctx2
  })

  afterEach(async () => await testCleanup(prisma))

  async function seedExamChatbot(isAssessmentEnabled = true) {
    const course = await seedCourse({}, userOneCtx)
    await prisma.course.update({
      where: { id: course.id },
      data: isAssessmentEnabled
        ? { authType: 'SSO', pinCode: null, isAssessmentEnabled }
        : { isAssessmentEnabled },
    })
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Exam bot',
        courseId: course.id,
        ownerId: userOneCtx.user.sub,
      },
    })
    return { course, chatbot }
  }

  const opensAt = new Date('2027-01-15T08:00:00.000Z')
  const closesAt = new Date('2027-01-15T08:40:00.000Z')

  it('stores the window and records the change', async () => {
    const { chatbot } = await seedExamChatbot()

    const schedule = await updateChatbotExamSchedule(
      { chatbotId: chatbot.id, opensAt, closesAt, durationMinutes: 30 },
      userOneCtx
    )

    expect(schedule).toEqual({
      id: chatbot.id,
      opensAt,
      closesAt,
      durationMinutes: 30,
    })
    const changes = await prisma.chatbotExamScheduleChange.findMany({
      where: { chatbotId: chatbot.id },
    })
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({
      userId: userOneCtx.user.sub,
      previous: { opensAt: null, closesAt: null, durationMinutes: null },
      next: {
        opensAt: opensAt.toISOString(),
        closesAt: closesAt.toISOString(),
        durationMinutes: 30,
      },
    })
  })

  it('rejects a closing time before the opening time', async () => {
    const { chatbot } = await seedExamChatbot()
    await expect(
      updateChatbotExamSchedule(
        { chatbotId: chatbot.id, opensAt: closesAt, closesAt: opensAt },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'EXAM_SCHEDULE_INVALID' },
    })
  })

  it('keeps the settings a change leaves out and clears null ones', async () => {
    const { chatbot } = await seedExamChatbot()
    await updateChatbotExamSchedule(
      { chatbotId: chatbot.id, opensAt, closesAt, durationMinutes: 30 },
      userOneCtx
    )

    expect(
      await updateChatbotExamSchedule(
        { chatbotId: chatbot.id, durationMinutes: null },
        userOneCtx
      )
    ).toMatchObject({ opensAt, closesAt, durationMinutes: null })
  })

  it('serves the owner and course admins, on assessment courses only', async () => {
    const { course, chatbot } = await seedExamChatbot()
    const changeAsColleague = () =>
      updateChatbotExamSchedule({ chatbotId: chatbot.id, opensAt }, userTwoCtx)
    await expect(changeAsColleague()).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_NOT_FOUND' },
    })

    const permission = await prisma.derivedPermission.create({
      data: {
        courseId: course.id,
        userId: userTwoCtx.user.sub,
        permissionLevel: PermissionLevel.WRITE,
      },
    })
    await expect(changeAsColleague()).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_NOT_FOUND' },
    })

    await prisma.derivedPermission.update({
      where: { id: permission.id },
      data: { permissionLevel: PermissionLevel.ADMIN },
    })
    await expect(changeAsColleague()).resolves.toMatchObject({ opensAt })

    const { chatbot: regularBot } = await seedExamChatbot(false)
    await expect(
      updateChatbotExamSchedule(
        { chatbotId: regularBot.id, opensAt },
        userOneCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'COURSE_NOT_ASSESSMENT' } })
  })

  it('extends the closing time and the duration together', async () => {
    const { chatbot } = await seedExamChatbot()
    await updateChatbotExamSchedule(
      { chatbotId: chatbot.id, opensAt, closesAt, durationMinutes: 30 },
      userOneCtx
    )

    const schedule = await adjustChatbotExamSchedule(
      { chatbotId: chatbot.id, action: 'EXTEND', minutes: 10 },
      userOneCtx
    )

    expect(schedule).toMatchObject({
      closesAt: new Date('2027-01-15T08:50:00.000Z'),
      durationMinutes: 40,
    })
  })

  it('opens and closes with the server clock', async () => {
    const { chatbot } = await seedExamChatbot()
    const future = new Date(Date.now() + 60 * 60_000)
    await updateChatbotExamSchedule(
      { chatbotId: chatbot.id, opensAt: future, durationMinutes: 30 },
      userOneCtx
    )

    const before = Date.now()
    const opened = await adjustChatbotExamSchedule(
      { chatbotId: chatbot.id, action: 'OPEN_NOW' },
      userOneCtx
    )
    expect(opened.opensAt!.getTime()).toBeGreaterThanOrEqual(before)
    expect(opened.opensAt!.getTime()).toBeLessThanOrEqual(Date.now())

    const closed = await adjustChatbotExamSchedule(
      { chatbotId: chatbot.id, action: 'CLOSE_NOW' },
      userOneCtx
    )
    expect(closed.closesAt!.getTime()).toBeGreaterThanOrEqual(
      opened.opensAt!.getTime()
    )
    expect(closed.durationMinutes).toBe(30)
  })

  it('sets and clears extra time on an invitation', async () => {
    const { course } = await seedExamChatbot()
    const invitation = await prisma.participantInvitation.create({
      data: { email: 'student@example.org', courseId: course.id },
    })

    const updated = await setAssessmentParticipantInvitationExtraTime(
      { courseId: course.id, invitationId: invitation.id, extraTimeMinutes: 8 },
      userOneCtx
    )
    expect(updated.extraTimeMinutes).toBe(8)

    const cleared = await setAssessmentParticipantInvitationExtraTime(
      { courseId: course.id, invitationId: invitation.id },
      userOneCtx
    )
    expect(cleared.extraTimeMinutes).toBeNull()
  })
})
