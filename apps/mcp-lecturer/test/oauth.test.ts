import { createServer } from 'node:net'
import * as jose from 'jose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  type AccessTokenKeys,
  LECTURER_MCP_TOKEN_PURPOSE,
} from '../src/auth.js'
import type { CourseContentService } from '../src/courseContent.js'
import { signLecturerJwt } from '../src/jwt.js'
import { createLecturerMcpServer } from '../src/server.js'
import type { LecturerReadService } from '../src/service.js'

const PROTOCOL_VERSION = '2026-07-28'
const issuer = 'https://auth.klicker.test/api/oauth'

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() =>
        typeof address === 'object' && address
          ? resolve(address.port)
          : reject(new Error('no port'))
      )
    })
  })
}

let base: string
let resource: string | undefined
let signingKey: jose.KeyLike
let otherKey: jose.KeyLike
let stop: () => Promise<void>

const settings = {
  host: '127.0.0.1',
  jwtIssuer: 'synthetic-test-issuer',
  jwtSecret: 'synthetic-test-secret',
  mcpEndpoint: '/mcp' as const,
}

let localKeys: AccessTokenKeys

async function startServer(
  options: Parameters<typeof createLecturerMcpServer>[2] = {}
) {
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  // Every server is an address of the same resource.
  resource ??= `${origin}/mcp`
  const server = createLecturerMcpServer(
    {
      ...settings,
      oauth: { issuer, jwksUrl: `${issuer}/jwks`, resource },
      port,
    },
    {} as LecturerReadService & CourseContentService,
    { accessTokenKeys: localKeys, ...options }
  )
  await server.start({
    httpStream: { endpoint: '/mcp', host: '127.0.0.1', port },
    transportType: 'httpStream',
  })
  return { base: origin, stop: () => server.stop() }
}

beforeAll(async () => {
  const pair = await jose.generateKeyPair('ES256')
  signingKey = pair.privateKey
  otherKey = (await jose.generateKeyPair('ES256')).privateKey
  const publicJwk = { ...(await jose.exportJWK(pair.publicKey)), kid: 'k1' }
  localKeys = jose.createLocalJWKSet({ keys: [publicJwk] })
  ;({ base, stop } = await startServer())
})

afterAll(async () => {
  await stop()
})

function assistantToken() {
  return signLecturerJwt(
    {
      purpose: LECTURER_MCP_TOKEN_PURPOSE,
      role: 'USER',
      scope: 'manage:read',
      sub: 'synthetic-lecturer',
    },
    settings.jwtSecret,
    { expiresIn: '5m', issuer: settings.jwtIssuer }
  )
}

function accessToken(
  claims: Record<string, unknown>,
  key: jose.KeyLike = signingKey,
  subject = 'synthetic-lecturer'
) {
  return new jose.SignJWT({
    client_id: 'https://client.example/metadata.json',
    scope: 'manage:read manage:draft',
    ...claims,
  })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1', typ: 'at+jwt' })
    .setIssuer(issuer)
    .setAudience(resource as string)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key)
}

