import { useQuery } from '@apollo/client'
import {
  ManageUserProfileDocument,
  ObjectType,
  QGetChatbotsInfoWithKnowledgeBaseMetadataDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { KnowledgeBaseDetail } from '@klicker-uzh/kb-management'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import AiBetaUnavailable from '../../../components/AiBetaUnavailable'
import Layout from '../../../components/Layout'
import ObjectSharingModalWrapper from '../../../components/sharing/ObjectSharingModalWrapper'
import SharedResourceAccess from '../../../components/sharing/SharedResourceAccess'
import {
  useAiFeaturesEnabled,
  useChatbotAuthoringAccess,
} from '../../../lib/hooks/useAiFeaturesEnabled'
import {
  AiSettingsModeSwitch,
  useAiSettingsMode,
} from '../../../lib/hooks/useAiSettingsMode'

function KnowledgeBasePage({ kbId }: { kbId: string }) {
  const t = useTranslations()
  const aiFeaturesEnabled = useAiFeaturesEnabled()
  // Layout refreshes this profile on every visit.
  const { data: profile } = useQuery(ManageUserProfileDocument, {
    fetchPolicy: 'cache-only',
    ssr: false,
  })
  const { canAuthorChatbots } = useChatbotAuthoringAccess(
    profile?.userProfile?.catalyst,
    profile?.userScope
  )
  const [settingsMode, setSettingsMode] = useAiSettingsMode()
  const router = useRouter()
  const [sharingTarget, setSharingTarget] = useState<{
    id: string
    name: string
  } | null>(null)
  const requestedChatbotId =
    typeof router.query.chatbotId === 'string'
      ? router.query.chatbotId
      : undefined
  const { data: chatbotData } = useQuery(
    QGetChatbotsInfoWithKnowledgeBaseMetadataDocument,
    { skip: !requestedChatbotId || !aiFeaturesEnabled || !canAuthorChatbots }
  )
  // The way back is offered only for one of the lecturer's own chatbots and is
  // built from that chatbot, never from the raw query parameter.
  const chatbot = chatbotData?.getChatbotsInfo?.find(
    ({ id }) => id === requestedChatbotId
  )
  const backLink =
    canAuthorChatbots && chatbot
      ? {
          href: `/resources/chatbots?chatbotId=${encodeURIComponent(chatbot.id)}&view=knowledge`,
          label: t('manage.resources.backToChatbotSetup'),
          message: t('manage.resources.chatbotKnowledgeBaseBanner', {
            name: chatbot.name,
          }),
        }
      : undefined

  return (
    <Layout displayName={t('kb.title')}>
      {aiFeaturesEnabled ? (
        <>
          <div className="flex justify-end px-4 pt-4 lg:px-6">
            <AiSettingsModeSwitch
              mode={settingsMode}
              onChange={setSettingsMode}
            />
          </div>
          <KnowledgeBaseDetail
            kbId={kbId}
            backLink={backLink}
            canAuthorChatbots={canAuthorChatbots}
            advanced={settingsMode === 'advanced'}
            onShare={setSharingTarget}
            accessBadge={SharedResourceAccess}
          />
          {sharingTarget ? (
            <ObjectSharingModalWrapper
              objectUuid={sharingTarget.id}
              objectName={sharingTarget.name}
              objectType={ObjectType.Kb}
              onClose={() => setSharingTarget(null)}
            />
          ) : null}
        </>
      ) : (
        <AiBetaUnavailable />
      )}
    </Layout>
  )
}

export async function getStaticProps({
  locale,
  params,
}: GetStaticPropsContext) {
  return {
    props: {
      messages: (await import(`@klicker-uzh/i18n/messages/${locale}`)).default,
      kbId: params?.id,
    },
  }
}

export function getStaticPaths() {
  return {
    paths: [],
    fallback: 'blocking',
  }
}

export default KnowledgeBasePage
