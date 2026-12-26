import { randomUUID } from 'node:crypto'
import { prisma } from '@klicker-uzh/prisma'
import { expect, test } from '@playwright/test'
import { SignJWT } from 'jose'
import {
  AUTH_ORIGIN,
  CLAUDE_CODE_CLIENT_ID,
  EXCHANGE_CLIENT_ID,
  ISSUER,
  LECTURER_A,
  LECTURER_B,
  MCP_INTERNAL_URL,
  MCP_URL,
  runSecrets,
  UNKNOWN_CLIENT_ID,
} from './environment.js'
import {
  authorizationRequest,
  authorizeInBrowser,
  connectClient,
  redeemCode,
  requestMcp,
  signAccessToken,
  signIn,
} from './flow.js'

test.describe('the MCP server', () => {
  test('accepts the token the refusals below are derived from', async () => {
    const response = await requestMcp(await signAccessToken(LECTURER_A))
    expect(response.status).toBe(200)
  })

  const cases = {
    'for another resource': { audience: 'https://other.example/mcp' },
    'that expired': { expiresAt: Math.floor(Date.now() / 1000) - 60 },
    'from another issuer': { issuer: 'https://other.example' },
    'of another type': { type: 'JWT' },
  }
  for (const [name, overrides] of Object.entries(cases)) {
    test(`refuses a token ${name}`, async () => {
      const response = await requestMcp(
        await signAccessToken(LECTURER_A, overrides)
      )
      expect(response.status).toBe(401)
      expect(response.headers.get('www-authenticate')).toContain(
        'resource_metadata='
      )
    })
  }
})

test('limits the requests of one lecturer without affecting others', async () => {
  // Not a real account, so the other tests keep their allowance.
  const busy = { ...LECTURER_A, userId: randomUUID() }
  const token = await signAccessToken(busy)
  const responses = await Promise.all(
    Array.from({ length: 125 }, () => requestMcp(token))
  )
  const refused = responses.filter(({ status }) => status === 429)
  expect(refused).toHaveLength(5)
  expect(Number(refused[0]?.headers.get('retry-after'))).toBeGreaterThan(0)

  const other = await requestMcp(await signAccessToken(LECTURER_A))
  expect(other.status).toBe(200)
})

