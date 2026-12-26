// Requirements for external access that the current implementation does not
// meet. Each test runs normally up to `test.fail()`, so a broken setup still
// shows as a failure, and expects the last check to fail. Once a gap is closed
// the test reports an unexpected pass: remove its `test.fail()` then.

import { expect, test } from '@playwright/test'
import { SignJWT } from 'jose'
import { AUTH_ORIGIN, LECTURER_A, runSecrets } from './environment.js'
import { requestMcp } from './flow.js'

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
