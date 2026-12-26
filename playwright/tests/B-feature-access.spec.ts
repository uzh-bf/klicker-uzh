import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type {
  APIRequestContext,
  Page,
  Request,
  Response as PlaywrightResponse,
} from '@playwright/test'
import { getPrisma, seedActivities } from '../global-setup.js'
import { cleanupTest } from '../util/cleanup.js'
import { expect, test } from '../util/fixtures.js'
import {
  mockBetaEnrollmentGraphQL,
  mockGrowthBookFeatureFlags,
  mockGrowthBookLearningAnalytics,
  prepareSeededAnalyticsActivities,
  updateLecturerPrivatePreview,
} from '../util/fixtures/manage.js'
import {
  COURSE_ID_TEST,
  LECTURER_EMAIL,
  URL_AUTH,
  URL_MANAGE,
  USER_ID_TEST,
} from '../util/constants.js'

const persistedOperations = JSON.parse(
  await readFile(
    new URL('../../packages/graphql/src/public/client.json', import.meta.url),
    'utf8'
  )
) as Record<string, string>
const persistedNames = Object.fromEntries(
  Object.entries(persistedOperations).map(([name, hash]) => [hash, name])
)

function getGraphqlOperationName(request: Request) {
  try {
    const url = new URL(request.url())
    const body = request.postDataJSON() as {
      operationName?: string
      extensions?: { persistedQuery?: { sha256Hash?: string } }
    } | null
    const name = url.searchParams.get('operationName') ?? body?.operationName
    if (name) return name
    const extensions =
      body?.extensions ??
      JSON.parse(url.searchParams.get('extensions') ?? 'null')
    const hash = extensions?.persistedQuery?.sha256Hash
    return hash ? persistedNames[hash] : undefined
  } catch {
    return undefined
  }
}

async function backendLearningAnalyticsState(
  request: APIRequestContext,
  enabled?: boolean
): Promise<boolean> {
  const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
  const url = `${manageUrl}/__growthbook__/__test/learning-analytics`
  const response =
    enabled === undefined
      ? await request.get(url)
      : await request.post(`${url}?enabled=${enabled}`)
  expect(response.ok()).toBe(true)
  const state = (await response.json()) as { enabled: boolean }
  expect(typeof state.enabled).toBe('boolean')
  if (enabled !== undefined) expect(state.enabled).toBe(enabled)
  return state.enabled
}

type AnalyticsGraphqlResult = {
  allowed: boolean
  forbidden: boolean
  response: PlaywrightResponse
}

async function loadActivityAnalytics(
  page: Page
): Promise<AnalyticsGraphqlResult> {
  const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
  const analyticsResponsePromise = page.waitForResponse(
    (response) =>
      getGraphqlOperationName(response.request()) ===
      'GetCourseActivityAnalytics',
    { timeout: 5000 }
  )

  await page.goto(`${manageUrl}/analytics/${COURSE_ID_TEST}/activity`, {
    timeout: 5000,
  })

  const response = await analyticsResponsePromise
  const body = (await response.json()) as {
    errors?: Array<{ extensions?: { code?: string } }>
    data?: { getCourseActivityAnalytics?: unknown } | null
  }
  const hasAnalytics = body.data?.getCourseActivityAnalytics != null
  const forbidden = Boolean(
    !hasAnalytics &&
      body.errors?.some((error) => error.extensions?.code === 'FORBIDDEN')
  )

  return {
    allowed: response.ok() && !body.errors?.length && hasAnalytics,
    forbidden,
    response,
  }
}

// The first data-use release pins the learning-analytics release gate closed,
// so the analytics reads answer with neither data nor an entitlement error.
async function waitForContainedAnalyticsRead(
  page: Page
): Promise<AnalyticsGraphqlResult> {
  let result: AnalyticsGraphqlResult | undefined

  await expect
    .poll(
      async () => {
        result = await loadActivityAnalytics(page)
        return !result.allowed && !result.forbidden
      },
      {
        intervals: [100, 250, 500],
        message:
          'Wait for the analytics read to answer without data or an entitlement error',
        timeout: 15_000,
      }
    )
    .toBe(true)

  if (!result) {
    throw new Error('Analytics read result was not observed')
  }

  return result
}

test('CLEANUP', cleanupTest)

