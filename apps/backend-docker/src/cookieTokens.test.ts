import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { firstVerifiedSession, readCookieValues } from './cookieTokens.js'

const verifyOnly = (valid: string) => async (token: string) => {
  if (token !== valid) throw new Error('invalid token')
  return { sub: 'student' }
}

describe('readCookieValues', () => {
  it('returns duplicate values in header order', () => {
    assert.deepEqual(
      readCookieValues(
        'a=1; participant_token=old; b=2; participant_token=new',
        'participant_token'
      ),
      ['old', 'new']
    )
  })

  it('unwraps a quoted value', () => {
    assert.deepEqual(
      readCookieValues('participant_token="abc"', 'participant_token'),
      ['abc']
    )
  })

  it('returns no values without a header', () => {
    assert.deepEqual(readCookieValues(undefined, 'participant_token'), [])
  })
})

describe('firstVerifiedSession', () => {
  it('skips an expired duplicate that comes first', async () => {
    assert.deepEqual(
      await firstVerifiedSession(['old', 'new'], verifyOnly('new')),
      { sub: 'student' }
    )
  })

  it('keeps the user anonymous when none verifies', async () => {
    assert.equal(
      await firstVerifiedSession(['old', 'older'], verifyOnly('new')),
      null
    )
  })
})
