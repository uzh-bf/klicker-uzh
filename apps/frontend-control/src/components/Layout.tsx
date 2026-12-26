import { useApolloClient, useQuery } from '@apollo/client'
import { UserProfileDocument } from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, UserNotification } from '@uzh-bf/design-system'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect } from 'react'
import { twMerge } from 'tailwind-merge'
import { nativeRoute } from '../lib/nativeRoute'
import PageContainer from './layout/PageContainer'

interface LayoutProps {
  title: string
  children: React.ReactNode
  className?: string
  header: React.ReactNode
}

function Layout({ title, children, className, header }: LayoutProps) {
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations()
  const client = useApolloClient()
  const {
    loading: loadingUser,
    error: errorUser,
    data: currentUserData,
  } = useQuery(UserProfileDocument, { notifyOnNetworkStatusChange: true })

  const dataUser =
    currentUserData ?? client.readQuery({ query: UserProfileDocument })

  const retry = useCallback(() => {
    void client.refetchQueries({ include: 'active' }).catch(() => {})
  }, [client])

  useEffect(() => {
    if (!errorUser && !dataUser) return
    const resume = () => {
      if (navigator.onLine && document.visibilityState === 'visible') retry()
    }
    window.addEventListener('online', resume)
    window.addEventListener('focus', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.removeEventListener('online', resume)
      window.removeEventListener('focus', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [dataUser, errorUser, retry])

  useEffect(() => {
    if (!dataUser && !loadingUser && !errorUser) {
      void router.push(nativeRoute('/login', locale))
    }
  }, [dataUser, loadingUser, errorUser, router, locale])

  if (!dataUser) {
    return (
      <div className="flex min-h-full w-full flex-1 flex-col items-center justify-center gap-4 overflow-y-auto pt-[max(1.5rem,env(safe-area-inset-top))] pr-[max(1.5rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pl-[max(1.5rem,env(safe-area-inset-left))]">
        {errorUser && !loadingUser ? (
          <div
            role="alert"
            data-cy="control-startup-error"
            className="flex w-full max-w-md flex-col items-center gap-4"
          >
            <UserNotification
              type="error"
              message={t('control.accessibility.connectionFailed')}
            />
            <Button
              onClick={retry}
              data={{ cy: 'control-startup-retry' }}
              className={{ root: 'min-h-11' }}
            >
              {t('control.accessibility.retry')}
            </Button>
          </div>
        ) : (
          <div
            role="status"
            data-cy="control-startup-loading"
            aria-label={t('control.accessibility.loading')}
          >
            <Loader />
          </div>
        )}
      </div>
    )
  }

  const head = (
    <Head>
      <title>{`KlickerUZH Controller ${title}`}</title>
      <meta
        name="description"
        content="KlickerUZH Controller App"
        charSet="utf-8"
      ></meta>
    </Head>
  )

  return (
    <div className="bg-ctrl-bg flex h-full w-full flex-col font-sans">
      {head}
      <div className="flex-1 overflow-y-auto">
        {header}
        <PageContainer
          className={twMerge(
            'animate-ctrl-screen-in relative pt-4 pb-6',
            className
          )}
        >
          {children}
        </PageContainer>
      </div>
    </div>
  )
}

export default Layout
