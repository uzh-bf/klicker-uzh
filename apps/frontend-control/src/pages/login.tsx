import { Button } from '@uzh-bf/design-system'
import { useRouter } from 'next/router'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { primaryButtonClass } from '../components/common/styles'
import { nativeRoute } from '../lib/nativeRoute'
import {
  cancelNativeLogin,
  isNativeControl,
  loginNativeSession,
  nativeSessionEndReason,
} from '../lib/nativeSession'

function Login() {
  const router = useRouter()
  const t = useTranslations()
  const locale = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true') return
    let origin = '/'
    const urlParams = new URLSearchParams(window?.location?.search)
    if (urlParams?.get('redirect_to')) {
      origin = decodeURIComponent(urlParams.get('redirect_to') as string)
    }

    const redirection = encodeURIComponent(
      `${process.env.NEXT_PUBLIC_CONTROL_URL as string}${origin}`
    )

    router.push(`${process.env.NEXT_PUBLIC_AUTH_URL}?redirectTo=${redirection}`)
  })

  useEffect(
    () => () => {
      void cancelNativeLogin()
    },
    []
  )

  if (process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true')
    return (
      <main className="flex min-h-full flex-col items-center justify-center gap-6 overflow-y-auto px-6 py-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <h1 className="text-ctrl-accent w-full text-center text-2xl font-bold [overflow-wrap:anywhere]">
          {t('control.home.appName')}
        </h1>
        {(router.query.expired === 'true' ||
          nativeSessionEndReason() === 'expired') && (
          <p role="status">{t('control.accessibility.expired')}</p>
        )}
        {error && <p role="alert">{error}</p>}
        {router.query.storage === 'unavailable' && (
          <p role="alert">{t('control.accessibility.storageClearFailed')}</p>
        )}
        <Button
          primary
          className={{
            root: `${primaryButtonClass} min-h-11 h-auto whitespace-normal py-3`,
          }}
          loading={busy}
          disabled={!isNativeControl() || busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await loginNativeSession()
              const target =
                typeof router.query.redirect_to === 'string' &&
                router.query.redirect_to.startsWith('/?') &&
                !router.query.redirect_to.includes('route=login')
                  ? router.query.redirect_to
                  : nativeRoute('/', locale)
              await router.replace(target)
            } catch (failure) {
              if (
                failure instanceof Error &&
                failure.message === 'AUTH_CANCELLED'
              )
                return
              setError(
                failure instanceof Error &&
                  failure.message === 'HANDOFF_UNCONFIRMED'
                  ? t('control.accessibility.handoffUnconfirmed')
                  : failure instanceof Error &&
                      failure.message === 'STORAGE_FAILED'
                    ? t('control.accessibility.storageUnavailable')
                    : t('control.accessibility.signInFailed')
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          {t('control.accessibility.signIn')}
        </Button>
        {busy && (
          <Button
            onClick={() => {
              void cancelNativeLogin()
            }}
          >
            {t('shared.generic.cancel')}
          </Button>
        )}
      </main>
    )
  return null
}

export default Login
