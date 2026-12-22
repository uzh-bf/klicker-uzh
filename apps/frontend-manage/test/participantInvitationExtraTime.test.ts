import assert from 'node:assert/strict'
import {
  MAX_EXTRA_TIME_MINUTES,
  parseExtraTimeInput,
} from '../src/components/courses/participantInvitations/extraTime.ts'

assert.deepEqual(parseExtraTimeInput(''), { ok: true, minutes: null })
assert.deepEqual(parseExtraTimeInput('  '), { ok: true, minutes: null })
assert.deepEqual(parseExtraTimeInput('0'), { ok: true, minutes: null })
assert.deepEqual(parseExtraTimeInput(' 15 '), { ok: true, minutes: 15 })
assert.deepEqual(parseExtraTimeInput(String(MAX_EXTRA_TIME_MINUTES)), {
  ok: true,
  minutes: MAX_EXTRA_TIME_MINUTES,
})
assert.deepEqual(parseExtraTimeInput(String(MAX_EXTRA_TIME_MINUTES + 1)), {
  ok: false,
})
assert.deepEqual(parseExtraTimeInput('-5'), { ok: false })
assert.deepEqual(parseExtraTimeInput('7.5'), { ok: false })
assert.deepEqual(parseExtraTimeInput('abc'), { ok: false })
