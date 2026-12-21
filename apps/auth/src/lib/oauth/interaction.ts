import type { IncomingMessage, ServerResponse } from 'node:http'
import type { NextApiRequest, NextApiResponse } from 'next'
import { getToken } from 'next-auth/jwt'
import type Provider from 'oidc-provider'
import type { InteractionResults } from 'oidc-provider'
import { EDUID_AUTH_METHOD, MANAGER_COOKIE_NAME } from '@/lib/constants'
import { decode } from '@/lib/jwt'
import { isLoopbackRedirect } from './clientMetadata'
import { LECTURER_RESOURCE_SCOPES } from './config'
import { pinRequestToIssuer } from './http'
import { findLecturer } from './provider'

export type ConsentRequest = {
  clientName: string
  // Host that vouches for the client, or null for a pre-registered client.
  clientHost: string | null
  redirectHost: string
  redirectIsLoopback: boolean
  scopes: string[]
  keepsAccess: boolean
}

// A delegated login is a shared password that can stand for several people and
// carries reduced rights, so only a personal Edu-ID login can authorize a
// client. Sessions from before the claim existed have to sign in again.
export async function getEduIdLecturer(req: NextApiRequest) {
  const token = await getToken({
    req,
    decode,
    cookieName: MANAGER_COOKIE_NAME,
    secret: process.env.APP_SECRET,
  }).catch(() => null)

  if (!token?.sub || token.authMethod !== EDUID_AUTH_METHOD) return null
  return findLecturer(token.sub)
}

function requestedScopes(params: Record<string, unknown>): string[] {
  return typeof params.scope === 'string'
    ? params.scope.split(' ').filter(Boolean)
    : []
}

function resourceScopes(params: Record<string, unknown>): string[] {
  const requested = requestedScopes(params)
  return LECTURER_RESOURCE_SCOPES.filter((scope) => requested.includes(scope))
}

// Apps can register their own URL scheme. Its "host" is chosen freely by the
// app, so the scheme is shown with it rather than something like a domain.
export function describeRedirect(uri: string): string {
  const { protocol, host } = new URL(uri)
  return protocol === 'https:' || protocol === 'http:'
    ? host
    : `${protocol}//${host}`
}

export async function loadConsentRequest(
  provider: Provider,
  req: IncomingMessage,
  res: ServerResponse,
  uid: string
): Promise<ConsentRequest | null> {
  pinRequestToIssuer(req, provider.issuer)
  const interaction = await provider.interactionDetails(req, res)
  if (interaction.uid !== uid) return null

  const { params } = interaction
  const client = await provider.Client.find(String(params.client_id))
  if (!client) return null

  const redirectUri = String(params.redirect_uri)
  return {
    clientName: client.clientName ?? client.clientId,
    clientHost: URL.canParse(client.clientId)
      ? new URL(client.clientId).host
      : null,
    redirectHost: describeRedirect(redirectUri),
    redirectIsLoopback: isLoopbackRedirect(redirectUri),
    scopes: resourceScopes(params),
    keepsAccess: client.grantTypeAllowed('refresh_token'),
  }
}

async function approve(
  provider: Provider,
  params: Record<string, unknown>,
  accountId: string
): Promise<InteractionResults> {
  const grant = new provider.Grant({
    accountId,
    clientId: String(params.client_id),
  })
  const openIdScopes = requestedScopes(params).filter((scope) =>
    ['openid', 'offline_access'].includes(scope)
  )
  if (openIdScopes.length > 0) grant.addOIDCScope(openIdScopes.join(' '))
  grant.addResourceScope(
    String(params.resource),
    resourceScopes(params).join(' ')
  )

  return {
    login: { accountId, remember: false },
    consent: { grantId: await grant.save() },
  }
}

// The interaction cookie is SameSite=Lax and limited to this interaction's
// path, so another site cannot submit the form. The Origin check is a second,
// independent barrier.
export async function handleDecision(
  provider: Provider,
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST').status(405).end()
    return
  }
  if (req.headers.origin !== provider.issuer) {
    res.status(403).end()
    return
  }

  pinRequestToIssuer(req, provider.issuer)
  let interaction: Awaited<ReturnType<Provider['interactionDetails']>>
  try {
    interaction = await provider.interactionDetails(req, res)
  } catch {
    res.status(400).send('This request has expired. Please start again.')
    return
  }

  let result: InteractionResults
  if (req.body?.decision === 'approve') {
    const lecturer = await getEduIdLecturer(req)
    // The page names the account it asks for. If the login changed in another
    // tab since, show the page again instead of connecting the other account.
    if (!lecturer || lecturer.id !== req.body.account) {
      res.redirect(303, `/oauth/interaction/${interaction.uid}`)
      return
    }
    result = await approve(provider, interaction.params, lecturer.id)
  } else {
    result = {
      error: 'access_denied',
      error_description: 'The user declined the request',
    }
  }

  const returnTo = await provider.interactionResult(req, res, result, {
    mergeWithLastSubmission: false,
  })
  res.redirect(303, returnTo)
}