const standardActivityGuidance = [
  {
    button: 'create-live-quiz',
    description: 'description-create-live-quiz',
    firstStep: 'insert-live-quiz-name',
    text: 'Engage participants live during a session.',
  },
  {
    button: 'create-practice-quiz',
    description: 'description-create-practice-quiz',
    firstStep: 'insert-practice-quiz-name',
    text: 'Let participants review content independently at their own pace.',
  },
  {
    button: 'create-microlearning',
    description: 'description-create-microlearning',
    firstStep: 'insert-microlearning-name',
    text: 'Schedule short learning activities over a defined period.',
  },
  {
    button: 'create-group-activity',
    description: 'description-create-group-activity',
    firstStep: 'insert-groupactivity-name',
    text: 'Let groups collaborate on a shared task.',
  },
] as const

async function expectStandardActivityChoiceGuidance(page: Page) {
  const choiceRegion = page.getByTestId('activity-creation-choices')

  for (const activity of standardActivityGuidance) {
    const button = page.getByTestId(activity.button)
    const description = page.getByTestId(activity.description)

    await expect(button).not.toBeDisabled()
    await expect(description).toBeHidden()
    await button.hover()
    await expect(description).toBeVisible()
    await expect(page.getByTestId(activity.description)).toContainText(
      activity.text
    )
    await button.focus()
    await expect(description).toBeVisible()
    const describedBy = await button.getAttribute('aria-describedby')
    expect(describedBy).toBe(activity.description)
  }

  await expect(choiceRegion).not.toContainText(/catalyst/i)
  await expect(choiceRegion.getByRole('link')).toHaveCount(0)
  await expect(choiceRegion.locator('[data-cy*="catalyst" i]')).toHaveCount(0)
  await expect(choiceRegion.locator('[data-icon="crown"]')).toHaveCount(0)
}

