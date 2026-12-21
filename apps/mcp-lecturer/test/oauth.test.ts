import { createServer } from 'node:net'
import * as jose from 'jose'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LECTURER_MCP_TOKEN_PURPOSE } from '../src/auth.js'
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
let resource: string
let signingKey: jose.KeyLike
let otherKey: jose.KeyLike
let stop: () => Promise<void>

const settings = {
  host: '127.0.0.1',
  jwtIssuer: 'synthetic-test-issuer',
  jwtSecret: 'synthetic-test-secret',
  mcpEndpoint: '/mcp' as const,
}

beforeAll(async () => {
  const port = await freePort()
  base = `http://127.0.0.1:${port}`
  resource = `${base}/mcp`
  const pair = await jose.generateKeyPair('ES256')
  signingKey = pair.privateKey
  otherKey = (await jose.generateKeyPair('ES256')).privateKey
  const publicJwk = { ...(await jose.exportJWK(pair.publicKey)), kid: 'k1' }

  const server = createLecturerMcpServer(
    {
      ...settings,
      oauth: { issuer, jwksUrl: `${issuer}/jwks`, resource },
      port,
    },
    {} as LecturerReadService,
    { accessTokenKeys: jose.createLocalJWKSet({ keys: [publicJwk] }) }
  )
  await server.start({
    httpStream: { endpoint: '/mcp', host: '127.0.0.1', port },
    transportType: 'httpStream',
  })
  stop = () => server.stop()
})

afterAll(async () => {
  await stop()
})

function accessToken(
  claims: Record<string, unknown>,
  key: jose.KeyLike = signingKey
) {
  return new jose.SignJWT({
    client_id: 'https://client.example/metadata.json',
    scope: 'manage:read manage:draft',
    ...claims,
  })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1', typ: 'at+jwt' })
    .setIssuer(issuer)
    .setAudience(resource)
    .setSubject('synthetic-lecturer')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key)
}

let nextId = 1
async function rpc(
  method: string,
  params: Record<string, unknown>,
  token: string | null
) {
  const name =
    method === 'tools/call' ? (params.name as string | undefined) : undefined
  return fetch(`${base}/mcp`, {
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
      .setAudience(resource)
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
    const token = await signLecturerJwt(
      {
        purpose: LECTURER_MCP_TOKEN_PURPOSE,
        role: 'USER',
        scope: 'manage:read',
        sub: 'synthetic-lecturer',
      },
      settings.jwtSecret,
      { expiresIn: '5m', issuer: settings.jwtIssuer }
    )
    expect((await rpc('tools/list', {}, token)).status).toBe(200)
  })
})
