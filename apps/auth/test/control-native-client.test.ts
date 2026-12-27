import { SESSION_MAX_AGE_SECONDS } from '@klicker-uzh/util/client-auth'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const nativeRouter = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/router', () => ({ default: nativeRouter }))

const native = vi.hoisted(() => ({
  authenticate: vi.fn(),
  cancel: vi.fn(),
  isNewInstallation: vi.fn(),
  markInstalled: vi.fn(),
}))
const storage = vi.hoisted(() => ({
  setKeyPrefix: vi.fn(),
  setSynchronize: vi.fn(),
  setDefaultKeychainAccess: vi.fn(),
  getItem: vi.fn(),
  clear: vi.fn(),
  remove: vi.fn(),
  set: vi.fn(),
}))
vi.mock('../../frontend-control/node_modules/@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  registerPlugin: () => native,
}))
vi.mock(
  '../../frontend-control/node_modules/@aparajita/capacitor-secure-storage',
  () => ({
    KeychainAccess: { whenUnlockedThisDeviceOnly: 1 },
    SecureStorage: storage,
  })
)

interface SyntheticSessionOptions {
  iat?: number
  lifetime?: number
  header?: Record<string, unknown>
  claims?: Record<string, unknown>
  expires_at?: number
}

const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url')

function syntheticSession(options: SyntheticSessionOptions = {}) {
  const defaultIat = Math.floor(Date.now() / 1000)
  const iat =
    typeof options.claims?.iat === 'number'
      ? options.claims.iat
      : (options.iat ?? defaultIat)
  const exp =
    typeof options.claims?.exp === 'number'
      ? options.claims.exp
      : iat + (options.lifetime ?? SESSION_MAX_AGE_SECONDS)
  const token = [
    encode({
      alg: 'HS256',
      typ: 'control-native+jwt',
      ...options.header,
    }),
    encode({
      iss: 'https://auth.example.invalid',
      aud: 'control-graphql',
      purpose: 'lecturer-control',
      role: 'USER',
      scope: 'SESSION_EXEC',
      source: { kind: 'institutional', id: 'account-1' },
      iat,
      exp,
      ...options.claims,
    }),
    'synthetic_signature',
  ].join('.')
  return {
    access_token: token,
    expires_at: options.expires_at ?? exp * 1000,
  }
}

const importClient = () =>
  import('../../frontend-control/src/lib/nativeSession')

beforeEach(() => {
  vi.resetModules()
  vi.useRealTimers()
  vi.stubEnv('NEXT_PUBLIC_CONTROL_BUNDLE', 'true')
  vi.stubEnv('NEXT_PUBLIC_AUTH_URL', 'https://auth.example.invalid')
  vi.stubGlobal('window', { dispatchEvent: vi.fn() })
  vi.stubGlobal('fetch', vi.fn())
  nativeRouter.push.mockReset()

  native.authenticate.mockReset()
  native.cancel.mockReset().mockResolvedValue(undefined)
  native.isNewInstallation.mockReset().mockResolvedValue({ isNew: false })
  native.markInstalled.mockReset().mockResolvedValue(undefined)
  storage.setKeyPrefix.mockReset().mockResolvedValue(undefined)
  storage.setSynchronize.mockReset().mockResolvedValue(undefined)
  storage.setDefaultKeychainAccess.mockReset().mockResolvedValue(undefined)
  storage.getItem.mockReset().mockResolvedValue(null)
  storage.clear.mockReset().mockResolvedValue(undefined)
  storage.remove.mockReset().mockResolvedValue(undefined)
  storage.set.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function mockNativeSignIn(issued: ReturnType<typeof syntheticSession>) {
  let state = ''
  native.authenticate.mockImplementation(async () => ({
    url: `ch.uzh.klicker.control:/auth/callback?state=${state}&code=${'h'.repeat(43)}`,
  }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const action = url.split('/').at(-1)!
      if (action === 'start') {
        state = JSON.parse(String(init.body)).state
        return Response.json({
          transaction: 'i'.repeat(43),
          authorization_url: `https://auth.example.invalid/native/complete?transaction=${'i'.repeat(43)}`,
        })
      }
      return Response.json(issued)
    })
  )
}

test('native authentication works without newer AbortSignal helpers', async () => {
  vi.stubGlobal('AbortSignal', class {})
  const issued = syntheticSession()
  mockNativeSignIn(issued)
  const client = await importClient()
  try {
    await expect(client.loginNativeSession()).resolves.toBeUndefined()
    expect(client.nativeAccessToken()).toBe(issued.access_token)
  } finally {
    await client.clearNativeSession().catch(() => {})
  }
})

test('native authentication timeout aborts and releases its timer', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('AbortSignal', class {})
  let startSignal: AbortSignal | undefined
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      const action = url.split('/').at(-1)!
      if (action === 'cancel')
        return Promise.resolve(new Response(null, { status: 204 }))
      startSignal = init.signal as AbortSignal
      return new Promise<Response>((_resolve, reject) => {
        startSignal?.addEventListener(
          'abort',
          () => reject(new Error('timeout')),
          {
            once: true,
          }
        )
      })
    })
  )

  const client = await importClient()
  const login = client.loginNativeSession()
  const rejected = expect(login).rejects.toThrow('HANDOFF_UNCONFIRMED')
  try {
    await vi.waitFor(() => expect(startSignal).toBeDefined())
    await vi.advanceTimersByTimeAsync(10_000)
    await rejected
    expect(startSignal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    await client.clearNativeSession().catch(() => {})
  }
})

