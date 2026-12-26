import assert from 'node:assert/strict'
import test from 'node:test'
import { parseTestAccountCell } from '../src/components/courses/participantInvitations/testAccount.ts'

test('reads the mark, keeps it for an empty cell and refuses unclear values', () => {
  assert.deepEqual(parseTestAccountCell(' Yes '), {
    ok: true,
    isTestAccount: true,
  })
  assert.deepEqual(parseTestAccountCell('0'), {
    ok: true,
    isTestAccount: false,
  })
  assert.deepEqual(parseTestAccountCell(' '), {
    ok: true,
    isTestAccount: null,
  })
  assert.deepEqual(parseTestAccountCell('staff?'), { ok: false })
})
