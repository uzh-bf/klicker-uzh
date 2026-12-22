import { ApolloProvider } from '@apollo/client'
import { config } from '@fortawesome/fontawesome-svg-core'
import '@fortawesome/fontawesome-svg-core/styles.css'
import { getMessageFallback, onError, routing } from '@klicker-uzh/i18n'
import { sourceSansPro } from '@klicker-uzh/shared-components/src/font'
import { init, push } from '@socialgouv/matomo-next'
import { Toaster } from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import type { AppProps } from 'next/app'
import { useRouter } from 'next/router'
import { type Locale, NextIntlClientProvider } from 'next-intl'
import { useEffect } from 'react'
import { DndProvider } from 'react-dnd'
import { HTML5Backend } from 'react-dnd-html5-backend'
import LearningAnalyticsRouteGuard from '~/components/featureFlags/LearningAnalyticsRouteGuard'
import { MANAGE_ASSISTANT_APP_CONTENT_ID } from '../components/assistant/manageAssistantConfig'
import { ManageAssistantWidget } from '../components/assistant/ManageAssistantWidget'
import { CourseDuplicationProvider } from '../components/courses/CourseDuplicationStatusProvider'
import ManageFeatureFlagProvider from '../components/featureFlags/ManageFeatureFlagProvider'
import { GenerationStatusProvider } from '../components/generation/GenerationStatusProvider'
import 'katex/dist/katex.min.css'
import '../globals.css'
import { useApollo } from '../lib/apollo'
import { isPublicLiveQuizEvaluationRoute } from '../lib/isPublicLiveQuizEvaluationRoute'
import { ManageTRPCProvider } from '../lib/trpc'

dayjs.extend(utc)
dayjs.extend(timezone)

config.autoAddCss = false

const MATOMO_URL = process.env.NEXT_PUBLIC_MATOMO_URL
const MATOMO_SITE_ID = process.env.NEXT_PUBLIC_MATOMO_SITE_ID

function App({ Component, pageProps }: AppProps) {
  const router = useRouter()
  const { locale, pathname } = router
  const isPublicEvaluation = isPublicLiveQuizEvaluationRoute(router)

  const apolloClient = useApollo(pageProps)

  useEffect(() => {
    if (MATOMO_URL && MATOMO_SITE_ID) {
      init({
        url: MATOMO_URL,
        siteId: MATOMO_SITE_ID,
        // track the path only: the initial page view would otherwise report
        // the full URL, including login tokens passed as query parameters
        onInitialization: () =>
          push(['setCustomUrl', window.location.pathname]),
      })
    }
  }, [])

  // ensure locale is one of the supported locales
  const validLocale = routing.locales.includes(locale as Locale)
    ? (locale as (typeof routing.locales)[number])
    : routing.defaultLocale

  const appContent = (
    <ManageTRPCProvider>
      <Toaster closeButton position="top-right" />
      <div id={MANAGE_ASSISTANT_APP_CONTENT_ID} className="contents">
        {pathname.startsWith('/analytics') ? (
          <LearningAnalyticsRouteGuard>
            <Component {...pageProps} />
          </LearningAnalyticsRouteGuard>
        ) : (
          <Component {...pageProps} />
        )}
      </div>
      {/* Mounted here rather than in Layout so that navigating between
        authenticated Manage pages does not tear down the assistant
        and reload its iframe mid-conversation. Public HMAC
        evaluations must not issue the assistant's identity query. */}
      {isPublicEvaluation ? null : <ManageAssistantWidget />}
    </ManageTRPCProvider>
  )

  return (
    <div
      id="__app"
      className={`flex h-full min-h-full flex-col bg-white ${sourceSansPro.variable} font-sans`}
    >
      <ApolloProvider client={apolloClient}>
        <ManageFeatureFlagProvider>
          <NextIntlClientProvider
            timeZone="Europe/Zurich"
            messages={pageProps.messages}
            locale={validLocale}
            onError={onError}
            getMessageFallback={getMessageFallback}
          >
            <DndProvider backend={HTML5Backend}>
              <CourseDuplicationProvider>
                {isPublicEvaluation ? (
                  appContent
                ) : (
                  <GenerationStatusProvider>
                    {appContent}
                  </GenerationStatusProvider>
                )}
              </CourseDuplicationProvider>
            </DndProvider>
          </NextIntlClientProvider>
        </ManageFeatureFlagProvider>
      </ApolloProvider>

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
