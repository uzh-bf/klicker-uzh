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
  // Public paths of the OAuth authorization server (src/lib/oauth). The
  // consent page itself is a normal page at /oauth/interaction/<uid>.
  async rewrites() {
    return [
      {
        source:
          '/.well-known/:path(oauth-authorization-server|openid-configuration)',
        destination: '/api/oauth/well-known/:path',
      },
      {
        source: '/oauth/interaction/:uid/decision',
        destination: '/api/oauth-interaction/:uid',
      },
      {
        source: '/oauth/:path(authorize|token|jwks|revoke)',
        destination: '/api/oauth/:path',
      },
      {
        source: '/oauth/authorize/:uid',
        destination: '/api/oauth/authorize/:uid',
      },
    ]
  },
}

export default withNextIntl(nextConfig)
