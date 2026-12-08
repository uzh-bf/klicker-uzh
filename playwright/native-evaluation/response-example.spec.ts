import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import * as jose from 'jose'
import { getZurichMonthStart } from '@klicker-uzh/util'
import { computeResponseExampleSetDigest } from '@klicker-uzh/util/response-example-digest'
import { seedResponseExamples } from '../../packages/prisma-data/src/data/seedResponseExamples.js'
import { getPrisma } from '../global-setup.js'
import {
  CHATBOT_ID,
  chatUrl,
  ensureChatbotSeeded,
  getEnrolledParticipantId,
  setDisclaimerState,
  setParticipantToken,
} from '../util/chat.js'
import { USER_ID_TEST, USER_ID_TEST2 } from '../util/constants.js'
import { expect, test } from '../util/fixtures.js'
import { mockGrowthBookFeatureFlags } from '../util/fixtures/manage.js'

// Run only against a pre-seeded, marked disposable database and a synthetic
// Langfuse project. The model/MCP fixture exposes /stats and the judge fixture
// emits judge-request records; the real Langfuse evaluator remains in use.
test.skip(
  process.env.KLICKER_NATIVE_EVALUATION !== '1',
  'Requires an explicitly provisioned synthetic native-evaluation lab.'
)

const exampleId = 'a1111111-1111-4111-8111-111111111111'
const kbId = '7f8f2d21-5b7e-4d6b-9c42-1c0e6e4d7a02'
const question = 'QUESTION6765: Compare payments at different times.'
const reference = 'REFERENCE6765: Compare payments on the same time basis. [1]'
const require = createRequire(import.meta.url)

