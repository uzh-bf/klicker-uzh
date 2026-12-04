import { createHash } from 'node:crypto'
import type { Prisma, PrismaClient } from '@klicker-uzh/prisma/client'
import {
  evaluateResponseExampleCurrentEligibility,
  loadCurrentResponseExampleResources,
} from '@klicker-uzh/util/response-example-eligibility'
import { z } from 'zod'

const observationName = 'klicker.single-example'
const requestDeadlineMs = 3_000
const evidenceSchema = z
  .array(
    z.object({
      sourceId: z.string().guid(),
      contentHash: z.string(),
      citationIndex: z.number().int().positive(),
    })
  )
  .min(1)

function connection() {
  const url = URL.parse(process.env.RESPONSE_EXAMPLE_EVAL_BASE_URL ?? '')
  const publicKey = process.env.RESPONSE_EXAMPLE_EVAL_PUBLIC_KEY
  const secretKey = process.env.RESPONSE_EXAMPLE_EVAL_SECRET_KEY
  const evaluatorId = process.env.RESPONSE_EXAMPLE_EVAL_EVALUATOR_ID
  const ruleId = process.env.RESPONSE_EXAMPLE_EVAL_RULE_ID
  if (
    !url ||
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !publicKey ||
    !secretKey ||
    !evaluatorId ||
    !ruleId
  )
    return null
  return {
    url: url.href.replace(/\/$/, ''),
    authorization:
      'Basic ' + Buffer.from(publicKey + ':' + secretKey).toString('base64'),
    evaluatorId,
    ruleId,
  }
}

type Connection = NonNullable<ReturnType<typeof connection>>

function ids(testId: string) {
  const traceId = testId.replaceAll('-', '')
  const observationId = createHash('sha256')
    .update('klicker.single-example:' + testId)
    .digest('hex')
    .slice(0, 16)
  return { traceId, observationId }
}

function api(config: Connection, path: string, body?: unknown) {
  return fetch(config.url + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: config.authorization,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(requestDeadlineMs),
  })
}

function observation(test: {
  id: string
  question: string
  actualAnswer: string
  idealAnswer: string
  createdAt: Date
}) {
  const { traceId, observationId } = ids(test.id)
  const time = (BigInt(test.createdAt.getTime()) * 1_000_000n).toString()
  const attributes = Object.entries({
    'langfuse.observation.type': 'span',
    'langfuse.observation.input': test.question,
    'langfuse.observation.output': test.actualAnswer,
    'langfuse.observation.metadata.reference': test.idealAnswer,
  }).map(([key, stringValue]) => ({ key, value: { stringValue } }))
  return {
    resourceSpans: [
      {
        resource: {
          attributes: [
            {
              key: 'service.name',
              value: { stringValue: 'klicker-response-example-test' },
            },
          ],
        },
        scopeSpans: [
          {
            scope: { name: 'klicker-response-example-test' },
            spans: [
              {
                traceId,
                spanId: observationId,
                name: observationName,
                kind: 1,
                startTimeUnixNano: time,
                endTimeUnixNano: time,
                attributes,
              },
            ],
          },
        ],
      },
    ],
  }
}

// An unavailable rule is a pre-send failure. No observation could have reached the judge.
async function acceptsSingleExample(config: Connection) {
  try {
    const response = await api(
      config,
      '/api/public/v2/evaluation-rules/' + encodeURIComponent(config.ruleId)
    )
    if (!response.ok) return false
    const rule = await response.json()
    return (
      rule.id === config.ruleId &&
      rule.enabled === true &&
      rule.sampling === 1 &&
      Array.isArray(rule.evaluatorAssignments) &&
      rule.evaluatorAssignments.length === 1 &&
      rule.evaluatorAssignments[0]?.evaluatorId === config.evaluatorId &&
      Array.isArray(rule.filter) &&
      rule.filter.some(
        (condition: {
          type?: string
          column?: string
          operator?: string
          value?: unknown
        }) =>
          condition.type === 'stringOptions' &&
          condition.column === 'name' &&
          condition.operator === 'any of' &&
          Array.isArray(condition.value) &&
          condition.value.length === 1 &&
          condition.value[0] === observationName
      )
    )
  } catch {
    return false
  }
}

