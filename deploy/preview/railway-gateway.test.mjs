import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { test } from 'node:test'

import {
  createGatewayServer,
  isAllowedPreviewClient,
  loadGatewayConfig,
  ROUTES,
} from './railway-gateway.mjs'

const GENERATION = '0123456789abcdef01234567'
const DOMAIN = `${GENERATION}.preview.example.test`
const API_HOST = `api.${DOMAIN}`
const MANAGE_HOST = `manage.${DOMAIN}`
const EXPIRES_AT = '2030-01-01T00:00:00.000Z'
const NOW = Date.parse(EXPIRES_AT) - 3_600_000

function gatewayEnvironment(overrides = {}) {
  return {
    KLICKER_PREVIEW_GATEWAY_MODE: 'active',
    KLICKER_PREVIEW_GENERATION: GENERATION,
    KLICKER_PREVIEW_DOMAIN: DOMAIN,
    KLICKER_PREVIEW_EXPIRES_AT: EXPIRES_AT,
    KLICKER_PREVIEW_ROUTES: 'api,manage',
    PORT: '8080',
    ...overrides,
  }
}

function publicHeaders(host, overrides = {}) {
  return {
    Host: host,
    'X-Real-IP': '130.60.12.34',
    'X-Forwarded-Proto': 'https',
    ...overrides,
  }
}

function subscriptionHeaders(overrides = {}) {
  return publicHeaders(API_HOST, {
    Origin: `https://${MANAGE_HOST}`,
    Connection: 'Upgrade',
    Upgrade: 'websocket',
    'Sec-WebSocket-Version': '13',
    'Sec-WebSocket-Key': Buffer.from('the sample nonce').toString('base64'),
    'Sec-WebSocket-Protocol': 'graphql-transport-ws',
    ...overrides,
  })
}

const SWITCH_PROTOCOLS =
  'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n' +
  'Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=\r\n' +
  'Sec-WebSocket-Protocol: graphql-transport-ws\r\n\r\n'

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('test server did not expose a TCP port')
  }
  return address.port
}

async function close(server) {
  if (!server.listening) return

  server.closeAllConnections?.()
  await new Promise((resolve) => server.close(resolve))
}

function sendRequest(port, options = {}) {
  const { method = 'GET', path = '/', headers = {}, body } = options

  return new Promise((resolve, reject) => {
    const outgoing = request(
      {
        host: '127.0.0.1',
        port,
        method,
        path,
        headers,
        agent: false,
      },
      (response) => {
        const chunks = []
        response.on('data', (chunk) => chunks.push(chunk))
        response.on('end', () => {
          resolve({
            statusCode: response.statusCode,
            headers: response.headers,
            rawHeaders: response.rawHeaders,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        })
      }
    )

    outgoing.on('upgrade', (response, socket, head) => {
      if (head.length) socket.unshift(head)
      resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        socket,
      })
    })
    outgoing.on('error', reject)
    outgoing.end(body)
  })
}

async function startGateway(handler, options = {}) {
  const upstream = createServer(handler)
  const upstreamPort = await listen(upstream)
  const config = options.config ?? loadGatewayConfig(gatewayEnvironment())
  const gateway = createGatewayServer(config, {
    now: options.now ?? (() => NOW),
    upstreamFor: () => ({ hostname: '127.0.0.1', port: upstreamPort }),
  })
  const gatewayPort = await listen(gateway)

  return {
    config,
    gateway,
    gatewayPort,
    upstream,
    async stop() {
      await close(gateway)
      await close(upstream)
    },
  }
}

test('ROUTES contains the eleven public preview services', () => {
  assert.deepEqual(ROUTES, {
    azurite: 10000,
    oidc: 8080,
    api: 3000,
    auth: 3000,
    pwa: 3000,
    chat: 3000,
    manage: 3000,
    control: 3000,
    'response-api': 7078,
    lti: 4000,
    'olat-api': 3000,
  })
})

