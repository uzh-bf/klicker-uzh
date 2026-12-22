import {
  ChatbotStatus,
  CourseAuthType,
  PermissionLevel,
} from '@klicker-uzh/prisma/client'
import { type Page } from '@playwright/test'
import * as jose from 'jose'
import { type ChildProcess, spawn } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PARTICIPANT_DATA_USE_DISCLOSURE_VERSION } from '../../packages/util/src/participantAccountDataUse.js'
import { getPrisma } from '../global-setup.js'
import { APP_SECRET, USER_ID_TEST } from './constants.js'
import {
  type RecordedModelRequest,
  startMockOpenAIServer,
} from './mockOpenAIServer.js'

/**
 * Exam chat E2E runtime and fixtures.
 *
 * The exam chat is the regular chat build started with
 * `CHAT_ASSESSMENT_MODE=true`. No Playwright profile starts it, so the spec
 * starts it itself from the production build the shard already serves on
 * 3004, next to a deterministic OpenAI-compatible model. Unlike the regular
 * chat specs, the browser talks to the real chat route: persistence, the turn
 * claim, the stop marker and the SSE keepalive all run.
 */

const REPOSITORY_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../..'
)
const CHAT_APP_DIR = join(REPOSITORY_ROOT, 'apps/chat')

export const EXAM_CHAT_PORT = Number(process.env.EXAM_CHAT_PORT ?? 3005)
export const EXAM_CHAT_URL = `http://127.0.0.1:${EXAM_CHAT_PORT}`

export const EXAM_COURSE_ID = 'e8a1c3d2-7b4f-4e6a-9c1d-2f3a4b5c6d70'
export const EXAM_CHATBOT_ID = 'e8a1c3d2-7b4f-4e6a-9c1d-2f3a4b5c6d71'
export const EXAM_DISCLAIMER_ID = 'e8a1c3d2-7b4f-4e6a-9c1d-2f3a4b5c6d72'
export const EXAM_PARTICIPANT_ID = 'e8a1c3d2-7b4f-4e6a-9c1d-2f3a4b5c6d73'
// Holds a valid exam session but is not enrolled in the exam course.
export const EXAM_OUTSIDER_ID = 'e8a1c3d2-7b4f-4e6a-9c1d-2f3a4b5c6d74'

export const EXAM_MODEL_ID = 'gpt-6.1-sol'
export const EXAM_SYSTEM_PROMPT =
  'You are Dana Velmont, the managing director in an oral exam meeting.'
export const EXAM_DISCLAIMER_TITLE = 'Exam conditions'
const EXAM_COOKIE = 'next-auth.participant-session-token'

const acknowledgedDataUse = () => ({
  dataUseAcknowledgedAt: new Date(),
  dataUseAcknowledgedVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
  researchConsentChoiceAt: new Date(),
  researchConsentDisclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
  learningAnalyticsChoiceAt: new Date(),
  learningAnalyticsDisclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
})

/**
 * Create the exam course, its published chatbot and two participants. The
 * chatbot mirrors the settings the real exam bots ran with: one mode, a fixed
 * model at one reasoning effort, no answer preferences, a required
 * disclaimer.
 */
