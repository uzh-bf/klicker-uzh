import crypto from 'node:crypto'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest'
import { EDUID_AUTH_METHOD, MANAGER_COOKIE_NAME } from '../src/lib/constants'
import { encode } from '../src/lib/jwt'
import { artifacts, type Route, serveRoutes, users } from './helpers/oauth'

// The authorization server end to end: authorize, decide, redeem and refresh
// through the real route handlers and oidc-provider.

vi.mock('@klicker-uzh/prisma', async () => {
  const { oauthPrisma } = await import('./helpers/oauth')
  return { prisma: oauthPrisma, default: oauthPrisma }
})

const ISSUER = 'https://auth.klicker.test'
const RESOURCE = 'https://mcp.klicker.test/lecturer'
const APP_SECRET = 'synthetic-app-secret'
const LECTURER = '11111111-1111-4111-8111-111111111111'
const CLIENT = 'static-client'
const REDIRECT = 'https://client.test/callback'
const CIMD_CLIENT = 'https://apps.test/client.json'
const VERIFIER = 'synthetic-verifier-synthetic-verifier-synthetic'
const CHALLENGE = crypto
  .createHash('sha256')
  .update(VERIFIER)
  .digest('base64url')

const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' })

vi.stubEnv('APP_ORIGIN_AUTH', ISSUER)
vi.stubEnv('APP_SECRET', APP_SECRET)
vi.stubEnv('MCP_LECTURER_PUBLIC_URL', RESOURCE)
vi.stubEnv(
  'OAUTH_SIGNING_JWKS',
  JSON.stringify({
    keys: [
      {
        ...privateKey.export({ format: 'jwk' }),
        kid: 'test',
        alg: 'ES256',
        use: 'sig',
      },
    ],
  })
)
vi.stubEnv('OAUTH_CLIENT_METADATA_HOSTS', 'apps.test')
vi.stubEnv(
  'OAUTH_STATIC_CLIENTS',
  JSON.stringify([
    { client_id: CLIENT, client_name: 'Static', redirect_uris: [REDIRECT] },
  ])
)

let server: Awaited<ReturnType<typeof serveRoutes>>
const realFetch = globalThis.fetch

beforeAll(async () => {
  const provider = (await import('../src/pages/api/oauth/[...path]')).default
  const decision = (await import('../src/pages/api/oauth-interaction/[uid]'))
    .default
  // Mirrors the rewrites in next.config.mjs.
  server = await serveRoutes((path): Route | null => {
    const uid = path.match(/^\/oauth\/interaction\/([^/]+)\/decision$/)?.[1]
    if (uid) return { handler: decision, query: { uid }, parseBody: true }
    const segments = path.startsWith('/.well-known/')
      ? ['well-known', path.slice('/.well-known/'.length)]
      : path.slice('/oauth/'.length).split('/')
    return { handler: provider, query: { path: segments }, parseBody: false }
  })
})

afterAll(async () => {
  await server.close()
  vi.unstubAllEnvs()
})

beforeEach(() => {
  artifacts.clear()
  users.clear()
  users.set(LECTURER, { id: LECTURER, email: 'l@uzh.test', role: 'USER' })
})

function createBrowser() {
  const jar = new Map<string, string>()
  return {
    jar,
    async request(path: string, init: RequestInit = {}) {
      const response = await realFetch(new URL(path, server.origin), {
        ...init,
        headers: {
          ...init.headers,
          cookie: [...jar]
            .map(([name, value]) => `${name}=${value}`)
            .join('; '),
        },
        redirect: 'manual',
      })
      for (const cookie of response.headers.getSetCookie()) {
        const [pair = ''] = cookie.split(';')
        const separator = pair.indexOf('=')
        const [name, value] = [
          pair.slice(0, separator),
          pair.slice(separator + 1),
        ]
        if (value) jar.set(name, value)
        else jar.delete(name)
      }
      return response
    },
  }
}

type Browser = ReturnType<typeof createBrowser>

async function signIn(browser: Browser, authMethod?: string) {
  browser.jar.set(
    MANAGER_COOKIE_NAME,
    await encode({
      token: { sub: LECTURER, role: 'USER', authMethod },
      secret: APP_SECRET,
    })
  )
}

function authorize(browser: Browser, overrides: Record<string, string> = {}) {
  const params = new URLSearchParams({
    client_id: CLIENT,
    code_challenge: CHALLENGE,
    code_challenge_method: 'S256',
    redirect_uri: REDIRECT,
    resource: RESOURCE,
    response_type: 'code',
    scope: 'manage:read',
    state: 'state',
    ...overrides,
  })
  for (const [name, value] of Object.entries(overrides)) {
    if (!value) params.delete(name)
  }
  return browser.request(`/oauth/authorize?${params}`)
}

