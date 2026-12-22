import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import test from 'node:test'
import type { AppRouter } from '@klicker-uzh/api'
import { UserLoginScope, UserRole } from '@klicker-uzh/prisma/client'
import { createTRPCClient, httpBatchLink, TRPCClientError } from '@trpc/client'
import express from 'express'
import superjson from 'superjson'
import { registerTRPCRoutes, TRPC_ENDPOINT } from '../src/trpcRoutes.js'

const COURSE_ID = 'course-1'
const RECORD = {
  id: 'record-1',
  token: 'a'.repeat(64),
  courseId: COURSE_ID,
  subjectEmail: 'student@example.com',
  status: 'ACTIVE',
  issuedAt: new Date('2026-01-01T10:00:00Z'),
  revokedAt: null,
  supersededAt: null,
}
const LECTURER = {
  sub: 'user-1',
  role: UserRole.USER,
  scope: UserLoginScope.FULL_ACCESS,
}

function fakePrisma({ isCourseAdmin = true } = {}) {
  return {
    derivedPermission: {
      findUnique: async () => (isCourseAdmin ? { id: 1 } : null),
    },
    verifiableCredential: {
      findMany: async () => [RECORD],
      findFirst: async () => RECORD,
      count: async () => 1,
    },
  }
}

async function withClient(
  context: { user?: object | null; prisma?: object },
  run: (
    client: ReturnType<typeof createTRPCClient<AppRouter>>,
    url: string
  ) => Promise<void>
) {
  const app = express()
  registerTRPCRoutes(app, () => ({ prisma: fakePrisma(), ...context }))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  const url = `http://127.0.0.1:${port}${TRPC_ENDPOINT}`
  const client = createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url,
        transformer: superjson,
        methodOverride: 'POST',
        headers: { 'x-klicker-csrf': 'true' },
      }),
    ],
  })

  try {
    await run(client, url)
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
      server.closeAllConnections()
    })
  }
}

function rejectsWith(code: string, serviceCode: string | null = null) {
  return (error: unknown) => {
    assert.ok(error instanceof TRPCClientError)
    assert.equal(error.data.code, code)
    assert.equal(error.data.serviceCode, serviceCode)
    assert.equal(error.data.stack, undefined)
    return true
  }
}

test('serves batched queries with dates and without internal columns', async () => {
  await withClient({ user: LECTURER }, async (client) => {
    const [page, count] = await Promise.all([
      client.assessmentReport.list.query({ courseId: COURSE_ID }),
      client.assessmentReport.count.query({ courseId: COURSE_ID }),
    ])

    assert.equal(count, 1)
    assert.equal(page.totalCount, 1)
    const { token, courseId: _courseId, ...exposed } = RECORD
    assert.deepEqual(page.records, [{ ...exposed, verificationToken: token }])
  })
})

for (const [name, user, code] of [
  ['anonymous callers', null, 'UNAUTHORIZED'],
  ['OTP logins', { ...LECTURER, scope: UserLoginScope.OTP }, 'UNAUTHORIZED'],
  ['participants', { ...LECTURER, role: UserRole.PARTICIPANT }, 'FORBIDDEN'],
  [
    'delegated logins without full access',
    { ...LECTURER, scope: UserLoginScope.SESSION_EXEC },
    'FORBIDDEN',
  ],
] as const) {
  test(`rejects ${name} before reaching the service`, async () => {
    await withClient({ user, prisma: {} }, async (client) => {
      await assert.rejects(
        client.assessmentReport.revoke.mutate({ id: RECORD.id }),
        rejectsWith(code)
      )
    })
  })
}

test('keeps the permission errors of the shared services', async () => {
  const prisma = fakePrisma({ isCourseAdmin: false })
  await withClient({ user: LECTURER, prisma }, async (client) => {
    await assert.rejects(
      client.assessmentReport.count.query({ courseId: COURSE_ID }),
      rejectsWith('FORBIDDEN', 'FORBIDDEN')
    )
    await assert.rejects(
      client.assessmentReport.revoke.mutate({ id: RECORD.id }),
      rejectsWith('NOT_FOUND', 'NOT_FOUND')
    )
  })
})

test('hides the message of unexpected errors', async (t) => {
  t.mock.method(console, 'error', () => {})
  const prisma = {
    derivedPermission: {
      findUnique: async () => {
        throw new Error('relation "secret_table" does not exist')
      },
    },
  }
  await withClient({ user: LECTURER, prisma }, async (client) => {
    await assert.rejects(
      client.assessmentReport.count.query({ courseId: COURSE_ID }),
      (error: unknown) => {
        rejectsWith('INTERNAL_SERVER_ERROR')(error)
        assert.equal((error as Error).message, 'Internal server error')
        return true
      }
    )
  })
})

test('rejects requests without the CSRF header', async () => {
  await withClient({ user: LECTURER }, async (_client, url) => {
    const response = await fetch(`${url}/assessmentReport.revoke`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ json: { id: RECORD.id } }),
    })
    assert.equal(response.status, 403)
  })
})
