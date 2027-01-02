import { useQuery } from '@apollo/client'
import { ManageUserProfileDocument } from '@klicker-uzh/graphql/dist/ops'
import { UserNotification } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import Layout from '../../components/Layout'
import Chatbots from '../../components/resources/Chatbots'
import { useChatbotAuthoringAccess } from '../../lib/hooks/useAiFeaturesEnabled'

function ChatbotsPage() {
  const t = useTranslations()
  const { data } = useQuery(ManageUserProfileDocument, {
    fetchPolicy: 'cache-first',
    ssr: false,
  })
  const { aiCapability, canAuthorChatbots } = useChatbotAuthoringAccess(
    data?.userProfile?.catalyst,
    data?.userScope
  )

  return (
    <Layout
      displayName={t('manage.resources.chatbots')}
      className={{ children: 'flex-none md:overflow-y-visible' }}
    >
      {canAuthorChatbots ? (
        <Chatbots />
      ) : aiCapability === 'unresolved' ? null : (
        <div data-cy="chatbot-authoring-unavailable">
          <UserNotification type="info">
            <p>{t('manage.settings.chatbotBetaAccessRequired')}</p>
            <Link
              href="/user/settings#beta-features"
              className="underline"
              data-cy="chatbot-beta-settings"
            >
              {t('manage.settings.betaFeaturesTitle')}
            </Link>
          </UserNotification>
        </div>
      )}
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

export default ChatbotsPage
