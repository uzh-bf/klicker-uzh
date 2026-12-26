/** The plain text of a stored chat message; other parts are left out. */
export function storedMessageText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter(
      (part): part is { type: 'text'; text: string } =>
        Boolean(part) &&
        typeof part === 'object' &&
        part.type === 'text' &&
        typeof part.text === 'string'
    )
    .map((part) => part.text)
    .join('')
}
