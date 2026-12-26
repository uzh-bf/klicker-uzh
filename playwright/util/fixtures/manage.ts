// ---------------------------------------------------------------------------
// Helper: validates feature availability across GrowthBook and preview flags
// Mirrors the validateFeatureAvailability() function in the Cypress spec.
// Not.toBeAttached() mirrors cy.should('not.exist') — elements absent from DOM.

import {
  ElementInstanceType,
  ElementStackType,
  ElementType,
  PublicationStatus,
} from '@klicker-uzh/prisma/client'
import { expect, type Locator, type Page, type Request } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { getPrisma } from '../../global-setup.js'
import { openActivityActionMenu, openCourseActionMenu } from '../actions.js'
import {
  LECTURER_ID,
  LECTURER_SHORTNAME,
  SEED,
  SEEDED_COURSE,
  URL_MANAGE,
} from '../constants.js'

export type ValidateFeatureAvailabilityOptions = {
  learningAnalytics: boolean
  privatePreview: boolean
}

const LEARNING_ANALYTICS_UNAVAILABLE =
  'Learning analytics are not available for your account yet.'

async function expectFlaggedControl(
  page: Page,
  locator: Locator,
  enabled: boolean,
  unavailableReason?: string
) {
  await expect(locator).toBeVisible()
  if (enabled) {
    await expect(locator).toBeEnabled()
  } else {
    await expect(locator).toBeDisabled()
    if (unavailableReason) {
      await locator.hover()
      await expect(page.getByRole('tooltip')).toContainText(unavailableReason)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('tooltip')).not.toBeVisible()
    }
  }
}

const growthbookApiHost =
  process.env.NEXT_PUBLIC_GROWTHBOOK_API_HOST ?? 'https://growthbook.test'
const growthbookClientKey =
  process.env.NEXT_PUBLIC_GROWTHBOOK_CLIENT_KEY ?? 'sdk-test'
const GROWTHBOOK_FEATURES_URL = `${growthbookApiHost.replace(/\/$/, '')}/api/features/${growthbookClientKey}*`

export type ManageAiCapabilityWireState =
  | 'ENABLED'
  | 'DISABLED'
  | 'TEMPORARILY_UNAVAILABLE'

function getGraphqlOperationName(request: Request) {
  const operationName = new URL(request.url()).searchParams.get('operationName')
  if (operationName) return operationName

  const postData = request.postData()
  if (!postData) return undefined

  try {
    return (JSON.parse(postData) as { operationName?: string }).operationName
  } catch {
    return undefined
  }
}

export async function mockManageAiCapability(
  page: Page,
  initialState: ManageAiCapabilityWireState
) {
  let state = initialState
  let requestCount = 0

  await page.route('**/api/graphql*', async (route) => {
    if (getGraphqlOperationName(route.request()) !== 'ManageAiCapability') {
      await route.fallback()
      return
    }

    requestCount++
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: { manageAiCapability: state } }),
    })
  })

  return {
    get requestCount() {
      return requestCount
    },
    setState(nextState: ManageAiCapabilityWireState) {
      state = nextState
    },
  }
}

export async function mockManageUserProfileUnavailable(page: Page) {
  let markFulfilled!: () => void
  const fulfilled = new Promise<void>((resolve) => {
    markFulfilled = resolve
  })
  await page.route('**/api/graphql*', async (route) => {
    if (
      getGraphqlOperationName(route.request()) !== 'ManageFeatureFlagProfile'
    ) {
      await route.fallback()
      return
    }

    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ errors: [{ message: 'Profile unavailable' }] }),
    })
    markFulfilled()
  })
  return { fulfilled }
}

// The lecturer's simple/advanced settings choice is a browser preference, so
// tests seed it before the page loads.
export async function setAiSettingsMode(
  page: Page,
  mode: 'simple' | 'advanced'
) {
  await page.addInitScript((value) => {
    localStorage.setItem('klicker-manage-ai-settings-mode', value)
  }, mode)
}