export async function deliverResponseExampleTest(
  prisma: PrismaClient,
  testId: string
) {
  const config = connection()
  const unsent: Prisma.ResponseExampleTestWhereInput = {
    id: testId,
    status: 'COMPLETED',
    errorCode: null,
    assessmentStatus: {
      in: ['PENDING', 'UNAVAILABLE'],
    },
    deadline: { gt: new Date() },
  }
  const markUnavailable = () =>
    prisma.responseExampleTest.updateMany({
      where: unsent,
      data: { assessmentStatus: 'UNAVAILABLE' },
    })
  if (!config) {
    await markUnavailable()
    return
  }
  const test = await prisma.responseExampleTest.findFirst({
    where: unsent,
    select: {
      id: true,
      ownerId: true,
      question: true,
      idealAnswer: true,
      actualAnswer: true,
      expectedEvidence: true,
      createdAt: true,
      example: {
        select: { set: { select: { chatbotId: true } } },
      },
    },
  })
  if (!test?.actualAnswer) return
  if (!(await acceptsSingleExample(config))) {
    await markUnavailable()
    return
  }
  const evidence = evidenceSchema.safeParse(test.expectedEvidence)
  const resources = evidence.success
    ? await loadCurrentResponseExampleResources(
        prisma,
        test.example.set.chatbotId,
        evidence.data.map((ref) => ref.sourceId)
      )
    : []
  if (
    !evidence.success ||
    !evaluateResponseExampleCurrentEligibility(
      {
        referenceAnswer: test.idealAnswer,
        evidenceReferences: evidence.data,
      },
      resources
    ).eligible
  ) {
    await markUnavailable()
    return
  }
  const permitted = await prisma.responseExampleTest.updateMany({
    where: {
      ...unsent,
      deadline: { gt: new Date() },
      example: {
        status: 'APPROVED',
        set: {
          chatbot: {
            ownerId: test.ownerId,
            status: { not: 'PAUSED' },
            owner: { aiFeaturesEnabled: true },
          },
        },
      },
    },
    data: { assessmentStatus: 'SENDING' },
  })
  if (permitted.count !== 1) return
  // Duplicate OTLP delivery can invoke a native evaluator twice even when one
  // score is visible. A claimed submission can only be reconciled by reading.
  try {
    const response = await api(
      config,
      '/api/public/otel/v1/traces',
      observation({ ...test, actualAnswer: test.actualAnswer })
    )
    if (response.ok)
      await prisma.responseExampleTest.updateMany({
        where: { id: testId, assessmentStatus: 'SENDING' },
        data: { assessmentStatus: 'SUBMITTED' },
      })
  } catch {
    /* Preserve the ambiguous send for score readback. */
  }
}

const scoreSchema = z.object({
  source: z.literal('EVAL'),
  dataType: z.literal('CATEGORICAL'),
  value: z.enum(['PASS', 'NEEDS_ATTENTION']),
  comment: z.string().trim().min(1).max(1600),
  subject: z.object({
    kind: z.literal('observation'),
    id: z.string(),
    traceId: z.string(),
  }),
  metadata: z.object({
    evaluator_id: z.string(),
    evaluation_rule_id: z.string(),
  }),
})

export async function refreshResponseExampleAssessment(
  prisma: PrismaClient,
  testId: string
) {
  const config = connection()
  if (!config) return
  const where: Prisma.ResponseExampleTestWhereInput = {
    id: testId,
    status: 'COMPLETED',
    assessmentStatus: {
      in: ['SUBMITTED', 'SENDING'],
    },
  }
  if (!(await prisma.responseExampleTest.count({ where }))) return
  const { traceId, observationId } = ids(testId)
  const query = new URLSearchParams({
    fields: 'subject,details',
    source: 'EVAL',
    dataType: 'CATEGORICAL',
    traceId,
    observationId,
  })
  try {
    const response = await api(config, '/api/public/v3/scores?' + query)
    if (!response.ok) return
    const result = await response.json()
    if (!Array.isArray(result.data)) return
    const matches = result.data
      .map((s: unknown) => scoreSchema.safeParse(s))
      .flatMap((s: ReturnType<typeof scoreSchema.safeParse>) =>
        s.success &&
        s.data.subject.id === observationId &&
        s.data.subject.traceId === traceId &&
        s.data.metadata.evaluator_id === config.evaluatorId &&
        s.data.metadata.evaluation_rule_id === config.ruleId
          ? [s.data]
          : []
      )
    if (matches.length !== 1) return
    const { value, comment } = matches[0]!
    await prisma.responseExampleTest.updateMany({
      where,
      data: {
        assessmentStatus: 'COMPLETE',
        assessment: { status: value, explanation: comment },
      },
    })
  } catch {
    /* The lecturer can always read the locally saved answer. */
  }
}

export async function reconcileResponseExampleAssessments(
  prisma: PrismaClient
) {
  if (!connection()) return
  const pending = await prisma.responseExampleTest.findMany({
    where: {
      status: 'COMPLETED',
      errorCode: null,
      OR: [
        {
          assessmentStatus: { in: ['PENDING', 'UNAVAILABLE'] },
          deadline: { gt: new Date() },
        },
        // A late judge result can still be read safely after new submissions expire.
        {
          assessmentStatus: { in: ['SENDING', 'SUBMITTED'] },
          deadline: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      ],
    },
    select: { id: true, assessmentStatus: true, updatedAt: true },
    orderBy: { updatedAt: 'asc' },
    take: 20,
  })
  for (const item of pending) {
    // Rotate the bounded window even when a submitted result never receives a
    // score. Other examples must still progress while this one awaits readback.
    const due = await prisma.responseExampleTest.updateMany({
      where: {
        id: item.id,
        updatedAt: item.updatedAt,
        assessmentStatus: item.assessmentStatus,
      },
      data: { updatedAt: new Date() },
    })
    if (!due.count) continue
    if (
      item.assessmentStatus === 'PENDING' ||
      item.assessmentStatus === 'UNAVAILABLE'
    ) {
      await deliverResponseExampleTest(prisma, item.id)
    } else {
      await refreshResponseExampleAssessment(prisma, item.id)
    }
  }
}
