import { getEffectiveChatAccountUsage } from '@klicker-uzh/prisma'
import { Prisma, type PrismaClient } from '@klicker-uzh/prisma/client'
import { CHAT_BASE_MODEL_ID, getZurichMonthStart } from '@klicker-uzh/util'
import { signResponseExampleBaselineJob } from '@klicker-uzh/util/auth'
import {
  evaluateResponseExampleCurrentEligibility,
  hasCompleteResponseExampleCitationParity,
  loadCurrentResponseExampleResources,
} from '@klicker-uzh/util/response-example-eligibility'
import {
  computeResponseExampleBaselineConfigurationDigest,
  computeResponseExampleBaselineValueDigest,
} from '@klicker-uzh/util/response-example-runtime'
import { GraphQLError } from 'graphql'
import { z } from 'zod'
import type { ContextWithUser } from '../lib/context.js'
import { extractChatbotModes } from '../lib/responseExampleContract.js'
import { getChatModelRegistry } from './chatbots.js'
import { reconcileCurrentResponseExampleEligibility } from './responseExamples.js'
import {
  deliverResponseExampleTest,
  reconcileResponseExampleAssessments,
} from './responseExampleTestEvaluation.js'

export const BASELINE_CASE_TIMEOUT_MS = 120_000
export const baselineConfigurationSelect = {
  systemPrompts: true,
  standardModeConfig: true,
  customModeConfig: true,
  draftConfig: true,
  answerPreferencesEnabled: true,
  knowledgeGraphRetrievalEnabled: true,
  openaiApiKey: true,
  openaiBaseUrl: true,
  knowledgeBases: {
    where: { isEnabled: true, kb: { deletedAt: null } },
    select: { kbId: true },
    orderBy: { id: 'asc' },
  },
  mcpConfigurations: {
    orderBy: { id: 'asc' },
    select: {
      id: true,
      allowedTools: true,
      chatMode: true,
      isEnabled: true,
      mcpServerId: true,
      parameters: true,
      priority: true,
      mcpServer: {
        select: {
          id: true,
          name: true,
          url: true,
          authType: true,
          authSecret: true,
          parameters: true,
          isActive: true,
          passChatbotId: true,
          chatbotIdHeader: true,
        },
      },
    },
  },
  course: { select: { displayName: true } },
} satisfies Prisma.ChatbotSelect

function failure(code: string) {
  return new GraphQLError(code, { extensions: { code } })
}
function requireOwner(ctx: ContextWithUser) {
  if (
    !['USER', 'ADMIN'].includes(ctx.user.role) ||
    !['ACCOUNT_OWNER', 'FULL_ACCESS'].includes(ctx.user.scope ?? '')
  )
    throw failure('FORBIDDEN')
}
export function baselineTransportConfigured(env = process.env) {
  try {
    const url = new URL(env.CHAT_BASELINE_INTERNAL_URL ?? '')
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      Boolean(
        env.RESPONSE_EXAMPLE_BASELINE_JOB_SECRET &&
          env.RESPONSE_EXAMPLE_BASELINE_JOB_SECRET.length >= 32
      )
    )
  } catch {
    return false
  }
}
export function currentBaselineModel() {
  const model = getChatModelRegistry().find(
    (item) => item.id === CHAT_BASE_MODEL_ID && item.usageClass === 'BASE'
  )
  if (!model) throw failure('BASELINE_MODEL_UNAVAILABLE')
  return model
}
export function baselineModelDigest(model = currentBaselineModel()) {
  return computeResponseExampleBaselineValueDigest({
    id: model.id,
    deploymentId: model.deploymentId,
    maxOutputTokens: model.maxOutputTokens,
    usesResponsesApi: model.usesResponsesApi,
    supportsReasoning: model.supportsReasoning,
    cost: model.cost,
    supportedReasoningEfforts: model.supportedReasoningEfforts,
  })
}
export async function getResponseExampleBaseline(
  { chatbotId, exampleId }: { chatbotId: string; exampleId: string },
  ctx: ContextWithUser
) {
  requireOwner(ctx)
  if (
    !z.string().guid().safeParse(chatbotId).success ||
    !z.string().guid().safeParse(exampleId).success
  )
    return null
  const chatbot = await ctx.prisma.chatbot.findFirst({
    where: { id: chatbotId, ownerId: ctx.user.sub },
    select: baselineConfigurationSelect,
  })
  if (!chatbot) return null
  const test = await ctx.prisma.responseExampleTest.findFirst({
    where: {
      exampleId,
      ownerId: ctx.user.sub,
      example: { set: { chatbotId } },
    },
  })
  if (!test) return null
  const set = await reconcileCurrentResponseExampleEligibility(
    ctx.prisma,
    chatbotId
  )
  const example = set?.examples.find((entry) => entry.id === exampleId)
  let modelDigest: string | null = null
  try {
    modelDigest = baselineModelDigest()
  } catch {
    // An unavailable model makes a previous result stale.
  }
  const stale =
    !set ||
    !example ||
    test.exampleUpdatedAt.getTime() !== example.updatedAt.getTime() ||
    test.configurationDigest !==
      computeResponseExampleBaselineConfigurationDigest(chatbot) ||
    test.modelConfigurationDigest !== modelDigest ||
    example.status !== 'APPROVED' ||
    !set.chatModes.includes(example.chatMode) ||
    !example.evidenceReferences.every((ref) => ref.evidenceEligible) ||
    !hasCompleteResponseExampleCitationParity(example)
  const expired =
    (test.status === 'QUEUED' || test.status === 'RUNNING') &&
    test.deadline <= new Date()
  return {
    ...test,
    stale,
    status: expired ? ('FAILED' as const) : test.status,
    errorCode: expired ? 'BASELINE_DEADLINE_EXCEEDED' : test.errorCode,
    assessmentStatus:
      test.status === 'COMPLETED' &&
      test.deadline <= new Date() &&
      ['PENDING', 'SENDING', 'SUBMITTED'].includes(test.assessmentStatus)
        ? ('UNAVAILABLE' as const)
        : test.assessmentStatus,
  }
}

