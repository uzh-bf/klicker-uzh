import { appRouter } from '@klicker-uzh/api'
import type { Context } from '@klicker-uzh/graphql/dist/services.js'
import { createExpressMiddleware } from '@trpc/server/adapters/express'
import type { Express, Request, Response } from 'express'

export const TRPC_ENDPOINT = '/api/trpc'

// Requests authenticate with cookies. A cross-site form cannot set a custom
// header, which gives tRPC the same CSRF protection as the GraphQL endpoint.
const CSRF_HEADER = 'x-klicker-csrf'

export function registerTRPCRoutes(
  app: Express,
  createRequestContext: (base: Pick<Context, 'req' | 'res'>) => unknown
) {
  app.use(TRPC_ENDPOINT, (req: Request, res: Response, next) => {
    if (!req.headers[CSRF_HEADER]) {
      res.status(403).json({ error: 'Required CSRF header(s) not present' })
      return
    }
    next()
  })

  app.use(
    TRPC_ENDPOINT,
    createExpressMiddleware({
      router: appRouter,
      createContext: ({ req, res }) => {
        const base = { req: req as Context['req'], res }
        return { ...base, ...(createRequestContext(base) as object) } as Context
      },
      // Clients send queries as POST so that inputs such as e-mail searches
      // stay out of access logs.
      allowMethodOverride: true,
      maxBatchSize: 10,
      maxBodySize: 1024 * 1024,
      onError({ error, path }) {
        if (error.code === 'INTERNAL_SERVER_ERROR') {
          console.error(`[tRPC error]: ${path ?? 'unknown'}`, error.cause)
        }
      },
    })
  )
}
