import { signJWT } from '@klicker-uzh/util'
import type { LaunchContext } from 'ltijs'
import { type SigningSecret, selectSigningSecret } from './audienceSecrets.js'
import { extractLaunchContextClaims } from './launchClaims.js'
import { getChatbotLaunchBinding } from './launchTarget.js'

// Signs the short-lived participant JWT for a verified launch.
export async function issueLaunchToken(
  context: LaunchContext,
  target: URL,
  config: {
    appSecret: string
    audienceSecrets: Map<string, string>
    issuer: string
  }
): Promise<{
  jwt: string
  signing: SigningSecret['kind']
  hasContext: boolean
}> {
  const contextClaims = extractLaunchContextClaims(toLaunchToken(context))
  const signingSecret = selectSigningSecret(
    target,
    config.audienceSecrets,
    config.appSecret
  )

  const jwt = await signJWT(
    {
      sub: context.idToken.user.id,
      email: context.idToken.user.email,
      scope: 'LTI1.3',
      chatbotLaunch: getChatbotLaunchBinding(target),
      // the launch target origin; an audience app checks it against its own
      // origin. Klicker's own verifiers do not check aud, so an APP_SECRET
      // token stays a valid Klicker login wherever it is delivered
      aud: target.origin,
      ...contextClaims,
    },
    signingSecret.secret,
    {
      algorithm: 'HS256',
      expiresIn: '5m',
      issuer: config.issuer,
    }
  )

  return {
    jwt,
    signing: signingSecret.kind,
    hasContext: Boolean(contextClaims.context_id),
  }
}

// The launch-target and claim helpers read the ltijs 5 token shape.
export function toLaunchToken(context: LaunchContext) {
  return {
    user: context.idToken.user.id,
    platformContext: {
      custom: context.idToken.launch.custom,
      context: context.idToken.launch.context,
      roles: context.idToken.user.roles,
    },
  }
}