test.describe('Tests the availability of standard activity creation formats', () => {
  test.beforeAll(async () => {
    await seedActivities()
    await prepareSeededAnalyticsActivities()
  })

  test.afterAll(async () => {
    // Restore the lecturer flag and shared activity fixtures for later specs.
    await cleanupTest()
    await updateLecturerPrivatePreview(true)
  })

  test('Test login for catalyst users and non-catalyst users', async ({
    page,
    loginLecturer,
    loginFreeUser,
    loginIndividualCatalyst,
    loginInstitutionalCatalyst,
  }) => {
    await loginLecturer()
    await expect(page.getByTestId('homepage')).toBeVisible()

    await loginFreeUser()
    await expect(page.getByTestId('homepage')).toBeVisible()

    await loginIndividualCatalyst()
    await expect(page.getByTestId('homepage')).toBeVisible()

    await loginInstitutionalCatalyst()
    await expect(page.getByTestId('homepage')).toBeVisible()
  })

  test('Keep chat account usage hidden when its feature flag is absent', async ({
    page,
    loginLecturer,
  }) => {
    const growthbookApiHost =
      process.env.NEXT_PUBLIC_GROWTHBOOK_API_HOST ?? 'https://growthbook.test'
    const growthbookClientKey =
      process.env.NEXT_PUBLIC_GROWTHBOOK_CLIENT_KEY ?? 'sdk-test'
    const growthbookFeaturesUrl = `${growthbookApiHost.replace(
      /\/$/,
      ''
    )}/api/features/${growthbookClientKey}*`
    await page.unroute(growthbookFeaturesUrl)
    await page.route(growthbookFeaturesUrl, (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          features: {
            'beta-signup': { defaultValue: false },
            'learning-analytics': { defaultValue: true },
          },
        }),
      })
    )

    await loginLecturer()

    // Production builds send hashed queries as GET requests without an
    // operationName, so decode the persisted hash back to the operation name.
    const persistedOperations = JSON.parse(
      await readFile(
        new URL(
          '../../packages/graphql/src/public/client.json',
          import.meta.url
        ),
        'utf8'
      )
    ) as Record<string, string>
    const persistedNames: Record<string, string> = {}
    for (const [name, hash] of Object.entries(persistedOperations)) {
      persistedNames[hash] = name
    }

    const graphqlOperations: string[] = []
    page.on('request', (request) => {
      const requestUrl = new URL(request.url())
      if (!requestUrl.pathname.endsWith('/api/graphql')) return

      if (request.method() === 'POST') {
        const postData = request.postData()
        const operationName = postData
          ? (JSON.parse(postData) as { operationName?: string }).operationName
          : undefined
        if (operationName) graphqlOperations.push(operationName)
        return
      }

      const extensions = requestUrl.searchParams.get('extensions')
      const hash = extensions
        ? (
            JSON.parse(extensions) as {
              persistedQuery?: { sha256Hash?: string }
            }
          ).persistedQuery?.sha256Hash
        : undefined
      if (hash) {
        graphqlOperations.push(persistedNames[hash] ?? `persisted:${hash}`)
      }
    })

    await page.goto(`${process.env.URL_MANAGE ?? URL_MANAGE}/user/settings`)
    await expect(page.getByTestId('create-delegated-login')).toBeVisible()
    await expect(
      page.getByTestId('chat-account-usage-boundary')
    ).not.toBeAttached()
    await expect.poll(() => graphqlOperations).toContain('GetUserLogins')
    expect(graphqlOperations).not.toContain('GetChatAccountUsage')
  })

  test('Test that all standard creation buttons open for free users', async ({
    page,
    loginFreeUser,
  }) => {
    await loginFreeUser()
    await expect(page.getByTestId('homepage')).toBeVisible()

    await expectStandardActivityChoiceGuidance(page)

    for (const activity of standardActivityGuidance) {
      await page.getByTestId(activity.button).click()
      await expect(page.getByTestId(activity.firstStep)).toBeVisible()
      await page.getByTestId('cancel-activity-creation').click()
      await expect(page.getByTestId(activity.button)).toBeVisible()
    }
  })

  test('Test that all standard creation buttons are enabled for catalyst users', async ({
    page,
    loginIndividualCatalyst,
  }) => {
    await loginIndividualCatalyst()
    await expect(page.getByTestId('homepage')).toBeVisible()

    await expectStandardActivityChoiceGuidance(page)
  })

  test('Verify that learning analytics and private preview features are available for lecturer', async ({
    page,
    loginLecturer,
    validateFeatureAvailability,
  }) => {
    await updateLecturerPrivatePreview(true)
    await loginLecturer()
    await validateFeatureAvailability(page, {
      learningAnalytics: true,
      privatePreview: true,
    })
  })

  test('Verify that only learning analytics is available if private preview is disabled', async ({
    page,
    loginLecturer,
    validateFeatureAvailability,
  }) => {
    await updateLecturerPrivatePreview(false)
    await loginLecturer()
    await validateFeatureAvailability(page, {
      learningAnalytics: true,
      privatePreview: false,
    })
  })

  test('Verify that only private preview features are available if learning analytics is disabled', async ({
    page,
    loginLecturer,
    validateFeatureAvailability,
  }) => {
    await mockGrowthBookLearningAnalytics(page, false)
    await updateLecturerPrivatePreview(true)
    await loginLecturer()
    await validateFeatureAvailability(page, {
      learningAnalytics: false,
      privatePreview: true,
    })
  })

  test('Verify that analytics controls remain visible but disabled without feature access', async ({
    page,
    loginLecturer,
    validateFeatureAvailability,
  }) => {
    await mockGrowthBookLearningAnalytics(page, false)
    await updateLecturerPrivatePreview(false)
    await loginLecturer()
    await validateFeatureAvailability(page, {
      learningAnalytics: false,
      privatePreview: false,
    })
  })

  test('Blocks direct analytics navigation without feature access', async ({
    page,
    loginLecturer,
  }) => {
    let analyticsQueryRequested = false
    page.on('request', (request) => {
      if (getGraphqlOperationName(request) === 'GetCourseActivityAnalytics') {
        analyticsQueryRequested = true
      }
    })

    await mockGrowthBookLearningAnalytics(page, false)
    await loginLecturer()
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await page.goto(`${manageUrl}/analytics/${COURSE_ID_TEST}/activity`)

    await expect(
      page.getByTestId('learning-analytics-access-denied')
    ).toBeVisible()
    expect(analyticsQueryRequested).toBe(false)
  })

  test('Redirects unauthenticated analytics access to auth without loading analytics data', async ({
    page,
  }) => {
    const persistedOperations = JSON.parse(
      await readFile(
        new URL(
          '../../packages/graphql/src/public/client.json',
          import.meta.url
        ),
        'utf8'
      )
    ) as Record<string, string>
    const persistedNames: Record<string, string> = {}
    for (const [name, hash] of Object.entries(persistedOperations)) {
      persistedNames[hash] = name
    }

    let activityAnalyticsRequests = 0
    page.on('request', (request) => {
      const operationName = getGraphqlOperationName(request)
      const requestUrl = new URL(request.url())
      if (!requestUrl.pathname.endsWith('/api/graphql')) return

      const postData = request.postData()
      const serializedExtensions = requestUrl.searchParams.get('extensions')
      const extensions = postData
        ? (
            JSON.parse(postData) as {
              extensions?: { persistedQuery?: { sha256Hash?: string } }
            }
          ).extensions
        : serializedExtensions
          ? (JSON.parse(serializedExtensions) as {
              persistedQuery?: { sha256Hash?: string }
            })
          : undefined
      const persistedHash = extensions?.persistedQuery?.sha256Hash
      const resolvedOperationName =
        operationName ??
        (persistedHash ? persistedNames[persistedHash] : undefined)

      if (resolvedOperationName === 'GetCourseActivityAnalytics') {
        activityAnalyticsRequests += 1
      }
    })

    await page.context().clearCookies()
    await mockGrowthBookLearningAnalytics(page, true)
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await page.goto(`${manageUrl}/analytics/${COURSE_ID_TEST}/activity`)

    const authUrl = process.env.URL_AUTH ?? URL_AUTH
    const expectedAuthUrl = new URL(authUrl)
    await expect
      .poll(() => {
        const url = new URL(page.url())
        return (
          url.origin === expectedAuthUrl.origin &&
          url.pathname === expectedAuthUrl.pathname
        )
      })
      .toBe(true)
    expect(activityAnalyticsRequests).toBe(0)
  })

  test('Allows direct analytics navigation while the release gate contains analytics data', async ({
    page,
    loginLecturer,
    request,
  }) => {
    const previousState = await backendLearningAnalyticsState(request)
    await mockGrowthBookLearningAnalytics(page, true)
    await loginLecturer()
    try {
      await backendLearningAnalyticsState(request, true)
      const analyticsResult = await waitForContainedAnalyticsRead(page)
      expect(analyticsResult.response.ok()).toBe(true)
      expect(analyticsResult.allowed).toBe(false)
      expect(analyticsResult.forbidden).toBe(false)

      await expect(
        page.getByTestId('learning-analytics-access-denied')
      ).not.toBeAttached()
    } finally {
      await backendLearningAnalyticsState(request, previousState)
    }
  })

  test('Keeps analytics data contained when the backend entitlement is false', async ({
    page,
    loginLecturer,
    request,
  }) => {
    await mockGrowthBookLearningAnalytics(page, true)
    await loginLecturer()
    const previousState = await backendLearningAnalyticsState(request)

    try {
      await backendLearningAnalyticsState(request, false)
      const analyticsResult = await waitForContainedAnalyticsRead(page)
      expect(analyticsResult.response.ok()).toBe(true)
      expect(analyticsResult.allowed).toBe(false)
      expect(analyticsResult.forbidden).toBe(false)
    } finally {
      await backendLearningAnalyticsState(request, previousState)
    }
  })

  test('Shows analytics unavailable when the feature flag profile cannot load', async ({
    page,
    loginLecturer,
  }) => {
    await loginLecturer()
    await expect(page.getByTestId('homepage')).toBeVisible()

    let releaseProfileFailure!: () => void
    const profileFailureReady = new Promise<void>((resolve) => {
      releaseProfileFailure = resolve
    })
    let profileFailureIntercepted = 0
    let activityAnalyticsRequests = 0
    await page.route('**/api/graphql*', async (route) => {
      const request = route.request()
      const operationName = getGraphqlOperationName(request)
      if (operationName === 'GetCourseActivityAnalytics') {
        activityAnalyticsRequests += 1
      }

      if (operationName === 'ManageFeatureFlagProfile') {
        profileFailureIntercepted += 1
        await profileFailureReady
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            errors: [{ message: 'Synthetic user profile failure' }],
          }),
        })
        return
      }

      await route.continue()
    })

    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    try {
      await page.goto(`${manageUrl}/analytics/${COURSE_ID_TEST}/activity`)
      await expect.poll(() => profileFailureIntercepted).toBeGreaterThan(0)
      await expect(page.getByRole('status')).toBeVisible()
      expect(activityAnalyticsRequests).toBe(0)
    } finally {
      releaseProfileFailure()
    }
    await expect(
      page.getByTestId('learning-analytics-access-denied')
    ).toBeVisible()
    expect(activityAnalyticsRequests).toBe(0)
  })
})

