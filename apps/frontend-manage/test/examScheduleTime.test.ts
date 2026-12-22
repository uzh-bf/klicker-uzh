import assert from 'node:assert/strict'
import {
  fromZonedInputValue,
  toZonedInputValue,
} from '../src/components/resources/chatbots/examScheduleTime.ts'

// Winter (UTC+1) and summer (UTC+2) in Zurich.
assert.equal(
  fromZonedInputValue('2026-12-16T08:00'),
  '2026-12-16T07:00:00.000Z'
)
assert.equal(
  fromZonedInputValue('2026-06-16T08:00'),
  '2026-06-16T06:00:00.000Z'
)
assert.equal(toZonedInputValue('2026-12-16T07:00:00.000Z'), '2026-12-16T08:00')
assert.equal(toZonedInputValue('2026-06-16T06:00:00.000Z'), '2026-06-16T08:00')

// Round trip around the spring and autumn DST changes.
for (const wall of [
  '2026-03-29T01:30',
  '2026-03-29T03:30',
  '2026-10-25T03:30',
]) {
  const iso = fromZonedInputValue(wall)
  assert.ok(iso)
  assert.equal(toZonedInputValue(iso), wall)
}

assert.equal(fromZonedInputValue(''), null)
assert.equal(fromZonedInputValue('2026-12-16'), null)
assert.equal(toZonedInputValue(null), '')
assert.equal(toZonedInputValue('nonsense'), '')
