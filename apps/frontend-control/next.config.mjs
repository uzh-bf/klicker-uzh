import withPWAInit from '@ducanh2912/next-pwa'
import { getNextBaseConfig, getNextPWAConfig } from '@klicker-uzh/next-config'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./src/types/i18n.ts')
const controlBundle = process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true'

const nativeDevelopment = process.env.CONTROL_NATIVE_DEVELOPMENT === 'true'
const nativeAuthOrigin = nativeDevelopment
  ? process.env.CONTROL_NATIVE_AUTH_ORIGIN
  : 'https://auth.klicker.uzh.ch'
const nativeApiUrl = nativeDevelopment
  ? process.env.CONTROL_NATIVE_API_URL
  : 'https://api.klicker.uzh.ch/api/graphql'
if (controlBundle) {
  process.env.NEXT_TELEMETRY_DISABLED = '1'
  for (const value of [nativeAuthOrigin, nativeApiUrl]) {
    const url = new URL(value || '')
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.hash ||
      (!nativeDevelopment &&
        (url.hostname === 'localhost' || url.hostname.endsWith('.localhost')))
    ) {
      throw new Error(
        'Native endpoints must use explicitly configured HTTPS URLs'
      )
    }
  }
}

const baseConfig = getNextBaseConfig({
  BLOB_STORAGE_ACCOUNT_URL: process.env.BLOB_STORAGE_ACCOUNT_URL,
  includeI18n: !controlBundle,
  NODE_ENV: process.env.NODE_ENV,
  pagesRouterOnly: true,
  buildTsconfigPath: 'tsconfig.check.json',
  NEXT_PUBLIC_ENV: process.env.NEXT_PUBLIC_ENV,
})

/** @type {import('next').NextConfig} */
let nextConfig = {
  ...baseConfig,
  ...(controlBundle
    ? {
        output: 'export',
        trailingSlash: true,
        distDir: '.next-native',
        images: { ...baseConfig.images, unoptimized: true },
        env: {
          NEXT_TELEMETRY_DISABLED: '1',
          NEXT_PUBLIC_MATOMO_URL: '',
          NEXT_PUBLIC_MATOMO_SITE_ID: '',
          NEXT_PUBLIC_AUTH_URL: nativeAuthOrigin,
          NEXT_PUBLIC_API_URL: nativeApiUrl,
          NEXT_PUBLIC_CONTROL_API_URL: nativeApiUrl,
        },
      }
    : {}),
  async redirects() {
    if (controlBundle) return []

    return [
      {
        source: '/sessions',
        destination: '/quizzes',
        permanent: true,
      },
      {
        source: '/sessions/:id',
        destination: '/quizzes/:id',
        permanent: true,
      },
      {
        source: '/sessions/:id/cockpit',
        destination: '/quizzes/:id/cockpit',
        permanent: true,
      },
      {
        source: '/sessions/:id/evaluation',
        destination: '/quizzes/:id/evaluation',
        permanent: true,
      },
      {
        source: '/sessions/:id/lecturer',
        destination: '/quizzes/:id/lecturer',
        permanent: true,
      },
    ]
  },
  // Opt-in same-origin GraphQL proxy (local dev): WebKit treats each
  // *.klicker.localhost host as its own site and withholds the SameSite=Lax
  // session cookie on cross-host API calls, which breaks iOS (Capacitor) login.
  async rewrites() {
    if (controlBundle) return []

    const { NEXT_PUBLIC_CONTROL_API_URL, CONTROL_API_PROXY_URL } = process.env
    if (!NEXT_PUBLIC_CONTROL_API_URL || !CONTROL_API_PROXY_URL) {
      return []
    }
    let source
    try {
      source = new URL(NEXT_PUBLIC_CONTROL_API_URL).pathname
    } catch {
      console.warn(
        'NEXT_PUBLIC_CONTROL_API_URL is not an absolute URL; the same-origin API proxy is disabled'
      )
      return []
    }
    return [{ source, destination: CONTROL_API_PROXY_URL }]
  },
}

nextConfig.transpilePackages = Array.from(
  new Set([...(nextConfig.transpilePackages ?? []), 'formik'])
)

if (process.env.NODE_ENV !== 'test' && !controlBundle) {
  const withPWA = withPWAInit({
    ...getNextPWAConfig({ NODE_ENV: process.env.NODE_ENV }),
    reloadOnOnline: false,
  })
  nextConfig = withPWA(nextConfig)
}

if (controlBundle) {
  delete nextConfig.redirects
  delete nextConfig.rewrites
}
nextConfig = withNextIntl(nextConfig)
export default nextConfig
