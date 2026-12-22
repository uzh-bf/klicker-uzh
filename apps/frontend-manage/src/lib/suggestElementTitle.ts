const MAX_TITLE_LENGTH = 60

/** Derive a short library title from the plain text of a question. */
export function suggestElementTitle(plainText: string): string {
  const text = plainText.replace(/\s+/g, ' ').trim()
  if (text.length <= MAX_TITLE_LENGTH) return text

  const shortened = text.slice(0, MAX_TITLE_LENGTH - 1)
  const lastSpace = shortened.lastIndexOf(' ')

  // cut at a word boundary, unless this would drop most of the text
  return `${(
    lastSpace > MAX_TITLE_LENGTH / 2 ? shortened.slice(0, lastSpace) : shortened
  ).trimEnd()}…`
}
