import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@klicker-uzh/prisma/client'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest'
import type { ArtifactReplyRequest } from '../src/services/artifactReplies'

const { generateText } = vi.hoisted(() => ({ generateText: vi.fn() }))
vi.mock('ai', async (importOriginal) => ({
  ...(await importOriginal<typeof import('ai')>()),
  generateText,
}))

const describePostgres =
  process.env.CHAT_ACCOUNT_USAGE_INTEGRATION === '1' ? describe : describe.skip
const OWNER_ID = randomUUID()
const COURSE_ID = randomUUID()
const CHATBOT_ID = randomUUID()
const PARTICIPANT_ID = randomUUID()
const ARTIFACT_ID = randomUUID()
const TEST_KEY = `artifact-reply-${OWNER_ID.slice(0, 8)}`
const QUESTION = 'synthetic question of a student'

let prisma: PrismaClient
let service: typeof import('../src/services/artifactReplies')

const request = (
  overrides: Partial<ArtifactReplyRequest> = {}
): ArtifactReplyRequest => ({
  courseArtifactId: ARTIFACT_ID,
  requestId: randomUUID(),
  instructions: 'You are a synthetic negotiator.',
  messages: [{ role: 'user', content: QUESTION }],
  ...overrides,
})

async function reply(overrides: Partial<ArtifactReplyRequest> = {}) {
  const chatbot = await prisma.chatbot.findUniqueOrThrow({
    where: { id: CHATBOT_ID },
    include: { owner: true },
  })
  return service.replyInArtifact({
    chatbot,
    participantId: PARTICIPANT_ID,
    request: request(overrides),
  })
}

const readState = async () => {
  const [credits, account, replies] = await Promise.all([
    prisma.chatUsageCredits.findFirstOrThrow({
      where: { participantId: PARTICIPANT_ID, chatbotId: CHATBOT_ID },
    }),
    prisma.chatAccountUsage.findMany({ where: { ownerId: OWNER_ID } }),
    prisma.courseArtifactReply.findMany({
      where: { participantId: PARTICIPANT_ID },
    }),
  ])
  return { credits: Number(credits.current), account, replies }
}

async function cleanup() {
  const { requireDisposableDatabase } = await import('@klicker-uzh/prisma')
  await requireDisposableDatabase(prisma)
  await prisma.participant.deleteMany({ where: { id: PARTICIPANT_ID } })
  await prisma.user.deleteMany({ where: { id: OWNER_ID } })
}

