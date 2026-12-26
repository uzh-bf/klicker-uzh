import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { signJWT, verifyJWT } from '@klicker-uzh/util'
import { createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose'
import type { Adapter, AdapterPayload, JWK } from 'oidc-provider'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('@klicker-uzh/prisma', () => ({ prisma: {} }))

const { createOAuthProvider } = await import('../src/lib/oauth/provider')
const { finishConsent } = await import('../src/lib/oauth/interaction')
const { handleOAuthRequest } = await import('../src/lib/oauth/server')
type Config = import('../src/lib/oauth/config').OAuthServerConfig

// Records of all adapter instances, keyed by kind and id, like the Postgres
// table in production.
const records = new Map<string, AdapterPayload & { consumed?: number }>()
class MemoryAdapter implements Adapter {
  constructor(private readonly model: string) {}
  private key(id: string) {
    return `${this.model}:${id}`
  }
  async upsert(id: string, payload: AdapterPayload) {
    records.set(this.key(id), { ...payload })
  }
  async find(id: string) {
    return records.get(this.key(id))
  }
  async findByUid(uid: string) {
    for (const [key, value] of records) {
      if (key.startsWith(`${this.model}:`) && value.uid === uid) return value
    }
    return undefined
  }
  async findByUserCode() {
    return undefined
  }
  async consume(id: string) {
    const record = records.get(this.key(id))
    if (record) record.consumed = Math.floor(Date.now() / 1000)
  }
  async destroy(id: string) {
    records.delete(this.key(id))
  }
  async revokeByGrantId(grantId: string) {
    for (const [key, value] of records) {
      if (value.grantId === grantId) records.delete(key)
    }
  }
}

const lecturerId = '11111111-1111-4111-8111-111111111111'
const clientId = 'https://client.example/oauth/metadata.json'
const redirectUri = 'https://client.example/callback'
const backendSecret = 'backend-secret-backend-secret-backend-secret'
const exchangeSecret = 'exchange-secret-exchange-secret-exchange'
const assistantSecret = 'assistant-secret-assistant-secret-assist'

const gatewaySecret = 'gateway-secret-gateway-secret-gateway'

let accountExists = true
let server: Server
let base: string
let config: Config
let publicJwk: JWK
let provider: ReturnType<typeof createOAuthProvider>

const clientMetadata = {
  client_id: clientId,
  client_name: 'Example MCP client',
  redirect_uris: [redirectUri],
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
  token_endpoint_auth_method: 'none',
}

beforeAll(async () => {
  const { privateKey, publicKey } = await generateKeyPair('ES256', {
    extractable: true,
  })
  const signingKey = {
    ...(await exportJWK(privateKey)),
    kid: 'test-key',
  } as JWK
  publicJwk = { ...(await exportJWK(publicKey)), kid: 'test-key' } as JWK

  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', base)
    // Stand-in for the consent form post of a signed-in lecturer, on the
    // path the app rewrites to its decision handler.
    if (/^\/oauth\/interaction\/[\w-]+\/decision$/.test(url.pathname)) {
      finishConsent(
        provider,
        config,
        req,
        res,
        {
          sub: lecturerId,
          scope: 'FULL_ACCESS',
          email: null,
          viaEduId: true,
        },
        url.searchParams.get('decision') === 'allow' ? 'allow' : 'deny'
      )
        .then((target) => {
          res.statusCode = 303
          res.setHeader('location', target)
          res.end()
        })
        .catch((error) => {
          res.statusCode = 500
          res.end(String(error))
        })
      return
    }
    void handleOAuthRequest(provider, req, res)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  config = {
    issuer: `${base}/api/oauth`,
    mcpResource: 'https://mcp.example/mcp',
    signingKey: { ...signingKey, alg: 'ES256', use: 'sig' },
    cookieKeys: ['cookie-key-cookie-key-cookie-key-cookie-key'],
    clientMetadataHosts: ['client.example'],
    staticClients: [
      {
        authMethod: 'client_secret_post',
        clientId: 'gateway',
        clientName: 'Example gateway',
        clientSecret: gatewaySecret,
        redirectUris: ['https://gateway.example/api/oauth/callback'],
      },
    ],
    exchangeClient: { clientId: 'mcp-lecturer', clientSecret: exchangeSecret },
    assistantClient: {
      clientId: 'manage-assistant',
      clientSecret: assistantSecret,
    },
    backendTokenSecret: backendSecret,
    backendTokenIssuer: 'https://auth.example',
  }
  provider = createOAuthProvider(config, {
    adapter: MemoryAdapter,
    findAccount: async (id) =>
      id === lecturerId && accountExists
        ? { id: lecturerId, role: 'USER' }
        : null,
    fetchClientMetadata: async (url) => {
      expect(String(url)).toBe(clientId)
      return new Response(JSON.stringify(clientMetadata), {
        headers: { 'content-type': 'application/json' },
      })
    },
  })
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
})

// Minimal cookie jar for one browser. It honours each cookie's path, so a
// request outside that path goes without the cookie, as in a browser.
function createBrowser() {
  const jar = new Map<string, { value: string; path: string }>()
  return async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    const { pathname } = new URL(url)
    const cookies = [...jar]
      .filter(([, cookie]) => pathname.startsWith(cookie.path))
      .map(([name, cookie]) => `${name}=${cookie.value}`)
    if (cookies.length > 0) headers.set('cookie', cookies.join('; '))
    const response = await fetch(url, {
      ...init,
      headers,
      redirect: 'manual',
    })
    for (const cookie of response.headers.getSetCookie()) {
      const [pair = '', ...attributes] = cookie.split(';')
      const separator = pair.indexOf('=')
      const path =
        attributes
          .map((attribute) => attribute.trim())
          .find((attribute) => attribute.toLowerCase().startsWith('path='))
          ?.slice(5) ?? '/'
      jar.set(pair.slice(0, separator), {
        value: pair.slice(separator + 1),
        path,
      })
    }
    return response
  }
}

