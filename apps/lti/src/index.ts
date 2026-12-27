import { signJWT } from '@klicker-uzh/util'
import {
  ExpressHttpHandler,
  IdTokenValidationMethod,
  type LaunchContext,
  Provider,
} from 'ltijs'
import { parseAudienceSecrets, selectSigningSecret } from './audienceSecrets.js'
import { PostgresDatabaseManager } from './database.js'
import { extractLaunchContextClaims } from './launchClaims.js'
import {
  createLaunchOriginCompatibility,
  parseToolOrigin,
} from './launchOrigin.js'
import {
  appendJwt,
  getChatbotLaunchBinding,
  isAllowedLaunchHost,
  resolveLaunchTarget,
} from './launchTarget.js'
import { logger } from './logger.js'
import {
  type PlatformRegistration,
  parsePlatform,
  resolvePlatforms,
} from './platforms.js'
import { createRequestLogging } from './requestLogging.js'

// Validate required environment variables
if (!process.env.APP_ORIGIN_LTI) {
  logger.fatal(
    { event: 'service.configuration_invalid', variable: 'APP_ORIGIN_LTI' },
    'APP_ORIGIN_LTI is required but not defined'
  )
  process.exit(1)
}

const platforms = resolvePlatforms(process.env)

// fail fast on a malformed configuration instead of on the first launch
const AUDIENCE_SECRETS = parseAudienceSecrets(
  process.env.LTI_AUDIENCE_SECRETS,
  {
    appSecret: process.env.APP_SECRET as string,
    isAllowedHost: isAllowedLaunchHost,
  }
)

const database = new PostgresDatabaseManager(
  {
    host: process.env.LTI_DB_HOST,
    port: Number(process.env.LTI_DB_PORT ?? 5432),
    database: process.env.LTI_DB_NAME,
    user: process.env.LTI_DB_USER,
    password: process.env.LTI_DB_PASS,
    ssl: process.env.NODE_ENV !== 'development',
  },
  process.env.LTI_ENCRYPTION_KEY as string
)

const port = Number(process.env.LTI_PORT ?? 4000)

// No browser calls the LTI service cross-origin, so CORS stays off.
const toolOrigin = parseToolOrigin(process.env.APP_ORIGIN_LTI)
const requestLogging = createRequestLogging(toolOrigin)
const httpHandler = new ExpressHttpHandler(requestLogging.logger, {
  port,
  cors: false,
})
httpHandler.app.use(requestLogging.middleware)
httpHandler.app.use(
  createLaunchOriginCompatibility(
    toolOrigin,
    requestLogging.originCompatibility
  )
)

// ltijs 7 keeps the launch state in the browser's localStorage instead of
// cookies, so launches inside an LMS iframe also work when the browser blocks
// third-party cookies. The routes keep the paths the platforms are registered
// with.
const provider = new Provider({
  logger: requestLogging.logger,
  databaseManager: database,
  httpHandler,
  routes: { loginRoute: '/login', launchRoute: '/', keysetRoute: '/keys' },
})

// ltijs 7 responses cannot set cookies or headers, so the launch continues on
// a same-origin handoff route that issues the KlickerUZH token.
provider.onConnect(async (context, request, response) => {
  const launchTarget = resolveLaunchTarget(toLaunchToken(context), {
    query: request.query,
  })

  if (!launchTarget.ok) {
    logger.warn({
      event: 'lti.launch.rejected',
      targetSource: launchTarget.source ?? null,
      reason: launchTarget.reason,
      rawType: getRawType(launchTarget.rawValue),
    })
    return response.status(400).json({
      error: 'invalid_launch_target',
      reason: launchTarget.reason,
      source: launchTarget.source,
    })
  }

  const query: Record<string, string> = {}
  if (launchTarget.source === 'query') {
    query.redirectTo = launchTarget.target.href
  }
  context.redirect(response, '/handoff', { query })
})