describePostgres('AI replies inside artifacts', () => {
  beforeAll(async () => {
    vi.stubEnv('CHAT_ACCOUNT_USAGE_ENFORCEMENT_ENABLED', 'false')
    vi.stubEnv('OPENAI_BASE_URL', 'http://litellm.invalid')
    vi.stubEnv('OPENAI_API_KEY', 'synthetic')
    vi.stubEnv('CHAT_PRIMARY_MODEL_ID', 'auto')
    vi.stubEnv(
      'CHAT_MODEL_REGISTRY_JSON',
      JSON.stringify([
        {
          id: 'auto',
          deploymentId: 'auto',
          name: 'Auto',
          usageClass: 'BASE',
          usesResponsesApi: true,
          maxOutputTokens: 4096,
          cost: { input: 100, output: 1000 },
        },
        {
          id: 'gpt-6-luna',
          deploymentId: 'gpt-6-luna',
          name: 'Luna',
          fallback: true,
          usageClass: 'BASE',
          maxOutputTokens: 4096,
          cost: { input: 0, output: 0 },
        },
      ])
    )
    ;({ prisma } = await import('@klicker-uzh/prisma'))
    service = await import('../src/services/artifactReplies')
    await cleanup()
    await prisma.user.create({
      data: {
        id: OWNER_ID,
        email: `${TEST_KEY}@example.invalid`,
        shortname: TEST_KEY,
        aiFeaturesEnabled: true,
      },
    })
    await prisma.course.create({
      data: {
        id: COURSE_ID,
        name: TEST_KEY,
        displayName: 'Synthetic artifact course',
        authType: 'SSO',
        startDate: new Date('2026-08-15'),
        endDate: new Date('2027-08-15'),
        groupDeadlineDate: new Date('2027-02-15'),
        ownerId: OWNER_ID,
      },
    })
    await prisma.chatbot.create({
      data: {
        id: CHATBOT_ID,
        name: 'Synthetic artifact chatbot',
        ownerId: OWNER_ID,
        courseId: COURSE_ID,
        creditInitialCredits: 10,
        creditMaxCredits: 10,
      },
    })
    await prisma.participant.create({
      data: {
        id: PARTICIPANT_ID,
        username: TEST_KEY,
        password: randomUUID(),
      },
    })
    await prisma.courseArtifact.create({
      data: {
        id: ARTIFACT_ID,
        courseId: COURSE_ID,
        title: 'Synthetic artifact',
        artifactId: randomUUID(),
        revisionId: randomUUID(),
        deploymentId: randomUUID(),
        addedById: OWNER_ID,
      },
    })
  }, 60_000)

  beforeEach(async () => {
    await prisma.courseArtifactReply.deleteMany({
      where: { participantId: PARTICIPANT_ID },
    })
    await prisma.chatUsageCredits.deleteMany({
      where: { participantId: PARTICIPANT_ID },
    })
    await prisma.chatAccountUsage.deleteMany({ where: { ownerId: OWNER_ID } })
    await prisma.chatAccountUsage.create({
      data: {
        ownerId: OWNER_ID,
        usageClass: 'BASE',
        monthStart: (await import('@klicker-uzh/util')).getZurichMonthStart(
          new Date()
        ),
        budgetCredits: 100,
        usedCredits: 0,
      },
    })
    generateText.mockReset()
    generateText.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
      return {
        text: ' synthetic answer ',
        usage: { inputTokens: 1000, outputTokens: 400 },
      }
    })
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    if (!prisma) return
    await cleanup()
    await prisma.$disconnect()
  }, 60_000)

  test('charges the student and the course budget once per reply', async () => {
    expect(await reply()).toEqual({ text: 'synthetic answer' })

    const { credits, account, replies } = await readState()
    expect(credits).toBeCloseTo(9.5)
    expect(Number(account[0]?.usedCredits)).toBeCloseTo(0.5)
    expect(replies).toHaveLength(1)
    expect(Number(replies[0]?.creditsUsed)).toBeCloseTo(0.5)
  })

  test('answers and charges one of several parallel requests', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => reply()))

    expect(results.filter((result) => 'text' in result)).toHaveLength(1)
    expect(
      results.filter(
        (result) => 'refusal' in result && result.refusal === 'busy'
      )
    ).toHaveLength(5)
    expect(generateText).toHaveBeenCalledTimes(1)
    expect((await readState()).credits).toBeCloseTo(9.5)
  })

  test('does not repeat or charge a request that arrives again', async () => {
    const requestId = randomUUID()
    const parallel = await Promise.all([
      reply({ requestId }),
      reply({ requestId }),
    ])
    expect(parallel.filter((result) => 'text' in result)).toHaveLength(1)
    expect(await reply({ requestId })).toEqual({ refusal: 'duplicate' })
    expect(generateText).toHaveBeenCalledTimes(1)
    expect((await readState()).credits).toBeCloseTo(9.5)
  })

  test('does not charge a failed call and allows the next one', async () => {
    generateText.mockRejectedValueOnce(new Error('synthetic failure'))
    expect(await reply()).toEqual({ refusal: 'unavailable' })
    expect((await readState()).credits).toBeCloseTo(10)
    expect(await reply()).toEqual({ text: 'synthetic answer' })
  })

  test('uses the fallback model once the credits are used up', async () => {
    generateText.mockResolvedValueOnce({
      text: 'long answer',
      usage: { inputTokens: 0, outputTokens: 20_000 },
    })
    await reply()
    expect((await readState()).credits).toBeLessThanOrEqual(0)
    await reply()
    expect(
      generateText.mock.calls.map(([options]) => options.model.modelId)
    ).toEqual(['auto', 'gpt-6-luna'])
  })

  test('sees credits that another reply spent just before', async () => {
    const { CreditsService } = await import('../src/services/credits')
    const read = CreditsService.getUserCredits.bind(CreditsService)
    let claimed = 0
    const spy = vi
      .spyOn(CreditsService, 'getUserCredits')
      .mockImplementation(async (...args) => {
        claimed = await prisma.courseArtifactReply.count({
          where: { participantId: PARTICIPANT_ID, finishedAt: null },
        })
        return read(...args)
      })
    await reply()
    spy.mockRestore()
    // the balance is read only while no other reply can be running
    expect(claimed).toBe(1)
  })

  test('keeps no claim when there is no model to answer', async () => {
    await prisma.user.update({
      where: { id: OWNER_ID },
      data: { aiFeaturesEnabled: false },
    })
    try {
      expect(await reply()).toEqual({ refusal: 'unavailable' })
      expect(
        await prisma.courseArtifactReply.count({
          where: { participantId: PARTICIPANT_ID },
        })
      ).toBe(0)
    } finally {
      await prisma.user.update({
        where: { id: OWNER_ID },
        data: { aiFeaturesEnabled: true },
      })
    }
  })

  test('stops a page that asks in a loop', async () => {
    await prisma.courseArtifactReply.createMany({
      data: Array.from({ length: 40 }, () => ({
        id: randomUUID(),
        courseArtifactId: ARTIFACT_ID,
        chatbotId: CHATBOT_ID,
        participantId: PARTICIPANT_ID,
        finishedAt: new Date(),
      })),
    })
    expect(await reply()).toEqual({ refusal: 'limit' })
    expect(generateText).not.toHaveBeenCalled()
  })

  test('stores the charge but not the conversation', async () => {
    vi.stubEnv('CHAT_OPENAI_STORE_RESPONSES', 'true')
    await reply()
    vi.stubEnv('CHAT_OPENAI_STORE_RESPONSES', 'false')
    expect(generateText.mock.calls[0]![0].providerOptions.openai).toMatchObject(
      { store: false }
    )
    const { replies } = await readState()
    expect(JSON.stringify(replies)).not.toMatch(/synthetic/)
    expect(
      await prisma.chatThread.count({
        where: { participantId: PARTICIPANT_ID },
      })
    ).toBe(0)
  })
})