export async function mockGrowthBookFeatureFlags(
  page: Page,
  {
    aiBeta = false,
    assessmentCourses = false,
    questionGeneration = true,
    aiSettingsMode = 'advanced',
    responseExamples = false,
    failRefresh = false,
    learningAnalytics = true,
  }: {
    aiBeta?: boolean
    assessmentCourses?: boolean
    questionGeneration?: boolean
    aiSettingsMode?: 'simple' | 'advanced'
    responseExamples?: boolean
    failRefresh?: boolean
    learningAnalytics?: boolean
  } = {}
) {
  let requestCount = 0
  await setAiSettingsMode(page, aiSettingsMode)
  await page.unroute(GROWTHBOOK_FEATURES_URL)
  await page.route(GROWTHBOOK_FEATURES_URL, (route) => {
    requestCount += 1
    if (failRefresh && requestCount > 1) {
      return route.abort('failed')
    }

    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        features: {
          'ai-beta': { defaultValue: aiBeta },
          'assessment-courses': { defaultValue: assessmentCourses },
          'question-generation': { defaultValue: questionGeneration },
          'chatbot-response-examples': { defaultValue: responseExamples },
          'learning-analytics': { defaultValue: learningAnalytics },
        },
      }),
    })
  })
}

export async function mockGrowthBookLearningAnalytics(
  page: Page,
  enabled: boolean
) {
  await mockGrowthBookFeatureFlags(page, {
    aiBeta: true,
    learningAnalytics: enabled,
  })
}

// Opens a section of the chatbot setup page unless it is already open.
export async function openChatbotSection(
  page: Page,
  id: 'materials' | 'students' | 'modes' | 'model' | 'usage' | 'graph'
) {
  const toggle = page.getByTestId(`chatbot-section-${id}-toggle`)
  await expect(toggle).toBeVisible()
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click()
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
}

export async function mockBetaEnrollmentGraphQL(
  page: Page,
  {
    beforeSetResponse,
    failPreferenceRefresh = false,
    membership: initialMembership,
    mayChange: initialMayChange,
    onSet,
    signupAvailable,
  }: {
    beforeSetResponse?: () => Promise<void>
    failPreferenceRefresh?: boolean
    membership: boolean | null
    mayChange: boolean
    onSet?: (enabled: boolean) => void
    signupAvailable: boolean
  }
) {
  const persistedOperations = JSON.parse(
    await readFile(
      new URL(
        '../../../packages/graphql/src/public/client.json',
        import.meta.url
      ),
      'utf8'
    )
  ) as Record<string, string>
  const persistedNames = Object.fromEntries(
    Object.entries(persistedOperations).map(([name, hash]) => [hash, name])
  )
  let membership = initialMembership
  let mayChange = initialMayChange
  let preferenceWritten = false

  await page.route('**/api/graphql*', async (route) => {
    const request = route.request()
    const requestUrl = new URL(request.url())
    const body = request.postData()
      ? (request.postDataJSON() as {
          extensions?: { persistedQuery?: { sha256Hash?: string } }
          operationName?: string
          variables?: Record<string, unknown>
        })
      : undefined
    const extensions = body?.extensions
      ? body.extensions
      : requestUrl.searchParams.get('extensions')
        ? (JSON.parse(requestUrl.searchParams.get('extensions')!) as {
            persistedQuery?: { sha256Hash?: string }
          })
        : undefined
    const hash = extensions?.persistedQuery?.sha256Hash
    const operationName =
      body?.operationName ?? (hash ? persistedNames[hash] : undefined)

    if (
      operationName === 'ManageFeaturePreferences' &&
      preferenceWritten &&
      failPreferenceRefresh
    ) {
      await route.abort('failed')
      return
    }

    if (operationName === 'BetaEnrollment') {
      await route.fulfill({
        json: {
          data: {
            betaEnrollment: {
              __typename: 'BetaEnrollmentCapability',
              mayChange,
              membership,
              signupAvailable,
            },
          },
        },
      })
      return
    }

    if (operationName === 'SetBetaEnrollment') {
      const enabled = body?.variables?.enabled
      if (typeof enabled !== 'boolean') {
        await route.fulfill({
          json: { errors: [{ message: 'Missing enabled variable' }] },
        })
        return
      }

      onSet?.(enabled)
      await beforeSetResponse?.()
      membership = enabled
      preferenceWritten = true
      mayChange = enabled || signupAvailable
      await route.fulfill({
        json: {
          data: {
            setBetaEnrollment: {
              __typename: 'BetaEnrollmentCapability',
              mayChange,
              membership,
              signupAvailable,
            },
          },
        },
      })
      return
    }

    await route.fallback()
  })
}