export async function ensureExamFixtures() {
  const prisma = await getPrisma()
  const now = new Date()

  await prisma.course.upsert({
    where: { id: EXAM_COURSE_ID },
    create: {
      id: EXAM_COURSE_ID,
      name: 'playwright-exam-chat-course',
      displayName: 'Playwright Exam Chat Course',
      description: 'Assessment course for the exam chat E2E suite.',
      isGamificationEnabled: false,
      isAssessmentEnabled: true,
      authType: CourseAuthType.SSO,
      color: '#0028A5',
      startDate: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
      endDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      isGroupCreationEnabled: false,
      groupDeadlineDate: now,
      owner: { connect: { id: USER_ID_TEST } },
    },
    update: { isAssessmentEnabled: true, deletionRequestedAt: null },
  })
  await prisma.derivedPermission.upsert({
    where: {
      courseId_userId: { courseId: EXAM_COURSE_ID, userId: USER_ID_TEST },
    },
    create: {
      permissionLevel: PermissionLevel.OWNER,
      course: { connect: { id: EXAM_COURSE_ID } },
      user: { connect: { id: USER_ID_TEST } },
    },
    update: {},
  })

  await prisma.chatbotDisclaimer.upsert({
    where: { id: EXAM_DISCLAIMER_ID },
    create: {
      id: EXAM_DISCLAIMER_ID,
      name: 'Playwright exam disclaimer',
      title: EXAM_DISCLAIMER_TITLE,
      introText:
        'I accept the exam conditions and will not start before the instructor begins the session.',
      owner: { connect: { id: USER_ID_TEST } },
    },
    update: {},
  })

  const chatbot = {
    name: 'Playwright Exam Chatbot',
    description: 'Exam chatbot for the exam chat E2E suite.',
    systemPrompts: {
      tutor: { prompt: EXAM_SYSTEM_PROMPT, description: 'Exam meeting.' },
    },
    modelSelection: false,
    allowedModelIds: [EXAM_MODEL_ID],
    allowedReasoningEffortsByModel: { [EXAM_MODEL_ID]: ['medium'] },
    answerPreferencesEnabled: false,
    interactiveExplanationsEnabled: false,
    knowledgeGraphVisible: false,
    knowledgeGraphRetrievalEnabled: false,
    creditInitialCredits: 1000,
    creditMaxCredits: 1000,
    creditResetAmount: 1000,
    disclaimerId: EXAM_DISCLAIMER_ID,
    status: ChatbotStatus.PUBLISHED,
  }
  await prisma.chatbot.upsert({
    where: { id: EXAM_CHATBOT_ID },
    create: {
      id: EXAM_CHATBOT_ID,
      ownerId: USER_ID_TEST,
      courseId: EXAM_COURSE_ID,
      ...chatbot,
    },
    update: chatbot,
  })

  for (const [id, username] of [
    [EXAM_PARTICIPANT_ID, 'playwright-exam-student'],
    [EXAM_OUTSIDER_ID, 'playwright-exam-outsider'],
  ] as const) {
    await prisma.participant.upsert({
      where: { id },
      create: {
        id,
        username,
        email: `${username}@example.org`,
        // Edu-ID students never sign in with a password; no hash matches this.
        password: 'playwright-exam-no-password-login',
        isActive: true,
        ...acknowledgedDataUse(),
      },
      update: { isActive: true, ...acknowledgedDataUse() },
    })
  }
  await prisma.participation.upsert({
    where: {
      courseId_participantId: {
        courseId: EXAM_COURSE_ID,
        participantId: EXAM_PARTICIPANT_ID,
      },
    },
    create: {
      courseId: EXAM_COURSE_ID,
      participantId: EXAM_PARTICIPANT_ID,
      isActive: true,
    },
    update: {},
  })
}

/** Remove the student's exam conversation and disclaimer decision. */
export async function resetExamState() {
  const prisma = await getPrisma()
  await prisma.chatThread.deleteMany({ where: { chatbotId: EXAM_CHATBOT_ID } })
  await prisma.chatUsageCredits.deleteMany({
    where: { chatbotId: EXAM_CHATBOT_ID },
  })
}

/** Other specs in the shard list the lecturer's courses, so leave none behind. */
export async function removeExamFixtures() {
  const prisma = await getPrisma()
  await prisma.course.deleteMany({ where: { id: EXAM_COURSE_ID } })
  await prisma.chatbotDisclaimer.deleteMany({
    where: { id: EXAM_DISCLAIMER_ID },
  })
  await prisma.participant.deleteMany({
    where: { id: { in: [EXAM_PARTICIPANT_ID, EXAM_OUTSIDER_ID] } },
  })
}

export async function acceptExamDisclaimer(participantId: string) {
  const prisma = await getPrisma()
  await prisma.chatUsageCredits.upsert({
    where: {
      participantId_chatbotId: { participantId, chatbotId: EXAM_CHATBOT_ID },
    },
    create: {
      participantId,
      chatbotId: EXAM_CHATBOT_ID,
      current: 1000,
      total: 1000,
      periodStartedAt: new Date(),
      acceptedDisclaimerId: EXAM_DISCLAIMER_ID,
      disclaimerAcceptedAt: new Date(),
      disclaimerDeclined: false,
    },
    update: {
      acceptedDisclaimerId: EXAM_DISCLAIMER_ID,
      disclaimerAcceptedAt: new Date(),
      disclaimerDeclined: false,
    },
  })
}

/** Every message of the student's exam conversations, oldest first. */
export async function getExamMessages() {
  const prisma = await getPrisma()
  const threads = await prisma.chatThread.findMany({
    where: { chatbotId: EXAM_CHATBOT_ID, participantId: EXAM_PARTICIPANT_ID },
    select: {
      id: true,
      messages: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          role: true,
          content: true,
          parentId: true,
          lifecycleStatus: true,
        },
      },
    },
  })
  return { threads, messages: threads.flatMap((thread) => thread.messages) }
}

