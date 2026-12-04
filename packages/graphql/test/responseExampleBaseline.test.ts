import { randomUUID } from 'node:crypto'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import { getZurichMonthStart } from '@klicker-uzh/util'
import { verifyResponseExampleBaselineJob } from '@klicker-uzh/util/auth'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ContextWithUser } from '../src/lib/context.js'
import {
  getResponseExampleBaseline,
  handleRunResponseExampleBaseline,
  startResponseExampleBaseline,
} from '../src/services/responseExampleBaseline.js'
import { refreshResponseExampleSetDigest } from '../src/services/responseExamples.js'
import { deliverResponseExampleTest } from '../src/services/responseExampleTestEvaluation.js'

const ownerId = randomUUID()
const enqueue = vi.fn(async () => undefined)
const ctx = {
  prisma,
  user: { sub: ownerId, role: 'USER', scope: 'ACCOUNT_OWNER' },
  tasks: { runResponseExampleBaseline: { runNoWait: enqueue } },
} as unknown as ContextWithUser
let chatbotId: string
let resourceId: string
let exampleId: string
let candidateId: string
let setId: string
beforeAll(async () => {
  await requireDisposableDatabase(prisma)
  vi.stubEnv(
    'CHAT_BASELINE_INTERNAL_URL',
    'http://chat.internal.invalid/api/internal/response-example-baseline'
  )
  vi.stubEnv(
    'RESPONSE_EXAMPLE_BASELINE_JOB_SECRET',
    'synthetic-only-key-for-local-baseline-contract-tests'
  )
  await prisma.user.create({
    data: {
      id: ownerId,
      email: `${ownerId}@example.invalid`,
      shortname: 'synthetic-baseline',
      aiFeaturesEnabled: true,
    },
  })
  const course = await prisma.course.create({
    data: {
      name: 'Synthetic',
      displayName: 'Synthetic',
      ownerId,
      authType: 'SSO',
      startDate: new Date(),
      endDate: new Date(),
      groupDeadlineDate: new Date(),
    },
  })
  const chatbot = await prisma.chatbot.create({
    data: {
      name: 'Synthetic',
      courseId: course.id,
      ownerId,
      standardModeConfig: {
        tutorEnabled: true,
        explainerEnabled: false,
        quizzerEnabled: false,
        courseName: null,
        subjectDomain: null,
        languageOfInstruction: null,
        scopeNote: null,
      },
    },
  })
  chatbotId = chatbot.id
  const kb = await prisma.kB.create({ data: { name: 'Synthetic', ownerId } })
  await prisma.kBChatbot.create({
    data: { kbId: kb.id, chatbotId, isEnabled: true },
  })
  const resource = await prisma.kBResource.create({
    data: {
      kbId: kb.id,
      type: 'URL',
      title: 'Synthetic',
      sourceUrl: 'https://example.invalid/test',
      status: 'READY',
      activeResourceVersion: 1,
      activeContentSha256: 'a'.repeat(64),
    },
  })
  resourceId = resource.id
  const set = await prisma.responseExampleSet.create({
    data: {
      chatbotId,
      examples: {
        create: [
          {
            chatMode: 'tutor',
            studentMessage: 'Synthetic question',
            referenceAnswer: 'Synthetic ideal [1]',
            responseStyle: 'CONCISE_ANSWER',
            status: 'APPROVED',
            evidenceReferences: {
              create: {
                sourceId: resourceId,
                chunkId: 'test-chunk',
                contentHash: 'a'.repeat(64),
                citationIndex: 1,
                citationAnchor: 'page 1',
                evidenceEligible: true,
              },
            },
          },
          {
            chatMode: 'tutor',
            studentMessage: 'Unreviewed question',
            referenceAnswer: 'Unreviewed answer',
            responseStyle: 'CONCISE_ANSWER',
            status: 'CANDIDATE',
          },
        ],
      },
    },
    include: { examples: true },
  })
  exampleId = set.examples.find((example) => example.status === 'APPROVED')!.id
  candidateId = set.examples.find(
    (example) => example.status === 'CANDIDATE'
  )!.id
  setId = set.id
  await refreshResponseExampleSetDigest(prisma, set.id)
  await prisma.chatAccountUsage.create({
    data: {
      ownerId,
      usageClass: 'BASE',
      monthStart: getZurichMonthStart(new Date()),
      budgetCredits: 1,
      usedCredits: 0,
    },
  })
})
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: ownerId } })
  vi.unstubAllEnvs()
})

