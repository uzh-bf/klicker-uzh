import { UserLoginScope } from '@klicker-uzh/prisma/client'
import { COOKIE_NAMES, cookieName, verifyJWT } from '@klicker-uzh/util'

type AssessmentSession =
  | { participantId: string }
  | { error: 'missing_invalid_assessment_cookie' | 'invalid_assessment_cookie' }

type VerifyOptions = { issuer: string; logFailure: false }

export type AssessmentSessionVerifier = {
  secret?: string
  issuer?: string
  verify?: (
    token: string,
    secret: string,
    options: VerifyOptions
  ) => Promise<{ sub?: unknown; role?: unknown; scope?: unknown }>
}

export async function assessmentSession(
  header: string | undefined,
  {
    secret = process.env.APP_SECRET,
    issuer = process.env.APP_ORIGIN_AUTH,
    verify = verifyJWT,
  }: AssessmentSessionVerifier = {}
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

  if (!secret || !issuer) return { error: 'invalid_assessment_cookie' }
  try {
    const user = await verify(token, secret, { issuer, logFailure: false })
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
