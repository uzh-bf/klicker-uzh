import { importPKCS8, SignJWT } from 'jose'

/**
 * Server-side client for the external artifact service.
 *
 * The service stores the content of artifacts. Klicker decides who may do what
 * in a course and vouches for one user per request with a short-lived signed
 * assertion. The signing key never leaves the server.
 */

const ASSERTION_LIFETIME_SECONDS = 30
const REQUEST_TIMEOUT_MS = 15_000

export type ArtifactServiceCaller = {
  id: string
  role: 'lecturer' | 'participant'
  /** Set only after Klicker has checked the access of the user to the course. */
  courseId?: string
}

export type ArtifactServiceArtifact = {
  id: string
  title: string
  version: number
  revisionId: string
  blocked: boolean
  updatedAt: string
}

export type ArtifactServiceRevision = {
  artifactId: string
  revisionId: string
  version: number
  digest: string
}

export type ArtifactServiceView = { url: string; expiresAt: string }

export type ArtifactServiceEdit = { oldText: string; newText: string }

/**
 * `unavailable` covers everything the user cannot fix: the service is not
 * reachable, answers with something unexpected, or refuses our assertion.
 */
export class ArtifactServiceError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message)
    this.name = 'ArtifactServiceError'
  }
}

type Settings = {
  url: string
  audience: string
  issuer: string
  signingKey: string
  keyId?: string
}

function readSettings(env: NodeJS.ProcessEnv): Settings | null {
  const url = env.ARTIFACT_SERVICE_URL
  const audience = env.ARTIFACT_SERVICE_AUDIENCE
  const issuer = env.ARTIFACT_SERVICE_ISSUER
  const signingKey = env.ARTIFACT_SERVICE_SIGNING_KEY
  if (!url || !audience || !issuer || !signingKey) return null
  return {
    url: url.replace(/\/+$/, ''),
    audience,
    issuer,
    // secret stores commonly keep PEM values on a single line
    signingKey: signingKey.replaceAll('\\n', '\n'),
    keyId: env.ARTIFACT_SERVICE_SIGNING_KEY_ID || undefined,
  }
}

/** Artifacts stay hidden everywhere while the service is not configured. */
export function isArtifactServiceConfigured(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return readSettings(env) !== null
}

export function createArtifactServiceClient(
  caller: ArtifactServiceCaller,
  {
    env = process.env,
    fetch: fetchImpl = fetch,
  }: { env?: NodeJS.ProcessEnv; fetch?: typeof fetch } = {}
) {
  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
    idempotencyKey?: string
  ): Promise<T> {
    const settings = readSettings(env)
    if (!settings) throw unavailable()

    let response: Response
    let payload: unknown
    try {
      response = await fetchImpl(`${settings.url}/api/v1${path}`, {
        method,
        headers: {
          authorization: `Bearer ${await signAssertion(settings, caller)}`,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      payload = await response.json()
    } catch (error) {
      console.error('Artifact service request failed', {
        method,
        error: error instanceof Error ? error.name : 'unknown',
      })
      throw unavailable()
    }
    if (response.ok) return payload as T

    const refusal = (
      payload as { error?: { code?: unknown; message?: unknown } } | null
    )?.error
    if (
      response.status >= 500 ||
      response.status === 401 ||
      typeof refusal?.code !== 'string' ||
      typeof refusal.message !== 'string'
    ) {
      console.error('Artifact service refused a request', {
        method,
        status: response.status,
      })
      throw unavailable()
    }
    throw new ArtifactServiceError(refusal.code, refusal.message)
  }

  const id = encodeURIComponent

  return {
    list: (input: { limit?: number; after?: string } = {}) => {
      const query = new URLSearchParams()
      if (input.limit) query.set('limit', String(input.limit))
      if (input.after) query.set('after', input.after)
      return request<{
        artifacts: ArtifactServiceArtifact[]
        next: string | null
      }>('GET', `/artifacts?${query}`)
    },
    get: (artifactId: string) =>
      request<ArtifactServiceArtifact>('GET', `/artifacts/${id(artifactId)}`),
    create: (input: { title: string; html: string }, idempotencyKey?: string) =>
      request<ArtifactServiceRevision>(
        'POST',
        '/artifacts',
        input,
        idempotencyKey
      ),
    revise: (
      artifactId: string,
      input: { expectedVersion: number; edits: ArtifactServiceEdit[] },
      idempotencyKey?: string
    ) =>
      request<ArtifactServiceRevision>(
        'POST',
        `/artifacts/${id(artifactId)}/revisions`,
        input,
        idempotencyKey
      ),
    source: (artifactId: string, revisionId: string) =>
      request<{ html: string }>(
        'GET',
        `/artifacts/${id(artifactId)}/revisions/${id(revisionId)}/source`
      ),
    /** Opens the caller's own artifact. */
    preview: (artifactId: string) =>
      request<ArtifactServiceView>(
        'POST',
        `/artifacts/${id(artifactId)}/previews`,
        {}
      ),
    /** Makes one revision available in the course of the caller. */
    publishInCourse: (artifactId: string, revisionId: string) =>
      request<{ id: string; revisionId: string }>(
        'POST',
        `/artifacts/${id(artifactId)}/deployments`,
        { audience: 'course', revisionId }
      ),
    unpublish: (deploymentId: string) =>
      request<{ id: string }>('DELETE', `/deployments/${id(deploymentId)}`),
    view: (deploymentId: string) =>
      request<ArtifactServiceView>(
        'POST',
        `/deployments/${id(deploymentId)}/views`
      ),
    /** Returns the existing remix of the caller when there is one. */
    remix: (deploymentId: string) =>
      request<ArtifactServiceArtifact>(
        'POST',
        `/deployments/${id(deploymentId)}/remix`
      ),
    handIn: (
      deploymentId: string,
      input: { artifactId: string; revisionId: string }
    ) =>
      request<ArtifactServiceRevision & { html: string }>(
        'POST',
        `/deployments/${id(deploymentId)}/hand-ins`,
        input
      ),
    viewHandIn: (revisionId: string) =>
      request<ArtifactServiceView>('POST', `/hand-ins/${id(revisionId)}/views`),
  }
}

/**
 * Which course artifacts a participant may open. A participation gives access;
 * the leaderboard choice stored with it does not matter.
 */
export function courseArtifactVisibleTo(participantId: string) {
  return {
    withdrawnAt: null,
    course: {
      deletionRequestedAt: null,
      isAssessmentEnabled: false,
      participations: { some: { participantId } },
    },
  }
}

export type ArtifactServiceClient = ReturnType<
  typeof createArtifactServiceClient
>

function unavailable() {
  return new ArtifactServiceError(
    'unavailable',
    'Artifacts are not available at the moment.'
  )
}

async function signAssertion(
  settings: Settings,
  caller: ArtifactServiceCaller
): Promise<string> {
  const key = await importPKCS8(settings.signingKey, 'ES256')
  return new SignJWT({
    role: caller.role,
    ...(caller.courseId
      ? { course: { id: caller.courseId, role: caller.role } }
      : {}),
  })
    .setProtectedHeader({
      alg: 'ES256',
      typ: 'klicker-assertion+jwt',
      ...(settings.keyId ? { kid: settings.keyId } : {}),
    })
    .setSubject(caller.id)
    .setIssuer(settings.issuer)
    .setAudience(settings.audience)
    .setIssuedAt()
    .setExpirationTime(`${ASSERTION_LIFETIME_SECONDS}s`)
    .sign(key)
}
