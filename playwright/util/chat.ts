import type { Prisma } from '@klicker-uzh/prisma/client'
import { type Page } from '@playwright/test'
import * as jose from 'jose'
import { randomUUID } from 'node:crypto'
import { getPrisma } from '../global-setup.js'
import {
  APP_SECRET,
  COURSE_ID_TEST,
  PARTICIPANT_IDS,
  URL_CHAT,
  USER_ID_TEST,
} from './constants.js'

/**
 * Chat E2E helpers
 *
 * The Playwright global-setup seed creates the baseline users/courses/
 * participants but NOT a chatbot, so these helpers create the chatbot + its
 * disclaimer themselves (idempotently, against the Playwright-seeded course and
 * a real enrolled participant). They then set up per-test DB state (credits,
 * disclaimer acceptance, threads) via Prisma so the real chat API routes run.
 * Only the LLM endpoint (POST /chat) is mocked.
 */

export const CHATBOT_ID = '8f9c2e1d-4b7a-4c3e-9f5d-1a2b3c4d5e6f'
export const SECOND_CHATBOT_ID = '9a0d3f2e-5c8b-4d4f-a06e-2b3c4d5e6f70'
export const DISCLAIMER_ID = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f'

// participant enrolled in COURSE_ID_TEST by Playwright seed
export const PARTICIPANT_ID = PARTICIPANT_IDS[0]

// A second seeded participant, used to prove that per-participant scoping in
// the chat API routes actually holds (a message id alone must not grant access).
export const OTHER_PARTICIPANT_ID = PARTICIPANT_IDS[1]

export const chatUrl = () => process.env.URL_CHAT ?? URL_CHAT

function chatSecret() {
  return new TextEncoder().encode(process.env.APP_SECRET ?? APP_SECRET)
}

/**
 * Origin of a sibling app used by an LTI launch.
 *
 * Chat verifies the account session issuer against `APP_ORIGIN_API` and the
 * LTI launch issuer against `APP_ORIGIN_LTI`; the legacy PWA chatbot route
 * lives on the student app. CI exports these origins directly, while the host
 * launcher only maps `URL_CHAT`/`URL_STUDENT` to the workspace hosts
 * (`{app}.klicker[.<workspace>].localhost`), so the namespace is used as the
 * fallback.
 */
export function siblingAppOrigin(app: 'api' | 'lti' | 'pwa'): string {
  const explicit = {
    api: process.env.APP_ORIGIN_API,
    lti: process.env.APP_ORIGIN_LTI,
    pwa: process.env.URL_STUDENT,
  }[app]
  if (explicit) return new URL(explicit).origin

  const chat = new URL(chatUrl())
  const [label, ...rest] = chat.hostname.split('.')
  if (label !== 'chat' || rest.length === 0) return chat.origin
  return `${chat.protocol}//${app}.${rest.join('.')}`
}

// ---------------------------------------------------------------------------
// Identity
// ---------------------------------------------------------------------------
export async function getEnrolledParticipantId(): Promise<string> {
  return PARTICIPANT_ID
}

export async function getDisclaimerId(): Promise<string> {
  return DISCLAIMER_ID
}

/**
 * Create chatbot + its disclaimer
 * Owned by the seeded lecturer and attached to the seeded test course
 */
export async function ensureChatbotSeeded() {
  const prisma = await getPrisma()
  await prisma.chatbotDisclaimer.upsert({
    where: { id: DISCLAIMER_ID },
    create: {
      id: DISCLAIMER_ID,
      name: 'E2E Disclaimer',
      title: 'Chatbot Terms of Use',
      introText: 'Welcome to the chatbot. Please read the following terms.',
      owner: { connect: { id: USER_ID_TEST } },
    },
    update: {},
  })
  await prisma.chatbot.upsert({
    where: { id: CHATBOT_ID },
    create: {
      id: CHATBOT_ID,
      name: 'E2E Chatbot',
      description: 'Chatbot used by the Playwright E2E suite.',
      ownerId: USER_ID_TEST,
      courseId: COURSE_ID_TEST,
      systemPrompts: {
        tutor: {
          prompt: 'You are a helpful tutor.',
          description: 'Tutor mode.',
        },
        explainer: {
          prompt: 'You are an expert explainer.',
          description: 'Explainer mode.',
        },
      },
      creditInitialCredits: 100,
      creditResetPeriod: 'WEEKLY',
      creditResetAmount: 50,
      creditMaxCredits: 100,
      modelSelection: true,
      disclaimerId: DISCLAIMER_ID,
      // Participants can only reach a PUBLISHED bot (apiGuards.getChatbotOr404).
      status: 'PUBLISHED',
    },
    update: {
      modelSelection: true,
      disclaimerId: DISCLAIMER_ID,
      status: 'PUBLISHED',
    },
  })
}

