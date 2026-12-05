const CONTROL_ROUTES = new Set([
  'home',
  'login',
  'course',
  'unassigned',
  'session',
])
const CONTROL_ORIGIN = 'https://control.invalid'

// The native bundle exports one root screen; keep the selected screen and its
// opaque ID in the query so navigation never targets an unexported dynamic page.
function normalizeLocale(locale?: string) {
  return locale === 'de' ? 'de' : 'en'
}

function isSafeId(value: string | null): value is string {
  return (
    !!value &&
    value.trim() === value &&
    !value.includes('/') &&
    !value.includes('\\') &&
    !/[\u0000-\u001f\u007f]/.test(value)
  )
}

function hasUnsafePathSegments(path: string) {
  const pathname = path.split(/[?#]/, 1)[0] ?? ''

  return pathname.split(/[\\/]/).some((segment) => {
    try {
      const decoded = decodeURIComponent(segment)
      return decoded === '.' || decoded === '..'
    } catch {
      return false
    }
  })
}

function decodePathId(value: string | undefined) {
  if (!value) return null

  try {
    const decoded = decodeURIComponent(value)
    return isSafeId(decoded) ? decoded : null
  } catch {
    return null
  }
}

function controlQuery(
  searchParams: URLSearchParams,
  hash: string,
  route: string,
  id: string | null,
  locale: string
) {
  const params = new URLSearchParams()
  params.set('route', route)
  if (id) params.set('id', id)
  params.set('locale', locale)

  for (const [key, value] of searchParams) {
    if (key === 'route' || key === 'id' || key === 'locale') continue

    params.append(
      key,
      route === 'login' && (key === 'redirect_to' || key === 'redirectTo')
        ? nativeRoute(value, locale)
        : value
    )
  }

  return `/?${params.toString()}${hash}`
}

export function nativeRoute(path: string, locale?: string): string {
  if (process.env.NEXT_PUBLIC_CONTROL_BUNDLE !== 'true') return path
  if (hasUnsafePathSegments(path)) return path

  const activeLocale = normalizeLocale(locale)
  let url: URL

  try {
    url = new URL(path, CONTROL_ORIGIN)
  } catch {
    return path
  }

  if (url.origin !== CONTROL_ORIGIN) return path

  const pathname =
    url.pathname === '/' ? url.pathname : url.pathname.replace(/\/+$/, '')

  if (pathname === '/') {
    const queryRoute = url.searchParams.get('route')
    if (queryRoute !== null && !CONTROL_ROUTES.has(queryRoute)) return path

    const route = queryRoute ?? 'home'
    const id = url.searchParams.get('id')
    if ((route === 'course' || route === 'session') && !isSafeId(id)) {
      return path
    }

    return controlQuery(
      url.searchParams,
      url.hash,
      route,
      route === 'course' || route === 'session' ? id : null,
      activeLocale
    )
  }

  if (pathname === '/login') {
    return controlQuery(url.searchParams, url.hash, 'login', null, activeLocale)
  }

  if (pathname === '/course/unassigned') {
    return controlQuery(
      url.searchParams,
      url.hash,
      'unassigned',
      null,
      activeLocale
    )
  }

  const coursePrefix = '/course/'
  if (pathname.startsWith(coursePrefix)) {
    const id = decodePathId(pathname.slice(coursePrefix.length))
    if (!id || id.includes('/')) return path

    return controlQuery(url.searchParams, url.hash, 'course', id, activeLocale)
  }

  const sessionPrefix = '/session/'
  if (pathname.startsWith(sessionPrefix)) {
    const id = decodePathId(pathname.slice(sessionPrefix.length))
    if (!id || id.includes('/')) return path

    return controlQuery(url.searchParams, url.hash, 'session', id, activeLocale)
  }

  return path
}