export async function updateLecturerPrivatePreview(privatePreview: boolean) {
  const prisma = await getPrisma()
  await prisma.user.update({
    where: { shortname: LECTURER_SHORTNAME },
    data: { privatePreview },
  })
}

export async function prepareSeededAnalyticsActivities() {
  const prisma = await getPrisma()
  const microLearning = await prisma.microLearning.findFirstOrThrow({
    where: { name: SEED.microlearning },
    select: { id: true },
  })
  const practiceQuiz = await prisma.practiceQuiz.findFirstOrThrow({
    where: { name: SEED.practiceQuiz },
    select: { id: true },
  })

  await prisma.elementStack.deleteMany({
    where: { microLearningId: microLearning.id },
  })

  const element = await prisma.element.create({
    data: {
      name: 'Seed Analytics Content',
      content: 'Seed content for the asynchronous evaluation.',
      options: {},
      type: ElementType.CONTENT,
      ownerId: LECTURER_ID,
    },
  })
  const elementData = {
    id: `${element.id}-v${element.version}`,
    elementId: element.id,
    type: element.type,
    name: element.name,
    content: element.content,
    basePoints: element.basePoints,
    pointsMultiplier: element.pointsMultiplier,
  }
  const results = { total: 0 }

  await prisma.microLearning.update({
    where: { id: microLearning.id },
    data: {
      status: PublicationStatus.PUBLISHED,
      stacks: {
        create: {
          type: ElementStackType.MICROLEARNING,
          order: 0,
          elements: {
            create: {
              type: ElementInstanceType.MICROLEARNING,
              elementType: ElementType.CONTENT,
              order: 0,
              options: {},
              elementData,
              results,
              anonymousResults: results,
              elementId: element.id,
              ownerId: LECTURER_ID,
            },
          },
        },
      },
    },
  })

  await prisma.practiceQuiz.update({
    where: { id: practiceQuiz.id },
    data: { status: PublicationStatus.PUBLISHED },
  })
}

export async function updateLecturerAiAccess(enabled: boolean) {
  const prisma = await getPrisma()
  await prisma.user.update({
    where: { shortname: LECTURER_SHORTNAME },
    data: { aiFeaturesEnabled: enabled },
  })
}