test('configuration requires a generation-scoped domain and bounded values', () => {
  const config = loadGatewayConfig(gatewayEnvironment())

  assert.equal(config.mode, 'active')
  assert.equal(config.generation, GENERATION)
  assert.equal(config.domain, DOMAIN)
  assert.equal(config.expiresAt, Date.parse(EXPIRES_AT))
  assert.equal(config.port, 8080)
  assert.equal(config.serviceHosts[API_HOST], 'api')
  assert.equal(config.allowedOrigins.has(`https://${MANAGE_HOST}`), true)

  const invalidCases = [
    { KLICKER_PREVIEW_GATEWAY_MODE: 'disabled' },
    { KLICKER_PREVIEW_ROUTES: undefined },
    { KLICKER_PREVIEW_ROUTES: '' },
    { KLICKER_PREVIEW_ROUTES: 'manage' },
    { KLICKER_PREVIEW_ROUTES: 'api,api' },
    { KLICKER_PREVIEW_ROUTES: 'api,' },
    { KLICKER_PREVIEW_ROUTES: 'api,*' },
    { KLICKER_PREVIEW_ROUTES: 'api,constructor' },
    { KLICKER_PREVIEW_ROUTES: 'api, manage' },
    { KLICKER_PREVIEW_GENERATION: GENERATION.toUpperCase() },
    { KLICKER_PREVIEW_DOMAIN: `preview.example.test` },
    { KLICKER_PREVIEW_EXPIRES_AT: '2030-02-30T00:00:00Z' },
    { KLICKER_PREVIEW_EXPIRES_AT: '2030-01-01T00:00:00+00:00' },
    { PORT: '0' },
    { PORT: '65536' },
  ]

  for (const invalid of invalidCases) {
    assert.throws(() => loadGatewayConfig(gatewayEnvironment(invalid)))
  }
})

test('client addresses are limited to the configured UZH IPv4 ranges', () => {
  const allowed = [
    '130.60.0.0',
    '130.60.255.255',
    '89.206.64.0',
    '89.206.127.255',
  ]
  const refused = [
    '130.59.255.255',
    '130.61.0.0',
    '89.206.63.255',
    '89.206.128.0',
    '10.0.0.1',
    '127.0.0.1',
    '89.206.64.1, 89.206.64.2',
    '::ffff:130.60.0.1',
  ]

  for (const address of allowed) {
    assert.equal(isAllowedPreviewClient(address), true, address)
  }
  for (const address of refused) {
    assert.equal(isAllowedPreviewClient(address), false, address)
  }
})