/**
 * Mint the Edu-ID participant session the auth app writes. The exam chat
 * accepts only this cookie, with the auth app as issuer and the EDUID scope.
 */
export async function examSessionToken(participantId: string) {
  return new jose.SignJWT({
    sub: participantId,
    role: 'PARTICIPANT',
    scope: 'EDUID',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(process.env.APP_ORIGIN_AUTH ?? 'http://127.0.0.1:3010')
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(new TextEncoder().encode(process.env.APP_SECRET ?? APP_SECRET))
}

export async function setExamSession(page: Page, participantId: string) {
  await page.context().addCookies([
    {
      name: EXAM_COOKIE,
      value: await examSessionToken(participantId),
      url: EXAM_CHAT_URL,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
}

export async function examCookieHeader(participantId: string) {
  return `${EXAM_COOKIE}=${await examSessionToken(participantId)}`
}

export interface ExamChatRuntime {
  url: string
  modelUrl: string
  close: () => Promise<void>
}

async function waitForHttp(
  url: string,
  child: ChildProcess,
  timeoutMs: number
) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`exam chat exited early with code ${child.exitCode}`)
    }
    try {
      const response = await fetch(url, { redirect: 'manual' })
      if (response.status < 500) return
    } catch {
      // not listening yet
    }
    await new Promise((done) => setTimeout(done, 500))
  }
  throw new Error(`exam chat did not answer at ${url} within ${timeoutMs} ms`)
}

/**
 * Start the mock model and the exam-mode chat server. The server inherits
 * the shard's database, Redis and secret settings and the loopback origins of
 * the test runtime; only the exam switch and the model endpoint differ.
 */
export async function startExamChat(): Promise<ExamChatRuntime> {
  const model = await startMockOpenAIServer()
  const modelUrl = `http://127.0.0.1:${model.port}`
  const child = spawn(
    'bash',
    [
      join(REPOSITORY_ROOT, 'util/_with_local_test_origins.sh'),
      'node',
      join(REPOSITORY_ROOT, 'util/playwright-next-runtime.mjs'),
      'start',
      String(EXAM_CHAT_PORT),
    ],
    {
      cwd: CHAT_APP_DIR,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        CHAT_ASSESSMENT_MODE: 'true',
        CHAT_PUBLIC_URL: EXAM_CHAT_URL,
        CHAT_PUBLIC_PWA_URL:
          process.env.APP_ORIGIN_PWA ?? 'http://127.0.0.1:3001',
        OPENAI_BASE_URL: `${modelUrl}/v1`,
        OPENAI_API_KEY: 'playwright-mock-key',
        // Spans would go to a real Langfuse; the exam route does not need them.
        LANGFUSE_PUBLIC_KEY: '',
        LANGFUSE_SECRET_KEY: '',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    }
  )
  const output: string[] = []
  const keep = (chunk: Buffer) => {
    output.push(chunk.toString())
    if (output.length > 400) output.shift()
  }
  child.stdout?.on('data', keep)
  child.stderr?.on('data', keep)

  const stop = async () => {
    if (child.exitCode === null && child.pid) {
      try {
        process.kill(-child.pid, 'SIGTERM')
      } catch {
        // already gone
      }
      await new Promise((done) => {
        const timer = setTimeout(() => {
          try {
            if (child.pid) process.kill(-child.pid, 'SIGKILL')
          } catch {
            // already gone
          }
          done(undefined)
        }, 5_000)
        child.once('exit', () => {
          clearTimeout(timer)
          done(undefined)
        })
      })
    }
    await model.close()
  }

  try {
    await waitForHttp(`${EXAM_CHAT_URL}/noLogin`, child, 90_000)
  } catch (error) {
    await stop()
    throw new Error(
      `${(error as Error).message}\n--- exam chat output ---\n${output.join('')}`
    )
  }

  return { url: EXAM_CHAT_URL, modelUrl, close: stop }
}

/** Requests the chat route sent to the mock model. */
export async function getModelRequests(modelUrl: string) {
  const response = await fetch(`${modelUrl}/__requests`)
  return (await response.json()) as RecordedModelRequest[]
}

export async function clearModelRequests(modelUrl: string) {
  await fetch(`${modelUrl}/__requests`, { method: 'DELETE' })
}