test.each([
  true,
  false,
])('dismissal is quiet only when transaction cleanup is confirmed (%s)', async (confirmed) => {
  const actions: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const action = url.split('/').at(-1)!
      actions.push(action)
      if (action === 'start')
        return Response.json({
          transaction: 'a'.repeat(43),
          authorization_url: `https://auth.example.invalid/native/complete?transaction=${'a'.repeat(43)}`,
        })
      return new Response(null, { status: confirmed ? 204 : 503 })
    })
  )
  native.authenticate.mockRejectedValue(
    Object.assign(new Error('dismissed'), { code: 'AUTH_CANCELLED' })
  )
  const client = await importClient()
  await expect(client.loginNativeSession()).rejects.toThrow(
    confirmed ? 'AUTH_CANCELLED' : 'HANDOFF_UNCONFIRMED'
  )
  expect(actions).toEqual(['start', 'cancel'])
  expect(client.nativeAccessToken()).toBeNull()
})

test('cancelling an unanswered start cannot confirm server cleanup', async () => {
  const client = await importClient()
  vi.mocked(fetch).mockImplementationOnce(
    (_url, init) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new Error('aborted'))
        )
      })
  )
  const result = expect(client.loginNativeSession()).rejects.toThrow(
    'HANDOFF_UNCONFIRMED'
  )
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
  await expect(client.cancelNativeLogin()).resolves.toBe(false)
  await result
  expect(native.authenticate).not.toHaveBeenCalled()
})

test('concurrent cancellation shares one transaction cleanup request', async () => {
  const actions: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const action = url.split('/').at(-1)!
      actions.push(action)
      if (action === 'start')
        return Response.json({
          transaction: 'b'.repeat(43),
          authorization_url: `https://auth.example.invalid/native/complete?transaction=${'b'.repeat(43)}`,
        })
      return new Response(null, { status: 204 })
    })
  )
  let dismiss!: (failure: Error) => void
  native.authenticate.mockImplementation(
    () =>
      new Promise((_resolve, reject) => {
        dismiss = reject
      })
  )
  const client = await importClient()
  const login = client.loginNativeSession()
  const rejected = expect(login).rejects.toThrow('AUTH_CANCELLED')
  await vi.waitFor(() => expect(native.authenticate).toHaveBeenCalledOnce())
  await Promise.all([client.cancelNativeLogin(), client.cancelNativeLogin()])
  dismiss(Object.assign(new Error('dismissed'), { code: 'AUTH_CANCELLED' }))
  await rejected
  expect(actions.filter((action) => action === 'cancel')).toHaveLength(1)
  expect(client.nativeAccessToken()).toBeNull()
})

