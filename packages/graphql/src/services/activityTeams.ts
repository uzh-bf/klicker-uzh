import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import * as DB from '@klicker-uzh/prisma/client'
import type { StackResponseInput } from '@klicker-uzh/types'
import {
  ACTIVITY_TEAM_TOKEN_COOKIE,
  decrypt,
  encrypt,
  signActivityTeamToken,
} from '@klicker-uzh/util'
import { GraphQLError } from 'graphql'
import { getActiveActivityTeamMember } from '../lib/activityTeamMember.js'
import type {
  Context,
  ContextWithActivityTeamMember,
  ContextWithUser,
} from '../lib/context.js'
import {
  addEscapeRoomStageCounts,
  countEscapeRoomStageResults,
  getEscapeRoomStageResults,
  parseRetainedStageCounts,
} from './escapeRoomProgress.js'
import { getEscapeRoomEffectivePhase } from './escapeRooms.js'
import {
  getGroupEscapeRoomStages,
  submitActivityTeamStageResponse,
} from './groupEscapeRoomSubmissions.js'
import { getEscapeRoomStacksForTeam } from './groups.js'

export const MAX_ACTIVITY_TEAM_MEMBERS = 6
export const MAX_ACTIVITY_TEAMS = 200
export const ACTIVITY_TEAM_RETENTION_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000
const TEAM_CODE_LENGTH = 6
// Without I, L, O, 0 and 1, which are easily confused on a projector.
const TEAM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

// Failed PIN and code entries per window. A lecture hall often shares one
// address, so the address limit leaves room for typing errors; the activity
// limit also bounds guessing from many addresses.
const JOIN_FAILURE_WINDOW_SECONDS = 600
export const MAX_JOIN_FAILURES_PER_ADDRESS = 50
export const MAX_JOIN_FAILURES_PER_ACTIVITY = 500

const COUNT_JOIN_ATTEMPT = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
  return count
`
const RELEASE_JOIN_ATTEMPT = `
  if redis.call('EXISTS', KEYS[1]) == 1 then
    return redis.call('DECR', KEYS[1])
  end
  return 0