function decide(
  browser: Browser,
  interaction: string,
  body: Record<string, string>,
  origin = ISSUER
) {
  return browser.request(`${interaction}/decision`, {
    body: new URLSearchParams(body),
    headers: { origin },
    method: 'POST',
  })
}

function location(response: Response): URL {
  return new URL(response.headers.get('location') ?? '', ISSUER)
}

async function tokenRequest(body: Record<string, string>) {
  const response = await realFetch(`${server.origin}/oauth/token`, {
    body: new URLSearchParams({ client_id: CLIENT, ...body }),
    method: 'POST',
  })
  return {
    status: response.status,
    body: (await response.json()) as Record<string, string>,
  }
}

function redeem(code: string, overrides: Record<string, string> = {}) {
  return tokenRequest({
    code,
    code_verifier: VERIFIER,
    grant_type: 'authorization_code',
    redirect_uri: REDIRECT,
    ...overrides,
  })
}

function refresh(token: string) {
  return tokenRequest({ grant_type: 'refresh_token', refresh_token: token })
}

async function obtainCode(overrides: Record<string, string> = {}) {
  const browser = createBrowser()
  await signIn(browser, EDUID_AUTH_METHOD)
  const interaction = location(await authorize(browser, overrides)).pathname
  const decided = await decide(browser, interaction, {
    account: LECTURER,
    decision: 'approve',
  })
  const callback = location(await browser.request(location(decided).pathname))
  return { callback, code: callback.searchParams.get('code') ?? '' }
}

function claims(jwt: string, part: 0 | 1) {
  return JSON.parse(
    Buffer.from(jwt.split('.')[part] ?? '', 'base64url').toString()
  )
}

describe('OAuth authorization server', () => {
  test('describes itself from the configured issuer, not the request', async () => {
    const response = await realFetch(
      `${server.origin}/.well-known/oauth-authorization-server`,
      { headers: { 'x-forwarded-host': 'attacker.test' } }
    )

    expect(await response.json()).toMatchObject({
      authorization_endpoint: `${ISSUER}/oauth/authorize`,
      authorization_response_iss_parameter_supported: true,
      client_id_metadata_document_supported: true,
      code_challenge_methods_supported: ['S256'],
      issuer: ISSUER,
      token_endpoint: `${ISSUER}/oauth/token`,
    })
  })

  test('issues a token bound to the MCP server and the lecturer', async () => {
    const { callback, code } = await obtainCode()
    expect(callback.origin + callback.pathname).toBe(REDIRECT)
    expect(callback.searchParams.get('iss')).toBe(ISSUER)
    expect(callback.searchParams.get('state')).toBe('state')

    const { status, body } = await redeem(code)
    expect(status).toBe(200)
    expect(claims(body.access_token ?? '', 0)).toMatchObject({
      alg: 'ES256',
      typ: 'at+jwt',
    })
    expect(claims(body.access_token ?? '', 1)).toMatchObject({
      aud: RESOURCE,
      client_id: CLIENT,
      iss: ISSUER,
      scope: 'manage:read',
      sub: LECTURER,
    })
  })

  test('never grants the internal draft scope', async () => {
    const { code } = await obtainCode({ scope: 'manage:read manage:draft' })
    const { body } = await redeem(code)
    expect(claims(body.access_token ?? '', 1).scope).toBe('manage:read')
  })

  test('stores neither codes nor refresh tokens in clear text', async () => {
    const { code } = await obtainCode()
    expect(JSON.stringify([...artifacts])).not.toContain(code)
    const { body } = await redeem(code)
    expect(JSON.stringify([...artifacts])).not.toContain(body.refresh_token)
  })

  test.each([
    ['no resource', { resource: '' }, 'invalid_target'],
    ['another resource', { resource: 'https://x.test/mcp' }, 'invalid_target'],
    [
      'no PKCE',
      { code_challenge: '', code_challenge_method: '' },
      'invalid_request',
    ],
    ['plain PKCE', { code_challenge_method: 'plain' }, 'invalid_request'],
  ])('refuses an authorization with %s', async (_name, overrides, error) => {
    const response = await authorize(createBrowser(), overrides)
    expect(location(response).searchParams.get('error')).toBe(error)
  })

  test('does not redirect to an unregistered address', async () => {
    const response = await authorize(createBrowser(), {
      redirect_uri: 'https://attacker.test/callback',
    })
    expect(response.status).toBe(400)
    expect(response.headers.get('location')).toBeNull()
  })

  test('refuses a wrong verifier', async () => {
    const { code } = await obtainCode()
    const { body } = await redeem(code, { code_verifier: 'x'.repeat(43) })
    expect(body.error).toBe('invalid_grant')
  })

  test('replaying a code revokes the tokens it produced', async () => {
    const { code } = await obtainCode()
    const { body } = await redeem(code)
    expect((await redeem(code)).body.error).toBe('invalid_grant')
    expect((await refresh(body.refresh_token ?? '')).body.error).toBe(
      'invalid_grant'
    )
  })

  test('rotates refresh tokens and revokes the family on reuse', async () => {
    const { code } = await obtainCode()
    const first = (await redeem(code)).body.refresh_token ?? ''
    const second = (await refresh(first)).body.refresh_token ?? ''
    expect(second).not.toBe('')
    expect(second).not.toBe(first)

    expect((await refresh(first)).body.error).toBe('invalid_grant')
    expect((await refresh(second)).body.error).toBe('invalid_grant')
  })

  test('lets only one of two concurrent refreshes succeed', async () => {
    const { code } = await obtainCode()
    const token = (await redeem(code)).body.refresh_token ?? ''
    const results = await Promise.all([refresh(token), refresh(token)])
    expect(results.filter(({ status }) => status === 200).length).toBeLessThan(
      2
    )
  })

  test('ends access when the account is deleted or revoked', async () => {
    const deleted = (await redeem((await obtainCode()).code)).body
    users.clear()
    expect((await refresh(deleted.refresh_token ?? '')).status).toBe(400)

    users.set(LECTURER, { id: LECTURER, email: 'l@uzh.test', role: 'USER' })
    const revoked = (await redeem((await obtainCode()).code)).body
    await realFetch(`${server.origin}/oauth/revoke`, {
      body: new URLSearchParams({
        client_id: CLIENT,
        token: revoked.refresh_token ?? '',
      }),
      method: 'POST',
    })
    expect((await refresh(revoked.refresh_token ?? '')).status).toBe(400)
  })
})