export async function startResponseExampleBaseline(
  {
    chatbotId,
    exampleId,
    requestId,
    previousTestId,
  }: {
    chatbotId: string
    exampleId: string
    requestId: string
    previousTestId?: string | null
  },
  ctx: ContextWithUser
) {
  requireOwner(ctx)
  if (
    ![chatbotId, exampleId, requestId].every(
      (id) => z.string().guid().safeParse(id).success
    )
  )
    throw failure('BASELINE_INVALID_REQUEST')
  const current = await getResponseExampleBaseline(
    { chatbotId, exampleId },
    ctx
  )
  if (current?.id === requestId) return current
  if (!baselineTransportConfigured()) throw failure('BASELINE_UNAVAILABLE')
  const model = currentBaselineModel()
  const owned = await ctx.prisma.chatbot.findFirst({
    where: { id: chatbotId, ownerId: ctx.user.sub },
    select: { id: true },
  })
  if (!owned) throw failure('FORBIDDEN')
  await reconcileCurrentResponseExampleEligibility(ctx.prisma, chatbotId)
  const created = await ctx.prisma.$transaction(async (tx) => {
    await tx.$queryRaw(
      Prisma.sql`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${requestId}::text, 0))`
    )
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "User" WHERE "id"=${ctx.user.sub}::uuid FOR UPDATE`
    )
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "Chatbot" WHERE "id"=${chatbotId}::uuid FOR UPDATE`
    )
    const chatbot = await tx.chatbot.findFirst({
      where: {
        id: chatbotId,
        ownerId: ctx.user.sub,
        status: { not: 'PAUSED' },
        owner: { aiFeaturesEnabled: true },
      },
      select: baselineConfigurationSelect,
    })
    if (!chatbot) throw failure('FORBIDDEN')
    const example = await tx.responseExample.findFirst({
      where: { id: exampleId, set: { chatbotId } },
      include: { evidenceReferences: true },
    })
    if (!example) throw failure('BASELINE_UNAVAILABLE')
    const existing = await tx.responseExampleTest.findUnique({
      where: { exampleId },
    })
    if (existing?.id === requestId) return false
    if ((existing?.id ?? null) !== (previousTestId ?? null))
      throw failure('BASELINE_REQUEST_REPLACED')
    const usedId = await tx.responseExampleTest.findUnique({
      where: { id: requestId },
      select: { id: true },
    })
    const usedOperation = await tx.responseExampleBaselineOperation.findFirst({
      where: { runId: requestId },
      select: { id: true },
    })
    if (usedId || usedOperation) throw failure('BASELINE_REQUEST_REPLACED')
    const resourceIds = example.evidenceReferences.map((ref) => ref.sourceId)
    const resources = await loadCurrentResponseExampleResources(
      tx,
      chatbotId,
      resourceIds
    )
    const modes = extractChatbotModes(
      chatbot.systemPrompts,
      chatbot.standardModeConfig,
      chatbot.mcpConfigurations
    )
    if (
      example.status !== 'APPROVED' ||
      !modes.includes(example.chatMode) ||
      !evaluateResponseExampleCurrentEligibility(example, resources).eligible
    )
      throw failure('BASELINE_NO_ELIGIBLE_EXAMPLE')
    const usage = await getEffectiveChatAccountUsage(tx, {
      ownerId: ctx.user.sub,
      usageClass: 'BASE',
      monthStart: getZurichMonthStart(new Date()),
    })
    if (!usage || !usage.budgetCredits.minus(usage.usedCredits).greaterThan(0))
      throw failure('BASELINE_BUDGET_EXHAUSTED')
    const data = {
      id: requestId,
      ownerId: ctx.user.sub,
      exampleUpdatedAt: example.updatedAt,
      configurationDigest:
        computeResponseExampleBaselineConfigurationDigest(chatbot),
      modelId: model.id,
      modelConfigurationDigest: baselineModelDigest(model),
      deadline: new Date(Date.now() + BASELINE_CASE_TIMEOUT_MS + 10 * 60_000),
      chatMode: example.chatMode,
      question: example.studentMessage,
      idealAnswer: example.referenceAnswer,
      expectedEvidence: example.evidenceReferences.map(
        ({
          citationIndex,
          sourceId,
          chunkId,
          contentHash,
          citationAnchor,
        }) => ({
          citationIndex,
          sourceId,
          chunkId,
          contentHash,
          citationAnchor,
        })
      ),
    }
    if (existing) {
      await tx.responseExampleTest.update({
        where: { exampleId },
        data: {
          ...data,
          status: 'QUEUED',
          assessmentStatus: 'PENDING',
          actualAnswer: null,
          actualEvidence: Prisma.DbNull,
          assessment: Prisma.DbNull,
          errorCode: null,
          createdAt: new Date(
            Math.max(Date.now(), existing.createdAt.getTime() + 1)
          ),
        },
      })
    } else {
      await tx.responseExampleTest.create({ data: { ...data, exampleId } })
    }
    return true
  })
  if (created) {
    try {
      await ctx.tasks.runResponseExampleBaseline.runNoWait({ runId: requestId })
    } catch {
      await ctx.prisma.responseExampleTest.updateMany({
        where: { id: requestId, status: 'QUEUED' },
        data: { status: 'FAILED', errorCode: 'BASELINE_ENQUEUE_FAILED' },
      })
    }
  }
  return await getResponseExampleBaseline({ chatbotId, exampleId }, ctx)
}