`

function teamError(message: string, code: string) {
  return new GraphQLError(message, { extensions: { code } })
}

function requireAppSecret() {
  const secret = process.env.APP_SECRET
  if (!secret) throw new GraphQLError('Activity teams are not configured')
  return secret
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  )
}

// ----- Join PIN -----

// Returns the encrypted PIN to store, or null to play without one.
export function encryptJoinPin(pin: string | null | undefined): string | null {
  const value = pin?.trim()
  if (!value) return null
  if (!/^[A-Za-z0-9]{4,12}$/.test(value)) {
    throw teamError(
      'The join PIN must have 4 to 12 letters or digits',
      'BAD_USER_INPUT'
    )
  }
  return encrypt(value)
}

export function decryptJoinPin(stored: string | null): string | null {
  return stored ? decrypt(stored) : null
}

function matchesJoinPin(stored: string, entered: string | null | undefined) {
  const digest = (value: string) =>
    createHash('sha256').update(value.trim().toUpperCase()).digest()
  return timingSafeEqual(digest(decrypt(stored)), digest(entered ?? ''))
}

// ----- Join limits -----

function getClientAddress(req: Context['req']): string {
  const header = (name: string) => {
    const value = req.headers?.[name]
    return Array.isArray(value) ? value.at(-1) : value
  }
  return (
    // Only the last entry comes from the ingress; clients can forge the others.
    header('x-forwarded-for')?.split(',').at(-1)?.trim() ||
    req.socket?.remoteAddress ||
    'unknown'
  )
}

// Runs a guarded check of an entered secret. Every entry reserves a slot
// before the check, so parallel guesses cannot pass the limit, and a correct
// entry gives its slot back. The address only appears as a salted hash.
async function withJoinLimit<T>(
  groupActivityId: string,
  ctx: Context,
  check: () => Promise<T>
): Promise<T> {
  const addressHash = createHmac('sha256', requireAppSecret())
    .update(`escape-join:${groupActivityId}:${getClientAddress(ctx.req)}`)
    .digest('hex')
  const limits = [
    {
      key: `escape-join:${groupActivityId}:${addressHash}`,
      max: MAX_JOIN_FAILURES_PER_ADDRESS,
    },
    {
      key: `escape-join:${groupActivityId}`,
      max: MAX_JOIN_FAILURES_PER_ACTIVITY,
    },
  ]
  const reserved: string[] = []
  const release = async () => {
    for (const key of reserved) {
      await ctx.redisExec.eval(RELEASE_JOIN_ATTEMPT, 1, key)
    }
  }

  for (const { key, max } of limits) {
    const count = Number(
      await ctx.redisExec.eval(
        COUNT_JOIN_ATTEMPT,
        1,
        key,
        JOIN_FAILURE_WINDOW_SECONDS
      )
    )
    reserved.push(key)
    if (count > max) {
      // A rejected entry was never checked, so it does not count as a guess.
      await release()
      throw teamError(
        'Too many failed attempts. Try again in a few minutes.',
        'ACTIVITY_TEAM_JOIN_RATE_LIMITED'
      )
    }
  }

  const result = await check()
  await release()
  return result
}

// ----- Joining -----

const joinableInclude = {
  escapeRoomConfig: true,
} satisfies DB.Prisma.GroupActivityInclude

type JoinableActivity = DB.Prisma.GroupActivityGetPayload<{
  include: typeof joinableInclude
}>

function isJoinable(activity: JoinableActivity, now = Date.now()) {
  return (
    activity.escapeTeamSource === DB.EscapeTeamSource.ACTIVITY_TEAMS &&
    activity.status === DB.PublicationStatus.PUBLISHED &&
    activity.scheduledStartAt.getTime() <= now &&
    activity.escapeRoomConfig !== null &&
    getEscapeRoomEffectivePhase(activity.escapeRoomConfig, activity, now) !==
      DB.EscapeRoomSessionPhase.ENDED
  )
}

// Public facts for the join page. Drafts, scheduled activities and activities
// without Escape Room mode stay unknown to the public.
export async function getEscapeRoomJoinInfo(
  { groupActivityId }: { groupActivityId: string },
  ctx: Context
) {
  const activity = await ctx.prisma.groupActivity.findFirst({
    where: {
      id: groupActivityId,
      isDeleted: false,
      status: {
        in: [
          DB.PublicationStatus.PUBLISHED,
          DB.PublicationStatus.ENDED,
          DB.PublicationStatus.GRADED,
        ],
      },
      escapeRoomConfig: { isNot: null },
      course: { deletionRequestedAt: null },
    },
    include: joinableInclude,
  })
  if (!activity) return null
  return {
    id: activity.id,
    displayName: activity.displayName,
    teamSource: activity.escapeTeamSource,
    pinRequired: activity.escapeJoinPin !== null,
    scheduledStartAt: activity.scheduledStartAt,
    scheduledEndAt: activity.scheduledEndAt,
    isJoinable: isJoinable(activity),
  }
}

async function requireJoinableActivity(groupActivityId: string, ctx: Context) {
  const activity = await ctx.prisma.groupActivity.findFirst({
    where: {
      id: groupActivityId,
      isDeleted: false,
      course: { deletionRequestedAt: null },
    },
    include: joinableInclude,
  })
  if (!activity || !isJoinable(activity)) {
    throw teamError(
      'This activity cannot be joined at the moment',
      'ACTIVITY_TEAM_JOIN_CLOSED'
    )
  }
  return activity
}

function assertJoinPin(
  activity: JoinableActivity,
  pin: string | null | undefined
) {
  if (activity.escapeJoinPin && !matchesJoinPin(activity.escapeJoinPin, pin)) {
    throw teamError('The PIN is not correct', 'ACTIVITY_TEAM_PIN_INVALID')
  }
}

function normalizeTeamName(name: string) {
  const normalized = name.replace(/[\p{C}\s]+/gu, ' ').trim()
  if (normalized.length < 2 || normalized.length > 30) {
    throw teamError(
      'The team name must have 2 to 30 characters',
      'ACTIVITY_TEAM_NAME_INVALID'
    )
  }
  return normalized
}

const nameTaken = () =>
  teamError('This team name is already taken', 'ACTIVITY_TEAM_NAME_TAKEN')

function getTeamCookieOptions() {
  return {
    domain: process.env.COOKIE_DOMAIN,
    path: '/',
    httpOnly: true,
    secure:
      process.env.NODE_ENV === 'production' &&
      process.env.COOKIE_DOMAIN !== '127.0.0.1',
    sameSite: 'lax' as const,
  }
}

function getSeatExpiry(activity: Pick<DB.GroupActivity, 'scheduledEndAt'>) {
  // whole seconds, like the expiry in the token
  const seconds = Math.floor(
    (activity.scheduledEndAt.getTime() + DAY_MS) / 1000
  )
  return new Date(seconds * 1000)
}

async function setSeatCookie(
  activity: Pick<DB.GroupActivity, 'id' | 'scheduledEndAt'>,
  member: Pick<DB.ActivityTeamMember, 'id' | 'teamId'>,
  ctx: Context
) {
  const expiresAt = getSeatExpiry(activity)
  const token = await signActivityTeamToken(
    {
      memberId: member.id,
      teamId: member.teamId,
      groupActivityId: activity.id,
    },
    expiresAt,
    requireAppSecret()
  )
  ctx.res.cookie(ACTIVITY_TEAM_TOKEN_COOKIE, token, {
    ...getTeamCookieOptions(),
    expires: expiresAt,
  })
}

// Hands the seat to this browser and gives up its earlier seat in the same
// activity, if it had one.
async function takeSeat(
  activity: JoinableActivity,
  member: DB.ActivityTeamMember,
  ctx: Context
) {
  const previous = await getActiveActivityTeamMember(ctx, activity.id)
  if (previous) await removeSeat(previous, ctx)
  await setSeatCookie(activity, member, ctx)
  return true
}

// Row locks that do not block the foreign-key checks of running attempts.
async function lockActivity(prisma: DB.Prisma.TransactionClient, id: string) {
  await prisma.$queryRaw`SELECT "id" FROM "GroupActivity" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE`
}
async function lockTeam(prisma: DB.Prisma.TransactionClient, id: string) {
  const rows = await prisma.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "ActivityTeam" WHERE "id" = ${id}::uuid FOR NO KEY UPDATE`
  return rows.length === 1
}

