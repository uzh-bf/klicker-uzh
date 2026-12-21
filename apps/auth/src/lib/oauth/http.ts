import type { IncomingMessage, ServerResponse } from 'node:http'
import type Provider from 'oidc-provider'

// oidc-provider derives endpoint URLs and cookie security from the request.
// Pinning them to the issuer keeps forwarded or spoofed headers out of the
// discovery document.
export function pinRequestToIssuer(req: IncomingMessage, issuer: string) {
  const { host, protocol } = new URL(issuer)
  req.headers.host = host
  req.headers['x-forwarded-host'] = host
  req.headers['x-forwarded-proto'] = protocol.slice(0, -1)
}

export function dropCookie(req: IncomingMessage, name: string) {
  if (!req.headers.cookie) return
  req.headers.cookie = req.headers.cookie
    .split(';')
    .filter((cookie) => {
      const cookieName = cookie.split('=')[0]?.trim()
      return cookieName !== name && cookieName !== `${name}.sig`
    })
    .join(';')
}

export async function handleProviderRequest(
  provider: Provider,
  req: IncomingMessage,
  res: ServerResponse,
  path: string
) {
  pinRequestToIssuer(req, provider.issuer)

  // A new authorization always starts without a session of its own. The
  // lecturer's Klicker login is the only session, so signing out or switching
  // accounts there can never leave a stale account behind here.
  if (path.split('?')[0] === '/oauth/authorize') {
    dropCookie(req, provider.cookieName('session'))
  }

  req.url = path
  await provider.callback()(req, res)
}
