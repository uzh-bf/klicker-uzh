import type { NextApiRequest, NextApiResponse } from 'next'
import { getOAuthServer, handleOAuthRequest } from '../../../lib/oauth/server'

// The provider reads raw request bodies itself.
export const config = {
  api: { bodyParser: false, externalResolver: true },
}

export default async function oauthRoutes(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const server = getOAuthServer()
  if (!server) {
    res.status(404).end()
    return
  }
  await handleOAuthRequest(server.provider, req, res)
}