export async function createActivityTeam(
  {
    groupActivityId,
    name,
    pin,
  }: { groupActivityId: string; name: string; pin?: string | null },
  ctx: Context
) {
  const activity = await requireJoinableActivity(groupActivityId, ctx)
  const teamName = normalizeTeamName(name)
  if (activity.escapeJoinPin) {
    await withJoinLimit(groupActivityId, ctx, async () =>
      assertJoinPin(activity, pin)
    )
  }

  const member = await ctx.prisma
    .$transaction(async (prisma) => {
      await lockActivity(prisma, groupActivityId)
      const teams = await prisma.activityTeam.findMany({
        where: { groupActivityId },
        select: { name: true, code: true },
      })
      if (teams.length >= MAX_ACTIVITY_TEAMS) {
        throw teamError(
          'This activity has reached its number of teams',
          'ACTIVITY_TEAM_LIMIT'
        )
      }
      const codes = new Set(teams.map((team) => team.code))
      let code: string
      do {
        code = Array.from(
          { length: TEAM_CODE_LENGTH },
          () => TEAM_CODE_ALPHABET[randomInt(TEAM_CODE_ALPHABET.length)]
        ).join('')
      } while (codes.has(code))

      return prisma.activityTeamMember.create({
        data: { team: { create: { groupActivityId, name: teamName, code } } },
      })
    })
    .catch((error) => {
      if (isUniqueViolation(error)) throw nameTaken()
      throw error
    })
  return takeSeat(activity, member, ctx)
}

export async function joinActivityTeam(
  {
    groupActivityId,
    code,
    pin,
  }: { groupActivityId: string; code: string; pin?: string | null },
  ctx: Context
) {
  const activity = await requireJoinableActivity(groupActivityId, ctx)
  const team = await withJoinLimit(groupActivityId, ctx, async () => {
    assertJoinPin(activity, pin)
    const match = await ctx.prisma.activityTeam.findUnique({
      where: {
        groupActivityId_code: {
          groupActivityId,
          code: code.replace(/\s/g, '').toUpperCase(),
        },
      },
    })
    if (!match) {
      throw teamError(
        'There is no team with this code',
        'ACTIVITY_TEAM_CODE_INVALID'
      )
    }
    return match
  })

  const current = await getActiveActivityTeamMember(ctx, groupActivityId)
  if (current?.teamId === team.id) return true

  const member = await ctx.prisma.$transaction(async (prisma) => {
    if (!(await lockTeam(prisma, team.id))) {
      throw teamError(
        'There is no team with this code',
        'ACTIVITY_TEAM_CODE_INVALID'
      )
    }
    const members = await prisma.activityTeamMember.count({
      where: { teamId: team.id },
    })
    if (members >= MAX_ACTIVITY_TEAM_MEMBERS) {
      throw teamError('This team is full', 'ACTIVITY_TEAM_FULL')
    }
    return prisma.activityTeamMember.create({ data: { teamId: team.id } })
  })
  return takeSeat(activity, member, ctx)
}