test.describe('Assessment course creation', () => {
  test('Hides the assessment option without the feature', async ({
    page,
    loginLecturer,
  }) => {
    await mockGrowthBookFeatureFlags(page, { assessmentCourses: false })
    await loginLecturer()
    await page.getByTestId('courses').click()
    await page.getByTestId('course-list-button-new-course').click()
    await expect(page.getByTestId('course-gamification')).toBeVisible()
    await expect(page.getByTestId('course-assessment')).not.toBeAttached()
  })

  test('Creates an invitation-only assessment course with the feature', async ({
    page,
    loginLecturer,
  }) => {
    const prisma = await getPrisma()
    const name = `Assessment course ${randomUUID()}`

    try {
      await mockGrowthBookFeatureFlags(page, { assessmentCourses: true })
      await loginLecturer()
      await page.getByTestId('courses').click()
      await page.getByTestId('course-list-button-new-course').click()
      await page.getByTestId('course-name').fill(name)
      await page.getByTestId('course-display-name').fill(name)
      await page.getByTestId('course-gamification').click()
      await page.getByTestId('course-assessment').click()
      await expect(page.getByTestId('course-assessment')).toHaveAttribute(
        'data-state',
        'checked'
      )
      await page.getByTestId('manipulate-course-submit').click()
      await page.waitForURL(/\/courses\/[0-9a-f-]{36}/)

      const course = await prisma.course.findFirstOrThrow({ where: { name } })
      expect(course).toMatchObject({
        isAssessmentEnabled: true,
        authType: 'SSO',
        pinCode: null,
      })
    } finally {
      await prisma.course.deleteMany({ where: { name } })
    }
  })
})

