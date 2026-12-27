/**
 * C-control.spec.ts
 *
 * Equivalent of cypress/cypress/e2e/C-control-workflow.cy.ts
 * Tests the frontend-control application: creating a live quiz via DB helper,
 * running it from the control app, and cleaning up.
 */

import type { Route } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { cleanupTest } from '../util/cleanup.js'
import {
  CONTROL_DATA,
  LECTURER_ID,
  URL_AUTH,
  viewPorts,
} from '../util/constants.js'
import { expect, test } from '../util/fixtures.js'
import { createQuestionSC } from '../util/fixtures/elements.js'
import { removeSoftDeletedLiveQuiz } from '../util/fixtures/manage.js'

const fixtureSuffix = randomUUID().slice(0, 8)
const CONTROL_FIXTURE = {
  ...CONTROL_DATA,
  questionTitle: `${CONTROL_DATA.questionTitle} ${fixtureSuffix}`,
  quizName: `${CONTROL_DATA.quizName} ${fixtureSuffix}`,
}

const persistedOperations = JSON.parse(
  readFileSync(
    new URL('../../packages/graphql/src/public/client.json', import.meta.url),
    'utf8'
  )
) as Record<string, string>
const persistedNames = new Map(
  Object.entries(persistedOperations).map(([name, hash]) => [hash, name])
)
const graphQLRoute = /\/graphql(?:-proxy)?(?:[/?]|$)/

function graphQLOperationName(request: {
  method(): string
  postDataJSON(): unknown
  url(): string
}) {
  try {
    const url = new URL(request.url())
    const payload =
      request.method() === 'POST'
        ? (request.postDataJSON() as {
            extensions?: {
              persistedQuery?: { sha256Hash?: string }
            }
            operationName?: string
          } | null)
        : null
    const extensions =
      payload?.extensions ??
      JSON.parse(url.searchParams.get('extensions') ?? 'null')
    const hash = extensions?.persistedQuery?.sha256Hash

    return (
      url.searchParams.get('operationName') ??
      payload?.operationName ??
      (hash ? persistedNames.get(hash) : undefined)
    )
  } catch {
    return undefined
  }
}

test('CLEANUP', cleanupTest)