// A team that loses its last member before it started playing disappears, so
// its name is free again. A started team keeps its result.
async function removeSeat(
  { id, teamId }: Pick<DB.ActivityTeamMember, 'id' | 'teamId'>,
  ctx: Pick<Context, 'prisma'>
) {
  await ctx.prisma.$transaction(async (prisma) => {
    if (!(await lockTeam(prisma, teamId))) return
    await prisma.activityTeamMember.deleteMany({ where: { id } })
    await prisma.activityTeam.deleteMany({
      where: { id: teamId, members: { none: {} }, attempts: { none: {} } },
    })
  })
}

export async function leaveActivityTeam(ctx: ContextWithActivityTeamMember) {
  const { memberId, teamId } = ctx.activityTeamMember
  await removeSeat({ id: memberId, teamId }, ctx)
  ctx.res.clearCookie(ACTIVITY_TEAM_TOKEN_COOKIE, getTeamCookieOptions())
  return true
}

// ----- Playing -----

export async function getActivityTeamPlay(
  { groupActivityId }: { groupActivityId: string },
  ctx: Context
) {
  const member = await getActiveActivityTeamMember(ctx, groupActivityId)
  if (!member) return null
  const activity = await ctx.prisma.groupActivity.findFirst({
    where: {
      id: groupActivityId,
      status: {
        in: [
          DB.PublicationStatus.PUBLISHED,
          DB.PublicationStatus.ENDED,
          DB.PublicationStatus.GRADED,
        ],
      },
      course: { deletionRequestedAt: null },
    },
    include: {
      escapeRoomConfig: true,
      clues: { orderBy: { displayName: 'asc' } },
      stacks: { include: { elements: { orderBy: { order: 'asc' } } } },
    },
  })
  if (!activity?.escapeRoomConfig) return null

  // The seat follows an activity that was extended after the player joined.
  const seatExpiresAt = ctx.activityTeamMember?.expiresAt
  if (seatExpiresAt && seatExpiresAt < getSeatExpiry(activity).getTime()) {
    await setSeatCookie(activity, member, ctx)
  }

  const where = { activityTeamId: member.teamId, groupActivityId }
  const sessionPhase = activity.escapeRoomConfig.sessionClock
    ? getEscapeRoomEffectivePhase(activity.escapeRoomConfig, activity)
    : undefined
  if (sessionPhase === DB.EscapeRoomSessionPhase.ENDED) {
    await ctx.prisma.escapeRoomAttempt.updateMany({
      where: { ...where, status: DB.EscapeRoomStatus.IN_PROGRESS },
      data: { status: DB.EscapeRoomStatus.EXPIRED },
    })
  }
  const attempt = await ctx.prisma.escapeRoomAttempt.findUnique({
    where: { activityTeamId_groupActivityId: where },
  })
  // The window also closes for a team that has not been told by the scheduled
  // status change yet.
  const isOpen =
    activity.status === DB.PublicationStatus.PUBLISHED &&
    Date.now() >= activity.scheduledStartAt.getTime() &&
    Date.now() <= activity.scheduledEndAt.getTime()

  return {
    ...activity,
    ...getEscapeRoomStacksForTeam({ activity, attempt, sessionPhase }),
    isOpen,
    // Seats come and go, so the clues are not split between members; the whole
    // team sees them once it plays.
    clues: attempt ? activity.clues : [],
    team: {
      id: member.team.id,
      name: member.team.name,
      code: member.team.code,
      memberCount: member.team._count.members,
    },
    escapeRoomAttempts: attempt ? [attempt] : [],
  }
}

