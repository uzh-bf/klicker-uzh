import { ApolloProvider } from '@apollo/client'
import { config } from '@fortawesome/fontawesome-svg-core'
import '@fortawesome/fontawesome-svg-core/styles.css'
import { getMessageFallback, onError, routing } from '@klicker-uzh/i18n'
import { sourceSansPro } from '@klicker-uzh/shared-components/src/font'
import { useApollo } from '@lib/apollo'
import { init, push } from '@socialgouv/matomo-next'
import { Toaster } from '@uzh-bf/design-system'
import type { AppProps } from 'next/app'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { type Locale, NextIntlClientProvider } from 'next-intl'
import { useEffect, useState } from 'react'
import {
  isNativeControl,
  nativeAccessToken,
  restoreNativeSession,
} from '../lib/nativeSession'
import NotFound from './404'
import Course from './course/[id]'
import Unassigned from './course/unassigned'
import Home from './index'
import Login from './login'
import Session from './session/[id]'

import 'katex/dist/katex.min.css'
import '../globals.css'

config.autoAddCss = false

const MATOMO_URL = process.env.NEXT_PUBLIC_MATOMO_URL
const MATOMO_SITE_ID = process.env.NEXT_PUBLIC_MATOMO_SITE_ID

function App({ Component, pageProps }: AppProps) {
  const router = useRouter()
  const bundle = process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true'
  const locale = bundle ? router.query.locale : router.locale
  const [ready, setReady] = useState(!bundle)
  const [signedIn, setSignedIn] = useState(false)

  const apolloClient = useApollo(pageProps)

  useEffect(() => {
    if (!bundle && MATOMO_URL && MATOMO_SITE_ID) {
      init({
        url: MATOMO_URL,
        siteId: MATOMO_SITE_ID,
        // track the path only: the initial page view would otherwise report
        // the full URL, including login tokens passed as query parameters
        onInitialization: () =>
          push(['setCustomUrl', window.location.pathname]),
      })
    }
  }, [bundle])

  useEffect(() => {
    if (!bundle) return
    const update = () => {
      const authenticated = !!nativeAccessToken()
      setSignedIn(authenticated)
      if (!authenticated) void apolloClient.clearStore()
    }
    window.addEventListener('control-native-session', update)
    if (isNativeControl()) {
      void restoreNativeSession()
        .then(update)
        .catch(update)
        .finally(() => setReady(true))
    } else setReady(true)
    return () => window.removeEventListener('control-native-session', update)
  }, [bundle, apolloClient])

  // ensure locale is one of the supported locales
  const validLocale = routing.locales.includes(locale as Locale)
    ? (locale as (typeof routing.locales)[number])
    : routing.defaultLocale

  useEffect(() => {
    document.documentElement.lang = validLocale
    document.documentElement.classList.toggle(
      'control-native',
      isNativeControl()
    )
  }, [validLocale])

  const route =
    typeof router.query.route === 'string' ? router.query.route : 'home'
  const screens = {
    home: Home,
    login: Login,
    course: Course,
    unassigned: Unassigned,
    session: Session,
  }
  const screen = Object.hasOwn(screens, route)
    ? screens[route as keyof typeof screens]
    : NotFound
  const Screen = bundle ? (!signedIn ? Login : screen) : Component
  const screenKey = bundle
    ? `${route}:${typeof router.query.id === 'string' ? router.query.id : ''}`
    : undefined

  return (
    <div
      id="__app"
      className={`flex h-full min-h-full flex-col bg-white ${sourceSansPro.variable} font-sans`}
    >
      <Head>
        {/* viewport-fit=cover exposes env(safe-area-inset-*) so redesigned
            headers can clear the iPhone status bar in the native app */}
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
      </Head>
      <NextIntlClientProvider
        timeZone="Europe/Zurich"
        messages={
          bundle
            ? (pageProps.bundledMessages?.[validLocale] ?? pageProps.messages)
            : pageProps.messages
        }
        locale={validLocale}
        getMessageFallback={getMessageFallback}
        onError={onError}
      >
        <ApolloProvider client={apolloClient}>
          <Toaster closeButton position="top-right" />
          {ready ? <Screen key={screenKey} {...pageProps} /> : null}
        </ApolloProvider>
      </NextIntlClientProvider>
      <style>{`
        :root {
          --source-sans-pro: ${sourceSansPro.variable};
          --theme-font-primary: ${sourceSansPro.variable};
        }
      `}</style>
    </div>
  )
}

export default App
