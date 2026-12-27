import type {
  ManageSuggestionAvailability,
  ManageSuggestionTasks,
} from '@klicker-uzh/types'

type SuggestionsResult<T> =
  | { ok: true; suggestions: T }
  | { ok: false; error: 'RATE_LIMITED' | 'FAILED' }

function getSuggestionsUrl() {
  return new URL('/api/manage/suggestions', process.env.NEXT_PUBLIC_CHAT_URL)
}

let availability: Promise<ManageSuggestionAvailability> | undefined

/** Depends on the deployment only, so one successful answer is enough. */
export function getManageSuggestionAvailability() {
  availability ??= fetch(getSuggestionsUrl(), { credentials: 'include' })
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json()
    })
    .catch(() => {
      availability = undefined
      return { tags: false }
    })
  return availability
}

/** The chat app answers these requests, because only it can call a model. */
export async function requestManageSuggestions<
  Task extends keyof ManageSuggestionTasks,
>(
  request: ManageSuggestionTasks[Task]['request'] & { task: Task },
  signal?: AbortSignal
): Promise<SuggestionsResult<ManageSuggestionTasks[Task]['response']>> {
  try {
    const response = await fetch(getSuggestionsUrl(), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal,
    })
    if (response.ok) return { ok: true, suggestions: await response.json() }
    return {
      ok: false,
      error: response.status === 429 ? 'RATE_LIMITED' : 'FAILED',
    }
  } catch {
    return { ok: false, error: 'FAILED' }
  }
}
