import type { NextApiRequest, NextApiResponse } from 'next'
import {
  finishConsent,
  readLecturerSession,
} from '../../../lib/oauth/interaction'
import { getOAuthServer } from '../../../lib/oauth/server'

// Receives the lecturer's decision from the consent page, reached through
// the rewrite of /oauth/interaction/[uid]/decision. The provider's
// interaction cookie binds the request to the browser that started the
// authorization; it is SameSite=Lax, so a cross-site form post carries none
// and fails.
export default async function oauthInteraction(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const server = getOAuthServer()
  if (!server) {
    res.status(404).end()
    return
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).end()
    return
  }

  const session = await readLecturerSession(req)
  if (!session) {
    res.status(401).end()
    return
  }

  const consentPage = `/oauth/interaction/${encodeURIComponent(String(req.query.uid))}`
  const decision = req.body?.decision === 'allow' ? 'allow' : 'deny'
  // The page names the account it asks for. If the login changed in another
  // tab since, show the page again instead of connecting the other account.
  if (
    decision === 'allow' &&
    (!session.viaEduId || req.body?.account !== session.sub)
  ) {
    res.redirect(303, consentPage)
    return
  }

  try {
    const redirectTo = await finishConsent(
      server.provider,
      server.config,
      req,
      res,
      session,
      decision
    )
    res.setHeader('Cache-Control', 'no-store')
    res.redirect(303, redirectTo)
  } catch {
    res.redirect(303, consentPage)
  }
}
