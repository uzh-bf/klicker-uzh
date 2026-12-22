import { signJWT, verifyActivityTeamToken } from '@klicker-uzh/util'
import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import {
  encryptJoinPin,
  getActivityTeamPlay,
  getEscapeRoomJoinInfo,
  MAX_ACTIVITY_TEAM_MEMBERS,
  MAX_JOIN_FAILURES_PER_ADDRESS,
} from '../src/services/activityTeams.js'
import { getEscapeRoomProjector } from '../src/services/escapeRooms.js'
import { getGroupActivitySummary } from '../src/services/groups.js'
import {
  type Context,
  courseId,
  createCtx,
  DB,
  getEscapeRoomProgress,
  getGroupActivityDetails,
  groupScResponse,
  handlePruneEscapeRooms,
  lecturerCtx,
  manipulateGroupActivity,
  participantCtx,
  prisma,
  recomputeDerivedPermissions,
  schema,
  scElement,
  seedEscapeRoomGroupActivity,
  seedParticipant,
  startEscapeRoomAttempt,
} from './escapeRoomTestHarness.js'

// the schema is built with the CommonJS entry of graphql
const { graphql } = createRequire(import.meta.url)(
  'graphql'
) as typeof import('graphql')

const APP_SECRET = 'activity-team-test-secret'
vi.stubEnv('APP_SECRET', APP_SECRET)

const PLAY_MUTATIONS = {
  start: 'startActivityTeamAttempt(groupActivityId: $id) { id }',
  submit:
    'submitActivityTeamResponse(groupActivityId: $id, responses: $responses)',
}

// Runs one operation through the schema, so auth scopes apply.
async function run(
  ctx: Context,
  field: string,
  id: string,
  responses?: unknown[]
) {
  const result = await graphql({
    schema,
    source: responses
      ? `mutation ($id: String!, $responses: [StackResponseInput!]!) { ${field} }`
      : `mutation ($id: String!) { ${field} }`,
    variableValues: { id, responses },
    // scope results are cached per context, so every request gets its own
    contextValue: { ...ctx },
  })
  const error = result.errors?.[0]
  return {
    data: result.data as Record<string, any> | null | undefined,
    code: error?.extensions?.code as string | undefined,
    message: error?.message,
  }
}

function visitor(claims?: Map<string, string>, user?: Context['user']) {
  const ctx = createCtx(user, claims)
  ctx.req = {
    headers: { 'x-forwarded-for': '192.0.2.1' },
    locals: {},
  } as any
  return ctx
}

// Applies the token cookie of the last join to the context, like the backend
// does for the next request of the same browser.
async function acceptCookie(ctx: Context) {
  const token = vi.mocked(ctx.res.cookie).mock.lastCall?.[1] as string
  ctx.activityTeamMember = await verifyActivityTeamToken(token, APP_SECRET)
  return token
}

async function seedTeamActivity({
  stages = 1,
  pin,
}: {
  stages?: number
  pin?: string
} = {}) {
  const { groupActivity, group } = await seedEscapeRoomGroupActivity(
    {
      elements: Array.from({ length: stages }, () => scElement),
      courseId,
      participantIds: [],
    },
    lecturerCtx
  )
  await prisma.participantGroup.delete({ where: { id: group.id } })
  await prisma.groupActivity.update({
    where: { id: groupActivity.id },
    data: {
      escapeTeamSource: DB.EscapeTeamSource.ACTIVITY_TEAMS,
      escapeJoinPin: encryptJoinPin(pin),
    },
  })
  await recomputeDerivedPermissions(
    { groupActivityId: groupActivity.id },
    prisma
  )
  return {
    id: groupActivity.id,
    stageIds: groupActivity.stacks[0]!.elements.map((element) => element.id),
  }
}

async function createTeam(
  id: string,
  name: string,
  ctx = visitor(),
  pin?: string
) {
  const pinArg = pin ? `, pin: "${pin}"` : ''
  const result = await run(
    ctx,
    `createActivityTeam(groupActivityId: $id, name: "${name}"${pinArg})`,
    id
  )
  if (result.data?.createActivityTeam) await acceptCookie(ctx)
  return { ctx, ...result }
}

