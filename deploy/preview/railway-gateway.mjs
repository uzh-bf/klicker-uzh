import { hash } from 'node:crypto'
import { createServer, request as httpRequest, STATUS_CODES } from 'node:http'
import { isIP } from 'node:net'
import { pathToFileURL } from 'node:url'

export const ROUTES = Object.freeze({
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

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
])

const UNTRUSTED_FORWARDING_HEADERS = new Set([
  'forwarded',
  'host',
  'via',
  'x-real-ip',
  'true-client-ip',
  'cf-connecting-ip',
])

// Only the public HTTP contracts of the routed services cross this boundary.
const RESPONSE_HEADERS = [
  'accept-ranges',
  'allow',
  'cache-control',
  'content-disposition',
  'content-encoding',
  'content-language',
  'content-length',
  'content-location',
  'content-md5',
  'content-range',
  'content-type',
  'date',
  'etag',
  'expires',
  'last-modified',
  'link',
  'location',
  'pragma',
  'ratelimit-limit',
  'ratelimit-policy',
  'ratelimit-remaining',
  'ratelimit-reset',
  'retry-after',
  'set-cookie',
  'vary',
  'www-authenticate',
  // Browser security and cross-origin requests
  'access-control-allow-credentials',
  'access-control-allow-headers',
  'access-control-allow-methods',
  'access-control-allow-origin',
  'access-control-expose-headers',
  'access-control-max-age',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-embedder-policy',
  'cross-origin-opener-policy',
  'cross-origin-resource-policy',
  'permissions-policy',
  'referrer-policy',
  'strict-transport-security',
  'x-content-type-options',
  'x-frame-options',
  'x-robots-tag',
  // Next.js navigation, streaming Chat and Blob uploads
  'x-action-not-found',
  'x-action-redirect',
  'x-action-revalidated',
  'x-middleware-rewrite',
  'x-nextjs-cache',
  'x-nextjs-postponed',
  'x-nextjs-prerender',
  'x-nextjs-redirect',
  'x-nextjs-rewritten-path',
  'x-nextjs-rewritten-query',
  'x-nextjs-stale-time',
  'x-accel-buffering',
  'x-klicker-manage-capability',
  'x-vercel-ai-data-stream',
  'x-vercel-ai-ui-message-stream',
  'x-ms-blob-content-md5',
  'x-ms-blob-type',
  'x-ms-client-request-id',
  'x-ms-content-crc64',
  'x-ms-error-code',
  'x-ms-request-id',
  'x-ms-request-server-encrypted',
  'x-ms-version',
]

