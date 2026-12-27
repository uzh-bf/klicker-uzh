import {
  KeychainAccess,
  SecureStorage,
} from '@aparajita/capacitor-secure-storage'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { SESSION_MAX_AGE_SECONDS } from '@klicker-uzh/util/client-auth'

interface StoredSession {
  access_token: string
  expires_at: number
}
interface AuthBridge {
  authenticate(options: { url: string }): Promise<{ url: string }>
  cancel(): Promise<void>
  isNewInstallation(): Promise<{ isNew: boolean }>
  markInstalled(): Promise<void>
}
interface StartResponse {
  transaction: string
  authorization_url: string
}
const bridge = registerPlugin<AuthBridge>('ControlAuth')
const CLIENT = 'klicker-control-v1'
const CALLBACK = 'ch.uzh.klicker.control:/auth/callback'
const TOKEN_TYPE = 'control-native+jwt'
const AUDIENCE = 'control-graphql'
const MAX_TIMEOUT_MS = 0x7fffffff
const CLOCK_SKEW_SECONDS = 60
const isBundle = process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true'
export const isNativeControl = () => isBundle && Capacitor.isNativePlatform()
const authOrigin = () => {
  const url = new URL(
    process.env.NEXT_PUBLIC_AUTH_URL || 'https://auth.klicker.uzh.ch'
  )
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new Error('AUTH_CONFIGURATION')
  return url.origin
}
let session: StoredSession | null = null
let endReason: 'expired' | null = null
export const nativeSessionEndReason = () => endReason
let initializing: Promise<boolean> | undefined
let clearing: Promise<void> | undefined
let expiry: ReturnType<typeof setTimeout> | undefined
let attempt:
  | {
      startSent: boolean
      transaction?: string
      state: string
      cancelSecret: string
      cancelled: boolean
      controller: AbortController
      cancelling?: Promise<boolean>
    }
  | undefined
const changed = () => window.dispatchEvent(new Event('control-native-session'))
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)))
const hash = async (value: string) =>
  new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  )
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
const decodeJSON = (segment: string | undefined) => {
  if (!segment) return null
  try {
    const base64 = segment.replaceAll('-', '+').replaceAll('_', '/')
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
    const bytes = Uint8Array.from(binary, (character) =>
      character.charCodeAt(0)
    )
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}
const validSource = (value: unknown) => {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id)
    return false
  if (value.kind === 'institutional') return true
  return (
    value.kind === 'delegated' &&
    typeof value.passwordDigest === 'string' &&
    /^[a-f0-9]{64}$/.test(value.passwordDigest)
  )
}

function requestSignal(ms: number, external?: AbortSignal) {
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timer = setTimeout(abort, ms)

  if (external?.aborted) abort()
  else external?.addEventListener('abort', abort, { once: true })

  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer)
      external?.removeEventListener('abort', abort)
    },
  }
}