const join = (ctx: Context, id: string, code: string, pin?: string) =>
  run(
    ctx,
    `joinActivityTeam(groupActivityId: $id, code: "${code}"${
      pin ? `, pin: "${pin}"` : ''
    })`,
    id
  )

const teamOf = (id: string) =>
  prisma.activityTeam.findFirstOrThrow({ where: { groupActivityId: id } })

describe('activity team access', () => {
  it('lets a team play one activity and rejects its token elsewhere', async () => {
    const activity = await seedTeamActivity()
    const foreign = await seedTeamActivity()
    const { ctx } = await createTeam(activity.id, 'Owls')

    expect((await run(ctx, PLAY_MUTATIONS.start, foreign.id)).message).toBe(
      'Unauthorized'
    )
    expect((await run(ctx, PLAY_MUTATIONS.start, '')).message).toBe(
      'Unauthorized'
    )
    expect(
      (await run(ctx, PLAY_MUTATIONS.start, activity.id)).message
    ).toBeUndefined()
    expect(
      (
        await run(ctx, PLAY_MUTATIONS.submit, activity.id, [
          groupScResponse(activity.stageIds[0]!, 0),
        ])
      ).data
    ).toEqual({ submitActivityTeamResponse: true })

    const attempt = await prisma.escapeRoomAttempt.findFirstOrThrow({
      where: { groupActivityId: activity.id },
    })
    expect(attempt.status).toBe(DB.EscapeRoomStatus.COMPLETED)
    expect(attempt.participantId).toBeNull()
    expect(attempt.groupId).toBeNull()
    // answers stay on the attempt that the retention job deletes
    const instance = await prisma.elementInstance.findUniqueOrThrow({
      where: { id: activity.stageIds[0]! },
    })
    expect(instance.results.total).toBe(0)
  })

  it('rejects a seat combined with another team and a removed team', async () => {
    const activity = await seedTeamActivity()
    const { ctx } = await createTeam(activity.id, 'Foxes')
    const { ctx: other } = await createTeam(activity.id, 'Bears')

    const mixed = visitor()
    mixed.activityTeamMember = {
      ...ctx.activityTeamMember!,
      teamId: other.activityTeamMember!.teamId,
    }
    expect((await run(mixed, PLAY_MUTATIONS.start, activity.id)).message).toBe(
      'Unauthorized'
    )

    await run(ctx, PLAY_MUTATIONS.start, activity.id)
    const removed = await run(
      lecturerCtx,
      `removeActivityTeam(groupActivityId: $id, teamId: "${ctx.activityTeamMember!.teamId}")`,
      activity.id
    )
    expect(removed.data).toEqual({ removeActivityTeam: true })
    expect((await run(ctx, PLAY_MUTATIONS.start, activity.id)).message).toBe(
      'Unauthorized'
    )
    expect(
      await prisma.escapeRoomAttempt.count({
        where: { groupActivityId: activity.id },
      })
    ).toBe(0)
  })

  it('rejects logged-in students and course groups without a team seat', async () => {
    const activity = await seedTeamActivity()
    const student = await seedParticipant('team-outsider')
    const latest = await prisma.participantGroup.findFirst({
      where: { courseId },
      orderBy: { code: 'desc' },
    })
    const group = await prisma.participantGroup.create({
      data: {
        name: 'Course group',
        code: (latest?.code ?? 0) + 1,
        courseId,
        participants: { connect: { id: student.id } },
      },
    })
    const ctx = participantCtx(student.id)

    expect((await run(ctx, PLAY_MUTATIONS.start, activity.id)).message).toBe(
      'Unauthorized'
    )
    await expect(
      startEscapeRoomAttempt(
        { groupActivityId: activity.id, groupId: group.id },
        ctx
      )
    ).rejects.toMatchObject({ extensions: { code: 'ESCAPE_ROOM_FORBIDDEN' } })
    await expect(
      getGroupActivityDetails(
        { activityId: activity.id, groupId: group.id },
        ctx
      )
    ).resolves.toBeNull()
  })

  it('keeps a logged-in student anonymous in a team', async () => {
    const activity = await seedTeamActivity()
    const student = await seedParticipant('team-anonymous')
    const { ctx, message } = await createTeam(
      activity.id,
      'Hidden',
      visitor(undefined, participantCtx(student.id).user)
    )
    expect(message).toBeUndefined()
    expect(
      (await run(ctx, PLAY_MUTATIONS.start, activity.id)).message
    ).toBeUndefined()
    const attempt = await prisma.escapeRoomAttempt.findFirstOrThrow({
      where: { groupActivityId: activity.id },
    })
    expect(attempt.participantId).toBeNull()
  })

  it('accepts no token that was signed for another purpose', async () => {
    const { ctx } = await createTeam((await seedTeamActivity()).id, 'Signed')
    const { memberId, ...claims } = ctx.activityTeamMember!
    const participantStyle = await signJWT(
      { sub: memberId, role: 'ACTIVITY_TEAM_MEMBER', ...claims },
      APP_SECRET
    )
    await expect(
      verifyActivityTeamToken(participantStyle, APP_SECRET)
    ).resolves.toBeNull()
  })
})

