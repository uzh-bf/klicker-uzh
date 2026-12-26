import { EventEmitter } from 'node:events'
import { prisma as prismaClient } from '@klicker-uzh/prisma'
import type { PrismaClient } from '@klicker-uzh/prisma/client'
import {
  PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
  signJWT,
} from '@klicker-uzh/util'
import bcrypt from 'bcryptjs'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type { Context } from '../src/lib/context.js'
import {
  createParticipantAccount,
  loginParticipantWithLti,
} from '../src/services/accounts.js'
import { MAX_PENDING_LTI_CONTEXTS_PER_COURSE } from '../src/services/ltiContexts.js'

const TEST_PREFIX = `lti-ctx-${Date.now()}`
const emailFor = (label: string) => `${TEST_PREFIX}-${label}@example.com`
const usernameFor = (label: string) => `${TEST_PREFIX}-${label}`.slice(0, 48)
const ssoIdFor = (label: string) => `${TEST_PREFIX}-${label}`
const OWNER_EMAIL = `${TEST_PREFIX}-owner@example.com`

const INSTRUCTOR =
  'http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor'
const LEARNER = 'http://purl.imsglobal.org/vocab/lis/v2/membership#Learner'

const validDataUse = {
  disclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
  researchConsent: false,
  learningAnalyticsConsent: false,
  acknowledged: true,
}

let prisma: PrismaClient
let courseId: string

function createCtx(): Context {
  return {
    prisma: prisma as any,
    req: { locals: {} } as any,
    res: { cookie: vi.fn() } as any,
    redisExec: {} as any,
    redisAssessmentExec: {} as any,
    pubSub: {} as any,
    emitter: new EventEmitter(),
    hatchet: {} as any,
    tasks: {} as any,
  } as Context
}

async function launchToken({
  label,
  email = emailFor(label),
  contextId,
  contextTitle = 'Banking HS26',
  roles = [LEARNER],
}: {
  label: string
  email?: string
  contextId?: string
  contextTitle?: string
  roles?: string[]
}) {
  return signJWT(
    {
      sub: ssoIdFor(label),
      email,
      scope: 'LTI1.3',
      ...(contextId ? { context_id: contextId } : {}),
      context_title: contextTitle,
      roles,
    },
    process.env.APP_SECRET as string,
    { algorithm: 'HS256', expiresIn: '5m' }
  )
}

async function createParticipant(label: string) {
  return prisma.participant.create({
    data: {
      email: emailFor(label),
      username: usernameFor(label),
      password: await bcrypt.hash('password123', 10),
      isSSOAccount: false,
    },
  })
}

async function allowContext(contextId: string) {
  await prisma.courseLtiContext.create({
    data: { courseId, contextId, status: 'ALLOWED' },
  })
}

async function cleanupTestData() {
  const participants = await prisma.participant.findMany({
    where: { email: { startsWith: TEST_PREFIX } },
    select: { id: true },
  })
  const participantIds = participants.map((p) => p.id)

  await prisma.participation.deleteMany({
    where: { participantId: { in: participantIds } },
  })
  await prisma.participantAccount.deleteMany({
    where: { ssoId: { startsWith: TEST_PREFIX } },
  })
  await prisma.participant.deleteMany({
    where: { id: { in: participantIds } },
  })
  await prisma.course.deleteMany({
    where: { name: { startsWith: TEST_PREFIX } },
  })
  await prisma.user.deleteMany({
    where: { email: { startsWith: TEST_PREFIX } },
  })
}

async function expectContextRejected(promise: Promise<unknown>) {
  await expect(promise).rejects.toMatchObject({
    extensions: { code: 'LTI_CONTEXT_NOT_ALLOWED' },
  })
}

