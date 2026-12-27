import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { decodeJWT, verifyJWT } from '@klicker-uzh/util'

// The sources import each other with the .js names of the build output.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const isSource =
      specifier.startsWith('./') && context.parentURL?.includes('/lti/src/')
    return nextResolve(
      isSource ? specifier.replace(/\.js$/, '.ts') : specifier,
      context
    )
  },
})
process.env.COOKIE_DOMAIN = '.klicker.example'
process.env.DF_DOMAIN = 'df.example'

const { parseAudienceSecrets } = await import('../src/audienceSecrets.ts')
const { isAllowedLaunchHost, validateLaunchTarget } = await import(
  '../src/launchTarget.ts'
)
const { issueLaunchToken } = await import('../src/launchToken.ts')

const appSecret = 'synthetic-app-secret-for-test'
const audienceSecret = 'synthetic-audience-secret-for-test'
const issuer = 'https://lti.klicker.example'
const parseSecrets = (value) =>
  parseAudienceSecrets(JSON.stringify(value), {
    appSecret,
    isAllowedHost: isAllowedLaunchHost,
  })
const config = {
  appSecret,
  audienceSecrets: parseSecrets({ 'https://app.df.example': audienceSecret }),
  issuer,
}
const launch = (overrides = {}) => ({
  idToken: {
    user: {
      id: 'user-1',
      email: 'user@school.example',
      roles: ['urn:role:Instructor'],
    },
    launch: { custom: {}, context: { id: 'course-1', title: 'Course' } },
    ...overrides,
  },
})
const issue = (url, context = launch()) => {
  const result = validateLaunchTarget(url, 'query')
  assert.equal(result.ok, true)
  return issueLaunchToken(context, result.target, config)
}

test('a target without its own secret gets the full contract signed with APP_SECRET', async () => {
  const { jwt, signing } = await issue('https://pwa.klicker.example/course/1')
  assert.equal(signing, 'app')
  const claims = await verifyJWT(jwt, appSecret, { issuer })
  assert.equal(claims.exp - claims.iat, 5 * 60)
  const { exp, iat, ...rest } = claims
  assert.deepEqual(rest, {
    sub: 'user-1',
    email: 'user@school.example',
    scope: 'LTI1.3',
    iss: issuer,
    aud: 'https://pwa.klicker.example',
    context_id: 'course-1',
    context_title: 'Course',
    roles: ['urn:role:Instructor'],
  })
})

test('a target with its own secret gets a token Klicker does not accept', async () => {
  for (const url of [
    'https://app.df.example/start',
    'https://app.df.example./start',
  ]) {
    const { jwt, signing } = await issue(url)
    assert.equal(signing, 'audience')
    const claims = await verifyJWT(jwt, audienceSecret, { issuer })
    assert.equal(claims.aud, 'https://app.df.example')
    await assert.rejects(verifyJWT(jwt, appSecret, { logFailure: false }))
  }
})

test('an audience key with a trailing dot is refused', () => {
  assert.throws(() =>
    parseSecrets({ 'https://app.df.example.': audienceSecret })
  )
})

test('the largest accepted launch claims stay within the cookie limit', async () => {
  const course = '00000000-0000-4000-8000-000000000000'
  for (const char of ['a', '"', '\u8ab2']) {
    const fill = (bytes) => {
      const size = Buffer.byteLength(JSON.stringify(char)) - 2
      return char.repeat(Math.floor(bytes / size))
    }
    const { jwt } = await issue(
      `https://pwa.klicker.example/course/${course}/chatbot/${course}`,
      launch({
        user: {
          id: 'u'.repeat(255),
          email: 'e'.repeat(254),
          roles: Array(16).fill('r'.repeat(64)),
        },
        launch: { custom: {}, context: { id: fill(255), title: fill(255) } },
      })
    )
    const claims = decodeJWT(jwt)
    assert.ok(claims.context_id && claims.context_title)
    assert.ok(`lti-token=${jwt}`.length <= 4096)
  }
})

test('a context value above the byte limit is left out', async () => {
  const { jwt } = await issue(
    'https://pwa.klicker.example/',
    launch({
      launch: {
        custom: {},
        context: { id: 'course-1', title: '\u8ab2'.repeat(255) },
      },
    })
  )
  const claims = decodeJWT(jwt)
  assert.equal(claims.context_id, 'course-1')
  assert.equal(claims.context_title, undefined)
})
