import type { NextApiRequest, NextApiResponse } from 'next'
import { handleProviderRequest } from '@/lib/oauth/http'
import { getOAuthProvider } from '@/lib/oauth/provider'

// oidc-provider reads the request body itself.
export const config = { api: { bodyParser: false, externalResolver: true } }

// Reached through the rewrites in next.config.mjs, which map the public
// /oauth/* and /.well-known/* paths onto this route.
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const provider = getOAuthProvider()
  if (!provider) {
    res.status(404).end()
    return
  }

  const segments = [req.query.path ?? []].flat()
  const search = new URL(req.url ?? '/', provider.issuer).searchParams
  // Next appends the matched rewrite segments to the query.
  search.delete('path')
  const prefix = segments[0] === 'well-known' ? '/.' : '/oauth/'
  const query = search.toString()

  await handleProviderRequest(
    provider,
    req,
    res,
    `${prefix}${segments.join('/')}${query ? `?${query}` : ''}`
  )
}
