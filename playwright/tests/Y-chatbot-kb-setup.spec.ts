import { expect, type Page } from '@playwright/test'
import { getPrisma } from '../global-setup.js'
import { test } from '../util/fixtures.js'
import { selectOption } from '../util/fixtures/activities.js'
import {
  getGraphqlOperationName,
  mockGrowthBookFeatureFlags,
} from '../util/fixtures/manage.js'
import { URL_MANAGE, USER_ID_TEST, USER_ID_TEST3 } from '../util/constants.js'

const PREFIX = 'E2E KB Setup'
const CHATBOT_NAME = `${PREFIX} Chatbot`
const KB_NAME = `${PREFIX} Material`
const NO_KB_OPTION = 'No knowledge base. Answers use general model knowledge.'

async function cleanup() {
  const prisma = await getPrisma()
  await prisma.chatbot.deleteMany({
    where: { ownerId: USER_ID_TEST, name: { startsWith: PREFIX } },
  })
  await prisma.kB.deleteMany({
    where: { ownerId: USER_ID_TEST, name: { startsWith: PREFIX } },
  })
  await prisma.chatbotDisclaimer.deleteMany({
    where: { name: { startsWith: PREFIX } },
  })
}

async function createDraftChatbot(page: Page) {
  await page.getByTestId('create-chatbot').click()
  await page.getByTestId('create-chatbot-name').fill(CHATBOT_NAME)
  await page
    .getByTestId('create-chatbot-description')
    .fill(`${CHATBOT_NAME} description`)
  await selectOption(page, '[data-cy="create-chatbot-course"]', 'Testkurs')
  await page.getByTestId('submit-create-chatbot').click()
  await expect(page.getByTestId(`chatbot-${CHATBOT_NAME}`)).toBeVisible()

  const chatbotId = new URL(page.url()).searchParams.get('chatbotId')
  expect(chatbotId).toBeTruthy()
  return chatbotId as string
}