test.describe
  .serial('Test functionalities of frontend-control application', () => {
  test('recovers from startup read failures without redirecting', async ({
    page,
    loginLecturerControl,
  }) => {
    await loginLecturerControl()
    const controlUrl = new URL(page.url())
    const startupReads = new Set([
      'UserProfile',
      'GetControlCourseOverview',
      'GetUserRunningLiveQuizzes',
      'GetUnassignedControlLiveQuizzes',
    ])
    const expectedStartupReads = [...startupReads].sort()
    const failedReads = new Set<string>()
    const failedReadAttempts = new Map<string, number>()
    const interceptedFailures = new WeakSet<object>()
    const successfulReads = new Set<string>()
    const unexpectedOperations: string[] = []
    let failReads = true
    let failOverview = false
    let holdFirstProfileFailure = true
    let markProfileRequestStarted!: () => void
    let releaseProfileFailure!: () => void
    const profileRequestStarted = new Promise<void>((resolve) => {
      markProfileRequestStarted = resolve
    })
    const profileFailureReleased = new Promise<void>((resolve) => {
      releaseProfileFailure = resolve
    })

    await page.route(graphQLRoute, async (route) => {
      const operationName = graphQLOperationName(route.request())
      if (!operationName || !startupReads.has(operationName)) {
        unexpectedOperations.push(operationName ?? 'unclassified')
        await route.abort('failed')
        return
      }

      if (failOverview && operationName === 'GetControlCourseOverview') {
        await route.fulfill({
          json: { errors: [{ message: 'Synthetic overview failure' }] },
        })
        return
      }
      if (failReads) {
        interceptedFailures.add(route.request())
        failedReads.add(operationName)
        if (operationName === 'UserProfile' && holdFirstProfileFailure) {
          holdFirstProfileFailure = false
          markProfileRequestStarted()
          await profileFailureReleased
        }
        await route.abort('failed')
        return
      }

      await route.continue()
    })
    page.on('requestfailed', (request) => {
      if (!interceptedFailures.has(request)) return
      const operationName = graphQLOperationName(request)
      if (!operationName || !startupReads.has(operationName)) return
      failedReadAttempts.set(
        operationName,
        (failedReadAttempts.get(operationName) ?? 0) + 1
      )
    })
    page.on('response', async (response) => {
      if (!graphQLRoute.test(response.url()) || !response.ok()) return
      const operationName = graphQLOperationName(response.request())
      if (!operationName || !startupReads.has(operationName)) return

      const body = (await response.json().catch(() => null)) as {
        data?: Record<string, unknown> | null
        errors?: unknown[]
      } | null
      if (body?.data && !body.errors?.length) successfulReads.add(operationName)
    })

    const waitForReads = async (operations: Set<string>) => {
      await expect
        .poll(() => [...operations].sort(), { timeout: 45_000 })
        .toEqual(expectedStartupReads)
    }
    const waitForFailedReads = async () => {
      await waitForReads(failedReads)
      await expect
        .poll(
          () =>
            expectedStartupReads.map(
              (name) => failedReadAttempts.get(name) ?? 0
            ),
          { timeout: 45_000 }
        )
        .toEqual(expectedStartupReads.map(() => 3))
    }
    const expectControlLocation = async () => {
      await expect
        .poll(() => {
          const currentUrl = new URL(page.url())
          return [currentUrl.origin, currentUrl.pathname]
        })
        .toEqual([controlUrl.origin, controlUrl.pathname])
    }

    await page.reload({ waitUntil: 'domcontentloaded' })
    await profileRequestStarted
    const startupLoading = page.getByTestId('control-startup-loading')
    await expect(startupLoading).toBeVisible()
    await expect(startupLoading).toHaveAttribute('role', 'status')
    const loadingLayout = await startupLoading.evaluate((element) => {
      const container = element.parentElement
      if (!container) return null
      const style = getComputedStyle(container)
      const padding = [
        style.paddingTop,
        style.paddingRight,
        style.paddingBottom,
        style.paddingLeft,
      ]
      return {
        centered:
          style.display === 'flex' &&
          style.alignItems === 'center' &&
          style.justifyContent === 'center',
        fullHeight:
          container.getBoundingClientRect().height >=
          document.documentElement.clientHeight,
        safeAreaPadding: padding.every((value) => Number.parseFloat(value) > 0),
      }
    })
    expect(loadingLayout).toEqual({
      centered: true,
      fullHeight: true,
      safeAreaPadding: true,
    })

    releaseProfileFailure()
    const startupError = page.getByTestId('control-startup-error')
    await expect(startupError).toBeVisible({ timeout: 45_000 })
    await expect(startupError).toHaveAttribute('role', 'alert')
    await expect(
      startupError.getByTestId('control-startup-retry')
    ).toBeVisible()
    await waitForFailedReads()
    await expectControlLocation()
    expect(unexpectedOperations).toEqual([])

    failedReads.clear()
    successfulReads.clear()
    failReads = false
    failOverview = true
    await startupError.getByTestId('control-startup-retry').click()
    const retryOverview = page.getByTestId('control-overview-retry')
    await expect(retryOverview).toBeVisible()
    failOverview = false
    await retryOverview.click()
    await waitForReads(successfulReads)
    await expect(startupError).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByTestId(/^course-/).first()).toBeVisible()
    await expect(page.getByTestId('unassigned-live-quizzes')).toBeVisible()
    await expectControlLocation()

    failReads = true
    failedReads.clear()
    failedReadAttempts.clear()
    successfulReads.clear()
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(startupError).toBeVisible({ timeout: 45_000 })
    await waitForFailedReads()
    await expectControlLocation()
    expect(unexpectedOperations).toEqual([])

    failReads = false
    successfulReads.clear()
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await waitForReads(successfulReads)
    await expect(startupError).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByTestId(/^course-/).first()).toBeVisible()
    await expect(page.getByTestId('unassigned-live-quizzes')).toBeVisible()
    await expectControlLocation()
    expect(unexpectedOperations).toEqual([])

    failReads = true
    failedReads.clear()
    failedReadAttempts.clear()
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await waitForFailedReads()
    // Allow the terminal network error to reach React before checking retained data.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        })
    )
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByTestId('unassigned-live-quizzes')).toBeVisible()
    await expect(startupError).toHaveCount(0)
    await expectControlLocation()
    expect(unexpectedOperations).toEqual([])
  })

  test('confirmed unauthorized read returns to lecturer authentication', async ({
    page,
    loginLecturerControl,
  }) => {
    await loginLecturerControl()
    await expect(page.getByTestId('unassigned-live-quizzes')).toBeVisible()
    let rejectedProfiles = 0
    await page.route(graphQLRoute, async (route) => {
      if (graphQLOperationName(route.request()) !== 'UserProfile') {
        await route.continue()
        return
      }
      rejectedProfiles += 1
      await route.fulfill({
        json: {
          data: { userProfile: null },
          errors: [{ message: 'Unauthorized' }],
        },
      })
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    const authOrigin = new URL(process.env.URL_AUTH ?? URL_AUTH).origin
    await expect(page).toHaveURL((url) => url.origin === authOrigin)
    expect(rejectedProfiles).toBeGreaterThan(0)
  })

  test('Create a live quiz with a new SC question to test execution from control app', async ({
    page,
    loginLecturer,
    createLiveQuiz,
  }) => {
    // Seed the SC question directly via DB helper
    await createQuestionSC({
      name: CONTROL_FIXTURE.questionTitle,
      content: CONTROL_FIXTURE.questionContent,
      choices: [{ value: '50%' }, { value: '100%' }],
      userId: LECTURER_ID,
    })

    await loginLecturer()
    await page.reload()

    await createLiveQuiz(page, {
      name: CONTROL_FIXTURE.quizName,
      displayName: CONTROL_FIXTURE.quizDisplayName,
      questionTitle: CONTROL_FIXTURE.questionTitle,
    })
  })

  test('Log in as the lecturer in the control application and test different screen sizes', async ({
    page,
    context,
    loginLecturerControl,
  }) => {
    // This journey crosses several independent polling refresh cycles.
    test.setTimeout(120_000)
    await loginLecturerControl()
    const controlOrigin = new URL(page.url()).origin
    let embeddingRequests = 0
    page.on('request', (request) => {
      if (graphQLOperationName(request)?.includes('GetLiveQuizEmbeddingInfo')) {
        embeddingRequests += 1
      }
    })

    // Start the quiz without embedding-link controls.
    await page.getByTestId('unassigned-live-quizzes').click()
    await expect(
      page.getByTestId(`ppt-link-${CONTROL_FIXTURE.quizName}`)
    ).toHaveCount(0)
    await page
      .getByRole('button', { name: CONTROL_FIXTURE.quizName, exact: false })
      .press('Enter')
    await expect(page.getByTestId('confirm-start-live-quiz')).toBeVisible()
    await page.getByTestId('cancel-start-live-quiz-modal').click()

    // A fulfilled mutation may return null if the quiz can no longer start.
    await page.route(graphQLRoute, async (route) => {
      if (graphQLOperationName(route.request()) === 'StartLiveQuiz') {
        await route.fulfill({ json: { data: { startLiveQuiz: null } } })
      } else {
        await route.continue()
      }
    })
    await page
      .getByTestId(`start-live-quiz-${CONTROL_FIXTURE.quizName}`)
      .click()
    await page.getByTestId('confirm-start-live-quiz').click()
    await expect(page.getByTestId('confirm-start-live-quiz')).toHaveCount(0)
    await expect(page).toHaveURL(/\/course\/unassigned$/)
    await page.unroute(graphQLRoute)
    await page
      .getByTestId(`start-live-quiz-${CONTROL_FIXTURE.quizName}`)
      .click()
    await page.getByTestId('confirm-start-live-quiz').click()

    // Mobile navigation test (iphone-6: 375x667): session and course navigation
    await page.setViewportSize(viewPorts.iphone6)
    await expect(page.getByTestId('session-tab-control')).toBeVisible()
    await expect(page.getByTestId('session-ppt-link')).toHaveCount(0)
    await page.getByTestId('app-bar-back').click() // session -> quiz list
    await expect(page).toHaveURL(/\/course\/unassigned$/)
    await page.getByTestId('app-bar-back').click() // quiz list -> home
    await page.getByTestId('unassigned-live-quizzes').click()
    await page
      .getByTestId(`running-live-quiz-${CONTROL_FIXTURE.quizName}`)
      .click()
    await expect(page).toHaveURL(/\/session\/[^/]+$/)
    await expect(page.getByTestId('session-tab-control')).toBeVisible()
    await page.getByTestId('app-bar-back').click()
    await expect(page).toHaveURL(/\/course\/unassigned$/)
    await page
      .getByTestId(`running-live-quiz-${CONTROL_FIXTURE.quizName}`)
      .click()
    await expect(page).toHaveURL(/\/session\/[^/]+$/)
    await page.setViewportSize(viewPorts.default)

    // Open a block before exercising overview-stop and live updates
    await page.getByTestId('activate-next-block').click()
    await expect(page.getByTestId('deactivate-block')).toBeVisible()

    // Match the measured native maximum as a browser reflow regression;
    // actual system-text behavior still requires the native qualification.
    await page.setViewportSize(viewPorts.iphone6)
    const heading = page.getByRole('heading', { level: 1 })
    const title = await heading.textContent()
    await heading.evaluate((element) => {
      element.textContent = 'A'
    })
    const primaryAtViewportBottom = () =>
      page.getByTestId('deactivate-block').evaluate((element) => {
        const bar = element.parentElement?.getBoundingClientRect()
        return !!bar && Math.abs(bar.bottom - innerHeight) < 1
      })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '28px'
    })
    await expect.poll(primaryAtViewportBottom).toBe(false)
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('font-size')
    })
    await expect.poll(primaryAtViewportBottom).toBe(true)
    await heading.evaluate((element, original) => {
      element.textContent = original
    }, title)
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '53px'
    })
    await page.getByTestId('session-tab-stats').click()
    await page.getByTestId('session-tab-control').click()
    await page.getByTestId('deactivate-block').click({ trial: true })
    await page.evaluate(() => {
      document.documentElement.style.removeProperty('font-size')
    })
    await page.setViewportSize(viewPorts.default)

    // A rejected close must keep the overview stop sheet open and must not
    // send the end mutation. Cover both false and null mutation results.
    let deactivationResult: boolean | null = false
    let deactivationRequests = 0
    let endRequests = 0
    await page.route(graphQLRoute, async (route) => {
      const operationName = graphQLOperationName(route.request())
      if (operationName?.includes('DeactivateLiveQuizBlock')) {
        deactivationRequests += 1
        await route.fulfill({
          json: { data: { deactivateLiveQuizBlock: deactivationResult } },
        })
        return
      }
      if (operationName?.includes('EndLiveQuiz')) {
        endRequests += 1
        await route.fulfill({ json: { data: { endLiveQuiz: true } } })
        return
      }
      await route.continue()
    })

    await page.goto(`${controlOrigin}/`)
    await page
      .getByTestId(`stop-running-quiz-${CONTROL_FIXTURE.quizName}`)
      .click()
    const confirmStop = page.getByTestId('confirm-stop-running-quiz')
    await expect(confirmStop).toBeEnabled()
    await confirmStop.click()
    await expect.poll(() => deactivationRequests).toBe(1)
    await expect(page.getByTestId('stop-running-quiz-sheet')).toBeVisible()
    await expect(confirmStop).toBeEnabled()
    expect(endRequests).toBe(0)

    deactivationResult = null
    await confirmStop.click()
    await expect.poll(() => deactivationRequests).toBe(2)
    await expect(page.getByTestId('stop-running-quiz-sheet')).toBeVisible()
    await expect(confirmStop).toBeEnabled()
    expect(endRequests).toBe(0)

    await page.unroute(graphQLRoute)
    await page.getByTestId('cancel-stop-running-quiz').click()
    await page
      .getByTestId(`running-banner-link-${CONTROL_FIXTURE.quizName}`)
      .click()
    await expect(page.getByTestId('deactivate-block')).toBeVisible()

    // Two independently loaded control pages must observe Q&A polling after
    // it was disabled and empty. No reload occurs after their first load.
    const sessionPath = new URL(page.url()).pathname
    const secondPage = await context.newPage()
    const sessionQuizId = sessionPath.split('/').at(-1) as string
    let feedbacksEnabled = false
    let audienceEnabled = false
    let audienceCount = 0
    let feedbackQuizId = sessionQuizId
    let feedbackMode: 'held' | 'ok' | 'error' = 'held'
    let failedFeedbackReads = 0
    let failReadsAfterSettingsSave = false
    let mutationRejected = true
    let settingsRequests = 0
    let releaseFeedback!: () => void
    const feedbackReady = new Promise<void>((resolve) => {
      releaseFeedback = resolve
    })
    const feedbackPages = new Set<typeof page>()
    const remoteQuestion = {
      __typename: 'Feedback',
      id: 1,
      content: 'Synthetic remote question',
      votes: 1,
      isPublished: false,
      isResolved: false,
      isPinned: false,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
      responses: [],
    }
    // Mock only the feedback feed. Both pages read the same changing state.
    await context.route(graphQLRoute, async (route) => {
      const operationName = graphQLOperationName(route.request())
      if (operationName?.includes('ChangeLiveQuizSettings')) {
        settingsRequests += 1
        const { variables } = route.request().postDataJSON()
        expect(Object.keys(variables).sort()).toEqual([
          'id',
          'isConfusionFeedbackEnabled',
        ])
        expect(variables.id).toBe(sessionQuizId)
        if (!mutationRejected) {
          audienceEnabled = variables.isConfusionFeedbackEnabled
          if (failReadsAfterSettingsSave) feedbackMode = 'error'
          failReadsAfterSettingsSave = false
        }
        await route.fulfill({
          json: {
            data: {
              changeLiveQuizSettings: mutationRejected
                ? null
                : {
                    __typename: 'LiveQuiz',
                    id: sessionQuizId,
                    isConfusionFeedbackEnabled: audienceEnabled,
                    isLiveQAEnabled: feedbacksEnabled,
                    isModerationEnabled: feedbacksEnabled,
                  },
            },
          },
        })
        return
      }
      if (!operationName?.includes('GetControlLiveQuizFeedbacks')) {
        await route.continue()
        return
      }

      const requestingPage = route.request().frame().page()
      if (requestingPage) feedbackPages.add(requestingPage)
      if (feedbackMode === 'held') await feedbackReady
      if (feedbackMode === 'error') {
        if (route.request().frame().page() === page) failedFeedbackReads += 1
        await route.abort('failed')
        return
      }
      await route.fulfill({
        json: {
          data: {
            controlLiveQuizFeedbacks: {
              __typename: 'LiveQuiz',
              id: feedbackQuizId,
              isLiveQAEnabled: feedbacksEnabled,
              isModerationEnabled: feedbacksEnabled,
              isConfusionFeedbackEnabled: audienceEnabled,
              confusionSummary: {
                __typename: 'ConfusionSummary',
                speed: 1,
                difficulty: -1,
                numberOfParticipants: audienceCount,
              },
              feedbacks: feedbacksEnabled ? [remoteQuestion] : [],
            },
          },
        },
      })
    })

    await Promise.all([
      page.goto(`${controlOrigin}${sessionPath}`),
      secondPage.goto(`${controlOrigin}${sessionPath}`),
    ])
    await expect.poll(() => feedbackPages.size).toBe(2)
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'loading'
    )
    feedbackMode = 'ok'
    releaseFeedback()
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'off'
    )
    await page.getByTestId('audience-feedback-summary').click()
    const audienceToggle = page.getByTestId('audience-feedback-toggle')
    await expect(audienceToggle).not.toBeChecked()
    await expect(page.getByRole('meter')).toHaveCount(0)
    await audienceToggle.click()
    await expect.poll(() => settingsRequests).toBe(1)
    await expect(audienceToggle).toBeEnabled()
    await expect(audienceToggle).not.toBeChecked()
    expect(audienceEnabled).toBe(false)
    const notifications = page.locator('[data-sonner-toast]')
    await expect(notifications).toHaveCount(1)
    await expect(notifications).toHaveCount(0, { timeout: 7000 })

    mutationRejected = false
    await audienceToggle.click()
    await expect(audienceToggle).toBeChecked()
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'empty'
    )
    await expect(
      secondPage.getByTestId('audience-feedback-summary')
    ).toHaveAttribute('data-state', 'empty', { timeout: 8000 })
    audienceCount = 3
    await expect(
      page.getByTestId('audience-feedback-speed-meter')
    ).toHaveAttribute('aria-valuenow', '1', { timeout: 8000 })
    await expect(
      page.getByTestId('audience-feedback-difficulty-meter')
    ).toHaveAttribute('aria-valuenow', '-1')
    await expect(
      page.getByTestId('audience-feedback-summary')
    ).toHaveAccessibleName(/\b3\b/)
    feedbackMode = 'error'
    // The next poll and its jittered transport retries precede the stale state.
    await expect
      .poll(() => failedFeedbackReads, { timeout: 15_000 })
      .toBeGreaterThanOrEqual(3)
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'stale',
      { timeout: 8000 }
    )
    await expect(
      page.getByTestId('audience-feedback-speed-meter')
    ).toHaveAttribute('aria-valuenow', '1')
    await secondPage.reload()
    await expect(
      secondPage.getByTestId('audience-feedback-summary')
    ).toHaveAttribute('data-state', 'error')
    feedbackMode = 'ok'
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'ready',
      { timeout: 8000 }
    )
    // Start from confirmed state; fail only the read following a successful save.
    await expect(audienceToggle).toBeEnabled()
    failReadsAfterSettingsSave = true
    await audienceToggle.click()
    await expect.poll(() => settingsRequests).toBe(3)
    expect(audienceEnabled).toBe(false)
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'stale',
      { timeout: 15_000 }
    )
    await expect(audienceToggle).toBeDisabled()
    await expect(notifications).toHaveCount(0)
    feedbackMode = 'ok'
    await expect(audienceToggle).toBeEnabled({ timeout: 10000 })
    expect(settingsRequests).toBe(3)
    await expect(audienceToggle).not.toBeChecked({ timeout: 8000 })
    await audienceToggle.click()
    await expect(audienceToggle).toBeChecked()
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'ready'
    )

    // Neither current nor retained feedback from another quiz can drive controls.
    feedbackQuizId = '00000000-0000-4000-8000-000000000001'
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'error',
      { timeout: 8000 }
    )
    await expect(page.getByRole('meter')).toHaveCount(0)
    await expect(audienceToggle).toBeDisabled()
    feedbackQuizId = sessionQuizId
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'ready',
      { timeout: 8000 }
    )

    await page.getByTestId('close-audience-feedback').click()
    audienceEnabled = false
    await expect(page.getByTestId('audience-feedback-summary')).toHaveAttribute(
      'data-state',
      'off',
      { timeout: 8000 }
    )
    for (const controlPage of [page, secondPage]) {
      await expect(controlPage.getByTestId('session-tab-qa')).toBeVisible()
      await expect(
        controlPage.getByTestId('session-tab-qa-pending')
      ).toHaveCount(0)
    }

    feedbacksEnabled = true
    await Promise.all(
      [page, secondPage].map((controlPage) =>
        expect(
          controlPage
            .getByTestId('session-tab-qa-pending')
            .locator('span[aria-hidden="true"]')
        ).toHaveText('1', { timeout: 8000 })
      )
    )
    for (const controlPage of [page, secondPage]) {
      await controlPage.getByTestId('session-tab-qa').click()
      await expect(
        controlPage.getByTestId('audience-feedback-summary')
      ).toBeVisible()
      await expect(controlPage.getByTestId('qa-toggle-enabled')).toBeChecked()
      await expect(controlPage.getByTestId('qa-question-1')).toBeVisible()
    }
    // A stale question may yield null on submit. Keep the lecturer's answer.
    let responseAttempts = 0
    await page.route(graphQLRoute, async (route) => {
      if (graphQLOperationName(route.request()) === 'RespondToFeedback') {
        responseAttempts += 1
        await route.fulfill({ json: { data: { respondToFeedback: null } } })
      } else {
        await route.fallback()
      }
    })
    remoteQuestion.isPublished = true
    await page.locator('#qa-filter-tab-open').click()
    await page.getByTestId('qa-respond-1').click()
    const answer = page.getByTestId('qa-answer-input-1')
    await answer.fill('Example answer')
    await page.getByTestId('qa-answer-send-1').click()
    await expect.poll(() => responseAttempts).toBe(1)
    await expect(page.getByTestId('qa-answer-send-1')).toBeEnabled()
    await expect(answer).toHaveValue('Example answer')
    await page.getByTestId('qa-answer-cancel-1').click()
    await page.unroute(graphQLRoute)
    await context.unroute(graphQLRoute)

    // A change from another controller must refresh the mounted controls.
    for (const controlPage of [page, secondPage]) {
      const displayResponse = controlPage.waitForResponse(
        (response) =>
          graphQLOperationName(response.request())?.includes(
            'GetLiveQuizEvaluationDisplay'
          ) === true
      )
      await controlPage.getByTestId('session-tab-control').click()
      await displayResponse
      await expect(
        controlPage.getByTestId('leinwand-show-percentages')
      ).toBeVisible()
    }
    const projectionToggle = page.getByTestId('leinwand-show-percentages')
    const remoteProjectionToggle = secondPage.getByTestId(
      'leinwand-show-percentages'
    )
    const percentagesBefore = await remoteProjectionToggle.isChecked()
    let savingDisplay = false
    let releaseDisplay!: () => void
    const displayHeld = new Promise<void>((resolve) => {
      releaseDisplay = resolve
    })
    const holdDisplay = async (route: Route) => {
      const operation = graphQLOperationName(route.request())
      if (operation === 'UpdateEvaluationDisplay') savingDisplay = true
      if (savingDisplay && operation === 'GetLiveQuizEvaluationDisplay') {
        await displayHeld
      }
      await route.fallback()
    }
    await secondPage.route(graphQLRoute, holdDisplay)
    try {
      const readStarted = secondPage.waitForRequest(
        (request) =>
          savingDisplay &&
          graphQLOperationName(request) === 'GetLiveQuizEvaluationDisplay'
      )
      await remoteProjectionToggle.click()
      await readStarted
      await expect(remoteProjectionToggle).toBeDisabled()
    } finally {
      releaseDisplay()
      await secondPage.unroute(graphQLRoute, holdDisplay)
    }
    await expect(remoteProjectionToggle).toBeEnabled()
    await expect(remoteProjectionToggle).toHaveAttribute(
      'aria-checked',
      String(!percentagesBefore)
    )
    await expect(projectionToggle).toHaveAttribute(
      'aria-checked',
      String(!percentagesBefore),
      { timeout: 8000 }
    )
    await secondPage.close()

    // Content acknowledgments carry totalAnswers but are not questions. They
    // must not inflate votes, question counts or fallback participants.
    let evaluationAnswers = 3
    await page.route(graphQLRoute, async (route) => {
      const operationName = graphQLOperationName(route.request())
      if (!operationName?.includes('GetControlLiveQuizEvaluation')) {
        await route.continue()
        return
      }

      await route.fulfill({
        json: {
          data: {
            liveQuizEvaluation: {
              __typename: 'ActivityEvaluation',
              id: sessionQuizId,
              isAssessmentEnabled: false,
              results: [
                {
                  __typename: 'StackEvaluation',
                  stackId: 1,
                  stackName: null,
                  stackDescription: null,
                  stackOrder: 0,
                  stackActive: true,
                  status: 'ACTIVE',
                  expiresAt: null,
                  timeLimit: null,
                  instances: [
                    {
                      __typename: 'ChoicesActivityEvaluationData',
                      id: 101,
                      type: 'SC',
                      name: 'Synthetic question',
                      content: 'Synthetic question',
                      hasSampleSolution: false,
                      hasAnswerFeedbacks: false,
                      results: {
                        __typename: 'ChoicesElementResults',
                        totalAnswers: evaluationAnswers,
                        anonymousAnswers: 0,
                        choices: [
                          {
                            __typename: 'ChoiceElementResults',
                            value: 'A',
                            count: evaluationAnswers - 1,
                            correct: false,
                            feedback: null,
                          },
                          {
                            __typename: 'ChoiceElementResults',
                            value: 'B',
                            count: 1,
                            correct: false,
                            feedback: null,
                          },
                        ],
                      },
                    },
                    {
                      __typename: 'ContentActivityEvaluationData',
                      id: 102,
                      type: 'CONTENT',
                      name: 'Synthetic content',
                      content: 'Synthetic content',
                      hasSampleSolution: false,
                      hasAnswerFeedbacks: false,
                      results: {
                        __typename: 'ContentElementResults',
                        totalAnswers: 12,
                        anonymousAnswers: 0,
                      },
                    },
                  ],
                },
              ],
            },
          },
        },
      })
    })

    await page.getByTestId('session-tab-stats').click()
    await expect(page.getByTestId('audience-feedback-summary')).toBeVisible()
    await expect(
      page.getByTestId('stats-votes').locator(':scope > div').nth(1)
    ).toHaveText('3')
    await expect(
      page.getByTestId('stats-participants').locator(':scope > div').nth(1)
    ).toHaveText('3')
    const firstBlock = page.getByTestId('stats-block-1')
    await expect(
      firstBlock.locator(':scope > div').first().locator('span').last()
    ).toHaveText('3')
    await expect(firstBlock.locator(':scope > div').last()).toHaveText(
      /\b3\b\D+\b3\b\D+\b1\b/
    )
    // Results can change after closure, while either panel stays mounted.
    await page.getByTestId('session-tab-control').click()
    expect(embeddingRequests).toBe(0)

    // The server closes the block, but the response is lost and the first
    // authoritative refresh fails. Recovery must not replay the command.
    let releaseOldPoll!: () => void
    const oldPollHeld = new Promise<void>((resolve) => {
      releaseOldPoll = resolve
    })
    let oldPollReady = false
    let lostCloseResponse = false
    let closeRequests = 0
    let releaseRecovery!: () => void
    const recoveryHeld = new Promise<void>((resolve) => {
      releaseRecovery = resolve
    })
    let failedSessionReads = 0
    let failSessionReads = true
    const loseCloseResponse = async (route: Route) => {
      const operationName = graphQLOperationName(route.request())
      if (
        !oldPollReady &&
        operationName?.includes('GetControlLiveQuizSession')
      ) {
        const response = await route.fetch()
        oldPollReady = true
        await oldPollHeld
        await route.fulfill({ response })
        return
      }
      if (operationName?.includes('DeactivateLiveQuizBlock')) {
        closeRequests += 1
        const response = await route.fetch()
        expect((await response.json()).data.deactivateLiveQuizBlock).toBe(true)
        lostCloseResponse = true
        await route.abort('failed')
        return
      }
      if (
        lostCloseResponse &&
        failSessionReads &&
        operationName?.includes('GetControlLiveQuizSession')
      ) {
        failedSessionReads += 1
        await recoveryHeld
        await route.fulfill({
          json: { errors: [{ message: 'Synthetic session read failure' }] },
        })
        return
      }
      await route.fallback()
    }
    await page.route(graphQLRoute, loseCloseResponse)

    try {
      await expect.poll(() => oldPollReady).toBe(true)
      await page.getByTestId('deactivate-block').click()
      await expect(page.getByTestId('retry-control-state')).toBeVisible()
    } finally {
      releaseOldPoll()
    }
    try {
      await expect.poll(() => failedSessionReads).toBeGreaterThan(0)
      await expect(page.getByTestId('deactivate-block')).toBeDisabled()
    } finally {
      releaseRecovery()
    }
    await expect.poll(() => failedSessionReads).toBeGreaterThanOrEqual(2)
    failSessionReads = false
    await expect(page.getByTestId('end-live-quiz')).toBeEnabled()
    expect(closeRequests).toBe(1)
    await page.unroute(graphQLRoute, loseCloseResponse)
    await expect(page.getByTestId('end-live-quiz')).toBeVisible()
    await expect(page.getByTestId('live-evaluation')).toContainText('67%')
    evaluationAnswers = 4
    await expect(page.getByTestId('live-evaluation')).toContainText('75%', {
      timeout: 8000,
    })
    await page.getByTestId('session-tab-stats').click()
    await expect(
      page.getByTestId('stats-votes').locator(':scope > div').nth(1)
    ).toHaveText('4')
    evaluationAnswers = 5
    await expect(
      page.getByTestId('stats-votes').locator(':scope > div').nth(1)
    ).toHaveText('5', { timeout: 8000 })
    await page.unroute(graphQLRoute)

    // End the real quiz (with confirmation).
    await page.getByTestId('session-tab-control').click()
    await page.getByTestId('end-live-quiz').click()
    await page.getByTestId('confirm-end-live-quiz').click()
    await expect(page.getByTestId('live-quiz-ended')).toBeVisible()
    await page.getByTestId('back-to-course').click()

    await expect(
      page.getByTestId(`start-live-quiz-${CONTROL_FIXTURE.quizName}`)
    ).not.toBeVisible()
    await expect(
      page.getByTestId(`running-live-quiz-${CONTROL_FIXTURE.quizName}`)
    ).not.toBeVisible()
  })

  test('Cleanup: Delete the created and completed live quiz', async ({
    page,
    loginLecturer,
  }) => {
    await loginLecturer()
    await page.getByTestId('activities').click()

    await expect(
      page.getByTestId(`activity-LIVE_QUIZ-${CONTROL_FIXTURE.quizName}`)
    ).toBeVisible()
    await page
      .getByTestId(`actions-LIVE_QUIZ-${CONTROL_FIXTURE.quizName}`)
      .click()
    await page
      .getByTestId(`delete-live-quiz-${CONTROL_FIXTURE.quizName}`)
      .click()
    await page.getByTestId('confirmation-modal-confirm').click()
    await expect(page.getByText(CONTROL_FIXTURE.quizName)).not.toBeVisible()
  })

  test('Cleanup (DB): Hard delete soft-deleted live quiz directly in database', async ({
    loginLecturer,
  }) => {
    await removeSoftDeletedLiveQuiz({ lqName: CONTROL_FIXTURE.quizName })
    await loginLecturer()
  })
})
