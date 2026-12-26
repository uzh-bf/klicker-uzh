import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import type { PrismaClient } from '@klicker-uzh/prisma/client'
import type { EventEmitter } from 'events'
import type { ContextWithUser } from '../src/lib/context.js'
import {
  disconnectApp,
  getConnectedApps,
} from '../src/services/connectedApps.js'
import { initializePrisma, testCleanup, testInitialization } from './helpers.js'

const CLAUDE = 'https://claude.ai/oauth/mcp-oauth-client-metadata'
const GATEWAY = 'example-gateway'
const DAY_MS = 24 * 60 * 60 * 1000

describe('Connected apps', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let userOneCtx: ContextWithUser
  let userTwoCtx: ContextWithUser

  const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS)

  async function connect(
    ctx: ContextWithUser,
    clientId: string,
    id: string,
    { connected = -1, expires = 29, renewed }: Record<string, number> = {}
  ) {
    const userId = ctx.user.sub
    await prisma.oAuthServerRecord.create({
      data: {
        model: 'Grant',
        id,
        userId,
        payload: { accountId: userId, clientId },
        createdAt: daysFromNow(connected),
        expiresAt: daysFromNow(expires),
      },
    })
    await prisma.oAuthServerRecord.create({
      data: {
        model: 'RefreshToken',
        id: `token-${id}`,
        grantId: id,
        userId,
        payload: { accountId: userId, clientId },
        createdAt: daysFromNow(renewed ?? connected),
        expiresAt: daysFromNow(expires),
      },
    })
  }

  beforeAll(async () => {
    ;({ prisma, hatchet, emitter } = await initializePrisma())
  })

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
  })

  beforeEach(async () => {
    ;({ userOneCtx, userTwoCtx } = await testInitialization(
      prisma,
      hatchet,
      emitter
    ))
  })

  // Deleting the users removes their records as well.
  afterEach(async () => testCleanup(prisma))

  it('lists each app of the lecturer once, the latest active first', async () => {
    await connect(userOneCtx, GATEWAY, 'g1', { connected: -3 })
    await connect(userOneCtx, CLAUDE, 'g2', { connected: -9, renewed: -1 })
    await connect(userOneCtx, CLAUDE, 'g3', { connected: -5 })
    await connect(userOneCtx, 'expired-app', 'g4', { expires: -1 })
    await connect(userTwoCtx, 'other-lecturers-app', 'g5')

    const apps = await getConnectedApps(userOneCtx)
    expect(apps?.map(({ clientId }) => clientId)).toEqual([CLAUDE, GATEWAY])
    const daysAgo = (date?: Date) =>
      Math.round((Date.now() - (date?.getTime() ?? 0)) / DAY_MS)
    expect(daysAgo(apps?.[0]?.connectedAt)).toBe(5)
    expect(daysAgo(apps?.[0]?.lastActiveAt)).toBe(1)
  })

  it('ends every connection of the app and no other', async () => {
    await connect(userOneCtx, CLAUDE, 'g1')
    await connect(userOneCtx, CLAUDE, 'g2')
    await connect(userOneCtx, GATEWAY, 'g3')
    await connect(userTwoCtx, CLAUDE, 'g4')

    expect(await disconnectApp({ clientId: CLAUDE }, userOneCtx)).toBe(CLAUDE)

    const left = await prisma.oAuthServerRecord.findMany({
      where: { userId: { in: [userOneCtx.user.sub, userTwoCtx.user.sub] } },
      orderBy: { id: 'asc' },
    })
    expect(left.map(({ id }) => id)).toEqual([
      'g3',
      'g4',
      'token-g3',
      'token-g4',
    ])
    expect(await disconnectApp({ clientId: CLAUDE }, userOneCtx)).toBeNull()
  })

  it('is closed to delegated logins', async () => {
    await connect(userOneCtx, CLAUDE, 'g1')
    const delegated: ContextWithUser = {
      ...userOneCtx,
      user: { ...userOneCtx.user, scope: 'FULL_ACCESS' },
    }

    expect(await getConnectedApps(delegated)).toBeNull()
    expect(await disconnectApp({ clientId: CLAUDE }, delegated)).toBeNull()
    expect(await getConnectedApps(userOneCtx)).toHaveLength(1)
  })
})
