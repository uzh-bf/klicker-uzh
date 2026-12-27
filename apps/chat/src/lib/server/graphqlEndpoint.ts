// Keep the public API origin as the token issuer. Only the server-side
// transport may use a private endpoint.
export function configuredGraphqlEndpoint(): string | undefined {
  const endpoint = process.env.CHAT_GRAPHQL_ENDPOINT
  if (endpoint) {
    if (!URL.canParse(endpoint))
      throw new Error('Invalid server GraphQL endpoint')
    const url = new URL(endpoint)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      endpoint !== url.href ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/api/graphql'
    ) {
      throw new Error('Invalid server GraphQL endpoint')
    }
    return url.href
  }
  const origin = process.env.APP_ORIGIN_API?.replace(/\/$/, '')
  return origin ? `${origin}/api/graphql` : undefined
}

export function getGraphqlEndpoint(): string {
  const endpoint = configuredGraphqlEndpoint()
  if (endpoint) return endpoint
  if (process.env.NODE_ENV === 'production') {
    throw new Error('APP_ORIGIN_API is required')
  }
  return 'http://localhost:3000/api/graphql'
}
