const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export function isLoopbackRedirect(uri: string): boolean {
  if (!URL.canParse(uri)) return false
  const { protocol, hostname } = new URL(uri)
  return protocol === 'http:' && LOOPBACK_HOSTS.has(hostname)
}

// Desktop and CLI clients listen on a random loopback port, which RFC 8252
// requires the server to accept. oidc-provider only does so for clients that
// declare themselves native, and defaults an absent `application_type` to
// "web". Many published metadata documents omit the field.
export function withInferredApplicationType(document: unknown): unknown {
  if (
    typeof document !== 'object' ||
    document === null ||
    'application_type' in document ||
    !('redirect_uris' in document) ||
    !Array.isArray(document.redirect_uris) ||
    !document.redirect_uris.some(
      (uri) => typeof uri === 'string' && isLoopbackRedirect(uri)
    )
  ) {
    return document
  }
  return { ...document, application_type: 'native' }
}

const MAX_DOCUMENT_BYTES = 64 * 1024

async function readCapped(response: Response): Promise<string> {
  const chunks: Uint8Array[] = []
  let received = 0
  for await (const chunk of response.body ?? []) {
    received += chunk.length
    if (received > MAX_DOCUMENT_BYTES) throw new Error('response too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

// Used for every outgoing request of oidc-provider, all of which are fetches
// of client-controlled documents. `options` carries the library's timeout and
// its protection against special-use addresses, so it must be passed on. The
// library applies its own, tighter size limit to the returned response.
export async function fetchClientDocument(
  url: string | URL | Request,
  options?: RequestInit
): Promise<Response> {
  const response = await fetch(url, options)
  if (response.status !== 200) return response

  const body = await readCapped(response)
  const headers = new Headers(response.headers)
  headers.delete('content-length')

  let document: unknown
  try {
    document = JSON.parse(body)
  } catch {
    return new Response(body, { status: 200, headers })
  }
  return new Response(JSON.stringify(withInferredApplicationType(document)), {
    status: 200,
    headers,
  })
}