function pkce() {
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}

function authorizeUrl(params: Record<string, string>) {
  const url = new URL(`${base}/api/oauth/auth`)
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value)
  }
  return url.href
}

// Signs in as the given client and returns the request that redeems its code.
async function requestCode(
  scope: string,
  browser = createBrowser(),
  client = { id: clientId, redirectUri }
) {
  const { verifier, challenge } = pkce()
  const start = await browser(
    authorizeUrl({
      client_id: client.id,
      redirect_uri: client.redirectUri,
      response_type: 'code',
      scope,
      resource: config.mcpResource,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state: 'state-1',
    })
  )
  expect(start.status).toBe(303)
  const interaction = start.headers.get('location') ?? ''
  expect(interaction).toMatch(/^\/oauth\/interaction\/[\w-]+$/)
  const decided = await browser(
    `${base}${interaction}/decision?decision=allow`,
    { method: 'POST' }
  )
  expect(decided.status).toBe(303)
  const resume = new URL(decided.headers.get('location') ?? '', base).href
  const resumed = await browser(resume)
  expect(resumed.status).toBe(303)
  const callback = new URL(resumed.headers.get('location') ?? '')
  expect(callback.origin + callback.pathname).toBe(client.redirectUri)
  expect(callback.searchParams.get('iss')).toBe(config.issuer)
  expect(callback.searchParams.get('state')).toBe('state-1')
  const code = callback.searchParams.get('code')
  expect(code).toBeTruthy()
  return new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: client.id,
    code: String(code),
    redirect_uri: client.redirectUri,
    code_verifier: verifier,
    resource: config.mcpResource,
  })
}

async function redeem(body: URLSearchParams) {
  return fetch(`${base}/api/oauth/token`, { method: 'POST', body })
}

async function authorize(scope: string, browser = createBrowser()) {
  const token = await redeem(await requestCode(scope, browser))
  expect(token.status).toBe(200)
  return (await token.json()) as TokenResponse
}

type TokenResponse = {
  access_token: string
  refresh_token: string
  scope: string
}

