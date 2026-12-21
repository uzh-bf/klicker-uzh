import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import * as jose from 'jose'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  LECTURER_MCP_TOKEN_PURPOSE,
  LecturerMcpAuthError,
} from '../src/auth.js'
import { signLecturerJwt } from '../src/jwt.js'
import { createOAuthSessionVerifier } from '../src/oauth.js'
import { createLecturerMcpServer } from '../src/server.js'
import type { LecturerReadService } from '../src/service.js'

const ISSUER = 'https://auth.klicker.test'
const RESOURCE = 'https://mcp.klicker.test/lecturer'
const CHALLENGE =
  'resource_metadata="https://mcp.klicker.test/.well-known/oauth-protected-resource/lecturer", scope="manage:read"'

let key: Awaited<ReturnType<typeof jose.generateKeyPair>>['privateKey']
let otherKey: Awaited<ReturnType<typeof jose.generateKeyPair>>['privateKey']
let jwksUrl: string
let jwksStatus = 200

const jwksServer = createServer((_req, res) => {
  res.writeHead(jwksStatus, { 'content-type': 'application/json' })
  res.end(jwksBody)
})
let jwksBody = ''

beforeAll(async () => {
  const pair = await jose.generateKeyPair('ES256')
  key = pair.privateKey
  otherKey = (await jose.generateKeyPair('ES256')).privateKey
  jwksBody = JSON.stringify({
    keys: [
      { ...(await jose.exportJWK(pair.publicKey)), kid: 'k', alg: 'ES256' },
    ],
  })
  await new Promise<void>((resolve) =>
    jwksServer.listen(0, '127.0.0.1', () => resolve())
  )
  jwksUrl = `http://127.0.0.1:${(jwksServer.address() as AddressInfo).port}/jwks`
})

afterAll(() => new Promise((resolve) => jwksServer.close(resolve)))

beforeEach(() => {
  jwksStatus = 200
})

function accessToken(
  claims: Record<string, unknown> = {},
  { signer = key, typ = 'at+jwt' } = {}
) {
  return new jose.SignJWT({
    aud: RESOURCE,
    client_id: 'client',
    exp: Math.floor(Date.now() / 1000) + 300,
    iss: ISSUER,
    scope: 'manage:read',
    sub: 'lecturer',
    ...claims,
  })
    .setProtectedHeader({ alg: 'ES256', kid: 'k', typ })
    .sign(signer)
}

function verifier() {
  return createOAuthSessionVerifier({
    issuer: ISSUER,
    jwksUrl,
    resource: RESOURCE,
  })
}

describe('OAuth access tokens', () => {
  it('maps a valid token to a read-only session', async () => {
    const token = await accessToken({ scope: 'manage:read manage:draft' })
    await expect(verifier()(token)).resolves.toEqual({
      bearerToken: token,
      clientId: 'client',
      scopes: ['manage:read'],
      userId: 'lecturer',
    })
  })

  it.each<[string, () => Promise<string>]>([
    ['another audience', () => accessToken({ aud: 'https://x.test/mcp' })],
    ['another issuer', () => accessToken({ iss: 'https://x.test' })],
    ['an expired token', () => accessToken({ exp: 1 })],
    ['no expiry', () => accessToken({ exp: undefined })],
    ['no client', () => accessToken({ client_id: undefined })],
    ['no usable scope', () => accessToken({ scope: 'manage:draft' })],
    ['an ID token type', () => accessToken({}, { typ: 'JWT' })],
    ['a foreign signature', () => accessToken({}, { signer: otherKey })],
    ['garbage', async () => 'not-a-token'],
  ])('rejects %s', async (_name, create) => {
    await expect(verifier()(await create())).rejects.toBeInstanceOf(
      LecturerMcpAuthError
    )
  })

  it('does not blame the token when the signing keys are unavailable', async () => {
    jwksStatus = 503
    const failure = await verifier()(await accessToken()).catch((e) => e)
    expect(failure).toBeInstanceOf(Error)
    expect(failure).not.toBeInstanceOf(LecturerMcpAuthError)
  })
})

describe('public endpoint', () => {
  const settings = {
    host: '127.0.0.1',
    jwtIssuer: ISSUER,
    jwtSecret: 'synthetic-secret',
    mcpEndpoint: '/mcp' as const,
    port: 0,
    publicEndpoint: null,
  }

  async function start(isPublic: boolean) {
    const probe = createServer()
    await new Promise<void>((resolve) =>
      probe.listen(0, '127.0.0.1', () => resolve())
    )
    const { port } = probe.address() as AddressInfo
    await new Promise((resolve) => probe.close(resolve))

    const endpoint = isPublic ? '/lecturer' : '/mcp'
    const server = createLecturerMcpServer(
      settings,
      {} as LecturerReadService,
      isPublic
        ? {
            endpoint: '/lecturer',
            issuer: ISSUER,
            jwksUrl,
            port,
            resource: RESOURCE,
          }
        : null
    )
    await server.start({
      httpStream: {
        endpoint,
        host: '127.0.0.1',
        legacy: 'stateless',
        port,
      },
      transportType: 'httpStream',
    })
    const origin = `http://127.0.0.1:${port}`
    return {
      origin,
      stop: () => server.stop(),
      listTools: (token?: string) =>
        fetch(`${origin}${endpoint}`, {
          body: JSON.stringify({
            id: 1,
            jsonrpc: '2.0',
            method: 'tools/list',
            params: {},
          }),
          headers: {
            accept: 'application/json, text/event-stream',
            'content-type': 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          method: 'POST',
        }),
    }
  }

  const chatToken = () =>
    signLecturerJwt(
      {
        purpose: LECTURER_MCP_TOKEN_PURPOSE,
        role: 'USER',
        scope: 'manage:read',
        sub: 'lecturer',
      },
      settings.jwtSecret,
      { expiresIn: '5m', issuer: ISSUER }
    )

  it('points clients to the authorization server and the scope', async () => {
    const server = await start(true)
    try {
      const anonymous = await server.listTools()
      expect(anonymous.status).toBe(401)
      expect(anonymous.headers.get('www-authenticate')).toBe(
        `Bearer ${CHALLENGE}`
      )

      const metadata = await fetch(
        `${server.origin}/.well-known/oauth-protected-resource/lecturer`
      )
      expect(await metadata.json()).toMatchObject({
        authorization_servers: [ISSUER],
        resource: RESOURCE,
        scopes_supported: ['manage:read'],
      })
    } finally {
      await server.stop()
    }
  })

  it('accepts OAuth tokens only and lists read tools only', async () => {
    const server = await start(true)
    try {
      const accepted = await server.listTools(await accessToken())
      expect(accepted.status).toBe(200)
      const listing = await accepted.text()
      expect(listing).toContain('klicker_lecturer_course_list')
      expect(listing).not.toMatch(/klicker_lecturer_\w*_draft/)

      const refused = await server.listTools(await chatToken())
      expect(refused.status).toBe(401)
      expect(refused.headers.get('www-authenticate')).toBe(
        `Bearer error="invalid_token", ${CHALLENGE}`
      )
    } finally {
      await server.stop()
    }
  })

  it('leaves the internal endpoint to chat tokens', async () => {
    const server = await start(false)
    try {
      expect((await server.listTools(await chatToken())).status).toBe(200)
      expect((await server.listTools(await accessToken())).status).toBe(401)
    } finally {
      await server.stop()
    }
  })
})
