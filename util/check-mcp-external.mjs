// Checks a deployed lecturer MCP server the way an external client without an
// account sees it: discovery, OAuth metadata and refusals. Signs in nowhere.
//
// Usage: node util/check-mcp-external.mjs <mcp-url> [metadata-client-id]

const [mcpUrl, clientId = 'https://claude.ai/oauth/mcp-oauth-client-metadata'] =
  process.argv.slice(2)
if (!mcpUrl || !URL.canParse(mcpUrl)) {
  console.error('Usage: node util/check-mcp-external.mjs <mcp-url> [client-id]')
  process.exit(2)
}

const { origin, hostname } = new URL(mcpUrl)
const isLocal = hostname === 'localhost'
let failures = 0

function check(name, passed, detail) {
  if (!passed) failures += 1
  const suffix = !passed && detail !== undefined ? ` (got ${detail})` : ''
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${suffix}`)
}

const get = (url) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000) })

function callMcp(token, url = mcpUrl) {
  return fetch(url, {
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'tools/list' }),
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  })
}

const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString('base64url')
const forged = (header) =>
  `${encode(header)}.${encode({ aud: mcpUrl, sub: 'nobody' })}.${'A'.repeat(43)}`

async function run() {
  const anonymous = await callMcp()
  check(
    'refuses a request without a token',
    anonymous.status === 401,
    anonymous.status
  )
  const metadataUrl = anonymous.headers
    .get('www-authenticate')
    ?.match(/resource_metadata="([^"]+)"/)?.[1]
  check('names its metadata when it refuses', Boolean(metadataUrl))
  if (!metadataUrl) return

  const resource = await (await get(metadataUrl)).json()
  check(
    'publishes its own address as the resource',
    resource.resource === mcpUrl,
    resource.resource
  )
  const issuer = resource.authorization_servers?.[0]
  check('names an authorization server', URL.canParse(issuer ?? ''), issuer)
  if (!issuer) return

  const { origin: authOrigin, pathname } = new URL(issuer)
  const server = await (
    await get(`${authOrigin}/.well-known/oauth-authorization-server${pathname}`)
  ).json()
  check(
    'the authorization server confirms its issuer',
    server.issuer === issuer,
    server.issuer
  )
  check(
    'requires PKCE with S256',
    server.code_challenge_methods_supported?.join() === 'S256'
  )
  check(
    'accepts client metadata documents',
    server.client_id_metadata_document_supported === true
  )
  check(
    'offers no open client registration',
    server.registration_endpoint === undefined
  )
  const endpoints = [
    server.authorization_endpoint,
    server.token_endpoint,
    server.jwks_uri,
  ]
  check(
    'uses https for every address',
    isLocal ||
      [mcpUrl, metadataUrl, issuer, ...endpoints].every((url) =>
        url?.startsWith('https://')
      )
  )

  const { keys = [] } = await (await get(server.jwks_uri)).json()
  check(
    'publishes only public signing keys',
    keys.length > 0 && keys.every((key) => key.kid && !('d' in key))
  )

  const internal = await callMcp(forged({ alg: 'HS256', typ: 'JWT' }))
  check(
    'refuses a token of the internal kind',
    internal.status === 401,
    internal.status
  )
  const external = await callMcp(
    forged({ alg: 'ES256', kid: keys[0]?.kid, typ: 'at+jwt' })
  )
  check(
    'refuses a forged access token',
    external.status === 401,
    external.status
  )

  const authorize = (overrides) => {
    const url = new URL(server.authorization_endpoint)
    url.search = new URLSearchParams({
      client_id: clientId,
      code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
      code_challenge_method: 'S256',
      redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
      resource: mcpUrl,
      response_type: 'code',
      scope: 'manage:read',
      state: 'check',
      ...overrides,
    }).toString()
    return get(url)
  }
  const allowed = await authorize()
  check(
    'sends an allowed client to the consent page',
    allowed.headers.get('location')?.includes('/oauth/interaction/'),
    allowed.status
  )
  const unknown = await authorize({
    client_id: 'https://unknown-client.example/client.json',
  })
  check('refuses an unknown client', unknown.status === 400, unknown.status)
  const redirect = await authorize({ redirect_uri: 'https://example.org/' })
  check(
    'refuses a foreign redirect address',
    redirect.status === 400,
    redirect.status
  )

  if (!isLocal) {
    // The ingress forwards the MCP path and its metadata, nothing else.
    for (const path of ['/mcp', '/healthz']) {
      const hidden = await callMcp(undefined, `${origin}${path}`)
      check(`does not expose ${path}`, hidden.status === 404, hidden.status)
    }
  }
}

try {
  await run()
} catch (error) {
  check(`completes (${error.cause?.code ?? error.message})`, false)
}
console.log(failures === 0 ? 'All checks passed' : `${failures} failed`)
process.exit(failures === 0 ? 0 : 1)
