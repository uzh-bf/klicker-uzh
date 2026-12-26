// Steps an external MCP client and its lecturer take: the official MCP client
// SDK on one side, the browser with login and consent on the other.

import { createHash, randomBytes } from 'node:crypto'
import {
  Client,
  type OAuthClientInformationMixed,
  type OAuthClientMetadata,
  type OAuthClientProvider,
  type OAuthDiscoveryState,
  type OAuthTokens,
  StreamableHTTPClientTransport,
  UnauthorizedError,
} from '@modelcontextprotocol/client'
import { expect, type Page } from '@playwright/test'
import { decodeJwt, importJWK, type JWK, SignJWT } from 'jose'
import {
  AUTH_ORIGIN,
  CLAUDE_CALLBACK,
  CLAUDE_CLIENT_ID,
  ISSUER,
  type Lecturer,
  MCP_URL,
  runSecrets,
} from './environment.js'

export class TestClientProvider implements OAuthClientProvider {
  authorizationUrl?: URL
  private client?: OAuthClientInformationMixed
  private discovery?: OAuthDiscoveryState
  private verifier = ''
  private stored?: OAuthTokens
  private readonly expectedState = randomBytes(16).toString('hex')

  constructor(
    readonly clientMetadataUrl: string,
    readonly redirectUrl: string
  ) {}

  get clientMetadata(): OAuthClientMetadata {
    return { client_name: 'MCP e2e', redirect_uris: [this.redirectUrl] }
  }
  state() {
    return this.expectedState
  }
  clientInformation() {
    return this.client
  }
  saveClientInformation(client: OAuthClientInformationMixed) {
    this.client = client
  }
  tokens() {
    return this.stored
  }
  saveTokens(tokens: OAuthTokens) {
    this.stored = tokens
  }
  // The SDK calls this when the server refuses the stored credentials.
  invalidateCredentials(scope: string) {
    if (scope === 'tokens' || scope === 'all') this.stored = undefined
  }
  discoveryState() {
    return this.discovery
  }
  saveDiscoveryState(state: OAuthDiscoveryState) {
    this.discovery = state
  }
  redirectToAuthorization(url: URL) {
    this.authorizationUrl = url
  }
  saveCodeVerifier(verifier: string) {
    this.verifier = verifier
  }
  codeVerifier() {
    return this.verifier
  }
}

export type Login = 'eduid' | 'delegated'

export async function acceptTerms(page: Page) {
  const button = page.getByTestId('eduid-login-button')
  // The page restores an earlier agreement shortly after it loads, so one
  // click may untick the box again.
  await expect(async () => {
    if (await button.isDisabled()) {
      await page.getByTestId('tos-checkbox').click()
    }
    await expect(button).toBeEnabled({ timeout: 1_000 })
  }).toPass()
}

/** Signs a lecturer in on the Klicker login page the browser is on. */
export async function signIn(
  page: Page,
  lecturer: Lecturer,
  login: Login = 'eduid'
) {
  await acceptTerms(page)
  if (login === 'eduid') {
    await page.getByTestId('eduid-login-button').click()
    await page.getByTestId(`mock-eduid-${lecturer.shortname}`).click()
    return
  }
  await page.getByTestId('delegated-login-button').click()
  await page.getByTestId('identifier-field').fill(lecturer.shortname)
  await page.getByTestId('password-field').fill(lecturer.password)
  await page.getByRole('button', { name: 'Sign in with Delegation' }).click()
}

/**
 * Follows an authorization request in the browser until the client's callback
 * receives the answer, and returns the callback's parameters.
 */
export async function authorizeInBrowser(
  browser: Page,
  authorizationUrl: URL,
  lecturer: Lecturer,
  options: { decision?: 'allow' | 'deny' } = {}
): Promise<URLSearchParams> {
  // A tab of its own, as a client opens one. It shares the browser's session.
  const page = await browser.context().newPage()
  const redirectUri = authorizationUrl.searchParams.get('redirect_uri') ?? ''
  const callback = page
    .waitForRequest((request) => request.url().startsWith(`${redirectUri}?`))
    .then((request) => new URL(request.url()).searchParams)
  // The step that awaits the callback reports a failure, not this handler.
  callback.catch(() => {})

  const loginButton = page.getByTestId('eduid-login-button')
  const decision = page.getByTestId(
    `oauth-consent-${options.decision ?? 'allow'}`
  )
  // The callback of the hosted client does not resolve, which ends the
  // navigation with an error once the request was made.
  await page.goto(authorizationUrl.href).catch((error: Error) => {
    if (!error.message.includes('ERR_NAME_NOT_RESOLVED')) throw error
  })
  const nextStep = () =>
    Promise.race([
      callback.then(() => 'callback' as const),
      loginButton.waitFor().then(() => 'login' as const),
      decision.waitFor().then(() => 'consent' as const),
    ])

  let step = await nextStep()
  if (step === 'login') {
    await signIn(page, lecturer)
    step = await Promise.race([
      callback.then(() => 'callback' as const),
      decision.waitFor().then(() => 'consent' as const),
    ])
  }
  if (step === 'consent') await decision.click({ noWaitAfter: true })
  // The tab stays open: closing it while the browser still opens a loopback
  // callback can hang. It ends with the test's browser context.
  return callback
}