describe('OAuth consent decision', () => {
  async function start(authMethod?: string) {
    const browser = createBrowser()
    await signIn(browser, authMethod)
    const interaction = location(await authorize(browser)).pathname
    return { browser, interaction }
  }

  test('refuses a delegated login', async () => {
    const { browser, interaction } = await start()
    const response = await decide(browser, interaction, {
      account: LECTURER,
      decision: 'approve',
    })
    expect(location(response).pathname).toBe(interaction)
  })

  test('asks again when the login changed since the page was shown', async () => {
    const { browser, interaction } = await start(EDUID_AUTH_METHOD)
    const response = await decide(browser, interaction, {
      account: 'someone-else',
      decision: 'approve',
    })
    expect(location(response).pathname).toBe(interaction)
  })

  test('refuses a submission from another origin or another browser', async () => {
    const { browser, interaction } = await start(EDUID_AUTH_METHOD)
    const body = { account: LECTURER, decision: 'approve' }
    expect(
      (await decide(browser, interaction, body, 'https://attacker.test')).status
    ).toBe(403)

    const other = createBrowser()
    await signIn(other, EDUID_AUTH_METHOD)
    expect((await decide(other, interaction, body)).status).toBe(400)
  })

  test('returns a refusal to the client', async () => {
    const { browser, interaction } = await start(EDUID_AUTH_METHOD)
    const decided = await decide(browser, interaction, { decision: 'deny' })
    const callback = location(await browser.request(location(decided).pathname))
    expect(callback.searchParams.get('error')).toBe('access_denied')
    expect(callback.searchParams.get('code')).toBeNull()
  })
})

describe('Client ID Metadata Documents', () => {
  const documentFetch = vi.fn()

  beforeEach(() => {
    documentFetch.mockReset()
    documentFetch.mockImplementation(async (url: string | URL) =>
      Response.json({
        client_id: String(url),
        client_name: 'Desktop client',
        redirect_uris: ['http://127.0.0.1/callback'],
        token_endpoint_auth_method: 'none',
      })
    )
    vi.stubGlobal('fetch', documentFetch)
  })

  test('accepts an allowed host and any loopback port', async () => {
    const response = await authorize(createBrowser(), {
      client_id: CIMD_CLIENT,
      redirect_uri: 'http://127.0.0.1:53211/callback',
    })
    expect(location(response).pathname).toMatch(/^\/oauth\/interaction\//)
    // The library's protection against internal addresses must be passed on.
    expect(documentFetch.mock.calls[0]?.[1]).toHaveProperty('dispatcher')
  })

  test('never fetches from a host that is not allowed', async () => {
    const response = await authorize(createBrowser(), {
      client_id: 'https://attacker.test/client.json',
      redirect_uri: 'http://127.0.0.1:53211/callback',
    })
    expect(response.status).toBe(400)
    expect(documentFetch).not.toHaveBeenCalled()
  })
})
