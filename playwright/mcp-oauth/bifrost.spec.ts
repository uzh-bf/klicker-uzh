import { prisma } from '@klicker-uzh/prisma'
import { expect, type Page, test } from '@playwright/test'
import { disconnectApp } from '../../packages/graphql/src/services/connectedApps.js'
import { startBifrost } from './bifrost.js'
import {
  BIFROST_CLIENT_ID,
  BIFROST_ORIGIN,
  type Lecturer,
  LECTURER_A,
  LECTURER_B,
} from './environment.js'
import { authorizeInBrowser } from './flow.js'

const binary = process.env.MCP_OAUTH_E2E_BIFROST
const COURSE_LIST = 'klicker_lecturer_course_list'

function grantedClients(lecturer: Lecturer) {
  return prisma.oAuthServerRecord.count({
    where: {
      model: 'RefreshToken',
      payload: { path: ['clientId'], equals: BIFROST_CLIENT_ID },
      userId: lecturer.userId,
    },
  })
}

test('two lecturers use one Bifrost gateway, each with their own access', async ({
  browser,
}) => {
  test.skip(!binary && !process.env.CI, 'MCP_OAUTH_E2E_BIFROST is not set')
  if (!binary) throw new Error('MCP_OAUTH_E2E_BIFROST must be set in CI')
  test.setTimeout(120_000)

  const bifrost = await startBifrost(binary)
  try {
    const pages = {
      a: await (await browser.newContext()).newPage(),
      b: await (await browser.newContext()).newPage(),
    }
    const signIn = async (page: Page, url: URL, lecturer: Lecturer) => {
      const received = page.context().waitForEvent('response', {
        predicate: (response) =>
          response.url().startsWith(`${BIFROST_ORIGIN}/api/oauth/callback`),
      })
      await authorizeInBrowser(page, url, lecturer)
      // Bifrost redeems the code before it answers its callback.
      expect((await received).status()).toBeLessThan(400)
    }
    const connect = async (page: Page, key: string, lecturer: Lecturer) => {
      const refused = await bifrost.callTool(key, COURSE_LIST)
      expect(refused.failed).toBe(true)
      await signIn(page, await bifrost.authorizationUrl(refused.text), lecturer)
    }
    const listCourses = async (key: string) => {
      const answer = await bifrost.callTool(key, COURSE_LIST)
      expect(answer.failed, answer.text).toBe(false)
      return (
        JSON.parse(answer.text) as { courses: { id: string }[] }
      ).courses.map(({ id }) => id)
    }

    await bifrost.addKlicker((url) => signIn(pages.a, url, LECTURER_A))
    const keyA = await bifrost.createKey('lecturer-a')
    const keyB = await bifrost.createKey('lecturer-b')

    // The operator's sign-in gives nobody access, and neither does another
    // lecturer's.
    await connect(pages.a, keyA, LECTURER_A)
    await connect(pages.b, keyB, LECTURER_B)

    const coursesA = await listCourses(keyA)
    const coursesB = await listCourses(keyB)
    expect(coursesA).toContain(LECTURER_A.courseId)
    expect(coursesA).not.toContain(LECTURER_B.courseId)
    expect(coursesB).toContain(LECTURER_B.courseId)
    expect(coursesB).not.toContain(LECTURER_A.courseId)
    const foreign = await bifrost.callTool(
      keyA,
      'klicker_lecturer_course_get',
      {
        courseId: LECTURER_B.courseId,
      }
    )
    expect(foreign.text).not.toContain(LECTURER_B.courseName)

    // Bifrost renews for each of these calls, one after the other. Using the
    // same refresh token twice would end the connection.
    bifrost.expireAccessTokens()
    await Promise.all([keyA, keyA, keyA, keyB].map(listCourses))
    bifrost.expireAccessTokens()
    expect(await listCourses(keyA)).toEqual(coursesA)

    await disconnectApp(
      { clientId: BIFROST_CLIENT_ID },
      { prisma, user: { sub: LECTURER_B.userId, scope: 'ACCOUNT_OWNER' } }
    )
    expect(await grantedClients(LECTURER_B)).toBe(0)
    bifrost.expireAccessTokens()
    const ended = await bifrost.callTool(keyB, COURSE_LIST)
    expect(ended.failed, ended.text).toBe(true)
    // Lecturer A stays connected, and B can connect again.
    expect(await listCourses(keyA)).toEqual(coursesA)
    await connect(pages.b, keyB, LECTURER_B)
    expect(await listCourses(keyB)).toEqual(coursesB)
  } finally {
    await bifrost.stop()
  }
})
