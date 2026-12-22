import { describe, expect, it } from 'vitest'
import { getRuntimeSettings } from '../src/config.js'

describe('lecturer MCP runtime settings', () => {
  it('uses local defaults', () => {
    expect(
      getRuntimeSettings({
        APP_ORIGIN_AUTH: 'https://auth.klicker.test',
        APP_SECRET: 'app-secret',
      })
    ).toEqual({
      host: '0.0.0.0',
      jwtIssuer: 'https://auth.klicker.test',
      jwtSecret: 'app-secret',
      mcpEndpoint: '/mcp',
      port: 7081,
      publicEndpoint: null,
    })
  })

  it('normalizes endpoint paths and numeric ports', () => {
    expect(
      getRuntimeSettings({
        APP_ORIGIN_AUTH: 'https://auth.klicker.test',
        APP_SECRET: 'app-secret',
        MCP_LECTURER_HOST: '127.0.0.1',
        MCP_LECTURER_JWT_SECRET: 'lecturer-secret',
        MCP_LECTURER_PATH: 'lecturer-mcp',
        MCP_LECTURER_PORT: '9081',
      })
    ).toEqual({
      host: '127.0.0.1',
      jwtIssuer: 'https://auth.klicker.test',
      jwtSecret: 'lecturer-secret',
      mcpEndpoint: '/lecturer-mcp',
      port: 9081,
      publicEndpoint: null,
    })
  })

  it('derives the public endpoint from its canonical URL', () => {
    const env = {
      APP_ORIGIN_AUTH: 'https://auth.klicker.test',
      APP_SECRET: 'app-secret',
    }

    expect(
      getRuntimeSettings({
        ...env,
        MCP_LECTURER_PUBLIC_URL: 'https://mcp.klicker.test/lecturer',
      }).publicEndpoint
    ).toEqual({
      endpoint: '/lecturer',
      issuer: 'https://auth.klicker.test',
      jwksUrl: 'https://auth.klicker.test/oauth/jwks',
      port: 7082,
      resource: 'https://mcp.klicker.test/lecturer',
    })

    for (const url of [
      'https://mcp.klicker.test',
      'https://mcp.klicker.test/lecturer?a=1',
    ]) {
      expect(() =>
        getRuntimeSettings({ ...env, MCP_LECTURER_PUBLIC_URL: url })
      ).toThrow('MCP_LECTURER_PUBLIC_URL')
    }
  })

  it('requires JWT signing configuration', () => {
    expect(() => getRuntimeSettings({})).toThrow(
      'APP_SECRET or MCP_LECTURER_JWT_SECRET is required'
    )
    expect(() =>
      getRuntimeSettings({
        APP_SECRET: 'app-secret',
      })
    ).toThrow('APP_ORIGIN_AUTH is required')
  })
})
