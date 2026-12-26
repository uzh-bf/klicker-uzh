import { faLinkSlash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { H1 } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import Layout from '../../components/Layout'

// Shown when an LTI launch comes from an OLAT course that the lecturers of
// the target KlickerUZH course have not connected (see ltiContexts service).
function LtiNotConnected() {
  const t = useTranslations()
  const router = useRouter()
  const title =
    typeof router.query.title === 'string' && router.query.title.length > 0
      ? router.query.title
      : null

  return (
    <Layout displayName={t('shared.generic.title')}>
      <div
        className="flex h-full flex-col items-center justify-center px-4 text-center"
        data-cy="lti-not-connected"
      >
        <div className="flex flex-row items-center gap-4 text-gray-700">
          <FontAwesomeIcon icon={faLinkSlash} size="2x" />
          <H1 className={{ root: 'mb-0' }}>{t('pwa.ltiNotConnected.title')}</H1>
        </div>
        <p className="max-w-140 my-4 text-gray-700">
          {title
            ? t('pwa.ltiNotConnected.descriptionWithTitle', { title })
            : t('pwa.ltiNotConnected.description')}
        </p>
        <p className="max-w-140 text-sm text-gray-500">
          {t('pwa.ltiNotConnected.lecturerHint')}
        </p>
      </div>
    </Layout>
  )
}

export async function getStaticProps({ locale }: GetStaticPropsContext) {
  return {
    props: {
      messages: (await import(`@klicker-uzh/i18n/messages/${locale}`)).default,
    },
  }
}

export default LtiNotConnected
