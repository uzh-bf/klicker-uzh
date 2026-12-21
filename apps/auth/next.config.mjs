import { getNextBaseConfig } from '@klicker-uzh/next-config'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/types/i18n.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...getNextBaseConfig({
    NODE_ENV: process.env.NODE_ENV,
    pagesRouterOnly: true,
    NEXT_PUBLIC_ENV: process.env.NEXT_PUBLIC_ENV,
  }),
  // MCP clients look up the authorization server metadata at the host root
  // with the issuer path appended (RFC 8414 section 3.1); the provider serves
  // it below its mount path.
  async rewrites() {
    return [
      {
        source: '/.well-known/oauth-authorization-server/api/oauth',
        destination: '/api/oauth/.well-known/oauth-authorization-server',
      },
      {
        source: '/.well-known/openid-configuration/api/oauth',
        destination: '/api/oauth/.well-known/openid-configuration',
      },
      // The consent form posts below the consent page's path, where the
      // provider's interaction cookie is sent.
      {
        source: '/oauth/interaction/:uid/decision',
        destination: '/api/oauth-interaction/:uid',
      },
    ]
  },
}

export default withNextIntl(nextConfig)
