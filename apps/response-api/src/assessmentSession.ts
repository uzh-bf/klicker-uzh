import { UserLoginScope } from '@klicker-uzh/prisma/client'
import { COOKIE_NAMES, cookieName } from '@klicker-uzh/util'
import type { ResponseServerDependencies } from './server.js'

type AssessmentSession =
  | { participantId: string }
  | { error: 'missing_invalid_assessment_cookie' | 'invalid_assessment_cookie' }

export async function assessmentSession(
  header: string | undefined,
  {
    appSecret,
    authOrigin,
    verifyToken,
  }: Pick<
    ResponseServerDependencies,
    'appSecret' | 'authOrigin' | 'verifyToken'
  >
): Promise<AssessmentSession> {
  const prefix = `${cookieName(COOKIE_NAMES.NEXT_AUTH_PARTICIPANT_SESSION)}=`
  const tokens = new Set<string>()
  for (const entry of header?.split(';') ?? []) {
    const pair = entry.trim()
    if (pair.startsWith(prefix)) tokens.add(pair.slice(prefix.length))
  }

  // A response must have one unambiguous identity, regardless of cookie order.
  const [token] = tokens
  if (!token || tokens.size !== 1) {
    return { error: 'missing_invalid_assessment_cookie' }
  }

  if (!appSecret || !authOrigin) return { error: 'invalid_assessment_cookie' }
  try {
    const user = await verifyToken(token, appSecret, {
      issuer: authOrigin,
      logFailure: false,
    })
    if (
      typeof user.sub !== 'string' ||
      !user.sub ||
      user.role !== 'PARTICIPANT' ||
      user.scope !== UserLoginScope.EDUID
    ) {
      return { error: 'missing_invalid_assessment_cookie' }
    }
    return { participantId: user.sub }
  } catch {
    return { error: 'invalid_assessment_cookie' }
  }
}