async function refresh(refreshToken: string) {
  return fetch(`${base}/api/oauth/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId,
      refresh_token: refreshToken,
    }),
  })
}

async function exchange(subjectToken: string, secret = exchangeSecret) {
  return fetch(`${base}/api/oauth/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: `Basic ${Buffer.from(`mcp-lecturer:${secret}`).toString('base64')}`,
    },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      subject_token: subjectToken,
      subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
    }),
  })
}

describe('pre-registered clients', () => {
  const gateway = {
    id: 'gateway',
    redirectUri: 'https://gateway.example/api/oauth/callback',
  }

  it('connect with their secret and can refresh', async () => {
    const body = await requestCode('manage:read', createBrowser(), gateway)
    body.set('client_secret', gatewaySecret)
    const response = await redeem(body)
    expect(response.status).toBe(200)
    const tokens = (await response.json()) as TokenResponse
    const refreshed = await redeem(
      new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: gateway.id,
        client_secret: gatewaySecret,
        refresh_token: tokens.refresh_token,
      })
    )
    expect(refreshed.status).toBe(200)
  })

  it('get no token without their secret', async () => {
    const body = await requestCode('manage:read', createBrowser(), gateway)
    expect((await redeem(body)).status).toBe(401)
  })

  it('cannot exchange tokens or use client credentials', async () => {
    for (const grant of [
      'client_credentials',
      'urn:ietf:params:oauth:grant-type:token-exchange',
    ]) {
      const response = await redeem(
        new URLSearchParams({
          grant_type: grant,
          client_id: gateway.id,
          client_secret: gatewaySecret,
        })
      )
      expect(response.status).toBe(400)
    }
  })
})

describe('refresh tokens', () => {
  it('replaces the token on every refresh and keeps the scopes', async () => {
    const first = await authorize('manage:read')
    const response = await refresh(first.refresh_token)
    expect(response.status).toBe(200)
    const second = (await response.json()) as TokenResponse
    expect(second.scope).toBe('manage:read')
    expect(second.refresh_token).not.toBe(first.refresh_token)

    const { payload } = await jwtVerify(
      second.access_token,
      createLocalJWKSet({ keys: [publicJwk] as never }),
      { audience: config.mcpResource, issuer: config.issuer }
    )
    expect(payload.sub).toBe(lecturerId)
  })

  it('ends the connection when an old token is used again', async () => {
    const first = await authorize('manage:read')
    const second = (await (
      await refresh(first.refresh_token)
    ).json()) as TokenResponse

    for (const token of [first.refresh_token, second.refresh_token]) {
      const response = await refresh(token)
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ error: 'invalid_grant' })
    }
    expect((await exchange(second.access_token)).status).toBe(400)
  })

  it('ends the connection when the client revokes its token', async () => {
    const tokens = await authorize('manage:read')
    const revoked = await fetch(`${base}/api/oauth/token/revocation`, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: clientId,
        token: tokens.refresh_token,
      }),
    })
    expect(revoked.status).toBe(200)
    expect((await refresh(tokens.refresh_token)).status).toBe(400)
    expect((await exchange(tokens.access_token)).status).toBe(400)
  })

  it('refuses a lecturer who no longer has an account', async () => {
    const tokens = await authorize('manage:read')
    accountExists = false
    try {
      const response = await refresh(tokens.refresh_token)
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ error: 'invalid_grant' })
    } finally {
      accountExists = true
    }
  })
})

describe('audit log', () => {
  it('names lecturer, client and outcome, and no credentials', async () => {
    const lines: string[] = []
    const log = vi
      .spyOn(console, 'log')
      .mockImplementation((line) => void lines.push(String(line)))
    try {
      const tokens = await authorize('manage:read')
      await refresh(tokens.refresh_token)
      await refresh(tokens.refresh_token)
      await createBrowser()(
        authorizeUrl({ client_id: 'https://unknown.example/client.json' })
      )
      expect(lines.join()).not.toContain(tokens.refresh_token)
      expect(lines.join()).not.toContain(tokens.access_token)
    } finally {
      log.mockRestore()
    }

    const known = { service: 'auth', subjectId: lecturerId, clientId }
    const events = lines.map((line) => JSON.parse(line))
    expect(events).toMatchObject([
      { ...known, event: 'oauth_access_allowed' },
      {
        ...known,
        event: 'oauth_token_issued',
        grantType: 'authorization_code',
      },
      { ...known, event: 'oauth_token_issued', grantType: 'refresh_token' },
      { ...known, event: 'oauth_connection_revoked' },
      {
        ...known,
        event: 'oauth_token_refused',
        grantType: 'refresh_token',
        errorCode: 'invalid_grant',
      },
      {
        event: 'oauth_access_refused',
        subjectId: null,
        clientId: 'https://unknown.example/client.json',
        errorCode: 'invalid_client',
      },
    ])
  })
})

