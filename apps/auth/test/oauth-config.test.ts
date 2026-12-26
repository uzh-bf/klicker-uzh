import { describe, expect, it } from 'vitest'
import { isAllowedClient, readOAuthServerConfig } from '../src/lib/oauth/config'
import { describeRedirect, scopesToGrant } from '../src/lib/oauth/interaction'
import { isOAuthInteractionTarget } from '../src/lib/oauth/interactionPath'
import { grantableMcpScopes } from '../src/lib/oauth/scopes'
import { toProviderUrl } from '../src/lib/oauth/server'

const signingJwk = JSON.stringify({
  kty: 'EC',
  crv: 'P-256',
  x: 'x',
  y: 'y',
  d: 'd',
  kid: 'key-1',
})

const enabledEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  OAUTH_SERVER_ENABLED: 'true',
  OAUTH_ISSUER: 'https://auth.example.org/api/oauth',
  OAUTH_MCP_LECTURER_RESOURCE: 'https://mcp.example.org/mcp',
  OAUTH_SIGNING_JWK: signingJwk,
  OAUTH_COOKIE_KEYS: 'a'.repeat(32),
  OAUTH_MCP_LECTURER_CLIENT_SECRET: 'b'.repeat(32),
  APP_SECRET: 'secret',
  APP_ORIGIN_AUTH: 'https://auth.example.org',
}

describe('client allowlist', () => {
  const allows = (hosts: string | undefined, clientId: string) => {
    const config = readOAuthServerConfig({
      ...enabledEnv,
      OAUTH_CLIENT_METADATA_HOSTS: hosts,
    })
    if (!config) throw new Error('expected a configuration')
    return isAllowedClient(config, clientId)
  }

  it('accepts exactly the listed hosts', () => {
    const hosts = 'Claude.ai, client.example'
    expect(allows(hosts, 'https://claude.ai/oauth/metadata')).toBe(true)
    expect(allows(hosts, 'https://evil.claude.ai/metadata')).toBe(false)
    expect(allows(hosts, 'https://claude.ai.evil.example/x')).toBe(false)
    expect(allows(hosts, 'https://claude.ai:8443/metadata')).toBe(false)
    expect(allows(hosts, 'claude.ai')).toBe(false)
  })

  it('accepts nobody without a list and refuses wildcards', () => {
    expect(allows(undefined, 'https://claude.ai/metadata')).toBe(false)
    expect(() => allows('*', 'https://claude.ai/metadata')).toThrow(
      /OAUTH_CLIENT_METADATA_HOSTS/
    )
    expect(() => allows('https://claude.ai', 'x')).toThrow(
      /OAUTH_CLIENT_METADATA_HOSTS/
    )
  })
})

describe('pre-registered clients', () => {
  const client = {
    client_id: 'gateway',
    client_name: 'Example gateway',
    client_secret: 'c'.repeat(32),
    redirect_uris: ['https://gateway.example/callback'],
  }
  const read = (...clients: unknown[]) =>
    readOAuthServerConfig({
      ...enabledEnv,
      OAUTH_STATIC_CLIENTS: JSON.stringify(clients),
    })?.staticClients

  it('reads a client', () => {
    expect(read(client)).toEqual([
      {
        authMethod: 'client_secret_basic',
        clientId: 'gateway',
        clientName: 'Example gateway',
        clientSecret: 'c'.repeat(32),
        redirectUris: ['https://gateway.example/callback'],
      },
    ])
  })

  it.each([
    ['a URL as id', { client_id: 'https://claude.ai/metadata' }],
    ['the id of an internal client', { client_id: 'mcp-lecturer' }],
    ['no name', { client_name: undefined }],
    ['a short secret', { client_secret: 'short-secret' }],
    ['an http callback', { redirect_uris: ['http://gateway.example/cb'] }],
    ['no callback', { redirect_uris: [] }],
    ['no authentication', { token_endpoint_auth_method: 'none' }],
  ])('refuses %s', (_name, change) => {
    expect(() => read({ ...client, ...change })).toThrow(
      /OAUTH_STATIC_CLIENTS\[0\]/
    )
  })

  it('refuses two clients with one id and keeps secrets out of errors', () => {
    expect(() => read(client, client)).toThrow(/OAUTH_STATIC_CLIENTS\[1\]/)
    expect(() => read({ ...client, client_secret: 'short-secret' })).toThrow(
      expect.not.objectContaining({
        message: expect.stringContaining('short-secret'),
      })
    )
  })
})

describe('describeRedirect', () => {
  it('names the host, or the scheme of an app', () => {
    expect(describeRedirect('https://claude.ai/callback')).toEqual({
      redirectTarget: 'claude.ai',
      redirectIsLoopback: false,
    })
    expect(describeRedirect('http://127.0.0.1:4999/callback')).toEqual({
      redirectTarget: '127.0.0.1:4999',
      redirectIsLoopback: true,
    })
    expect(describeRedirect('claude.ai://localhost/x').redirectTarget).toBe(
      'claude.ai://localhost'
    )
  })
})

