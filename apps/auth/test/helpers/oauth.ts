// In-memory doubles for the OAuth authorization server journey. The routes,
// oidc-provider and the Prisma adapter stay the real implementation; only the
// database tables behind them are replaced.

import http from 'node:http'
import type { AddressInfo } from 'node:net'
import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next'

interface Artifact {
  id: string
  model: string
  payload: Record<string, unknown>
  uid: string | null
  grantId: string | null
  userId: string | null
  expiresAt: Date | null
  consumedAt: Date | null
}

export const artifacts = new Map<string, Artifact>()
export const users = new Map<
  string,
  { id: string; email: string; role: string }
>()

type Where = Partial<Artifact> & { expiresAt?: { lt: Date } }

function matches(artifact: Artifact, where: Where): boolean {
  return Object.entries(where).every(([key, value]) => {
    // The adapter's "not expired" filter.
    if (key === 'OR') {
      return !artifact.expiresAt || artifact.expiresAt > new Date()
    }
    if (key === 'expiresAt') {
      return (
        artifact.expiresAt !== null &&
        artifact.expiresAt < (value as { lt: Date }).lt
      )
    }
    return artifact[key as keyof Artifact] === value
  })
}

export const oauthPrisma = {
  oAuthArtifact: {
    async deleteMany({ where }: { where: Where }) {
      for (const [id, artifact] of artifacts) {
        if (matches(artifact, where)) artifacts.delete(id)
      }
    },
    async findFirst({ where }: { where: Where }) {
      return [...artifacts.values()].find((a) => matches(a, where)) ?? null
    },
    async updateMany({
      where,
      data,
    }: {
      where: Where
      data: Partial<Artifact>
    }) {
      const found = [...artifacts.values()].filter((a) => matches(a, where))
      for (const artifact of found) Object.assign(artifact, data)
      return { count: found.length }
    },
    async upsert({
      where,
      create,
      update,
    }: {
      where: { id: string }
      create: Omit<Artifact, 'consumedAt'>
      update: Partial<Artifact>
    }) {
      const existing = artifacts.get(where.id)
      artifacts.set(
        where.id,
        // Copied like a JSON column, so later mutations do not leak in.
        structuredClone(
          existing
            ? { ...existing, ...update }
            : { ...create, consumedAt: null }
        )
      )
    },
  },
  user: {
    async findUnique({ where }: { where: { id: string } }) {
      return users.get(where.id) ?? null
    },
  },
}

export type Route = {
  handler: NextApiHandler
  query: Record<string, string | string[]>
  parseBody: boolean
}

// Serves Next API routes over real HTTP, because oidc-provider works on the
// raw request and response streams.
export async function serveRoutes(route: (path: string) => Route | null) {
  const server = http.createServer(async (rawReq, rawRes) => {
    const url = new URL(rawReq.url ?? '/', 'http://localhost')
    const match = route(url.pathname)
    if (!match) {
      rawRes.writeHead(404).end()
      return
    }

    const req = rawReq as NextApiRequest
    const res = rawRes as unknown as NextApiResponse
    req.query = { ...Object.fromEntries(url.searchParams), ...match.query }
    req.cookies = Object.fromEntries(
      (req.headers.cookie ?? '')
        .split('; ')
        .filter(Boolean)
        .map((pair) => {
          const separator = pair.indexOf('=')
          return [pair.slice(0, separator), pair.slice(separator + 1)]
        })
    )
    if (match.parseBody) {
      let body = ''
      for await (const chunk of rawReq) body += chunk
      req.body = Object.fromEntries(new URLSearchParams(body))
    }
    res.status = (code) => {
      rawRes.statusCode = code
      return res
    }
    res.send = (body) => rawRes.end(body)
    res.redirect = ((status: number, location: string) => {
      rawRes.writeHead(status, { location }).end()
      return res
    }) as NextApiResponse['redirect']

    try {
      await match.handler(req, res)
    } catch (error) {
      console.error(error)
      rawRes.writeHead(500).end()
    }
  })
  await new Promise<void>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve())
  )
  return {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}
