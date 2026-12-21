import { Prisma } from '@klicker-uzh/prisma/client'
import { describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getEffectiveChatAccountUsage: vi.fn(),
  prisma: {
    chatMessage: { updateMany: vi.fn() },
    user: { findUnique: vi.fn() },
  },
  transaction: {
    chatAccountUsage: { upsert: vi.fn() },
    chatMessage: { updateMany: vi.fn(), findUnique: vi.fn() },
    chatThread: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
  decrementCreditsInTransaction: vi.fn(),
  withTransaction: vi.fn(),
}))

vi.mock('@klicker-uzh/prisma', () => ({
  getEffectiveChatAccountUsage: mocks.getEffectiveChatAccountUsage,
  prisma: mocks.prisma,
}))
vi.mock('../src/utils/transactions', () => ({
  withTransaction: mocks.withTransaction,
}))
vi.mock('../src/services/credits', () => ({
  CreditsService: {
    decrementCreditsInTransaction: mocks.decrementCreditsInTransaction,
  },
}))

import {
  finalizeChatTurn,
  isChatAccountUsageAvailable,
  roundChatUsageCredits,
} from '../src/services/accountUsage'

function budgetedUsage() {
  return {
    budgetCredits: new Prisma.Decimal(1),
    usedCredits: new Prisma.Decimal(0),
  }
}

describe('account usage class admission', () => {
  test('admits a base class on the flag alone and a cost-carrying class only with the advanced tier and a cost center', async () => {
    mocks.getEffectiveChatAccountUsage.mockResolvedValue(budgetedUsage())
    mocks.prisma.user.findUnique.mockResolvedValue({
      aiChatbotCostCenter: null,
      aiFeaturesEnabled: true,
      aiSubscriptionTier: 'ADVANCED',
    })

    await expect(
      isChatAccountUsageAvailable({
        ownerId: 'owner-1',
        usageClass: 'BASE',
      })
    ).resolves.toBe(true)
    await expect(
      isChatAccountUsageAvailable({
        ownerId: 'owner-1',
        usageClass: 'ADVANCED',
      })
    ).resolves.toBe(false)

    mocks.prisma.user.findUnique.mockResolvedValue({
      aiChatbotCostCenter: 'KST-1',
      aiFeaturesEnabled: true,
      aiSubscriptionTier: 'BASE',
    })
    await expect(
      isChatAccountUsageAvailable({
        ownerId: 'owner-1',
        usageClass: 'ADVANCED',
      })
    ).resolves.toBe(false)

    mocks.prisma.user.findUnique.mockResolvedValue({
      aiChatbotCostCenter: 'KST-1',
      aiFeaturesEnabled: true,
      aiSubscriptionTier: 'ADVANCED',
    })
    await expect(
      isChatAccountUsageAvailable({
        ownerId: 'owner-1',
        usageClass: 'ADVANCED',
      })
    ).resolves.toBe(true)
  })

  test('refuses every class when the account has no AI approval', async () => {
    mocks.getEffectiveChatAccountUsage.mockResolvedValue(budgetedUsage())
    mocks.prisma.user.findUnique.mockResolvedValue({
      aiChatbotCostCenter: 'KST-1',
      aiFeaturesEnabled: false,
      aiSubscriptionTier: 'ADVANCED',
    })

    await expect(
      isChatAccountUsageAvailable({
        ownerId: 'owner-1',
        usageClass: 'BASE',
      })
    ).resolves.toBe(false)
    await expect(
      isChatAccountUsageAvailable({
        ownerId: 'owner-1',
        usageClass: 'ADVANCED',
      })
    ).resolves.toBe(false)
  })
})

describe('account usage credit rounding', () => {
  test('rounds once to the persisted six-decimal precision', () => {
    expect(roundChatUsageCredits(0.1234564).toString()).toBe('0.123456')
    expect(roundChatUsageCredits(0.1234565).toString()).toBe('0.123457')
  })

  test.each([
    -1,
    Number.POSITIVE_INFINITY,
    Number.NaN,
  ])('rejects invalid usage value %s', (value) => {
    expect(() => roundChatUsageCredits(value)).toThrow(RangeError)
  })

  test('rejects the first value beyond Decimal(18,6)', () => {
    expect(() => roundChatUsageCredits(1e12)).toThrow(RangeError)
  })
})

