// PostgreSQL persistence for oidc-provider.

import crypto from 'node:crypto'
import { prisma } from '@klicker-uzh/prisma'
import type { Prisma } from '@klicker-uzh/prisma/client'
import type { Adapter, AdapterPayload } from 'oidc-provider'
import { errors } from 'oidc-provider'

// For these models the identifier is the credential itself, so it is removed
// from the stored payload as well and restored from the lookup value.
const BEARER_MODELS = new Set(['AuthorizationCode', 'RefreshToken'])

export function artifactKey(model: string, id: string): string {
  return crypto.createHash('sha256').update(`${model}:${id}`).digest('hex')
}

export class PrismaOAuthAdapter implements Adapter {
  constructor(private readonly model: string) {}

  async upsert(id: string, payload: AdapterPayload, expiresIn?: number) {
    // Each authorization starts with an interaction, which makes this a cheap,
    // regular moment to drop what has expired.
    if (this.model === 'Interaction') {
      await prisma.oAuthArtifact.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      })
    }

    const { jti, ...withoutId } = payload
    const data = {
      model: this.model,
      payload: (BEARER_MODELS.has(this.model)
        ? withoutId
        : payload) as Prisma.InputJsonObject,
      uid: payload.uid ?? null,
      grantId: payload.grantId ?? null,
      userId: payload.accountId ?? null,
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
    }
    const key = artifactKey(this.model, id)

    await prisma.oAuthArtifact.upsert({
      where: { id: key },
      create: { id: key, ...data },
      update: data,
    })
  }

  async find(id: string) {
    const payload = await this.load({ id: artifactKey(this.model, id) })
    return payload && BEARER_MODELS.has(this.model)
      ? { ...payload, jti: id }
      : payload
  }

  async findByUid(uid: string) {
    return this.load({ model: this.model, uid })
  }

  // Only the device flow uses this lookup, and it is not enabled.
  async findByUserCode() {
    return undefined
  }

  async consume(id: string) {
    // Conditional, so two concurrent redemptions of one code or refresh token
    // cannot both succeed.
    const { count } = await prisma.oAuthArtifact.updateMany({
      where: { id: artifactKey(this.model, id), consumedAt: null },
      data: { consumedAt: new Date() },
    })
    if (count !== 1) throw new errors.InvalidGrant('already used')
  }

  async destroy(id: string) {
    await prisma.oAuthArtifact.deleteMany({
      where: { id: artifactKey(this.model, id) },
    })
  }

  async revokeByGrantId(grantId: string) {
    await prisma.oAuthArtifact.deleteMany({
      where: { model: this.model, grantId },
    })
  }

  private async load(
    where: Prisma.OAuthArtifactWhereInput
  ): Promise<AdapterPayload | undefined> {
    const artifact = await prisma.oAuthArtifact.findFirst({
      where: {
        ...where,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    })
    if (!artifact) return undefined

    return {
      ...(artifact.payload as AdapterPayload),
      ...(artifact.consumedAt
        ? { consumed: Math.floor(artifact.consumedAt.getTime() / 1000) }
        : {}),
    }
  }
}
