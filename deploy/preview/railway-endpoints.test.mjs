import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { validateRedirectTarget } from '../../apps/auth/src/lib/redirectTarget.ts'
import {
  frontendEnvironment,
  validateFrontendEnvironment,
} from '../../packages/shared-components/src/deployment/server.mjs'
import {
  browserUrls,
  isolatedUrls,
} from '../../packages/shared-components/src/deployment/urls.mjs'
import { railwayRequest } from './railway.mjs'

const apps = ['auth', 'chat', 'pwa', 'manage', 'control']
const domain = 'pr-6720.preview.example.org'
const graphql = 'http://api:3000/api/graphql'
const input = { domain, apps, graphql }

test('the server accessor uses deployment settings only for isolated builds', () => {
  const app = new URL(
    '../../packages/shared-components/src/deployment/',
    import.meta.url
  )
  const check = (env, expected) => {
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
      import assert from 'node:assert/strict'
      import { publicUrls, serverGraphqlUrl } from './publicUrls.ts'
      import { validateDeployment } from './validateDeployment.ts'
      // Next catches a rejected instrumentation hook during server preparation.
      try {
        validateDeployment('pwa')
      } catch {
        process.exit(42)
      }
      assert.deepEqual([publicUrls.graphql, publicUrls.pwa, serverGraphqlUrl()],
        ${JSON.stringify(expected)})
      assert.equal(publicUrls.subscriptions,
        process.env.KLICKER_ENDPOINT_MODE
          ? 'wss://api.pr-6720.preview.example.org/api/graphql'
          : 'wss://api.example.org/api/graphql')
    `,
      ],
      { env: { ...env, NEXT_RUNTIME: 'nodejs' }, cwd: app, encoding: 'utf8' }
    )
    assert.ifError(result.error)
    return result
  }
  const isolated = frontendEnvironment('pwa', input)
  const env = { ...isolated, KLICKER_ENDPOINT_MODE: 'isolated-v1' }
  const urls = isolatedUrls(domain)
  const expected = [urls.graphql, urls.pwa, graphql]
  const success = check(env, expected)
  assert.equal(success.status, 0, success.stderr)
  for (const mismatch of [
    isolated,
    { ...env, COOKIE_DOMAIN: '' },
    { ...env, API_URL_SSR: 'https://api.klicker.uzh.ch/api/graphql' },
  ]) {
    const failure = check(mismatch, expected)
    assert.equal(failure.status, 1)
    assert.match(failure.stderr, /isolated|private GraphQL/)
  }
  const previous = check(
    {
      NEXT_PUBLIC_API_URL: 'https://api.example.org/api/graphql',
      NEXT_PUBLIC_PWA_URL: 'https://pwa.example.org',
      NEXT_PUBLIC_API_URL_SSR: 'http://server.example.org/api/graphql',
    },
    [
      'https://api.example.org/api/graphql',
      'https://pwa.example.org',
      'http://server.example.org/api/graphql',
    ]
  )
  assert.equal(previous.status, 0, previous.stderr)
})

test('disabled push skips the service worker even in a capable browser', async (t) => {
  const { determineInitialSubscriptionState } = await import(
    '../../packages/shared-components/src/utils/push.ts'
  )
  const previousKey = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const worker = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker')
  t.after(() => {
    if (previousKey === undefined)
      delete process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY
    else process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY = previousKey
    if (previousWindow)
      Object.defineProperty(globalThis, 'window', previousWindow)
    else delete globalThis.window
    if (worker) Object.defineProperty(navigator, 'serviceWorker', worker)
    else delete navigator.serviceWorker
  })
  globalThis.window = { PushManager: {} }
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    get() {
      throw new Error('registration requested')
    },
  })
  process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY = 'disabled'
  const state = await determineInitialSubscriptionState()
  assert.equal(state.disabled, true)
  assert.equal(state.reg, null)
  assert.equal(state.sub, null)
  process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY = 'configured'
  await assert.rejects(
    determineInitialSubscriptionState(),
    /registration requested/
  )
})

test('ordinary service settings and a browser agree without a deployment tool', () => {
  for (const suffix of [domain, 'other.sandbox.test']) {
    for (const app of apps) {
      const env = frontendEnvironment(app, { ...input, domain: suffix })
      validateFrontendEnvironment(app, env)
      assert.equal(env.COOKIE_DOMAIN, suffix)
      assert.equal(env.KLICKER_COOKIE_NAMESPACE, suffix.split('.')[0])
      const urls = browserUrls(new URL('https://' + app + '.' + suffix))
      assert.equal(urls.auth, env.APP_ORIGIN_AUTH)
      assert.equal(urls.pwa, env.APP_ORIGIN_PWA)
      assert.equal(urls.assessment, env.APP_ORIGIN_ASSESSMENT_PWA)
      assert.equal(urls.chat, env.APP_ORIGIN_CHAT)
      assert.equal(urls.graphql, env.APP_ORIGIN_API + '/api/graphql')
      assert.equal(
        urls.addResponse,
        'https://response-api.' + suffix + '/AddResponse'
      )
      assert.equal(
        urls.avatars,
        'https://azurite.' + suffix + '/klickerdev/avatars'
      )
      assert.deepEqual(urls, isolatedUrls(suffix))
      for (const address of Object.values(urls)) {
        const url = new URL(address)
        assert.equal(url.protocol, 'https:')
        assert.ok(url.hostname.endsWith('.' + suffix))
      }
      if (app !== 'auth') {
        assert.equal(
          app === 'chat' ? env.CHAT_GRAPHQL_ENDPOINT : env.API_URL_SSR,
          graphql
        )
      }
      for (const name of Object.keys(env)) {
        const incomplete = { ...env }
        delete incomplete[name]
        assert.throws(() => validateFrontendEnvironment(app, incomplete), name)
      }
    }
  }
})

test('malformed or deployed domains fail before requesting an image', () => {
  for (const zone of [
    'uzh.ch',
    'klicker.uzh.ch',
    'klicker-qa.bf-app.ch',
    'klicker.com',
    'preview.invalid',
    'preview.localhost',
    'preview.internal',
    'PREVIEW.test',
    'district.test.',
    'example.test/another',
    'site.test@allowed.test',
    'a..test',
    '.start.test',
    'x'.repeat(64) + '.test',
  ]) {
    assert.throws(
      () =>
        railwayRequest({
          generation: 'a'.repeat(24),
          revision: 'b'.repeat(40),
          zone,
        }),
      zone
    )
  }
  for (const origin of [
    'https://manage.klicker.uzh.ch',
    'http://auth.' + domain,
    'https://unknown.' + domain,
    'https://chat.' + domain + ':8443',
  ])
    assert.throws(() => browserUrls(new URL(origin)), origin)
})

test('refuse public GraphQL transport, missing audiences and conflicting settings', () => {
  for (const address of [
    'https://api.' + domain + '/api/graphql',
    'https://api.klicker.uzh.ch/api/graphql',
    'http://user@api:3000/api/graphql',
    'http://api:3000/api/graphql?redirect=other',
    'http://api:3000/graphql',
    'http://api:3000/api/graphql#other',
    'http://api.railway.internal.example.org/api/graphql',
  ])
    assert.throws(() =>
      frontendEnvironment('pwa', { ...input, graphql: address })
    )
  for (const address of [
    graphql,
    'https://api.default.svc.cluster.local/api/graphql',
    'http://api.railway.internal:3000/api/graphql',
  ]) {
    assert.equal(
      frontendEnvironment('chat', { ...input, graphql: address })
        .CHAT_GRAPHQL_ENDPOINT,
      address
    )
  }
  for (const [app, changed] of [
    ['auth', { AUTH_PWA_HOSTS: '' }],
    ['auth', { AUTH_LECTURER_ALLOWED_HOSTS: 'other.test' }],
    ['auth', { NEXTAUTH_URL: 'https://auth.other.preview.test' }],
    ['chat', { ALLOWED_FRAME_ANCESTORS: '*' }],
    ['chat', { CHAT_PUBLIC_URL: 'https://chat.other.example.test' }],
    ['manage', { NEXT_PUBLIC_API_URL_SSR: graphql }],
    ['pwa', { NEXT_PUBLIC_AUTH_URL: 'https://auth.other.test' }],
    ['pwa', { APP_ORIGIN_CHAT: 'https://chat.other.test' }],
    ['control', { KLICKER_COOKIE_NAMESPACE: 'other' }],
  ])
    assert.throws(() =>
      validateFrontendEnvironment(app, {
        ...frontendEnvironment(app, input),
        ...changed,
      })
    )
})

test('the deployment app list does not depend on profile order', () => {
  const reversed = frontendEnvironment('auth', {
    ...input,
    apps: apps.toReversed(),
  })
  assert.equal(
    reversed.KLICKER_PUBLIC_APPS,
    frontendEnvironment('auth', input).KLICKER_PUBLIC_APPS
  )
  assert.deepEqual(
    new Set(reversed.KLICKER_PUBLIC_APPS.split(',')),
    new Set(apps)
  )
})

test('a smaller selection leaves absent authentication audiences unreachable', () => {
  for (const [active, missing] of [
    [
      ['auth', 'manage'],
      ['AUTH_PWA_HOSTS', 'AUTH_STUDENT_ALLOWED_HOSTS'],
    ],
    [['auth', 'pwa'], ['AUTH_LECTURER_ALLOWED_HOSTS']],
  ]) {
    const env = frontendEnvironment('auth', { ...input, apps: active })
    validateFrontendEnvironment('auth', env)
    for (const key of missing) assert.equal(env[key], 'disabled.invalid')
    assert.throws(() =>
      validateFrontendEnvironment('auth', {
        ...env,
        KLICKER_PUBLIC_APPS: apps.join(','),
      })
    )
  }
  assert.throws(() =>
    frontendEnvironment('chat', { ...input, apps: ['auth', 'pwa'] })
  )
  assert.throws(() =>
    frontendEnvironment('chat', { ...input, apps: ['chat', 'auth'] })
  )
})

test('Auth rejects a live or neighboring deployment as a return target', () => {
  const auth = frontendEnvironment('auth', input)
  const allowed = auth.AUTH_LECTURER_ALLOWED_HOSTS.split(',')
  const valid = (url) =>
    validateRedirectTarget(url, allowed, { secure: true }).ok
  assert.ok(valid('https://manage.' + domain + '/quizzes?from=login'))
  assert.ok(!valid('https://manage.other.preview.example.org/'))
  assert.ok(!valid('https://manage.klicker.uzh.ch/'))
  assert.ok(!valid('http://manage.' + domain))
  assert.ok(!valid('https://pwa.' + domain))
})