describe('account usage finalization errors', () => {
  test('propagates a later uniqueness error without duplicate verification', async () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'synthetic account usage uniqueness error',
      { code: 'P2002', clientVersion: 'test' }
    )
    mocks.withTransaction.mockImplementation(async (operation) =>
      operation(mocks.transaction)
    )
    mocks.transaction.chatThread.findFirst.mockResolvedValue({ id: 'thread-1' })
    mocks.transaction.chatMessage.updateMany.mockResolvedValue({ count: 1 })
    mocks.getEffectiveChatAccountUsage.mockResolvedValue({
      budgetCredits: new Prisma.Decimal('10'),
    })
    mocks.transaction.chatAccountUsage.upsert.mockRejectedValue(error)

    await expect(
      finalizeChatTurn({
        ownerId: 'owner-1',
        chatbotId: 'chatbot-1',
        participantId: 'participant-1',
        usageClass: 'BASE',
        threadId: 'thread-1',
        assistantMessageId: 'message-1',
        lifecycleAttemptId: '00000000-0000-4000-8000-000000000001',
        parentId: null,
        content: [],
        chatMode: 'tutor',
        modelId: 'model-1',
        reasoningEffort: null,
        reasoningContent: null,
        rawCreditsUsed: 0.25,
        now: new Date('2026-08-15T12:00:00.000Z'),
      })
    ).rejects.toBe(error)

    expect(mocks.transaction.chatMessage.findUnique).not.toHaveBeenCalled()
  })
})

describe('participant credits on finalization', () => {
  function finalizeWith(chargeParticipantCredits?: boolean) {
    mocks.withTransaction.mockImplementation(async (operation) =>
      operation(mocks.transaction)
    )
    mocks.transaction.chatThread.findFirst.mockResolvedValue({ id: 'thread-1' })
    mocks.transaction.chatMessage.updateMany.mockResolvedValue({ count: 1 })
    mocks.transaction.chatAccountUsage.upsert.mockResolvedValue({})
    mocks.getEffectiveChatAccountUsage.mockResolvedValue(null)
    mocks.decrementCreditsInTransaction.mockClear()

    return finalizeChatTurn({
      ownerId: 'owner-1',
      chatbotId: 'chatbot-1',
      participantId: 'participant-1',
      usageClass: 'BASE',
      threadId: 'thread-1',
      assistantMessageId: 'message-1',
      lifecycleAttemptId: '00000000-0000-4000-8000-000000000002',
      parentId: null,
      content: [{ type: 'text', text: 'synthetic answer' }],
      chatMode: 'tutor',
      modelId: 'model-1',
      reasoningEffort: null,
      reasoningContent: null,
      rawCreditsUsed: 0.25,
      ...(chargeParticipantCredits === undefined
        ? {}
        : { chargeParticipantCredits }),
      now: new Date('2026-08-15T12:00:00.000Z'),
    })
  }

  test('spends participant credits by default', async () => {
    await finalizeWith()
    expect(mocks.decrementCreditsInTransaction).toHaveBeenCalledOnce()
  })

  test('leaves participant credits untouched for the free base fallback', async () => {
    const result = await finalizeWith(false)
    expect(result.outcome).toBe('completed')
    expect(mocks.decrementCreditsInTransaction).not.toHaveBeenCalled()
  })
})

describe('account spend recording without a configured budget', () => {
  function finalizeUnconfigured(usageClass: 'BASE' | 'ADVANCED') {
    mocks.withTransaction.mockImplementation(async (operation) =>
      operation(mocks.transaction)
    )
    mocks.transaction.chatThread.findFirst.mockResolvedValue({ id: 'thread-1' })
    mocks.transaction.chatMessage.updateMany.mockResolvedValue({ count: 1 })
    mocks.transaction.chatAccountUsage.upsert.mockReset()
    mocks.transaction.chatAccountUsage.upsert.mockResolvedValue({})
    mocks.getEffectiveChatAccountUsage.mockResolvedValue(null)

    return finalizeChatTurn({
      ownerId: 'owner-1',
      chatbotId: 'chatbot-1',
      participantId: 'participant-1',
      usageClass,
      threadId: 'thread-1',
      assistantMessageId: 'message-1',
      lifecycleAttemptId: '00000000-0000-4000-8000-000000000003',
      parentId: null,
      content: [{ type: 'text', text: 'synthetic answer' }],
      chatMode: 'tutor',
      modelId: 'model-1',
      reasoningEffort: null,
      reasoningContent: null,
      rawCreditsUsed: 0.25,
      chargeParticipantCredits: false,
      now: new Date('2026-08-15T12:00:00.000Z'),
    })
  }

  test('records base spend under the default base grant', async () => {
    await finalizeUnconfigured('BASE')
    const [args] = mocks.transaction.chatAccountUsage.upsert.mock.calls[0]
    expect(args.create.budgetCredits.toNumber()).toBeGreaterThan(0)
    expect(args.create.usedCredits.toNumber()).toBe(0.25)
    expect(args.update.usedCredits.increment.toNumber()).toBe(0.25)
  })

  test('records no spend for a cost-carrying class without a budget', async () => {
    await finalizeUnconfigured('ADVANCED')
    expect(mocks.transaction.chatAccountUsage.upsert).not.toHaveBeenCalled()
  })
})
