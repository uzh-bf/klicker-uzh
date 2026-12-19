import { createServer, request as httpRequest } from 'node:http'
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

const ISO_UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/
const GENERATION_PATTERN = /^[a-f0-9]{24}$/
const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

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
  const serviceHosts = Object.freeze(
    Object.fromEntries(
      Object.keys(ROUTES).map((service) => [`${service}.${domain}`, service])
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

function responseHeaders(rawHeaders) {
  const connectionTokens = connectionHeaderTokens(rawHeaders)
  const outgoing = []

  for (let index = 0; index < rawHeaders.length; index += 2) {
    const name = rawHeaders[index]
    const normalizedName = name.toLowerCase()

    if (
      HOP_BY_HOP_HEADERS.has(normalizedName) ||
      connectionTokens.has(normalizedName)
    ) {
      continue
    }

    outgoing.push(name, rawHeaders[index + 1])
  }

  return outgoing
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

  if (
    !request.url.startsWith('/') ||
    request.url.startsWith('//') ||
    request.url.includes('\\') ||
    /\p{Cc}/u.test(request.url)
  ) {
    return null
  }

  if (now() >= config.expiresAt) return null

  if (
    config.mode === 'canary' &&
    (service !== 'api' ||
      request.method !== 'GET' ||
      request.url !== `/healthz?previewAccessCheck=${config.generation}`)
  ) {
    return null
  }

  return { service, host, clientAddress }
}

function defaultUpstream(service) {
  return {
    hostname: `${service}.railway.internal`,
    port: ROUTES[service],
  }
}

export function createGatewayServer(config, dependencies = {}) {
  const now = dependencies.now ?? Date.now
  const upstreamFor = dependencies.upstreamFor ?? defaultUpstream

  return createServer((request, response) => {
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
      path: request.url,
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
      responded = true
      upstreamResponse = incoming
      response.writeHead(
        incoming.statusCode ?? 502,
        responseHeaders(incoming.rawHeaders)
      )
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
    // An open event stream must not outlive the preview.
    setTimeout(() => {
      server.close()
      server.closeAllConnections()
    }, remaining).unref()
    server.listen(config.port, '0.0.0.0')
  } catch {
    process.stderr.write('KLICKER_PREVIEW_GATEWAY_CONFIG_INVALID\n')
    process.exitCode = 1
  }
}
