// A minimal OpenID Connect provider that stands in for SWITCH edu-ID. Its
// login page lists the lecturers and asks on every request, so a test decides
// who signs in. It checks what the auth app sends: client secret, redirect
// URI and PKCE.

import { createHash, randomUUID } from 'node:crypto'
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import {
  AUTH_ORIGIN,
  EDUID_CLIENT_ID,
  EDUID_ISSUER,
  EDUID_PORT,
  LECTURERS,
  type Lecturer,
} from './environment.js'

const REDIRECT_URI = `${AUTH_ORIGIN}/api/auth/callback/eduid`

interface PendingLogin {
  challenge: string
  lecturer: Lecturer
  nonce: string | null
}

async function readForm(request: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

function loginPage(query: URLSearchParams) {
  const links = LECTURERS.map((lecturer) => {
    const target = new URLSearchParams(query)
    target.set('login', lecturer.shortname)
    const href = `/authorize?${target}`.replaceAll('&', '&amp;')
    return `<li><a data-cy="mock-eduid-${lecturer.shortname}" href="${href}">${lecturer.shortname}</a></li>`
  })
  return `<!doctype html><title>Mock Edu-ID</title><h1>Mock Edu-ID</h1><ul>${links.join('')}</ul>`
}

export async function startMockEduId(clientSecret: string): Promise<Server> {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const jwk = {
    ...(await exportJWK(publicKey)),
    alg: 'RS256',
    kid: 'mock-eduid',
    use: 'sig',
  }
  const logins = new Map<string, PendingLogin>()

  function authorize(query: URLSearchParams, response: ServerResponse) {
    const challenge = query.get('code_challenge')
    const state = query.get('state')
    if (
      query.get('client_id') !== EDUID_CLIENT_ID ||
      query.get('redirect_uri') !== REDIRECT_URI ||
      query.get('code_challenge_method') !== 'S256' ||
      !challenge ||
      !state
    ) {
      sendJson(response, 400, { error: 'invalid_request' })
      return
    }

    const lecturer = LECTURERS.find(
      ({ shortname }) => shortname === query.get('login')
    )
    if (!lecturer) {
      response.writeHead(200, { 'content-type': 'text/html' })
      response.end(loginPage(query))
      return
    }

    const code = randomUUID()
    logins.set(code, { challenge, lecturer, nonce: query.get('nonce') })
    const target = new URL(REDIRECT_URI)
    target.searchParams.set('code', code)
    target.searchParams.set('state', state)
    response.writeHead(302, { location: target.href })
    response.end()
  }

  async function token(request: IncomingMessage, response: ServerResponse) {
    const form = await readForm(request)
    const credentials = Buffer.from(
      (request.headers.authorization ?? '').replace(/^Basic /, ''),
      'base64'
    ).toString('utf8')
    if (credentials !== `${EDUID_CLIENT_ID}:${clientSecret}`) {
      sendJson(response, 401, { error: 'invalid_client' })
      return
    }

    const code = form.get('code') ?? ''
    const login = logins.get(code)
    logins.delete(code)
    const challenge = createHash('sha256')
      .update(form.get('code_verifier') ?? '')
      .digest('base64url')
    if (
      !login ||
      login.challenge !== challenge ||
      form.get('redirect_uri') !== REDIRECT_URI
    ) {
      sendJson(response, 400, { error: 'invalid_grant' })
      return
    }

    const { lecturer, nonce } = login
    const idToken = await new SignJWT({
      email: lecturer.email,
      swissEduPersonUniqueID: lecturer.eduIdSub,
      ...(nonce ? { nonce } : {}),
    })
      .setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
      .setIssuer(EDUID_ISSUER)
      .setAudience(EDUID_CLIENT_ID)
      .setSubject(lecturer.eduIdSub)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey)
    sendJson(response, 200, {
      access_token: randomUUID(),
      expires_in: 300,
      id_token: idToken,
      token_type: 'Bearer',
    })
  }

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', EDUID_ISSUER)
    if (url.pathname === '/.well-known/openid-configuration') {
      sendJson(response, 200, {
        authorization_endpoint: `${EDUID_ISSUER}/authorize`,
        id_token_signing_alg_values_supported: ['RS256'],
        issuer: EDUID_ISSUER,
        jwks_uri: `${EDUID_ISSUER}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        token_endpoint: `${EDUID_ISSUER}/token`,
      })
    } else if (url.pathname === '/jwks') {
      sendJson(response, 200, { keys: [jwk] })
    } else if (url.pathname === '/authorize') {
      authorize(url.searchParams, response)
    } else if (url.pathname === '/token' && request.method === 'POST') {
      token(request, response).catch(() => {
        sendJson(response, 500, { error: 'server_error' })
      })
    } else {
      sendJson(response, 404, { error: 'not_found' })
    }
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(EDUID_PORT, resolve)
  })
  return server
}