describe('authorization server metadata', () => {
  it('advertises PKCE, client metadata documents and the issuer parameter', async () => {
    const response = await fetch(
      `${base}/api/oauth/.well-known/oauth-authorization-server`
    )
    expect(response.status).toBe(200)
    const metadata = await response.json()
    expect(metadata.issuer).toBe(config.issuer)
    expect(metadata.code_challenge_methods_supported).toEqual(['S256'])
    expect(metadata.client_id_metadata_document_supported).toBe(true)
    expect(metadata.authorization_response_iss_parameter_supported).toBe(true)
    expect(metadata.grant_types_supported).toContain(
      'urn:ietf:params:oauth:grant-type:token-exchange'
    )
    expect(metadata.registration_endpoint).toBeUndefined()
  })
})

describe('authorization code flow', () => {
  it('issues an ES256 access token for the MCP resource only', async () => {
    const tokens = await authorize('manage:read manage:draft')
    const keys = createLocalJWKSet({ keys: [publicJwk] as never })
    const { payload, protectedHeader } = await jwtVerify(
      tokens.access_token,
      keys,
      { audience: config.mcpResource, issuer: config.issuer }
    )
    expect(protectedHeader.alg).toBe('ES256')
    expect(protectedHeader.typ).toBe('at+jwt')
    expect(payload.sub).toBe(lecturerId)
    expect(payload.client_id).toBe(clientId)
    expect(String(payload.scope).split(' ').sort()).toEqual([
      'manage:draft',
      'manage:read',
    ])
    expect(typeof payload.gid).toBe('string')
  })

  it('asks again for a second authorization in the same browser', async () => {
    const browser = createBrowser()
    await authorize('manage:read', browser)
    const second = await browser(
      authorizeUrl({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'manage:read',
        resource: config.mcpResource,
        code_challenge: pkce().challenge,
        code_challenge_method: 'S256',
      })
    )
    expect(second.headers.get('location')).toMatch(
      /^\/oauth\/interaction\/[\w-]+$/
    )
  })

  it('refuses a client on another host without fetching its document', async () => {
    const response = await createBrowser()(
      authorizeUrl({
        client_id: 'https://evil.example/oauth/metadata.json',
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'manage:read',
        code_challenge: pkce().challenge,
        code_challenge_method: 'S256',
      })
    )
    expect(response.status).toBe(400)
    expect(response.headers.get('location')).toBeNull()
  })

  it('ends the connections of a client taken off the list', async () => {
    const tokens = await authorize('manage:read')
    const hosts = config.clientMetadataHosts
    config.clientMetadataHosts = []
    try {
      expect((await refresh(tokens.refresh_token)).ok).toBe(false)
    } finally {
      config.clientMetadataHosts = hosts
    }
  })

  it('refuses a request without PKCE', async () => {
    const response = await createBrowser()(
      authorizeUrl({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'manage:read',
        resource: config.mcpResource,
      })
    )
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.searchParams.get('error')).toBe('invalid_request')
  })

  it('refuses another resource', async () => {
    const { challenge } = pkce()
    const response = await createBrowser()(
      authorizeUrl({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'manage:read',
        resource: 'https://other.example/api',
        code_challenge: challenge,
        code_challenge_method: 'S256',
      })
    )
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.searchParams.get('error')).toBe('invalid_target')
  })
})

