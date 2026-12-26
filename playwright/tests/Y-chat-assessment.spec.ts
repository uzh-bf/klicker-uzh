import { expect, test as base, type Page } from '@playwright/test'
import {
  acceptExamDisclaimer,
  ensureExamFixtures,
  EXAM_CHATBOT_ID,
  EXAM_DISCLAIMER_TITLE,
  EXAM_MODEL_ID,
  EXAM_OUTSIDER_ID,
  EXAM_PARTICIPANT_ID,
  EXAM_SYSTEM_PROMPT,
  examCookieHeader,
  examMonitorUrl,
  type ExamChatRuntime,
  getExamMessages,
  removeExamFixtures,
  resetExamState,
  setExamSession,
  startExamChat,
} from '../util/assessmentChat.js'
import {
  CHATBOT_ID,
  chatUrl,
  ensureChatbotSeeded,
  PARTICIPANT_ID,
  setParticipantToken,
} from '../util/chat.js'
import {
  clearModelRequests,
  getModelRequests,
  MOCK_ANSWER_PREFIX,
  MOCK_PARTIAL_ANSWER,
  storedText,
} from '../util/mockModel.js'
import { loginLecturer } from '../util/workflow.js'

/**
 * Exam chat (apps/chat with CHAT_ASSESSMENT_MODE=true) E2E.
 *
 * The spec starts the exam deployment itself from the production chat build.
 * It reaches the shared mock model, so every test runs the real chat route:
 * identity, gating, the turn claim, persistence, the stop marker and the SSE
 * keepalive. Nothing in the browser is mocked.
 */

const test = base.extend<object, { examChat: ExamChatRuntime }>({
  examChat: [
    async ({}, use) => {
      const runtime = await startExamChat()
      await use(runtime)
      await runtime.close()
    },
    { scope: 'worker', timeout: 120_000 },
  ],
})

test.describe.configure({ mode: 'serial' })

// The spec runs its own server next to the shard's apps, with their database,
// Redis and build output. The host launcher keeps those inside the container.
test.skip(!process.env.CI, 'the exam chat server is only started in CI')

async function openExam(page: Page, url: string) {
  await page.goto(`${url}/${EXAM_CHATBOT_ID}`, {
    waitUntil: 'domcontentloaded',
  })
}

async function send(page: Page, text: string) {
  const input = page.getByTestId('chat-composer-input')
  await input.click()
  await input.fill(text)
  await page.getByTestId('chat-send-button').click()
}

test.beforeAll(async () => {
  await ensureExamFixtures()
  await ensureChatbotSeeded()
})

test.afterAll(removeExamFixtures)

test.beforeEach(async () => {
  await resetExamState()
  await clearModelRequests()
})

test.describe('Exam chat access', () => {
  test('requires the Edu-ID exam session and ignores the regular one', async ({
    page,
    examChat,
  }) => {
    await openExam(page, examChat.url)
    await expect(page).toHaveURL(/\/noLogin/)

    // A valid regular chat session is not an exam session.
    await setParticipantToken(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)
    await expect(page).toHaveURL(/\/noLogin/)

    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)
    await expect(page.getByRole('dialog')).toContainText(EXAM_DISCLAIMER_TITLE)
    await expect(page.getByTestId('chat-disclaimer-accept')).toBeVisible()
  })

  test('serves only assessment courses, and the regular chat never does', async ({
    page,
    request,
    examChat,
  }) => {
    // A regular course chatbot does not exist for the exam chat ...
    const regular = await request.get(
      `${examChat.url}/api/chatbots/${CHATBOT_ID}`,
      { headers: { cookie: await examCookieHeader(PARTICIPANT_ID) } }
    )
    expect(regular.status()).toBe(404)

    // ... and the exam chatbot does not exist for the regular chat.
    await setParticipantToken(page, EXAM_PARTICIPANT_ID)
    const exam = await page.request.get(
      `${chatUrl()}/api/chatbots/${EXAM_CHATBOT_ID}`
    )
    expect(exam.status()).toBe(404)

    // Lecturer and LMS entry points are closed in the exam deployment.
    for (const path of ['/manage', '/api/manage/capabilities', '/auth/lti']) {
      const response = await request.get(`${examChat.url}${path}`, {
        maxRedirects: 0,
      })
      expect(response.status(), path).toBe(404)
    }
  })

  test('refuses a student who is not enrolled in the exam course', async ({
    page,
    examChat,
  }) => {
    await setExamSession(page, EXAM_OUTSIDER_ID)
    await openExam(page, examChat.url)
    await expect(page.getByTestId('chat-access-denied')).toBeVisible()
    await expect(page.getByTestId('chat-composer')).toHaveCount(0)
    await expect(page.getByTestId('chat-disclaimer-content')).toHaveCount(0)
  })
})

