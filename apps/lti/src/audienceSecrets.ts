// Per-audience signing secrets for launch targets outside KlickerUZH.
//
// By default the participant JWT is signed with the KlickerUZH APP_SECRET,
// which every Klicker app (and legacy DF apps) verifies. A DF app that should
// not hold APP_SECRET gets its own secret here, keyed by the exact launch
// target origin. Its tokens are then useless to Klicker and to other apps.
//
// LTI_AUDIENCE_SECRETS='{"https://competencies.klicker.uzh.ch":"<secret>"}'
//
// The service refuses to start on a malformed value, so validate the JSON
// before deploying it.

export type SigningSecret =
  | { kind: 'app'; secret: string }
  | { kind: 'audience'; secret: string }

export function parseAudienceSecrets(
  raw: string | undefined,
  options: {
    // the Klicker APP_SECRET; an audience secret must differ from it, or the
    // audience app would receive tokens that Klicker accepts
    appSecret: string
    // whether a launch may redirect to this host; a key that no launch can
    // reach would silently fall back to APP_SECRET for the intended app
    isAllowedHost: (host: string) => boolean
  }
): Map<string, string> {
  const secrets = new Map<string, string>()
  if (!raw || raw.trim().length === 0) return secrets

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('LTI_AUDIENCE_SECRETS must be a JSON object')
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('LTI_AUDIENCE_SECRETS must be a JSON object')
  }

  for (const [origin, secret] of Object.entries(parsed)) {
    let normalizedOrigin: string
    try {
      normalizedOrigin = new URL(origin).origin
    } catch {
      throw new Error(`LTI_AUDIENCE_SECRETS has an invalid origin: ${origin}`)
    }
    const url = new URL(normalizedOrigin)
    // a key in any other spelling (path, trailing dot, ...) would never match
    // the canonical launch origin and silently fall back to APP_SECRET
    if (
      normalizedOrigin !== origin.replace(/\/$/, '') ||
      canonicalOrigin(url) !== normalizedOrigin
    ) {
      throw new Error(
        `LTI_AUDIENCE_SECRETS keys must be bare origins, got: ${origin}`
      )
    }
    if (url.protocol !== 'https:') {
      throw new Error(
        `LTI_AUDIENCE_SECRETS keys must be https origins, got: ${origin}`
      )
    }
    if (!options.isAllowedHost(url.hostname)) {
      throw new Error(
        `LTI_AUDIENCE_SECRETS origin is not an allowed launch target: ${origin}`
      )
    }
    if (typeof secret !== 'string' || secret.length < 32) {
      throw new Error(
        `LTI_AUDIENCE_SECRETS secret for ${normalizedOrigin} must be a string of at least 32 characters`
      )
    }
    if (secret === options.appSecret) {
      throw new Error(
        `LTI_AUDIENCE_SECRETS secret for ${normalizedOrigin} must not equal APP_SECRET`
      )
    }
    if ([...secrets.values()].includes(secret)) {
      throw new Error(
        `LTI_AUDIENCE_SECRETS secret for ${normalizedOrigin} is shared with another origin`
      )
    }
    secrets.set(normalizedOrigin, secret)
  }

  return secrets
}

export function selectSigningSecret(
  target: URL,
  audienceSecrets: Map<string, string>,
  appSecret: string
): SigningSecret {
  const audienceSecret = audienceSecrets.get(canonicalOrigin(target))
  if (audienceSecret) return { kind: 'audience', secret: audienceSecret }
  return { kind: 'app', secret: appSecret }
}

// The launch host check ignores trailing dots (competencies.example.ch. and
// competencies.example.ch are the same host), so the secret lookup must too:
// otherwise a dotted target would get an APP_SECRET token instead of its own.
function canonicalOrigin(url: URL): string {
  const host = url.hostname.replace(/\.+$/, '')
  return `${url.protocol}//${host}${url.port ? `:${url.port}` : ''}`
}
