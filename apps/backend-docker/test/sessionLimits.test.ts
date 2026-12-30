import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import test from 'node:test'
import { COOKIE_NAMES, cookieName, signJWT } from '@klicker-uzh/util'
import prepareApp from '../src/app.js'

test('JWT budgets isolate sessions behind one proxy and recover after the window', async (t) => {
  const previous = { ...process.env }
  t.after(() => {
    process.env = previous
  })
  const secret = randomBytes(32).toString('hex')
  process.env.APP_SECRET = secret
  process.env.NODE_ENV = 'test'
  process.env.ASSESSMENT_MODE = 'false'
  process.env.APP_STUDENT_SUBDOMAIN = 'pwa'
  process.env.KLICKER_COOKIE_NAMESPACE = 'limits'
  delete process.env.NEXT_PUBLIC_PREVIEW_ID
  const name = cookieName(COOKIE_NAMES.PARTICIPANT_TOKEN)
  const valid = await signJWT({ sub: 'synthetic' }, secret)
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: Date.now() })
  const { app } = prepareApp({ prisma: {} })
  app.get('/identity', (req, res) => {
    const { locals } = req as typeof req & {
      locals: { user: { sub: string } | null }
    }
    res.json({ signedIn: locals.user?.sub === 'synthetic' })
  })
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  const base = `http://127.0.0.1:${port}`
  const identity = (headers: Record<string, string>) =>
    fetch(`${base}/identity`, {
      headers: { Origin: 'https://pwa.example.test', ...headers },
      signal: AbortSignal.timeout(5000),
    })

  const burst = await Promise.all(
    Array.from({ length: 102 }, (_, index) =>
      identity({ Cookie: `${name}=invalid; unrelated=${index}` })
    )
  )
  assert.equal(burst.filter((res) => res.status === 200).length, 100)
  assert.equal(burst.filter((res) => res.status === 429).length, 2)
  assert.equal(
    burst.find((res) => res.status === 429)?.headers.get('retry-after'),
    '1'
  )
  for (const response of burst) await response.body?.cancel()
  assert.deepEqual(await (await identity({})).json(), { signedIn: false })
  assert.equal((await fetch(`${base}/healthz`)).status, 200)
  assert.deepEqual(
    await (await identity({ Cookie: `${name}=${valid}` })).json(),
    {
      signedIn: true,
    }
  )
  assert.deepEqual(
    await (await identity({ Cookie: `${name}=old; ${name}=${valid}` })).json(),
    {
      signedIn: true,
    }
  )
  assert.equal(
    (await identity({ Cookie: Array(5).fill(`${name}=old`).join('; ') }))
      .status,
    400
  )
  t.mock.timers.tick(1001)
  assert.deepEqual(
    await (await identity({ Cookie: `${name}=invalid` })).json(),
    {
      signedIn: false,
    }
  )

  process.env.ASSESSMENT_MODE = 'true'
  assert.deepEqual(
    await (await identity({ Authorization: `Bearer ${valid}` })).json(),
    {
      signedIn: true,
    }
  )
})