test.describe('Beta feature enrollment discovery', () => {
  test('Unknown membership keeps information visible without guessing enrollment', async ({
    page,
    loginLecturer,
  }) => {
    await mockGrowthBookFeatureFlags(page, { aiBeta: true })
    await mockBetaEnrollmentGraphQL(page, {
      membership: null,
      mayChange: false,
      signupAvailable: true,
    })
    await loginLecturer()
    await page.goto(`${process.env.URL_MANAGE ?? URL_MANAGE}/user/settings`)
    await expect(page.getByTestId('beta-enrollment-section')).toBeVisible()
    await expect(page.getByTestId('beta-enrollment-unavailable')).toBeVisible()
    await expect(page.getByTestId('beta-enrollment-switch')).not.toBeAttached()
  })

  test('First login explains chatbot beta features when preference editing is unavailable', async ({
    page,
    loginLecturer,
  }) => {
    await mockGrowthBookFeatureFlags(page)
    await mockBetaEnrollmentGraphQL(page, {
      membership: false,
      mayChange: false,
      signupAvailable: false,
    })
    const persisted = JSON.parse(
      await readFile(
        new URL(
          '../../packages/graphql/src/public/client.json',
          import.meta.url
        ),
        'utf8'
      )
    ) as Record<string, string>
    await page.route('**/api/graphql*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const body = request.postData() ? request.postDataJSON() : undefined
      const extensions =
        body?.extensions ??
        JSON.parse(url.searchParams.get('extensions') ?? '{}')
      const name = body?.operationName ?? url.searchParams.get('operationName')
      const hash = extensions?.persistedQuery?.sha256Hash
      const isProfileQuery = ['UserProfile', 'ManageUserProfile'].some(
        (profileName) =>
          name === profileName || (hash && hash === persisted[profileName])
      )
      if (!isProfileQuery) {
        await route.fallback()
        return
      }
      const response = await route.fetch()
      const json = await response.json()
      expect(json.data?.userProfile).toBeTruthy()
      json.data.userProfile.firstLogin = true
      await route.fulfill({ response, json })
    })
    await loginLecturer()
    await expect(page.getByTestId('first-login-beta-enrollment')).toBeVisible()
    await expect(page.getByTestId('beta-enrollment-switch')).not.toBeAttached()
  })

  test('Eligible Catalyst users reach enrollment through settings', async ({
    page,
    loginLecturer,
  }) => {
    await mockGrowthBookFeatureFlags(page)
    await mockBetaEnrollmentGraphQL(page, {
      membership: false,
      mayChange: true,
      signupAvailable: true,
    })
    await loginLecturer()

    await page.getByTestId('user-menu').click()
    await expect(page.getByTestId('menu-beta-features')).not.toBeAttached()
    await page.getByTestId('menu-user-settings').click()

    await expect(page).toHaveURL(/\/user\/settings$/)
    await expect(page.getByTestId('beta-enrollment-section')).toBeVisible()
    await expect(page.getByTestId('beta-enrollment-switch')).not.toBeChecked()
  })

  test('Unavailable preference editing keeps beta discovery visible without an opt-in control', async ({
    page,
    loginLecturer,
  }) => {
    await mockGrowthBookFeatureFlags(page)
    await mockBetaEnrollmentGraphQL(page, {
      membership: false,
      mayChange: false,
      signupAvailable: false,
    })
    await loginLecturer()

    await page.getByTestId('user-menu').click()
    await expect(page.getByTestId('menu-user-settings')).toBeVisible()
    await page.goto(`${process.env.URL_MANAGE ?? URL_MANAGE}/user/settings`)
    await expect(page.getByTestId('beta-enrollment-section')).toBeVisible()
    await expect(page.getByTestId('beta-enrollment-switch')).not.toBeAttached()
    await expect(page.getByTestId('beta-enrollment-unavailable')).toBeVisible()
  })

  test('Existing members can opt out after eligibility changes', async ({
    page,
    loginLecturer,
  }) => {
    let requestedMembership: boolean | undefined
    await mockGrowthBookFeatureFlags(page, { aiBeta: true })
    await mockBetaEnrollmentGraphQL(page, {
      membership: true,
      mayChange: true,
      onSet: (enabled) => {
        requestedMembership = enabled
      },
      signupAvailable: false,
    })
    await loginLecturer()

    await page.getByTestId('user-menu').click()
    await expect(page.getByTestId('menu-user-settings')).toBeVisible()
    await page.goto(`${process.env.URL_MANAGE ?? URL_MANAGE}/user/settings`)
    const enrollmentSwitch = page.getByTestId('beta-enrollment-switch')
    await expect(enrollmentSwitch).toBeChecked()
    await enrollmentSwitch.click()

    await expect.poll(() => requestedMembership).toBe(false)
    await expect(page.getByTestId('beta-enrollment-section')).toBeVisible()
    await expect(enrollmentSwitch).not.toBeAttached()
  })

  test('Enrollment reports pending and feature-refresh failure states', async ({
    page,
    loginLecturer,
  }) => {
    let releaseSetResponse!: () => void
    const setResponseGate = new Promise<void>((resolve) => {
      releaseSetResponse = resolve
    })
    await mockGrowthBookFeatureFlags(page)
    await mockBetaEnrollmentGraphQL(page, {
      beforeSetResponse: () => setResponseGate,
      failPreferenceRefresh: true,
      membership: false,
      mayChange: true,
      signupAvailable: true,
    })
    await loginLecturer()
    await page.goto(`${process.env.URL_MANAGE ?? URL_MANAGE}/user/settings`)

    await page.getByTestId('beta-enrollment-switch').click()
    await expect(page.getByTestId('beta-enrollment-pending')).toBeVisible()
    releaseSetResponse()

    await expect(
      page.getByTestId('beta-enrollment-refresh-failure')
    ).toBeVisible()
  })

  test('Non-Catalyst users can discover beta features but cannot enroll', async ({
    page,
    loginFreeUser,
  }) => {
    await mockGrowthBookFeatureFlags(page)
    await mockBetaEnrollmentGraphQL(page, {
      membership: null,
      mayChange: false,
      signupAvailable: true,
    })
    await loginFreeUser()

    await page.getByTestId('user-menu').click()
    await expect(page.getByTestId('menu-user-settings')).toBeVisible()
    await page.goto(`${process.env.URL_MANAGE ?? URL_MANAGE}/user/settings`)
    await expect(page.getByTestId('beta-enrollment-section')).toBeVisible()
    await expect(page.getByTestId('beta-enrollment-switch')).not.toBeAttached()
    await expect(page.getByTestId('beta-enrollment-unavailable')).toBeVisible()
  })

  test('Weaker login scopes can discover beta features but cannot enroll', async ({
    page,
    loginFactory,
  }) => {
    await mockGrowthBookFeatureFlags(page)
    await mockBetaEnrollmentGraphQL(page, {
      membership: null,
      mayChange: false,
      signupAvailable: true,
    })
    await loginFactory({
      email: LECTURER_EMAIL,
      sub: USER_ID_TEST,
      role: 'ADMIN',
      scope: 'EDUID',
      catalystInstitutional: true,
      catalystIndividual: true,
    })

    await page.getByTestId('user-menu').click()
    await expect(page.getByTestId('menu-user-settings')).toBeVisible()
    await page.goto(`${process.env.URL_MANAGE ?? URL_MANAGE}/user/settings`)
    await expect(page.getByTestId('beta-enrollment-section')).toBeVisible()
    await expect(page.getByTestId('beta-enrollment-switch')).not.toBeAttached()
    await expect(page.getByTestId('beta-enrollment-unavailable')).toBeVisible()
  })
})