describe('readOAuthServerConfig', () => {
  it('stays disabled unless explicitly enabled', () => {
    expect(readOAuthServerConfig({ NODE_ENV: 'test' })).toBeNull()
    expect(
      readOAuthServerConfig({ ...enabledEnv, OAUTH_SERVER_ENABLED: '1' })
    ).toBeNull()
  })

  it('reads a complete configuration', () => {
    const config = readOAuthServerConfig(enabledEnv)
    expect(config?.issuer).toBe('https://auth.example.org/api/oauth')
    expect(config?.mcpResource).toBe('https://mcp.example.org/mcp')
    expect(config?.signingKey.alg).toBe('ES256')
    expect(config?.exchangeClient.clientId).toBe('mcp-lecturer')
  })

  it('fails loudly on an incomplete or unsafe configuration', () => {
    const { OAUTH_SIGNING_JWK: _key, ...withoutKey } = enabledEnv
    expect(() => readOAuthServerConfig(withoutKey)).toThrow(/OAUTH_SIGNING_JWK/)
    expect(() =>
      readOAuthServerConfig({
        ...enabledEnv,
        OAUTH_ISSUER: 'http://auth.example.org/api/oauth',
      })
    ).toThrow(/https/)
    expect(() =>
      readOAuthServerConfig({
        ...enabledEnv,
        OAUTH_ISSUER: 'https://auth.example.org/oauth',
      })
    ).toThrow(/\/api\/oauth/)
    expect(() =>
      readOAuthServerConfig({ ...enabledEnv, OAUTH_COOKIE_KEYS: 'short' })
    ).toThrow(/OAUTH_COOKIE_KEYS/)
    expect(() =>
      readOAuthServerConfig({
        ...enabledEnv,
        OAUTH_SIGNING_JWK: JSON.stringify({ kty: 'oct', k: 'x', kid: 'k' }),
      })
    ).toThrow(/P-256/)
  })
})

describe('Manage assistant client', () => {
  it('is optional and needs its own id and a long secret', () => {
    expect(readOAuthServerConfig(enabledEnv)?.assistantClient).toBeUndefined()
    const env = {
      ...enabledEnv,
      OAUTH_MANAGE_ASSISTANT_CLIENT_SECRET: 'c'.repeat(32),
    }
    expect(readOAuthServerConfig(env)?.assistantClient?.clientId).toBe(
      'manage-assistant'
    )
    expect(() =>
      readOAuthServerConfig({
        ...env,
        OAUTH_MANAGE_ASSISTANT_CLIENT_SECRET: 'short',
      })
    ).toThrow(/OAUTH_MANAGE_ASSISTANT_CLIENT_SECRET/)
    expect(() =>
      readOAuthServerConfig({
        ...env,
        OAUTH_MANAGE_ASSISTANT_CLIENT_ID: 'mcp-lecturer',
      })
    ).toThrow(/distinct/)
  })
})

describe('MCP scopes a lecturer session can grant', () => {
  it('follows the session scope', () => {
    expect(grantableMcpScopes('ACCOUNT_OWNER')).toEqual([
      'manage:read',
      'manage:draft',
    ])
    expect(grantableMcpScopes('READ_ONLY')).toEqual(['manage:read'])
    expect(grantableMcpScopes('OTP')).toEqual([])
    expect(grantableMcpScopes(undefined)).toEqual([])
  })

  it('never grants more than the session allows', () => {
    expect(
      scopesToGrant(['manage:read', 'manage:draft'], {
        scope: 'READ_ONLY',
      })
    ).toEqual(['manage:read'])
    expect(
      scopesToGrant(['manage:draft', 'other'], {
        scope: 'FULL_ACCESS',
      })
    ).toEqual(['manage:read', 'manage:draft'])
  })
})

describe('consent page as login return target', () => {
  it('accepts only the consent page path', () => {
    expect(isOAuthInteractionTarget('/oauth/interaction/abc_DEF-123')).toBe(
      true
    )
    expect(isOAuthInteractionTarget('/oauth/interaction/abc/../x')).toBe(false)
    expect(isOAuthInteractionTarget('//evil.example/oauth/interaction/a')).toBe(
      false
    )
    expect(
      isOAuthInteractionTarget('https://evil.example/oauth/interaction/a')
    ).toBe(false)
    expect(isOAuthInteractionTarget(null)).toBe(false)
  })
})

describe('provider routes', () => {
  it('maps mounted and root metadata URLs to provider routes', () => {
    expect(toProviderUrl('/api/oauth/token')).toBe('/token')
    expect(toProviderUrl('/api/oauth/auth?client_id=x')).toBe(
      '/auth?client_id=x'
    )
    expect(
      toProviderUrl('/.well-known/oauth-authorization-server/api/oauth')
    ).toBe('/.well-known/oauth-authorization-server')
    expect(toProviderUrl('/.well-known/openid-configuration/api/oauth')).toBe(
      '/.well-known/openid-configuration'
    )
    expect(toProviderUrl('/.well-known/oauth-authorization-server/x')).toBe(
      null
    )
    expect(toProviderUrl('/other')).toBe(null)
  })
})