async function request<Result = unknown>(
  action: string,
  body: unknown,
  signal?: AbortSignal
): Promise<Result | null> {
  const requestAbort = requestSignal(10000, signal)
  try {
    const response = await fetch(`${authOrigin()}/api/native/${action}`, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      signal: requestAbort.signal,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
    if (!response.ok) {
      if (action === 'start' && response.status < 500 && attempt) {
        attempt.startSent = false
      }
      throw new Error('AUTH_FAILED')
    }
    return response.status === 204 ? null : ((await response.json()) as Result)
  } finally {
    requestAbort.done()
  }
}
function nativeSession(value: unknown, now = Date.now()): StoredSession | null {
  if (!isRecord(value)) return null
  const data = value
  if (
    typeof data.access_token !== 'string' ||
    typeof data.expires_at !== 'number' ||
    !Number.isSafeInteger(data.expires_at)
  )
    return null
  const segments = data.access_token.split('.')
  if (
    segments.length !== 3 ||
    segments.some((segment) => !segment || !/^[A-Za-z0-9_-]+$/.test(segment))
  )
    return null
  const header = decodeJSON(segments[0])
  const claims = decodeJSON(segments[1])
  if (!header || header.typ !== TOKEN_TYPE || !claims) return null
  let issuer: string
  try {
    issuer = authOrigin()
  } catch {
    return null
  }
  const seconds = Math.floor(now / 1000)
  if (
    claims.iss !== issuer ||
    claims.aud !== AUDIENCE ||
    claims.purpose !== 'lecturer-control' ||
    claims.role !== 'USER' ||
    (claims.scope !== 'SESSION_EXEC' && claims.scope !== 'READ_ONLY') ||
    !validSource(claims.source) ||
    typeof claims.iat !== 'number' ||
    typeof claims.exp !== 'number' ||
    !Number.isSafeInteger(claims.iat) ||
    !Number.isSafeInteger(claims.exp)
  )
    return null
  if (
    claims.iat > seconds + CLOCK_SKEW_SECONDS ||
    claims.exp <= seconds ||
    claims.exp <= claims.iat ||
    claims.exp - claims.iat > SESSION_MAX_AGE_SECONDS ||
    data.expires_at !== claims.exp * 1000 ||
    data.expires_at <= now
  )
    return null
  return { access_token: data.access_token, expires_at: data.expires_at }
}
function armExpiry(value: StoredSession) {
  const remaining = value.expires_at - Date.now()
  expiry = setTimeout(
    () => {
      if (session !== value) return
      const next = value.expires_at - Date.now()
      if (next > 0) {
        armExpiry(value)
        return
      }
      endReason = 'expired'
      void clearNativeSession().catch(() => {})
    },
    Math.min(Math.max(0, remaining), MAX_TIMEOUT_MS)
  )
}
function activate(value: StoredSession | null) {
  session = value
  if (value) endReason = null
  clearTimeout(expiry)
  if (value) armExpiry(value)
  changed()
}
export function nativeAccessToken() {
  if (!session) return null
  if (session.expires_at <= Date.now()) {
    endReason = 'expired'
    void clearNativeSession().catch(() => {})
    return null
  }
  return session.access_token
}
export async function restoreNativeSession() {
  if (!isNativeControl()) return false
  if (!initializing)
    initializing = (async () => {
      await SecureStorage.setKeyPrefix('klicker-control-v1_')
      await SecureStorage.setSynchronize(false)
      await SecureStorage.setDefaultKeychainAccess(
        KeychainAccess.whenUnlockedThisDeviceOnly
      )
      if ((await bridge.isNewInstallation()).isNew) {
        await SecureStorage.clear(false)
        await bridge.markInstalled()
      }
      const raw = await SecureStorage.getItem('session')
      let stored: unknown = null
      if (typeof raw === 'string') {
        try {
          stored = JSON.parse(raw)
        } catch {
          /* Invalid persisted credentials are removed below. */
        }
      }
      const restored = nativeSession(stored)
      if (!restored) {
        if (
          isRecord(stored) &&
          'expires_at' in stored &&
          typeof stored.expires_at === 'number' &&
          stored.expires_at <= Date.now()
        )
          endReason = 'expired'
        await SecureStorage.remove('session', false)
        activate(null)
        return false
      }
      activate(restored)
      return true
    })().catch(async () => {
      activate(null)
      try {
        await SecureStorage.remove('session', false)
      } catch {
        /* Remain signed out if secure storage is unavailable. */
      }
      initializing = undefined
      throw new Error('STORAGE_FAILED')
    })
  await initializing
  return Boolean(nativeAccessToken())
}
export async function clearNativeSession() {
  if (!clearing) {
    clearing = Promise.resolve()
      .then(async () => {
        await SecureStorage.remove('session', false)
      })
      .finally(() => {
        clearing = undefined
      })
    activate(null)
  }
  await clearing
}
export async function logoutNativeSession() {
  let storageCleared = true
  try {
    await clearNativeSession()
  } catch {
    storageCleared = false
  }
  return { storageCleared }
}
export async function cancelNativeLogin() {
  const current = attempt
  if (!current) return true
  if (!current.cancelling) {
    current.cancelled = true
    current.controller.abort()
    current.cancelling = (async () => {
      await bridge.cancel().catch(() => {})
      try {
        if (!current.transaction) return !current.startSent
        await request('cancel', {
          client_id: CLIENT,
          transaction: current.transaction,
          cancel_secret: current.cancelSecret,
        })
        return true
      } catch {
        return false
      }
    })()
  }
  return current.cancelling
}
export async function loginNativeSession() {
  if (!isNativeControl() || attempt) throw new Error('AUTH_UNAVAILABLE')
  const state = random(),
    verifier = random(),
    cancelSecret = random()
  const current = {
    startSent: false,
    transaction: undefined as string | undefined,
    state,
    cancelSecret,
    cancelled: false,
    controller: new AbortController(),
    cancelling: undefined as Promise<boolean> | undefined,
  }
  attempt = current
  try {
    await restoreNativeSession()
    // Do not let an earlier account's delayed removal erase the next login.
    if (clearing) {
      try {
        await clearing
      } catch {
        throw new Error('STORAGE_FAILED')
      }
    }
    if (session) {
      const result = await logoutNativeSession()
      if (!result.storageCleared) throw new Error('STORAGE_FAILED')
    }
    const digest = await hash(cancelSecret)
    const challenge = base64url(await hash(verifier))
    if (current.cancelled) throw new Error('AUTH_CANCELLED')
    current.startSent = true
    const created = await request<StartResponse>(
      'start',
      {
        client_id: CLIENT,
        state,
        challenge,
        cancel_digest: Array.from(digest, (b) =>
          b.toString(16).padStart(2, '0')
        ).join(''),
      },
      current.controller.signal
    )
    if (
      !created ||
      typeof created.authorization_url !== 'string' ||
      typeof created.transaction !== 'string'
    )
      throw new Error('AUTH_FAILED')
    const authorization = new URL(created.authorization_url)
    if (
      authorization.origin !== authOrigin() ||
      authorization.pathname !== '/native/complete' ||
      !/^[A-Za-z0-9_-]{43}$/.test(created.transaction) ||
      authorization.searchParams.getAll('transaction').length !== 1 ||
      authorization.searchParams.get('transaction') !== created.transaction
    )
      throw new Error('AUTH_FAILED')
    current.transaction = created.transaction
    if (current.cancelled) throw new Error('AUTH_CANCELLED')
    const result = await bridge.authenticate({ url: authorization.href })
    if (current.cancelled) throw new Error('AUTH_CANCELLED')
    const callback = new URL(result.url)
    const base = new URL(CALLBACK)
    if (
      callback.protocol !== base.protocol ||
      callback.host !== '' ||
      callback.pathname !== base.pathname ||
      callback.hash ||
      callback.searchParams.getAll('code').length !== 1 ||
      callback.searchParams.getAll('state').length !== 1 ||
      callback.searchParams.get('state') !== state ||
      !/^[A-Za-z0-9_-]{43}$/.test(callback.searchParams.get('code') ?? '')
    )
      throw new Error('AUTH_FAILED')
    const issued = nativeSession(
      await request(
        'exchange',
        {
          client_id: CLIENT,
          transaction: current.transaction,
          code: callback.searchParams.get('code'),
          verifier,
          state,
        },
        current.controller.signal
      )
    )
    if (!issued) throw new Error('AUTH_FAILED')
    if (current.cancelled) throw new Error('AUTH_CANCELLED')
    try {
      await SecureStorage.set(
        'session',
        { access_token: issued.access_token, expires_at: issued.expires_at },
        false,
        false,
        KeychainAccess.whenUnlockedThisDeviceOnly
      )
    } catch {
      throw new Error('STORAGE_FAILED')
    }
    if (current.cancelled) throw new Error('AUTH_CANCELLED')
    activate(issued)
  } catch (failure) {
    const cancelled =
      current.cancelled ||
      (failure instanceof Error && failure.message === 'AUTH_CANCELLED') ||
      (typeof failure === 'object' &&
        failure !== null &&
        'code' in failure &&
        failure.code === 'AUTH_CANCELLED')
    const confirmed = await cancelNativeLogin()
    await clearNativeSession().catch(() => {})
    throw new Error(
      !confirmed
        ? 'HANDOFF_UNCONFIRMED'
        : cancelled
          ? 'AUTH_CANCELLED'
          : failure instanceof Error && failure.message === 'STORAGE_FAILED'
            ? 'STORAGE_FAILED'
            : 'AUTH_FAILED'
    )
  } finally {
    if (attempt === current) attempt = undefined
  }
}
