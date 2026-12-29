import type { EventEmitter } from 'node:events'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import {
  PermissionLevel,
  type Prisma,
  type PrismaClient,
} from '@klicker-uzh/prisma/client'
import type { ContextWithUser } from '../src/lib/context.js'
import {
  attachKbToChatbot,
  deleteKb,
  updateKb,
} from '../src/services/knowledge.js'
import {
  changeObjectPermissionLevel,
  createUserGroup,
  deleteUserGroup,
  removeUserFromGroup,
  revokeObjectAccess,
  shareObject,
} from '../src/services/sharing.js'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from './helpers.js'
import { userThree, userTwo } from './userData.js'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

function pauseRevocation(
  ctx: ContextWithUser,
  onRemoved: (blockerPid: number) => void,
  resume: Promise<void>
): ContextWithUser {
  let blockerPid: number | undefined
  async function pause() {
    if (typeof blockerPid !== 'number') {
      throw new Error('Missing revocation transaction backend id')
    }
    onRemoved(blockerPid)
    await resume
  }
  const queryClient = ctx.prisma.$extends({
    query: {
      permission: {
        async delete({ args, query }) {
          const result = await query(args)
          await pause()
          return result
        },
      },
      userGroup: {
        async delete({ args, query }) {
          const result = await query(args)
          await pause()
          return result
        },
        async update({ args, query }) {
          const result = await query(args)
          await pause()
          return result
        },
      },
    },
  })
  const prisma = queryClient.$extends({
    client: {
      async $transaction<T>(
        operation: (transaction: Prisma.TransactionClient) => Promise<T>,
        options?: {
          isolationLevel?: Prisma.TransactionIsolationLevel
          maxWait?: number
          timeout?: number
        }
      ) {
        return queryClient.$transaction(async (transaction) => {
          const [backend] = await transaction.$queryRaw<
            Array<{ pid: number }>
          >`SELECT pg_backend_pid() AS pid`
          blockerPid = backend!.pid
          return operation(transaction as unknown as Prisma.TransactionClient)
        }, options)
      },
    },
  }) as unknown as PrismaClient

  return { ...ctx, prisma }
}

async function bounded<T>(
  promise: Promise<T>,
  description: string,
  timeoutMs = 5000
) {
  let timeout: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_resolve, reject) => {
    timeout = setTimeout(
      () => reject(new Error(`Timed out waiting for ${description}`)),
      timeoutMs
    )
  })
  try {
    return await Promise.race([promise, deadline])
  } finally {
    if (timeout) clearTimeout(timeout)
  }
}

async function waitForLockWait(
  prisma: PrismaClient,
  blockerPid: number,
  queryFragment: string
) {
  const deadline = Date.now() + 4000
  while (Date.now() < deadline) {
    const [waiter] = await prisma.$queryRaw<Array<{ pid: number }>>`
      SELECT pid
      FROM pg_stat_activity
      WHERE datname = current_database()
        AND pid <> pg_backend_pid()
        AND ${blockerPid} = ANY(pg_blocking_pids(pid))
        AND position(${queryFragment} in query) > 0
      LIMIT 1
    `
    if (waiter) return waiter.pid
    await new Promise((resolve) => setTimeout(resolve, 20))
  }

  throw new Error('Timed out waiting for the expected PostgreSQL lock wait')
}

