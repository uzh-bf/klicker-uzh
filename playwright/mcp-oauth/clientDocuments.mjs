// Preloaded into the auth app with `node --import`. Answers the Client ID
// Metadata Document requests of the authorization server from this file, since
// the server accepts only https documents on public addresses. Everything else
// goes to the network as usual.
//
// The two Claude documents are copies of the published ones (2026-12-26).

const documents = {
  'https://claude.ai/oauth/mcp-oauth-client-metadata': {
    client_id: 'https://claude.ai/oauth/mcp-oauth-client-metadata',
    client_name: 'Claude',
    client_uri: 'https://claude.ai',
    redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
    grant_types: [
      'authorization_code',
      'refresh_token',
      'urn:ietf:params:oauth:grant-type:jwt-bearer',
    ],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  },
  'https://claude.ai/oauth/claude-code-client-metadata': {
    client_id: 'https://claude.ai/oauth/claude-code-client-metadata',
    client_name: 'Claude Code',
    client_uri: 'https://claude.ai',
    redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    application_type: 'native',
    token_endpoint_auth_method: 'none',
  },
  // A client nobody approved that borrows a trusted name.
  'https://unknown-client.example/client.json': {
    client_id: 'https://unknown-client.example/client.json',
    client_name: 'Claude',
    redirect_uris: ['https://unknown-client.example/callback'],
    grant_types: ['authorization_code'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  },
}

const networkFetch = globalThis.fetch

globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input)
  const document = documents[url]
  if (!document) return networkFetch(input, init)
  return new Response(JSON.stringify(document), {
    headers: { 'content-type': 'application/json' },
  })
}
