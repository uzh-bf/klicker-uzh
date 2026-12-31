import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { COOKIE_NAMES, cookieName, signJWT, verifyJWT } from '@klicker-uzh/util'
import { assessmentSession } from '../src/assessmentSession.js'

test('assessment identity requires a unique, verified participant session', async (t) => {
  const previous = { ...process.env }
  t.after(() => {
    process.env = previous
  })
  const secret = randomBytes(32).toString('hex')
  const issuer = 'https://auth.example.test'
  const auth = { appSecret: secret, authOrigin: issuer, verifyToken: verifyJWT }
  process.env.KLICKER_COOKIE_NAMESPACE = 'assessment-test'
  delete process.env.NEXT_PUBLIC_PREVIEW_ID

  const participant = { sub: 'student', role: 'PARTICIPANT', scope: 'EDUID' }
  const raw = COOKIE_NAMES.NEXT_AUTH_PARTICIPANT_SESSION
  const name = cookieName(raw)
  const token = await signJWT(participant, secret, { issuer })
  const valid = `${name}=${token}`
  const missing = { error: 'missing_invalid_assessment_cookie' }
  const invalid = { error: 'invalid_assessment_cookie' }
  assert.deepEqual(
    await assessmentSession(`other=x; ${valid}; unrelated=y`, auth),
    {
      participantId: participant.sub,
    }
  )
  for (const header of [
    undefined,
    `${raw}=${token}`,
    `other-${valid}`,
    `${name}=`,
    `${valid}; ${name}=other`,
    `${name}=other; ${valid}`,
  ]) {
    assert.deepEqual(await assessmentSession(header, auth), missing)
  }
  for (const claims of [{ role: 'USER' }, { scope: 'OTP' }, { sub: '' }]) {
    const wrong = await signJWT({ ...participant, ...claims }, secret, {
      issuer,
    })
    assert.deepEqual(await assessmentSession(`${name}=${wrong}`, auth), missing)
  }
  for (const wrong of [
    'malformed',
    await signJWT(participant, randomBytes(32).toString('hex'), { issuer }),
    await signJWT(participant, secret, {
      issuer: 'https://other.example.test',
    }),
    await signJWT(participant, secret, { issuer, expiresIn: '-1h' }),
  ]) {
    assert.deepEqual(await assessmentSession(`${name}=${wrong}`, auth), invalid)
  }
  assert.deepEqual(
    await assessmentSession(valid, { ...auth, authOrigin: undefined }),
    invalid
  )
})
