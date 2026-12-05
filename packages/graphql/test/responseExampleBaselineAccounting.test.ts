import { randomUUID } from 'node:crypto'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import type { PrismaClient } from '@klicker-uzh/prisma/client'
import { getZurichMonthStart } from '@klicker-uzh/util'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'
import {
  BaselineAccountingError,
  claimBaselineOperation,
  markBaselineOperationDispatched,
  releaseBaselineOperation,
  settleBaselineOperation,
} from '../src/services/responseExampleBaselineAccounting.js'

const NOW = new Date('2026-10-28T10:00:00.000Z')
const DEADLINE = new Date('2026-10-28T12:00:00.000Z')

type Run = {
  chatbotId: string
  setId: string
  reportId: string
  caseId: string
}

describe('response example baseline accounting', () => {
  let db: PrismaClient
  let ownerId: string
  let courseId: string
  let run: Run

  beforeAll(async () => {
    db = prisma
    await requireDisposableDatabase(db)
  })

  beforeEach(async () => {
    ownerId = randomUUID()
    await db.user.create({
      data: {
        id: ownerId,
        email: `${ownerId}@example.invalid`,
        shortname: `baseline-${ownerId}`,
        aiFeaturesEnabled: true,
      },
    })
    const course = await db.course.create({
      data: {
        name: 'Synthetic baseline accounting',
        displayName: 'Synthetic baseline accounting',
        ownerId,
        authType: 'SSO',
        startDate: NOW,
        endDate: DEADLINE,
        groupDeadlineDate: DEADLINE,
      },
    })
    courseId = course.id
    await db.chatAccountUsage.create({
      data: {
        ownerId,
        usageClass: 'BASE',
        monthStart: getZurichMonthStart(NOW),
        budgetCredits: 1,
        usedCredits: 0,
      },
    })
    run = await createRun('first')
  })

  afterEach(async () => {
    if (ownerId) await db.user.deleteMany({ where: { id: ownerId } })
  })

  afterAll(async () => {
    await db.$disconnect()
  })

  async function createRun(label: string): Promise<Run> {
    const chatbot = await db.chatbot.create({
      data: { name: `Synthetic ${label}`, ownerId, courseId },
    })
    const set = await db.responseExampleSet.create({
      data: { chatbotId: chatbot.id, digest: 'synthetic-set-digest' },
    })
    const example = await db.responseExample.create({
      data: {
        id: randomUUID(),
        setId: set.id,
        chatMode: 'tutor',
        studentMessage: 'Synthetic question',
        referenceAnswer: 'Synthetic answer',
        responseStyle: 'CONCISE_ANSWER',
        status: 'APPROVED',
      },
    })
    const test = await db.responseExampleTest.create({
      data: {
        id: randomUUID(),
        exampleId: example.id,
        ownerId,
        chatMode: 'tutor',
        question: 'Synthetic question',
        idealAnswer: 'Synthetic answer',
        expectedEvidence: [],
        status: 'RUNNING',
        exampleUpdatedAt: example.updatedAt,
        configurationDigest: 'synthetic-config-digest',
        modelId: 'synthetic-model',
        modelConfigurationDigest: 'synthetic-model-digest',
        deadline: DEADLINE,
      },
    })
    return {
      chatbotId: chatbot.id,
      setId: set.id,
      reportId: test.id,
      caseId: example.id,
    }
  }

  async function replaceRun(target: Run): Promise<Run> {
    await db.responseExampleTest.delete({ where: { id: target.reportId } })
    const example = await db.responseExample.findUniqueOrThrow({
      where: { id: target.caseId },
      select: { updatedAt: true },
    })
    const replacement = await db.responseExampleTest.create({
      data: {
        id: randomUUID(),
        exampleId: target.caseId,
        ownerId,
        chatMode: 'tutor',
        question: 'Synthetic replacement question',
        idealAnswer: 'Synthetic replacement answer',
        expectedEvidence: [],
        status: 'RUNNING',
        exampleUpdatedAt: example.updatedAt,
        configurationDigest: 'replacement-config-digest',
        modelId: 'synthetic-model',
        modelConfigurationDigest: 'synthetic-model-digest',
        deadline: DEADLINE,
      },
    })
    return { ...target, reportId: replacement.id }
  }

  async function claim(target = run) {
    return claimBaselineOperation(db, {
      ownerId,
      chatbotId: target.chatbotId,
      runId: target.reportId,
      caseId: target.caseId,
      inputRate: 10,
      outputRate: 20,
      now: NOW,
    })
  }

  it('serializes admission across tests and never redispatches an existing identity', async () => {
    const second = await createRun('second')
    const results = await Promise.allSettled([claim(run), claim(second)])
    expect(
      results.filter((result) => result.status === 'fulfilled')
    ).toHaveLength(1)
    expect(
      results.filter((result) => result.status === 'rejected')
    ).toHaveLength(1)
    const admitted = results.find(
      (
        result
      ): result is PromiseFulfilledResult<Awaited<ReturnType<typeof claim>>> =>
        result.status === 'fulfilled'
    )!.value!
    const target = admitted.runId === run.reportId ? run : second

    expect(await claim(target)).toBeNull()
    expect(await markBaselineOperationDispatched(db, admitted.id, NOW)).toBe(
      true
    )
    expect(await markBaselineOperationDispatched(db, admitted.id, NOW)).toBe(
      false
    )
  })

  it('admits and dispatches after an unrelated example changes', async () => {
    const unrelated = await db.responseExample.create({
      data: {
        setId: run.setId,
        chatMode: 'tutor',
        studentMessage: 'Another question',
        referenceAnswer: 'Another answer',
        responseStyle: 'CONCISE_ANSWER',
        status: 'APPROVED',
      },
    })
    await db.responseExampleSet.update({
      where: { id: run.setId },
      data: { digest: 'unrelated-addition' },
    })
    const operation = await claim()
    expect(operation).not.toBeNull()
    await db.responseExample.update({
      where: { id: unrelated.id },
      data: { referenceAnswer: 'Edited unrelated answer' },
    })
    await db.responseExampleSet.update({
      where: { id: run.setId },
      data: { digest: 'unrelated-edit' },
    })
    expect(await markBaselineOperationDispatched(db, operation!.id, NOW)).toBe(
      true
    )
  })

  it('rejects a selected-example edit before admission or dispatch', async () => {
    const firstExample = await db.responseExample.findUniqueOrThrow({
      where: { id: run.caseId },
      select: { updatedAt: true },
    })
    await db.responseExample.update({
      where: { id: run.caseId },
      data: {
        studentMessage: 'Edited selected question',
        updatedAt: new Date(firstExample.updatedAt.getTime() + 1_000),
      },
    })
    await expect(claim()).rejects.toMatchObject({
      code: 'BASELINE_OPERATION_NOT_CURRENT',
    })

    const second = await createRun('second')
    const operation = await claim(second)
    const secondExample = await db.responseExample.findUniqueOrThrow({
      where: { id: second.caseId },
      select: { updatedAt: true },
    })
    await db.responseExample.update({
      where: { id: second.caseId },
      data: {
        referenceAnswer: 'Edited selected answer',
        updatedAt: new Date(secondExample.updatedAt.getTime() + 1_000),
      },
    })
    expect(await markBaselineOperationDispatched(db, operation!.id, NOW)).toBe(
      false
    )
    expect(
      await db.responseExampleBaselineOperation.findUniqueOrThrow({
        where: { id: operation!.id },
      })
    ).toMatchObject({ status: 'RELEASED', ownerSlotId: null })
  })

  it('charges actual usage once and permits an admitted call to overshoot the remaining budget', async () => {
    await db.chatAccountUsage.update({
      where: {
        ownerId_usageClass_monthStart: {
          ownerId,
          usageClass: 'BASE',
          monthStart: getZurichMonthStart(NOW),
        },
      },
      data: { usedCredits: 0.999999 },
    })
    const operation = await claim()
    expect(operation).not.toBeNull()
    expect(await markBaselineOperationDispatched(db, operation!.id, NOW)).toBe(
      true
    )
    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: 200_000,
        outputTokens: 0,
        now: NOW,
      })
    ).toBe('SETTLED')
    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: 200_000,
        outputTokens: 0,
        now: NOW,
      })
    ).toBe('DUPLICATE')

    const usage = await db.chatAccountUsage.findUniqueOrThrow({
      where: {
        ownerId_usageClass_monthStart: {
          ownerId,
          usageClass: 'BASE',
          monthStart: getZurichMonthStart(NOW),
        },
      },
    })
    expect(usage.usedCredits.toNumber()).toBe(2.999999)
  })

  it('blocks new work on unknown usage, then settles late after test replacement', async () => {
    const operation = await claim()
    expect(operation).not.toBeNull()
    expect(await markBaselineOperationDispatched(db, operation!.id, NOW)).toBe(
      true
    )
    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: null,
        outputTokens: null,
        now: NOW,
      })
    ).toBe('UNCERTAIN')

    const replacementRun = await replaceRun(run)
    await expect(claim(replacementRun)).rejects.toMatchObject({
      code: 'BASELINE_OPERATION_IN_FLIGHT',
    })

    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: 10_000,
        outputTokens: 5_000,
        now: new Date(NOW.getTime() + 60_000),
      })
    ).toBe('SETTLED')
    expect(await claim(replacementRun)).not.toBeNull()
  })

  it('charges known partial usage once and charges only the late cumulative delta', async () => {
    const operation = await claim()
    expect(operation).not.toBeNull()
    expect(await markBaselineOperationDispatched(db, operation!.id, NOW)).toBe(
      true
    )
    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: 1_000,
        outputTokens: 500,
        usageComplete: false,
        now: NOW,
      })
    ).toBe('UNCERTAIN')
    expect(await claim()).toBeNull()

    const replacementRun = await replaceRun(run)
    const usageWhere = {
      ownerId_usageClass_monthStart: {
        ownerId,
        usageClass: 'BASE' as const,
        monthStart: getZurichMonthStart(NOW),
      },
    }
    expect(
      (
        await db.chatAccountUsage.findUniqueOrThrow({ where: usageWhere })
      ).usedCredits.toNumber()
    ).toBe(0.02)
    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: 1_000,
        outputTokens: 500,
        usageComplete: false,
        now: NOW,
      })
    ).toBe('UNCERTAIN')
    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: 1_500,
        outputTokens: 1_000,
        now: new Date(NOW.getTime() + 60_000),
      })
    ).toBe('SETTLED')
    expect(
      await settleBaselineOperation(db, {
        operationId: operation!.id,
        inputTokens: 1_500,
        outputTokens: 1_000,
        now: new Date(NOW.getTime() + 120_000),
      })
    ).toBe('DUPLICATE')
    expect(
      (
        await db.chatAccountUsage.findUniqueOrThrow({ where: usageWhere })
      ).usedCredits.toNumber()
    ).toBe(0.035)
    expect(await claim(replacementRun)).not.toBeNull()
  })

  it('rejects exhausted budgets and only releases a proven undispatched claim', async () => {
    await db.chatAccountUsage.update({
      where: {
        ownerId_usageClass_monthStart: {
          ownerId,
          usageClass: 'BASE',
          monthStart: getZurichMonthStart(NOW),
        },
      },
      data: { usedCredits: 1 },
    })
    const exhaustedUsage = await db.chatAccountUsage.findUniqueOrThrow({
      where: {
        ownerId_usageClass_monthStart: {
          ownerId,
          usageClass: 'BASE',
          monthStart: getZurichMonthStart(NOW),
        },
      },
    })
    expect(exhaustedUsage.usedCredits.toNumber()).toBe(1)
    const error = await claim().then(
      () => null,
      (caught) => caught
    )
    if (!(error instanceof BaselineAccountingError)) {
      throw new Error('Expected the configured baseline budget to be exhausted')
    }
    expect(error.code).toBe('BASELINE_BUDGET_EXHAUSTED')

    await db.chatAccountUsage.update({
      where: {
        ownerId_usageClass_monthStart: {
          ownerId,
          usageClass: 'BASE',
          monthStart: getZurichMonthStart(NOW),
        },
      },
      data: { usedCredits: 0 },
    })
    const operation = await claim()
    expect(await releaseBaselineOperation(db, operation!.id)).toBe(true)
    expect(await releaseBaselineOperation(db, operation!.id)).toBe(false)
    expect(await markBaselineOperationDispatched(db, operation!.id, NOW)).toBe(
      false
    )
  })

  it('rechecks owner entitlement and example approval before dispatch', async () => {
    const operation = await claim()
    await db.user.update({
      where: { id: ownerId },
      data: { aiFeaturesEnabled: false },
    })
    expect(await markBaselineOperationDispatched(db, operation!.id, NOW)).toBe(
      false
    )
    expect(
      await db.responseExampleBaselineOperation.findUniqueOrThrow({
        where: { id: operation!.id },
      })
    ).toMatchObject({ status: 'RELEASED', ownerSlotId: null })

    await db.user.update({
      where: { id: ownerId },
      data: { aiFeaturesEnabled: true },
    })
    const second = await createRun('second')
    const secondOperation = await claim(second)
    await db.responseExample.update({
      where: { id: second.caseId },
      data: { status: 'NEEDS_REVIEW' },
    })
    expect(
      await markBaselineOperationDispatched(db, secondOperation!.id, NOW)
    ).toBe(false)
  })

  it('does not create or modify participant chat records', async () => {
    const [threadsBefore, messagesBefore, creditsBefore] = await Promise.all([
      db.chatThread.count(),
      db.chatMessage.count(),
      db.chatUsageCredits.count(),
    ])
    const operation = await claim()
    await markBaselineOperationDispatched(db, operation!.id, NOW)
    await settleBaselineOperation(db, {
      operationId: operation!.id,
      inputTokens: 1_000,
      outputTokens: 1_000,
      now: NOW,
    })
    const [threadsAfter, messagesAfter, creditsAfter] = await Promise.all([
      db.chatThread.count(),
      db.chatMessage.count(),
      db.chatUsageCredits.count(),
    ])
    expect([threadsAfter, messagesAfter, creditsAfter]).toEqual([
      threadsBefore,
      messagesBefore,
      creditsBefore,
    ])
  })
})
