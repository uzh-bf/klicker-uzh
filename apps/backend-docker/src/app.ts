// import { useSentry } from '@envelop/sentry'

import { hash } from 'node:crypto'
import { createRequire } from 'node:module'
import { EnvelopArmor } from '@escape.tech/graphql-armor'
import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention'
import { usePersistedOperations } from '@graphql-yoga/plugin-persisted-operations'
// import { useResponseCache } from '@graphql-yoga/plugin-response-cache'
import {
  forcedFeatureFlagPayload,
  normalizeFeatureFlagEnvironment,
} from '@klicker-uzh/feature-flags'
import { enhanceContext, schema } from '@klicker-uzh/graphql'
import { COOKIE_NAMES, cookieName, verifyJWT } from '@klicker-uzh/util'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import { GraphQLError } from 'graphql'
import { createYoga, type Plugin as YogaPlugin } from 'graphql-yoga'
import { firstVerifiedSession, readCookieValues } from './cookieTokens.js'
import { registerKBHttpRoutes } from './kbHttpRoutes.js'
import { toSafeError } from '@klicker-uzh/logging/node'
import { logger } from './logger.js'
import {
  requestLoggingMiddleware,
  setRequestLogRoute,
} from './requestLogging.js'

const require = createRequire(import.meta.url)
const persistedOperations = require('@klicker-uzh/graphql/dist/server.json')

function sessionTokens(req: Request): string[] {
  const { origin, cookie, authorization } = req.headers
  const read = (name: string) => req.cookies?.[cookieName(name)] as unknown
  let token: unknown
  if (
    origin?.includes(process.env.APP_MANAGE_SUBDOMAIN ?? 'manage') ||
    origin?.includes(process.env.APP_CONTROL_SUBDOMAIN ?? 'control')
  ) {
    token = read(COOKIE_NAMES.NEXT_AUTH_MANAGER_SESSION)
  } else if (process.env.ASSESSMENT_MODE === 'true') {
    if (
      origin?.includes(process.env.APP_ASSESSMENT_SUBDOMAIN ?? 'assessment')
    ) {
      token = read(COOKIE_NAMES.NEXT_AUTH_PARTICIPANT_SESSION)
    }
  } else if (origin?.includes(process.env.APP_STUDENT_SUBDOMAIN ?? 'pwa')) {
    const values = readCookieValues(
      cookie,
      cookieName(COOKIE_NAMES.PARTICIPANT_TOKEN)
    )
    if (values.length) return values
    token =
      read(COOKIE_NAMES.TEMPORARY_PARTICIPANT_TOKEN) ??
      read(COOKIE_NAMES.NEXT_AUTH_MANAGER_SESSION)
  }

  // The live assessment quiz relies on this bearer fallback.
  token ??= authorization?.replace('Bearer ', '')
  return typeof token === 'string' && token ? [token] : []
}