test('active proxy preserves host and cookies while sanitizing edge headers', async () => {
  let observed
  const fixture = await startGateway((upstreamRequest, upstreamResponse) => {
    const requestChunks = []
    upstreamRequest.on('data', (chunk) => requestChunks.push(chunk))
    upstreamRequest.on('end', () => {
      observed = {
        method: upstreamRequest.method,
        url: upstreamRequest.url,
        headers: upstreamRequest.headers,
        body: Buffer.concat(requestChunks).toString('utf8'),
      }
      upstreamResponse.statusCode = 201
      upstreamResponse.setHeader('Content-Type', 'application/json')
      upstreamResponse.setHeader('Connection', 'keep-alive, LiNk')
      upstreamResponse.setHeader('Link', '</internal>; rel=preload')
      upstreamResponse.setHeader('X-Private-Upstream', 'internal')
      upstreamResponse.setHeader(
        'Content-Security-Policy',
        "frame-ancestors 'none'"
      )
      upstreamResponse.setHeader('Vary', 'Origin, RSC')
      upstreamResponse.setHeader(
        'Access-Control-Allow-Origin',
        `https://${MANAGE_HOST}`
      )
      upstreamResponse.setHeader('X-Ms-Request-Id', 'blob-request')
      upstreamResponse.setHeader('X-Klicker-Manage-Capability', 'read-only')
      upstreamResponse.setHeader('X-Vercel-AI-UI-Message-Stream', 'v1')
      upstreamResponse.setHeader('Location', '/created')
      upstreamResponse.setHeader('Set-Cookie', [
        'first=one; Path=/; HttpOnly',
        'second=two; Path=/; SameSite=Lax',
      ])
      upstreamResponse.end('{"ok":true}')
    })
  })

  try {
    const response = await sendRequest(fixture.gatewayPort, {
      method: 'POST',
      path: '/graphql?operation=synthetic',
      body: '{"query":"synthetic"}',
      headers: publicHeaders(API_HOST, {
        Authorization: 'Bearer synthetic-token',
        Connection: 'keep-alive, X-Remove-Me',
        Cookie: 'session=synthetic',
        Forwarded: 'for=198.51.100.1;host=evil.example',
        Origin: `https://${MANAGE_HOST}`,
        'Proxy-Authorization': 'Basic synthetic',
        Upgrade: 'websocket',
        'X-Forwarded-For': '198.51.100.1',
        'X-Forwarded-Host': 'evil.example',
        'X-Remove-Me': 'remove',
      }),
    })

    assert.equal(response.statusCode, 201)
    assert.equal(response.body, '{"ok":true}')
    assert.equal(response.headers.link, undefined)
    assert.equal(response.headers['x-private-upstream'], undefined)
    assert.equal(
      response.headers['content-security-policy'],
      "frame-ancestors 'none'"
    )
    assert.equal(response.headers.vary, 'Origin, RSC')
    assert.equal(
      response.headers['access-control-allow-origin'],
      `https://${MANAGE_HOST}`
    )
    assert.equal(response.headers['x-ms-request-id'], 'blob-request')
    assert.equal(response.headers['x-klicker-manage-capability'], 'read-only')
    assert.equal(response.headers['x-vercel-ai-ui-message-stream'], 'v1')
    assert.equal(response.headers.location, '/created')
    assert.deepEqual(response.headers['set-cookie'], [
      'first=one; Path=/; HttpOnly',
      'second=two; Path=/; SameSite=Lax',
    ])
    assert.equal(observed.method, 'POST')
    assert.equal(observed.url, '/graphql?operation=synthetic')
    assert.equal(observed.body, '{"query":"synthetic"}')
    assert.equal(observed.headers.host, API_HOST)
    assert.equal(observed.headers.authorization, 'Bearer synthetic-token')
    assert.equal(observed.headers.cookie, 'session=synthetic')
    assert.equal(observed.headers.origin, `https://${MANAGE_HOST}`)
    assert.equal(observed.headers['x-real-ip'], '130.60.12.34')
    assert.equal(observed.headers['x-forwarded-for'], '130.60.12.34')
    assert.equal(observed.headers['x-forwarded-host'], API_HOST)
    assert.equal(observed.headers['x-forwarded-proto'], 'https')
    assert.equal(observed.headers.forwarded, undefined)
    assert.equal(observed.headers['proxy-authorization'], undefined)
    assert.equal(observed.headers.upgrade, undefined)
    assert.equal(observed.headers['x-remove-me'], undefined)
  } finally {
    await fixture.stop()
  }
})

test('a signed Blob target reaches only its selected route with its original query bytes', async (t) => {
  const targets = []
  const config = loadGatewayConfig(
    gatewayEnvironment({ KLICKER_PREVIEW_ROUTES: 'api,azurite' })
  )
  const fixture = await startGateway(
    (incoming, response) => {
      targets.push([incoming.headers.host, incoming.url])
      response.end()
    },
    { config }
  )
  t.after(() => fixture.stop())

  const host = `azurite.${DOMAIN}`
  const path = '/klickerdev/files/a%2Fb%20c?x=1&x=2+3&sig=A%2BB%2fC%3D'
  const result = await sendRequest(fixture.gatewayPort, {
    path,
    headers: publicHeaders(host),
  })
  assert.equal(result.statusCode, 200)
  assert.deepEqual(targets, [[host, path]])
})

test('an invalid upstream status cannot commit headers or content', async () => {
  const fixture = await startGateway((_request, response) => {
    response.statusCode = 600
    response.setHeader('Set-Cookie', 'untrusted=value')
    response.setHeader('Location', '/private')
    response.end('private response')
  })
  try {
    const response = await sendRequest(fixture.gatewayPort, {
      headers: publicHeaders(API_HOST),
    })
    assert.equal(response.statusCode, 502)
    assert.equal(response.headers['set-cookie'], undefined)
    assert.equal(response.headers.location, undefined)
    assert.doesNotMatch(response.body, /private response/)
  } finally {
    await fixture.stop()
  }
})

