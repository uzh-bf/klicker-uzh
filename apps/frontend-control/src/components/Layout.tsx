import { useApolloClient, useQuery } from '@apollo/client'
import { UserProfileDocument } from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, UserNotification } from '@uzh-bf/design-system'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import { nativeRoute } from '../lib/nativeRoute'
import Header from './layout/Header'
import MobileMenuBar from './layout/MobileMenuBar'
import PageContainer from './layout/PageContainer'

interface LayoutProps {
  title: string
  children: React.ReactNode
  className?: string
  // redesigned screens pass their own sticky header; this replaces the dark
  // title bar and the mobile menu bar of the original layout
  header?: React.ReactNode
}

function Layout({ title, children, className, header }: LayoutProps) {
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations()
  const client = useApolloClient()
  const contentRef = useRef<HTMLDivElement>(null)
  const textSizeRef = useRef<HTMLSpanElement>(null)
  const [expandedLayout, setExpandedLayout] = useState(false)
  const {
    loading: loadingUser,
    error: errorUser,
    data: currentUserData,
  } = useQuery(UserProfileDocument, { notifyOnNetworkStatusChange: true })

  const dataUser =
    currentUserData ?? client.readQuery({ query: UserProfileDocument })

  const layoutReady = Boolean(dataUser && header)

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

  useEffect(() => {
    if (!layoutReady) return
    const content = contentRef.current
    const navigation = content?.firstElementChild
    if (!content || !(navigation instanceof HTMLElement)) return

    const update = () => {
      content.style.setProperty(
        '--control-header-height',
        `${navigation.offsetHeight + 16}px`
      )
      // Let enlarged navigation scroll away before it obscures lecture controls.
      setExpandedLayout(
        Number.parseFloat(getComputedStyle(document.documentElement).fontSize) >
          24 || navigation.offsetHeight > content.clientHeight / 3
      )
    }
    const observer = new ResizeObserver(update)
    observer.observe(content)
    observer.observe(navigation)
    if (textSizeRef.current) observer.observe(textSizeRef.current)
    update()
    return () => observer.disconnect()
  }, [layoutReady])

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

  if (header) {
    return (
      <div className="bg-ctrl-bg flex h-full w-full flex-col font-sans">
        {head}
        <div
          ref={contentRef}
          className={twMerge(
            'control-scroll-area min-w-0 flex-1 overflow-y-auto',
            expandedLayout && 'control-expanded-layout'
          )}
        >
          {header}
          <main id="control-main">
            <PageContainer
              className={twMerge(
                'animate-ctrl-screen-in relative pt-4 pb-6',
                className
              )}
            >
              {children}
            </PageContainer>
          </main>
          {/* A rem-sized box detects text changes even when the header height is unchanged. */}
          <span
            ref={textSizeRef}
            aria-hidden
            className="pointer-events-none invisible absolute h-[1rem] w-px"
          />
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col">
      {head}

      <div className={twMerge('overflow-y-none h-full', className)}>
        <div className="fixed top-0 z-10 w-full">
          <Header title={title} />
        </div>

        <div className="mb-12 mt-11 flex h-[calc(100%-5.75rem)] flex-col overflow-y-auto p-4 md:mb-0 md:h-[calc(100%-2.75rem)]">
          {children}
        </div>

        <div className="fixed bottom-0 h-12 w-full md:hidden">
          <MobileMenuBar />
        </div>
      </div>
    </div>
  )
}

export default Layout