test('a late exchange after cancellation is discarded without persistence', async () => {
  const actions: string[] = []
  const issued = syntheticSession()
  let state = ''
  let release!: (value: Response) => void
  native.authenticate.mockImplementation(async () => ({
    url: `ch.uzh.klicker.control:/auth/callback?state=${state}&code=${'c'.repeat(43)}`,
  }))
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      const action = url.split('/').at(-1)!
      actions.push(action)
      if (action === 'start') {
        state = JSON.parse(String(init.body)).state
        return Promise.resolve(
          Response.json({
            transaction: 'd'.repeat(43),
            authorization_url: `https://auth.example.invalid/native/complete?transaction=${'d'.repeat(43)}`,
          })
        )
      }
      if (action === 'exchange')
        return new Promise<Response>((resolve) => {
          release = resolve
        })
      return Promise.resolve(new Response(null, { status: 204 }))
    })
  )
  const client = await importClient()
  const login = client.loginNativeSession()
  const rejected = expect(login).rejects.toThrow('AUTH_CANCELLED')
  await vi.waitFor(() => expect(actions).toContain('exchange'))
  await client.cancelNativeLogin()
  release(Response.json(issued))
  await rejected
  expect(actions).toEqual(['start', 'exchange', 'cancel'])
  expect(storage.set).not.toHaveBeenCalled()
  expect(client.nativeAccessToken()).toBeNull()
})

test('cold restore accepts a credential issued the previous day', async () => {
  const issued = syntheticSession({
    iat: Math.floor(Date.now() / 1000) - 24 * 60 * 60,
  })
  storage.getItem.mockResolvedValue(JSON.stringify(issued))
  const client = await importClient()
  await expect(client.restoreNativeSession()).resolves.toBe(true)
  expect(client.nativeAccessToken()).toBe(issued.access_token)
})

test('clock-skewed issuance remains bounded by the claim lifetime', async () => {
  const issued = syntheticSession({
    iat: Math.floor(Date.now() / 1000) + 60,
  })
  storage.getItem.mockResolvedValue(JSON.stringify(issued))
  const client = await importClient()
  await expect(client.restoreNativeSession()).resolves.toBe(true)
  expect(client.nativeAccessToken()).toBe(issued.access_token)
})

test('the expiry timer rearms across the platform timeout limit', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
  const issued = syntheticSession()
  storage.getItem.mockResolvedValue(JSON.stringify(issued))
  const client = await importClient()
  await client.restoreNativeSession()
  expect(client.nativeAccessToken()).toBe(issued.access_token)
  expect(vi.getTimerCount()).toBe(1)

  await vi.advanceTimersByTimeAsync(0x7fffffff)
  expect(client.nativeAccessToken()).toBe(issued.access_token)
  expect(vi.getTimerCount()).toBe(1)

  await vi.advanceTimersByTimeAsync(SESSION_MAX_AGE_SECONDS * 1000 - 0x7fffffff)
  expect(client.nativeAccessToken()).toBeNull()
  expect(client.nativeSessionEndReason()).toBe('expired')
  expect(storage.remove).toHaveBeenCalledWith('session', false)
})