/** Add a second chatbot to the seeded course for selector/drawer coverage. */
export async function ensureSecondChatbotSeeded() {
  const prisma = await getPrisma()
  await prisma.chatbot.upsert({
    where: { id: SECOND_CHATBOT_ID },
    create: {
      id: SECOND_CHATBOT_ID,
      name: 'E2E Chatbot Two',
      description: 'Second chatbot used by the Playwright drawer suite.',
      ownerId: USER_ID_TEST,
      courseId: COURSE_ID_TEST,
      systemPrompts: {
        tutor: {
          prompt: 'You are a second helpful tutor.',
          description: 'Tutor mode.',
        },
      },
      status: 'PUBLISHED',
    },
    update: { status: 'PUBLISHED' },
  })
}

export async function removeSecondChatbotSeed() {
  const prisma = await getPrisma()
  await prisma.chatbot.deleteMany({ where: { id: SECOND_CHATBOT_ID } })
}

/**
 * Mint an account session `participant_token`.
 *
 * Chat treats this cookie as a bearer credential, so the token carries the
 * same claims the backend signs into a real session: subject, the
 * `PARTICIPANT` role, an expiry and the API issuer.
 */
export async function setParticipantToken(page: Page, participantId: string) {
  const token = await new jose.SignJWT({
    sub: participantId,
    role: 'PARTICIPANT',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(siblingAppOrigin('api'))
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(chatSecret())

  const chat = new URL(chatUrl())
  const origins = [chat.origin]
  // Model the shared account session with host-only cookies on the two test
  // hosts. Signed guest and embed launches establish their own credentials.
  if (
    process.env.PLAYWRIGHT_CHAT_EMBED_MODE === 'direct' &&
    chat.hostname.endsWith('.localhost')
  ) {
    const api = new URL(chat.origin)
    api.hostname = chat.hostname.replace(/^chat\./, 'chat-api.')
    if (api.origin !== chat.origin) origins.push(api.origin)
  }
  await page.context().addCookies(
    origins.map((url) => ({
      name: 'participant_token',
      value: token,
      url,
      httpOnly: true,
      sameSite: 'Lax' as const,
      secure: chat.protocol === 'https:',
    }))
  )
}

/** Scoped session for the seeded participant, course and chatbot. */
export async function mintPwaEmbedSessionToken(participantId: string) {
  const prisma = await getPrisma()
  const chatbot = await prisma.chatbot.findUniqueOrThrow({
    where: { id: CHATBOT_ID },
    select: { courseId: true },
  })
  return new jose.SignJWT({
    sub: participantId,
    scope: 'PWA_CHAT_EMBED_SESSION',
    courseId: chatbot.courseId,
    chatbotId: CHATBOT_ID,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('2h')
    .sign(chatSecret())
}

// ---------------------------------------------------------------------------
// LTI 1.3 launch handoff
// ---------------------------------------------------------------------------

export interface LtiLaunchSubject {
  /** LMS subject (`sub`) of the launching user. */
  sub: string
  courseId: string
  chatbotId: string
  email?: string
  /** Launch lifetime in seconds; negative values mint an expired launch. */
  expiresInSeconds?: number
}

/**
 * Mint the short-lived launch token `apps/lti` signs after verifying an LMS
 * launch, including the chatbot binding the launch target selects.
 */
export async function mintLtiLaunchToken({
  sub,
  courseId,
  chatbotId,
  email,
  expiresInSeconds = 300,
}: LtiLaunchSubject): Promise<string> {
  return new jose.SignJWT({
    sub,
    scope: 'LTI1.3',
    chatbotLaunch: { courseId, chatbotId },
    ...(email ? { email } : {}),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(siblingAppOrigin('lti'))
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(chatSecret())
}

/** Chat's account-or-guest entry URL for a verified chatbot launch. */
export function ltiLaunchUrl({
  jwt,
  courseId,
  chatbotId,
}: {
  jwt: string
  courseId: string
  chatbotId: string
}) {
  const url = new URL('/auth/lti', chatUrl())
  url.searchParams.set('jwt', jwt)
  url.searchParams.set('courseId', courseId)
  url.searchParams.set('chatbotId', chatbotId)
  return url.toString()
}

/**
 * Mark the `lti-token` probe cookie the LTI service sets for a launch.
 *
 * Its presence is how Chat decides that third-party cookies survived the LMS
 * iframe. The launch is expected to consume and clear it either way.
 */
export async function setLtiProbeCookie(page: Page) {
  const chat = new URL(chatUrl())
  // Playwright rejects a cookie that carries both `url` and `path`.
  await page.context().addCookies([
    {
      name: 'lti-token',
      value: 'placeholder',
      url: chat.origin,
      httpOnly: true,
      sameSite: 'Lax',
      secure: chat.protocol === 'https:',
    },
  ])
}

/** Unsigned JWT payload read of a chat session cookie (`sub` only). */
export function cookieTokenSubject(token: string | undefined): string | null {
  if (!token) return null
  const payload = token.split('.')[1]
  if (!payload) return null
  const decoded = JSON.parse(
    Buffer.from(payload, 'base64url').toString('utf8')
  ) as { sub?: string }
  return decoded.sub ?? null
}

export async function clearChatCookies(page: Page) {
  await page.context().clearCookies()
}

// ---------------------------------------------------------------------------
// DB fixtures (per-test state for the real backend)
// ---------------------------------------------------------------------------

/**
 * Clean per-participant chat state and restore the seeded chatbot config
 */
export async function resetChatState(participantId: string) {
  await ensureChatbotSeeded()
  const prisma = await getPrisma()
  await prisma.chatThread.deleteMany({
    where: { participantId, chatbotId: CHATBOT_ID },
  })
  await prisma.chatUsageCredits.deleteMany({
    where: { participantId, chatbotId: CHATBOT_ID },
  })
  await prisma.chatbot.update({
    where: { id: CHATBOT_ID },
    data: {
      disclaimerId: DISCLAIMER_ID,
      modelSelection: true,
      // Restore PUBLISHED in case a test flipped it (participant access gate).
      status: 'PUBLISHED',
    },
  })
}

/** Toggle whether chatbot requires a disclaimer */
export async function setDisclaimerRequired(required: boolean) {
  const prisma = await getPrisma()
  const disclaimerId = required ? await getDisclaimerId() : null
  await prisma.chatbot.update({
    where: { id: CHATBOT_ID },
    data: { disclaimerId },
  })
}

/** Set participant's disclaimer acceptance state for this chatbot */
export async function setDisclaimerState(
  participantId: string,
  state: 'pending' | 'accepted' | 'declined'
) {
  const prisma = await getPrisma()
  if (state === 'pending') {
    await prisma.chatUsageCredits.deleteMany({
      where: { participantId, chatbotId: CHATBOT_ID },
    })
    return
  }
  const disclaimerId = await getDisclaimerId()
  const fields =
    state === 'accepted'
      ? {
          acceptedDisclaimerId: disclaimerId,
          disclaimerAcceptedAt: new Date(),
          disclaimerDeclined: false,
        }
      : {
          acceptedDisclaimerId: null,
          disclaimerAcceptedAt: null,
          disclaimerDeclined: true,
        }
  await upsertCredits(participantId, fields)
}

/** Set explicit credit balances */
export async function setCredits(
  participantId: string,
  current: number,
  total: number
) {
  await upsertCredits(participantId, { current, total })
}

async function upsertCredits(
  participantId: string,
  fields: Record<string, unknown>
) {
  const prisma = await getPrisma()
  await prisma.chatUsageCredits.upsert({
    where: {
      participantId_chatbotId: { participantId, chatbotId: CHATBOT_ID },
    },
    create: {
      participantId,
      chatbotId: CHATBOT_ID,
      current: 50,
      total: 100,
      periodStartedAt: new Date(),
      ...fields,
    },
    update: { periodStartedAt: new Date(), ...fields },
  })
}

/** Whether participants may pick the AI model */
export async function setModelSelection(
  participantId: string,
  enabled: boolean
) {
  const prisma = await getPrisma()
  await prisma.chatbot.update({
    where: { id: CHATBOT_ID },
    data: { modelSelection: enabled },
  })
}

export type SeedAttachment = {
  imageBase64: string
  imagePreviewBase64?: string
  imageDescription?: string
}

export type SeedMessage = {
  id?: string
  role: 'user' | 'assistant'
  content: Array<
    | { type: 'text' | 'reasoning'; text: string }
    | {
        type: 'tool-call'
        toolCallId: string
        toolName: string
        args?: Record<string, unknown>
        result?: Prisma.InputJsonValue
      }
  >
  parentId?: string | null
  attachments?: SeedAttachment[]
  // Mode the message was sent/answered in ('tutor' | 'explainer' | ...). The
  // most recent message's chatMode becomes the thread's `lastChatMode` (D6).
  chatMode?: string | null
  // Sibling branches inserted back to back can share a millisecond; the chat
  // opens the newest sibling, so tests that depend on it set explicit times.
  createdAt?: Date
}

// 1x1 PNG as a test image
const TEST_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
export const TEST_PNG_DATA_URL = `data:image/png;base64,${TEST_PNG_BASE64}`

/** file payload for page.setInputFiles / file_chooser */
export function testImageUpload(name = 'attachment.png') {
  return {
    name,
    mimeType: 'image/png',
    buffer: Buffer.from(TEST_PNG_BASE64, 'base64'),
  }
}

/**
 * Create a thread with optional messages
 */
export async function seedThread(
  participantId: string,
  {
    id,
    title,
    messages = [],
  }: { id?: string; title?: string | null; messages?: SeedMessage[] }
) {
  const prisma = await getPrisma()
  const thread = await prisma.chatThread.create({
    data: {
      ...(id ? { id } : {}),
      title: title ?? null,
      participantId,
      chatbotId: CHATBOT_ID,
    },
  })

  let previousId: string | null = null
  for (const m of messages) {
    const messageId = m.id ?? randomUUID()
    await prisma.chatMessage.create({
      data: {
        id: messageId,
        threadId: thread.id,
        role: m.role,
        content: m.content,
        parentId: m.parentId !== undefined ? m.parentId : previousId,
        chatMode: m.chatMode ?? null,
        ...(m.createdAt ? { createdAt: m.createdAt } : {}),
      },
    })
    if (m.attachments?.length) {
      await prisma.chatAttachment.createMany({
        data: m.attachments.map((a, ix) => ({
          messageId,
          type: 'IMAGE' as const,
          position: ix,
          imageBase64: a.imageBase64,
          imagePreviewBase64: a.imagePreviewBase64 ?? a.imageBase64,
          imageDescription: a.imageDescription ?? null,
        })),
      })
    }
    previousId = messageId
  }

  return thread
}

/** Persisted thumbs rating of a message, as the feedback route stored it. */
export async function getMessageRating(messageId: string) {
  const prisma = await getPrisma()
  const message = await prisma.chatMessage.findUnique({
    where: { id: messageId },
    select: { rating: true },
  })

  return message?.rating ?? null
}

// ---------------------------------------------------------------------------
// Mocked LLM endpoint
// ---------------------------------------------------------------------------
/**
 * Metadata the real route attaches to its `finish` part — see the
 * `messageMetadata` callback in
 * `apps/chat/src/app/api/chatbots/[chatbotId]/chat/route.ts`. The client reads
 * it back in `hooks/useChatResponse.ts` and stores it on the assistant message,
 * where the caption under the answer renders it.
 */
export type StreamFinishMetadata = {
  finishReason?: string
  chatMode?: string
  modelId?: string
  reasoningEffort?: string
  reasoningContent?: string
  creditsUsed?: number
}

/**
 * A tool call streamed alongside the answer. `output` is the raw MCP
 * `CallToolResult` envelope the live parser keeps as the tool result (see
 * `normalizeLiveToolOutput`), i.e. exactly what `parseDocQueryPayload` accepts.
 */
export type StreamToolCall = {
  toolCallId: string
  toolName: string
  input?: Record<string, unknown>
  output?: unknown
}

export type StreamOptions = {
  /** Replaces the default `assistant reply #N` answer text. */
  text?: string
  /** Overrides the answer text by request number, starting at one. */
  textByCall?: string[]
  /** Emits the answer as separate text deltas, in order. */
  textChunks?: string[]
  /** Delays each streamed SSE line by this many milliseconds. */
  chunkDelayMs?: number
  /** Pauses at each specified text-delta count until the test releases the stream. */
  pauseAfterTextChunk?: number | number[]
  /** Pauses after the first tool output, before answer text starts. */
  pauseAfterToolOutput?: boolean
  /** Payload of the `finish` part; omitted entirely when not given. */
  metadata?: StreamFinishMetadata
  /** Tool calls emitted before the answer text. */
  toolCalls?: StreamToolCall[]
  /** Emits an SSE `error` part after the text. The client stops reading there
   * and renders its error callout instead of finishing normally. */
  errorText?: string
  /** Closes the stream after its text without emitting a finish event. */
  omitFinish?: boolean
}

function makeStreamLines(text: string, options: StreamOptions = {}) {
  const { metadata, toolCalls = [], errorText, omitFinish } = options

  const lines = [
    `data: ${JSON.stringify({ type: 'start' })}`,
    `data: ${JSON.stringify({ type: 'start-step' })}`,
  ]

  for (const call of toolCalls) {
    lines.push(
      `data: ${JSON.stringify({
        type: 'tool-input-start',
        toolCallId: call.toolCallId,
        toolName: call.toolName,
      })}`,
      `data: ${JSON.stringify({
        type: 'tool-input-available',
        toolCallId: call.toolCallId,
        toolName: call.toolName,
        input: call.input ?? {},
      })}`,
      `data: ${JSON.stringify({
        type: 'tool-output-available',
        toolCallId: call.toolCallId,
        output: call.output ?? null,
      })}`
    )
  }

  lines.push(`data: ${JSON.stringify({ type: 'text-start' })}`)
  for (const delta of options.textChunks ?? [text]) {
    lines.push(`data: ${JSON.stringify({ type: 'text-delta', delta })}`)
  }
  lines.push(`data: ${JSON.stringify({ type: 'text-end' })}`)

  if (errorText) {
    lines.push(`data: ${JSON.stringify({ type: 'error', errorText })}`)
  }

  if (!omitFinish) {
    lines.push(
      `data: ${JSON.stringify({ type: 'finish-step' })}`,
      `data: ${JSON.stringify({
        type: 'finish',
        ...(metadata ? { messageMetadata: metadata } : {}),
      })}`,
      // Trailing line: the client keeps the last (possibly incomplete) line
      // buffered, so nothing after this point is parsed anyway.
      'data: [DONE]'
    )
  }

  return lines
}

function makeStreamBody(text: string, options: StreamOptions = {}) {
  return makeStreamLines(text, options).join('\n')
}

/**
 * Mock LLM endpoint (POST /chat)
 * Returns distinguishable streamed reply per call (`assistant reply #1`, `#2`, …)
 * unless `options.text` overrides the answer text.
 */
export async function mockChatStream(
  page: Page,
  options: StreamOptions = {},
  chatbotId = CHATBOT_ID
) {
  if (options.chunkDelayMs !== undefined) {
    const lines = makeStreamLines(
      options.textByCall?.[0] ?? options.text ?? 'assistant reply #1',
      options
    )

    await page.addInitScript(
      ({
        chatbotPath,
        lines: streamLines,
        delayMs,
        pauseAfterTextChunk,
        pauseAfterToolOutput,
      }) => {
        const originalFetch = window.fetch.bind(window)
        let releasePausedStream: (() => void) | undefined
        ;(
          window as typeof window & {
            __releaseMockChatStream?: () => void
          }
        ).__releaseMockChatStream = () => {
          releasePausedStream?.()
          releasePausedStream = undefined
        }

        window.fetch = async (input, init) => {
          const requestUrl =
            typeof input === 'string'
              ? input
              : input instanceof URL
                ? input.toString()
                : input.url
          const requestMethod = (
            init?.method ?? (input instanceof Request ? input.method : 'GET')
          ).toUpperCase()

          if (requestMethod !== 'POST' || !requestUrl.includes(chatbotPath)) {
            return originalFetch(input, init)
          }

          // Honor abort like a real fetch would: the app wires the cancel
          // button to an AbortController whose signal arrives via `init`.
          // Without this, a stop cannot interrupt the mocked stream.
          const signal = init?.signal
          const abortError = () =>
            new DOMException('The stream was aborted.', 'AbortError')

          let lineIndex = 0
          let textChunkCount = 0
          const encoder = new TextEncoder()
          let wakePause: (() => void) | undefined
          const stream = new ReadableStream<Uint8Array>({
            async pull(controller) {
              if (signal?.aborted) {
                controller.error(abortError())
                return
              }
              if (lineIndex >= streamLines.length) {
                controller.close()
                return
              }

              if (lineIndex > 0) {
                await new Promise((resolve) => setTimeout(resolve, delayMs))
                if (signal?.aborted) {
                  controller.error(abortError())
                  return
                }
              }

              const line = streamLines[lineIndex]
              controller.enqueue(encoder.encode(`${line}\n`))
              lineIndex += 1

              let eventType: string | undefined
              try {
                eventType = JSON.parse(line.slice('data: '.length)).type
              } catch {
                // The trailing [DONE] marker is not JSON.
              }

              if (eventType === 'text-delta') {
                textChunkCount += 1
                if (
                  Array.isArray(pauseAfterTextChunk)
                    ? pauseAfterTextChunk.includes(textChunkCount)
                    : textChunkCount === pauseAfterTextChunk
                ) {
                  if (signal?.aborted) {
                    controller.error(abortError())
                    return
                  }
                  await new Promise<void>((resolve) => {
                    wakePause = resolve
                    releasePausedStream = resolve
                  })
                  if (signal?.aborted) {
                    controller.error(abortError())
                    return
                  }
                }
              }
              if (
                pauseAfterToolOutput &&
                eventType === 'tool-output-available'
              ) {
                if (signal?.aborted) {
                  controller.error(abortError())
                  return
                }
                await new Promise<void>((resolve) => {
                  wakePause = resolve
                  releasePausedStream = resolve
                })
                if (signal?.aborted) {
                  controller.error(abortError())
                  return
                }
              }
            },
          })

          signal?.addEventListener(
            'abort',
            () => {
              // Wake a parked pause so pull() can observe the abort instead
              // of hanging until the test releases the stream manually.
              wakePause?.()
              wakePause = undefined
            },
            { once: true }
          )

          return new Response(stream, {
            status: 200,
            headers: { 'content-type': 'text/event-stream' },
          })
        }
      },
      {
        chatbotPath: `/api/chatbots/${chatbotId}/chat`,
        lines,
        delayMs: options.chunkDelayMs,
        pauseAfterTextChunk: options.pauseAfterTextChunk,
        pauseAfterToolOutput: options.pauseAfterToolOutput,
      }
    )
    return
  }

  let counter = 0
  await page.route(`**/api/chatbots/${chatbotId}/chat`, (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    counter += 1
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
      body: makeStreamBody(
        options.textByCall?.[counter - 1] ??
          options.text ??
          `assistant reply #${counter}`,
        options
      ),
    })
  })
}
