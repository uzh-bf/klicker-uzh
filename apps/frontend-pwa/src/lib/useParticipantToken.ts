import { useRouter } from 'next/router'
import { useEffect } from 'react'
import type { ParticipantTokenSource } from './getParticipantToken'

export default function useParticipantToken({
  participantToken,
  cookiesAvailable,
  redirectTo,
  replaceTo,
  relayToServer,
  callback,
  tokenSource,
}: {
  participantToken?: string | null
  cookiesAvailable?: boolean
  replaceTo?: string
  relayToServer?: boolean
  redirectTo?: string
  callback?: () => void
  tokenSource?: ParticipantTokenSource
}) {
  const router = useRouter()

  useEffect(() => {
    if (!cookiesAvailable && typeof participantToken !== 'string') return

    const storedToken = sessionStorage.getItem('participant_token')
    let effectiveToken = storedToken
    let changed = false
    if (cookiesAvailable) {
      if (storedToken) {
        sessionStorage.removeItem('participant_token')
        changed = true
      }
      effectiveToken = null
    } else if (
      participantToken &&
      participantToken !== storedToken &&
      (!storedToken || tokenSource === 'lti')
    ) {
      // Only a verified launch may replace an established browser session.
      sessionStorage.setItem('participant_token', participantToken)
      effectiveToken = participantToken
      changed = true
    }

    if (replaceTo) {
      // SSR cannot read sessionStorage. Relay the reconciled identity only
      // when the destination needs it, keeping the visible course URL clean.
      const href =
        relayToServer && effectiveToken
          ? { pathname: replaceTo, query: { participantToken: effectiveToken } }
          : replaceTo
      void router.replace(href, replaceTo)
    } else if (changed && redirectTo) {
      const href = effectiveToken
        ? { pathname: redirectTo, query: { participantToken: effectiveToken } }
        : redirectTo
      void router.push(href, redirectTo)
    } else if (changed) {
      callback?.()
    }
  }, [
    participantToken,
    cookiesAvailable,
    tokenSource,
    replaceTo,
    relayToServer,
    redirectTo,
    callback,
    router,
  ])
}
