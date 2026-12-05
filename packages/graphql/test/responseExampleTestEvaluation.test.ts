import { randomUUID } from 'node:crypto'
import type {
  PrismaClient,
  ResponseExampleAssessmentStatus,
} from '@klicker-uzh/prisma/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  deliverResponseExampleTest,
  refreshResponseExampleAssessment,
} from '../src/services/responseExampleTestEvaluation.js'

const testId = randomUUID()
const resourceId = randomUUID()
const evidence = {
  sourceId: resourceId,
  citationIndex: 1,
  contentHash: 'a'.repeat(64),
}

function setup() {
  let state: ResponseExampleAssessmentStatus = 'PENDING'
  const row = {
    id: testId,
    ownerId: randomUUID(),
    question: 'Synthetic question',
    idealAnswer: 'Reference [1].',
    actualAnswer: 'Observed answer [1].',
    expectedEvidence: [evidence],
    createdAt: new Date(),
    example: { status: 'APPROVED', set: { chatbotId: randomUUID() } },
  }
  const matches = (
    condition:
      | ResponseExampleAssessmentStatus
      | { in: ResponseExampleAssessmentStatus[] }
  ) =>
    typeof condition === 'string'
      ? condition === state
      : condition.in.includes(state)
  const updateMany = vi.fn(async ({ where, data }) => {
    if (!matches(where.assessmentStatus)) return { count: 0 }
    state = data.assessmentStatus
    return { count: 1 }
  })
  const db = {
    $queryRaw: vi.fn(async () => [
      {
        id: resourceId,
        activeContentSha256: evidence.contentHash,
        deletedAt: null,
      },
    ]),
    responseExampleTest: {
      updateMany,
      findFirst: vi.fn(async ({ where }) =>
        matches(where.assessmentStatus) ? row : null
      ),
      count: vi.fn(async ({ where }) =>
        Number(matches(where.assessmentStatus))
      ),
    },
  } as unknown as PrismaClient
  return { db, state: () => state, updateMany }
}

beforeEach(() => {
  for (const [key, value] of Object.entries({
    BASE_URL: 'https://example.invalid',
    PUBLIC_KEY: 'pk-example',
    SECRET_KEY: 'test-only',
    EVALUATOR_ID: 'evaluator',
    RULE_ID: 'rule',
  }))
    vi.stubEnv('RESPONSE_EXAMPLE_EVAL_' + key, value)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('distinguishes an unreachable preflight from an ambiguous submission and only reconciles the latter by reading', async () => {
  const test = setup()
  const posted: Record<string, unknown>[] = []
  let failPreflight = true
  let span: { traceId: string; spanId: string } | undefined
  let wrongEvaluator = true
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit) => {
      if (url.includes('evaluation-rules')) {
        if (failPreflight) throw new Error('fixture offline')
        return Response.json({
          id: 'rule',
          enabled: true,
          sampling: 1,
          filter: [
            {
              type: 'stringOptions',
              column: 'name',
              operator: 'any of',
              value: ['klicker.single-example'],
            },
          ],
          evaluatorAssignments: [{ evaluatorId: 'evaluator' }],
        })
      }
      if (options.method === 'POST') {
        const payload = JSON.parse(String(options.body))
        posted.push(payload)
        span = payload.resourceSpans[0].scopeSpans[0].spans[0]
        throw new Error('server accepted observation, reply lost')
      }
      return Response.json({
        data: [
          {
            source: 'EVAL',
            dataType: 'CATEGORICAL',
            value: 'NEEDS_ATTENTION',
            comment: 'Synthetic rationale',
            subject: {
              kind: 'observation',
              id: span?.spanId,
              traceId: span?.traceId,
            },
            metadata: {
              evaluation_rule_id: 'rule',
              evaluator_id: wrongEvaluator ? 'unrelated' : 'evaluator',
            },
          },
        ],
      })
    })
  )
  await deliverResponseExampleTest(test.db, testId)
  expect(test.state()).toBe('UNAVAILABLE')
  expect(posted).toHaveLength(0)
  failPreflight = false
  await deliverResponseExampleTest(test.db, testId)
  expect(test.state()).toBe('SENDING')
  await deliverResponseExampleTest(test.db, testId)
  await refreshResponseExampleAssessment(test.db, testId)
  expect(test.state()).toBe('SENDING')
  wrongEvaluator = false
  await refreshResponseExampleAssessment(test.db, testId)
  expect(test.state()).toBe('COMPLETE')
  expect(posted).toHaveLength(1)
  expect(test.updateMany).toHaveBeenLastCalledWith(
    expect.objectContaining({
      data: {
        assessmentStatus: 'COMPLETE',
        assessment: {
          status: 'NEEDS_ATTENTION',
          explanation: 'Synthetic rationale',
        },
      },
    })
  )
})