export async function handleRunResponseExampleBaseline(
  { runId }: { runId?: string },
  global: { prisma: PrismaClient }
) {
  const prisma = global.prisma
  if (!runId) {
    await reconcileResponseExampleAssessments(prisma)
    return { success: true }
  }
  await prisma.responseExampleTest.updateMany({
    where: { id: runId, status: 'QUEUED', deadline: { lte: new Date() } },
    data: { status: 'FAILED', errorCode: 'BASELINE_DEADLINE_EXCEEDED' },
  })
  const claimed = await prisma.responseExampleTest.updateMany({
    where: { id: runId, status: 'QUEUED', deadline: { gt: new Date() } },
    data: { status: 'RUNNING' },
  })
  if (!claimed.count) return { success: false }
  const test = await prisma.responseExampleTest.findUnique({
    where: { id: runId },
    include: {
      example: { select: { set: { select: { chatbotId: true } } } },
    },
  })
  if (!test) return { success: false }
  const claimedTest = {
    id: runId,
    ownerId: test.ownerId,
    exampleId: test.exampleId,
    createdAt: test.createdAt,
  }
  try {
    if (!baselineTransportConfigured()) throw new Error('BASELINE_UNAVAILABLE')
    const scope = {
      ownerId: test.ownerId,
      chatbotId: test.example.set.chatbotId,
      runId,
      caseId: test.exampleId,
    }
    const token = await signResponseExampleBaselineJob(
      scope,
      process.env.RESPONSE_EXAMPLE_BASELINE_JOB_SECRET
    )
    const response = await fetch(process.env.CHAT_BASELINE_INTERNAL_URL!, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(BASELINE_CASE_TIMEOUT_MS),
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(scope),
    })
    if (!response.ok) throw new Error('BASELINE_EXECUTION_UNAVAILABLE')
    const result = z
      .object({ continueRun: z.boolean() })
      .safeParse(await response.json())
    if (!result.success || !result.data.continueRun)
      throw new Error('BASELINE_EXECUTION_FAILED')
  } catch {
    await prisma.responseExampleTest.updateMany({
      where: { ...claimedTest, status: 'RUNNING' },
      data: { status: 'FAILED', errorCode: 'BASELINE_EXECUTION_FAILED' },
    })
  }
  const completed = await prisma.responseExampleTest.findFirst({
    where: { ...claimedTest, status: 'COMPLETED', actualAnswer: { not: null } },
    select: { id: true },
  })
  if (!completed) {
    await prisma.responseExampleTest.updateMany({
      where: { ...claimedTest, status: 'RUNNING' },
      data: { status: 'FAILED', errorCode: 'BASELINE_EXECUTION_FAILED' },
    })
    return { success: false }
  }
  try {
    await deliverResponseExampleTest(prisma, runId)
  } catch {
    // The saved answer remains available while assessment delivery recovers.
  }
  return { success: true }
}
