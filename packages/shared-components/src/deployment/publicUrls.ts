import { browserUrls, isolatedUrls } from './urls.mjs'

// Next compiles this choice into both bundles. Keep direct NEXT_PUBLIC_ reads
// here for existing builds and use the deployment's domain only at runtime.
export const isolated = process.env.KLICKER_ENDPOINT_MODE === 'isolated-v1'

function deployment() {
  return typeof window === 'undefined'
    ? isolatedUrls(process.env.COOKIE_DOMAIN)
    : browserUrls(window.location)
}

export const publicUrls = {
  get subscriptions(): string {
    const graphql = publicUrls.graphql
    if (!graphql) throw new Error('Missing public GraphQL endpoint')
    if (isolated) {
      const endpoint = new URL(graphql)
      if (endpoint.protocol !== 'https:') {
        throw new Error('Expected a secure GraphQL endpoint')
      }
      endpoint.protocol = 'wss:'
      return endpoint.href
    }
    return graphql.replace(/^http(s?):/, 'ws$1:')
  },
  get graphql(): string | undefined {
    return isolated ? deployment().graphql : process.env.NEXT_PUBLIC_API_URL
  },
  get controlApi(): string | undefined {
    return isolated ? undefined : process.env.NEXT_PUBLIC_CONTROL_API_URL
  },
  get avatars(): string | undefined {
    return isolated
      ? deployment().avatars
      : process.env.NEXT_PUBLIC_AVATAR_BASE_PATH
  },
  get addResponse(): string | undefined {
    return isolated
      ? deployment().addResponse
      : process.env.NEXT_PUBLIC_ADD_RESPONSE_URL
  },
  get assessment(): string | undefined {
    return isolated
      ? deployment().assessment
      : process.env.NEXT_PUBLIC_ASSESSMENT_URL
  },
  get chat(): string | undefined {
    return isolated ? deployment().chat : process.env.NEXT_PUBLIC_CHAT_URL
  },
  get lti(): string | undefined {
    return isolated ? deployment().lti : process.env.NEXT_PUBLIC_LTI_URL
  },
  get auth(): string | undefined {
    return isolated ? deployment().auth : process.env.NEXT_PUBLIC_AUTH_URL
  },
  get pwa(): string | undefined {
    return isolated ? deployment().pwa : process.env.NEXT_PUBLIC_PWA_URL
  },
  get manage(): string | undefined {
    return isolated ? deployment().manage : process.env.NEXT_PUBLIC_MANAGE_URL
  },
  get control(): string | undefined {
    return isolated ? deployment().control : process.env.NEXT_PUBLIC_CONTROL_URL
  },
}

// Apollo also initializes during static generation. A real isolated server
// must have the private transport before it handles requests.
export function serverGraphqlUrl() {
  if (!isolated) {
    return (
      process.env.API_URL_SSR ||
      process.env.NEXT_PUBLIC_API_URL_SSR ||
      process.env.NEXT_PUBLIC_API_URL
    )
  }
  if (typeof window !== 'undefined' || !process.env.API_URL_SSR) {
    throw new Error('Missing private GraphQL transport')
  }
  return process.env.API_URL_SSR
}
