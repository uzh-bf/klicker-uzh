import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { prisma } from '@klicker-uzh/prisma'
import { expect, test } from '@playwright/test'
import {
  disconnectApp,
  getConnectedApps,
} from '../../packages/graphql/src/services/connectedApps.js'
import {
  AUTH_ORIGIN,
  CLAUDE_CLIENT_ID,
  CLAUDE_CODE_CLIENT_ID,
  ISSUER,
  LECTURER_A,
  LECTURER_B,
  MCP_URL,
} from './environment.js'
import {
  authorizationRequest,
  authorizeInBrowser,
  callTool,
  connectClient,
  connectWithToken,
  openLoginPage,
  reconnectClient,
  redeemCode,
  requestMcp,
  signAccessToken,
  signIn,
} from './flow.js'

test('publishes what a client needs to find the sign-in', async () => {
  const refused = await requestMcp()
  expect(refused.status).toBe(401)
  const metadataUrl = refused.headers
    .get('www-authenticate')
    ?.match(/resource_metadata="([^"]+)"/)?.[1]
  expect(metadataUrl).toBeTruthy()

  const resource = await (await fetch(metadataUrl as string)).json()
  expect(resource).toMatchObject({
    authorization_servers: [ISSUER],
    resource: MCP_URL,
  })

  const server = await fetch(
    `${AUTH_ORIGIN}/.well-known/oauth-authorization-server/api/oauth`
  )
  expect(await server.json()).toMatchObject({
    client_id_metadata_document_supported: true,
    code_challenge_methods_supported: ['S256'],
    issuer: ISSUER,
    token_endpoint_auth_methods_supported: expect.arrayContaining(['none']),
  })
})

test('passes the check for deployed environments', async () => {
  const script = new URL('../../util/check-mcp-external.mjs', import.meta.url)
  const { stdout } = await promisify(execFile)(process.execPath, [
    fileURLToPath(script),
    MCP_URL,
  ])
  expect(stdout).toContain('All checks passed')
})

test('Claude signs in with Edu-ID and reads the lecturer’s courses', async ({
  page,
}) => {
  const { claims, client } = await connectClient(page, LECTURER_A)
  expect(claims).toMatchObject({
    aud: MCP_URL,
    client_id: CLAUDE_CLIENT_ID,
    iss: ISSUER,
    sub: LECTURER_A.userId,
  })

  const { tools } = await client.listTools()
  expect(tools.map(({ name }) => name)).toContain(
    'klicker_lecturer_course_list'
  )

  const { courses } = await callTool(client, 'klicker_lecturer_course_list')
  expect(courses).toContainEqual(
    expect.objectContaining({
      id: LECTURER_A.courseId,
      name: LECTURER_A.courseName,
    })
  )
  await client.close()
})

test('the consent page names the hosts behind the client', async ({ page }) => {
  const { url } = authorizationRequest({
    client_id: CLAUDE_CODE_CLIENT_ID,
    redirect_uri: 'http://localhost:4999/callback',
  })
  const response = await page.goto(url.href)
  expect(response?.ok()).toBe(true)
  await signIn(page, LECTURER_A)
  await expect(page.getByTestId('oauth-consent-client-host')).toHaveText(
    'claude.ai'
  )
  await expect(page.getByTestId('oauth-consent-redirect')).toHaveText(
    'localhost:4999'
  )
  const reloaded = await page.reload()
  expect(reloaded?.headers()['content-security-policy']).toContain(
    "frame-ancestors 'none'"
  )
})

test.describe('in a German browser', () => {
  test.use({ locale: 'de-CH' })

  test('a lecturer connects a client in German', async ({ page }) => {
    const { url } = authorizationRequest()
    await page.goto(url.href)
    await signIn(page, LECTURER_A)
    await expect(page.locator('h1')).toHaveText(
      'Zugriff auf KlickerUZH erlauben'
    )
    const { client } = await connectClient(page, LECTURER_A)
    await client.close()
  })
})

for (const host of ['localhost', '127.0.0.1']) {
  test(`Claude Code signs in with a ${host} callback on any port`, async ({
    page,
  }) => {
    const callback = createServer((_request, response) => response.end('ok'))
    await new Promise<void>((resolve) => callback.listen(0, host, resolve))
    try {
      const { port } = callback.address() as AddressInfo
      const { claims, client } = await connectClient(page, LECTURER_A, {
        clientId: CLAUDE_CODE_CLIENT_ID,
        redirectUri: `http://${host}:${port}/callback`,
      })
      expect(claims.client_id).toBe(CLAUDE_CODE_CLIENT_ID)
      expect((await client.listTools()).tools.length).toBeGreaterThan(0)
      await client.close()
    } finally {
      callback.closeAllConnections()
      callback.close()
    }
  })
}