test('refuses several calls in one request, which would bypass the limit', async () => {
  const call = {
    jsonrpc: '2.0',
    method: 'tools/call',
    params: { arguments: {}, name: 'klicker_lecturer_course_list' },
  }
  const response = await fetch(MCP_URL, {
    body: JSON.stringify([
      { ...call, id: 1 },
      { ...call, id: 2 },
    ]),
    headers: {
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${await signAccessToken(LECTURER_A)}`,
      'content-type': 'application/json',
    },
    method: 'POST',
  })
  expect(response.status).toBe(400)
})

test('only the internal address takes the Manage assistant’s own tokens', async () => {
  const token = await new SignJWT({
    purpose: 'lecturer-mcp',
    role: 'USER',
    scope: 'manage:read',
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(AUTH_ORIGIN)
    .setSubject(LECTURER_A.userId)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(runSecrets().app))
  const internal = await requestMcp(token, undefined, MCP_INTERNAL_URL)
  expect(internal.status).toBe(200)
  expect((await requestMcp(token)).status).toBe(401)
})

test.describe('the authorization server', () => {
  test('refuses a request without PKCE', async ({ page }) => {
    const { url } = authorizationRequest({
      code_challenge: null,
      code_challenge_method: null,
    })
    const parameters = await authorizeInBrowser(page, url, LECTURER_A)
    expect(parameters.get('error')).toBe('invalid_request')
    expect(parameters.has('code')).toBe(false)
  })

  test('refuses a client that is not on the allowlist', async () => {
    const { url } = authorizationRequest({
      client_id: UNKNOWN_CLIENT_ID,
      redirect_uri: 'https://unknown-client.example/callback',
    })
    const response = await fetch(url, { redirect: 'manual' })
    expect(response.status).toBe(400)
    expect(response.headers.get('location')).toBeNull()
  })

  test('asks a delegated login for a personal Edu-ID', async ({ page }) => {
    const { url } = authorizationRequest()
    await page.goto(url.href)
    await signIn(page, LECTURER_A, 'delegated')
    const useEduId = page.getByTestId('oauth-consent-use-eduid')
    await expect(useEduId).toBeVisible()
    await expect(page.getByTestId('oauth-consent-allow')).toHaveCount(0)

    // Posting the decision without the page does not help either.
    const consentPage = page.url()
    const response = await page.request.post(`${consentPage}/decision`, {
      form: { decision: 'allow', account: LECTURER_A.userId },
      maxRedirects: 0,
    })
    expect(response.status()).toBe(303)
    expect(new URL(response.headers().location, consentPage).href).toBe(
      consentPage
    )

    await useEduId.click()
    await signIn(page, LECTURER_A)
    await expect(page.getByTestId('oauth-consent-allow')).toBeVisible()
  })

  test('does not connect an account the page did not name', async ({
    page,
  }) => {
    const { url } = authorizationRequest()
    await page.goto(url.href)
    await signIn(page, LECTURER_A)
    await expect(page.getByTestId('oauth-consent-account')).toHaveText(
      LECTURER_A.email
    )

    // Another tab switches the login while the page is open.
    const consentPage = page.url()
    const other = await page.context().newPage()
    await other.goto(consentPage)
    await other.getByTestId('oauth-consent-switch-account').click()
    await signIn(other, LECTURER_B)
    await expect(other.getByTestId('oauth-consent-account')).toHaveText(
      LECTURER_B.email
    )

    await page.getByTestId('oauth-consent-allow').click()
    await expect(page.getByTestId('oauth-consent-account')).toHaveText(
      LECTURER_B.email
    )
  })

  test('refuses another resource', async ({ page }) => {
    const { url } = authorizationRequest({
      resource: 'https://other.example/mcp',
    })
    const parameters = await authorizeInBrowser(page, url, LECTURER_A)
    expect(parameters.get('error')).toBe('invalid_target')
  })

  const callbacks = {
    'another host': {
      redirect_uri: 'https://other.example/api/mcp/auth_callback',
    },
    'another path': { redirect_uri: 'https://claude.ai/other' },
    'a loopback callback with another path': {
      client_id: CLAUDE_CODE_CLIENT_ID,
      redirect_uri: 'http://localhost:4999/other',
    },
  }
  for (const [name, overrides] of Object.entries(callbacks)) {
    test(`does not redirect to ${name}`, async () => {
      const { url } = authorizationRequest(overrides)
      const response = await fetch(url, { redirect: 'manual' })
      expect(response.status).toBe(400)
      expect(response.headers.get('location')).toBeNull()
    })
  }

  test('redeems a code only with its verifier, and only once', async ({
    page,
  }) => {
    const wrong = authorizationRequest()
    const wrongCode = await authorizeInBrowser(page, wrong.url, LECTURER_A)
    const refused = await redeemCode(
      wrongCode.get('code') as string,
      authorizationRequest().verifier
    )
    expect(refused).toMatchObject({
      body: { error: 'invalid_grant' },
      status: 400,
    })

    const right = authorizationRequest()
    const code = (await authorizeInBrowser(page, right.url, LECTURER_A)).get(
      'code'
    ) as string
    expect((await redeemCode(code, right.verifier)).status).toBe(200)
    expect(await redeemCode(code, right.verifier)).toMatchObject({
      body: { error: 'invalid_grant' },
      status: 400,
    })
  })

  test('exchanges no token of a revoked grant', async ({ page }) => {
    const { claims, client, tokens } = await connectClient(page, LECTURER_A)
    await client.close()

    const exchange = async () => {
      const credentials = `${EXCHANGE_CLIENT_ID}:${runSecrets().exchange}`
      const response = await fetch(`${ISSUER}/token`, {
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
          subject_token: tokens.access_token,
          subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
        }),
        headers: {
          authorization: `Basic ${Buffer.from(credentials).toString('base64')}`,
        },
        method: 'POST',
      })
      return { body: await response.json(), status: response.status }
    }
    expect((await exchange()).status).toBe(200)

    const { count } = await prisma.oAuthServerRecord.deleteMany({
      where: { id: claims.gid as string, model: 'Grant' },
    })
    expect(count).toBe(1)
    expect(await exchange()).toMatchObject({
      body: { error: 'invalid_grant' },
      status: 400,
    })
  })
})