let nextId = 1
async function rpc(
  method: string,
  params: Record<string, unknown>,
  token: string | null,
  origin = base
) {
  const name =
    method === 'tools/call' ? (params.name as string | undefined) : undefined
  return fetch(`${origin}/mcp`, {
    body: JSON.stringify({
      id: nextId++,
      jsonrpc: '2.0',
      method,
      params: {
        ...params,
        _meta: {
          'io.modelcontextprotocol/clientCapabilities': {},
          'io.modelcontextprotocol/clientInfo': {
            name: 'synthetic-oauth-test',
            version: '0.0.0',
          },
          'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION,
        },
      },
    }),
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      'mcp-method': method,
      'mcp-protocol-version': PROTOCOL_VERSION,
      ...(name ? { 'mcp-name': name } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    method: 'POST',
  })
}

describe('lecturer MCP as an OAuth protected resource', () => {
  it('publishes metadata that names the Klicker authorization server', async () => {
    const response = await fetch(
      `${base}/.well-known/oauth-protected-resource/mcp`
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      authorization_servers: [issuer],
      bearer_methods_supported: ['header'],
      resource,
      scopes_supported: ['manage:read', 'manage:draft'],
    })
  })

  it('challenges a request without a token with the metadata URL', async () => {
    const response = await rpc('tools/list', {}, null)
    expect(response.status).toBe(401)
    expect(response.headers.get('www-authenticate')).toContain(
      `resource_metadata="${base}/.well-known/oauth-protected-resource/mcp"`
    )
  })

  it('accepts an access token for this resource', async () => {
    const response = await rpc('tools/list', {}, await accessToken({}))
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('klicker_lecturer_question_draft')
  })

  it('refuses a token for another audience, issuer or key', async () => {
    const otherAudience = await new jose.SignJWT({ scope: 'manage:read' })
      .setProtectedHeader({ alg: 'ES256', kid: 'k1', typ: 'at+jwt' })
      .setIssuer(issuer)
      .setAudience('https://other.example/mcp')
      .setSubject('synthetic-lecturer')
      .setExpirationTime('5m')
      .sign(signingKey)
    expect((await rpc('tools/list', {}, otherAudience)).status).toBe(401)

    const otherIssuer = await new jose.SignJWT({ scope: 'manage:read' })
      .setProtectedHeader({ alg: 'ES256', kid: 'k1', typ: 'at+jwt' })
      .setIssuer('https://evil.example')
      .setAudience(resource as string)
      .setSubject('synthetic-lecturer')
      .setExpirationTime('5m')
      .sign(signingKey)
    expect((await rpc('tools/list', {}, otherIssuer)).status).toBe(401)

    const otherKeyToken = await accessToken({}, otherKey)
    expect((await rpc('tools/list', {}, otherKeyToken)).status).toBe(401)
  })

  it('asks for the draft scope when a read-only grant calls a drafting tool', async () => {
    const token = await accessToken({ scope: 'manage:read' })
    const response = await rpc(
      'tools/call',
      { arguments: { prompt: 'x' }, name: 'klicker_lecturer_question_draft' },
      token
    )
    expect(response.status).toBe(403)
    const challenge = response.headers.get('www-authenticate') ?? ''
    expect(challenge).toContain('error="insufficient_scope"')
    expect(challenge).toContain('scope="manage:read manage:draft"')

    const read = await rpc(
      'tools/call',
      { arguments: {}, name: 'klicker_lecturer_capabilities' },
      token
    )
    expect(read.status).toBe(200)
  })

  it('still accepts the Manage assistant token', async () => {
    const token = await assistantToken()
    expect((await rpc('tools/list', {}, token)).status).toBe(200)
  })
})

describe('the address for external clients', () => {
  it('accepts access tokens and refuses the Manage assistant token', async () => {
    const external = await startServer({ accessTokensOnly: true })
    try {
      const list = (token: string) =>
        rpc('tools/list', {}, token, external.base)
      expect((await list(await accessToken({}))).status).toBe(200)

      const refused = await list(await assistantToken())
      expect(refused.status).toBe(401)
      expect(refused.headers.get('www-authenticate')).toContain(
        'resource_metadata='
      )
    } finally {
      await external.stop()
    }
  })
})

describe('request limits', () => {
  it('counts each lecturer and each client, and nothing twice', async () => {
    const limited = await startServer({
      requestLimits: { perClient: 4, perLecturer: 2 },
    })
    try {
      const status = async (sub: string, client_id: string) => {
        const token = await accessToken({ client_id }, signingKey, sub)
        return (await rpc('tools/list', {}, token, limited.base)).status
      }
      expect(await status('lecturer-1', 'client-1')).toBe(200)
      expect(await status('lecturer-1', 'client-2')).toBe(200)
      expect(await status('lecturer-1', 'client-1')).toBe(429)
      expect(await status('lecturer-1', 'client-1')).toBe(429)

      // The refused requests above did not count towards the client.
      expect(await status('lecturer-2', 'client-1')).toBe(200)
      expect(await status('lecturer-2', 'client-1')).toBe(200)
      expect(await status('lecturer-3', 'client-1')).toBe(200)
      const token = await accessToken(
        { client_id: 'client-1' },
        signingKey,
        'lecturer-3'
      )
      const refused = await rpc('tools/list', {}, token, limited.base)
      expect(refused.status).toBe(429)
      expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0)
      expect(await status('lecturer-3', 'client-2')).toBe(429)
    } finally {
      await limited.stop()
    }
  })
})

describe('when the signing keys cannot be loaded', () => {
  it('fails instead of calling the token invalid', async () => {
    const unavailable = await startServer({
      accessTokenKeys: async () => {
        throw new jose.errors.JWKSTimeout()
      },
    })
    try {
      const token = await accessToken({})
      const response = await rpc('tools/list', {}, token, unavailable.base)
      expect(response.status).toBeGreaterThanOrEqual(500)
    } finally {
      await unavailable.stop()
    }
  })
})
