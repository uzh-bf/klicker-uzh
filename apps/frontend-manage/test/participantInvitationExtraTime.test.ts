import assert from 'node:assert/strict'
import {
  isExtraTimeHeader,
  MAX_EXTRA_TIME_MINUTES,
  parseExtraTimeCell,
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

// CSV cells: empty keeps the stored value, zero clears it
assert.deepEqual(parseExtraTimeCell(' '), { ok: true, minutes: null })
assert.deepEqual(parseExtraTimeCell('0'), { ok: true, minutes: 0 })
assert.deepEqual(parseExtraTimeCell('8'), { ok: true, minutes: 8 })
assert.deepEqual(parseExtraTimeCell('241'), { ok: false })
assert.deepEqual(parseExtraTimeCell('8 min'), { ok: false })
assert.equal(isExtraTimeHeader('extratimeminutes'), true)
assert.equal(isExtraTimeHeader('matriculationnumber'), false)
