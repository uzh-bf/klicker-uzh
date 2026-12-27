import type { ResponseParticipant } from '@klicker-uzh/types'
import { verifyJWT } from '@klicker-uzh/util'

function readCookie(header: string, name: string): string | undefined {
  const prefix = `${name}=`
  const pair = header
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
  return pair ? decodeURIComponent(pair.slice(prefix.length)) : undefined
}

/**
 * Resolves the participant of a regular live quiz response from the request
 * cookies. Returns null when the response has to be treated as anonymous.
 *
 * A regular participant token takes precedence. If it is present but not valid,
 * the temporary token is not used as a fallback.
 */
export async function resolveParticipant(
  cookieHeader: string | undefined,
  secret: string
): Promise<ResponseParticipant | null> {
  if (!cookieHeader) return null

  try {
    const token = readCookie(cookieHeader, 'participant_token')
    const role = token !== undefined ? 'PARTICIPANT' : 'TEMPORARY_PARTICIPANT'
    const candidate =
      token ?? readCookie(cookieHeader, 'temporary_participant_token')
    if (candidate === undefined) return null

    const payload = await verifyJWT(candidate, secret, { logFailure: false })
    return payload.role === role ? { sub: payload.sub, role } : null
  } catch (error) {
    console.warn(`Participant token rejected: ${String(error)}`)
    return null
  }
}