test('server-sent events stream before the upstream response ends', {
  timeout: 3000,
}, async () => {
  let releaseResponse
  const holdResponse = new Promise((resolve) => {
    releaseResponse = resolve
  })
  const fixture = await startGateway(async (_request, response) => {
    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Type': 'text/event-stream',
    })
    response.flushHeaders()
    response.write('data: first\n\n')
    await holdResponse
    response.end('data: last\n\n')
  })

  try {
    let firstChunkResolve
    const firstChunk = new Promise((resolve) => {
      firstChunkResolve = resolve
    })
    let finishedResolve
    const finished = new Promise((resolve) => {
      finishedResolve = resolve
    })
    const chunks = []
    let released = false
    const outgoing = request(
      {
        host: '127.0.0.1',
        port: fixture.gatewayPort,
        path: '/events',
        headers: publicHeaders(API_HOST),
        agent: false,
      },
      (response) => {
        assert.equal(response.statusCode, 200)
        assert.equal(response.headers['content-type'], 'text/event-stream')
        response.on('data', (chunk) => {
          chunks.push(chunk)
          if (!released) {
            released = true
            firstChunkResolve(Buffer.concat(chunks).toString('utf8'))
            releaseResponse()
          }
        })
        response.on('end', finishedResolve)
      }
    )
    outgoing.on('error', (error) => {
      firstChunkResolve(Promise.reject(error))
      finishedResolve()
    })
    outgoing.end()

    assert.match(await firstChunk, /data: first\n\n/)
    await finished
    assert.equal(chunks.map(String).join(''), 'data: first\n\ndata: last\n\n')
  } finally {
    releaseResponse()
    await fixture.stop()
  }
})

test('canary mode exposes only the exact generation health check', async () => {
  let upstreamCalls = 0
  const config = loadGatewayConfig(
    gatewayEnvironment({ KLICKER_PREVIEW_GATEWAY_MODE: 'canary' })
  )
  const fixture = await startGateway(
    (_request, response) => {
      upstreamCalls += 1
      response.end('ready')
    },
    { config }
  )
  const canaryPath = `/healthz?previewAccessCheck=${GENERATION}`

  try {
    const allowed = await sendRequest(fixture.gatewayPort, {
      path: canaryPath,
      headers: publicHeaders(API_HOST),
    })
    const wrongMethod = await sendRequest(fixture.gatewayPort, {
      method: 'POST',
      path: canaryPath,
      headers: publicHeaders(API_HOST),
    })
    const wrongQuery = await sendRequest(fixture.gatewayPort, {
      path: `/healthz?previewAccessCheck=${'f'.repeat(24)}`,
      headers: publicHeaders(API_HOST),
    })
    const wrongHost = await sendRequest(fixture.gatewayPort, {
      path: canaryPath,
      headers: publicHeaders(MANAGE_HOST),
    })
    const upgrade = await sendRequest(fixture.gatewayPort, {
      path: canaryPath,
      headers: subscriptionHeaders(),
    })

    assert.equal(allowed.statusCode, 200)
    assert.equal(allowed.body, 'ready')
    assert.equal(wrongMethod.statusCode, 403)
    assert.equal(wrongQuery.statusCode, 403)
    assert.equal(wrongHost.statusCode, 403)
    assert.equal(upgrade.statusCode, 403)
    assert.equal(upstreamCalls, 1)
  } finally {
    await fixture.stop()
  }
})

