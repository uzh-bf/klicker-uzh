import * as DB from '@klicker-uzh/prisma/client'
import type { PrismaTransactionClient } from '../types.js'

// arbitrary but fixed key ("perm" in ASCII), shared by all permission changes
const PERMISSION_CHANGE_LOCK_KEY = 0x7065726d
const PERMISSION_CHANGE_LOCK_TIMEOUT = '15s'

/**
 * Serializes permission changes across the whole database until the end of the
 * surrounding transaction. Without it, two concurrent changes can each recompute
 * derived permissions without seeing the other one, which can leave revoked
 * access in place.
 *
 * Call this as the first statement of a READ COMMITTED transaction that changes
 * direct permissions, ownership or group membership, and read the affected users
 * and objects only afterwards. Recomputations acquire the lock themselves as a
 * fallback; acquiring it again in the same transaction does not block.
 *
 * @param prisma - Prisma transaction client for database operations
 */
export async function lockPermissionChanges(prisma: PrismaTransactionClient) {
  // the timeout only applies to this lock, the previous value is restored
  await prisma.$executeRaw(
    DB.Prisma.sql`
      WITH previous AS MATERIALIZED (
        SELECT current_setting('lock_timeout') AS "lockTimeout"
      )
      SELECT
        set_config('lock_timeout', ${PERMISSION_CHANGE_LOCK_TIMEOUT}, true),
        pg_advisory_xact_lock(${PERMISSION_CHANGE_LOCK_KEY}::bigint),
        set_config('lock_timeout', previous."lockTimeout", true)
      FROM previous
    `
  )
}

/**
 * Runs a permission change under the permission change lock. The lock
 * only lasts as long as a transaction, so a client without a transaction gets
 * one for the duration of the change. Changes to a permission source and the
 * following recomputation belong into the same call.
 *
 * @param prisma - Prisma client or transaction client for database operations
 * @param change - Change to run with the locked transaction client
 */
export async function withPermissionChangeLock<T>(
  prisma: PrismaTransactionClient,
  change: (prisma: PrismaTransactionClient) => Promise<T>
): Promise<T> {
  // transaction clients also expose $transaction, but never $connect
  if (typeof (prisma as DB.PrismaClient).$connect === 'function') {
    return await (prisma as DB.PrismaClient).$transaction(
      async (transaction) => {
        await lockPermissionChanges(transaction)
        return await change(transaction)
      },
      { maxWait: 10000, timeout: 60000 }
    )
  }

  await lockPermissionChanges(prisma)
  return await change(prisma)
}