test.describe('Chatbot knowledge base setup', () => {
  test.beforeEach(async ({ loginLecturer, page }) => {
    await cleanup()
    await mockGrowthBookFeatureFlags(page, { aiBeta: true })
    await loginLecturer()
    await page.goto(
      `${process.env.URL_MANAGE ?? URL_MANAGE}/resources/chatbots`
    )
    await expect(page.getByTestId('create-chatbot')).toBeVisible()
  })

  test.afterEach(async () => {
    await cleanup()
  })

  test('creates, connects, disconnects and reconnects material from the chatbot', async ({
    page,
  }) => {
    const chatbotId = await createDraftChatbot(page)
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE

    await page.goto(
      `${manageUrl}/resources/chatbots?chatbotId=${chatbotId}&view=knowledge`
    )
    await expect(page.getByTestId('chatbot-kb-setup')).toBeVisible()
    // Without material the section warns instead of showing a notice.
    await expect(page.getByTestId('chatbot-section-materials')).toHaveAttribute(
      'data-status',
      'warning'
    )
    // A draft change is reviewed with the next publication request.
    await expect(page.getByTestId('chatbot-kb-live-change-note')).toHaveCount(0)
    // The advanced-management flag is on by default in this mock.
    await expect(page.getByTestId('chatbot-section-usage-toggle')).toBeVisible()

    // Creating from the chatbot connects the new knowledge base and offers to
    // add materials without leaving the chatbot.
    await page.getByTestId('chatbot-kb-create').click()
    await expect(page.getByTestId('knowledge-base-name')).toHaveValue(
      CHATBOT_NAME
    )
    await page.getByTestId('knowledge-base-name').fill(KB_NAME)
    await page.getByTestId('submit-create-knowledge-base').click()

    await expect(page.getByTestId('kb-add-resource-modal')).toBeVisible()
    await expect(page).toHaveURL(
      new RegExp(`/resources/chatbots\\?chatbotId=${chatbotId}&view=knowledge$`)
    )
    await page.getByTestId('close-kb-add-resource-modal').click()
    await expect(page.getByTestId('kb-add-resource-modal')).toHaveCount(0)
    await expect(page.getByTestId('chatbot-kb-card')).toBeVisible()
    await expect(page.getByTestId('chatbot-enabled-knowledge-base')).toHaveText(
      KB_NAME
    )

    // The knowledge base page leads back to the chatbot's setup.
    await page.getByTestId('chatbot-kb-open').click()
    await expect(page).toHaveURL(
      new RegExp(`/resources/knowledgeBases/[^?]+\\?chatbotId=${chatbotId}$`)
    )
    await expect(page.getByTestId('kb-chatbot-banner')).toContainText(
      CHATBOT_NAME
    )
    await page.getByTestId('kb-back-to-chatbot').click()
    await expect(page).toHaveURL(
      new RegExp(`/resources/chatbots\\?chatbotId=${chatbotId}&view=knowledge$`)
    )
    await expect(page.getByTestId('chatbot-enabled-knowledge-base')).toHaveText(
      KB_NAME
    )

    await expect(
      page.getByTestId('chatbot-section-materials')
    ).not.toHaveAttribute('data-status', 'warning')

    // Choosing the empty option disconnects the material.
    await selectOption(page, '[data-cy="chatbot-kb-select"]', NO_KB_OPTION)
    await expect(page.getByTestId('chatbot-section-materials')).toHaveAttribute(
      'data-status',
      'warning'
    )
    await expect(
      page.getByTestId('chatbot-enabled-knowledge-base')
    ).toHaveCount(0)
    await expect(page.getByTestId('chatbot-kb-disconnect')).toHaveCount(0)

    // An existing knowledge base is connected by selecting it.
    await selectOption(page, '[data-cy="chatbot-kb-select"]', KB_NAME)
    await expect(page.getByTestId('chatbot-enabled-knowledge-base')).toHaveText(
      KB_NAME
    )

    await page.reload()
    await expect(page.getByTestId('chatbot-enabled-knowledge-base')).toHaveText(
      KB_NAME
    )

    // Both lists report how ready the connected material is for the chatbot.
    await expect(
      page
        .getByTestId(`chatbot-${CHATBOT_NAME}`)
        .getByTestId('kb-materials-readiness')
    ).toBeVisible()
    const prisma = await getPrisma()
    const kb = await prisma.kB.findFirstOrThrow({
      where: { ownerId: USER_ID_TEST, name: KB_NAME },
    })
    await page.goto(`${manageUrl}/resources/knowledgeBases`)
    await expect(
      page
        .getByTestId(`knowledge-base-row-${kb.id}`)
        .getByTestId('kb-materials-readiness')
    ).toBeVisible()

    // Saved changes of an unpublished chatbot are not visible to students.
    await page.goto(
      `${manageUrl}/resources/chatbots?chatbotId=${chatbotId}&view=overview&step=review`
    )
    await expect(
      page.getByTestId('chatbot-publication-visibility-note')
    ).toHaveAttribute('data-published', 'false')
  })

  for (const role of ['Owner', 'Read'] as const) {
    test(`creates a chatbot from the knowledge base page with ${role} access`, async ({
      page,
    }) => {
      const prisma = await getPrisma()
      const kb = await prisma.kB.create({
        data: {
          name: KB_NAME,
          ownerId: role === 'Owner' ? USER_ID_TEST : USER_ID_TEST3,
          directPermissions:
            role === 'Read'
              ? { create: { userId: USER_ID_TEST, permissionLevel: 'READ' } }
              : undefined,
        },
      })
      try {
        const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
        await page.goto(`${manageUrl}/resources/knowledgeBases/${kb.id}`)
        await expect(page.getByTestId('knowledge-base-detail')).toBeVisible()
        if (role === 'Read') {
          await expect(page.getByTestId('add-kb-resource')).toHaveCount(0)
          await expect(
            page.getByTestId('share-knowledge-base-detail')
          ).toHaveCount(0)
        }
        await page.getByTestId('kb-chatbot-settings').locator('summary').click()
        await page.getByTestId('kb-create-chatbot').click()

        const chatbotNameField = page.getByTestId('create-chatbot-name')
        await expect(chatbotNameField).toBeVisible()
        await chatbotNameField.fill(CHATBOT_NAME)
        await selectOption(
          page,
          '[data-cy="create-chatbot-course"]',
          'Testkurs'
        )
        await page.getByTestId('submit-create-chatbot').click()

        // The new chatbot opens on its Knowledge view with the knowledge base
        // already connected, and the creation request is not repeated on reload.
        await expect(
          page.getByTestId('chatbot-enabled-knowledge-base')
        ).toHaveText(KB_NAME)
        const url = new URL(page.url())
        expect(url.searchParams.get('view')).toBe('knowledge')
        expect(url.searchParams.get('createForKb')).toBeNull()

        // Revisit in the same Apollo session before reloading either page.
        const chatbotId = url.searchParams.get('chatbotId')
        expect(chatbotId).toBeTruthy()
        await page.getByTestId('chatbot-kb-open').click()
        await page.getByTestId('kb-chatbot-settings').locator('summary').click()
        await expect(
          page.getByTestId(`kb-linked-chatbot-${chatbotId}`)
        ).toBeVisible()
        await page.getByTestId('kb-back-to-chatbot').click()
        await expect(
          page.getByTestId('chatbot-enabled-knowledge-base')
        ).toBeVisible()
        await page.reload()
        await expect(
          page.getByTestId('chatbot-enabled-knowledge-base')
        ).toHaveText(KB_NAME)
        await expect(chatbotNameField).toHaveCount(0)

        await expect(
          prisma.kBChatbot.findFirst({
            where: {
              kbId: kb.id,
              chatbot: { ownerId: USER_ID_TEST },
              isEnabled: true,
            },
          })
        ).resolves.toBeTruthy()
      } finally {
        await prisma.kB.delete({ where: { id: kb.id } })
      }
    })
  }

  test('keeps a shared KB readable without chatbot controls in a read-only session', async ({
    page,
  }) => {
    const prisma = await getPrisma()
    const kb = await prisma.kB.create({
      data: {
        name: KB_NAME,
        ownerId: USER_ID_TEST3,
        directPermissions: {
          create: { userId: USER_ID_TEST, permissionLevel: 'READ' },
        },
      },
    })
    try {
      await page.route('**/api/graphql*', async (route) => {
        if (getGraphqlOperationName(route.request()) !== 'ManageUserProfile') {
          return route.fallback()
        }
        const response = await route.fetch()
        const profile = await response.json()
        profile.data.userScope = 'READ_ONLY'
        await route.fulfill({ response, json: profile })
      })
      await page.goto(
        `${process.env.URL_MANAGE ?? URL_MANAGE}/resources/knowledgeBases/${kb.id}`
      )
      await expect(page.getByTestId('knowledge-base-detail')).toBeVisible()
      await expect(page.getByTestId('kb-chatbot-settings')).toHaveCount(0)
    } finally {
      await prisma.kB.delete({ where: { id: kb.id } })
    }
  })

  test('offers no way back for a chatbot the lecturer does not own', async ({
    page,
  }) => {
    const prisma = await getPrisma()
    const kb = await prisma.kB.create({
      data: { name: KB_NAME, ownerId: USER_ID_TEST },
    })
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE

    await page.goto(
      `${manageUrl}/resources/knowledgeBases/${kb.id}?chatbotId=00000000-0000-4000-8000-000000000000`
    )
    await expect(page.getByTestId('knowledge-base-detail')).toBeVisible()
    await expect(page.getByTestId('kb-back-to-chatbot')).toHaveCount(0)
  })

  test('requests publication of a new chatbot without opening the disclaimer', async ({
    page,
  }) => {
    const prisma = await getPrisma()
    await prisma.user.update({
      where: { id: USER_ID_TEST },
      data: { aiFeaturesEnabled: true },
    })
    await prisma.kB.create({ data: { name: KB_NAME, ownerId: USER_ID_TEST } })
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE

    // Simple settings are the default and show the reduced workspace.
    await mockGrowthBookFeatureFlags(page, {
      aiBeta: true,
      aiSettingsMode: 'simple',
    })
    // GrowthBook keeps the beforeEach payload in localStorage for a minute,
    // so the new payload only applies once that cache is gone.
    await page.evaluate(() => localStorage.clear())
    await page.goto(`${manageUrl}/resources/chatbots`)
    await expect(page.getByTestId('create-chatbot')).toBeVisible()

    const chatbotId = await createDraftChatbot(page)
    // A draft is prepared on one page of sections.
    await expect(page.getByTestId('chatbot-draft-setup')).toBeVisible()
    await expect(page.getByTestId('chatbot-technical-details')).toHaveCount(0)
    await expect(page.getByTestId('chatbot-section-model')).toHaveCount(0)
    await expect(page.getByTestId('chatbot-section-graph')).toHaveCount(0)
    await expect(
      page.getByTestId('chatbot-section-materials-toggle')
    ).toBeVisible()
    await expect(
      page.getByTestId('chatbot-section-students-toggle')
    ).toBeVisible()
    await expect(page.getByTestId('chatbot-section-request')).toBeVisible()

    // Choosing material connects it without a Connect button.
    await selectOption(page, '[data-cy="chatbot-kb-select"]', KB_NAME)
    await expect(page.getByTestId('chatbot-enabled-knowledge-base')).toHaveText(
      KB_NAME
    )
    await expect(page.getByTestId('chatbot-kb-connect')).toHaveCount(0)

    // Student information stays a suggestion until the lecturer edits it, and
    // the optional behavior section stays closed.
    await expect(page.getByTestId('chatbot-section-students')).toHaveAttribute(
      'data-status',
      'suggested'
    )
    await expect(
      page.getByTestId('chatbot-section-students-toggle')
    ).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('chatbot-setup-disclaimer')).toHaveCount(0)
    await expect(
      page.getByTestId('chatbot-section-modes-toggle')
    ).toHaveAttribute('aria-expanded', 'false')

    // The publication request is open and prefilled.
    await expect(page.getByTestId('chatbot-setup-review')).toBeVisible()
    await expect(page.getByTestId('chatbot-publication-use-case')).toHaveValue(
      `${CHATBOT_NAME} description`
    )
    await page
      .getByTestId('chatbot-publication-expected-student-count')
      .fill('40')
    const submitButton = page.getByTestId('request-chatbot-publication')
    await expect(submitButton).toBeEnabled()
    await submitButton.click()

    await expect
      .poll(async () => {
        const chatbot = await prisma.chatbot.findUniqueOrThrow({
          where: { id: chatbotId },
          select: { status: true, disclaimerId: true },
        })
        return chatbot.disclaimerId !== null && chatbot.status
      })
      .toBe('PENDING_APPROVAL')

    // A pending chatbot keeps the same page. An old link to the usage view
    // opens the usage section, which is locked while the request is pending.
    await page.goto(
      `${manageUrl}/resources/chatbots?chatbotId=${chatbotId}&view=usage`
    )
    await expect(page.getByTestId('chatbot-draft-setup')).toBeVisible()
    await expect(
      page.getByTestId('chatbot-section-usage-toggle')
    ).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('chatbot-credit-initial')).toBeDisabled()
    await expect(page.getByTestId('chatbot-publication-readonly')).toBeVisible()
  })
})
