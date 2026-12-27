const BULLET = /^[-*•–]\s+/
const NUMBERING = /^\(?(\d{1,2})[.)]\s+/
const LETTERING = /^\(?([a-z])[.)]\s+/i

function isEnumeration(lines: string[], pattern: RegExp, first: number) {
  return lines.every((line, ix) => {
    const marker = line.match(pattern)?.[1]?.toLowerCase()
    if (!marker) return false
    const position = /\d/.test(marker)
      ? Number(marker)
      : marker.charCodeAt(0) - 'a'.charCodeAt(0)
    return position === first + ix
  })
}

/**
 * Splits a pasted list into answer options, one per line. List markers are only
 * removed when they enumerate the whole list, so that options such as
 * "3. Quartal" or "a) and b)" keep their text.
 */
export function parseAnswerOptionList(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  if (lines.length < 2) return lines

  const marker = lines.every((line) => BULLET.test(line))
    ? BULLET
    : isEnumeration(lines, NUMBERING, 1)
      ? NUMBERING
      : isEnumeration(lines, LETTERING, 0)
        ? LETTERING
        : undefined

  return (
    lines
      .map((line) => (marker ? line.replace(marker, '').trim() : line))
      .filter((line) => line.length > 0)
      // answer options are Markdown, where a leading ">" would start a quote
      .map((line) => (line.startsWith('>') ? `\\${line}` : line))
  )
}

export function isEmptyAnswerOption(value?: string | null) {
  const content = value?.trim()
  return !content || content === '<br>'
}
