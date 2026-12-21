// import { useSentry } from '@envelop/sentry'

import { createRequire } from 'node:module'
import { EnvelopArmor } from '@escape.tech/graphql-armor'
import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention'
import { usePersistedOperations } from '@graphql-yoga/plugin-persisted-operations'
// import { useResponseCache } from '@graphql-yoga/plugin-response-cache'
import {
  forcedFeatureFlagPayload,
  normalizeFeatureFlagEnvironment,
} from '@klicker-uzh/feature-flags'
import {
  downloadAssessmentExport,
  downloadAssessmentTranscriptExport,
  downloadResearchExport,
  enhanceContext,
  requestAssessmentTranscriptExport,
  schema,
} from '@klicker-uzh/graphql'
import { verifyJWT } from '@klicker-uzh/util'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import { createYoga } from 'graphql-yoga'
import { pickVerifiedToken, readCookieValues } from './cookieTokens.js'
import { registerKBHttpRoutes } from './kbHttpRoutes.js'

const require = createRequire(import.meta.url)
const persistedOperations = require('@klicker-uzh/graphql/dist/server.json')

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

  // Custom JWT middleware to replace passport-jwt
  async function jwtMiddleware(req: any, res: any, next: any) {
    // Checks one duplicate participant cookie with the same secret as the
    // authentication below. A skipped expired copy is expected, so a failure
    // is not logged here.
    const verifyCandidate = (value: string) =>
      verifyJWT(value, process.env.APP_SECRET as string, { logFailure: false })
    let token = null

    // Assessment mode: only check for student NextAuth cookie
    if (process.env.ASSESSMENT_MODE === 'true') {
      if (
        req.headers.origin?.includes(
          process.env.APP_MANAGE_SUBDOMAIN ?? 'manage'
        ) ||
        req.headers.origin?.includes(
          process.env.APP_CONTROL_SUBDOMAIN ?? 'control'
        )
      ) {
        token = req.cookies?.['next-auth.session-token']
      } else if (
        req.headers.origin?.includes(
          process.env.APP_ASSESSMENT_SUBDOMAIN ?? 'assessment'
        )
      ) {
        token = req.cookies?.['next-auth.participant-session-token']
      }
    } else {
      if (
        req.headers.origin?.includes(
          process.env.APP_MANAGE_SUBDOMAIN ?? 'manage'
        ) ||
        req.headers.origin?.includes(
          process.env.APP_CONTROL_SUBDOMAIN ?? 'control'
        )
      ) {
        token = req.cookies?.['next-auth.session-token']
      } else if (
        req.headers.origin?.includes(process.env.APP_STUDENT_SUBDOMAIN ?? 'pwa')
      ) {
        token =
          (await pickVerifiedToken(
            readCookieValues(req.headers.cookie, 'participant_token'),
            verifyCandidate
          )) ??
          req.cookies?.['temporary_participant_token'] ??
          req.cookies?.['next-auth.session-token']
      }
    }

    // ! DO NOT TOUCH - assessment live quiz mode relies on it
    token =
      token ?? req.headers['authorization']?.replace('Bearer ', '') ?? null

    let user = null
    if (token) {
      try {
        user = await verifyJWT(token, process.env.APP_SECRET as string)
      } catch (error) {
        // JWT verification failed, continue with user = null
        console.log('JWT verification failed:', error)
      }
    }

    req.locals = { user }
    next()
  }

  // The ingestion bridge authenticates with its own gateway key and webhook
  // signature. Register these routes before the end-user JWT middleware so a
  // system bearer key is never interpreted as a Klicker session token.
  registerKBHttpRoutes(app, { prisma })

  app.use(cookieParser())
  app.use(jwtMiddleware)

  // Shared by every data export route: the management origin plus the CSRF
  // header, no-store/nosniff headers and an authenticated user.
  const guardDataExport = (req: any, res: any) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition')
    if (
      !process.env.APP_ORIGIN_MANAGE ||
      req.headers.origin !== process.env.APP_ORIGIN_MANAGE ||
      req.headers['x-graphql-yoga-csrf'] !== '1'
    ) {
      res.status(403).json({ code: 'DATA_EXPORT_FORBIDDEN' })
      return false
    }
    if (!req.locals?.user) {
      res.status(401).json({ code: 'DATA_EXPORT_UNAUTHENTICATED' })
      return false
    }
    return true
  }

  const dataExportContext = (req: any, res: any) => ({
    req,
    res,
    user: req.locals.user,
    prisma,
    redisExec,
    redisAssessmentExec,
    pubSub,
    emitter,
    hatchet,
    tasks,
    featureFlags,
  })

  const sendDataExportError = (res: any, error: unknown) => {
    const candidate = error as { extensions?: { code?: unknown } }
    const code = candidate.extensions?.code
    const knownCodes = [
      'DATA_EXPORT_FORBIDDEN',
      'DATA_EXPORT_INVALID_REQUEST',
      'DATA_EXPORT_CLASS_UNAVAILABLE',
      'DATA_EXPORT_TOO_LARGE',
      'DATA_EXPORT_ELIGIBILITY_CHANGED',
      'DATA_EXPORT_REQUEST_ALREADY_USED',
      'DATA_EXPORT_CANCELLED',
      'DATA_EXPORT_UNAVAILABLE',
    ]
    const safeCode =
      typeof code === 'string' && knownCodes.includes(code)
        ? code
        : 'DATA_EXPORT_FAILED'
    if (safeCode === 'DATA_EXPORT_FAILED') {
      console.error('Data export failed unexpectedly')
    }
    const statusByCode: Record<string, number> = {
      DATA_EXPORT_FORBIDDEN: 403,
      DATA_EXPORT_TOO_LARGE: 413,
      DATA_EXPORT_ELIGIBILITY_CHANGED: 409,
      DATA_EXPORT_REQUEST_ALREADY_USED: 409,
      DATA_EXPORT_UNAVAILABLE: 503,
      DATA_EXPORT_FAILED: 500,
    }
    const status = statusByCode[safeCode] ?? 400
    res.status(status).json({ code: safeCode })
  }

  app.post(
    ['/api/data-exports/research', '/api/data-exports/assessment'],
    express.json({ limit: '32kb' }),
    async (req: any, res) => {
      if (!guardDataExport(req, res)) return
      const controller = new AbortController()
      const cancel = () => controller.abort()
      res.once('close', cancel)
      try {
        const isAssessment = req.path === '/api/data-exports/assessment'
        const download = isAssessment
          ? downloadAssessmentExport
          : downloadResearchExport
        const artifact = await download(
          req.body,
          dataExportContext(req, res),
          controller.signal
        )
        if (res.destroyed) return
        res.setHeader(
          'Content-Type',
          isAssessment
            ? 'text/csv; charset=utf-8'
            : 'application/json; charset=utf-8'
        )
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${isAssessment ? 'assessment' : 'research'}-${artifact.exportId}.${isAssessment ? 'csv' : 'json'}"`
        )
        res.status(200).send(artifact.body)
      } catch (error) {
        if (res.destroyed) return
        sendDataExportError(res, error)
      } finally {
        res.off('close', cancel)
      }
    }
  )

  // Chat transcripts are built asynchronously: the POST only schedules the
  // build, the GET reports the status and hands out the ZIP once.
  app.post(
    '/api/data-exports/assessment-transcripts',
    express.json({ limit: '16kb' }),
    async (req: any, res) => {
      if (!guardDataExport(req, res)) return
      try {
        const { exportId } = await requestAssessmentTranscriptExport(
          req.body,
          dataExportContext(req, res)
        )
        res.status(202).json({ exportId })
      } catch (error) {
        if (res.destroyed) return
        sendDataExportError(res, error)
      }
    }
  )

  app.get(
    '/api/data-exports/assessment-transcripts/:exportId',
    async (req: any, res) => {
      if (!guardDataExport(req, res)) return
      try {
        const result = await downloadAssessmentTranscriptExport(
          req.params.exportId,
          dataExportContext(req, res)
        )
        if (res.destroyed) return
        if (result.status !== 'READY') {
          res.status(200).json({ status: result.status })
          return
        }
        res.setHeader('Content-Type', 'application/zip')
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="assessment-transcripts-${result.exportId}.zip"`
        )
        res.status(200).send(result.body)
      } catch (error) {
        if (res.destroyed) return
        sendDataExportError(res, error)
      }
    }
  )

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
      //   //   console.log(executionArgs)
      //   //   if (!executionArgs.operationName) {
      //   //     return true
      //   //   }
      //   //   return false
      //   // },
      // }),
      // useGraphQlJit(),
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
    logging: true,
    cors: false,
    maskedErrors: !process.env.DEBUG,
    graphqlEndpoint: '/api/graphql',
  })

  app.use('/healthz', (req, res) => {
    res.send('OK')
  })

  app.use('/api/graphql', yogaApp as any)

  return { app, yogaApp }
}

export default prepareApp
