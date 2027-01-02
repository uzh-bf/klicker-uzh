import type { Chatbot } from '@klicker-uzh/graphql/dist/ops'
import { KnowledgeBaseMaterialsReadiness } from '@klicker-uzh/kb-management'
import { Badge } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { twMerge } from 'tailwind-merge'
import SharedResourceAccess from '../../sharing/SharedResourceAccess'
import { getChatbotStatusTranslationKey } from './chatbotStatus'

// The list only reads these fields, so its items do not have to carry the whole
// chatbot entity.
type ChatbotListItem = Pick<
  Chatbot,
  | 'courses'
  | 'enabledKnowledgeBases'
  | 'id'
  | 'name'
  | 'status'
  | 'ownerShortname'
  | 'isShared'
  | 'permissionLevel'
>

function ChatbotItem({
  chatbot,
  selected,
  onSelect,
}: {
  chatbot: ChatbotListItem
  selected?: boolean
  onSelect: () => void
}) {
  const t = useTranslations()
  const courseNames = chatbot.courses?.map((course) => course.name) ?? []
  const knowledgeBase = chatbot.enabledKnowledgeBases?.[0]
  function getKnowledgeBaseLabel() {
    if (!knowledgeBase) return t('manage.resources.chatbotListNoKnowledgeBase')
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

  return (
    <button
      type="button"
      onClick={onSelect}
      className={twMerge(
        'my-[0.2rem] flex w-full items-center justify-between rounded-md border border-solid px-4 py-3 text-left shadow-sm transition-all hover:shadow-md',
        selected && 'border-primary-100 bg-orange-50'
      )}
      data-cy={`chatbot-${chatbot.name}`}
    >
      <div className="flex flex-col items-start">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{chatbot.name}</span>
          <Badge
            className="bg-gray-100 text-gray-800 hover:bg-gray-200"
            data-cy="chatbot-status"
          >
            {t(getChatbotStatusTranslationKey(chatbot.status))}
          </Badge>
        </div>
        {chatbot.isShared ? (
          <div data-cy="chatbot-shared">
            <SharedResourceAccess
              name={chatbot.name}
              permissionLevel={chatbot.permissionLevel}
              ownerShortname={chatbot.ownerShortname}
            />
          </div>
        ) : null}
        <div className="text-sm text-gray-500">
          {courseNames.length > 0
            ? t('manage.resources.linkedCoursesList', {
                courses: courseNames.join(', '),
              })
            : t('manage.resources.noLinkedCourses')}
        </div>
        <div className="text-sm text-gray-500" data-cy="chatbot-list-materials">
          {getKnowledgeBaseLabel()}
        </div>
        {knowledgeBase?.materialsReadiness ? (
          <KnowledgeBaseMaterialsReadiness
            metrics={knowledgeBase.materialsReadiness}
          />
        ) : null}
      </div>
    </button>
  )
}

export default ChatbotItem
export type { ChatbotListItem }