export async function validateFeatureAvailabilityFixture(
  page: Page,
  options: ValidateFeatureAvailabilityOptions
) {
  // analytics nav item
  await expectFlaggedControl(
    page,
    page.getByTestId('analytics'),
    options.learningAnalytics,
    LEARNING_ANALYTICS_UNAVAILABLE
  )

  // course learning analytics link
  await page.getByTestId('courses').click()
  await page.getByTestId(`course-list-button-${SEEDED_COURSE}`).click()
  await openCourseActionMenu(page, 'course-learning-analytics-link')
  const courseLearningAnalytics = page.getByTestId(
    'course-learning-analytics-link'
  )
  await expectFlaggedControl(
    page,
    courseLearningAnalytics,
    options.learningAnalytics,
    LEARNING_ANALYTICS_UNAVAILABLE
  )
  await page.keyboard.press('Escape')

  // sharing buttons per activity type (private preview only)
  await page.getByTestId('courses').click()
  await page.getByTestId(`course-list-button-${SEEDED_COURSE}`).click()

  // Live quiz
  await page.getByTestId('tab-liveQuizzes').click()
  await openActivityActionMenu(
    page,
    'LIVE_QUIZ',
    SEED.liveQuiz,
    `view-activity-log-${SEED.liveQuiz}`
  )
  await expect(
    page.getByTestId(`view-activity-log-${SEED.liveQuiz}`)
  ).toBeVisible()
  if (options.privatePreview) {
    await expect(
      page.getByTestId(`share-live-quiz-${SEED.liveQuiz}`)
    ).toBeVisible()
  } else {
    await expect(
      page.getByTestId(`share-live-quiz-${SEED.liveQuiz}`)
    ).not.toBeAttached()
  }
  await page.keyboard.press('Escape')

  // Microlearning
  await page.getByTestId('tab-microLearnings').click()
  const microLearningAnalytics = `open-analytics-microlearning-${SEED.microlearning}`
  await openActivityActionMenu(
    page,
    'MICRO_LEARNING',
    SEED.microlearning,
    microLearningAnalytics
  )
  await expect(
    page.getByTestId(`view-activity-log-${SEED.microlearning}`)
  ).toBeVisible()
  await expectFlaggedControl(
    page,
    page.getByTestId(microLearningAnalytics),
    options.learningAnalytics,
    LEARNING_ANALYTICS_UNAVAILABLE
  )
  if (options.privatePreview) {
    await expect(
      page.getByTestId(`share-microlearning-${SEED.microlearning}`)
    ).toBeVisible()
  } else {
    await expect(
      page.getByTestId(`share-microlearning-${SEED.microlearning}`)
    ).not.toBeAttached()
  }
  await page.keyboard.press('Escape')

  // Practice quiz
  await page.getByTestId('tab-practiceQuizzes').click()
  const practiceQuizAnalytics = `open-analytics-practice-quiz-${SEED.practiceQuiz}`
  await openActivityActionMenu(
    page,
    'PRACTICE_QUIZ',
    SEED.practiceQuiz,
    practiceQuizAnalytics
  )
  await expect(
    page.getByTestId(`view-activity-log-${SEED.practiceQuiz}`)
  ).toBeVisible()
  await expectFlaggedControl(
    page,
    page.getByTestId(practiceQuizAnalytics),
    options.learningAnalytics,
    LEARNING_ANALYTICS_UNAVAILABLE
  )
  if (options.privatePreview) {
    await expect(
      page.getByTestId(`share-practice-quiz-${SEED.practiceQuiz}`)
    ).toBeVisible()
  } else {
    await expect(
      page.getByTestId(`share-practice-quiz-${SEED.practiceQuiz}`)
    ).not.toBeAttached()
  }
  await page.keyboard.press('Escape')

  // Group activity
  await page.getByTestId('tab-groupActivities').click()
  await openActivityActionMenu(
    page,
    'GROUP_ACTIVITY',
    SEED.groupActivity,
    `view-activity-log-${SEED.groupActivity}`
  )
  await expect(
    page.getByTestId(`view-activity-log-${SEED.groupActivity}`)
  ).toBeVisible()
  if (options.privatePreview) {
    await expect(
      page.getByTestId(`share-group-activity-${SEED.groupActivity}`)
    ).toBeVisible()
  } else {
    await expect(
      page.getByTestId(`share-group-activity-${SEED.groupActivity}`)
    ).not.toBeAttached()
  }
  await page.keyboard.press('Escape')

  // Direct asynchronous evaluation routes remain reachable. The flag controls
  // only the analytics affordance rendered by the shared evaluation header.
  const prisma = await getPrisma()
  const microLearning = await prisma.microLearning.findFirstOrThrow({
    where: { name: SEED.microlearning },
    select: { id: true },
  })
  const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
  await page.goto(`${manageUrl}/microLearning/${microLearning.id}/evaluation`)
  await expectFlaggedControl(
    page,
    page.getByTestId('quiz-analytics'),
    options.learningAnalytics,
    LEARNING_ANALYTICS_UNAVAILABLE
  )
}

// ---------------------------------------------------------------------------
// UI fixture: create a live quiz through the wizard in the Manage app
// ---------------------------------------------------------------------------

export type CreateLiveQuizOptions = {
  name: string
  displayName: string
  questionTitle: string
}