describe('Knowledge base and chatbot sharing transaction locks', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let userOneCtx: ContextWithUser
  let userTwoCtx: ContextWithUser

  beforeAll(async () => {
    const initialized = await initializePrisma()
    prisma = initialized.prisma
    hatchet = initialized.hatchet
    emitter = initialized.emitter
  })

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
  })

  beforeEach(async () => {
    const initialized = await testInitialization(prisma, hatchet, emitter)
    userOneCtx = initialized.userOneCtx
    userTwoCtx = initialized.userTwoCtx
    await prisma.user.updateMany({
      where: { id: { in: [userOneCtx.user.sub, userTwoCtx.user.sub] } },
      data: { aiFeaturesEnabled: true, betaEnabled: true },
    })
  })

  afterEach(async () => await testCleanup(prisma))

  describe.each(['KB', 'Chatbot'] as const)('%s', (type) => {
    async function createTarget() {
      const data = { name: 'Shared access', ownerId: userOneCtx.user.sub }
      if (type === 'KB') {
        const kb = await prisma.kB.create({ data })
        return { kbId: kb.id }
      }
      const course = await seedCourse({}, userOneCtx)
      const chatbot = await prisma.chatbot.create({
        data: { ...data, courseId: course.id },
      })
      return { chatbotId: chatbot.id }
    }

    it.each([
      'grant',
      'change',
      'revoke',
    ] as const)('rechecks Admin before a concurrent %s on another grant', async (operation) => {
      const identity = await createTarget()
      const admin = await shareObject(
        {
          ...identity,
          shortnameOrEmail: userTwo.shortname,
          permissionLevel: PermissionLevel.ADMIN,
          propagation: false,
        },
        userOneCtx
      )
      const target = {
        ...identity,
        shortnameOrEmail: userThree.shortname,
        permissionLevel: PermissionLevel.READ,
        propagation: false,
      }
      const other =
        operation === 'grant' ? null : await shareObject(target, userOneCtx)
      const deleted = createDeferred<number>()
      const release = createDeferred<void>()
      const revocation = revokeObjectAccess(
        { ...identity, permissionId: admin!.permissionId },
        pauseRevocation(userOneCtx, deleted.resolve, release.promise)
      )
      let pending: Promise<unknown> | undefined
      try {
        const pid = await bounded(deleted.promise, 'the owner revocation')
        if (operation === 'grant') {
          pending = shareObject(target, userTwoCtx)
        } else if (operation === 'change') {
          pending = changeObjectPermissionLevel(
            {
              ...identity,
              permissionId: other!.permissionId,
              permissionLevel: PermissionLevel.WRITE,
              propagation: false,
            },
            userTwoCtx
          )
        } else {
          pending = revokeObjectAccess(
            { ...identity, permissionId: other!.permissionId },
            userTwoCtx
          )
        }
        await waitForLockWait(prisma, pid, `FROM "public"."${type}"`)
        release.resolve(undefined)
        await expect(revocation).resolves.toBe(admin!.permissionId)
        await expect(pending).resolves.toBe(
          operation === 'change' ? false : null
        )
      } finally {
        release.resolve(undefined)
        await Promise.allSettled([revocation, pending])
      }
      const grants = await prisma.permission.findMany({
        where: { ...identity, permissionLevel: { not: PermissionLevel.OWNER } },
        select: { id: true, permissionLevel: true },
      })
      expect(grants).toEqual(
        other
          ? [{ id: other.permissionId, permissionLevel: PermissionLevel.READ }]
          : []
      )
    })

    it('waits for a group member removal before using its Admin grant', async () => {
      const identity = await createTarget()
      const group = await createUserGroup(
        {
          name: 'Managers',
          members: [{ shortnameOrEmail: userTwo.shortname }],
        },
        userOneCtx
      )
      await shareObject(
        {
          ...identity,
          userGroupId: group!.id,
          permissionLevel: PermissionLevel.ADMIN,
          propagation: false,
        },
        userOneCtx
      )
      const removed = createDeferred<number>()
      const release = createDeferred<void>()
      const removal = removeUserFromGroup(
        { groupId: group!.id, userId: userTwoCtx.user.sub },
        pauseRevocation(userOneCtx, removed.resolve, release.promise)
      )
      let pending: ReturnType<typeof shareObject> | undefined
      try {
        const pid = await bounded(removed.promise, 'group membership removal')
        pending = shareObject(
          {
            ...identity,
            shortnameOrEmail: userThree.shortname,
            permissionLevel: PermissionLevel.READ,
            propagation: false,
          },
          userTwoCtx
        )
        await waitForLockWait(prisma, pid, 'FROM "public"."UserGroup"')
        release.resolve(undefined)
        await expect(removal).resolves.toBe(true)
        await expect(pending).resolves.toBeNull()
      } finally {
        release.resolve(undefined)
        await Promise.allSettled([removal, pending])
      }
      await expect(
        prisma.permission.count({
          where: { ...identity, userId: userThree.id },
        })
      ).resolves.toBe(0)
    })
  })

  it.each([
    'attach',
    'delete',
  ] as const)('allows group deletion to restore a surviving grant during concurrent chatbot sharing and KB %s', async (operation) => {
    const ownerId = userOneCtx.user.sub
    const course = await seedCourse({}, userOneCtx)
    const { id: chatbotId } = await prisma.chatbot.create({
      data: { name: 'Shared chatbot', ownerId, courseId: course.id },
    })
    const { id: kbId } = await prisma.kB.create({
      data: { name: 'Shared KB', ownerId },
    })
    const server = {
      name: 'KB',
      url: 'http://localhost:1417/mcp',
      authType: 'scope_token',
      isActive: true,
    }
    await prisma.chatbotMCPServer.upsert({
      where: { name: server.name },
      create: server,
      update: { isActive: true },
    })
    if (operation === 'delete') {
      await attachKbToChatbot({ chatbotId, kbId }, userOneCtx)
    }
    const group = await createUserGroup(
      { name: 'Managers', members: [{ shortnameOrEmail: userTwo.shortname }] },
      userOneCtx
    )
    await shareObject(
      {
        kbId,
        shortnameOrEmail: userTwo.shortname,
        permissionLevel: PermissionLevel.READ,
        propagation: false,
      },
      userOneCtx
    )
    for (const target of [{ kbId }, { chatbotId }]) {
      await shareObject(
        {
          ...target,
          userGroupId: group!.id,
          permissionLevel: PermissionLevel.ADMIN,
          propagation: false,
        },
        userOneCtx
      )
    }

    // Group deletion cascades through the Admin grant. Reconstructing the
    // surviving Read permission needs a foreign-key check against the KB.
    const removed = createDeferred<number>()
    const release = createDeferred<void>()
    const deletion = deleteUserGroup(
      { groupId: group!.id },
      pauseRevocation(userOneCtx, removed.resolve, release.promise)
    )
    let grant: ReturnType<typeof shareObject> | undefined
    let bindingChange: Promise<unknown> | undefined
    try {
      const pid = await bounded(removed.promise, 'group deletion')
      grant = shareObject(
        {
          chatbotId,
          shortnameOrEmail: userThree.shortname,
          permissionLevel: PermissionLevel.READ,
          propagation: false,
        },
        userTwoCtx
      )
      const adminPid = await waitForLockWait(
        prisma,
        pid,
        'FROM "public"."UserGroup"'
      )
      bindingChange =
        operation === 'attach'
          ? attachKbToChatbot({ chatbotId, kbId }, userOneCtx)
          : deleteKb({ id: kbId }, userOneCtx)
      await waitForLockWait(prisma, adminPid, 'FROM "public"."Chatbot"')
      release.resolve(undefined)
      const [deleted, shared, result] = await bounded(
        Promise.all([deletion, grant, bindingChange]),
        'sharing and KB binding changes'
      )
      expect(deleted).toBe(true)
      expect(shared).toBeNull()
      expect(result).toMatchObject(
        operation === 'attach'
          ? { chatbotId, enabledKbId: kbId }
          : { id: kbId, deletedAt: expect.any(Date) }
      )
    } finally {
      release.resolve(undefined)
      await Promise.allSettled([deletion, grant, bindingChange])
    }
    await expect(
      prisma.permission.count({ where: { chatbotId, userId: userThree.id } })
    ).resolves.toBe(0)
    await expect(
      prisma.kBChatbot.count({ where: { kbId, chatbotId, isEnabled: true } })
    ).resolves.toBe(operation === 'attach' ? 1 : 0)
    if (operation === 'attach') {
      await expect(
        prisma.derivedPermission.findUnique({
          where: { kbId_userId: { kbId, userId: userTwoCtx.user.sub } },
        })
      ).resolves.toMatchObject({ permissionLevel: PermissionLevel.READ })
    }
  })

  it('lets revocation recompute finish against a concurrent shared write', async () => {
    const kb = await prisma.kB.create({
      data: { name: 'Shared lock regression', ownerId: userOneCtx.user.sub },
    })
    const group = await createUserGroup(
      {
        name: 'KB lock regression group',
        members: [{ shortnameOrEmail: userTwo.shortname }],
      },
      userOneCtx
    )
    await shareObject(
      {
        kbId: kb.id,
        permissionLevel: PermissionLevel.READ,
        shortnameOrEmail: userTwo.shortname,
        propagation: false,
      },
      userOneCtx
    )
    const groupPermission = await shareObject(
      {
        kbId: kb.id,
        permissionLevel: PermissionLevel.WRITE,
        userGroupId: group!.id,
        propagation: false,
      },
      userOneCtx
    )

    const permissionDeleted = createDeferred<number>()
    const continueDelete = createDeferred<void>()
    const revokeCtx = pauseRevocation(
      userOneCtx,
      permissionDeleted.resolve,
      continueDelete.promise
    )

    let revocation: ReturnType<typeof revokeObjectAccess> | undefined
    let liveWrite: ReturnType<typeof updateKb> | undefined
    try {
      revocation = revokeObjectAccess(
        { permissionId: groupPermission!.permissionId, kbId: kb.id },
        revokeCtx
      )
      const blockerPid = await bounded(
        permissionDeleted.promise,
        'the paused revocation transaction'
      )
      liveWrite = updateKb(
        { id: kb.id, name: 'Written while revoking' },
        userTwoCtx
      )

      await waitForLockWait(prisma, blockerPid, 'FROM "public"."KB"')
      continueDelete.resolve(undefined)

      const [revocationResult, liveWriteResult] = await Promise.allSettled([
        revocation,
        liveWrite,
      ])
      expect(revocationResult).toEqual({
        status: 'fulfilled',
        value: groupPermission!.permissionId,
      })
      expect(liveWriteResult).toEqual({
        status: 'rejected',
        reason: expect.objectContaining({ message: 'KB not found' }),
      })
    } finally {
      continueDelete.resolve(undefined)
      const pendingOperations: Array<Promise<unknown>> = []
      if (revocation) pendingOperations.push(revocation)
      if (liveWrite) pendingOperations.push(liveWrite)
      await Promise.allSettled(pendingOperations)
    }

    await expect(
      prisma.permission.findUnique({
        where: { id: groupPermission!.permissionId },
      })
    ).resolves.toBeNull()
    await expect(
      prisma.derivedPermission.findUnique({
        where: { kbId_userId: { kbId: kb.id, userId: userTwoCtx.user.sub } },
      })
    ).resolves.toMatchObject({ permissionLevel: PermissionLevel.READ })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kb.id } })
    ).resolves.toMatchObject({ name: 'Shared lock regression' })
  })
})