test('a lecturer reaches only their own courses', async ({ page }) => {
  const { client } = await connectClient(page, LECTURER_B)

  const { courses } = await callTool(client, 'klicker_lecturer_course_list')
  expect(courses.map(({ id }: { id: string }) => id)).toEqual([
    LECTURER_B.courseId,
  ])

  const own = await callTool(client, 'klicker_lecturer_course_get', {
    courseId: LECTURER_B.courseId,
  })
  expect(JSON.stringify(own)).toContain(LECTURER_B.courseName)

  const foreign = await callTool(client, 'klicker_lecturer_course_get', {
    courseId: LECTURER_A.courseId,
  })
  expect(foreign).toHaveProperty('error')
  expect(JSON.stringify(foreign)).not.toContain(LECTURER_A.courseName)
  await client.close()
})

test('a lecturer finds the questions whose published copy is outdated', async ({
  page,
}) => {
  const { client } = await connectClient(page, LECTURER_A)
  const listed = await callTool(client, 'klicker_lecturer_course_activities', {
    activityType: 'PRACTICE_QUIZ',
    courseId: LECTURER_A.courseId,
  })
  const quiz = listed.activities.find(
    ({ status }: { status: string }) => status === 'PUBLISHED'
  )
  expect(quiz.outdatedQuestionCount).toBe(0)

  const activity = { activityId: quiz.id, activityType: quiz.type }
  const { questions } = await callTool(
    client,
    'klicker_lecturer_activity_get',
    activity
  )
  expect(questions.length).toBe(Math.min(quiz.questionCount, 25))
  const [question] = questions
  const where = { id: question.elementId }
  const { content } = await prisma.element.findUniqueOrThrow({ where })

  await prisma.element.update({
    data: { content: 'Edited after publication', version: { increment: 1 } },
    where,
  })
  try {
    const differing = await callTool(client, 'klicker_lecturer_activity_get', {
      ...activity,
      onlyDiffering: true,
    })
    // The quiz can hold several copies of the same question.
    expect(differing.questions[0]).toEqual({
      ...question,
      changedFields: ['content'],
      copyState: 'OUTDATED',
    })
    for (const { elementId } of differing.questions) {
      expect(elementId).toBe(question.elementId)
    }
    const relisted = await callTool(
      client,
      'klicker_lecturer_course_activities',
      { activityType: 'PRACTICE_QUIZ', courseId: LECTURER_A.courseId }
    )
    expect(relisted.activities).toContainEqual({
      ...quiz,
      outdatedQuestionCount: differing.matchingCount,
    })
  } finally {
    await prisma.element.update({
      data: { content, version: { decrement: 1 } },
      where,
    })
  }
  await client.close()
})

test('the content of someone else’s course is refused', async ({ page }) => {
  const quiz = await prisma.practiceQuiz.findFirstOrThrow({
    where: { courseId: LECTURER_A.courseId, isDeleted: false },
  })
  const { client } = await connectClient(page, LECTURER_B)
  const refused = [
    await callTool(client, 'klicker_lecturer_course_activities', {
      courseId: LECTURER_A.courseId,
    }),
    await callTool(client, 'klicker_lecturer_activity_get', {
      activityId: quiz.id,
      activityType: 'PRACTICE_QUIZ',
    }),
  ]
  for (const answer of refused) {
    expect(answer).toMatchObject({ error: { code: 'FORBIDDEN' } })
    expect(JSON.stringify(answer)).not.toContain(quiz.name)
  }
  await client.close()
})

test('a new connection belongs to the lecturer who is signed in now', async ({
  page,
}) => {
  const first = await connectClient(page, LECTURER_A)
  expect(first.claims.sub).toBe(LECTURER_A.userId)
  await first.client.close()

  await openLoginPage(page)
  await page.getByTestId('auth-logout-button').click()
  await signIn(page, LECTURER_B)
  await expect(page.getByText(LECTURER_B.email)).toBeVisible()

  const second = await connectClient(page, LECTURER_B)
  await second.client.close()
  expect(second.claims.sub).toBe(LECTURER_B.userId)
})

