// Public data only. This module runs in the browser, during SSR and in the
// offline deployment planner. It never consults the incoming Host header.
const applications = ['auth', 'pwa', 'manage', 'control', 'chat']

export function isolatedUrls(domain) {
  if (
    typeof domain !== 'string' ||
    domain.length > 235 ||
    !/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\.[a-z]{2,63}$/.test(
      domain
    ) ||
    /\.(?:uzh\.ch|bf-app\.ch|klicker\.com|klickeruzh\.ch|internal|local|localhost)$/.test(
      domain
    )
  ) {
    throw new Error('Expected a dedicated isolated deployment domain')
  }
  const origin = (name) => 'https://' + name + '.' + domain
  const blob = origin('azurite') + '/klickerdev'
  return {
    auth: origin('auth'),
    pwa: origin('pwa'),
    assessment: origin('pwa'),
    manage: origin('manage'),
    control: origin('control'),
    chat: origin('chat'),
    lti: origin('lti'),
    api: origin('api'),
    graphql: origin('api') + '/api/graphql',
    addResponse: origin('response-api') + '/AddResponse',
    blob,
    avatars: blob + '/avatars',
    images: blob + '/images',
    discovery: origin('oidc') + '/default/.well-known/openid-configuration',
  }
}

export function browserUrls(location) {
  const [app, ...labels] = location.hostname.split('.')
  const urls = isolatedUrls(labels.join('.'))
  if (!applications.includes(app) || urls[app] !== location.origin) {
    throw new Error('Unexpected isolated application origin')
  }
  return urls
}
