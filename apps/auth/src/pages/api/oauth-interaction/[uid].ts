import type { NextApiRequest, NextApiResponse } from 'next'
import { handleDecision } from '@/lib/oauth/interaction'
import { getOAuthProvider } from '@/lib/oauth/provider'

// Reached as /oauth/interaction/<uid>/decision, below the path the interaction
// cookie is limited to.
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const provider = getOAuthProvider()
  if (!provider) {
    res.status(404).end()
    return
  }
  await handleDecision(provider, req, res)
}