test('local logout never performs an HTTP request', async () => {
  const issued = syntheticSession({
    iat: Math.floor(Date.now() / 1000) - 60,
  })
  storage.getItem.mockResolvedValue(JSON.stringify(issued))
  const client = await importClient()
  await client.restoreNativeSession()
  const fetchMock = vi.mocked(fetch)

  await expect(client.logoutNativeSession()).resolves.toEqual({
    storageCleared: true,
  })
  expect(client.nativeAccessToken()).toBeNull()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('local logout reports storage failure while clearing memory', async () => {
  const issued = syntheticSession({
    iat: Math.floor(Date.now() / 1000) - 60,
  })
  storage.getItem.mockResolvedValue(JSON.stringify(issued))
  storage.remove.mockRejectedValue(new Error('keychain unavailable'))
  const client = await importClient()
  await client.restoreNativeSession()
  const fetchMock = vi.mocked(fetch)

  await expect(client.logoutNativeSession()).resolves.toEqual({
    storageCleared: false,
  })
  expect(client.nativeAccessToken()).toBeNull()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('old native credential storage is removed without fallback', async () => {
  storage.getItem.mockResolvedValue(
    JSON.stringify({
      access_token: `kcn1_${'e'.repeat(43)}`,
      expires_at: Date.now() + 60_000,
    })
  )
  const client = await importClient()
  await expect(client.restoreNativeSession()).resolves.toBe(false)
  expect(client.nativeAccessToken()).toBeNull()
  expect(storage.remove).toHaveBeenCalledWith('session', false)
})

test.each([
  {
    name: 'token type',
    session: () => syntheticSession({ header: { typ: 'JWT' } }),
  },
  {
    name: 'issuer',
    session: () =>
      syntheticSession({ claims: { iss: 'https://other.example.invalid' } }),
  },
  {
    name: 'audience',
    session: () => syntheticSession({ claims: { aud: 'other-graphql' } }),
  },
  {
    name: 'purpose',
    session: () => syntheticSession({ claims: { purpose: 'participant' } }),
  },
  {
    name: 'role',
    session: () => syntheticSession({ claims: { role: 'ADMIN' } }),
  },
  {
    name: 'scope',
    session: () => syntheticSession({ claims: { scope: 'FULL_ACCESS' } }),
  },
  {
    name: 'source',
    session: () =>
      syntheticSession({ claims: { source: { kind: 'unknown', id: 'x' } } }),
  },
  {
    name: 'expiry metadata',
    session: () => {
      const issued = syntheticSession()
      return { ...issued, expires_at: issued.expires_at + 1000 }
    },
  },
  {
    name: 'future iat',
    session: () =>
      syntheticSession({ iat: Math.floor(Date.now() / 1000) + 61 }),
  },
  {
    name: 'lifetime',
    session: () => syntheticSession({ lifetime: SESSION_MAX_AGE_SECONDS + 1 }),
  },
])('restore rejects invalid native JWT $name', async ({ session }) => {
  storage.getItem.mockResolvedValue(JSON.stringify(session()))
  const client = await importClient()
  await expect(client.restoreNativeSession()).resolves.toBe(false)
  expect(client.nativeAccessToken()).toBeNull()
  expect(storage.remove).toHaveBeenCalledWith('session', false)
})

test('exchange storage failure remains signed out and sends no revocation', async () => {
  const actions: string[] = []
  const issued = syntheticSession()
  let state = ''
  native.authenticate.mockImplementation(async () => ({
    url: `ch.uzh.klicker.control:/auth/callback?state=${state}&code=${'f'.repeat(43)}`,
  }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      const action = url.split('/').at(-1)!
      actions.push(action)
      if (action === 'start') {
        state = JSON.parse(String(init.body)).state
        return Response.json({
          transaction: 'g'.repeat(43),
          authorization_url: `https://auth.example.invalid/native/complete?transaction=${'g'.repeat(43)}`,
        })
      }
      if (action === 'exchange') return Response.json(issued)
      return new Response(null, { status: 204 })
    })
  )
  storage.set.mockRejectedValue(new Error('keychain unavailable'))
  const client = await importClient()
  await expect(client.loginNativeSession()).rejects.toThrow('STORAGE_FAILED')
  expect(actions).toEqual(['start', 'exchange', 'cancel'])
  expect(client.nativeAccessToken()).toBeNull()
})

test('secure storage read failure remains signed out', async () => {
  storage.getItem.mockRejectedValue(new Error('keychain unavailable'))
  const client = await importClient()
  await expect(client.restoreNativeSession()).rejects.toThrow('STORAGE_FAILED')
  expect(client.nativeAccessToken()).toBeNull()
})

async function nativeTransport() {
  vi.stubEnv(
    'NEXT_PUBLIC_CONTROL_API_URL',
    'https://api.example.invalid/api/graphql'
  )
  vi.stubGlobal('window', {
    dispatchEvent: vi.fn(),
    location: { pathname: '/', search: '?route=home&locale=en' },
  })
  const issued = syntheticSession()
  storage.getItem.mockResolvedValue(JSON.stringify(issued))
  const session = await importClient()
  await session.restoreNativeSession()
  const { useApollo } = await import('../../frontend-control/src/lib/apollo')
  let apollo!: ReturnType<typeof useApollo>
  function BindClient() {
    apollo = useApollo({ __APOLLO_STATE__: {} })
    return null
  }
  renderToStaticMarkup(createElement(BindClient))
  const { UserProfileDocument } = await import('@klicker-uzh/graphql/dist/ops')
  return { apollo, session, issued, UserProfileDocument }
}

test('native GraphQL transport sends its credential without browser cookies', async () => {
  const client = await nativeTransport()
  vi.mocked(fetch).mockImplementation(async () =>
    Response.json({ data: { userProfile: null } })
  )
  try {
    await client.apollo.query({ query: client.UserProfileDocument })
    const [, init] = vi.mocked(fetch).mock.calls[0]!
    expect(init?.credentials).toBe('omit')
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      `Bearer ${client.issued.access_token}`
    )
  } finally {
    client.apollo.stop()
    await client.session.clearNativeSession()
  }
})

test('sign-in waits for a pending keychain removal before storing the next session', async () => {
  const client = await importClient()
  storage.getItem.mockResolvedValue(JSON.stringify(syntheticSession()))
  await client.restoreNativeSession()
  let finishRemoval!: () => void
  storage.remove.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finishRemoval = resolve
      })
  )
  const logout = client.logoutNativeSession()
  await vi.waitFor(() => expect(finishRemoval).toBeDefined())
  const next = syntheticSession({ claims: { sub: 'next-account' } })
  mockNativeSignIn(next)
  const login = client.loginNativeSession()
  try {
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    finishRemoval()
    await logout
    await login
  }
  expect(client.nativeAccessToken()).toBe(next.access_token)
  await client.clearNativeSession()
})

