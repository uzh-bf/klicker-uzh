import { createHmac, randomUUID } from 'node:crypto'
import { PublicationStatus, UserRole } from '@klicker-uzh/prisma/client'
import { expect, type Page, type Route, test } from '@playwright/test'
import { acknowledgedParticipantDataUse, getPrisma } from '../global-setup.js'

// Host-side Playwright cannot resolve the workspace util package, so sign the
// synthetic handoffs directly with the shared HS256 secret.
function signJwt(payload: Record<string, unknown>, expiresIn: string = '5m') {
  const seconds = Math.floor(Date.now() / 1000)
  const expiry = expiresIn === '-1h' ? seconds - 3600 : seconds + 300
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const header = encode({ alg: 'HS256', typ: 'JWT' })
  const body = encode({ ...payload, iat: seconds, exp: expiry })
  const signature = createHmac('sha256', process.env.APP_SECRET!)
    .update(`${header}.${body}`)
    .digest('base64url')
  return `${header}.${body}.${signature}`
}

test.describe('LTI course enrollment', () => {
  const ownerId = randomUUID()
  const courseIds: string[] = []
  const participantIds: string[] = []
  // PINs must satisfy the 9-digit join-form validation (### ### ###).
  let pinSequence = 100000000
  let courseId: string
  let subject: string
  let email: string
  let participantId: string

  test.beforeAll(async () => {
    const prisma = await getPrisma()
    await prisma.user.create({
      data: {
        id: ownerId,
        shortname: ownerId,
        email: `${ownerId}@example.com`,
      },
    })
  })

  test.beforeEach(async () => {
    const prisma = await getPrisma()
    courseId = randomUUID()
    subject = randomUUID()
    participantId = randomUUID()
    email = `${participantId}@example.com`
    courseIds.push(courseId)
    participantIds.push(participantId)
    await prisma.course.create({
      data: {
        id: courseId,
        ownerId,
        name: 'Synthetic LTI enrollment',
        displayName: 'LTI enrollment',
        pinCode: pinSequence++,
        startDate: new Date(Date.now() - 86400000),
        endDate: new Date(Date.now() + 86400000),
        groupDeadlineDate: new Date(Date.now() + 86400000),
      },
    })
    await prisma.participant.create({
      data: {
        ...acknowledgedParticipantDataUse,
        id: participantId,
        username: participantId,
        email,
        password: 'unused-synthetic-password',
        accounts: { create: { ssoId: subject, ssoType: 'LTI1.3' } },
      },
    })
  })

  test.afterAll(async () => {
    const prisma = await getPrisma()
    await prisma.liveQuiz.deleteMany({ where: { courseId: { in: courseIds } } })
    await prisma.course.deleteMany({ where: { id: { in: courseIds } } })
    await prisma.participant.deleteMany({
      where: { id: { in: participantIds } },
    })
    await prisma.user.deleteMany({ where: { id: ownerId } })
  })

  async function token(expiresIn = '5m') {
    return signJwt({ sub: subject, email, scope: 'LTI1.3' }, expiresIn)
  }

  // Keep the real launch response so Chromium retains its network address
  // space. Clear its cookie before Next.js hydrates and starts navigation.
  async function openWithoutLaunchCookie(page: Page, url: string) {
    const scripts = '**/_next/static/**'
    let resume!: () => void
    const cleared = new Promise<void>((resolve) => {
      resume = resolve
    })
    const waitForCookieRemoval = async (route: Route) => {
      await cleared
      await route.continue()
    }
    await page.route(scripts, waitForCookieRemoval)
    try {
      await page.goto(url, { waitUntil: 'commit' })
      await page.context().clearCookies({ name: 'participant_token' })
    } finally {
      resume()
      await page.unroute(scripts, waitForCookieRemoval)
    }
  }

  async function assertMembership() {
    const prisma = await getPrisma()
    await expect
      .poll(() =>
        prisma.participation.count({ where: { courseId, participantId } })
      )
      .toBe(1)
    expect(
      await prisma.participation.findUnique({
        where: { courseId_participantId: { courseId, participantId } },
      })
    ).toMatchObject({ isActive: false })
    expect(
      await prisma.leaderboardEntry.count({
        where: { courseId, participantId },
      })
    ).toBe(0)
  }

  for (const suffix of [
    '',
    '/docs',
    '/createAccount',
    '/liveQuizzes',
    '/microLearnings',
    '/practiceQuizzes',
  ]) {
    test(`query handoff enrolls through ${suffix || 'course overview'}`, async ({
      page,
    }) => {
      const jwt = await token()
      await page.goto(
        `/course/${courseId}${suffix}?jwt=${encodeURIComponent(jwt)}`
      )
      await assertMembership()
      await page.reload()
      await assertMembership()
    })
  }

  for (const activity of [
    'liveQuizzes',
    'microLearnings',
    'practiceQuizzes',
  ] as const) {
    for (const count of [0, 1, 2]) {
      test(`${activity} enrolls with ${count} published activities`, async ({
        page,
      }) => {
        const prisma = await getPrisma()
        const singleActivityId = randomUUID()
        const redirects = count === 1 && activity !== 'practiceQuizzes'
        for (let i = 0; i < count; i++) {
          const data = {
            id: count === 1 ? singleActivityId : randomUUID(),
            ownerId,
            courseId,
            name: `Synthetic activity ${i}`,
            displayName: `Activity ${i}`,
            status: PublicationStatus.PUBLISHED,
          }
          if (activity === 'liveQuizzes') await prisma.liveQuiz.create({ data })
          if (activity === 'practiceQuizzes')
            await prisma.practiceQuiz.create({ data })
          if (activity === 'microLearnings')
            await prisma.microLearning.create({
              data: {
                ...data,
                scheduledStartAt: new Date(Date.now() - 86400000),
                scheduledEndAt: new Date(Date.now() + 86400000),
              },
            })
        }
        const launchUrl = `/course/${courseId}/${activity}/overview?jwt=${encodeURIComponent(await token())}`
        if (redirects) await openWithoutLaunchCookie(page, launchUrl)
        else await page.goto(launchUrl)
        await assertMembership()
        if (redirects) {
          const destination =
            activity === 'liveQuizzes'
              ? `/session/${singleActivityId}`
              : `/course/${courseId}/microLearnings/${singleActivityId}`
          await expect(page).toHaveURL(new RegExp(`${destination}$`))
          await page.getByTestId('header-avatar').click()
          await expect(page.getByTestId('header-logged-in-as')).toContainText(
            participantId
          )
        }

        await expect
          .poll(() =>
            page.evaluate(() => {
              const value = sessionStorage.getItem('participant_token')
              return value
                ? JSON.parse(
                    atob(
                      value.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')
                    )
                  ).sub
                : null
            })
          )
          .toBe(participantId)
      })
    }
  }

  for (const route of [
    'practiceQuizzes',
    'quiz',
    'microlearning',
    'liveQuizzes',
  ] as const) {
    test(`direct ${route} launch enrolls the linked account`, async ({
      page,
    }) => {
      const prisma = await getPrisma()
      const data = {
        ownerId,
        courseId,
        name: 'Synthetic direct activity',
        displayName: 'Direct activity',
        status: PublicationStatus.PUBLISHED,
      }
      const activity =
        route === 'liveQuizzes'
          ? await prisma.liveQuiz.create({ data })
          : route === 'quiz' || route === 'practiceQuizzes'
            ? await prisma.practiceQuiz.create({ data })
            : await prisma.microLearning.create({
                data: {
                  ...data,
                  scheduledStartAt: new Date(Date.now() - 86400000),
                  scheduledEndAt: new Date(Date.now() + 86400000),
                },
              })
      await page.goto(
        `/course/${courseId}/${route}/${activity.id}?jwt=${encodeURIComponent(await token())}`
      )
      await assertMembership()
    })
  }

  for (const existing of ['none', 'same', 'other'] as const) {
    test(`cookie handoff takes precedence over ${existing} participant session`, async ({
      page,
      context,
      baseURL,
    }) => {
      const prisma = await getPrisma()
      const otherId = randomUUID()
      if (existing === 'other') {
        participantIds.push(otherId)
        await prisma.participant.create({
          data: {
            ...acknowledgedParticipantDataUse,
            id: otherId,
            username: otherId,
            password: 'unused-synthetic-password',
          },
        })
      }
      if (existing !== 'none') {
        const oldToken = await signJwt(
          {
            sub: existing === 'same' ? participantId : otherId,
            role: UserRole.PARTICIPANT,
          },
          '5m'
        )
        await context.addCookies([
          { name: 'participant_token', value: oldToken, url: baseURL! },
        ])
        await page.addInitScript((value) => {
          if (!sessionStorage.getItem('synthetic-session-initialized')) {
            sessionStorage.setItem('participant_token', value)
            sessionStorage.setItem('synthetic-session-initialized', 'true')
          }
        }, oldToken)
      }
      await context.addCookies([
        { name: 'lti-token', value: await token(), url: baseURL! },
      ])
      const launch = await page.goto(`/course/${courseId}/docs`)
      const html = await launch!.text()
      const nextData = html.match(
        /<script[^>]*id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s
      )
      expect(nextData).toBeTruthy()
      const pageProps = JSON.parse(nextData![1]!).props.pageProps
      expect(pageProps.cookiesAvailable).toBe(true)
      expect(Boolean(pageProps.participantToken)).toBe(false)
      await expect(page).toHaveURL(/\/docs$/)
      await assertMembership()
      expect(
        await page.evaluate(() => sessionStorage.getItem('participant_token'))
      ).toBeNull()
      expect(
        await prisma.participation.count({
          where: { courseId, participantId: otherId },
        })
      ).toBe(0)
      // The dev runtime sets COOKIE_DOMAIN=klicker.localhost, which does not
      // match the namespaced PWA host; assert that the server minted a session
      // for the LTI account rather than matching a specific cookie jar entry.
      const sessionSubjects = (await context.cookies())
        .filter((cookie) => cookie.name === 'participant_token')
        .map(
          (cookie) =>
            JSON.parse(
              Buffer.from(cookie.value.split('.')[1]!, 'base64url').toString()
            ).sub
        )
      expect(sessionSubjects).toContain(participantId)
    })
  }

  test('a linked account reaches its profile when the launch cookie is blocked', async ({
    page,
  }) => {
    await openWithoutLaunchCookie(
      page,
      `/course/${courseId}/createAccount?jwt=${encodeURIComponent(await token())}`
    )
    await expect(page).toHaveURL(/\/editProfile$/)
    await expect(page.getByTestId('update-account-username')).toHaveValue(
      participantId
    )
    expect(
      (await page.context().cookies()).some(
        ({ name }) => name === 'participant_token'
      )
    ).toBe(false)
    await assertMembership()
  })

  test('query handoff replaces a different stored participant session before a redirect', async ({
    page,
  }) => {
    const prisma = await getPrisma()
    const otherId = randomUUID()
    participantIds.push(otherId)
    await prisma.participant.create({
      data: {
        ...acknowledgedParticipantDataUse,
        id: otherId,
        username: otherId,
        password: 'unused-synthetic-password',
      },
    })
    const oldToken = await signJwt({ sub: otherId, role: UserRole.PARTICIPANT })
    await page.addInitScript((value) => {
      if (!sessionStorage.getItem('participant_token'))
        sessionStorage.setItem('participant_token', value)
    }, oldToken)
    await page.goto(
      `/course/${courseId}/docs?jwt=${encodeURIComponent(await token())}`
    )
    await expect(page).toHaveURL(/\/docs$/)
    await assertMembership()
    expect(
      await prisma.participation.count({
        where: { courseId, participantId: otherId },
      })
    ).toBe(0)
    expect(
      await page.evaluate(() => {
        const value = sessionStorage.getItem('participant_token')!
        return JSON.parse(
          atob(value.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))
        ).sub
      })
    ).toBe(participantId)
  })

  test('PIN join link enrolls a newly created account after login', async ({
    page,
  }) => {
    const coursePin = pinSequence - 1
    const username = `join-${randomUUID().slice(0, 8)}`
    await page.goto(`/de/course/${courseId}/join?pin=${coursePin}`)
    await page
      .locator('input[name="email"]')
      .fill(`${randomUUID()}@example.com`)
    await page
      .locator('[data-cy="username-field-account-creation"]')
      .fill(username)
    await page.locator('input[name="password"]').fill('synthetic-password')
    await page
      .locator('input[name="passwordRepetition"]')
      .fill('synthetic-password')
    await page.locator('[data-cy="learning-analytics-consent-no"]').click()
    await page.locator('[data-cy="tos-checkbox"]').click()
    await page.locator('[data-cy="create-profile-button"]').click()
    await page.waitForURL(/\/login/)

    await page.locator('input[name="usernameOrEmail"]').fill(username)
    await page.locator('input[name="password"]').fill('synthetic-password')
    await page.locator('[data-cy="submit-login"]').click()

    // Back on the join page, the prefilled PIN form completes the
    // enrollment that account creation alone no longer performs.
    await page.waitForURL(
      new RegExp(`/de/course/${courseId}/join\\?pin=${coursePin}`)
    )
    await expect(page.locator('[data-cy="join-course"]')).toBeEnabled()
    await page.locator('[data-cy="join-course"]').click()
    const prisma = await getPrisma()
    const account = await prisma.participant.findUniqueOrThrow({
      where: { username },
    })
    participantIds.push(account.id)
    await expect
      .poll(() =>
        prisma.participation.count({
          where: { courseId, participantId: account.id },
        })
      )
      .toBe(1)
  })

  test('ordinary participant navigation does not enroll', async ({
    page,
    context,
    baseURL,
  }) => {
    const session = await signJwt({
      sub: participantId,
      role: UserRole.PARTICIPANT,
    })
    await context.addCookies([
      { name: 'participant_token', value: session, url: baseURL! },
    ])
    await page.goto(`/course/${courseId}/liveQuizzes/overview`)
    const prisma = await getPrisma()
    expect(
      await prisma.participation.count({ where: { courseId, participantId } })
    ).toBe(0)
  })

  for (const invalid of ['malformed', 'expired'] as const) {
    test(`${invalid} handoff creates no membership`, async ({ page }) => {
      const jwt = invalid === 'expired' ? await token('-1h') : 'invalid'
      await page.goto(
        `/course/${courseId}/liveQuizzes/overview?jwt=${encodeURIComponent(jwt)}`
      )
      const prisma = await getPrisma()
      expect(
        await prisma.participation.count({ where: { courseId, participantId } })
      ).toBe(0)
    })
  }

  test('raw query token does not replace an established session', async ({
    page,
  }) => {
    const prisma = await getPrisma()
    const otherId = randomUUID()
    participantIds.push(otherId)
    await prisma.participant.create({
      data: {
        ...acknowledgedParticipantDataUse,
        id: otherId,
        username: otherId,
        password: 'unused-synthetic-password',
      },
    })
    const sessionA = await signJwt({
      sub: participantId,
      role: UserRole.PARTICIPANT,
    })
    await page.addInitScript((value) => {
      sessionStorage.setItem('participant_token', value)
    }, sessionA)

    // An induced link carrying B's raw relay token must not substitute A.
    const relayTokenB = await signJwt({
      sub: otherId,
      role: UserRole.PARTICIPANT,
    })
    await page.goto(
      `/course/${courseId}/docs?participantToken=${encodeURIComponent(relayTokenB)}`
    )
    await expect(page).toHaveURL(/\/docs$/)
    expect(
      await page.evaluate(() => {
        const value = sessionStorage.getItem('participant_token')!
        return JSON.parse(
          atob(value.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))
        ).sub
      })
    ).toBe(participantId)
    expect(
      await prisma.participation.count({
        where: { courseId, participantId: otherId },
      })
    ).toBe(0)
  })

  test('malformed raw query token does not break an established session', async ({
    page,
  }) => {
    const sessionA = await signJwt({
      sub: participantId,
      role: UserRole.PARTICIPANT,
    })
    await page.addInitScript((value) => {
      sessionStorage.setItem('participant_token', value)
    }, sessionA)

    await page.goto(`/course/${courseId}/docs?participantToken=garbage`)
    await expect(page).toHaveURL(/\/docs$/)
    expect(
      await page.evaluate(() => {
        const value = sessionStorage.getItem('participant_token')!
        return JSON.parse(
          atob(value.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))
        ).sub
      })
    ).toBe(participantId)
  })

  test('PIN-less join signup returns to the join page without enrolling', async ({
    page,
  }) => {
    const username = `join-${randomUUID().slice(0, 8)}`
    await page.goto(`/course/${courseId}/join`)
    await page
      .locator('input[name="email"]')
      .fill(`${randomUUID()}@example.com`)
    await page
      .locator('[data-cy="username-field-account-creation"]')
      .fill(username)
    await page.locator('input[name="password"]').fill('synthetic-password')
    await page
      .locator('input[name="passwordRepetition"]')
      .fill('synthetic-password')
    await page.locator('[data-cy="learning-analytics-consent-no"]').click()
    await page.locator('[data-cy="tos-checkbox"]').click()
    await page.locator('[data-cy="create-profile-button"]').click()
    await page.waitForURL(/\/login/)

    await page.locator('input[name="usernameOrEmail"]').fill(username)
    await page.locator('input[name="password"]').fill('synthetic-password')
    await page.locator('[data-cy="submit-login"]').click()

    // The course context survives the login detour even without a PIN;
    // returning to the join page must not itself create membership.
    await page.waitForURL(new RegExp(`/course/${courseId}/join$`))
    const prisma = await getPrisma()
    const account = await prisma.participant.findUniqueOrThrow({
      where: { username },
    })
    participantIds.push(account.id)
    expect(
      await prisma.participation.count({
        where: { courseId, participantId: account.id },
      })
    ).toBe(0)
  })

  for (const redirectTo of [
    'https://evil.example/phish',
    '/\t/evil.example/phish',
    '//evil.example/phish',
  ]) {
    test(`magic-link login rejects external return target ${JSON.stringify(redirectTo)}`, async ({
      page,
    }) => {
      await page.route('https://evil.example/**', (route) => route.abort())
      const otp = signJwt({
        sub: participantId,
        role: UserRole.PARTICIPANT,
        scope: 'OTP',
      })
      await page.goto(
        `/magicLogin?token=${encodeURIComponent(otp)}&redirect_to=${encodeURIComponent(redirectTo)}`
      )
      const origin = new URL(page.url()).origin
      await expect(page).toHaveURL(`${origin}/`)
    })
  }

  test('magic-link login preserves the join intent and completes enrollment', async ({
    page,
  }) => {
    const coursePin = pinSequence - 1
    const username = `magic-${randomUUID().slice(0, 8)}`
    await page.goto(`/course/${courseId}/join?pin=${coursePin}`)
    await page
      .locator('input[name="email"]')
      .fill(`${randomUUID()}@example.com`)
    await page
      .locator('[data-cy="username-field-account-creation"]')
      .fill(username)
    await page.locator('input[name="password"]').fill('synthetic-password')
    await page
      .locator('input[name="passwordRepetition"]')
      .fill('synthetic-password')
    await page.locator('[data-cy="learning-analytics-consent-no"]').click()
    await page.locator('[data-cy="tos-checkbox"]').click()
    await page.locator('[data-cy="create-profile-button"]').click()
    await page.waitForURL(/\/login/)

    // Emulate the emailed magic link: a synthetic OTP-scoped token carrying
    // the join return target instead of reading a real mailbox.
    const prisma = await getPrisma()
    const account = await prisma.participant.findUniqueOrThrow({
      where: { username },
    })
    participantIds.push(account.id)
    const otp = signJwt({
      sub: account.id,
      role: UserRole.PARTICIPANT,
      scope: 'OTP',
    })
    await page.goto(
      `/magicLogin?token=${encodeURIComponent(otp)}&redirect_to=${encodeURIComponent(`/course/${courseId}/join?pin=${coursePin}`)}`
    )

    await page.waitForURL(
      new RegExp(`/course/${courseId}/join\\?pin=${coursePin}`)
    )
    await expect(page.locator('[data-cy="join-course"]')).toBeEnabled()
    await page.locator('[data-cy="join-course"]').click()
    await expect
      .poll(() =>
        prisma.participation.count({
          where: { courseId, participantId: account.id },
        })
      )
      .toBe(1)
  })
})
