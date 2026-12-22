import type { Browser, BrowserContext, Page } from '@playwright/test'
import { setSessionCookieForUrl } from '../util/authSession.js'
import { cleanupTest } from '../util/cleanup.js'
import { URL_MANAGE, URL_STUDENT } from '../util/constants.js'
import { expect, test } from '../util/fixtures.js'
import {
  ASSESSMENT_RESPONSE_URL,
  isSecretVote,
  readSecretVoteRecords,
  seedSecretVote,
  startAssessmentServices,
} from '../util/secretVote.js'

const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
const studentUrl = process.env.URL_STUDENT ?? URL_STUDENT

test.describe('Secret vote', () => {
  // The spec starts services from the built apps next to the running stack,
  // which only the CI runtime offers; the routed workspace keeps them inside
  // its container.
  test.skip(
    new URL(studentUrl).hostname !== '127.0.0.1',
    'needs the built services on the loopback interface'
  )

  let stopServices: (() => Promise<void>) | undefined

  test.beforeAll(async () => {
    test.setTimeout(180_000)
    await cleanupTest()
    stopServices = await startAssessmentServices()
  })

  test.afterAll(async () => {
    await stopServices?.()
  })

  test('counts each eligible voter once and stores no link to the choice', async ({
    page,
    browser,
    loginLecturer,
  }) => {
    // the finalisation starts 35 seconds after the block is closed
    test.setTimeout(240_000)
    const { quizId, pinCode, instanceId, voters, outsider } =
      await seedSecretVote()

    await loginLecturer()
    await page.goto(`${manageUrl}/quizzes/${quizId}/cockpit`)
    await expect(page.getByTestId('cockpit-secret-vote')).toBeVisible()

    // a page that is already open receives the question once the block opens
    const first = await openVotingPage(browser, quizId, pinCode, voters[0]!)
    await expect(first.page.getByTestId('live-quiz-secret-vote')).toBeVisible()
    await page.getByTestId('next-block-timeline').click()
    await expect(page.getByTestId('next-block-timeline')).toBeEnabled()

    expect(await vote(first.page, 1)).toBe(200)

    // the same person cannot vote again from a browser without local state
    const repeated = await openVotingPage(browser, quizId, pinCode, voters[0]!)
    expect(await vote(repeated.page, 2)).toBe(208)

    const second = await openVotingPage(browser, quizId, pinCode, voters[1]!)
    expect(await vote(second.page, 0)).toBe(200)

    const excluded = await participantContext(browser, outsider)
    const excludedPage = await excluded.newPage()
    await excludedPage.goto(`${studentUrl}/session/${quizId}`)
    await expect(
      excludedPage.getByTestId('live-quiz-eligibility')
    ).toBeVisible()
    await expect(excludedPage.getByTestId('student-submit-answer')).toHaveCount(
      0
    )

    await page.getByTestId('next-block-timeline').click()
    await page.getByTestId('confirm-close-block').click()
    await expect(page.getByTestId('confirm-close-block')).toBeHidden()

    await expect(async () => {
      await page.goto(`${manageUrl}/quizzes/${quizId}/evaluation`)
      await expect(page.getByTestId('secret-vote-counts')).toBeVisible({
        timeout: 5_000,
      })
    }).toPass({ timeout: 120_000, intervals: [5_000] })
    await expect(page.getByTestId('secret-vote-counts-differ')).toHaveCount(0)

    const records = await readSecretVoteRecords(instanceId)
    expect(records.results).toEqual({
      choices: { '0': 1, '1': 1, '2': 0 },
      total: 2,
    })
    expect(records.rounds).toEqual([
      expect.objectContaining({ voters: 2, accepted: 2, counted: 2, late: 0 }),
    ])
    expect(records.participations.map((p) => p.participantId).sort()).toEqual(
      [...voters].sort()
    )
    expect(records.openBallots).toBe(0)
    expect(records.responses).toBe(0)

    for (const { context } of [first, repeated, second]) await context.close()
    await excluded.close()
  })

  test('keeps the vote secret when the quiz is duplicated', async ({
    page,
    loginLecturer,
  }) => {
    const { quizName } = await seedSecretVote()
    const copyName = `${quizName} copy`

    await loginLecturer()
    await page.goto(`${manageUrl}/activities`)
    await page.getByTestId('activities-search-input').fill(quizName)
    await page.getByTestId('activities-search-input').press('Enter')
    await page.getByTestId(`actions-LIVE_QUIZ-${quizName}`).click()
    await page.getByTestId(`duplicate-live-quiz-${quizName}`).click()
    await expect(page.getByTestId('live-quiz-wizard-secret-vote')).toBeVisible()
    await page.getByTestId('insert-live-quiz-name').fill(copyName)
    await page.getByTestId('next-or-submit').click()
    await expect(page.getByTestId('insert-live-display-name')).toBeVisible()
    await page.getByTestId('next-or-submit').click()
    await expect(page.getByTestId('select-course')).toBeVisible()
    await page.getByTestId('next-or-submit').click()
    await expect(page.getByTestId('element-0-block-0')).toBeVisible()
    await page.getByTestId('next-or-submit').click()
    await expect(page.getByTestId('quick-start')).toBeVisible()

    expect(await isSecretVote(copyName)).toBe(true)
  })
})

// The PWA reads the assessment session on the server and, on this stack's
// regular backend, the participant session in the browser.
async function participantContext(
  browser: Browser,
  participantId: string
): Promise<BrowserContext> {
  const context = await browser.newContext()
  for (const cookieName of [
    'next-auth.participant-session-token',
    'participant_token',
  ]) {
    await setSessionCookieForUrl({
      context,
      cookieName,
      targetUrl: studentUrl,
      tokenData: {
        email: `${participantId}@example.org`,
        sub: participantId,
        role: 'PARTICIPANT',
        scope: 'EDUID',
      },
    })
  }
  return context
}

async function openVotingPage(
  browser: Browser,
  quizId: string,
  pinCode: string,
  participantId: string
) {
  const context = await participantContext(browser, participantId)
  const page = await context.newPage()
  // the PWA build knows only the regular response API
  await page.route('**/AddResponse', (route) =>
    route.continue({ url: ASSESSMENT_RESPONSE_URL })
  )
  await page.goto(`${studentUrl}/session/${quizId}`)
  await page.locator('input[data-input-otp="true"]').fill(pinCode)
  await page.getByTestId('live-quiz-submit-pin').click()
  return { context, page }
}

async function vote(page: Page, choice: number) {
  await page.getByTestId(`sc-0-answer-option-${choice}`).click()
  const [response] = await Promise.all([
    page.waitForResponse('**/AddResponse'),
    page.getByTestId('student-submit-answer').click(),
  ])
  return response.status()
}