function setting(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing synthetic proof setting: ${name}`)
  return value
}

function fixture() {
  const project = setting('KLICKER_NATIVE_EVAL_COMPOSE_PROJECT')
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(project) || !project.includes('native'))
    throw new Error('Expected a synthetic native-evaluation Compose project')
  const base = new URL(setting('KLICKER_NATIVE_EVAL_TRANSPORT_URL'))
  if (
    base.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost'].includes(base.hostname) ||
    base.username ||
    base.password
  )
    throw new Error('The synthetic transport must use a loopback URL')
  const appContainer = setting('KLICKER_NATIVE_EVAL_APP_CONTAINER')
  const judgeContainer = setting('KLICKER_NATIVE_EVAL_JUDGE_CONTAINER')
  const proxyContainer = setting('KLICKER_NATIVE_EVAL_PROXY_CONTAINER')
  const ids: Record<string, string> = {}
  for (const [container, service] of [
    [judgeContainer, 'fixture'],
    [proxyContainer, 'proxy'],
  ]) {
    const fields = execFileSync(
      'docker',
      [
        'inspect',
        '--format',
        '{{.Id}}|{{index .Config.Labels "com.docker.compose.project"}}|{{index .Config.Labels "com.docker.compose.service"}}|{{.State.Running}}',
        container,
      ],
      { encoding: 'utf8' }
    )
      .trim()
      .split('|')
    const [id, actualProject, actualService, running] = fields
    if (
      fields.length !== 4 ||
      !/^[a-f0-9]{64}$/.test(id ?? '') ||
      actualProject !== project ||
      actualService !== service ||
      running !== 'true'
    )
      throw new Error(
        `Synthetic ${service} container is not running in the requested project`
      )
    ids[service] = id!
  }
  return {
    base,
    appContainer,
    judgeContainer: ids.fixture!,
    proxyContainer: ids.proxy!,
  }
}

type Fixture = ReturnType<typeof fixture>
type Stats = {
  model_initial_requests: number
  mcp_tool_calls: number
  mcp_scope_header_seen: boolean
  question_seen_by_model: boolean
  reference_seen_by_model: boolean
}

function modelStats(lab: Fixture): Stats {
  return JSON.parse(
    execFileSync(
      'docker',
      [
        'exec',
        lab.appContainer,
        'curl',
        '-fsS',
        new URL('/stats', lab.base).href,
      ],
      { encoding: 'utf8' }
    )
  )
}

function judgeRecords(lab: Fixture): Array<Record<string, unknown>> {
  return execFileSync('docker', ['logs', lab.judgeContainer], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter((line) => line.includes('"event": "judge-request"'))
    .map((line) => JSON.parse(line))
    .filter(
      (entry) => entry.has_question && entry.has_actual && entry.has_reference
    )
}

function proxy(lab: Fixture, action: 'stop' | 'start') {
  execFileSync('docker', [action, lab.proxyContainer], { stdio: 'ignore' })
}

test('assesses one example and preserves normal workflows during an outage', async ({
  page,
  context,
  loginLecturer,
}, testInfo) => {
  if (process.env.KLICKER_PLAYWRIGHT_PRESERVE_DATABASE !== '1')
    throw new Error('Run through the host launcher with --preserve-database')
  const lab = fixture()
  const prisma = await getPrisma()
  await ensureChatbotSeeded()
  await seedResponseExamples(prisma)
  await prisma.responseExample.update({
    where: { id: exampleId },
    data: { studentMessage: question, referenceAnswer: reference },
  })
  const set = await prisma.responseExampleSet.findFirstOrThrow({
    where: { chatbotId: CHATBOT_ID },
    include: { examples: { include: { evidenceReferences: true } } },
  })
  await prisma.responseExampleSet.update({
    where: { id: set.id },
    data: { digest: computeResponseExampleSetDigest(set) },
  })
  const server = await prisma.chatbotMCPServer.upsert({
    where: { name: 'KB' },
    create: {
      name: 'KB',
      url: new URL('/mcp', lab.base).href,
      authType: 'bearer',
      authSecret: 'synthetic-local-only',
      isActive: true,
    },
    update: {
      url: new URL('/mcp', lab.base).href,
      authType: 'bearer',
      authSecret: 'synthetic-local-only',
      isActive: true,
    },
  })
  await prisma.chatbotMCPConfig.updateMany({
    where: { chatbotId: CHATBOT_ID, chatMode: 'tutor' },
    data: { isEnabled: false },
  })
  await prisma.chatbotMCPConfig.upsert({
    where: {
      chatbotId_mcpServerId_chatMode: {
        chatbotId: CHATBOT_ID,
        mcpServerId: server.id,
        chatMode: 'tutor',
      },
    },
    create: {
      chatbotId: CHATBOT_ID,
      mcpServerId: server.id,
      chatMode: 'tutor',
      allowedTools: ['doc_query'],
      parameters: { required: true, toolAlias: 'doc_query', kb_id: kbId },
      isEnabled: true,
    },
    update: {
      allowedTools: ['doc_query'],
      parameters: { required: true, toolAlias: 'doc_query', kb_id: kbId },
      isEnabled: true,
    },
  })
  const usageKey = {
    ownerId: USER_ID_TEST,
    usageClass: 'BASE' as const,
    monthStart: getZurichMonthStart(new Date()),
  }
  await prisma.chatAccountUsage.upsert({
    where: { ownerId_usageClass_monthStart: usageKey },
    create: { ...usageKey, budgetCredits: 100, usedCredits: 0 },
    update: { budgetCredits: 100 },
  })

  const before = modelStats(lab)
  expect(before.reference_seen_by_model).toBe(false)
  const beforeJudges = judgeRecords(lab).length
  const browserRequests: string[] = []
  context.on('request', (request) => browserRequests.push(request.url()))
  await mockGrowthBookFeatureFlags(page, {
    aiBeta: true,
    responseExamples: true,
  })
  await loginLecturer()
  const manageUrl = setting('URL_MANAGE')
  const reviewUrl = `${manageUrl}/resources/chatbots?chatbotId=${CHATBOT_ID}&view=knowledge&responseExampleId=${exampleId}`
  await page.goto(reviewUrl, { waitUntil: 'domcontentloaded' })
  const example = page.getByTestId(`response-example-${exampleId}`)
  await expect(example).toBeVisible()
  await example.getByTestId(`response-example-approve-${exampleId}`).click()
  await example.getByTestId('response-example-baseline-open').click()
  const panel = example.getByTestId('response-example-baseline')
  async function startNextTest() {
    const previous = await prisma.responseExampleTest.findUnique({
      where: { exampleId },
      select: { id: true },
    })
    const resultPromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/graphql') &&
        response
          .request()
          .postData()
          ?.includes('StartResponseExampleBaseline') === true
    )
    await panel.getByTestId('response-example-baseline-start').click()
    const result = await (await resultPromise).json()
    expect(result.errors).toBeUndefined()
    const id = result.data?.startResponseExampleBaseline?.id
    expect(id).toBeTruthy()
    expect(id).not.toBe(previous?.id)
    await expect
      .poll(
        async () => {
          const saved = await prisma.responseExampleTest.findUnique({
            where: { exampleId },
            select: { id: true, status: true },
          })
          return saved && saved.id === id ? saved.status : null
        },
        { timeout: 150_000 }
      )
      .toBe('COMPLETED')
    await panel.getByTestId('response-example-baseline-refresh').click()
  }
  await startNextTest()
  await expect(panel).toHaveAttribute('data-test-status', 'COMPLETED', {
    timeout: 150_000,
  })
  await expect(panel).toHaveAttribute('data-assessment-status', 'COMPLETE', {
    timeout: 150_000,
  })
  await expect(panel).toHaveAttribute('data-verdict', 'NEEDS_ATTENTION')
  await expect(
    panel.getByTestId('response-example-baseline-answer-actual')
  ).toContainText('ACTUAL6765')
  await expect(
    panel.getByTestId('response-example-baseline-answer-ideal')
  ).toContainText('REFERENCE6765')
  const first = await prisma.responseExampleTest.findUniqueOrThrow({
    where: { exampleId },
  })
  expect(
    await prisma.responseExampleBaselineOperation.count({
      where: { runId: first.id, status: 'SETTLED' },
    })
  ).toBe(1)
  const after = modelStats(lab)
  expect(after.model_initial_requests - before.model_initial_requests).toBe(1)
  expect(after.mcp_tool_calls - before.mcp_tool_calls).toBe(1)
  expect(after.mcp_scope_header_seen).toBe(true)
  expect(after.question_seen_by_model).toBe(true)
  expect(after.reference_seen_by_model).toBe(false)
  const judged = judgeRecords(lab)
  expect(judged.length - beforeJudges).toBe(1)
  expect(judged.at(-1)).toMatchObject({
    has_question: true,
    has_actual: true,
    has_reference: true,
  })
  await panel.screenshot({
    path: testInfo.outputPath('native-scored.png'),
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await example.getByTestId('response-example-baseline-open').click()
  await expect(panel).toHaveAttribute('data-verdict', 'NEEDS_ATTENTION')
  expect(
    (
      await prisma.responseExampleTest.findUniqueOrThrow({
        where: { exampleId },
      })
    ).id
  ).toBe(first.id)

  // The second owner can neither read nor start the first owner's test.
  const token = await new jose.SignJWT({
    sub: USER_ID_TEST2,
    email: 'synthetic-other-owner@example.invalid',
    role: 'USER',
    scope: 'ACCOUNT_OWNER',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(setting('APP_ORIGIN_AUTH'))
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(setting('APP_SECRET')))
  const hashes = require('../../packages/graphql/dist/client.json') as Record<
    string,
    string
  >
  const api = new URL(manageUrl)
  api.hostname = api.hostname.replace(/^manage\./, 'api.')
  api.pathname = '/api/graphql'
  async function graphql(operationName: string, variables: object) {
    expect(hashes[operationName]).toMatch(/^[a-f0-9]{64}$/)
    const response = await page.request.post(api.href, {
      headers: {
        authorization: `Bearer ${token}`,
        'x-graphql-yoga-csrf': 'true',
      },
      data: {
        operationName,
        variables,
        extensions: {
          persistedQuery: { version: 1, sha256Hash: hashes[operationName] },
        },
      },
    })
    expect(response.status()).toBe(200)
    return response.json()
  }
  const otherRead = await graphql('GetResponseExampleBaseline', {
    chatbotId: CHATBOT_ID,
    exampleId,
  })
  expect(otherRead.errors).toBeUndefined()
  expect(otherRead.data).toEqual({ getResponseExampleBaseline: null })
  const otherStart = await graphql('StartResponseExampleBaseline', {
    chatbotId: CHATBOT_ID,
    exampleId,
    requestId: randomUUID(),
    previousTestId: first.id,
  })
  expect(otherStart.data).toEqual({ startResponseExampleBaseline: null })
  expect(otherStart.errors).toEqual([
    expect.objectContaining({
      extensions: expect.objectContaining({ code: 'FORBIDDEN' }),
    }),
  ])

  let proxyStopped = false
  try {
    proxy(lab, 'stop')
    proxyStopped = true
    await startNextTest()
    await expect(panel).toHaveAttribute('data-test-status', 'COMPLETED', {
      timeout: 150_000,
    })
    await expect(panel).toHaveAttribute(
      'data-assessment-status',
      'UNAVAILABLE',
      { timeout: 60_000 }
    )
    await expect(
      panel.getByTestId('response-example-baseline-answer-actual')
    ).toContainText('ACTUAL6765')
    const second = await prisma.responseExampleTest.findUniqueOrThrow({
      where: { exampleId },
    })
    expect(second.id).not.toBe(first.id)
    expect(
      await prisma.responseExampleBaselineOperation.count({
        where: { runId: second.id, status: 'SETTLED' },
      })
    ).toBe(1)
    await panel.screenshot({
      path: testInfo.outputPath('native-outage.png'),
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await example.getByTestId('response-example-baseline-open').click()
    await expect(
      panel.getByTestId('response-example-baseline-answer-actual')
    ).toContainText('ACTUAL6765')
    expect(
      (
        await prisma.responseExampleTest.findUniqueOrThrow({
          where: { exampleId },
        })
      ).id
    ).toBe(second.id)

    // Preview/capture and participant chat still use their normal real routes.
    const preview = await context.newPage()
    await preview.goto(`${chatUrl()}/preview/${CHATBOT_ID}`, {
      waitUntil: 'domcontentloaded',
    })
    await preview.getByTestId('chat-welcome-suggestion').first().click()
    await preview
      .getByTestId('chat-composer-input')
      .fill('QUESTION6765: Compare another pair of payments.')
    await preview.getByTestId('chat-send-button').click()
    await preview
      .getByTestId('owner-preview-response-example-capture')
      .click({ timeout: 60_000 })
    await expect(
      preview.getByTestId('owner-preview-response-example-review')
    ).toBeVisible()
    await preview.close()
    const participant = await context.newPage()
    const participantId = await getEnrolledParticipantId()
    await setParticipantToken(participant, participantId)
    await setDisclaimerState(participantId, 'accepted')
    await participant.goto(`${chatUrl()}/${CHATBOT_ID}`, {
      waitUntil: 'domcontentloaded',
    })
    await participant.getByTestId('chat-welcome-suggestion').first().click()
    await participant
      .getByTestId('chat-composer-input')
      .fill('QUESTION6765: Compare these two cash flows.')
    await participant.getByTestId('chat-send-button').click()
    await expect(
      participant.getByTestId('chat-assistant-message-content').last()
    ).toContainText('ACTUAL6765', { timeout: 60_000 })
    await participant.close()

    // Editing and approval stay available; the ordinary skill sees the edit.
    await example
      .getByTestId(`response-example-edit-approve-${exampleId}`)
      .click()
    const editor = page.getByTestId('response-example-edit-modal')
    const editedQuestion = 'UNIQUE6765: Compare payments on one time basis.'
    await editor
      .getByTestId('response-example-edit-question')
      .fill(editedQuestion)
    await editor.getByTestId('response-example-edit-submit').click()
    await expect(editor).toBeHidden()
    // Chat owns this skill and its runtime dependencies inside the disposable app.
    const searchOutput = execFileSync(
      'docker',
      [
        'exec',
        '-w',
        '/workspaces/klicker-uzh/apps/chat',
        lab.appContainer,
        '../hatchet-worker-general/node_modules/.bin/tsx',
        '-e',
        `import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
       import { loadResponseExampleRuntimeSkill } from './src/lib/server/responseExampleRuntime'
       async function main() {
         await requireDisposableDatabase(prisma)
         const skill = await loadResponseExampleRuntimeSkill({prisma, chatbotId: process.argv[1], chatMode:'tutor', role:'included'})
         const result = await skill.search('UNIQUE6765')
         console.log(JSON.stringify({found: !result.degraded && result.examples.some(item => item.id === process.argv[2] && item.studentMessage === process.argv[3])}))
         await prisma.$disconnect()
       }
       main().catch(() => process.exit(1))`,
        CHATBOT_ID,
        exampleId,
        editedQuestion,
      ],
      { encoding: 'utf8' }
    )
    expect(JSON.parse(searchOutput.trim().split('\n').at(-1)!)).toEqual({
      found: true,
    })

    const beforeRecovery = modelStats(lab)
    const usedBefore = await prisma.chatAccountUsage.findUniqueOrThrow({
      where: { ownerId_usageClass_monthStart: usageKey },
    })
    proxy(lab, 'start')
    proxyStopped = false
    await expect
      .poll(
        async () => {
          await panel.getByTestId('response-example-baseline-refresh').click()
          return panel.getAttribute('data-assessment-status')
        },
        { intervals: [5_000], timeout: 150_000 }
      )
      .toBe('COMPLETE')
    await expect(panel).toHaveAttribute('data-verdict', 'NEEDS_ATTENTION')
    expect(modelStats(lab).model_initial_requests).toBe(
      beforeRecovery.model_initial_requests
    )
    const usedAfter = await prisma.chatAccountUsage.findUniqueOrThrow({
      where: { ownerId_usageClass_monthStart: usageKey },
    })
    expect(usedAfter.usedCredits.toString()).toBe(
      usedBefore.usedCredits.toString()
    )
    expect(
      await prisma.responseExampleBaselineOperation.count({
        where: { runId: second.id, status: 'SETTLED' },
      })
    ).toBe(1)
    expect(judgeRecords(lab).length - judged.length).toBe(1)
  } finally {
    if (proxyStopped) proxy(lab, 'start')
  }
  expect(
    browserRequests.filter((url) => /langfuse|k6765-eval-proxy/i.test(url))
  ).toEqual([])
})
