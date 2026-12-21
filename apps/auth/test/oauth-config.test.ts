import { describe, expect, it } from 'vitest'
import { readOAuthServerConfig } from '../src/lib/oauth/config'
import { scopesToGrant } from '../src/lib/oauth/interaction'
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
        sub: 'u',
        scope: 'READ_ONLY',
      })
    ).toEqual(['manage:read'])
    expect(
      scopesToGrant(['manage:draft', 'other'], {
        sub: 'u',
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
