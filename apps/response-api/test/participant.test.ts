import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { signJWT } from '@klicker-uzh/util'
import { resolveParticipant } from '../src/participant.js'

const SECRET = 'test-secret'
const sign = (role: string, sub = 'p1', secret = SECRET) =>
  signJWT({ sub, role }, secret, { expiresIn: '1h' })

test('returns only the id and role of a verified participant', async () => {
  const cookie = `foo=bar; participant_token=${await sign('PARTICIPANT')}`
  assert.deepEqual(await resolveParticipant(cookie, SECRET), {
    sub: 'p1',
    role: 'PARTICIPANT',
  })
})

test('resolves a temporary participant', async () => {
  const cookie = `temporary_participant_token=${await sign('TEMPORARY_PARTICIPANT')}`
  assert.deepEqual(await resolveParticipant(cookie, SECRET), {
    sub: 'p1',
    role: 'TEMPORARY_PARTICIPANT',
  })
})

test('treats missing, forged, malformed and wrong-role tokens as anonymous', async () => {
  const temporary = `temporary_participant_token=${await sign('TEMPORARY_PARTICIPANT')}`
  const cookies = [
    undefined,
    'foo=bar',
    `participant_token=${await sign('PARTICIPANT', 'p1', 'other-secret')}`,
    `participant_token=${await sign('USER')}`,
    'participant_token=%E0%A4%A',
    // an invalid regular token does not fall back to the temporary one
    `participant_token=invalid; ${temporary}`,
  ]
  for (const cookie of cookies) {
    assert.equal(await resolveParticipant(cookie, SECRET), null)
  }
})
