// Requirements for external access that the current implementation does not
// meet. Each test runs normally up to `test.fail()`, so a broken setup still
// shows as a failure, and expects the last check to fail. Once a gap is closed
// the test reports an unexpected pass: remove its `test.fail()` then.

import { expect, test } from '@playwright/test'
import { SignJWT } from 'jose'
import {
  AUTH_ORIGIN,
  LECTURER_A,
  LECTURER_B,
  runSecrets,
  UNKNOWN_CLIENT_ID,
} from './environment.js'
import {
  authorizationRequest,
  authorizeInBrowser,
  connectClient,
  openLoginPage,
  redeemCode,
  requestMcp,
  signIn,
} from './flow.js'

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
  test.fail()
  expect(second.claims.sub).toBe(LECTURER_B.userId)
})

test('a client stays connected after the access token expires', async ({
  page,
}) => {
  const { url, verifier } = authorizationRequest()
  const parameters = await authorizeInBrowser(page, url, LECTURER_A)
  const { body, status } = await redeemCode(
    parameters.get('code') as string,
    verifier
  )
  expect(status).toBe(200)
  test.fail()
  expect(body).toHaveProperty('refresh_token')
})

test('a delegated login cannot connect a client', async ({ page }) => {
  const { url } = authorizationRequest()
  await page.goto(url.href)
  await signIn(page, LECTURER_A, 'delegated')
  await page.waitForURL(/\/oauth\/interaction\//)
  await expect(page.locator('h1')).toBeVisible()
  test.fail()
  await expect(page.getByTestId('oauth-consent-allow')).toHaveCount(0, {
    timeout: 2_000,
  })
})

test('a client that is not on the allowlist is refused', async () => {
  const { url } = authorizationRequest({
    client_id: UNKNOWN_CLIENT_ID,
    redirect_uri: 'https://unknown-client.example/callback',
  })
  const response = await fetch(url, { redirect: 'manual' })
  test.fail()
  expect(response.status).toBe(400)
})

test('the consent page names the hosts behind the client', async ({ page }) => {
  const { url } = authorizationRequest({
    client_id: UNKNOWN_CLIENT_ID,
    redirect_uri: 'https://unknown-client.example/callback',
  })
  await page.goto(url.href)
  await signIn(page, LECTURER_A)
  await expect(page.getByTestId('oauth-consent-client')).toBeVisible()
  test.fail()
  await expect(page.locator('body')).toContainText('unknown-client.example', {
    timeout: 2_000,
  })
})

test('the address for external clients refuses chat tokens', async () => {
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
  const response = await requestMcp(token)
  test.fail()
  expect(response.status).toBe(401)
})
