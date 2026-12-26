// Storage adapter of the authorization server: every record of the
// oidc-provider library lives in one Postgres table, keyed by record kind
// and id. Records expire through `expiresAt`; a read of an expired record
// returns nothing, and expired rows are pruned on write.

import { createHash } from 'node:crypto'
import type { Prisma, PrismaClient } from '@klicker-uzh/prisma/client'
import { type Adapter, type AdapterPayload, errors } from 'oidc-provider'

type RecordStore = Pick<PrismaClient, 'oAuthServerRecord'>

// Kinds whose payload names the lecturer they belong to. The account id is
// kept in its own column so deleting the account cascades to these rows.
const ACCOUNT_MODELS = new Set([
  'Grant',
  'Session',
  'AuthorizationCode',
  'RefreshToken',
])

// Kinds whose id is the credential itself. The table holds only its hash, so
// nobody can use a code or refresh token read from the database or a backup.
const CREDENTIAL_MODELS = new Set(['AuthorizationCode', 'RefreshToken'])

// Lowest interval between two pruning passes of one adapter instance.
const PRUNE_INTERVAL_MS = 10 * 60 * 1000

function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  )
}

export function createPrismaAdapterClass(store: RecordStore) {
  let lastPrune = 0

  async function pruneExpired(now: Date) {
    if (now.getTime() - lastPrune < PRUNE_INTERVAL_MS) return
    lastPrune = now.getTime()
    await store.oAuthServerRecord.deleteMany({
      where: { expiresAt: { lt: now } },
    })
  }

  return class PrismaOAuthAdapter implements Adapter {
    constructor(private readonly model: string) {}

    private key(id: string) {
      return CREDENTIAL_MODELS.has(this.model)
        ? createHash('sha256').update(id).digest('base64url')
        : id
    }

    async upsert(id: string, payload: AdapterPayload, expiresIn: number) {
      const now = new Date()
      const expiresAt =
        expiresIn > 0 ? new Date(now.getTime() + expiresIn * 1000) : null
      const userId =
        ACCOUNT_MODELS.has(this.model) && isUuid(payload.accountId)
          ? payload.accountId
          : null
      // `jti` repeats the id; find() restores it.
      const { jti: _credential, ...withoutId } = payload
      const data = {
        payload: (CREDENTIAL_MODELS.has(this.model)
          ? withoutId
          : payload) as Prisma.InputJsonValue,
        grantId: payload.grantId ?? null,
        uid: payload.uid ?? null,
        userId,
        expiresAt,
      }
      await store.oAuthServerRecord.upsert({
        where: { model_id: { model: this.model, id: this.key(id) } },
        create: { model: this.model, id: this.key(id), ...data },
        update: data,
      })
      await pruneExpired(now)
    }

    private async findWhere(where: Prisma.OAuthServerRecordWhereInput) {
      const record = await store.oAuthServerRecord.findFirst({
        where: { ...where, model: this.model },
      })
      if (!record) return undefined
      if (record.expiresAt && record.expiresAt.getTime() <= Date.now()) {
        return undefined
      }
      const payload = record.payload as AdapterPayload
      return record.consumedAt
        ? {
            ...payload,
            consumed: Math.floor(record.consumedAt.getTime() / 1000),
          }
        : payload
    }

    async find(id: string) {
      const payload = await this.findWhere({ id: this.key(id) })
      return payload && CREDENTIAL_MODELS.has(this.model)
        ? { ...payload, jti: id }
        : payload
    }

    findByUid(uid: string) {
      return this.findWhere({ uid })
    }

    // Device flow is not enabled, so no record carries a user code.
    async findByUserCode(_userCode: string) {
      return undefined
    }

    async consume(id: string) {
      // Conditional, so two concurrent uses of one code or refresh token
      // cannot both succeed.
      const { count } = await store.oAuthServerRecord.updateMany({
        where: { model: this.model, id: this.key(id), consumedAt: null },
        data: { consumedAt: new Date() },
      })
      if (count !== 1) throw new errors.InvalidGrant('already used')
    }

    async destroy(id: string) {
      await store.oAuthServerRecord.deleteMany({
        where: { model: this.model, id: this.key(id) },
      })
    }

    async revokeByGrantId(grantId: string) {
      await store.oAuthServerRecord.deleteMany({ where: { grantId } })
    }
  }
}