describe('OLAT context allowlist for LTI launches', () => {
  beforeAll(async () => {
    process.env.APP_SECRET = process.env.APP_SECRET ?? 'test-app-secret'
    process.env.APP_ORIGIN_API =
      process.env.APP_ORIGIN_API ?? 'https://api.klicker.test'
    process.env.APP_ORIGIN_PWA =
      process.env.APP_ORIGIN_PWA ?? 'https://pwa.klicker.test'

    prisma = prismaClient
    await prisma.$connect()
    await cleanupTestData()
  }, 60000)

  beforeEach(async () => {
    const owner = await prisma.user.create({
      data: { email: OWNER_EMAIL, shortname: TEST_PREFIX.slice(0, 10) },
    })
    const now = new Date()
    const course = await prisma.course.create({
      data: {
        name: `${TEST_PREFIX}-course`,
        displayName: 'Test Course',
        pinCode: 654321,
        startDate: now,
        endDate: new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
        groupDeadlineDate: new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000),
        owner: { connect: { id: owner.id } },
      },
    })
    courseId = course.id
  })

  afterEach(async () => {
    await cleanupTestData()
  })

  afterAll(async () => {
    await cleanupTestData()
    await prisma.$disconnect()
  }, 60000)

  it('does not restrict a course without allowed contexts and records the context as pending', async () => {
    const participant = await createParticipant('open')
    const signedLtiData = await launchToken({
      label: 'open',
      contextId: 'ctx-open',
    })

    const result = await loginParticipantWithLti(
      { signedLtiData, courseId },
      createCtx()
    )

    expect(result?.participant.id).toBe(participant.id)
    const contexts = await prisma.courseLtiContext.findMany({
      where: { courseId },
    })
    expect(contexts).toHaveLength(1)
    expect(contexts[0]).toMatchObject({
      contextId: 'ctx-open',
      title: 'Banking HS26',
      status: 'PENDING',
      autoApproved: false,
    })
    expect(contexts[0]?.firstSeenAt).toBeInstanceOf(Date)
  })

  it('keeps launches without a context working while the course is not restricted', async () => {
    const participant = await createParticipant('legacy')
    const signedLtiData = await launchToken({ label: 'legacy' })

    const result = await loginParticipantWithLti(
      { signedLtiData, courseId },
      createCtx()
    )

    expect(result?.participant.id).toBe(participant.id)
    expect(await prisma.courseLtiContext.count({ where: { courseId } })).toBe(0)
  })

  it('logs in and joins from an allowed context once the course is restricted', async () => {
    await allowContext('ctx-allowed')
    const participant = await createParticipant('allowed')
    const signedLtiData = await launchToken({
      label: 'allowed',
      contextId: 'ctx-allowed',
    })

    const result = await loginParticipantWithLti(
      { signedLtiData, courseId },
      createCtx()
    )

    expect(result?.participant.id).toBe(participant.id)
    const participation = await prisma.participation.findUnique({
      where: {
        courseId_participantId: { courseId, participantId: participant.id },
      },
    })
    expect(participation).not.toBeNull()
  })

  it('rejects another context without linking or enrolling, and records it as pending', async () => {
    await allowContext('ctx-allowed')
    const participant = await createParticipant('foreign')
    const signedLtiData = await launchToken({
      label: 'foreign',
      contextId: 'ctx-foreign',
      contextTitle: 'Some other course',
    })

    await expectContextRejected(
      loginParticipantWithLti({ signedLtiData, courseId }, createCtx())
    )

    expect(
      await prisma.participantAccount.count({
        where: { ssoId: ssoIdFor('foreign') },
      })
    ).toBe(0)
    expect(
      await prisma.participation.count({
        where: { participantId: participant.id },
      })
    ).toBe(0)
    const pending = await prisma.courseLtiContext.findUnique({
      where: { courseId_contextId: { courseId, contextId: 'ctx-foreign' } },
    })
    expect(pending?.status).toBe('PENDING')
    expect(pending?.title).toBe('Some other course')
  })

  it('rejects launches without a context once the course is restricted', async () => {
    await allowContext('ctx-allowed')
    await createParticipant('no-context')
    const signedLtiData = await launchToken({ label: 'no-context' })

    await expectContextRejected(
      loginParticipantWithLti({ signedLtiData, courseId }, createCtx())
    )
  })

  it('does not restrict logins that are not tied to a course', async () => {
    await allowContext('ctx-allowed')
    const participant = await createParticipant('no-course')
    const signedLtiData = await launchToken({
      label: 'no-course',
      contextId: 'ctx-foreign',
    })

    const result = await loginParticipantWithLti({ signedLtiData }, createCtx())

    expect(result?.participant.id).toBe(participant.id)
  })

  it('auto-approves a new context of a restricted course launched by its lecturer as instructor', async () => {
    await allowContext('ctx-allowed')
    const signedLtiData = await launchToken({
      label: 'lecturer',
      email: OWNER_EMAIL.toUpperCase(),
      contextId: 'ctx-new-element',
      roles: [INSTRUCTOR],
    })

    // the lecturer has no participant account, so the login itself fails
    // after the context check, but the context is approved
    const result = await loginParticipantWithLti(
      { signedLtiData, courseId },
      createCtx()
    )

    expect(result).toBeNull()
    const context = await prisma.courseLtiContext.findUnique({
      where: {
        courseId_contextId: { courseId, contextId: 'ctx-new-element' },
      },
    })
    expect(context).toMatchObject({ status: 'ALLOWED', autoApproved: true })
  })

  it('keeps the lecturer auto-approval when a parallel student launch inserted the context first', async () => {
    await allowContext('ctx-allowed')
    // the student launch wins the insert race: the row exists as PENDING,
    // but the lecturer launch read it as missing a moment earlier
    await prisma.courseLtiContext.create({
      data: { courseId, contextId: 'ctx-raced', status: 'PENDING' },
    })
    const ctx = createCtx()
    const delegate = prisma.courseLtiContext
    const findUnique = delegate.findUnique.bind(delegate)
    ctx.prisma = new Proxy(prisma, {
      get(target, prop, receiver) {
        if (prop === 'courseLtiContext') {
          return new Proxy(delegate, {
            get(model, key, modelReceiver) {
              if (key === 'findUnique') {
                return async (args: any) =>
                  args?.where?.courseId_contextId?.contextId === 'ctx-raced'
                    ? null
                    : findUnique(args)
              }
              return Reflect.get(model, key, modelReceiver)
            },
          })
        }
        return Reflect.get(target, prop, receiver)
      },
    }) as any

    const signedLtiData = await launchToken({
      label: 'lecturer-raced',
      email: OWNER_EMAIL,
      contextId: 'ctx-raced',
      roles: [INSTRUCTOR],
    })
    await loginParticipantWithLti({ signedLtiData, courseId }, ctx)

    const context = await prisma.courseLtiContext.findUnique({
      where: { courseId_contextId: { courseId, contextId: 'ctx-raced' } },
    })
    expect(context).toMatchObject({ status: 'ALLOWED', autoApproved: true })
  })

  it('does not auto-approve an instructor who is not a lecturer of the course', async () => {
    await allowContext('ctx-allowed')
    await createParticipant('other-instructor')
    const signedLtiData = await launchToken({
      label: 'other-instructor',
      contextId: 'ctx-other',
      roles: [INSTRUCTOR],
    })

    await expectContextRejected(
      loginParticipantWithLti({ signedLtiData, courseId }, createCtx())
    )
    const context = await prisma.courseLtiContext.findUnique({
      where: { courseId_contextId: { courseId, contextId: 'ctx-other' } },
    })
    expect(context?.status).toBe('PENDING')
  })

  it('does not auto-approve the course lecturer with a learner role', async () => {
    await allowContext('ctx-allowed')
    const signedLtiData = await launchToken({
      label: 'lecturer-learner',
      email: OWNER_EMAIL,
      contextId: 'ctx-learner',
      roles: [LEARNER],
    })

    await expectContextRejected(
      loginParticipantWithLti({ signedLtiData, courseId }, createCtx())
    )
  })

  it('does not auto-approve while the course is not restricted, so a first lecturer launch cannot lock out other elements', async () => {
    const signedLtiData = await launchToken({
      label: 'lecturer-open',
      email: OWNER_EMAIL,
      contextId: 'ctx-open-instructor',
      roles: [INSTRUCTOR],
    })

    await loginParticipantWithLti({ signedLtiData, courseId }, createCtx())

    expect(
      await prisma.courseLtiContext.count({
        where: { courseId, status: 'ALLOWED' },
      })
    ).toBe(0)
  })

  it('refuses LTI account creation from a context that is not allowed', async () => {
    await allowContext('ctx-allowed')
    const signedLtiData = await launchToken({
      label: 'create',
      contextId: 'ctx-foreign',
    })

    const result = await createParticipantAccount(
      {
        email: emailFor('create'),
        username: usernameFor('create'),
        password: 'password123',
        isProfilePublic: true,
        courseId,
        signedLtiData,
        dataUse: validDataUse,
      },
      createCtx()
    )

    expect(result).toBeNull()
    expect(
      await prisma.participant.count({
        where: { email: emailFor('create') },
      })
    ).toBe(0)
  })

  it('stops recording new pending contexts at the per-course cap', async () => {
    await prisma.courseLtiContext.createMany({
      data: Array.from(
        { length: MAX_PENDING_LTI_CONTEXTS_PER_COURSE },
        (_, ix) => ({ courseId, contextId: `ctx-pending-${ix}` })
      ),
    })
    await createParticipant('cap')
    const signedLtiData = await launchToken({
      label: 'cap',
      contextId: 'ctx-over-cap',
    })

    await loginParticipantWithLti({ signedLtiData, courseId }, createCtx())

    expect(await prisma.courseLtiContext.count({ where: { courseId } })).toBe(
      MAX_PENDING_LTI_CONTEXTS_PER_COURSE
    )
  })
})
