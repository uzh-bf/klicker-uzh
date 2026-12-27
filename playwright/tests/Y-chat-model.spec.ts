import type { Page } from '@playwright/test'
import { getPrisma } from '../global-setup.js'
import {
  CHATBOT_ID,
  chatUrl,
  PARTICIPANT_ID,
  resetChatState,
  setCredits,
  setDisclaimerState,
  setParticipantToken,
} from '../util/chat.js'
import { expect, test } from '../util/fixtures.js'
import {
  openManageAssistantWidget,
  sendManageAssistantMessage,
} from '../util/manageAssistant.js'
import {
  clearModelRequests,
  getModelRequests,
  MOCK_ANSWER_PREFIX,
  MOCK_FEEDBACK_CLOSING,
  MOCK_FEEDBACK_TITLE,
  MOCK_PARTIAL_ANSWER,
  MOCK_REASONING,
  storedText,
} from '../util/mockModel.js'
import { selectOption } from '../util/workflow.js'

/**
 * Chat routes against the shared mock model.
 *
 * Y-chat.spec.ts and Y-manage-assistant.spec.ts replace the answer stream in
 * the browser to cover the interface. Here nothing in the browser is mocked:
 * the student chat, the owner preview and the Manage assistant run their real
 * server routes against mockModel.ts.
 */

test.describe.configure({ mode: 'serial' })

// Only the CI runtime starts the mock model where the specs can reach it.
test.skip(!process.env.CI, 'the mock model only runs next to the CI apps')

const ANSWER_TIMEOUT = { timeout: 20_000 }

async function openStudentChat(page: Page) {
  await setParticipantToken(page, PARTICIPANT_ID)
  await page.goto(`${chatUrl()}/${CHATBOT_ID}`, {
    waitUntil: 'domcontentloaded',
  })
}

async function send(page: Page, text: string) {
  const input = page.getByTestId('chat-composer-input')
  await input.click()
  await input.fill(text)
  await page.getByTestId('chat-send-button').click()
}

function lastAnswer(page: Page) {
  return page.getByTestId('chat-assistant-message-content').last()
}

/**
 * The student's conversation from the first message on. It follows the parent
 * links, because an answer's row can be older than its question's.
 */
async function getStudentMessages() {
  const prisma = await getPrisma()
  const messages = await prisma.chatMessage.findMany({
    where: {
      thread: { chatbotId: CHATBOT_ID, participantId: PARTICIPANT_ID },
    },
  })
  const conversation: typeof messages = []
  let next = messages.find(({ parentId }) => parentId === null)
  while (next) {
    const current = next
    conversation.push(current)
    next = messages.find(({ parentId }) => parentId === current.id)
  }
  return conversation
}

test.beforeEach(async () => {
  await resetChatState(PARTICIPANT_ID)
  await setDisclaimerState(PARTICIPANT_ID, 'accepted')
  await setCredits(PARTICIPANT_ID, 50, 100)
  await clearModelRequests()
})

test.afterAll(() => resetChatState(PARTICIPANT_ID))

