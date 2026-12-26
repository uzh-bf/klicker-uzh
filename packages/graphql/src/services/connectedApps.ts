// The external apps a lecturer connected to the lecturer MCP server. apps/auth
// keeps one grant per approval, and every code and refresh token issued under
// it carries the grant's id.

import type * as DB from '@klicker-uzh/prisma/client'
import type { ContextWithUser } from '../lib/context.js'

export interface IConnectedApp {
  // Identifies the app: the URL of its metadata document, or the id of a
  // client that operations registered by hand.
  clientId: string
  connectedAt: Date
  lastActiveAt: Date
  expiresAt: Date | null
}

type ConnectedAppsContext = {
  prisma: Pick<DB.PrismaClient, 'oAuthServerRecord'>
  user: Pick<ContextWithUser['user'], 'sub' | 'scope'>
}

// Only a personal Edu-ID login can connect an app, so a delegated login
// neither sees nor ends the connections.
function isAccountOwner(ctx: ConnectedAppsContext) {
  return ctx.user.scope === 'ACCOUNT_OWNER'
}

export async function getConnectedApps(
  ctx: ConnectedAppsContext
): Promise<IConnectedApp[] | null> {
  if (!isAccountOwner(ctx)) return null

  const grants = await ctx.prisma.oAuthServerRecord.findMany({
    where: {
      model: 'Grant',
      userId: ctx.user.sub,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'asc' },
  })
  // Each refresh stores a new token, so the latest one tells when the app last
  // renewed its access.
  const tokens = await ctx.prisma.oAuthServerRecord.groupBy({
    by: ['grantId'],
    where: {
      model: 'RefreshToken',
      grantId: { in: grants.map(({ id }) => id) },
    },
    _max: { createdAt: true },
  })
  const lastRenewals = new Map(
    tokens.map(({ grantId, _max }) => [grantId, _max.createdAt])
  )

  // An app connected twice holds two grants but is one entry for the lecturer.
  const apps = new Map<string, IConnectedApp>()
  for (const { id, payload, createdAt, expiresAt } of grants) {
    const { clientId } = payload as { clientId: string }
    const lastActiveAt = lastRenewals.get(id) ?? createdAt
    const previous = apps.get(clientId)?.lastActiveAt
    apps.set(clientId, {
      clientId,
      connectedAt: createdAt,
      lastActiveAt:
        previous && previous > lastActiveAt ? previous : lastActiveAt,
      expiresAt,
    })
  }
  return [...apps.values()].sort(
    (a, b) => b.lastActiveAt.getTime() - a.lastActiveAt.getTime()
  )
}

/**
 * Ends every connection of an app. It can no longer renew its access or have a
 * token exchanged; an access token it already holds works until it expires,
 * at most 15 minutes later.
 */
export async function disconnectApp(
  { clientId }: { clientId: string },
  ctx: ConnectedAppsContext
): Promise<string | null> {
  if (!isAccountOwner(ctx)) return null

  const grants = await ctx.prisma.oAuthServerRecord.findMany({
    where: {
      model: 'Grant',
      userId: ctx.user.sub,
      payload: { path: ['clientId'], equals: clientId },
    },
    select: { id: true },
  })
  if (grants.length === 0) return null

  const grantIds = grants.map(({ id }) => id)
  await ctx.prisma.oAuthServerRecord.deleteMany({
    where: {
      OR: [
        { model: 'Grant', id: { in: grantIds } },
        { grantId: { in: grantIds } },
      ],
    },
  })
  // Belongs to the audit log of the authorization server (apps/auth).
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      event: 'oauth_app_disconnected',
      service: 'backend',
      subjectId: ctx.user.sub,
      clientId,
    })
  )
  return clientId
}