export async function getActivityTeamSessionPhase(
  { groupActivityId }: { groupActivityId: string },
  ctx: Context
) {
  if (!(await getActiveActivityTeamMember(ctx, groupActivityId))) return null
  const activity = await ctx.prisma.groupActivity.findUnique({
    where: { id: groupActivityId },
    include: joinableInclude,
  })
  return activity?.escapeRoomConfig?.sessionClock
    ? getEscapeRoomEffectivePhase(activity.escapeRoomConfig, activity)
    : null
}

export async function submitActivityTeamResponse(
  { responses }: { responses: StackResponseInput[] },
  ctx: ContextWithActivityTeamMember
) {
  const config = await ctx.prisma.escapeRoomConfig.findUnique({
    where: { groupActivityId: ctx.activityTeamMember.groupActivityId },
    select: { lockoutSeconds: true },
  })
  if (!config) {
    throw new GraphQLError('This activity is not an escape room')
  }
  await submitActivityTeamStageResponse(
    {
      member: ctx.activityTeamMember,
      responses,
      lockoutSeconds: config.lockoutSeconds,
    },
    ctx
  )
  return true
}

// ----- Lecturer -----

// The caller has checked write access to the activity.
export async function renameActivityTeam(
  {
    groupActivityId,
    teamId,
    name,
  }: { groupActivityId: string; teamId: string; name: string },
  ctx: ContextWithUser
) {
  const teamName = normalizeTeamName(name)
  try {
    const { count } = await ctx.prisma.activityTeam.updateMany({
      where: { id: teamId, groupActivityId },
      data: { name: teamName },
    })
    return count === 1
  } catch (error) {
    if (isUniqueViolation(error)) throw nameTaken()
    throw error
  }
}

// Deletes the team with its members and attempt; the tokens of its members
// stop working at once. The caller has checked write access to the activity.
export async function removeActivityTeam(
  { groupActivityId, teamId }: { groupActivityId: string; teamId: string },
  ctx: ContextWithUser
) {
  const { count } = await ctx.prisma.activityTeam.deleteMany({
    where: { id: teamId, groupActivityId },
  })
  return count === 1
}

// ----- Retention -----

// Deletes the teams of activities that ended more than 30 days ago, together
// with their members, attempts and answers. The per-stage counts of the
// debrief are added to the escape room in the same transaction.
export async function pruneExpiredActivityTeams(
  prisma: Context['prisma'],
  now = new Date()
): Promise<number> {
  const endedBefore = new Date(
    now.getTime() - ACTIVITY_TEAM_RETENTION_DAYS * DAY_MS
  )
  const activities = await prisma.groupActivity.findMany({
    where: {
      scheduledEndAt: { lt: endedBefore },
      activityTeams: { some: {} },
    },
    select: { id: true },
  })

  let deleted = 0
  for (const { id } of activities) {
    deleted += await prisma.$transaction(async (tx) => {
      await lockActivity(tx, id)
      const activity = await tx.groupActivity.findUniqueOrThrow({
        where: { id },
        select: {
          scheduledEndAt: true,
          escapeRoomConfig: true,
          escapeRoomAttempts: { where: { activityTeamId: { not: null } } },
          stacks: {
            select: {
              order: true,
              elements: {
                select: { id: true, elementType: true, order: true },
              },
            },
          },
        },
      })
      if (activity.scheduledEndAt >= endedBefore) return 0

      if (activity.escapeRoomConfig && activity.escapeRoomAttempts.length > 0) {
        const stages = getGroupEscapeRoomStages(activity.stacks).map(
          (instance) => ({
            stageKey: String(instance.id),
            instanceIds: [instance.id],
          })
        )
        const results = activity.escapeRoomAttempts.map((attempt) =>
          getEscapeRoomStageResults('GROUP_ACTIVITY', attempt, stages)
        )
        const retained = parseRetainedStageCounts(
          activity.escapeRoomConfig.retainedStageCounts
        )
        await tx.escapeRoomConfig.update({
          where: { id: activity.escapeRoomConfig.id },
          data: {
            retainedStageCounts: Object.fromEntries(
              stages.map(({ stageKey }, index) => [
                stageKey,
                addEscapeRoomStageCounts(
                  retained[stageKey],
                  countEscapeRoomStageResults(
                    results.map((attempt) => attempt[index]!)
                  )
                ),
              ])
            ) as unknown as DB.Prisma.InputJsonValue,
          },
        })
      }
      const { count } = await tx.activityTeam.deleteMany({
        where: { groupActivityId: id },
      })
      return count
    })
  }
  return deleted
}