const ISO_UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/
const GENERATION_PATTERN = /^[a-f0-9]{24}$/
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const SUBSCRIPTION_PROTOCOL = 'graphql-transport-ws'
const SUBSCRIPTION_PATH = '/api/graphql'
// Only origin-form paths and queries. Keep signed bytes intact, including
// repeated keys and percent escapes. Never resolve a client-supplied authority.
const ORIGIN_FORM = /^\/(?!\/)(?:[\w.~!$&'()*+,;=:@/?[\]-]|%[\da-fA-F]{2})*$/

function configError() {
  throw new Error('invalid preview gateway configuration')
}

function parsePort(value) {
  if (!/^[1-9]\d{0,4}$/.test(value ?? '')) configError()

  const port = Number(value)
  if (port > 65535) configError()
  return port
}

function parseExpiry(value) {
  if (!ISO_UTC_TIMESTAMP.test(value ?? '')) configError()

  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) configError()

  const valueWithoutFraction = value.includes('.')
    ? `${value.slice(0, value.indexOf('.'))}Z`
    : value
  const normalized = new Date(timestamp).toISOString()
  const normalizedWithoutFraction = normalized.replace(/\.\d{3}Z$/, 'Z')
  if (valueWithoutFraction !== normalizedWithoutFraction) configError()

  return timestamp
}

function isDomainName(value) {
  if (value.length === 0 || value.length > 253 || !value.includes('.')) {
    return false
  }

  return value.split('.').every((label) => DOMAIN_LABEL_PATTERN.test(label))
}

export function loadGatewayConfig(environment = process.env) {
  const mode = environment.KLICKER_PREVIEW_GATEWAY_MODE
  if (mode !== 'canary' && mode !== 'active') configError()

  const generation = environment.KLICKER_PREVIEW_GENERATION
  if (!GENERATION_PATTERN.test(generation ?? '')) configError()

  const domain = environment.KLICKER_PREVIEW_DOMAIN
  if (!isDomainName(domain ?? '') || !domain.startsWith(`${generation}.`)) {
    configError()
  }

  const expiresAt = parseExpiry(environment.KLICKER_PREVIEW_EXPIRES_AT)
  const port = parsePort(environment.PORT)
  const routes = environment.KLICKER_PREVIEW_ROUTES
  if (typeof routes !== 'string') configError()
  const services = routes.split(',')
  if (
    !services.includes('api') ||
    new Set(services).size !== services.length ||
    services.some((service) => !Object.hasOwn(ROUTES, service))
  ) {
    configError()
  }
  const serviceHosts = Object.freeze(
    Object.fromEntries(
      services.map((service) => [`${service}.${domain}`, service])
    )
  )
  const allowedOrigins = Object.freeze(
    Object.keys(serviceHosts).map((host) => `https://${host}`)
  )

  return Object.freeze({
    mode,
    generation,
    domain,
    expiresAt,
    port,
    serviceHosts,
    allowedOrigins: new Set(allowedOrigins),
  })
}

export function isAllowedPreviewClient(address) {
  if (typeof address !== 'string' || isIP(address) !== 4) return false

  const octets = address.split('.').map(Number)
  if (octets.some((octet) => !Number.isInteger(octet))) return false

  const [first, second, third] = octets
  return (
    (first === 130 && second === 60) ||
    (first === 89 && second === 206 && third >= 64 && third <= 127)
  )
}

function rawHeaderValues(rawHeaders, wantedName) {
  const values = []

  for (let index = 0; index < rawHeaders.length; index += 2) {
    if (rawHeaders[index].toLowerCase() === wantedName) {
      values.push(rawHeaders[index + 1])
    }
  }

  return values
}

function singleRawHeader(rawHeaders, name) {
  const values = rawHeaderValues(rawHeaders, name)
  return values.length === 1 ? values[0] : null
}

function connectionHeaderTokens(rawHeaders) {
  const tokens = new Set()

  for (const value of rawHeaderValues(rawHeaders, 'connection')) {
    for (const token of value.split(',')) {
      const normalized = token.trim().toLowerCase()
      if (normalized) tokens.add(normalized)
    }
  }

  return tokens
}

function requestHeaders(request, publicHost, clientAddress) {
  const connectionTokens = connectionHeaderTokens(request.rawHeaders)
  const outgoing = Object.create(null)

  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    const name = request.rawHeaders[index]
    const normalizedName = name.toLowerCase()
    const value = request.rawHeaders[index + 1]

    if (
      HOP_BY_HOP_HEADERS.has(normalizedName) ||
      UNTRUSTED_FORWARDING_HEADERS.has(normalizedName) ||
      normalizedName.startsWith('x-forwarded-') ||
      connectionTokens.has(normalizedName)
    ) {
      continue
    }

    if (outgoing[normalizedName] === undefined) {
      outgoing[normalizedName] = value
    } else if (Array.isArray(outgoing[normalizedName])) {
      outgoing[normalizedName].push(value)
    } else {
      outgoing[normalizedName] = [outgoing[normalizedName], value]
    }
  }

  outgoing.host = publicHost
  outgoing['x-real-ip'] = clientAddress
  outgoing['x-forwarded-for'] = clientAddress
  outgoing['x-forwarded-host'] = publicHost
  outgoing['x-forwarded-proto'] = 'https'

  return outgoing
}

function copyResponseHeaders(incoming, response) {
  const connectionTokens = connectionHeaderTokens(incoming.rawHeaders)
  const headers = incoming.headersDistinct
  for (const name of RESPONSE_HEADERS) {
    if (!connectionTokens.has(name) && Object.hasOwn(headers, name)) {
      // Keep each Set-Cookie field separate, including cookies with Expires.
      response.setHeader(name, headers[name])
    }
  }
}