describe('single response example baseline', () => {
  it('snapshots one approved example and fences replay and replacement', async () => {
    const requestId = randomUUID()
    const started = await startResponseExampleBaseline(
      { chatbotId, exampleId, requestId, previousTestId: null },
      ctx
    )
    expect(started).toMatchObject({
      id: requestId,
      exampleId,
      question: 'Synthetic question',
      idealAnswer: 'Synthetic ideal [1]',
      status: 'QUEUED',
      stale: false,
    })
    expect(started?.expectedEvidence).toEqual([
      expect.objectContaining({ sourceId: resourceId, citationIndex: 1 }),
    ])
    expect(
      await getResponseExampleBaseline(
        { chatbotId, exampleId: candidateId },
        ctx
      )
    ).toBeNull()
    const calls = enqueue.mock.calls.length
    expect(
      (
        await startResponseExampleBaseline(
          { chatbotId, exampleId, requestId, previousTestId: null },
          ctx
        )
      )?.id
    ).toBe(requestId)
    expect(enqueue).toHaveBeenCalledTimes(calls)
    await expect(
      startResponseExampleBaseline(
        { chatbotId, exampleId, requestId: randomUUID(), previousTestId: null },
        ctx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'BASELINE_REQUEST_REPLACED' },
    })
    await expect(
      startResponseExampleBaseline(
        { chatbotId, exampleId: candidateId, requestId: randomUUID() },
        ctx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'BASELINE_NO_ELIGIBLE_EXAMPLE' },
    })

    const replacementId = randomUUID()
    const replaced = await startResponseExampleBaseline(
      {
        chatbotId,
        exampleId,
        requestId: replacementId,
        previousTestId: requestId,
      },
      ctx
    )
    expect(replaced?.id).toBe(replacementId)
    await expect(
      startResponseExampleBaseline(
        { chatbotId, exampleId, requestId, previousTestId: null },
        ctx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'BASELINE_REQUEST_REPLACED' },
    })
    expect(
      await prisma.responseExampleTest.count({ where: { exampleId } })
    ).toBe(1)
    expect(
      (await getResponseExampleBaseline({ chatbotId, exampleId }, ctx))?.id
    ).toBe(replacementId)

    const requests = [randomUUID(), randomUUID()]
    const concurrent = await Promise.allSettled(
      requests.map((nextId) =>
        startResponseExampleBaseline(
          {
            chatbotId,
            exampleId,
            requestId: nextId,
            previousTestId: replacementId,
          },
          ctx
        )
      )
    )
    const winners = concurrent.filter((result) => result.status === 'fulfilled')
    const losers = concurrent.filter((result) => result.status === 'rejected')
    expect(winners).toHaveLength(1)
    expect(losers).toHaveLength(1)
    expect(losers[0]).toMatchObject({
      reason: { extensions: { code: 'BASELINE_REQUEST_REPLACED' } },
    })
    expect(requests).toContain(
      (await getResponseExampleBaseline({ chatbotId, exampleId }, ctx))?.id
    )
  })

  it('allows an administrator to test only their own chatbot with an owner scope', async () => {
    const admin = {
      ...ctx,
      user: { ...ctx.user, role: 'ADMIN' },
    } as ContextWithUser
    const current = await getResponseExampleBaseline(
      { chatbotId, exampleId },
      admin
    )
    expect(current).not.toBeNull()
    const requestId = randomUUID()
    expect(
      await startResponseExampleBaseline(
        { chatbotId, exampleId, requestId, previousTestId: current!.id },
        admin
      )
    ).toMatchObject({ id: requestId })
    const otherAdmin = {
      ...admin,
      user: { ...admin.user, sub: randomUUID() },
    } as ContextWithUser
    expect(
      await getResponseExampleBaseline({ chatbotId, exampleId }, otherAdmin)
    ).toBeNull()
    await expect(
      startResponseExampleBaseline(
        { chatbotId, exampleId, requestId: randomUUID() },
        otherAdmin
      )
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
    const restrictedAdmin = {
      ...admin,
      user: { ...admin.user, scope: 'READ_ONLY' },
    } as ContextWithUser
    await expect(
      getResponseExampleBaseline({ chatbotId, exampleId }, restrictedAdmin)
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
  })

  it('isolates owners and marks configuration and reference changes stale', async () => {
    const other = {
      ...ctx,
      user: { ...ctx.user, sub: randomUUID() },
    } as ContextWithUser
    expect(
      await getResponseExampleBaseline({ chatbotId, exampleId }, other)
    ).toBeNull()
    await expect(
      startResponseExampleBaseline(
        { chatbotId, exampleId, requestId: randomUUID() },
        other
      )
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } })
    await prisma.responseExample.update({
      where: { id: candidateId },
      data: { referenceAnswer: 'Another example was edited' },
    })
    await refreshResponseExampleSetDigest(prisma, setId)
    expect(
      (await getResponseExampleBaseline({ chatbotId, exampleId }, ctx))?.stale
    ).toBe(false)
    await prisma.chatbot.update({
      where: { id: chatbotId },
      data: { knowledgeGraphRetrievalEnabled: true },
    })
    expect(
      (await getResponseExampleBaseline({ chatbotId, exampleId }, ctx))?.stale
    ).toBe(true)
    await prisma.chatbot.update({
      where: { id: chatbotId },
      data: { knowledgeGraphRetrievalEnabled: false },
    })
    await prisma.responseExample.update({
      where: { id: exampleId },
      data: { referenceAnswer: 'Changed ideal [1]' },
    })
    await refreshResponseExampleSetDigest(prisma, setId)
    expect(
      (await getResponseExampleBaseline({ chatbotId, exampleId }, ctx))?.stale
    ).toBe(true)
  })

  it('rejects a request identity already in use by another owner', async () => {
    const current = await getResponseExampleBaseline(
      { chatbotId, exampleId },
      ctx
    )
    const otherId = randomUUID()
    await prisma.user.create({
      data: {
        id: otherId,
        email: `${otherId}@example.invalid`,
        shortname: 'other-synthetic-baseline',
        aiFeaturesEnabled: true,
      },
    })
    try {
      const course = await prisma.course.create({
        data: {
          name: 'Synthetic',
          displayName: 'Synthetic',
          ownerId: otherId,
          authType: 'SSO',
          startDate: new Date(),
          endDate: new Date(),
          groupDeadlineDate: new Date(),
        },
      })
      const otherBot = await prisma.chatbot.create({
        data: { name: 'Synthetic', courseId: course.id, ownerId: otherId },
      })
      const otherSet = await prisma.responseExampleSet.create({
        data: { chatbotId: otherBot.id },
      })
      const otherExample = await prisma.responseExample.create({
        data: {
          setId: otherSet.id,
          chatMode: 'tutor',
          studentMessage: 'Synthetic question',
          referenceAnswer: 'Synthetic answer',
          responseStyle: 'CONCISE_ANSWER',
          status: 'CANDIDATE',
        },
      })
      const other = {
        ...ctx,
        user: { ...ctx.user, sub: otherId },
      } as ContextWithUser
      await expect(
        startResponseExampleBaseline(
          {
            chatbotId: otherBot.id,
            exampleId: otherExample.id,
            requestId: current!.id,
          },
          other
        )
      ).rejects.toMatchObject({
        extensions: { code: 'BASELINE_REQUEST_REPLACED' },
      })
      expect(
        await getResponseExampleBaseline({ chatbotId, exampleId }, ctx)
      ).toMatchObject({ id: current!.id })
    } finally {
      await prisma.user.deleteMany({ where: { id: otherId } })
    }
  })

  it('dispatches signed identifiers once and cannot overwrite a replacement', async () => {
    const previous = await getResponseExampleBaseline(
      { chatbotId, exampleId },
      ctx
    )
    const oldRunId = randomUUID()
    await startResponseExampleBaseline(
      {
        chatbotId,
        exampleId,
        requestId: oldRunId,
        previousTestId: previous!.id,
      },
      ctx
    )
    let replacementId: string | undefined
    const transport = vi.fn(
      async (_url: string | URL | Request, options?: RequestInit) => {
        const scope = JSON.parse(String(options?.body))
        expect(Object.keys(scope).sort()).toEqual([
          'caseId',
          'chatbotId',
          'ownerId',
          'runId',
        ])
        expect(scope).toEqual({
          ownerId,
          chatbotId,
          runId: oldRunId,
          caseId: exampleId,
        })
        const authorization = new Headers(options?.headers).get('authorization')
        expect(authorization).not.toBeNull()
        await verifyResponseExampleBaselineJob(
          authorization!.slice('Bearer '.length),
          scope,
          process.env.RESPONSE_EXAMPLE_BASELINE_JOB_SECRET
        )
        replacementId = randomUUID()
        await startResponseExampleBaseline(
          {
            chatbotId,
            exampleId,
            requestId: replacementId,
            previousTestId: oldRunId,
          },
          ctx
        )
        return Response.json({ continueRun: true })
      }
    )
    vi.stubGlobal('fetch', transport)
    try {
      await handleRunResponseExampleBaseline({ runId: oldRunId }, { prisma })
      await handleRunResponseExampleBaseline({ runId: oldRunId }, { prisma })
      expect(transport).toHaveBeenCalledTimes(1)
      expect(
        await getResponseExampleBaseline({ chatbotId, exampleId }, ctx)
      ).toMatchObject({
        id: replacementId,
        status: 'QUEUED',
        actualAnswer: null,
      })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('returns a locally saved target even when assessment delivery is unavailable', async () => {
    const current = await getResponseExampleBaseline(
      { chatbotId, exampleId },
      ctx
    )
    vi.stubEnv('RESPONSE_EXAMPLE_EVAL_BASE_URL', '')
    const transport = vi.fn(async () => {
      await prisma.responseExampleTest.updateMany({
        where: { id: current!.id, status: 'RUNNING' },
        data: {
          status: 'COMPLETED',
          actualAnswer: 'Synthetic observed answer',
          actualEvidence: [],
        },
      })
      return Response.json({ continueRun: true })
    })
    vi.stubGlobal('fetch', transport)
    try {
      expect(
        await handleRunResponseExampleBaseline(
          { runId: current!.id },
          { prisma }
        )
      ).toEqual({ success: true })
      expect(
        await getResponseExampleBaseline({ chatbotId, exampleId }, ctx)
      ).toMatchObject({
        status: 'COMPLETED',
        actualAnswer: 'Synthetic observed answer',
        assessmentStatus: 'UNAVAILABLE',
      })
      await handleRunResponseExampleBaseline({ runId: current!.id }, { prisma })
      expect(transport).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it.each([
    'paused',
    'revoked',
  ] as const)('does not export a saved answer when access is %s during preflight', async (condition) => {
    const current = await getResponseExampleBaseline(
      { chatbotId, exampleId },
      ctx
    )
    const testId = randomUUID()
    const started = await startResponseExampleBaseline(
      { chatbotId, exampleId, requestId: testId, previousTestId: current!.id },
      ctx
    )
    expect(started?.stale).toBe(false)
    await prisma.responseExampleTest.update({
      where: { id: testId },
      data: {
        status: 'COMPLETED',
        actualAnswer: 'Synthetic observed answer [1]',
        assessmentStatus: 'PENDING',
        errorCode: null,
      },
    })
    for (const [key, value] of Object.entries({
      BASE_URL: 'https://example.invalid',
      PUBLIC_KEY: 'pk-example',
      SECRET_KEY: 'test-only',
      EVALUATOR_ID: 'evaluator',
      RULE_ID: 'rule',
    }))
      vi.stubEnv('RESPONSE_EXAMPLE_EVAL_' + key, value)
    const transport = vi.fn(
      async (_url: string | URL | Request, options?: RequestInit) => {
        expect(options?.method).toBe('GET')
        if (condition === 'paused') {
          await prisma.chatbot.update({
            where: { id: chatbotId },
            data: { status: 'PAUSED' },
          })
        } else {
          await prisma.user.update({
            where: { id: ownerId },
            data: { aiFeaturesEnabled: false },
          })
        }
        return Response.json({
          id: 'rule',
          enabled: true,
          sampling: 1,
          evaluatorAssignments: [{ evaluatorId: 'evaluator' }],
          filter: [
            {
              type: 'stringOptions',
              column: 'name',
              operator: 'any of',
              value: ['klicker.single-example'],
            },
          ],
        })
      }
    )
    vi.stubGlobal('fetch', transport)
    try {
      await deliverResponseExampleTest(prisma, testId)
      expect(transport).toHaveBeenCalledTimes(1)
      expect(transport.mock.calls[0]?.[1]?.method).toBe('GET')
      expect(
        (
          await prisma.responseExampleTest.findUniqueOrThrow({
            where: { id: testId },
          })
        ).assessmentStatus
      ).toBe('PENDING')
    } finally {
      await prisma.chatbot.update({
        where: { id: chatbotId },
        data: { status: 'DRAFT' },
      })
      await prisma.user.update({
        where: { id: ownerId },
        data: { aiFeaturesEnabled: true },
      })
      vi.unstubAllGlobals()
      vi.stubEnv('RESPONSE_EXAMPLE_EVAL_BASE_URL', '')
    }
  })

  it('exports the pinned reference after a later approved example edit', async () => {
    const current = await getResponseExampleBaseline(
      { chatbotId, exampleId },
      ctx
    )
    const testId = randomUUID()
    const started = await startResponseExampleBaseline(
      { chatbotId, exampleId, requestId: testId, previousTestId: current!.id },
      ctx
    )
    expect(started?.stale).toBe(false)
    await prisma.responseExampleTest.update({
      where: { id: testId },
      data: {
        status: 'COMPLETED',
        actualAnswer: 'Synthetic observed answer [1]',
        assessmentStatus: 'PENDING',
        errorCode: null,
      },
    })
    for (const [key, value] of Object.entries({
      BASE_URL: 'https://example.invalid',
      PUBLIC_KEY: 'pk-example',
      SECRET_KEY: 'test-only',
      EVALUATOR_ID: 'evaluator',
      RULE_ID: 'rule',
    }))
      vi.stubEnv('RESPONSE_EXAMPLE_EVAL_' + key, value)
    const posted: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string | URL | Request, options?: RequestInit) => {
        if (options?.method === 'POST') {
          posted.push(JSON.parse(String(options.body)))
          return new Response(null, { status: 200 })
        }
        await prisma.responseExample.update({
          where: { id: exampleId },
          data: { referenceAnswer: 'Updated synthetic ideal [1]' },
        })
        return Response.json({
          id: 'rule',
          enabled: true,
          sampling: 1,
          evaluatorAssignments: [{ evaluatorId: 'evaluator' }],
          filter: [
            {
              type: 'stringOptions',
              column: 'name',
              operator: 'any of',
              value: ['klicker.single-example'],
            },
          ],
        })
      })
    )
    try {
      await deliverResponseExampleTest(prisma, testId)
      expect(posted).toHaveLength(1)
      expect(posted[0]).toMatchObject({
        resourceSpans: [
          {
            scopeSpans: [
              {
                spans: [
                  {
                    attributes: expect.arrayContaining([
                      {
                        key: 'langfuse.observation.metadata.reference',
                        value: { stringValue: started!.idealAnswer },
                      },
                    ]),
                  },
                ],
              },
            ],
          },
        ],
      })
      expect(
        await getResponseExampleBaseline({ chatbotId, exampleId }, ctx)
      ).toMatchObject({ stale: true, assessmentStatus: 'SUBMITTED' })
    } finally {
      vi.unstubAllGlobals()
      vi.stubEnv('RESPONSE_EXAMPLE_EVAL_BASE_URL', '')
    }
  })

  it('keeps enqueue failure and deadline expiration idempotent without losing local answers', async () => {
    const current = await getResponseExampleBaseline(
      { chatbotId, exampleId },
      ctx
    )
    const failedId = randomUUID()
    enqueue.mockRejectedValueOnce(new Error('synthetic enqueue failure'))
    const failed = await startResponseExampleBaseline(
      {
        chatbotId,
        exampleId,
        requestId: failedId,
        previousTestId: current!.id,
      },
      ctx
    )
    expect(failed).toMatchObject({
      status: 'FAILED',
      errorCode: 'BASELINE_ENQUEUE_FAILED',
    })
    const calls = enqueue.mock.calls.length
    expect(
      (
        await startResponseExampleBaseline(
          {
            chatbotId,
            exampleId,
            requestId: failedId,
            previousTestId: current!.id,
          },
          ctx
        )
      )?.status
    ).toBe('FAILED')
    expect(enqueue).toHaveBeenCalledTimes(calls)
    const nextId = randomUUID()
    await startResponseExampleBaseline(
      { chatbotId, exampleId, requestId: nextId, previousTestId: failedId },
      ctx
    )
    await prisma.responseExampleTest.update({
      where: { id: nextId },
      data: { deadline: new Date(Date.now() - 1000) },
    })
    expect(
      await getResponseExampleBaseline({ chatbotId, exampleId }, ctx)
    ).toMatchObject({
      status: 'FAILED',
      errorCode: 'BASELINE_DEADLINE_EXCEEDED',
    })
    expect(
      await handleRunResponseExampleBaseline({ runId: nextId }, { prisma })
    ).toEqual({ success: false })
    await prisma.responseExampleTest.update({
      where: { id: nextId },
      data: {
        status: 'COMPLETED',
        errorCode: null,
        actualAnswer: 'Late saved answer',
        assessmentStatus: 'SUBMITTED',
      },
    })
    expect(
      await getResponseExampleBaseline({ chatbotId, exampleId }, ctx)
    ).toMatchObject({
      status: 'COMPLETED',
      actualAnswer: 'Late saved answer',
      assessmentStatus: 'UNAVAILABLE',
    })
    expect(
      (
        await prisma.responseExampleTest.findUniqueOrThrow({
          where: { id: nextId },
        })
      ).assessmentStatus
    ).toBe('SUBMITTED')
    await prisma.kBResource.update({
      where: { id: resourceId },
      data: { activeContentSha256: 'b'.repeat(64) },
    })
    expect(
      (await getResponseExampleBaseline({ chatbotId, exampleId }, ctx))?.stale
    ).toBe(true)
  })
})