test('a client renews an expired token without the lecturer', async ({
  page,
}) => {
  const { client, provider, tokens } = await connectClient(page, LECTURER_A)
  await client.close()

  const expired = await signAccessToken(LECTURER_A, {
    expiresAt: Math.floor(Date.now() / 1000) - 60,
  })
  provider.saveTokens({ ...tokens, access_token: expired })
  provider.authorizationUrl = undefined
  const renewed = await reconnectClient(provider)
  const { courses } = await callTool(renewed, 'klicker_lecturer_course_list')
  expect(courses.length).toBeGreaterThan(0)
  expect(provider.authorizationUrl).toBeUndefined()
  expect(provider.tokens()?.refresh_token).not.toBe(tokens.refresh_token)
  await renewed.close()

  // Whoever uses the replaced token again ends the connection.
  provider.saveTokens({ ...tokens, access_token: expired })
  await expect(reconnectClient(provider)).rejects.toThrow()
  expect(provider.authorizationUrl).toBeDefined()
})

test('an app the lecturer disconnects cannot renew its access', async ({
  page,
}) => {
  const { client, provider, tokens } = await connectClient(page, LECTURER_B, {
    // An app that no other test connects for this lecturer.
    clientId: CLAUDE_CODE_CLIENT_ID,
    redirectUri: 'http://localhost:4999/callback',
  })
  await client.close()

  // What the connected apps section of the settings page in Manage calls.
  const manage = {
    prisma,
    user: { sub: LECTURER_B.userId, scope: 'ACCOUNT_OWNER' as const },
  }
  expect(await getConnectedApps(manage)).toContainEqual(
    expect.objectContaining({ clientId: CLAUDE_CODE_CLIENT_ID })
  )
  await disconnectApp({ clientId: CLAUDE_CODE_CLIENT_ID }, manage)
  expect(await getConnectedApps(manage)).not.toContainEqual(
    expect.objectContaining({ clientId: CLAUDE_CODE_CLIENT_ID })
  )

  const expired = await signAccessToken(LECTURER_B, {
    expiresAt: Math.floor(Date.now() / 1000) - 60,
  })
  provider.saveTokens({ ...tokens, access_token: expired })
  await expect(reconnectClient(provider)).rejects.toThrow()
})

test('a refresh token works once and is not stored in plain text', async ({
  page,
}) => {
  const { client, tokens } = await connectClient(page, LECTURER_A)
  await client.close()
  const refreshToken = tokens.refresh_token as string

  const records = await prisma.oAuthServerRecord.findMany({
    where: { userId: LECTURER_A.userId, model: 'RefreshToken' },
  })
  expect(records.length).toBeGreaterThan(0)
  expect(JSON.stringify(records)).not.toContain(refreshToken)

  const refresh = () =>
    fetch(`${ISSUER}/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: CLAUDE_CLIENT_ID,
        refresh_token: refreshToken,
      }),
    })
  const responses = await Promise.all([refresh(), refresh(), refresh()])
  expect(responses.map(({ status }) => status).sort()).toEqual([200, 400, 400])
})

test('a client with read access gets no drafting tools', async ({ page }) => {
  // The official client asks for every scope the server names, so this
  // narrower request is built by hand.
  const { url, verifier } = authorizationRequest({ scope: 'manage:read' })
  const parameters = await authorizeInBrowser(page, url, LECTURER_A)
  const { body } = await redeemCode(parameters.get('code') as string, verifier)
  expect(body.scope).toBe('manage:read')
  const client = await connectWithToken(body.access_token)
  const names = (await client.listTools()).tools.map(({ name }) => name)
  expect(names).toContain('klicker_lecturer_course_list')
  expect(names).not.toContain('klicker_lecturer_question_draft')
  await client.close()

  const stepUp = await requestMcp(body.access_token, {
    method: 'tools/call',
    params: { arguments: {}, name: 'klicker_lecturer_question_draft' },
  })
  expect(stepUp.status).toBe(403)
  expect(stepUp.headers.get('www-authenticate')).toContain(
    'error="insufficient_scope"'
  )
})

test('a lecturer who declines gives the client no code', async ({ page }) => {
  const { url } = authorizationRequest()
  const parameters = await authorizeInBrowser(page, url, LECTURER_A, {
    decision: 'deny',
  })
  expect(parameters.get('error')).toBe('access_denied')
  expect(parameters.has('code')).toBe(false)
})
