import * as DB from '@klicker-uzh/prisma/client'
import type { Context } from './context.js'

// Resolves the anonymous team seat of the request for one activity. The token
// alone is not enough: a removed team or seat, or a token of another activity,
// yields null.
export async function getActiveActivityTeamMember(
  ctx: Pick<Context, 'prisma' | 'activityTeamMember'>,
  groupActivityId: string
) {
  const member = ctx.activityTeamMember
  if (!member || member.groupActivityId !== groupActivityId) return null
  return ctx.prisma.activityTeamMember.findFirst({
    where: {
      id: member.memberId,
      teamId: member.teamId,
      team: {
        groupActivityId,
        groupActivity: {
          isDeleted: false,
          escapeTeamSource: DB.EscapeTeamSource.ACTIVITY_TEAMS,
        },
      },
    },
    include: { team: { include: { _count: { select: { members: true } } } } },
  })
}