function prepareApp({
  prisma,
  redisExec,
  redisAssessmentExec,
  pubSub,
  cache,
  emitter,
  hatchet,
  elementGenerationRuntime,
  tasks,
  featureFlags,
}: any) {
  const armor = new EnvelopArmor({
    maxDepth: {
      enabled: false,
    },
    costLimit: {
      enabled: false,
    },
  })
  const enhancements = armor.protect()

  const app = express()

  app.use(requestLoggingMiddleware(logger))

  // Local browsers use the same explicit development flags as the backend.
  if (process.env.NODE_ENV === 'development') {
    app.get('/__growthbook__/api/features/sdk-test', (_req, res) => {
      res.set('Cache-Control', 'no-store').json({
        features: forcedFeatureFlagPayload(
          process.env.FEATURE_FLAGS_FORCED_ON,
          normalizeFeatureFlagEnvironment(
            process.env.GROWTHBOOK_ENV ?? process.env.NODE_ENV
          )
        ),
      })
    })
  }

  app.use(
    cors({
      origin(origin, cb) {
        cb(null, origin)
      },
      credentials: true,
      optionsSuccessStatus: 200,
    })
  )

  // The ingestion bridge authenticates with its own gateway key and webhook
  // signature. Register these routes before the end-user JWT middleware so a
  // system bearer key is never interpreted as a Klicker session token.
  registerKBHttpRoutes(app, { prisma })

  app.use(cookieParser())
  const sessions = new WeakMap<Request, string[]>()
  app.use((req, res, next) => {
    const tokens = sessionTokens(req)
    // Browsers can legitimately have host-only and domain copies. Bound the
    // work within one request before checking any duplicate signatures.
    if (tokens.length > 4) {
      res.sendStatus(400)
      return
    }
    if (tokens.length) sessions.set(req, tokens)
    next()
  })

  const sessionLimit = {
    windowMs: 1000,
    legacyHeaders: false,
    skip: (req: Request) => !sessions.has(req),
    handler: (_req: Request, res: Response) => {
      res.set('Retry-After', '1').sendStatus(429)
    },
  }
  // Bound outstanding and failed checks even when credentials keep changing.
  // Invalid JWTs continue anonymously, so HTTP status alone is insufficient.
  app.use(
    rateLimit({
      ...sessionLimit,
      limit: 4096,
      keyGenerator: () => 'jwt',
      requestPropertyName: 'jwtBudget',
      skipSuccessfulRequests: true,
      requestWasSuccessful: (_req, res) => !res.locals.invalidSession,
    })
  )
  // Classrooms can share an IP, so isolate each presented set of credentials.
  // Rate-limit state holds only digests, never JWTs or forwarded addresses.
  app.use(
    rateLimit({
      ...sessionLimit,
      limit: 100,
      keyGenerator: (req) => hash('sha256', JSON.stringify(sessions.get(req))),
    })
  )

  app.use(function jwtMiddleware(req, res, next) {
    const tokens = sessions.get(req) ?? []
    sessions.delete(req)
    void firstVerifiedSession(tokens, (value) =>
      verifyJWT(value, process.env.APP_SECRET as string, { logFailure: false })
    )
      .then((user) => {
        res.locals.invalidSession = tokens.length > 0 && !user
        Object.assign(req, { locals: { ...(req as any).locals, user } })
        next()
      })
      .catch(next)
  })

  const yogaApp = createYoga({
    schema,
    plugins: [
      // useResponseCache({
      //   // set the TTL to 0 to disable response caching by default
      //   ttl: 0,
      //   // set caching for each type individually
      //   // ttlPerType: {
      //   //   Participant: 60000,
      //   //   Course: 60000,
      //   //   PracticeQuiz: 60000,
      //   //   MicroLearning: 60000,
      //   //   ElementInstance: 60000,
      //   //   Participation: 0,
      //   //   LeaderboardEntry: 0,
      //   // },
      //   cache,
      //   session(req) {
      //     // extract user id from locals as stored in passport auth middleware
      //     return req.body?.locals?.user?.sub ?? null
      //   },
      // }),
      useCSRFPrevention({
        requestHeaders: ['x-graphql-yoga-csrf'], // default
      }),
      usePersistedOperations({
        allowArbitraryOperations:
          process.env.NODE_ENV === 'development' ||
          process.env.NODE_ENV === 'test',
        getPersistedOperation(sha256Hash: string) {
          return persistedOperations[sha256Hash]
        },
      }),
      // process.env.SENTRY_DSN &&
      // useSentry({
      //   includeRawResult: false, // set to `true` in order to include the execution result in the metadata collected
      //   includeResolverArgs: false, // set to `true` in order to include the args passed to resolvers
      //   includeExecuteVariables: false, // set to `true` in order to include the operation variables values
      //   // appendTags: args => {}, // if you wish to add custom "tags" to the Sentry transaction created per operation
      //   // configureScope: (args, scope) => {}, // if you wish to modify the Sentry scope
      //   // skip: (executionArgs) => {
      //   //   if (!executionArgs.operationName) {
      //   //     return true
      //   //   }
      //   //   return false
      //   // },
      // }),
      // useGraphQlJit(),
      // Yoga's own logger is disabled below. Resolver errors answer with
      // HTTP 200, so the request log cannot see them; log unexpected ones here.
      {
        onExecute: ({ args }) => ({
          onExecuteDone: ({ result }) => {
            if (!('errors' in result) || !result.errors) return
            const log = (args.contextValue as any)?.req?.locals?.log ?? logger
            for (const error of result.errors) {
              const cause = error.originalError
              if (!cause || cause instanceof GraphQLError) continue
              log.error(
                {
                  event: 'graphql.execution.failed',
                  outcome: 'failure',
                  err: toSafeError('GraphQL execution error', cause),
                },
                'GraphQL execution error'
              )
            }
          },
        }),
      } satisfies YogaPlugin,
      ...enhancements.plugins,
    ].filter(Boolean) as Plugin[],
    context: enhanceContext({
      prisma,
      redisExec,
      redisAssessmentExec,
      pubSub,
      emitter,
      hatchet,
      elementGenerationRuntime,
      tasks,
      featureFlags,
    }),
    logging: false,
    cors: false,
    maskedErrors: !process.env.DEBUG,
    graphqlEndpoint: '/api/graphql',
  })

  app.use('/healthz', (req, res) => {
    res.send('OK')
  })

  app.use('/api/graphql', setRequestLogRoute('/api/graphql'), yogaApp as any)

  return { app, yogaApp }
}

export default prepareApp
