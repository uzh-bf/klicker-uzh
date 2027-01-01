import { isolatedUrls } from './urls.mjs'

const frontends = ['auth', 'chat', 'control', 'manage', 'pwa']

// Keep private service discovery independent of the public cookie domain.
// Support a service name, a private DNS zone or a Kubernetes service FQDN.
function privateGraphql(value) {
  if (
    typeof value !== 'string' ||
    !/^https?:\/\/api(?:\.(?:[a-z0-9-]+\.)*(?:internal|svc\.cluster\.local))?(?::[1-9][0-9]{0,4})?\/api\/graphql$/.test(
      value
    ) ||
    !URL.canParse(value) ||
    new URL(value).href !== value
  ) {
    throw new Error('Expected a private GraphQL service endpoint')
  }
  return value
}

export function isolatedOrigins(domain) {
  const urls = isolatedUrls(domain)
  if (domain.endsWith('.invalid')) {
    throw new Error('An isolated build requires runtime settings')
  }
  return {
    APP_ORIGIN_API: urls.api,
    APP_ORIGIN_ASSESSMENT_API: urls.api,
    APP_ORIGIN_ASSESSMENT_PWA: urls.pwa,
    APP_ORIGIN_AUTH: urls.auth,
    APP_ORIGIN_CHAT: urls.chat,
    APP_ORIGIN_CONTROL: urls.control,
    APP_ORIGIN_LTI: urls.lti,
    APP_ORIGIN_MANAGE: urls.manage,
    APP_ORIGIN_PWA: urls.pwa,
  }
}

// This is also the standalone renderer for an operator supplying ordinary
// environment variables. Never return an arbitrary caller-supplied map.
export function frontendEnvironment(app, { domain, apps, graphql }) {
  const origins = isolatedOrigins(domain)
  const urls = isolatedUrls(domain)
  if (
    !Array.isArray(apps) ||
    !apps.includes(app) ||
    !apps.includes('auth') ||
    apps.some((name) => !frontends.includes(name)) ||
    new Set(apps).size !== apps.length
  ) {
    throw new Error('Invalid isolated application selection')
  }
  const common = {
    ...origins,
    KLICKER_PUBLIC_APPS: frontends
      .filter((name) => apps.includes(name))
      .join(','),
    KLICKER_COOKIE_NAMESPACE: domain.split('.')[0],
    COOKIE_DOMAIN: domain,
  }
  if (app === 'auth') {
    const hosts = (...names) =>
      names
        .filter((name) => apps.includes(name))
        .map((name) => name + '.' + domain)
        .join(',') || 'disabled.invalid'
    return {
      ...common,
      AUTH_TRUST_HOST: 'true',
      AUTH_SECURE_COOKIES: 'true',
      AUTH_PWA_HOSTS: hosts('pwa'),
      AUTH_STUDENT_ALLOWED_HOSTS: hosts('pwa'),
      AUTH_LECTURER_ALLOWED_HOSTS: hosts('manage', 'control', 'chat'),
      NEXTAUTH_URL: urls.auth,
      EDUID_CLIENT_ID: 'preview',
      EDUID_FETCH_USERINFO: 'false',
      EDUID_WELL_KNOWN: urls.discovery,
    }
  }
  const storage = { BLOB_STORAGE_ACCOUNT_URL: urls.blob }
  if (app === 'chat') {
    const frames = ['pwa', 'manage'].filter((name) => apps.includes(name))
    if (!frames.length) throw new Error('Missing isolated Chat frame ancestor')
    return {
      ...common,
      ...storage,
      CHAT_GRAPHQL_ENDPOINT: privateGraphql(graphql),
      ALLOWED_FRAME_ANCESTORS: frames.map((name) => urls[name]).join(' '),
    }
  }
  return {
    ...common,
    ...storage,
    API_DOMAIN: domain,
    API_URL_SSR: privateGraphql(graphql),
  }
}

export function validateFrontendEnvironment(app, env) {
  const expected = frontendEnvironment(app, {
    domain: env.COOKIE_DOMAIN,
    apps: env.KLICKER_PUBLIC_APPS?.split(','),
    graphql: app === 'chat' ? env.CHAT_GRAPHQL_ENDPOINT : env.API_URL_SSR,
  })
  for (const [name, value] of Object.entries(expected)) {
    if (env[name] !== value)
      throw new Error('Invalid isolated setting: ' + name)
  }
  // In particular, a second source of public URLs or a private address
  // exposed through NEXT_PUBLIC_* would defeat the isolated contract.
  for (const name of Object.keys(env)) {
    if (
      env[name] &&
      (/^NEXT_PUBLIC_.*(?:_URL(?:_SSR)?|_BASE_PATH|_API_HOST)$/.test(name) ||
        name === 'CHAT_PUBLIC_URL' ||
        name === 'CHAT_PUBLIC_PWA_URL' ||
        name === 'NEXT_PUBLIC_PREVIEW_ID')
    )
      throw new Error('Conflicting isolated setting: ' + name)
  }
}
