// Runs in the managed container, where the real GraphQL worker dependencies live.
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

async function run() {
  await requireDisposableDatabase(prisma)
  const courseId = process.argv[2]
  const ownerId = process.argv[3]
  if (!courseId || !ownerId) throw new Error('Missing classroom course')
  const members = await prisma.participation.findMany({
    where: {
      courseId,
      course: {
        ownerId,
        owner: { email: ownerId + '@example.invalid', shortname: ownerId },
      },
    },
    select: {
      participantId: true,
      participant: { select: { username: true } },
    },
  })
  if (
    !members.length ||
    members.some(
      (m) => m.participant.username !== 's' + m.participantId.slice(0, 12)
    )
  )
    throw new Error('No classroom participants')

  // Keep the scheduled handler's selection, ordering, limits and transactions.
  // Narrow only its input queue to this synthetic class.
  const client = prisma.$extends({
    query: {
      participantAnalyticsWithdrawal: {
        async findMany({ args, query }) {
          return query({
            ...args,
            where: {
              AND: [
                args.where ?? {},
                {
                  participantId: {
                    in: members.map((row) => row.participantId),
                  },
                },
              ],
            },
          })
        },
      },
    },
  })
  // This opt-in workload is also usable on branches predating the worker.
  const moduleUrl = pathToFileURL(
    resolve('src/services/participantAnalyticsWithdrawal.ts')
  )
  const { handleParticipantAnalyticsWithdrawals } = await import(moduleUrl.href)
  await handleParticipantAnalyticsWithdrawals({}, { prisma: client }, {})
}
run()
  .catch(() => {
    console.error('Classroom withdrawal sweep failed')
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