test('edge, origin, host, path and expiry failures never reach upstream', async () => {
  let upstreamCalls = 0
  const fixture = await startGateway((_request, response) => {
    upstreamCalls += 1
    response.end('unexpected')
  })

  try {
    const attempts = [
      ['/', publicHeaders('constructor')],
      ['/', publicHeaders(`pwa.${DOMAIN}`)],
      ['/', publicHeaders(API_HOST, { Origin: `https://pwa.${DOMAIN}` })],
      [
        '/',
        {
          Host: API_HOST,
          'X-Forwarded-For': '130.60.12.34',
          'X-Forwarded-Proto': 'https',
        },
      ],
      ['/', publicHeaders(API_HOST, { 'X-Real-IP': '89.206.128.1' })],
      ['/', publicHeaders(API_HOST, { 'X-Forwarded-Proto': 'http' })],
      [
        '/',
        publicHeaders(API_HOST, {
          Origin: 'https://attacker.example',
        }),
      ],
      ['/', publicHeaders(`api.preview.example.test`)],
      ['http://attacker.example/', publicHeaders(API_HOST)],
      ['//other.example/path', publicHeaders(API_HOST)],
      ['/foo\\bar', publicHeaders(API_HOST)],
      ['/path#fragment', publicHeaders(API_HOST)],
      ['/bad%2', publicHeaders(API_HOST)],
      ['/?sig=%xy', publicHeaders(API_HOST)],
      [
        '/',
        [
          'Host',
          API_HOST,
          'X-Real-IP',
          '130.60.1.1',
          'X-Real-IP',
          '130.60.1.2',
          'X-Forwarded-Proto',
          'https',
        ],
      ],
      [
        '/',
        [
          'Host',
          API_HOST,
          'X-Real-IP',
          '130.60.1.1',
          'X-Forwarded-Proto',
          'https',
          'X-Forwarded-Proto',
          'https',
        ],
      ],
    ]

    for (const [path, headers] of attempts) {
      const response = await sendRequest(fixture.gatewayPort, {
        path,
        headers,
      })
      assert.equal(response.statusCode, 403)
    }
    assert.equal(upstreamCalls, 0)
  } finally {
    await fixture.stop()
  }

  const expiredConfig = loadGatewayConfig(
    gatewayEnvironment({ KLICKER_PREVIEW_EXPIRES_AT: '2029-01-01T00:00:00Z' })
  )
  const expired = await startGateway(
    (_request, response) => {
      upstreamCalls += 1
      response.end('unexpected')
    },
    {
      config: expiredConfig,
      now: () => NOW,
    }
  )

  try {
    const response = await sendRequest(expired.gatewayPort, {
      headers: publicHeaders(API_HOST),
    })
    const upgrade = await sendRequest(expired.gatewayPort, {
      path: '/api/graphql',
      headers: subscriptionHeaders(),
    })
    assert.equal(response.statusCode, 403)
    assert.equal(upgrade.statusCode, 403)
    assert.equal(upstreamCalls, 0)
  } finally {
    await expired.stop()
  }
})

test('only selected browser origins can upgrade the API subscription endpoint', async () => {
  let calls = 0
  const fixture = await startGateway((_request, response) => {
    calls++
    response.end()
  })
  fixture.upstream.on('upgrade', (_request, socket) => {
    calls++
    socket.destroy()
  })
  const noOrigin = subscriptionHeaders()
  delete noOrigin.Origin
  try {
    for (const attempt of [
      { path: '/graphql' },
      { path: '/api/graphql?other' },
      { method: 'POST' },
      { headers: subscriptionHeaders({ Host: MANAGE_HOST }) },
      { headers: subscriptionHeaders({ Host: `pwa.${DOMAIN}` }) },
      { headers: subscriptionHeaders({ Origin: `https://pwa.${DOMAIN}` }) },
      { headers: noOrigin },
      { headers: subscriptionHeaders({ 'X-Real-IP': '198.51.100.1' }) },
      { headers: subscriptionHeaders({ 'X-Forwarded-Proto': 'http' }) },
      { headers: subscriptionHeaders({ Connection: 'Upgrade, Origin' }) },
      { headers: subscriptionHeaders({ Upgrade: 'h2c' }) },
      { headers: subscriptionHeaders({ 'Sec-WebSocket-Key': 'bad' }) },
      { headers: subscriptionHeaders({ 'Sec-WebSocket-Version': '8' }) },
      {
        headers: subscriptionHeaders({
          'Sec-WebSocket-Protocol': 'graphql-ws',
        }),
      },
      {
        headers: subscriptionHeaders({
          'Sec-WebSocket-Protocol': 'graphql-transport-ws, other',
        }),
      },
    ]) {
      const response = await sendRequest(fixture.gatewayPort, {
        path: '/api/graphql',
        headers: subscriptionHeaders(),
        ...attempt,
      })
      assert.equal(response.statusCode, 403)
    }
    assert.equal(calls, 0)
  } finally {
    await fixture.stop()
  }
})

