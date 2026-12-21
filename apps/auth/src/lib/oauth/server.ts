// Process-wide authorization server instance. Built once from the
// environment; null while the server is disabled.

import type { IncomingMessage, ServerResponse } from 'node:http'
import type Provider from 'oidc-provider'
import {
  OAUTH_MOUNT_PATH,
  type OAuthServerConfig,
  readOAuthServerConfig,
} from './config'
import { createOAuthProvider, findLecturerAccount } from './provider'

let cached: { config: OAuthServerConfig; provider: Provider } | null | undefined

export function getOAuthServer() {
  if (cached === undefined) {
    const config = readOAuthServerConfig()
    cached = config
      ? {
          config,
          provider: createOAuthProvider(config, {
            findAccount: findLecturerAccount,
          }),
        }
      : null
  }
  return cached
}

/**
 * Maps a request URL to the provider's own route. Requests below the mount
 * path lose that prefix. Metadata requests at the host root with the issuer
 * path appended (RFC 8414 section 3.1), which next.config.mjs rewrites to this
 * route while keeping their URL, map to the provider's metadata route.
 */
export function toProviderUrl(url: string) {
  const queryStart = url.indexOf('?')
  const pathname = queryStart === -1 ? url : url.slice(0, queryStart)
  const query = queryStart === -1 ? '' : url.slice(queryStart)
  if (pathname.startsWith(OAUTH_MOUNT_PATH)) {
    return `${pathname.slice(OAUTH_MOUNT_PATH.length) || '/'}${query}`
  }
  const wellKnown = pathname.match(/^(\/\.well-known\/[\w-]+)(\/.*)$/)
  if (wellKnown?.[2] === OAUTH_MOUNT_PATH) return `${wellKnown[1]}${query}`
  return null
}

/**
 * Hands a request to the provider. The provider derives its route from the
 * URL with the mount path removed, and builds absolute URLs from the mount
 * path and its issuer.
 */
export async function handleOAuthRequest(
  provider: Provider,
  req: IncomingMessage & { originalUrl?: string },
  res: ServerResponse
) {
  const providerUrl = toProviderUrl(req.url ?? '/')
  if (!providerUrl) {
    res.statusCode = 404
    res.end()
    return
  }
  req.originalUrl = `${OAUTH_MOUNT_PATH}${providerUrl}`
  req.url = providerUrl
  await provider.callback()(req, res)
}
