import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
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
  redeemCode,
  requestMcp,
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
