import { createHmac } from 'crypto'
import { signJWT, verifyJWT } from './jwt.js'

export const ACTIVITY_TEAM_TOKEN_COOKIE = 'escape_team_token'
const ACTIVITY_TEAM_MEMBER_ROLE = 'ACTIVITY_TEAM_MEMBER'

// An anonymous seat in one team of one Group Activity escape room.
export interface ActivityTeamMemberIdentity {
  memberId: string
  teamId: string
  groupActivityId: string
  // set on a verified token, in milliseconds
  expiresAt?: number
}

// Purpose-scoped key: a team token never verifies where a participant or
// lecturer token is expected, and neither of those verifies here.
function getActivityTeamSecret(appSecret: string) {
  if (!appSecret) throw new Error('APP_SECRET is required')
  return createHmac('sha256', appSecret)
    .update('activity-team-token')
    .digest('hex')
}

export async function signActivityTeamToken(
  { memberId, teamId, groupActivityId }: ActivityTeamMemberIdentity,
  expiresAt: Date,
  appSecret: string
): Promise<string> {
  return signJWT(
    {
      sub: memberId,
      role: ACTIVITY_TEAM_MEMBER_ROLE,
      groupActivityId,
      teamId,
    },
    getActivityTeamSecret(appSecret),
    { expiresIn: Math.floor(expiresAt.getTime() / 1000) }
  )
}

// Returns null for a missing, expired, forged or foreign token.
export async function verifyActivityTeamToken(
  token: string | undefined,
  appSecret: string
): Promise<ActivityTeamMemberIdentity | null> {
  if (!token) return null
  try {
    const payload = await verifyJWT(token, getActivityTeamSecret(appSecret), {
      logFailure: false,
    })
    if (
      payload.role !== ACTIVITY_TEAM_MEMBER_ROLE ||
      typeof payload.sub !== 'string' ||
      typeof payload.teamId !== 'string' ||
      typeof payload.groupActivityId !== 'string'
    ) {
      return null
    }
    return {
      memberId: payload.sub,
      teamId: payload.teamId,
      groupActivityId: payload.groupActivityId,
      expiresAt: payload.exp ? payload.exp * 1000 : undefined,
    }
  } catch {
    return null
  }
}