test('a late unauthorized response cannot sign out a replacement account', async () => {
  const client = await nativeTransport()
  let respond!: (response: Response) => void
  vi.mocked(fetch).mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        respond = resolve
      })
  )
  const outcome = client.apollo
    .query({ query: client.UserProfileDocument })
    .catch(() => null)
  try {
    await vi.waitFor(() => expect(respond).toBeDefined())
    await client.session.logoutNativeSession()
    const next = syntheticSession({ claims: { sub: 'another-lecturer' } })
    mockNativeSignIn(next)
    await client.session.loginNativeSession()
    expect(next.access_token).not.toBe(client.issued.access_token)
    respond(Response.json({ errors: [{ message: 'Unauthorized' }] }))
    await outcome
    expect(client.session.nativeAccessToken()).toBe(next.access_token)
    expect(nativeRouter.push).not.toHaveBeenCalled()
  } finally {
    client.apollo.stop()
    await client.session.clearNativeSession()
  }
})

test('a confirmed native HTTP401 clears the credential and returns to login', async () => {
  const client = await nativeTransport()
  vi.mocked(fetch).mockImplementation(async () =>
    Response.json({ errors: [{ message: 'Unauthorized' }] }, { status: 401 })
  )
  const outcome = client.apollo
    .query({ query: client.UserProfileDocument })
    .catch(() => null)
  try {
    await vi.waitFor(() =>
      expect(client.session.nativeAccessToken()).toBeNull()
    )
    expect(nativeRouter.push).toHaveBeenCalledWith(
      expect.stringContaining('route=login')
    )
  } finally {
    client.apollo.stop()
    await outcome
    await client.session.clearNativeSession()
  }
})

test('native HTTP401 reports storage cleanup failure and preserves locale', async () => {
  const client = await nativeTransport()
  vi.stubGlobal('window', {
    dispatchEvent: vi.fn(),
    location: { pathname: '/', search: '?route=home&locale=de' },
  })
  storage.remove.mockRejectedValue(new Error('keychain unavailable'))
  storage.remove.mockClear()
  vi.mocked(fetch).mockImplementation(async () =>
    Response.json({ errors: [{ message: 'Unauthorized' }] }, { status: 401 })
  )
  const outcome = client.apollo
    .query({ query: client.UserProfileDocument })
    .catch(() => null)
  try {
    await vi.waitFor(() => expect(nativeRouter.push).toHaveBeenCalled())
    const target = nativeRouter.push.mock.calls[0]![0] as string
    const params = new URL(target, 'https://control.example.invalid')
      .searchParams
    expect(params.get('storage')).toBe('unavailable')
    expect(params.get('locale')).toBe('de')
    expect(client.session.nativeAccessToken()).toBeNull()
    expect(nativeRouter.push).toHaveBeenCalledTimes(1)
    expect(storage.remove).toHaveBeenCalledTimes(1)
  } finally {
    client.apollo.stop()
    await outcome
    storage.remove.mockResolvedValue(undefined)
    await client.session.clearNativeSession()
  }
})