function respondWithoutLogging(request, response, statusCode) {
  const body = statusCode === 404 ? 'Not found\n' : 'Forbidden\n'

  response.statusCode = statusCode
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Content-Type', 'text/plain; charset=utf-8')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Content-Length', Buffer.byteLength(body))

  if (request.method === 'HEAD') {
    response.end()
  } else {
    response.end(body)
  }

  request.resume()
}

function authorizeRequest(request, config, now) {
  const host = singleRawHeader(request.rawHeaders, 'host')
  if (!host || !Object.hasOwn(config.serviceHosts, host.toLowerCase()))
    return null

  const service = config.serviceHosts[host.toLowerCase()]

  const clientAddress = singleRawHeader(request.rawHeaders, 'x-real-ip')
  if (!isAllowedPreviewClient(clientAddress)) return null

  if (singleRawHeader(request.rawHeaders, 'x-forwarded-proto') !== 'https') {
    return null
  }

  const origins = rawHeaderValues(request.rawHeaders, 'origin')
  if (
    origins.length > 1 ||
    (origins.length === 1 &&
      !config.allowedOrigins.has(origins[0].toLowerCase()))
  ) {
    return null
  }

  const target = ORIGIN_FORM.exec(request.url)?.[0]
  if (!target) return null

  if (now() >= config.expiresAt) return null

  if (
    config.mode === 'canary' &&
    (service !== 'api' ||
      request.method !== 'GET' ||
      target !== `/healthz?previewAccessCheck=${config.generation}`)
  ) {
    return null
  }

  return { service, host, clientAddress, target }
}

function defaultUpstream(service) {
  return {
    hostname: `${service}.railway.internal`,
    port: ROUTES[service],
  }
}