test('failed upstream handshakes never expose private responses or open a tunnel', async () => {
  const fixture = await startGateway()
  try {
    for (const reply of [
      '',
      'HTTP/1.1 403 Forbidden\r\nContent-Length: 7\r\n\r\nprivate',
      SWITCH_PROTOCOLS.replace('graphql-transport-ws', 'other'),
      SWITCH_PROTOCOLS.replace('s3pPL', 'wrong'),
    ]) {
      fixture.upstream.once('upgrade', (_request, socket) => socket.end(reply))
      const response = await sendRequest(fixture.gatewayPort, {
        path: '/api/graphql',
        headers: subscriptionHeaders(),
      })
      assert.equal(response.statusCode, 502)
      assert.equal(response.body, '')
      assert.equal(response.headers['sec-websocket-protocol'], undefined)
    }
  } finally {
    await fixture.stop()
  }
})

test('subscription frames and event streams stop at the same fixed cutoff', {
  timeout: 3000,
}, async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: NOW })
  let upstreamStream
  const fixture = await startGateway(
    (_request, response) => {
      upstreamStream = response
      response.writeHead(200, { 'Content-Type': 'text/event-stream' })
      response.write('data: ready\n\n')
    },
    { now: () => Date.now() }
  )
  let observed
  let peer
  let client
  fixture.upstream.once('upgrade', (incoming, socket) => {
    observed = incoming
    peer = socket
    socket.once('end', () => socket.end())
    socket.write(SWITCH_PROTOCOLS)
  })
  try {
    const outgoing = request({
      host: '127.0.0.1',
      port: fixture.gatewayPort,
      path: '/events',
      headers: publicHeaders(API_HOST),
      agent: false,
    })
    outgoing.end()
    const [stream] = await once(outgoing, 'response')
    await once(stream, 'data')

    t.mock.timers.tick(1000)
    const response = await sendRequest(fixture.gatewayPort, {
      path: '/api/graphql',
      headers: subscriptionHeaders({
        Authorization: 'Bearer synthetic',
        Cookie: 'session=synthetic',
        Connection: 'Upgrade, X-Remove-Me',
        'X-Remove-Me': 'remove',
        'X-Forwarded-For': '198.51.100.1',
        'Sec-WebSocket-Extensions': 'permessage-deflate',
      }),
    })
    client = response.socket
    assert.equal(response.statusCode, 101)
    assert.equal(
      response.headers['sec-websocket-protocol'],
      'graphql-transport-ws'
    )
    assert.equal(
      response.headers['sec-websocket-accept'],
      's3pPLMBiTxaQ9kYGzzhZRbK+xOo='
    )
    assert.equal(observed.url, '/api/graphql')
    assert.equal(observed.headers.host, API_HOST)
    assert.equal(observed.headers.origin, `https://${MANAGE_HOST}`)
    assert.equal(observed.headers.cookie, 'session=synthetic')
    assert.equal(observed.headers.authorization, 'Bearer synthetic')
    assert.equal(observed.headers['x-forwarded-for'], '130.60.12.34')
    assert.equal(observed.headers['x-remove-me'], undefined)
    assert.equal(observed.headers['sec-websocket-extensions'], undefined)
    assert.equal(
      observed.headers['sec-websocket-protocol'],
      'graphql-transport-ws'
    )

    t.mock.timers.tick(Date.parse(EXPIRES_AT) - Date.now() - 1)
    // RFC 6455 masked client and unmasked server text frames for "Hello".
    const masked = Buffer.from('818537fa213d7f9f4d5158', 'hex')
    const unmasked = Buffer.from('810548656c6c6f', 'hex')
    client.write(masked)
    assert.deepEqual((await once(peer, 'data'))[0], masked)
    peer.write(unmasked)
    assert.deepEqual((await once(client, 'data'))[0], unmasked)

    const closed = Promise.all([
      once(stream, 'aborted'),
      once(upstreamStream, 'close'),
      once(client, 'close'),
      once(peer, 'close'),
    ])
    t.mock.timers.tick(1)
    await closed
  } finally {
    client?.destroy()
    peer?.destroy()
    await fixture.stop()
  }
})