export async function createLiveQuizFixture(
  page: Page,
  options: CreateLiveQuizOptions
) {
  await page.getByTestId('create-live-quiz').click()

  // Step 1: Name
  await page.getByTestId('insert-live-quiz-name').fill(options.name)
  await page.getByTestId('next-or-submit').click()

  // Step 2: Display name
  await page.getByTestId('insert-live-display-name').fill(options.displayName)
  await page.getByTestId('next-or-submit').click()

  // Step 3: Settings — skip
  await page.getByTestId('next-or-submit').click()

  // Step 4: Add the question to block 1
  await page.getByTestId('elements-search-input').fill(options.questionTitle)
  await page
    .getByTestId(`element-item-${options.questionTitle}`)
    .dragTo(page.getByTestId('drop-elements-block-0'))
  await page.getByTestId('next-or-submit').click()

  // Confirm creation
  await page.getByTestId('open-activity-overview').click()
  await expect(
    page.getByTestId(`activity-LIVE_QUIZ-${options.name}`)
  ).toBeVisible()
}

// helper functions

export async function createLiveQuiz({
  name,
  displayName,
  description,
  courseId,
  ownerId,
  elementNames,
}: {
  name: string
  displayName: string
  description?: string
  courseId?: string
  ownerId: string
  elementNames: string[]
}) {
  const prisma = await getPrisma()
  const { ElementInstanceType, PermissionLevel: PL } = await import(
    '@klicker-uzh/prisma/client'
  )

  try {
    // Resolve element IDs by name
    const elements: Array<{
      id: number
      name: string
      type: ElementType
      content: unknown
      explanation: unknown
      options: unknown
      basePoints: boolean
      pointsMultiplier: number
    }> = await prisma.element.findMany({
      where: { name: { in: elementNames }, ownerId },
      select: {
        id: true,
        name: true,
        type: true,
        content: true,
        explanation: true,
        options: true,
        basePoints: true,
        pointsMultiplier: true,
      },
    })

    const liveQuiz = await prisma.liveQuiz.create({
      data: {
        name,
        displayName,
        description,
        courseId: courseId ?? null,
        ownerId,
        blocks: {
          create: [
            {
              order: 0,
              elements: {
                create: elements.map((el, ix) => ({
                  order: ix,
                  type: ElementInstanceType.LIVE_QUIZ,
                  elementType: el.type,
                  elementData: {
                    id: el.id,
                    name: el.name,
                    type: el.type,
                    content: el.content,
                    explanation: el.explanation,
                    options: el.options,
                    basePoints: el.basePoints,
                    pointsMultiplier: el.pointsMultiplier,
                  },
                  options: {
                    basePoints: el.basePoints,
                    pointsMultiplier: el.pointsMultiplier,
                  },
                  results: {},
                  anonymousResults: {},
                  element: { connect: { id: el.id } },
                  owner: { connect: { id: ownerId } },
                })),
              },
            },
          ],
        },
      },
    })

    await prisma.derivedPermission.upsert({
      where: {
        liveQuizId_userId: { liveQuizId: liveQuiz.id, userId: ownerId },
      },
      create: {
        permissionLevel: PL.OWNER,
        liveQuiz: { connect: { id: liveQuiz.id } },
        user: { connect: { id: ownerId } },
      },
      update: { permissionLevel: PL.OWNER },
    })

    return liveQuiz.id
  } catch (error) {
    throw error
  }
}

export async function publishLiveQuiz(id: string) {
  const prisma = await getPrisma()
  await prisma.liveQuiz.update({
    where: { id },
    data: { status: 'PUBLISHED' },
  })
}

export async function deleteLiveQuiz(id: string) {
  const prisma = await getPrisma()
  await prisma.liveQuiz.delete({ where: { id } })
}

export async function removeSoftDeletedLiveQuiz({
  lqName,
}: {
  lqName: string
}) {
  const prisma = await getPrisma()
  try {
    const result = await prisma.liveQuiz.deleteMany({
      where: { name: lqName, isDeleted: true },
    })
    if (!result) return false
    return true
  } catch (error) {
    throw error
  }
}