function rejectUpgrade(socket, status) {
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\n` +
      'Connection: close\r\nCache-Control: no-store\r\nContent-Length: 0\r\n\r\n'
  )
  socket.destroySoon()
}

export function createGatewayServer(config, dependencies = {}) {
  const now = dependencies.now ?? Date.now
  const upstreamFor = dependencies.upstreamFor ?? defaultUpstream

  const server = createServer((request, response) => {
    const route = authorizeRequest(request, config, now)
    if (!route) {
      respondWithoutLogging(request, response, 403)
      return
    }

    const upstream = upstreamFor(route.service)
    const upstreamRequest = httpRequest({
      hostname: upstream.hostname,
      port: upstream.port,
      method: request.method,
      path: route.target,
      headers: requestHeaders(request, route.host, route.clientAddress),
    })
    let responded = false
    let upstreamResponse

    const fail = () => {
      if (!responded) {
        responded = true
        respondWithoutLogging(request, response, 502)
      } else if (!response.writableEnded) {
        response.destroy()
      }
    }

    upstreamRequest.on('response', (incoming) => {
      const status = incoming.statusCode
      // Informational responses and upgrades use separate HTTP events.
      if (!Number.isInteger(status) || status < 200 || status > 599) {
        incoming.destroy()
        return fail()
      }
      responded = true
      upstreamResponse = incoming
      response.statusCode = status
      copyResponseHeaders(incoming, response)
      response.flushHeaders()
      response.socket?.setNoDelay(true)

      incoming.on('error', fail)
      incoming.pipe(response)
    })
    upstreamRequest.on('error', fail)

    request.on('aborted', () => upstreamRequest.destroy())
    response.on('close', () => {
      if (!response.writableEnded) {
        upstreamResponse?.destroy()
        upstreamRequest.destroy()
      }
    })

    request.pipe(upstreamRequest)
  })

  // closeAllConnections skips upgrades, including pending handshakes.
  const upgrades = new Set()
  server.on('upgrade', (request, client, head) => {
    client.on('error', () => client.destroy())
    const route = authorizeRequest(request, config, now)
    if (
      route?.service !== 'api' ||
      config.mode !== 'active' ||
      request.method !== 'GET' ||
      route.target !== SUBSCRIPTION_PATH ||
      request.httpVersion !== '1.1' ||
      singleRawHeader(request.rawHeaders, 'upgrade')?.toLowerCase() !==
        'websocket' ||
      !connectionHeaderTokens(request.rawHeaders).has('upgrade') ||
      request.headers['content-length'] !== undefined ||
      request.headers['transfer-encoding'] !== undefined
    ) {
      return rejectUpgrade(client, 403)
    }

    const headers = requestHeaders(request, route.host, route.clientAddress)
    const key = headers['sec-websocket-key']
    if (
      !headers.origin ||
      typeof key !== 'string' ||
      !/^[A-Za-z0-9+/]{22}==$/.test(key) ||
      headers['sec-websocket-version'] !== '13' ||
      headers['sec-websocket-protocol'] !== SUBSCRIPTION_PROTOCOL
    ) {
      return rejectUpgrade(client, 403)
    }

    upgrades.add(client)
    headers.connection = 'Upgrade'
    headers.upgrade = 'websocket'
    delete headers['sec-websocket-extensions']
    const upstream = upstreamFor(route.service)
    const handshake = httpRequest({
      hostname: upstream.hostname,
      port: upstream.port,
      path: SUBSCRIPTION_PATH,
      agent: false,
      headers,
    })
    // An upgraded HTTP socket can remain half-open while the API is pending.
    client.once('end', () => client.destroy())
    client.once('close', () => {
      upgrades.delete(client)
      handshake.destroy()
    })
    const fail = () => {
      if (!client.destroyed && !client.writableEnded) rejectUpgrade(client, 502)
    }
    handshake.on('error', fail)
    handshake.on('response', (response) => {
      response.destroy()
      fail()
    })
    handshake.on('upgrade', (response, peer, peerHead) => {
      // RFC 6455 §§4.1 and 10.8 require this exact public challenge response.
      // Access was checked separately before initiating the upgrade.
      const accept = hash(
        'sha1',
        key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11',
        'base64'
      )
      if (
        client.destroyed ||
        now() >= config.expiresAt ||
        response.statusCode !== 101 ||
        response.headers.upgrade?.toLowerCase() !== 'websocket' ||
        response.headers['sec-websocket-accept'] !== accept ||
        response.headers['sec-websocket-protocol'] !== SUBSCRIPTION_PROTOCOL ||
        response.headers['sec-websocket-extensions'] !== undefined
      ) {
        peer.destroy()
        return fail()
      }

      handshake.off('error', fail).on('error', () => client.destroy())
      peer.on('error', () => peer.destroy())
      peer.once('close', () => client.destroy())
      client.once('close', () => peer.destroy())
      client.write(
        'HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n' +
          `Sec-WebSocket-Accept: ${accept}\r\n` +
          `Sec-WebSocket-Protocol: ${SUBSCRIPTION_PROTOCOL}\r\n\r\n`
      )
      if (head.length) peer.write(head)
      if (peerHead.length) client.write(peerHead)
      client.pipe(peer).pipe(client)
    })
    handshake.end()
  })

  server.once('listening', () => {
    const remaining = config.expiresAt - now()
    if (remaining <= 0) return
    const cutoff = setTimeout(() => {
      server.close()
      server.closeAllConnections()
      for (const client of upgrades) client.destroy()
    }, remaining).unref()
    server.once('close', () => clearTimeout(cutoff))
  })
  return server
}

function isMainModule() {
  return Boolean(
    process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url
  )
}

if (isMainModule()) {
  try {
    const config = loadGatewayConfig()
    const server = createGatewayServer(config)

    server.on('error', () => {
      process.stderr.write('KLICKER_PREVIEW_GATEWAY_START_FAILED\n')
      process.exitCode = 1
    })
    const remaining = config.expiresAt - Date.now()
    if (remaining <= 0 || remaining > 7_200_000) configError()
    server.listen(config.port, '0.0.0.0')
  } catch {
    process.stderr.write('KLICKER_PREVIEW_GATEWAY_CONFIG_INVALID\n')
    process.exitCode = 1
  }
}