test.describe('Student chat', () => {
  test('stores the conversation, sends it along and charges credits', async ({
    page,
  }) => {
    await openStudentChat(page)
    await send(page, 'What is diversification?')
    await expect(lastAnswer(page)).toContainText(
      `${MOCK_ANSWER_PREFIX} What is diversification?`,
      ANSWER_TIMEOUT
    )
    await send(page, 'Does it always help?')
    await expect(lastAnswer(page)).toContainText(
      `${MOCK_ANSWER_PREFIX} Does it always help?`,
      ANSWER_TIMEOUT
    )

    const transcript = [
      'What is diversification?',
      `${MOCK_ANSWER_PREFIX} What is diversification?`,
      'Does it always help?',
      `${MOCK_ANSWER_PREFIX} Does it always help?`,
    ]
    await expect
      .poll(async () =>
        (await getStudentMessages()).map(({ content }) => storedText(content))
      )
      .toEqual(transcript)

    // The follow-up reached the model with the earlier turn.
    const followUp = (await getModelRequests())
      .filter(({ body }) => body.stream)
      .at(-1)
    expect(JSON.stringify(followUp?.body.messages)).toContain(transcript[1])

    const answers = (await getStudentMessages()).filter(
      ({ role }) => role === 'assistant'
    )
    const charged = answers.reduce(
      (sum, { creditsUsed }) => sum + Number(creditsUsed),
      0
    )
    expect(charged).toBeGreaterThan(0)
    const prisma = await getPrisma()
    const credits = await prisma.chatUsageCredits.findUniqueOrThrow({
      where: {
        participantId_chatbotId: {
          participantId: PARTICIPANT_ID,
          chatbotId: CHATBOT_ID,
        },
      },
    })
    expect(Number(credits.current)).toBeCloseTo(50 - charged, 4)
  })

  test('answers with a Chat Completions model', async ({ page }) => {
    await openStudentChat(page)
    await page.getByTestId('chat-settings-toggle').click()
    await selectOption(page, '[data-cy="chat-model-select"]', 'GPT-4.1')
    await page.keyboard.press('Escape')

    await send(page, 'What is a bond?')
    await expect(lastAnswer(page)).toContainText(
      `${MOCK_ANSWER_PREFIX} What is a bond?`,
      ANSWER_TIMEOUT
    )
    const call = (await getModelRequests()).find(({ body }) => body.stream)
    expect(call?.path).toBe('/v1/chat/completions')
  })

  test('shows the reasoning and the feedback card the model asked for', async ({
    page,
  }) => {
    await openStudentChat(page)
    await send(page, 'Diversification lowers risk. [[mock:feedback]]')
    await expect(page.locator('[data-feedback-card]')).toContainText(
      MOCK_FEEDBACK_TITLE,
      ANSWER_TIMEOUT
    )
    await expect(page.getByTestId('chat-assistant-message')).toContainText(
      MOCK_FEEDBACK_CLOSING,
      ANSWER_TIMEOUT
    )

    // The text shows before the answer is stored, so wait for the row.
    await expect
      .poll(async () =>
        storedText((await getStudentMessages()).at(-1)?.content ?? [])
      )
      .toContain(MOCK_FEEDBACK_CLOSING)

    // Both survive a reload, so they were stored with the answer.
    await page.reload()
    await page.getByTestId('chat-thread-select').first().click()
    await expect(page.locator('[data-feedback-card]')).toContainText(
      MOCK_FEEDBACK_TITLE
    )
    await page.getByTestId('chat-reasoning-toggle').first().click()
    await expect(page.getByTestId('chat-assistant-message')).toContainText(
      MOCK_REASONING
    )
  })

  for (const [failure, partial] of [
    ['error', null],
    ['drop', MOCK_PARTIAL_ANSWER],
  ] as const) {
    test(`a provider ${failure} is reported and the chat continues`, async ({
      page,
    }) => {
      await openStudentChat(page)
      await send(page, `Explain the cost structure [[mock:${failure}]]`)
      await expect(page.getByTestId('chat-message-error')).toBeVisible(
        ANSWER_TIMEOUT
      )
      if (partial) await expect(lastAnswer(page)).toContainText(partial)

      await send(page, 'And the budget?')
      await expect(lastAnswer(page)).toContainText(
        `${MOCK_ANSWER_PREFIX} And the budget?`,
        ANSWER_TIMEOUT
      )
    })
  }
})

test.describe('Lecturer chats', () => {
  test('the owner preview answers without storing a conversation', async ({
    loginLecturer,
    page,
  }) => {
    const prisma = await getPrisma()
    const where = { chatbotId: CHATBOT_ID }
    const threadsBefore = await prisma.chatThread.count({ where })

    await loginLecturer()
    await page.goto(`${chatUrl()}/preview/${CHATBOT_ID}`)
    await send(page, 'What will students see?')
    await expect(lastAnswer(page)).toContainText(
      `${MOCK_ANSWER_PREFIX} What will students see?`,
      ANSWER_TIMEOUT
    )
    expect(await prisma.chatThread.count({ where })).toBe(threadsBefore)
  })

  test('the Manage assistant answers from the model', async ({
    loginLecturer,
    page,
  }) => {
    await loginLecturer()
    const assistant = await openManageAssistantWidget(page)
    await sendManageAssistantMessage(assistant, 'Summarize my course')
    await expect(
      assistant.getByTestId('chat-assistant-message-content')
    ).toContainText(`${MOCK_ANSWER_PREFIX} Summarize my course`, ANSWER_TIMEOUT)
  })
})
