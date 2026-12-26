import type { ManageSuggestionTasks } from '@klicker-uzh/types'

type SuggestionsResult<T> =
  | { ok: true; suggestions: T }
  | { ok: false; error: 'RATE_LIMITED' | 'FAILED' }

/** The chat app answers these requests, because only it can call a model. */
export async function requestManageSuggestions<
  Task extends keyof ManageSuggestionTasks,
>(
  request: ManageSuggestionTasks[Task]['request'] & { task: Task },
  signal?: AbortSignal
): Promise<SuggestionsResult<ManageSuggestionTasks[Task]['response']>> {
  try {
    const response = await fetch(
      new URL('/api/manage/suggestions', process.env.NEXT_PUBLIC_CHAT_URL),
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal,
      }
    )
    if (response.ok) return { ok: true, suggestions: await response.json() }
    return {
      ok: false,
      error: response.status === 429 ? 'RATE_LIMITED' : 'FAILED',
    }
  } catch {
    return { ok: false, error: 'FAILED' }
  }
}
