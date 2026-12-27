import { Capacitor } from '@capacitor/core'
import { useInstallPrompt } from '@lib/installPrompt'
import { Button } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { QRCode } from 'react-qrcode-logo'
import { twMerge } from 'tailwind-merge'

const PLATFORMS = ['ios', 'android', 'desktop'] as const

type Platform = (typeof PLATFORMS)[number]

function detectPlatform(): Platform {
  const { userAgent, maxTouchPoints } = window.navigator

  if (/Android/i.test(userAgent)) return 'android'
  // iPads identify as Macs, but no Mac has a touch screen
  if (
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  ) {
    return 'ios'
  }
  return 'desktop'
}

function isInstalled() {
  return (
    Capacitor.isNativePlatform() ||
    window.matchMedia('(display-mode: standalone)').matches
  )
}

function InstallGuide() {
  const t = useTranslations()
  const { canInstall, install } = useInstallPrompt()
  const [platform, setPlatform] = useState<Platform>('ios')
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    setPlatform(detectPlatform())
    setInstalled(isInstalled())
  }, [])

  if (installed) return null

  const pwaUrl = process.env.NEXT_PUBLIC_PWA_URL!
  const platformLabels: Record<Platform, string> = {
    ios: 'iPhone / iPad',
    android: 'Android',
    desktop: t('pwa.studentDocs.install.desktop'),
  }
  const installButton = canInstall && (
    <Button
      onClick={install}
      className={{ root: 'text-primary-100 mb-4 min-h-11 px-4 font-bold' }}
      data={{ cy: 'docs-install-button' }}
    >
      {t('pwa.studentDocs.install.button')}
    </Button>
  )

  return (
    <section
      className="bg-primary-100 grid gap-6 rounded-lg p-5 text-white md:grid-cols-2 md:gap-10 md:p-10"
      data-cy="docs-install"
    >
      <div>
        <h2 className="text-2xl font-bold">
          {t('pwa.studentDocs.install.title')}
        </h2>
        <p className="mb-5 mt-2">{t('pwa.studentDocs.install.description')}</p>
        <div className="flex flex-wrap gap-2">
          {PLATFORMS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={platform === value}
              onClick={() => setPlatform(value)}
              className={twMerge(
                'min-h-11 rounded border border-white/60 px-4 font-semibold hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                platform === value && 'text-primary-100 bg-white hover:bg-white'
              )}
              data-cy={`docs-install-${value}`}
            >
              {platformLabels[value]}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg bg-white/10 p-5">
        {platform === 'ios' && (
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              {t('pwa.studentDocs.install.iosOpen', {
                url: pwaUrl.replace(/^https?:\/\//, ''),
              })}
            </li>
            <li>{t('pwa.studentDocs.install.iosShare')}</li>
            <li>{t('pwa.studentDocs.install.iosAdd')}</li>
            <li>{t('pwa.studentDocs.install.iosLogin')}</li>
          </ol>
        )}
        {platform === 'android' && (
          <>
            {installButton}
            <p>
              {canInstall
                ? t('pwa.studentDocs.install.androidFallback')
                : t('pwa.studentDocs.install.androidMenu', {
                    url: pwaUrl.replace(/^https?:\/\//, ''),
                  })}
            </p>
          </>
        )}
        {platform === 'desktop' && (
          <div className="flex flex-wrap items-center gap-5">
            <QRCode value={`${pwaUrl}/docs`} size={132} quietZone={8} />
            <p className="min-w-48 flex-1">
              {t('pwa.studentDocs.install.desktopScan')}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

export default InstallGuide
