import {
  ChatbotStatus,
  CreditResetPeriod,
  PermissionLevel,
  UserRole,
} from '@klicker-uzh/prisma/client'
import type { ContextWithUser } from '../src/lib/context.js'
import * as service from '../src/services/chatbots.js'
import * as responseExamples from '../src/services/responseExamples.js'
import { createUserGroup, shareObject } from '../src/services/sharing.js'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from './helpers.js'
import { userTwo } from './userData.js'

describe('chatbot authoring revision transitions', () => {
  let dependencies: Awaited<ReturnType<typeof initializePrisma>>
  let owner: ContextWithUser
  let editor: ContextWithUser
  let admin: ContextWithUser

  beforeAll(async () => {
    dependencies = await initializePrisma()
    // Own the initial state: leftovers from a previous local run or browser
    // seed would otherwise break the first test's fixture setup.
    await testCleanup(dependencies.prisma)
  })
  beforeEach(async () => {
    const contexts = await testInitialization(
      dependencies.prisma,
      dependencies.hatchet,
      dependencies.emitter
    )
    owner = {
      ...contexts.userOneCtx,
      featureFlags: {
        ...contexts.userOneCtx.featureFlags,
        isEnabled: vi.fn((key) => key === 'ai-beta'),
      } as NonNullable<ContextWithUser['featureFlags']>,
    }
    editor = {
      ...contexts.userTwoCtx,
      featureFlags: owner.featureFlags,
    }
    await dependencies.prisma.user.update({
      where: { id: editor.user.sub },
      data: { aiFeaturesEnabled: true },
    })
    admin = {
      ...editor,
      user: { ...contexts.userTwoCtx.user, role: UserRole.ADMIN },
    }
    await dependencies.prisma.user.update({
      where: { id: owner.user.sub },
      // The built-in model registry classifies Auto as advanced.
      data: {
        aiFeaturesEnabled: true,
        aiSubscriptionTier: 'ADVANCED',
        aiChatbotCostCenter: 'KST-1',
      },
    })
  })
  afterEach(async () => {
    await testCleanup(dependencies.prisma)
  })
  afterAll(async () => {
    await dependencies.prisma.$disconnect()
  })

  async function seed(status: ChatbotStatus = ChatbotStatus.PUBLISHED) {
    const course = await seedCourse({}, owner)
    const disclaimer = await dependencies.prisma.chatbotDisclaimer.create({
      data: {
        name: 'Synthetic revision disclaimer',
        title: 'Synthetic title',
        introText: 'Synthetic introduction.',
        ownerId: owner.user.sub,
      },
    })
    return dependencies.prisma.chatbot.create({
      data: {
        ownerId: owner.user.sub,
        courseId: course.id,
        name: 'Synthetic revision bot',
        status,
        disclaimerId: disclaimer.id,
        publishedAt:
          status === ChatbotStatus.PUBLISHED
            ? new Date('2026-01-01T12:00:00Z')
            : null,
        creditInitialCredits: 10,
        creditResetAmount: 10,
        creditMaxCredits: 100,
      },
    })
  }
  async function grantChatbotPermission(
    chatbotId: string,
    permissionLevel: PermissionLevel
  ) {
    return await dependencies.prisma.permission.create({
      data: {
        permissionLevel,
        userId: editor.user.sub,
        chatbotId,
      },
    })
  }
  const read = (id: string) =>
    dependencies.prisma.chatbot.findUniqueOrThrow({ where: { id } })
  const submit = (id: string, version: number, actor = owner) =>
    service.submitChatbotRevision(
      {
        chatbotId: id,
        expectedRevisionVersion: version,
        useCase: 'Synthetic course support',
        expectedStudentCount: 20,
      },
      actor
    )

  it('saves multiple typed sections atomically with one version increment', async () => {
    const bot = await seed()
    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          metadata: {
            name: 'Revised together',
            description: 'Synthetic description',
          },
          modelPolicy: { modelSelection: false, allowedModelIds: ['auto'] },
          standardModeConfig: {
            tutorEnabled: true,
            explainerEnabled: false,
            quizzerEnabled: true,
          },
          creditPolicy: {
            creditInitialCredits: 5,
            creditResetPeriod: CreditResetPeriod.DAILY,
            creditResetAmount: 5,
            creditMaxCredits: 5,
          },
          disclaimer: {
            title: 'Replacement title',
            introText: 'Replacement introduction.',
          },
        },
      },
      owner
    )
    expect(saved?.revisionVersion).toBe(1)
    const stored = await read(bot.id)
    expect(stored).toMatchObject({
      name: bot.name,
      disclaimerId: bot.disclaimerId,
      creditInitialCredits: bot.creditInitialCredits,
      revisionVersion: 1,
      draftConfig: {
        name: 'Revised together',
        description: 'Synthetic description',
        modelSelection: false,
        allowedModelIds: ['auto'],
        standardModeConfig: {
          tutorEnabled: true,
          explainerEnabled: false,
          quizzerEnabled: true,
        },
        creditInitialCredits: 5,
        creditResetPeriod: CreditResetPeriod.DAILY,
        creditResetAmount: 5,
        creditMaxCredits: 5,
        disclaimerTitle: 'Replacement title',
      },
    })
    const draft = stored.draftConfig as { disclaimerId: string }
    expect(draft.disclaimerId).not.toBe(bot.disclaimerId)
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: {
          disclaimer: {
            title: 'Replacement title',
            introText: 'Replacement introduction.',
          },
        },
      },
      owner
    )
    expect(await read(bot.id)).toMatchObject({
      revisionVersion: 2,
      draftConfig: { disclaimerId: draft.disclaimerId },
    })
  })

  it('preserves omitted revision sections and distinguishes metadata clearing', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          metadata: {
            description: 'Synthetic description',
            avatar: 'synthetic.svg',
          },
        },
      },
      owner
    )
    const before = await read(bot.id)
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: { metadata: { description: null } },
      },
      owner
    )
    expect((await read(bot.id)).draftConfig).toEqual({
      ...(before.draftConfig as object),
      description: null,
    })
    for (const input of [
      {},
      { metadata: {} },
      { metadata: { name: null } },
      { creditPolicy: null },
      { disclaimer: null },
    ]) {
      await expect(
        service.saveChatbotRevision(
          { chatbotId: bot.id, expectedRevisionVersion: 2, input },
          owner
        )
      ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    }
    expect((await read(bot.id)).revisionVersion).toBe(2)
  })

  it('rolls back every section and replacement disclaimer on a failed save', async () => {
    const bot = await seed()
    const count = () =>
      dependencies.prisma.chatbotDisclaimer.count({
        where: { ownerId: owner.user.sub },
      })
    const beforeCount = await count()
    const before = await read(bot.id)
    // The invalid name is rejected after the replacement is created in the transaction.
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: 0,
          input: {
            metadata: { name: '' },
            disclaimer: {
              title: 'Replacement title',
              introText: 'Replacement introduction.',
            },
          },
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    expect(await read(bot.id)).toEqual(before)
    expect(await count()).toBe(beforeCount)
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: 0,
          input: {
            metadata: { name: 'Valid name' },
            creditPolicy: {
              creditInitialCredits: -1,
              creditResetPeriod: CreditResetPeriod.DAILY,
              creditResetAmount: 5,
              creditMaxCredits: 5,
            },
          },
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    expect(await read(bot.id)).toEqual(before)
  })

  it('fences unified saves by owner, required version, and pending state', async () => {
    const bot = await seed()
    const input = { metadata: { name: 'Revised together' } }
    expect(
      await service.saveChatbotRevision(
        { chatbotId: bot.id, expectedRevisionVersion: 0, input },
        admin
      )
    ).toBeNull()
    await service.saveChatbotRevision(
      { chatbotId: bot.id, expectedRevisionVersion: 0, input },
      owner
    )
    await expect(
      service.saveChatbotRevision(
        { chatbotId: bot.id, expectedRevisionVersion: 0, input },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_EDIT_CONFLICT' } })
    await submit(bot.id, 1)
    const pending = await read(bot.id)
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: pending.revisionVersion,
          input,
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_NOT_EDITABLE' } })
    expect(await read(bot.id)).toEqual(pending)
  })

  it('stages metadata writes and approves only the submitted version', async () => {
    const bot = await seed()
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: 1,
          input: { metadata: { name: 'Stale' } },
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_EDIT_CONFLICT' } })
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { metadata: { name: 'Revised' } },
      },
      owner
    )
    expect(await read(bot.id)).toMatchObject({
      name: bot.name,
      revisionVersion: 1,
      draftConfig: { name: 'Revised' },
    })
    await submit(bot.id, 1)
    const pending = await read(bot.id)
    expect(pending.status).toBe(ChatbotStatus.PUBLISHED)
    expect(
      await service.getChatbotPendingRevision({ id: bot.id }, admin)
    ).toMatchObject({ version: pending.revisionVersion, name: 'Revised' })
    await expect(
      service.approveChatbotRevision(
        { id: bot.id, expectedRevisionVersion: 1 },
        admin
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_EDIT_CONFLICT' } })
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: pending.revisionVersion },
      admin
    )
    expect(await read(bot.id)).toMatchObject({
      name: 'Revised',
      status: ChatbotStatus.PUBLISHED,
      publishedAt: bot.publishedAt,
      draftConfig: null,
      revisionStatus: null,
    })
  })

  it('stages every configuration section until exact-version approval', async () => {
    const bot = await seed()
    const writes = [
      {
        modelPolicy: { modelSelection: false, allowedModelIds: ['auto'] },
      },
      {
        standardModeConfig: {
          tutorEnabled: true,
          explainerEnabled: false,
          quizzerEnabled: true,
          courseName: 'Synthetic course',
          subjectDomain: 'Synthetic subject',
          languageOfInstruction: 'en' as const,
          scopeNote: 'Synthetic scope',
        },
      },
      {
        creditPolicy: {
          creditInitialCredits: 25,
          creditResetAmount: 15,
          creditMaxCredits: 50,
          creditResetPeriod: CreditResetPeriod.DAILY,
        },
      },
    ]
    for (const [version, input] of writes.entries()) {
      await service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: version,
          input,
        },
        owner
      )
      const row = await read(bot.id)
      expect(row).toMatchObject({
        modelSelection: bot.modelSelection,
        allowedModelIds: bot.allowedModelIds,
        standardModeConfig: bot.standardModeConfig,
        creditInitialCredits: bot.creditInitialCredits,
        creditResetAmount: bot.creditResetAmount,
        creditMaxCredits: bot.creditMaxCredits,
        creditResetPeriod: bot.creditResetPeriod,
        revisionVersion: version + 1,
      })
    }
    await submit(bot.id, 3)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 4 },
      admin
    )
    expect(await read(bot.id)).toMatchObject({
      modelSelection: false,
      allowedModelIds: ['auto'],
      standardModeConfig: { tutorEnabled: true, explainerEnabled: false },
      creditInitialCredits: 25,
      creditResetAmount: 15,
      creditMaxCredits: 50,
      creditResetPeriod: CreditResetPeriod.DAILY,
      publishedAt: bot.publishedAt,
      draftConfig: null,
    })
  })

  it('stages answer preferences until approval and preserves a disabled value', async () => {
    const bot = await seed()
    expect(bot.answerPreferencesEnabled).toBe(true)

    const staged = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          modelPolicy: {
            modelSelection: false,
            allowedModelIds: ['auto'],
            answerPreferencesEnabled: false,
          },
        },
      },
      owner
    )
    expect(staged?.answerPreferencesEnabled).toBe(true)
    expect(staged?.authoringRevision).toMatchObject({
      answerPreferencesEnabled: false,
      modelSelection: false,
    })
    expect(await read(bot.id)).toMatchObject({
      answerPreferencesEnabled: true,
      draftConfig: {
        answerPreferencesEnabled: false,
        modelSelection: false,
      },
    })

    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: { metadata: { description: 'Unrelated revision change' } },
      },
      owner
    )
    const resaved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 2,
        input: {
          modelPolicy: { modelSelection: false, allowedModelIds: ['auto'] },
        },
      },
      owner
    )
    expect(resaved?.authoringRevision).toMatchObject({
      description: 'Unrelated revision change',
      answerPreferencesEnabled: false,
    })
    expect(await read(bot.id)).toMatchObject({
      answerPreferencesEnabled: true,
      draftConfig: {
        description: 'Unrelated revision change',
        answerPreferencesEnabled: false,
      },
    })

    await submit(bot.id, 3)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 4 },
      admin
    )
    expect(await read(bot.id)).toMatchObject({
      answerPreferencesEnabled: false,
      draftConfig: null,
    })
  })

  it('requires the interactive-explanations flag to turn the setting on', async () => {
    const bot = await seed()
    expect(bot.interactiveExplanationsEnabled).toBe(false)
    const input = {
      modelPolicy: {
        modelSelection: false,
        allowedModelIds: ['auto'],
        interactiveExplanationsEnabled: true,
      },
    }

    await expect(
      service.saveChatbotRevision(
        { chatbotId: bot.id, expectedRevisionVersion: 0, input },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
    expect((await read(bot.id)).draftConfig).toBeNull()

    const flagged: ContextWithUser = {
      ...owner,
      featureFlags: {
        ...owner.featureFlags,
        isEnabled: (key: string) =>
          key === 'ai-beta' || key === 'interactive-explanations',
      } as NonNullable<ContextWithUser['featureFlags']>,
    }
    const staged = await service.saveChatbotRevision(
      { chatbotId: bot.id, expectedRevisionVersion: 0, input },
      flagged
    )
    expect(staged?.authoringRevision).toMatchObject({
      interactiveExplanationsEnabled: true,
    })

    // Turning it off never needs the flag.
    const disabled = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: {
          modelPolicy: {
            ...input.modelPolicy,
            interactiveExplanationsEnabled: false,
          },
        },
      },
      owner
    )
    expect(disabled?.authoringRevision).toMatchObject({
      interactiveExplanationsEnabled: false,
    })
  })

  it('serializes competing saves and freezes pending content', async () => {
    const bot = await seed()
    const results = await Promise.allSettled(
      ['First', 'Second'].map((name) =>
        service.saveChatbotRevision(
          {
            chatbotId: bot.id,
            expectedRevisionVersion: 0,
            input: { metadata: { name } },
          },
          owner
        )
      )
    )
    expect(
      results.filter((result) => result.status === 'fulfilled')
    ).toHaveLength(1)
    expect(
      results.filter((result) => result.status === 'rejected')
    ).toHaveLength(1)
    await submit(bot.id, 1)
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: 2,
          input: { metadata: { name: 'Late' } },
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_NOT_EDITABLE' } })
  })

  it('allows only one approval or withdrawal of the submitted version', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { metadata: { name: 'Concurrent revision' } },
      },
      owner
    )
    await submit(bot.id, 1)
    const outcomes = await Promise.allSettled([
      service.approveChatbotRevision(
        { id: bot.id, expectedRevisionVersion: 2 },
        admin
      ),
      service.withdrawChatbotRevision(
        { chatbotId: bot.id, expectedRevisionVersion: 2 },
        owner
      ),
    ])
    expect(
      outcomes.filter((result) => result.status === 'fulfilled')
    ).toHaveLength(1)
    expect(
      outcomes.filter((result) => result.status === 'rejected')
    ).toHaveLength(1)
    const row = await read(bot.id)
    expect(row).toMatchObject({
      status: ChatbotStatus.PUBLISHED,
      revisionVersion: 3,
    })
    if (outcomes[0]?.status === 'fulfilled') {
      expect(row).toMatchObject({
        name: 'Concurrent revision',
        draftConfig: null,
      })
    } else {
      expect(row).toMatchObject({
        name: bot.name,
        draftConfig: { name: 'Concurrent revision' },
        revisionStatus: ChatbotStatus.DRAFT,
      })
    }
  })

  it('uses the revision version for sequential disclaimer saves', async () => {
    const bot = await seed()

    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: bot.revisionVersion,
        input: {
          disclaimer: {
            expectedDisclaimerId: bot.disclaimerId,
            title: 'First replacement',
            introText: 'First replacement introduction.',
          },
        },
      },
      owner
    )
    const first = await read(bot.id)
    expect(first).toMatchObject({
      disclaimerId: bot.disclaimerId,
      revisionStatus: ChatbotStatus.DRAFT,
      revisionVersion: 1,
      draftConfig: {
        disclaimerTitle: 'First replacement',
        disclaimerIntroText: 'First replacement introduction.',
      },
    })

    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: first.revisionVersion,
        input: {
          disclaimer: {
            expectedDisclaimerId: first.draftConfig?.disclaimerId as string,
            title: 'Second replacement',
            introText: 'Second replacement introduction.',
          },
        },
      },
      owner
    )
    const second = await read(bot.id)
    expect(second).toMatchObject({
      disclaimerId: bot.disclaimerId,
      revisionStatus: ChatbotStatus.DRAFT,
      revisionVersion: 2,
      draftConfig: {
        disclaimerTitle: 'Second replacement',
        disclaimerIntroText: 'Second replacement introduction.',
      },
    })
    expect(second.draftConfig?.disclaimerId).not.toBe(bot.disclaimerId)

    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: second.revisionVersion,
          input: {
            disclaimer: {
              expectedDisclaimerId: bot.disclaimerId,
              title: 'Stale replacement',
              introText: 'Stale replacement introduction.',
            },
          },
        },
        owner
      )
    ).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_DISCLAIMER_CONFLICT' },
    })
    expect(await read(bot.id)).toMatchObject({
      disclaimerId: bot.disclaimerId,
      revisionVersion: 2,
      draftConfig: { disclaimerTitle: 'Second replacement' },
    })
  })

  it('leaves a changed disclaimer unlinked until approval', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          disclaimer: {
            expectedDisclaimerId: bot.disclaimerId,
            title: 'Replacement',
            introText: 'Synthetic replacement.',
          },
        },
      },
      owner
    )
    const staged = await read(bot.id)
    expect(staged.disclaimerId).toBe(bot.disclaimerId)
    expect(staged.draftConfig?.disclaimerId).not.toBe(bot.disclaimerId)
    await submit(bot.id, 1)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 2 },
      admin
    )
    expect((await read(bot.id)).disclaimerId).toBe(
      staged.draftConfig?.disclaimerId
    )
    expect(
      await dependencies.prisma.chatbotDisclaimer.findUnique({
        where: { id: bot.disclaimerId! },
      })
    ).not.toBeNull()
  })

  it('blocks paused approval and requires an administrator with live publishing capability', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { metadata: { name: 'Revised' } },
      },
      owner
    )
    await submit(bot.id, 1)
    await expect(
      service.approveChatbotRevision(
        { id: bot.id, expectedRevisionVersion: 2 },
        owner
      )
    ).rejects.toThrow('Not authorized')
    await dependencies.prisma.user.update({
      where: { id: owner.user.sub },
      data: { aiFeaturesEnabled: false },
    })
    await expect(
      service.approveChatbotRevision(
        { id: bot.id, expectedRevisionVersion: 2 },
        admin
      )
    ).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_PUBLISHING_NOT_AUTHORIZED' },
    })
    await dependencies.prisma.user.update({
      where: { id: owner.user.sub },
      data: { aiFeaturesEnabled: true },
    })
    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: { status: ChatbotStatus.PAUSED },
    })
    await expect(
      service.approveChatbotRevision(
        { id: bot.id, expectedRevisionVersion: 2 },
        admin
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_NOT_EDITABLE' } })
    expect((await read(bot.id)).status).toBe(ChatbotStatus.PAUSED)
  })

  it('blocks withdrawal when the ai-beta flag is revoked', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { metadata: { name: 'Revised' } },
      },
      owner
    )
    await submit(bot.id, 1)

    const revokedOwner: ContextWithUser = {
      ...owner,
      featureFlags: {
        ...owner.featureFlags,
        isEnabled: () => false,
      } as NonNullable<ContextWithUser['featureFlags']>,
    }

    await expect(
      service.withdrawChatbotRevision(
        { chatbotId: bot.id, expectedRevisionVersion: 2 },
        revokedOwner
      )
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
    expect(await read(bot.id)).toMatchObject({
      status: ChatbotStatus.PUBLISHED,
      revisionStatus: ChatbotStatus.PENDING_APPROVAL,
      revisionVersion: 2,
    })
  })

  it('checks the owner cohort when an administrator approves retrieval activation', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          knowledgeGraphPolicy: { visible: false, retrievalEnabled: true },
        },
      },
      owner
    )
    await submit(bot.id, 1)
    const checked: string[] = []
    const denied = {
      ...admin,
      featureFlags: {
        ...admin.featureFlags,
        isEnabled: (_key: string, attrs: { id?: string }) => {
          checked.push(attrs.id ?? '')
          return false
        },
      } as NonNullable<ContextWithUser['featureFlags']>,
    }
    await expect(
      service.approveChatbotRevision(
        { id: bot.id, expectedRevisionVersion: 2 },
        denied
      )
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
    expect(checked).toEqual([owner.user.sub])
    expect((await read(bot.id)).knowledgeGraphRetrievalEnabled).toBe(false)
  })

  it('stages the knowledge-graph policy until approval', async () => {
    const bot = await seed()
    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          knowledgeGraphPolicy: { visible: true, retrievalEnabled: true },
        },
      },
      owner
    )
    expect(saved?.authoringRevision).toMatchObject({
      knowledgeGraphVisible: true,
      knowledgeGraphRetrievalEnabled: true,
    })
    // A published chatbot keeps serving its live columns until the revision is
    // approved, while the saved revision already carries the new policy.
    expect(await read(bot.id)).toMatchObject({
      knowledgeGraphVisible: bot.knowledgeGraphVisible,
      knowledgeGraphRetrievalEnabled: bot.knowledgeGraphRetrievalEnabled,
      draftConfig: {
        knowledgeGraphVisible: true,
        knowledgeGraphRetrievalEnabled: true,
      },
    })

    await submit(bot.id, 1)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 2 },
      admin
    )
    expect(await read(bot.id)).toMatchObject({
      knowledgeGraphVisible: true,
      knowledgeGraphRetrievalEnabled: true,
      draftConfig: null,
    })
  })

  it('inherits live flags for a revision that predates them', async () => {
    const bot = await seed()
    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: {
        answerPreferencesEnabled: false,
        knowledgeGraphVisible: true,
        knowledgeGraphRetrievalEnabled: true,
        revisionStatus: ChatbotStatus.DRAFT,
        revisionVersion: 1,
        // @ts-expect-error Persist the legacy shape to exercise compatibility.
        draftConfig: {
          name: 'Legacy revision',
          description: null,
          avatar: null,
          standardModeConfig: null,
          modelSelection: false,
          allowedModelIds: ['auto'],
          allowedReasoningEffortsByModel: null,
          creditInitialCredits: 10,
          creditResetPeriod: CreditResetPeriod.WEEKLY,
          creditResetAmount: 10,
          creditMaxCredits: 100,
          disclaimerTitle: 'Synthetic title',
          disclaimerIntroText: 'Synthetic introduction.',
          publicationUseCase: 'Synthetic course support',
          expectedStudentCount: 20,
        },
      },
    })

    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: { metadata: { description: 'Updated' } },
      },
      owner
    )
    expect(saved?.authoringRevision).toMatchObject({
      answerPreferencesEnabled: false,
      knowledgeGraphVisible: true,
      knowledgeGraphRetrievalEnabled: true,
    })
    const inherited = (await read(bot.id)).draftConfig as {
      answerPreferencesEnabled: boolean
      knowledgeGraphRetrievalEnabled: boolean
    }
    expect(inherited.answerPreferencesEnabled).toBe(false)
    expect(inherited.knowledgeGraphRetrievalEnabled).toBe(true)
  })

  it('rejects a non-boolean knowledge-graph policy value', async () => {
    const bot = await seed()
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: 0,
          input: {
            knowledgeGraphPolicy: {
              visible: 'yes',
              retrievalEnabled: false,
            } as never,
          },
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    expect((await read(bot.id)).revisionVersion).toBe(0)
  })

  it('rejects malformed stored revision flags', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { metadata: { description: 'Staged' } },
      },
      owner
    )
    const staged = await read(bot.id)
    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: {
        draftConfig: {
          ...(staged.draftConfig as object),
          // @ts-expect-error Persist malformed data to exercise runtime validation.
          knowledgeGraphVisible: 'yes',
        },
      },
    })
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: staged.revisionVersion,
          input: { metadata: { description: 'Next' } },
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })

    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: {
        draftConfig: {
          ...(staged.draftConfig as object),
          // @ts-expect-error Persist malformed data to exercise runtime validation.
          answerPreferencesEnabled: 'yes',
        },
      },
    })
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: staged.revisionVersion,
          input: { metadata: { description: 'Next' } },
        },
        owner
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
  })

  it('materializes an approved custom mode into the live column', async () => {
    const bot = await seed()
    const approvedWelcome = 'First synthetic welcome.\nAsk about interviews.'
    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          customModeConfig: {
            modes: [
              {
                name: 'Interview coach',
                description: 'Practices interview questions',
                personaText: 'You are an interview coach.',
                welcomeMessage: approvedWelcome,
              },
            ],
          },
        },
      },
      owner
    )
    const key = saved?.authoringRevision?.customModeConfig?.modes[0]?.key
    expect(key).toMatch(/^cm_/)
    expect(
      saved?.authoringRevision?.customModeConfig?.modes[0]?.welcomeMessage
    ).toBe(approvedWelcome)
    // A published chatbot keeps serving its live configuration until approval.
    expect((await read(bot.id)).customModeConfig).toBeNull()

    await submit(bot.id, 1)
    expect(
      await service.getChatbotPendingRevision({ id: bot.id }, admin)
    ).toMatchObject({
      customModeConfig: {
        modes: [
          {
            key,
            name: 'Interview coach',
            description: 'Practices interview questions',
            personaText: 'You are an interview coach.',
            welcomeMessage: approvedWelcome,
          },
        ],
      },
    })

    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 2 },
      admin
    )
    const approved = await read(bot.id)
    expect(approved.draftConfig).toBeNull()
    expect(approved.customModeConfig).toMatchObject({
      modes: [
        {
          key,
          name: 'Interview coach',
          description: 'Practices interview questions',
          personaText: 'You are an interview coach.',
          welcomeMessage: approvedWelcome,
        },
      ],
    })
  })

  it('submits and approves a custom-only revision while preserving its marker', async () => {
    const bot = await seed()
    const allOff = {
      tutorEnabled: false,
      explainerEnabled: false,
      quizzerEnabled: false,
      writingCoachEnabled: false,
      courseName: null,
      subjectDomain: null,
      languageOfInstruction: null,
      scopeNote: null,
    }
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { standardModeConfig: allOff },
      },
      owner
    )
    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: {
          customModeConfig: {
            modes: [
              {
                name: 'Interview coach',
                personaText: 'Ask one interview question at a time.',
              },
            ],
          },
        },
      },
      owner
    )
    const key = saved?.authoringRevision?.customModeConfig?.modes[0]?.key
    expect(key).toMatch(/^cm_/)
    expect(saveRevisionStandardMarker(await read(bot.id))).toBe(true)

    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 2,
        input: { metadata: { description: 'Synthetic custom-only bot' } },
      },
      owner
    )
    expect(saveRevisionStandardMarker(await read(bot.id))).toBe(true)
    expect((await read(bot.id)).standardModeConfig).toBeNull()

    await submit(bot.id, 3)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 4 },
      admin
    )

    const approved = await read(bot.id)
    expect(approved).toMatchObject({
      status: ChatbotStatus.PUBLISHED,
      revisionStatus: null,
      draftConfig: null,
      standardModeConfig: {
        ...allOff,
        explicitModeSelection: true,
      },
      customModeConfig: {
        modes: [{ key, name: 'Interview coach' }],
      },
    })

    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 5,
        input: {
          standardModeConfig: allOff,
          customModeConfig: { modes: [] },
        },
      },
      owner
    )
    await expect(submit(bot.id, 6)).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_MODE_REQUIRED' },
    })
    expect(await read(bot.id)).toMatchObject({
      standardModeConfig: {
        ...allOff,
        explicitModeSelection: true,
      },
      customModeConfig: {
        modes: [{ key, name: 'Interview coach' }],
      },
      revisionVersion: 6,
    })
  })

  it('accepts custom modes saved before the all-off standard flags', async () => {
    const bot = await seed()
    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          customModeConfig: {
            modes: [{ name: 'Case coach', personaText: 'Discuss one case.' }],
          },
        },
      },
      owner
    )
    const key = saved?.authoringRevision?.customModeConfig?.modes[0]?.key
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: {
          standardModeConfig: {
            tutorEnabled: false,
            explainerEnabled: false,
            quizzerEnabled: false,
            writingCoachEnabled: false,
          },
        },
      },
      owner
    )

    await submit(bot.id, 2)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 3 },
      admin
    )

    expect(await read(bot.id)).toMatchObject({
      standardModeConfig: { explicitModeSelection: true },
      customModeConfig: { modes: [{ key, name: 'Case coach' }] },
    })
  })

  it('does not publish a custom mode disabled by its legacy prompt entry', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          standardModeConfig: {
            tutorEnabled: false,
            explainerEnabled: false,
            quizzerEnabled: false,
            writingCoachEnabled: false,
          },
        },
      },
      owner
    )
    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 1,
        input: {
          customModeConfig: {
            modes: [{ name: 'Disabled coach', personaText: 'Stay concise.' }],
          },
        },
      },
      owner
    )
    const key = saved?.authoringRevision?.customModeConfig?.modes[0]?.key
    if (!key) throw new Error('Missing generated custom mode key')
    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: {
        systemPrompts: { [key]: { enabled: false } },
      },
    })

    await expect(submit(bot.id, 2)).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_MODE_REQUIRED' },
    })
    expect(await read(bot.id)).toMatchObject({
      standardModeConfig: null,
      customModeConfig: null,
      revisionStatus: ChatbotStatus.DRAFT,
      revisionVersion: 2,
    })
  })

  it('submits and approves Quizzer alone with no knowledge base', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          standardModeConfig: {
            tutorEnabled: false,
            explainerEnabled: false,
            quizzerEnabled: true,
            writingCoachEnabled: false,
          },
        },
      },
      owner
    )

    await submit(bot.id, 1)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 2 },
      admin
    )

    expect(await read(bot.id)).toMatchObject({
      status: ChatbotStatus.PUBLISHED,
      standardModeConfig: {
        tutorEnabled: false,
        explainerEnabled: false,
        quizzerEnabled: true,
        writingCoachEnabled: false,
        explicitModeSelection: true,
      },
      customModeConfig: null,
    })
    await expect(
      dependencies.prisma.kBChatbot.count({
        where: { chatbotId: bot.id, isEnabled: true },
      })
    ).resolves.toBe(0)
  })

  it('rejects an empty candidate at submit and direct approval without changing live state', async () => {
    const bot = await seed()
    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: {
        systemPrompts: {
          legacyPreview: { prompt: 'Owner-only synthetic preview' },
        },
      },
    })
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          standardModeConfig: {
            tutorEnabled: false,
            explainerEnabled: false,
            quizzerEnabled: false,
            writingCoachEnabled: false,
          },
        },
      },
      owner
    )

    await expect(submit(bot.id, 1)).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_MODE_REQUIRED' },
    })
    const afterSubmitFailure = await read(bot.id)
    expect(afterSubmitFailure).toMatchObject({
      status: ChatbotStatus.PUBLISHED,
      revisionStatus: ChatbotStatus.DRAFT,
      revisionVersion: 1,
      standardModeConfig: null,
      customModeConfig: null,
    })

    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: {
        status: ChatbotStatus.PENDING_APPROVAL,
        revisionStatus: ChatbotStatus.PENDING_APPROVAL,
        revisionVersion: 2,
      },
    })
    await expect(
      service.approveChatbotRevision(
        { id: bot.id, expectedRevisionVersion: 2 },
        admin
      )
    ).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_MODE_REQUIRED' },
    })
    expect(await read(bot.id)).toMatchObject({
      status: ChatbotStatus.PENDING_APPROVAL,
      revisionStatus: ChatbotStatus.PENDING_APPROVAL,
      revisionVersion: 2,
      standardModeConfig: null,
      customModeConfig: null,
    })
  })

  it('keeps draft presentation changes away from the live configuration', async () => {
    const bot = await seed()
    const approvedWelcome = 'First synthetic welcome.'
    const draftWelcome = 'Draft synthetic welcome.'
    const approvedStarters = ['Approved starter one.', 'Approved starter two.']
    const draftStarters = ['Draft starter one.']
    const readMode = (config: unknown) =>
      (
        config as {
          modes: {
            welcomeMessage?: string | null
            starterPrompts?: string[] | null
          }[]
        } | null
      )?.modes[0] ?? null
    // The draft column holds a full revision snapshot, so its configuration is
    // nested one level deeper than the live column.
    const readDraftMode = (chatbot: { draftConfig: unknown }) =>
      readMode(
        (chatbot.draftConfig as { customModeConfig: unknown }).customModeConfig
      )

    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          customModeConfig: {
            modes: [
              {
                name: 'Interview coach',
                personaText: 'You are an interview coach.',
                welcomeMessage: approvedWelcome,
                starterPrompts: approvedStarters,
              },
            ],
          },
        },
      },
      owner
    )
    const key = saved?.authoringRevision?.customModeConfig?.modes[0]?.key

    await submit(bot.id, 1)
    await service.approveChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 2 },
      admin
    )
    expect(readMode((await read(bot.id)).customModeConfig)).toMatchObject({
      welcomeMessage: approvedWelcome,
      starterPrompts: approvedStarters,
    })

    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 3,
        input: {
          customModeConfig: {
            modes: [
              {
                key,
                name: 'Interview coach',
                personaText: 'You are an interview coach.',
                welcomeMessage: draftWelcome,
                starterPrompts: draftStarters,
              },
            ],
          },
        },
      },
      owner
    )
    const staged = await read(bot.id)
    expect(readDraftMode(staged)).toMatchObject({
      welcomeMessage: draftWelcome,
      starterPrompts: draftStarters,
    })
    expect(readMode(staged.customModeConfig)).toMatchObject({
      welcomeMessage: approvedWelcome,
      starterPrompts: approvedStarters,
    })

    // A save that omits the presentation fields keeps the staged values.
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 4,
        input: {
          customModeConfig: {
            modes: [
              {
                key,
                name: 'Hiring panel',
                personaText: 'You are an interview coach.',
              },
            ],
          },
        },
      },
      owner
    )
    const afterOmitted = await read(bot.id)
    expect(
      (afterOmitted.draftConfig as { customModeConfig: unknown })
        .customModeConfig
    ).toMatchObject({
      modes: [
        {
          key,
          welcomeMessage: draftWelcome,
          starterPrompts: draftStarters,
        },
      ],
    })
    expect(readMode(afterOmitted.customModeConfig)).toMatchObject({
      welcomeMessage: approvedWelcome,
      starterPrompts: approvedStarters,
    })
  })

  it('keeps a rejected custom mode out of the live column', async () => {
    const bot = await seed()
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: {
          customModeConfig: { modes: [{ name: 'Draft mode' }] },
        },
      },
      owner
    )
    await submit(bot.id, 1)
    await service.rejectChatbotRevision(
      { id: bot.id, expectedRevisionVersion: 2, comment: 'Please revise' },
      admin
    )

    const rejected = await read(bot.id)
    expect(rejected.customModeConfig).toBeNull()
    expect(rejected.revisionStatus).toBe(ChatbotStatus.REJECTED)
    expect(rejected.draftConfig).toMatchObject({
      customModeConfig: { modes: [{ name: 'Draft mode' }] },
    })
  })

  it.each([
    true,
    false,
  ])('uses the owner’s advanced model access for a shared draft (entitled %s)', async (entitled) => {
    const bot = await seed(ChatbotStatus.DRAFT)
    const prisma = dependencies.prisma
    await prisma.chatbot.update({
      where: { id: bot.id },
      data: { modelSelection: false, allowedModelIds: ['gpt-6-luna'] },
    })
    for (const ctx of [owner, editor]) {
      const allowed = ctx === owner ? entitled : !entitled
      await prisma.user.update({
        where: { id: ctx.user.sub },
        data: {
          aiSubscriptionTier: 'ADVANCED',
          aiChatbotCostCenter: allowed ? 'SYNTHETIC-CENTER' : null,
        },
      })
    }
    const grant = await grantChatbotPermission(bot.id, PermissionLevel.READ)
    const shared = async () =>
      (await service.getChatbotsInfo(editor))?.find(({ id }) => id === bot.id)
    expect((await shared())?.canAddAdvancedModels).toBeNull()
    await prisma.permission.update({
      where: { id: grant.id },
      data: { permissionLevel: PermissionLevel.WRITE },
    })
    const info = await shared()
    expect(info?.canAddAdvancedModels).toBe(entitled)
    expect(info).not.toHaveProperty('owner')
    expect(info).not.toHaveProperty('aiChatbotCostCenter')
    expect(info).not.toHaveProperty('aiSubscriptionTier')
    const save = service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: bot.revisionVersion,
        input: {
          modelPolicy: { modelSelection: false, allowedModelIds: ['auto'] },
        },
      },
      editor
    )
    if (entitled) {
      await expect(save).resolves.toMatchObject({ allowedModelIds: ['auto'] })
    } else {
      await expect(save).rejects.toMatchObject({
        extensions: { code: 'BAD_USER_INPUT' },
      })
    }
  })

  it('lets a shared editor save ordinary draft content but not credits or publication', async () => {
    const bot = await seed(ChatbotStatus.DRAFT)
    await grantChatbotPermission(bot.id, PermissionLevel.WRITE)

    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { metadata: { description: 'Edited by a collaborator' } },
      },
      editor
    )
    expect(saved).toMatchObject({
      permissionLevel: PermissionLevel.WRITE,
      isEditor: true,
      isOwner: false,
      revisionVersion: 1,
    })
    expect((await read(bot.id)).draftConfig).toMatchObject({
      description: 'Edited by a collaborator',
    })

    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: 1,
          input: {
            creditPolicy: {
              creditInitialCredits: 50,
              creditResetPeriod: CreditResetPeriod.DAILY,
              creditResetAmount: 50,
              creditMaxCredits: 50,
            },
          },
        },
        editor
      )
    ).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_CREDIT_POLICY_OWNER_ONLY' },
    })
    await expect(submit(bot.id, 1, editor)).rejects.toMatchObject({
      extensions: { code: 'CHATBOT_OWNER_REQUIRED' },
    })
    expect(await read(bot.id)).toMatchObject({
      status: ChatbotStatus.DRAFT,
      revisionVersion: 1,
    })
    await expect(submit(bot.id, 1)).resolves.toBeTruthy()
    const pending = await read(bot.id)
    await expect(
      service.withdrawChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: pending.revisionVersion,
        },
        editor
      )
    ).rejects.toMatchObject({ extensions: { code: 'CHATBOT_OWNER_REQUIRED' } })
  })

  it('ignores a stale derived chatbot grant for list, detail, and draft writes', async () => {
    const bot = await seed(ChatbotStatus.DRAFT)
    await dependencies.prisma.derivedPermission.create({
      data: {
        permissionLevel: PermissionLevel.WRITE,
        derived: true,
        userId: editor.user.sub,
        chatbotId: bot.id,
      },
    })

    const listed = await service.getChatbotsInfo(editor)
    expect(listed?.find((chatbot) => chatbot.id === bot.id)).toBeUndefined()
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: 0,
          input: { metadata: { description: 'Stale derived write' } },
        },
        editor
      )
    ).resolves.toBeNull()
    expect(await read(bot.id)).toMatchObject({
      draftConfig: null,
      revisionVersion: 0,
    })
  })

  it('uses a surviving group grant instead of a stale higher direct grant', async () => {
    const bot = await seed(ChatbotStatus.DRAFT)
    const group = await createUserGroup(
      {
        name: 'Synthetic chatbot collaboration group',
        members: [{ shortnameOrEmail: userTwo.shortname }],
      },
      owner
    )
    expect(group).not.toBeNull()
    await shareObject(
      {
        chatbotId: bot.id,
        permissionLevel: PermissionLevel.WRITE,
        userGroupId: group!.id,
        propagation: false,
      },
      owner
    )
    await grantChatbotPermission(bot.id, PermissionLevel.ADMIN)
    await dependencies.prisma.permission.deleteMany({
      where: {
        chatbotId: bot.id,
        userId: editor.user.sub,
      },
    })
    await dependencies.prisma.derivedPermission.upsert({
      where: {
        chatbotId_userId: {
          chatbotId: bot.id,
          userId: editor.user.sub,
        },
      },
      create: {
        permissionLevel: PermissionLevel.ADMIN,
        derived: true,
        userId: editor.user.sub,
        chatbotId: bot.id,
      },
      update: {
        permissionLevel: PermissionLevel.ADMIN,
        derived: true,
        directPermissionId: null,
      },
    })

    const shared = (await service.getChatbotsInfo(editor))?.find(
      (chatbot) => chatbot.id === bot.id
    )
    expect(shared).toMatchObject({
      permissionLevel: PermissionLevel.WRITE,
      isEditor: true,
      isManager: false,
      isOwner: false,
      usageSummary: null,
      disclaimerSummary: {
        acceptedCount: 0,
        declinedCount: 0,
        pendingCount: 0,
      },
    })

    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: 0,
        input: { metadata: { description: 'Edited through the group grant' } },
      },
      editor
    )
    expect(saved).toMatchObject({
      permissionLevel: PermissionLevel.WRITE,
      revisionVersion: 1,
    })
    expect((await read(bot.id)).draftConfig).toMatchObject({
      description: 'Edited through the group grant',
    })
    const refreshed = (await service.getChatbotsInfo(editor))?.find(
      (chatbot) => chatbot.id === bot.id
    )
    expect(refreshed?.authoringRevision).toMatchObject({
      version: 1,
      description: 'Edited through the group grant',
    })
  })

  it('keeps the bot owner on a disclaimer replaced by an editor', async () => {
    const bot = await seed()
    await grantChatbotPermission(bot.id, PermissionLevel.WRITE)
    await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: bot.revisionVersion,
        input: {
          disclaimer: {
            expectedDisclaimerId: bot.disclaimerId,
            title: 'Updated by the teaching team',
            introText: 'Revised introduction.',
          },
        },
      },
      editor
    )
    const saved = await read(bot.id)
    const id = saved.draftConfig?.disclaimerId as string
    expect(id).not.toBe(bot.disclaimerId)
    await expect(
      dependencies.prisma.chatbotDisclaimer.findUniqueOrThrow({ where: { id } })
    ).resolves.toMatchObject({ ownerId: owner.user.sub })
  })

  it('keeps publication details, enrollment and exam windows private on shared reads and saves', async () => {
    const bot = await seed()
    const submission = {
      publicationUseCase: 'Synthetic owner submission',
      expectedStudentCount: 20,
      reviewComment: 'Synthetic private review',
    }
    await grantChatbotPermission(bot.id, PermissionLevel.WRITE)
    await dependencies.prisma.course.update({
      where: { id: bot.courseId! },
      data: { authType: 'SSO', pinCode: null, isAssessmentEnabled: true },
    })
    await dependencies.prisma.chatbot.update({
      where: { id: bot.id },
      data: { ...submission, examDurationMinutes: 45 },
    })
    const saved = await service.saveChatbotRevision(
      {
        chatbotId: bot.id,
        expectedRevisionVersion: bot.revisionVersion,
        input: { metadata: { description: 'Edited in a shared draft' } },
      },
      editor
    )
    const redacted = {
      publicationUseCase: null,
      expectedStudentCount: null,
      reviewComment: null,
    }
    expect(saved).toMatchObject({ ...redacted, authoringRevision: redacted })
    expect((await service.getChatbotsInfo(editor))?.[0]).toMatchObject({
      ...redacted,
      authoringRevision: redacted,
      courses: [{ numOfParticipants: null }],
      examSchedule: null,
    })
    expect((await service.getChatbotsInfo(owner))?.[0]).toMatchObject({
      ...submission,
      authoringRevision: submission,
      courses: [{ numOfParticipants: expect.any(Number) }],
      examSchedule: { durationMinutes: 45 },
    })
  })

  it('denies a shared editor after their account loses AI access', async () => {
    const bot = await seed()
    await grantChatbotPermission(bot.id, PermissionLevel.WRITE)
    await dependencies.prisma.user.update({
      where: { id: editor.user.sub },
      data: { aiFeaturesEnabled: false },
    })
    await expect(service.getChatbotsInfo(editor)).resolves.toBeNull()
    await expect(
      service.saveChatbotRevision(
        {
          chatbotId: bot.id,
          expectedRevisionVersion: bot.revisionVersion,
          input: { metadata: { description: 'Should not persist' } },
        },
        editor
      )
    ).rejects.toMatchObject({ extensions: { code: 'AI_BETA_ACCESS_REQUIRED' } })
    expect((await read(bot.id)).revisionVersion).toBe(bot.revisionVersion)
  })

  it('returns a redacted shared projection and keeps response examples owner-only', async () => {
    const bot = await seed()
    await dependencies.prisma.responseExampleSet.create({
      data: { chatbotId: bot.id },
    })
    await grantChatbotPermission(bot.id, PermissionLevel.WRITE)

    const shared = (await service.getChatbotsInfo(editor))?.find(
      (chatbot) => chatbot.id === bot.id
    )
    expect(shared).toMatchObject({
      permissionLevel: PermissionLevel.WRITE,
      ownerShortname: expect.any(String),
      isShared: true,
      isEditor: true,
      isOwner: false,
      usageSummary: null,
      disclaimerSummary: {
        acceptedCount: 0,
        declinedCount: 0,
        pendingCount: 0,
      },
    })
    await expect(
      responseExamples.getChatbotResponseExamples({ chatbotId: bot.id }, editor)
    ).resolves.toBeNull()
  })
})

function saveRevisionStandardMarker(chatbot: { draftConfig: unknown }) {
  return (
    chatbot.draftConfig as {
      standardModeConfig?: { explicitModeSelection?: boolean } | null
    }
  )?.standardModeConfig?.explicitModeSelection
}
