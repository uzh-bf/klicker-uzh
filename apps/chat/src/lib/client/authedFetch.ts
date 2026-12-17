'use client'

import { createAuthedFetch } from '@klicker-uzh/util/client-auth'
import {
  PARTICIPANT_DATA_USE_COMPLETION_REQUIRED,
  PARTICIPANT_DATA_USE_DISCLOSURE_CHANGED,
} from '@/src/lib/dataUse'
import { CHAT_GUEST_SESSION_STORAGE_KEY } from '../../hooks/useChatGuestTokenBootstrap'
import { PWA_CHAT_EMBED_SESSION_STORAGE_KEY } from '../pwaEmbedAuth'

/**
 * `fetch` wrapper that attaches `Authorization: Bearer <token>` from
 * sessionStorage when the chat-owned cookie is unavailable (CHIPS-unsupported
 * browsers in LMS iframes). On cookie-friendly browsers, sessionStorage stays
 * empty and this is a pass-through to native `fetch`.
 */
const fetchWithSession = createAuthedFetch([
  PWA_CHAT_EMBED_SESSION_STORAGE_KEY,
  CHAT_GUEST_SESSION_STORAGE_KEY,
])

// A fresh document loads the current notice and bundle while retaining the
// participant's session. Never replay the rejected write on the new page.
export const authedFetch: typeof fetch = async (input, init) => {
  const response = await fetchWithSession(input, init)
  if (
    typeof window !== 'undefined' &&
    (response.status === 403 || response.status === 412)
  ) {
    const body = await response
      .clone()
      .json()
      .catch(() => null)
    if (
      (response.status === 403 &&
        body?.error === PARTICIPANT_DATA_USE_COMPLETION_REQUIRED) ||
      (response.status === 412 &&
        body?.error === PARTICIPANT_DATA_USE_DISCLOSURE_CHANGED)
    ) {
      window.location.reload()
      throw new Error('Reloading participant data-use notice')
    }
  }
  return response
}