test.describe('Exam conversation', () => {
  test('the disclaimer must be accepted before the exam starts', async ({
    page,
    examChat,
  }) => {
    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)

    await page.getByTestId('chat-disclaimer-decline').click()
    await expect(page.getByTestId('chat-disclaimer-declined')).toBeVisible()
    await expect(page.getByTestId('chat-composer')).toHaveCount(0)

    await page.getByTestId('chat-show-disclaimer-again').click()
    await page.getByTestId('chat-disclaimer-accept').click()
    await expect(page.getByTestId('chat-composer')).toBeVisible()

    await page.reload()
    await expect(page.getByTestId('chat-disclaimer-content')).toHaveCount(0)
    await expect(page.getByTestId('chat-composer')).toBeVisible()
  })

  test('answers come from the model and the transcript is stored', async ({
    page,
    examChat,
  }) => {
    await acceptExamDisclaimer(EXAM_PARTICIPANT_ID)
    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)

    await send(page, 'What is the regional headcount?')
    await expect(
      page.getByTestId('chat-assistant-message-content')
    ).toContainText(`${MOCK_ANSWER_PREFIX} What is the regional headcount?`, {
      timeout: 20_000,
    })
    await send(page, 'And the budget for next year?')
    await expect(
      page.getByTestId('chat-assistant-message-content').nth(1)
    ).toContainText(`${MOCK_ANSWER_PREFIX} And the budget for next year?`, {
      timeout: 20_000,
    })

    // The exam persona prompt and the pinned model reached the provider.
    const calls = (await getModelRequests()).filter(
      (call) => call.body.stream === true
    )
    expect(calls).toHaveLength(2)
    for (const { body } of calls) expect(body.model).toBe(EXAM_MODEL_ID)
    expect(JSON.stringify(calls[1].body)).toContain(EXAM_SYSTEM_PROMPT)
    expect(JSON.stringify(calls[1].body)).toContain(
      'What is the regional headcount?'
    )

    // One linear conversation is stored: user, answer, user, answer.
    const transcript = [
      'What is the regional headcount?',
      `${MOCK_ANSWER_PREFIX} What is the regional headcount?`,
      'And the budget for next year?',
      `${MOCK_ANSWER_PREFIX} And the budget for next year?`,
    ]
    await expect
      .poll(async () => {
        const { threads, messages } = await getExamMessages()
        return {
          threads: threads.length,
          roles: messages.map((message) => message.role),
          texts: messages.map((message) => storedText(message.content)),
          linear: messages.every(
            (message, index) =>
              index === 0 || message.parentId === messages[index - 1].id
          ),
        }
      })
      .toEqual({
        threads: 1,
        roles: ['user', 'assistant', 'user', 'assistant'],
        texts: transcript,
        linear: true,
      })
    const { messages } = await getExamMessages()
    for (const answer of messages.filter(({ role }) => role === 'assistant')) {
      expect(answer).toMatchObject({
        modelId: EXAM_MODEL_ID,
        reasoningEffort: 'medium',
        lifecycleStatus: 'COMPLETED',
      })
    }

    // After a reload the same conversation is back, without a thread list or
    // controls to start, edit or regenerate.
    await page.reload()
    await expect(page.getByTestId('chat-user-message')).toContainText([
      transcript[0],
      transcript[2],
    ])
    await expect(page.getByTestId('chat-assistant-message')).toContainText([
      transcript[1],
      transcript[3],
    ])
    // The text assertions above also accept additional messages.
    await expect(page.getByTestId('chat-user-message')).toHaveCount(2)
    await expect(page.getByTestId('chat-assistant-message')).toHaveCount(2)
    await expect(page.getByTestId('chat-new-thread-button')).toHaveCount(0)
    await expect(page.getByTestId('chat-thread-list')).toHaveCount(0)
    // The action bars mount on hover in the regular chat.
    await page.getByTestId('chat-user-message').first().hover()
    await expect(page.getByTestId('chat-edit-message-button')).toHaveCount(0)
    await page.getByTestId('chat-assistant-message').last().hover()
    await expect(page.getByTestId('chat-reload-message-button')).toHaveCount(0)
  })

  test('a dropped answer is shown as interrupted, not as stopped', async ({
    page,
    examChat,
  }) => {
    await acceptExamDisclaimer(EXAM_PARTICIPANT_ID)
    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)

    await send(page, 'Explain the cost structure [[mock:stall]]')
    await expect(
      page.getByTestId('chat-assistant-message-content')
    ).toContainText(MOCK_PARTIAL_ANSWER, { timeout: 20_000 })

    // Leaving the page drops the connection mid-answer, as the ingress did.
    await page.reload()

    const interrupted = page.getByTestId('chat-message-interrupted')
    await expect(interrupted).toBeVisible({ timeout: 20_000 })
    await expect(interrupted).toHaveAttribute('role', 'alert')
    await expect(page.getByTestId('chat-message-stopped')).toHaveCount(0)
    await expect(
      page.getByTestId('chat-assistant-message-content')
    ).toContainText(MOCK_PARTIAL_ANSWER)

    // The student can carry on in the same conversation.
    await send(page, 'Let me ask again: the cost structure?')
    await expect(
      page.getByTestId('chat-assistant-message-content').last()
    ).toContainText(
      `${MOCK_ANSWER_PREFIX} Let me ask again: the cost structure?`,
      {
        timeout: 20_000,
      }
    )
    const { threads } = await getExamMessages()
    expect(threads).toHaveLength(1)
  })

  test('a broken provider connection does not block the next question', async ({
    page,
    examChat,
  }) => {
    await acceptExamDisclaimer(EXAM_PARTICIPANT_ID)
    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)

    await send(page, 'Explain the cost structure [[mock:drop]]')
    await expect(page.getByTestId('chat-message-error')).toBeVisible({
      timeout: 20_000,
    })
    await expect(
      page.getByTestId('chat-assistant-message-content')
    ).toContainText(MOCK_PARTIAL_ANSWER)

    await send(page, 'And the budget?')
    await expect(
      page.getByTestId('chat-assistant-message-content').last()
    ).toContainText(`${MOCK_ANSWER_PREFIX} And the budget?`, {
      timeout: 20_000,
    })

    // The transcript for grading keeps what the student saw.
    const { messages } = await getExamMessages()
    const failed = messages.filter(
      ({ lifecycleStatus }) => lifecycleStatus === 'FAILED'
    )
    expect(failed).toHaveLength(1)
    expect(storedText(failed[0].content)).toContain(MOCK_PARTIAL_ANSWER)
  })

  test('the lecturer sees who needs help, without any message text', async ({
    page,
    browser,
    examChat,
  }) => {
    await acceptExamDisclaimer(EXAM_PARTICIPANT_ID)
    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)
    await send(page, 'Explain the cost structure [[mock:drop]]')
    await expect(page.getByTestId('chat-message-error')).toBeVisible({
      timeout: 20_000,
    })

    const lecturer = await browser.newPage()
    try {
      await loginLecturer(lecturer)
      await lecturer.goto(examMonitorUrl())
      const student = lecturer.getByTestId(
        'chatbot-exam-student-playwright-exam-student@example.org'
      )
      await expect(student).toHaveAttribute('data-state', 'NEEDS_HELP')
      await expect(lecturer.getByText('Explain the cost')).toHaveCount(0)

      // The next answer arrives, and the page picks it up on its own.
      await send(page, 'And the budget?')
      await expect(
        page.getByTestId('chat-assistant-message-content').last()
      ).toContainText(`${MOCK_ANSWER_PREFIX} And the budget?`, {
        timeout: 20_000,
      })
      await expect(student).toHaveAttribute('data-state', 'WRITING', {
        timeout: 25_000,
      })
    } finally {
      await lecturer.close()
    }
  })

  test('a student continues after the lecturer reset the failed question', async ({
    page,
    browser,
    examChat,
  }) => {
    await acceptExamDisclaimer(EXAM_PARTICIPANT_ID)
    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)
    await send(page, 'What is the regional headcount?')
    await expect(
      page.getByTestId('chat-assistant-message-content')
    ).toContainText(`${MOCK_ANSWER_PREFIX} What is the regional headcount?`, {
      timeout: 20_000,
    })
    await send(page, 'Explain the cost structure [[mock:drop]]')
    await expect(page.getByTestId('chat-message-error')).toBeVisible({
      timeout: 20_000,
    })
    const { threads: threadsBefore } = await getExamMessages()

    const lecturer = await browser.newPage()
    try {
      await loginLecturer(lecturer)
      await lecturer.goto(examMonitorUrl())
      await lecturer
        .getByTestId('chatbot-exam-reset-playwright-exam-student@example.org')
        .click()
      const removed = lecturer.getByTestId('chatbot-exam-reset-removed')
      await expect(removed.getByRole('listitem')).toHaveCount(1)
      await expect(removed).toContainText('Explain the cost structure')
      const confirm = lecturer.getByTestId('chatbot-exam-reset-confirm')
      await expect(confirm).toBeDisabled()
      await lecturer
        .getByTestId('chatbot-exam-reset-reason')
        .fill('The answer failed')
      await confirm.click()
      await expect(
        lecturer.getByTestId('chatbot-exam-reset-done')
      ).toBeVisible()
    } finally {
      await lecturer.close()
    }

    await page.reload()
    await expect(page.getByTestId('chat-user-message')).toHaveCount(1)
    await expect(page.getByTestId('chat-message-error')).toHaveCount(0)
    await clearModelRequests()
    await send(page, 'And the budget?')
    await expect(
      page.getByTestId('chat-assistant-message-content').last()
    ).toContainText(`${MOCK_ANSWER_PREFIX} And the budget?`, {
      timeout: 20_000,
    })

    // The conversation goes on in the same thread, and the model no longer
    // sees the removed question.
    const { threads, messages } = await getExamMessages()
    expect(threads.map(({ id }) => id)).toEqual(
      threadsBefore.map(({ id }) => id)
    )
    expect(
      messages
        .filter(({ role }) => role === 'user')
        .map((m) => storedText(m.content))
    ).toEqual(['What is the regional headcount?', 'And the budget?'])
    const calls = JSON.stringify(await getModelRequests())
    expect(calls).toContain('What is the regional headcount?')
    expect(calls).not.toContain('Explain the cost structure')
  })

  test('the server refuses edits, regenerated answers and attachments', async ({
    request,
    examChat,
  }) => {
    await acceptExamDisclaimer(EXAM_PARTICIPANT_ID)
    const headers = {
      cookie: await examCookieHeader(EXAM_PARTICIPANT_ID),
      'content-type': 'application/json',
      origin: examChat.url,
    }
    // The body the exam client sends, with one forbidden field added each time.
    const chat = (body: Record<string, unknown>) =>
      request.post(`${examChat.url}/api/chatbots/${EXAM_CHATBOT_ID}/chat`, {
        headers,
        data: {
          messages: [
            {
              id: 'b7a6f1e2-0000-4000-8000-000000000001',
              role: 'user',
              content: 'Hello',
            },
          ],
          selectedMode: 'tutor',
          selectedModel: EXAM_MODEL_ID,
          reasoningEffort: 'medium',
          assistantMessageId: 'b7a6f1e2-0000-4000-8000-000000000002',
          ...body,
        },
      })

    const regenerate = await chat({ allowRegeneration: true })
    expect(regenerate.status()).toBe(409)
    expect(await regenerate.json()).toMatchObject({
      code: 'CHAT_TURN_NOT_ALLOWED',
    })
    const edit = await chat({
      sourceMessageId: 'b7a6f1e2-0000-4000-8000-000000000003',
    })
    expect(edit.status()).toBe(409)
    expect(await edit.json()).toMatchObject({ code: 'CHAT_TURN_NOT_ALLOWED' })
    const attachment = await chat({
      images: [
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      ],
    })
    expect(attachment.status()).toBe(400)
    expect(await attachment.json()).toMatchObject({
      code: 'ATTACHMENTS_DISABLED',
    })
    expect(await getModelRequests()).toHaveLength(0)
  })

  test('a slow model start keeps the answer stream alive', async ({
    page,
    examChat,
  }) => {
    test.setTimeout(90_000)
    await acceptExamDisclaimer(EXAM_PARTICIPANT_ID)
    await setExamSession(page, EXAM_PARTICIPANT_ID)
    await openExam(page, examChat.url)

    // 50 s of silence cut real exam answers at the ingress. The exam chat
    // writes an SSE comment every 15 s while the model is silent.
    const response = page.waitForResponse(
      (candidate) =>
        candidate.url().endsWith(`/api/chatbots/${EXAM_CHATBOT_ID}/chat`) &&
        candidate.request().method() === 'POST'
    )
    await send(page, 'A hard question [[mock:slow]]')
    const body = await (await response).text()
    expect(body).toContain(': keepalive')
    expect(body).toContain('"type":"text-delta"')
    expect(body.indexOf(': keepalive')).toBeLessThan(
      body.indexOf('"type":"text-delta"')
    )
    await expect(
      page.getByTestId('chat-assistant-message-content')
    ).toContainText(`${MOCK_ANSWER_PREFIX} A hard question`)
  })
})
