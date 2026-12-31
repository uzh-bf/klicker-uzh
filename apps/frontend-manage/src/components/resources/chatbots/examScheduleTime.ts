// Exam times are always entered and shown in Zurich time, whatever the
// lecturer's browser time zone is, so the window matches the exam schedule.
export const EXAM_TIME_ZONE = 'Europe/Zurich'

const pad = (value: number) => String(value).padStart(2, '0')

function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date)
  const get = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value)
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  }
}

function zoneOffsetMs(date: Date, timeZone: string) {
  const p = zonedParts(date, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

/**
 * Formats an instant as the value of a datetime-local input in the given
 * zone (YYYY-MM-DDTHH:mm). An empty or invalid value gives ''.
 */
export function toZonedInputValue(
  value: string | null | undefined,
  timeZone: string = EXAM_TIME_ZONE
): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const p = zonedParts(date, timeZone)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`
}

/**
 * Reads a datetime-local value as wall-clock time in the given zone and
 * returns the instant as an ISO string, or null for an empty or invalid value.
 */
export function fromZonedInputValue(
  value: string,
  timeZone: string = EXAM_TIME_ZONE
): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const [, year, month, day, hour, minute] = match.map(Number)
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute)
  // Correct by the zone offset; a second pass settles DST transitions.
  let instant = wallAsUtc - zoneOffsetMs(new Date(wallAsUtc), timeZone)
  instant = wallAsUtc - zoneOffsetMs(new Date(instant), timeZone)
  return new Date(instant).toISOString()
}