describe('joining activity teams', () => {
  it('joins by code up to the member cap', async () => {
    const activity = await seedTeamActivity()
    await createTeam(activity.id, 'Packed')
    const { code } = await teamOf(activity.id)

    const results = await Promise.all(
      Array.from({ length: MAX_ACTIVITY_TEAM_MEMBERS + 2 }, () =>
        join(visitor(), activity.id, code.toLowerCase())
      )
    )
    expect(
      results.filter((result) => result.code === 'ACTIVITY_TEAM_FULL')
    ).toHaveLength(3)
    expect(
      await prisma.activityTeamMember.count({
        where: { team: { groupActivityId: activity.id } },
      })
    ).toBe(MAX_ACTIVITY_TEAM_MEMBERS)
  })

  it('checks the PIN, never exposes it and limits wrong entries', async () => {
    const activity = await seedTeamActivity({ pin: 'Room42' })
    const stored = await prisma.groupActivity.findUniqueOrThrow({
      where: { id: activity.id },
    })
    expect(stored.escapeJoinPin).not.toContain('Room42')
    expect(
      JSON.stringify(
        await getEscapeRoomJoinInfo({ groupActivityId: activity.id }, visitor())
      )
    ).not.toMatch(/Room42/)

    const redis = new Map<string, string>()
    expect(
      (await createTeam(activity.id, 'Right', visitor(redis), 'room42')).message
    ).toBeUndefined()
    const { code } = await teamOf(activity.id)

    // correct entries do not use up the limit
    for (let entry = 0; entry < MAX_JOIN_FAILURES_PER_ADDRESS; entry++) {
      expect((await join(visitor(redis), activity.id, code, 'nope')).code).toBe(
        'ACTIVITY_TEAM_PIN_INVALID'
      )
    }
    expect((await join(visitor(redis), activity.id, code, 'Room42')).code).toBe(
      'ACTIVITY_TEAM_JOIN_RATE_LIMITED'
    )
    expect([...redis.keys()].join()).not.toContain('192.0.2.1')

    // forged addresses do not get around the limit
    const forged = visitor(redis)
    forged.req.headers['x-real-ip'] = '192.0.2.3'
    forged.req.headers['x-forwarded-for'] = '192.0.2.3, 192.0.2.1'
    expect((await join(forged, activity.id, code, 'Room42')).code).toBe(
      'ACTIVITY_TEAM_JOIN_RATE_LIMITED'
    )

    // another address is still served
    const elsewhere = visitor(redis)
    elsewhere.req.headers['x-forwarded-for'] = '192.0.2.2'
    expect(
      (await join(elsewhere, activity.id, code, 'Room42')).message
    ).toBeUndefined()
  })

  it('rejects duplicate and out-of-range names and closed activities', async () => {
    const activity = await seedTeamActivity()
    await createTeam(activity.id, 'Same')
    expect((await createTeam(activity.id, ' Same ')).code).toBe(
      'ACTIVITY_TEAM_NAME_TAKEN'
    )
    expect((await createTeam(activity.id, 'x')).code).toBe(
      'ACTIVITY_TEAM_NAME_INVALID'
    )
    expect((await createTeam(activity.id, 'x'.repeat(31))).code).toBe(
      'ACTIVITY_TEAM_NAME_INVALID'
    )
    await prisma.groupActivity.update({
      where: { id: activity.id },
      data: { scheduledEndAt: new Date(Date.now() - 1000) },
    })
    expect((await createTeam(activity.id, 'Late')).code).toBe(
      'ACTIVITY_TEAM_JOIN_CLOSED'
    )
  })

  it('moves a browser to its new team and drops the empty one', async () => {
    const activity = await seedTeamActivity()
    const { ctx } = await createTeam(activity.id, 'First')
    await createTeam(activity.id, 'Second', ctx)
    const teams = await prisma.activityTeam.findMany({
      where: { groupActivityId: activity.id },
      include: { members: true },
    })
    expect(teams.map((team) => [team.name, team.members.length])).toEqual([
      ['Second', 1],
    ])
  })
})

