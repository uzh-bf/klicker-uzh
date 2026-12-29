import { useTranslations } from 'next-intl'

function ChatbotKnowledgeBaseLabel({
  knowledgeBase,
}: {
  knowledgeBase: {
    id?: string | null
    name?: string | null
    available: boolean
  }
}) {
  const t = useTranslations()
  if (!knowledgeBase.id || !knowledgeBase.name) {
    return t('manage.resources.chatbotListKnowledgeBaseRedacted')
  }
  return t(
    knowledgeBase.available
      ? 'manage.resources.chatbotListKnowledgeBase'
      : 'manage.resources.chatbotListKnowledgeBaseUnavailable',
    { kbName: knowledgeBase.name }
  )
}

export default ChatbotKnowledgeBaseLabel
