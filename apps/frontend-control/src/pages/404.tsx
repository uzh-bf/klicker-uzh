import { faBan } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { GetStaticPropsContext } from 'next'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { twMerge } from 'tailwind-merge'
import {
  primaryButtonClass,
  smallButtonClass,
} from '../components/common/styles'
import Layout from '../components/Layout'
import AppBar from '../components/layout/AppBar'
import { nativeRoute } from '../lib/nativeRoute'

function MissingPage() {
  const t = useTranslations()
  const locale = useLocale()
  const title = t('control.accessibility.notFound')

  return (
    <Layout title={title} header={<AppBar title={title} backHref="/" />}>
      <section
        aria-labelledby="control-not-found-title"
        className="mx-auto flex max-w-2xl flex-col items-start gap-4 py-6"
      >
        <div className="flex items-start gap-3">
          <FontAwesomeIcon
            icon={faBan}
            aria-hidden
            className="text-ctrl-danger mt-1 h-6 w-6 shrink-0"
          />
          <h2
            id="control-not-found-title"
            className="text-ctrl-ink text-2xl leading-tight font-bold [overflow-wrap:anywhere]"
          >
            {title}
          </h2>
        </div>
        <p className="text-ctrl-ink-2 text-base leading-relaxed">
          {t('control.accessibility.notFoundHint')}
        </p>
        <Link
          href={nativeRoute('/', locale)}
          className={twMerge(
            smallButtonClass,
            primaryButtonClass,
            'inline-flex items-center justify-center rounded-md border'
          )}
          data-cy="link-404-home"
        >
          {t('control.accessibility.backHome')}
        </Link>
      </section>
    </Layout>
  )
}

export async function getStaticProps({ locale }: GetStaticPropsContext) {
  return {
    props: {
      messages: (await import(`@klicker-uzh/i18n/messages/${locale ?? 'en'}`))
        .default,
    },
  }
}

export default MissingPage