describe('token exchange', () => {
  it('exchanges an MCP token for a restricted backend token', async () => {
    const tokens = await authorize('manage:read manage:draft')
    const response = await exchange(tokens.access_token)
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.issued_token_type).toBe(
      'urn:ietf:params:oauth:token-type:access_token'
    )
    const payload = await verifyJWT(body.access_token, backendSecret, {
      issuer: config.backendTokenIssuer,
    })
    expect(payload).toMatchObject({
      sub: lecturerId,
      role: 'USER',
      scope: 'MCP_AUTHOR',
      act: { sub: 'mcp-lecturer', client_id: clientId },
    })
    expect(String(payload.mcp_scope).split(' ')).toContain('manage:draft')
  })

  it('refuses a caller without the exchange client secret', async () => {
    const tokens = await authorize('manage:read')
    const response = await exchange(tokens.access_token, 'wrong')
    expect(response.status).toBe(401)
  })

  it('refuses a token that is not an MCP access token', async () => {
    const response = await exchange('not-a-token')
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('invalid_grant')
  })

  it('refuses a token whose grant was revoked', async () => {
    const tokens = await authorize('manage:read')
    const { payload } = await jwtVerify(
      tokens.access_token,
      createLocalJWKSet({ keys: [publicJwk] as never })
    )
    const grant = await provider.Grant.find(String(payload.gid))
    await grant?.destroy()
    const response = await exchange(tokens.access_token)
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('invalid_grant')
  })
})

describe('Manage assistant session exchange', () => {
  const sessionType = 'urn:klicker:params:oauth:token-type:lecturer-session'

  function sessionToken(claims: Record<string, unknown>) {
    return signJWT(
      { sub: lecturerId, role: 'USER', scope: 'ACCOUNT_OWNER', ...claims },
      backendSecret,
      { issuer: config.backendTokenIssuer, expiresIn: '5m' }
    )
  }

  function exchangeSession(
    subjectToken: string,
    {
      client = 'manage-assistant',
      secret = assistantSecret,
      ...params
    }: Record<string, string> = {}
  ) {
    return fetch(`${base}/api/oauth/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${client}:${secret}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
        subject_token: subjectToken,
        subject_token_type: sessionType,
        ...params,
      }),
    })
  }

  it('issues an MCP access token limited by the session scope', async () => {
    for (const [scope, expected] of [
      ['ACCOUNT_OWNER', 'manage:read manage:draft'],
      ['READ_ONLY', 'manage:read'],
    ] as const) {
      const response = await exchangeSession(await sessionToken({ scope }), {
        resource: config.mcpResource,
      })
      expect(response.status).toBe(200)
      const { payload } = await jwtVerify(
        (await response.json()).access_token,
        createLocalJWKSet({ keys: [publicJwk] as never }),
        { audience: config.mcpResource, issuer: config.issuer, typ: 'at+jwt' }
      )
      expect(payload).toMatchObject({
        sub: lecturerId,
        client_id: 'manage-assistant',
        scope: expected,
      })
    }
  })

  it('refuses sessions that cannot use the lecturer MCP', async () => {
    for (const token of [
      await sessionToken({ role: 'PARTICIPANT' }),
      await sessionToken({ scope: 'OTP' }),
      await sessionToken({ sub: '22222222-2222-4222-8222-222222222222' }),
      'not-a-token',
    ]) {
      const response = await exchangeSession(token)
      expect(response.status).toBe(400)
      expect((await response.json()).error).toBe('invalid_grant')
    }
  })

  it('keeps the two exchanges apart', async () => {
    const token = await sessionToken({})
    const asMcpServer = await exchangeSession(token, {
      client: 'mcp-lecturer',
      secret: exchangeSecret,
    })
    expect((await asMcpServer.json()).error).toBe('invalid_request')

    const issued = await (await exchangeSession(token)).json()
    const toBackend = await exchange(issued.access_token)
    expect((await toBackend.json()).error).toBe('invalid_grant')
  })

  it('refuses another resource', async () => {
    const response = await exchangeSession(await sessionToken({}), {
      resource: 'https://other.example/mcp',
    })
    expect((await response.json()).error).toBe('invalid_target')
  })
})