httpHandler.app.get('/handoff', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')

  let context: LaunchContext
  try {
    context = await provider.getLaunchContext(String(req.query.ltik))
  } catch {
    // also the path of a reused handoff URL, whose launch is already deleted
    logger.warn({
      event: 'lti.handoff.rejected',
      reason: 'unknown_or_used_launch',
    })
    return res.status(401).json({ error: 'invalid_launch' })
  }

  // A launch issues one KlickerUZH token; a replayed handoff URL is rejected.
  // The launch is used up before its target is checked again, so a tampered
  // redirectTo cannot be retried with another target.
  let consumed: boolean
  try {
    consumed = await database.consumeIdToken(context.rawIdToken.id)
  } catch (error) {
    logger.error({ event: 'lti.handoff.failed', err: error })
    return res.status(500).json({ error: 'handoff_failed' })
  }
  if (!consumed) {
    logger.warn({
      event: 'lti.handoff.rejected',
      reason: 'used_or_expired_launch',
    })
    return res.status(401).json({ error: 'invalid_launch' })
  }

  const launchTarget = resolveLaunchTarget(toLaunchToken(context), {
    query: req.query as Record<string, unknown>,
  })
  if (!launchTarget.ok) {
    logger.warn({
      event: 'lti.handoff.rejected',
      reason: launchTarget.reason,
      targetSource: launchTarget.source ?? null,
    })
    return res.status(400).json({
      error: 'invalid_launch_target',
      reason: launchTarget.reason,
      source: launchTarget.source,
    })
  }

  const contextClaims = extractLaunchContextClaims(toLaunchToken(context))
  const signingSecret = selectSigningSecret(
    launchTarget.target,
    AUDIENCE_SECRETS,
    process.env.APP_SECRET as string
  )

  const jwt = await signJWT(
    {
      sub: context.idToken.user.id,
      email: context.idToken.user.email,
      scope: 'LTI1.3',
      chatbotLaunch: getChatbotLaunchBinding(launchTarget.target),
      // the launch target origin; an audience app checks it against its own
      // origin. Klicker's own verifiers do not check aud, so an APP_SECRET
      // token stays a valid Klicker login wherever it is delivered
      aud: launchTarget.target.origin,
      ...contextClaims,
    },
    signingSecret.secret,
    {
      algorithm: 'HS256',
      expiresIn: '5m',
      issuer: process.env.APP_ORIGIN_LTI,
    }
  )

  // the cookie is only read by Klicker apps; a token signed with an
  // audience secret would not verify there and must not replace theirs
  if (signingSecret.kind === 'app') {
    res.cookie('lti-token', jwt, {
      maxAge: 5 * 60 * 1000,
      path: '/',
      secure: true,
      sameSite: 'none',
      domain: process.env.COOKIE_DOMAIN as string,
    })
  }

  const redirectUrl = appendJwt(launchTarget.target, jwt)
  logger.info({
    event: 'lti.launch.redirect',
    targetSource: launchTarget.source,
    targetHost: launchTarget.target.hostname,
    signing: signingSecret.kind,
    hasContext: Boolean(contextClaims.context_id),
  })

  return res.redirect(redirectUrl)
})

// Registers each configured platform once and keeps its stored keys, so the
// public keyset the platform knows stays valid across restarts.
const setup = async () => {
  // ltijs's startup banner reports its default port, not the handler's
  await provider.listen({ silent: true })
  logger.info({ event: 'service.listening', port }, 'LTI service listening')

  // Platforms that only ltijs 5 still knew keep working after the upgrade. The
  // configuration wins when both list the same platform.
  const configured = new Set(
    platforms.map((p) => JSON.stringify([p.url, p.clientId]))
  )
  const legacy: PlatformRegistration[] = []
  for (const row of await database.getLegacyPlatforms()) {
    let platform: PlatformRegistration
    try {
      platform = parsePlatform(row, process.env, 'from ltijs 5')
    } catch {
      logger.warn(
        { event: 'lti.legacy_platform.skipped', reason: 'invalid' },
        'Skipped an invalid ltijs 5 platform'
      )
      continue
    }
    if (!configured.has(JSON.stringify([platform.url, platform.clientId]))) {
      legacy.push(platform)
    }
  }

  for (const registration of [...platforms, ...legacy]) {
    const fields = {
      name: registration.name,
      authenticationEndpoint: registration.authenticationEndpoint,
      accessTokenEndpoint: registration.accesstokenEndpoint,
      idTokenValidation: {
        method: IdTokenValidationMethod.JwkSet,
        key: registration.authConfig.key,
      },
    }
    const existing = await provider.platformManager.getPlatformByUrlAndClientId(
      registration.url,
      registration.clientId
    )
    if (existing) {
      await provider.platformManager.updatePlatform(existing, fields)
      continue
    }
    try {
      await provider.platformManager.registerPlatform({
        url: registration.url,
        clientId: registration.clientId,
        ...fields,
      })
    } catch (error) {
      // another replica registered the platform since the lookup above
      const registered =
        await provider.platformManager.getPlatformByUrlAndClientId(
          registration.url,
          registration.clientId
        )
      if (!registered) throw error
      await provider.platformManager.updatePlatform(registered, fields)
    }
  }
  logger.info(
    {
      event: 'lti.platforms.registered',
      count: platforms.length,
      legacyCount: legacy.length,
    },
    'LTI platforms registered'
  )
}

setup().catch((error: unknown) => {
  logger.fatal(
    { event: 'service.start_failed', err: error },
    'LTI platform initialization failed'
  )
  process.exit(1)
})

// The launch-target and claim helpers read the ltijs 5 token shape.
function toLaunchToken(context: LaunchContext) {
  return {
    user: context.idToken.user.id,
    platformContext: {
      custom: context.idToken.launch.custom,
      context: context.idToken.launch.context,
      roles: context.idToken.user.roles,
    },
  }
}

function getRawType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}