describe('activity team play', () => {
  it('renews the seat of a team when the activity is extended', async () => {
    const activity = await seedTeamActivity()
    const { ctx } = await createTeam(activity.id, 'Extended')
    vi.mocked(ctx.res.cookie).mockClear()
    await getActivityTeamPlay({ groupActivityId: activity.id }, ctx)
    expect(ctx.res.cookie).not.toHaveBeenCalled()

    const scheduledEndAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    await prisma.groupActivity.update({
      where: { id: activity.id },
      data: { scheduledEndAt },
    })
    await getActivityTeamPlay({ groupActivityId: activity.id }, ctx)
    const seat = ctx.activityTeamMember!
    await acceptCookie(ctx)
    expect(ctx.activityTeamMember).toMatchObject({
      memberId: seat.memberId,
      teamId: seat.teamId,
    })
    expect(ctx.activityTeamMember!.expiresAt).toBeGreaterThan(
      scheduledEndAt.getTime()
    )
  })

  it('counts running teams before an activity is ended or deleted', async () => {
    const activity = await seedTeamActivity()
    const { ctx } = await createTeam(activity.id, 'Counted')
    await createTeam(activity.id, 'Not started')
    await run(ctx, PLAY_MUTATIONS.start, activity.id)
    expect(
      await getGroupActivitySummary({ id: activity.id }, lecturerCtx)
    ).toEqual({ numOfStartedInstances: 1, numOfSubmissions: 0 })
  })

  it('counts one answer when two members submit the same stage', async () => {
    const activity = await seedTeamActivity({ stages: 2 })
    const claims = new Map<string, string>()
    const { ctx: first } = await createTeam(
      activity.id,
      'Racers',
      visitor(claims)
    )
    const second = visitor(claims)
    await join(second, activity.id, (await teamOf(activity.id)).code)
    await acceptCookie(second)
    await run(first, PLAY_MUTATIONS.start, activity.id)

    const answer = [groupScResponse(activity.stageIds[0]!, 0)]
    const results = await Promise.all([
      run(first, PLAY_MUTATIONS.submit, activity.id, answer),
      run(second, PLAY_MUTATIONS.submit, activity.id, answer),
    ])
    expect(
      results.filter((result) => result.data?.submitActivityTeamResponse)
    ).toHaveLength(1)
    const attempt = await prisma.escapeRoomAttempt.findFirstOrThrow({
      where: { groupActivityId: activity.id },
    })
    expect(attempt.stageResponses).toHaveLength(1)
  })

  it('lists teams for the lecturer and shows the PIN on the projector', async () => {
    const activity = await seedTeamActivity({ pin: '2468' })
    await createTeam(activity.id, 'Waiting', visitor(), '2468')
    const { ctx } = await createTeam(activity.id, 'Playing', visitor(), '2468')
    await run(ctx, PLAY_MUTATIONS.start, activity.id)

    const progress = await getEscapeRoomProgress(
      { groupActivityId: activity.id },
      lecturerCtx
    )
    expect(
      progress!.attempts.map((entry) => [
        entry.displayName,
        entry.status,
        entry.teamMemberCount,
      ])
    ).toEqual([
      ['Playing', 'IN_PROGRESS', 1],
      ['Waiting', 'NOT_STARTED', 1],
    ])
    const projector = await getEscapeRoomProjector(
      { groupActivityId: activity.id, digest: progress!.projectorDigest },
      visitor()
    )
    expect(projector.teamJoin?.pin).toBe('2468')
    expect(projector.rows.map((row) => row.displayName)).toEqual(['Playing'])
  })
})