export interface ConnectOptions {
  clientId?: string
  redirectUri?: string
}

/** Connects the official MCP client, with sign-in and consent when asked. */
export async function connectClient(
  page: Page,
  lecturer: Lecturer,
  options: ConnectOptions = {}
) {
  const provider = new TestClientProvider(
    options.clientId ?? CLAUDE_CLIENT_ID,
    options.redirectUri ?? CLAUDE_CALLBACK
  )
  const url = new URL(MCP_URL)
  const client = new Client({ name: 'mcp-oauth-e2e', version: '1.0.0' })
  const first = new StreamableHTTPClientTransport(url, {
    authProvider: provider,
  })
  await expect(client.connect(first)).rejects.toThrow(UnauthorizedError)
  if (!provider.authorizationUrl) throw new Error('No authorization request')

  const parameters = await authorizeInBrowser(
    page,
    provider.authorizationUrl,
    lecturer
  )
  expect(parameters.get('state')).toBe(provider.state())
  await first.finishAuth(parameters)
  await client.connect(
    new StreamableHTTPClientTransport(url, { authProvider: provider })
  )

  const tokens = provider.tokens()
  if (!tokens) throw new Error('No tokens')
  return { client, provider, tokens, claims: decodeJwt(tokens.access_token) }
}

/** Connects again with the tokens of an earlier connection. */
export async function reconnectClient(provider: TestClientProvider) {
  const client = new Client({ name: 'mcp-oauth-e2e', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      authProvider: provider,
    })
  )
  return client
}

/** Connects the official MCP client with a token it already has. */
export async function connectWithToken(token: string) {
  const client = new Client({ name: 'mcp-oauth-e2e', version: '1.0.0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      authProvider: { token: async () => token },
    })
  )
  return client
}

/** Calls a tool and returns the JSON value in its text answer. */
export async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {}
) {
  const result = await client.callTool({ name, arguments: args })
  const content = result.content as { type: string; text?: string }[]
  const text = content.find(({ type }) => type === 'text')?.text
  return JSON.parse(text ?? 'null')
}

/** An authorization request as a client would build it, with overrides. */
export function authorizationRequest(
  overrides: Record<string, string | null> = {}
) {
  const verifier = randomBytes(32).toString('base64url')
  const url = new URL(`${ISSUER}/auth`)
  const parameters: Record<string, string | null> = {
    client_id: CLAUDE_CLIENT_ID,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    redirect_uri: CLAUDE_CALLBACK,
    resource: MCP_URL,
    response_type: 'code',
    scope: 'manage:read',
    state: randomBytes(16).toString('hex'),
    ...overrides,
  }
  for (const [name, value] of Object.entries(parameters)) {
    if (value !== null) url.searchParams.set(name, value)
  }
  return { url, verifier }
}

export async function redeemCode(code: string, verifier: string | null) {
  const response = await fetch(`${ISSUER}/token`, {
    body: new URLSearchParams({
      client_id: CLAUDE_CLIENT_ID,
      code,
      grant_type: 'authorization_code',
      redirect_uri: CLAUDE_CALLBACK,
      resource: MCP_URL,
      ...(verifier ? { code_verifier: verifier } : {}),
    }),
    method: 'POST',
  })
  return { body: await response.json(), status: response.status }
}

/**
 * An access token signed with the authorization server's own key. Without
 * overrides the MCP server accepts it, so a refusal is down to the override.
 */
export async function signAccessToken(
  lecturer: Lecturer,
  overrides: {
    audience?: string
    expiresAt?: number
    issuer?: string
    type?: string
  } = {}
) {
  const jwk = JSON.parse(runSecrets().signingJwk) as JWK
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({ client_id: CLAUDE_CLIENT_ID, scope: 'manage:read' })
    .setProtectedHeader({
      alg: 'ES256',
      kid: jwk.kid,
      typ: overrides.type ?? 'at+jwt',
    })
    .setIssuer(overrides.issuer ?? ISSUER)
    .setAudience(overrides.audience ?? MCP_URL)
    .setSubject(lecturer.userId)
    .setIssuedAt(now - 1800)
    .setExpirationTime(overrides.expiresAt ?? now + 300)
    .sign(await importJWK(jwk, 'ES256'))
}

/** Sends `tools/list` without an MCP client, to see the plain HTTP answer. */
export function requestMcp(
  token?: string,
  body?: Record<string, unknown>,
  url = MCP_URL
) {
  return fetch(url, {
    body: JSON.stringify({
      id: 1,
      jsonrpc: '2.0',
      method: 'tools/list',
      params: {},
      ...body,
    }),
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    method: 'POST',
  })
}

/** Opens the Klicker login page, which a sign-in then returns to. */
export async function openLoginPage(page: Page) {
  const url = new URL(AUTH_ORIGIN)
  url.searchParams.set('redirectTo', url.href)
  await page.goto(url.href)
}