describe('activity team retention', () => {
  it('deletes teams 30 days after the end and keeps the stage counts', async () => {
    const activity = await seedTeamActivity({ stages: 2 })
    const recent = await seedTeamActivity()
    await createTeam(recent.id, 'Recent')
    const { ctx } = await createTeam(activity.id, 'Expired')
    await run(ctx, PLAY_MUTATIONS.start, activity.id)
    await run(ctx, PLAY_MUTATIONS.submit, activity.id, [
      groupScResponse(activity.stageIds[0]!, 0),
    ])
    const setEnd = (id: string, days: number) =>
      prisma.groupActivity.update({
        where: { id },
        data: { scheduledEndAt: new Date(Date.now() - days * 86_400_000) },
      })
    await setEnd(activity.id, 31)
    await setEnd(recent.id, 29)
    const stagesOf = async () =>
      (await getEscapeRoomProgress(
        { groupActivityId: activity.id },
        lecturerCtx
      ))!.stages
    const before = await stagesOf()
    expect(before.map((stage) => stage.solved)).toEqual([1, 0])

    const logger = { info: vi.fn(), error: vi.fn() }
    for (let pass = 0; pass < 2; pass++) {
      await expect(
        handlePruneEscapeRooms({ prisma }, { logger })
      ).resolves.toBe(true)
    }

    expect(await stagesOf()).toEqual(before)
    const remaining = (groupActivityId: string) =>
      Promise.all([
        prisma.activityTeam.count({ where: { groupActivityId } }),
        prisma.activityTeamMember.count({
          where: { team: { groupActivityId } },
        }),
        prisma.escapeRoomAttempt.count({ where: { groupActivityId } }),
      ])
    expect(await remaining(activity.id)).toEqual([0, 0, 0])
    expect((await remaining(recent.id))[0]).toBe(1)
  })
})

describe('escape room beta preference', () => {
  it('gates turning the mode on, not editing an existing escape room', async () => {
    const setPreference = (betaEnabled: boolean) =>
      prisma.user.update({
        where: { id: lecturerCtx.user.sub },
        data: { betaEnabled },
      })
    const save = (id?: string) =>
      manipulateGroupActivity(
        {
          id,
          name: 'Beta gate',
          displayName: 'Beta gate',
          courseId,
          multiplier: 1,
          startDate: new Date(),
          endDate: new Date(Date.now() + 3_600_000),
          clues: [],
          stack: {
            order: 0,
            elements: [
              {
                elementId: scElement.id,
                order: 0,
                existingInstanceId: null,
                duplicateInstance: false,
              },
            ],
          },
          isEscapeRoom: true,
          escapeTeamSource: DB.EscapeTeamSource.ACTIVITY_TEAMS,
          escapeJoinPin: '1234',
        },
        { ...lecturerCtx, betaPreference: undefined }
      )
    await recomputeDerivedPermissions({ elementId: scElement.id }, prisma)
    const created = await save()
    try {
      await setPreference(false)
      await expect(save()).rejects.toThrow('Forbidden')
      await expect(save(created.id)).resolves.toMatchObject({ id: created.id })
    } finally {
      await setPreference(true)
    }
  })
})
