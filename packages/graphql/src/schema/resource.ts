import * as DB from '@klicker-uzh/prisma/client'
import type {
  ChatbotAuthoringRevisionProjection,
  ChatbotCustomModeConfigInput as ChatbotCustomModeConfigInputShape,
  ChatbotCustomModeConfig as ChatbotCustomModeConfigShape,
  ChatbotStandardModeConfigInput as ChatbotStandardModeConfigInputShape,
  ChatbotStandardModeConfig as ChatbotStandardModeConfigShape,
  SharingType as SharingTypeEnum,
} from '@klicker-uzh/types'
import { CHATBOT_CUSTOM_MODE_MEETING_CLOCKS } from '@klicker-uzh/util'
import builder from '../builder.js'
import type {
  ChatAccountUsageLane,
  ChatAccountUsageOverview,
} from '../services/chatAccountUsage.js'
import type {
  ChatbotExamScheduleShape,
  ChatbotRevisionSaveInput as ChatbotRevisionSaveInputShape,
} from '../services/chatbots.js'
import type { KBMetrics } from '../services/knowledge.js'
import { CourseListEntryRef, type ICourseListEntry } from './course.js'
import { PermissionLevel, SharingType } from './sharing.js'
import { AiSubscriptionTier, LocaleType } from './user.js'

// ----- ANSWER COLLECTIONS -----
// #region
interface IAnswerCollectionEntry extends DB.AnswerCollectionEntry {
  numSolutionUsages?: number
}

export const AnswerCollectionEntryRef =
  builder.objectRef<IAnswerCollectionEntry>('AnswerCollectionEntry')
export const AnswerCollectionEntry = AnswerCollectionEntryRef.implement({
  fields: (t) => ({
    id: t.exposeInt('id'),
    value: t.exposeString('value'),
    numSolutionUsages: t.exposeInt('numSolutionUsages', { nullable: true }),
  }),
})

interface IAnswerCollectionPreviewEntry {
  id: number
  value: string
}

export const AnswerCollectionPreviewEntryRef =
  builder.objectRef<IAnswerCollectionPreviewEntry>(
    'AnswerCollectionPreviewEntry'
  )
export const AnswerCollectionPreviewEntry =
  AnswerCollectionPreviewEntryRef.implement({
    fields: (t) => ({
      id: t.exposeInt('id'),
      value: t.exposeString('value'),
    }),
  })

interface IAnswerCollection extends DB.AnswerCollection {
  entries?: DB.AnswerCollectionEntry[]
  numOfEntries?: number
  permissionLevel?: DB.PermissionLevel
  ownerShortname?: string
  numSharedUsers?: number
  isOwner?: boolean // = OWNER
  isManager?: boolean // = OWNER / ADMIN
  isEditor?: boolean // = OWNER / ADMIN / WRITE
  isImported?: boolean // imported flag for UI icon
  isShared?: boolean // flag to signal whether the object is owned or shared
  isRemovable?: boolean // flag to signal the option to remove the direct individual permission & the existence of dependent objects
  isDeletable?: boolean // flag to signal whether the object can be deleted / the existence of dependent objects
  sharingType?: SharingTypeEnum // owned / shared / dependency
}

export const AnswerCollectionRef =
  builder.objectRef<IAnswerCollection>('AnswerCollection')
export const AnswerCollection = AnswerCollectionRef.implement({
  fields: (t) => ({
    id: t.exposeInt('id'),
    name: t.exposeString('name'),
    description: t.exposeString('description'),
    entries: t.expose('entries', {
      type: [AnswerCollectionEntryRef],
      nullable: true,
    }),
    numOfEntries: t.exposeInt('numOfEntries', { nullable: true }),
    permissionLevel: t.expose('permissionLevel', {
      type: PermissionLevel,
      nullable: true,
    }),

    ownerShortname: t.exposeString('ownerShortname', { nullable: true }),
    numSharedUsers: t.exposeInt('numSharedUsers', { nullable: true }),
    isOwner: t.exposeBoolean('isOwner', { nullable: true }),
    isManager: t.exposeBoolean('isManager', { nullable: true }),
    isEditor: t.exposeBoolean('isEditor', { nullable: true }),
    isImported: t.exposeBoolean('isImported', { nullable: true }),
    isShared: t.exposeBoolean('isShared', { nullable: true }),
    isRemovable: t.exposeBoolean('isRemovable', { nullable: true }),
    isDeletable: t.exposeBoolean('isDeletable', { nullable: true }),
    sharingType: t.expose('sharingType', { type: SharingType, nullable: true }),

    createdAt: t.expose('createdAt', { type: 'Date', nullable: true }),
    updatedAt: t.expose('updatedAt', { type: 'Date', nullable: true }),
  }),
})

// #endregion

// ----- CHATBOTS -----
// #region
export const CreditResetPeriod = builder.enumType('CreditResetPeriod', {
  values: Object.values(DB.CreditResetPeriod),
})

export const ChatbotStatus = builder.enumType('ChatbotStatus', {
  values: Object.values(DB.ChatbotStatus),
})

export const ChatUsageClass = builder.enumType('ChatUsageClass', {
  values: Object.values(DB.ChatUsageClass),
})

export const ChatbotCustomModeMeetingClock = builder.enumType(
  'ChatbotCustomModeMeetingClock',
  { values: CHATBOT_CUSTOM_MODE_MEETING_CLOCKS }
)

export const ChatAccountUsageLaneRef = builder.objectRef<ChatAccountUsageLane>(
  'ChatAccountUsageLane'
)
export const ChatAccountUsageLaneType = ChatAccountUsageLaneRef.implement({
  fields: (t) => ({
    usageClass: t.expose('usageClass', { type: ChatUsageClass }),
    entitled: t.exposeBoolean('entitled'),
    budgetCredits: t.exposeFloat('budgetCredits'),
    usedCredits: t.exposeFloat('usedCredits'),
    remainingCredits: t.exposeFloat('remainingCredits'),
    resetAt: t.expose('resetAt', { type: 'Date' }),
  }),
})

export const ChatAccountUsageOverviewRef =
  builder.objectRef<ChatAccountUsageOverview>('ChatAccountUsageOverview')
export const ChatAccountUsageOverviewType =
  ChatAccountUsageOverviewRef.implement({
    fields: (t) => ({
      authorized: t.exposeBoolean('authorized'),
      advancedModelConfigurationEntitled: t.exposeBoolean(
        'advancedModelConfigurationEntitled'
      ),
      subscriptionTier: t.expose('subscriptionTier', {
        type: AiSubscriptionTier,
      }),
      baseModelUsage: t.expose('baseModelUsage', {
        type: ChatAccountUsageLaneRef,
      }),
      advancedModelUsage: t.expose('advancedModelUsage', {
        type: ChatAccountUsageLaneRef,
      }),
    }),
  })

export interface IChatbotReasoningConfig {
  modelId: string
  efforts: string[]
}

export type ChatbotReasoningConfigInputType = {
  modelId: string
  efforts: string[]
}

export const ChatbotReasoningConfigInputRef =
  builder.inputRef<ChatbotReasoningConfigInputType>(
    'ChatbotReasoningConfigInput'
  )
export const ChatbotReasoningConfigInput =
  ChatbotReasoningConfigInputRef.implement({
    fields: (t) => ({
      modelId: t.string({ required: true }),
      efforts: t.stringList({ required: true }),
    }),
  })

export const ChatbotReasoningConfigRef =
  builder.objectRef<IChatbotReasoningConfig>('ChatbotReasoningConfig')
export const ChatbotReasoningConfig = ChatbotReasoningConfigRef.implement({
  fields: (t) => ({
    modelId: t.exposeString('modelId'),
    efforts: t.exposeStringList('efforts'),
  }),
})

export const ChatbotStandardModeConfigInputRef =
  builder.inputRef<ChatbotStandardModeConfigInputShape>(
    'ChatbotStandardModeConfigInput'
  )
export const ChatbotStandardModeConfigInput =
  ChatbotStandardModeConfigInputRef.implement({
    fields: (t) => ({
      tutorEnabled: t.boolean({ required: true }),
      explainerEnabled: t.boolean({ required: true }),
      quizzerEnabled: t.boolean({ required: true }),
      writingCoachEnabled: t.boolean({ required: false }),
      courseName: t.string({ required: false }),
      subjectDomain: t.string({ required: false }),
      languageOfInstruction: t.field({
        type: LocaleType,
        required: false,
      }),
      scopeNote: t.string({ required: false }),
    }),
  })

export const ChatbotStandardModeConfigRef =
  builder.objectRef<ChatbotStandardModeConfigShape>('ChatbotStandardModeConfig')
export const ChatbotStandardModeConfig = ChatbotStandardModeConfigRef.implement(
  {
    fields: (t) => ({
      tutorEnabled: t.exposeBoolean('tutorEnabled'),
      explainerEnabled: t.exposeBoolean('explainerEnabled'),
      quizzerEnabled: t.exposeBoolean('quizzerEnabled'),
      writingCoachEnabled: t.exposeBoolean('writingCoachEnabled'),
      courseName: t.exposeString('courseName', { nullable: true }),
      subjectDomain: t.exposeString('subjectDomain', { nullable: true }),
      languageOfInstruction: t.expose('languageOfInstruction', {
        type: LocaleType,
        nullable: true,
      }),
      scopeNote: t.exposeString('scopeNote', { nullable: true }),
    }),
  }
)

export const ChatbotCustomModeInputRef = builder.inputRef<
  ChatbotCustomModeConfigInputShape['modes'][number]
>('ChatbotCustomModeInput')
export const ChatbotCustomModeInput = ChatbotCustomModeInputRef.implement({
  fields: (t) => ({
    key: t.string({ required: false }),
    name: t.string({ required: true }),
    description: t.string({ required: false }),
    personaText: t.string({ required: false }),
    welcomeMessage: t.string({ required: false }),
    starterPrompts: t.stringList({ required: false }),
    showReasoning: t.boolean({ required: false }),
    replyLanguage: t.field({ type: LocaleType, required: false }),
    meetingClock: t.field({
      type: ChatbotCustomModeMeetingClock,
      required: false,
    }),
  }),
})

export const ChatbotCustomModeConfigInputRef =
  builder.inputRef<ChatbotCustomModeConfigInputShape>(
    'ChatbotCustomModeConfigInput'
  )
export const ChatbotCustomModeConfigInput =
  ChatbotCustomModeConfigInputRef.implement({
    fields: (t) => ({
      modes: t.field({ type: [ChatbotCustomModeInputRef], required: true }),
    }),
  })

export const ChatbotCustomModeRef =
  builder.objectRef<ChatbotCustomModeConfigShape['modes'][number]>(
    'ChatbotCustomMode'
  )
export const ChatbotCustomMode = ChatbotCustomModeRef.implement({
  fields: (t) => ({
    key: t.exposeString('key'),
    name: t.exposeString('name'),
    description: t.exposeString('description', { nullable: true }),
    personaText: t.exposeString('personaText', { nullable: true }),
    welcomeMessage: t.exposeString('welcomeMessage', { nullable: true }),
    starterPrompts: t.exposeStringList('starterPrompts', { nullable: true }),
    showReasoning: t.boolean({
      resolve: (mode) => mode.showReasoning === true,
    }),
    replyLanguage: t.field({
      type: LocaleType,
      nullable: true,
      resolve: (mode) => mode.replyLanguage ?? null,
    }),
    meetingClock: t.field({
      type: ChatbotCustomModeMeetingClock,
      nullable: true,
      resolve: (mode) => mode.meetingClock ?? null,
    }),
  }),
})

export const ChatbotCustomModeConfigRef =
  builder.objectRef<ChatbotCustomModeConfigShape>('ChatbotCustomModeConfig')
export const ChatbotCustomModeConfig = ChatbotCustomModeConfigRef.implement({
  fields: (t) => ({
    modes: t.field({
      type: [ChatbotCustomModeRef],
      resolve: (config) => config.modes,
    }),
  }),
})

export const ChatbotRevisionMetadataInputRef = builder.inputRef<
  NonNullable<ChatbotRevisionSaveInputShape['metadata']>
>('ChatbotRevisionMetadataInput')
export const ChatbotRevisionMetadataInput =
  ChatbotRevisionMetadataInputRef.implement({
    fields: (t) => ({
      name: t.string({ required: false }),
      description: t.string({ required: false }),
      avatar: t.string({ required: false }),
    }),
  })

export const ChatbotRevisionModelPolicyInputRef = builder.inputRef<
  NonNullable<ChatbotRevisionSaveInputShape['modelPolicy']>
>('ChatbotRevisionModelPolicyInput')
export const ChatbotRevisionModelPolicyInput =
  ChatbotRevisionModelPolicyInputRef.implement({
    fields: (t) => ({
      modelSelection: t.boolean({ required: true }),
      allowedModelIds: t.stringList({ required: true }),
      answerPreferencesEnabled: t.boolean({ required: false }),
      interactiveExplanationsEnabled: t.boolean({ required: false }),
      allowedReasoningEffortsByModel: t.field({
        type: [ChatbotReasoningConfigInputRef],
        required: false,
      }),
    }),
  })

export const ChatbotCreditPolicyInputRef = builder.inputRef<
  NonNullable<ChatbotRevisionSaveInputShape['creditPolicy']>
>('ChatbotCreditPolicyInput')
export const ChatbotCreditPolicyInput = ChatbotCreditPolicyInputRef.implement({
  fields: (t) => ({
    creditInitialCredits: t.int({ required: true }),
    creditResetPeriod: t.field({
      type: CreditResetPeriod,
      required: true,
    }),
    creditResetAmount: t.int({ required: true }),
    creditMaxCredits: t.int({ required: true }),
  }),
})

export const ChatbotRevisionDisclaimerInputRef = builder.inputRef<
  NonNullable<ChatbotRevisionSaveInputShape['disclaimer']>
>('ChatbotRevisionDisclaimerInput')
export const ChatbotRevisionDisclaimerInput =
  ChatbotRevisionDisclaimerInputRef.implement({
    fields: (t) => ({
      title: t.string({ required: true }),
      introText: t.string({ required: true }),
      expectedDisclaimerId: t.string({ required: false }),
    }),
  })

export const ChatbotRevisionKnowledgeGraphPolicyInputRef = builder.inputRef<
  NonNullable<ChatbotRevisionSaveInputShape['knowledgeGraphPolicy']>
>('ChatbotRevisionKnowledgeGraphPolicyInput')
export const ChatbotRevisionKnowledgeGraphPolicyInput =
  ChatbotRevisionKnowledgeGraphPolicyInputRef.implement({
    fields: (t) => ({
      visible: t.boolean({ required: true }),
      retrievalEnabled: t.boolean({ required: true }),
    }),
  })

export const ChatbotRevisionSaveInputRef =
  builder.inputRef<ChatbotRevisionSaveInputShape>('ChatbotRevisionSaveInput')
export const ChatbotRevisionSaveInput = ChatbotRevisionSaveInputRef.implement({
  fields: (t) => ({
    metadata: t.field({
      type: ChatbotRevisionMetadataInputRef,
      required: false,
    }),
    modelPolicy: t.field({
      type: ChatbotRevisionModelPolicyInputRef,
      required: false,
    }),
    standardModeConfig: t.field({
      type: ChatbotStandardModeConfigInputRef,
      required: false,
    }),
    customModeConfig: t.field({
      type: ChatbotCustomModeConfigInputRef,
      required: false,
    }),
    creditPolicy: t.field({
      type: ChatbotCreditPolicyInputRef,
      required: false,
    }),
    disclaimer: t.field({
      type: ChatbotRevisionDisclaimerInputRef,
      required: false,
    }),
    knowledgeGraphPolicy: t.field({
      type: ChatbotRevisionKnowledgeGraphPolicyInputRef,
      required: false,
    }),
  }),
})

export const ChatbotAuthoringRevisionRef =
  builder.objectRef<ChatbotAuthoringRevisionProjection>(
    'ChatbotAuthoringRevision'
  )
export const ChatbotAuthoringRevision = ChatbotAuthoringRevisionRef.implement({
  fields: (t) => ({
    version: t.exposeInt('version'),
    status: t.expose('status', { type: ChatbotStatus }),
    reviewComment: t.exposeString('reviewComment', { nullable: true }),
    name: t.exposeString('name'),
    description: t.exposeString('description', { nullable: true }),
    avatar: t.exposeString('avatar', { nullable: true }),
    standardModeConfig: t.field({
      type: ChatbotStandardModeConfigRef,
      nullable: true,
      resolve: (revision) => revision.standardModeConfig ?? null,
    }),
    customModeConfig: t.field({
      type: ChatbotCustomModeConfigRef,
      nullable: true,
      resolve: (revision) => revision.customModeConfig ?? null,
    }),
    modelSelection: t.exposeBoolean('modelSelection'),
    allowedModelIds: t.exposeStringList('allowedModelIds'),
    answerPreferencesEnabled: t.exposeBoolean('answerPreferencesEnabled'),
    interactiveExplanationsEnabled: t.exposeBoolean(
      'interactiveExplanationsEnabled'
    ),
    allowedReasoningEffortsByModel: t.field({
      type: [ChatbotReasoningConfigRef],
      resolve: (revision) =>
        Object.entries(revision.allowedReasoningEffortsByModel ?? {}).map(
          ([modelId, efforts]) => ({ modelId, efforts })
        ),
    }),
    creditInitialCredits: t.exposeInt('creditInitialCredits'),
    creditResetPeriod: t.expose('creditResetPeriod', {
      type: CreditResetPeriod,
    }),
    creditResetAmount: t.exposeInt('creditResetAmount'),
    creditMaxCredits: t.exposeInt('creditMaxCredits'),
    disclaimerTitle: t.exposeString('disclaimerTitle', { nullable: true }),
    disclaimerIntroText: t.exposeString('disclaimerIntroText', {
      nullable: true,
    }),
    publicationUseCase: t.exposeString('publicationUseCase', {
      nullable: true,
    }),
    expectedStudentCount: t.exposeInt('expectedStudentCount', {
      nullable: true,
    }),
    knowledgeGraphVisible: t.exposeBoolean('knowledgeGraphVisible'),
    knowledgeGraphRetrievalEnabled: t.exposeBoolean(
      'knowledgeGraphRetrievalEnabled'
    ),
  }),
})

export interface IChatModelCapability {
  id: string
  name: string
  description: string
  fallback: boolean
  supportsReasoning: boolean
  supportedReasoningEfforts: string[]
  usageClass: DB.ChatUsageClass
}

export const ChatModelCapabilityRef = builder.objectRef<IChatModelCapability>(
  'ChatModelCapability'
)
export const ChatModelCapability = ChatModelCapabilityRef.implement({
  fields: (t) => ({
    id: t.exposeString('id'),
    name: t.exposeString('name'),
    description: t.exposeString('description'),
    fallback: t.exposeBoolean('fallback'),
    supportsReasoning: t.exposeBoolean('supportsReasoning'),
    supportedReasoningEfforts: t.exposeStringList('supportedReasoningEfforts'),
    usageClass: t.expose('usageClass', { type: ChatUsageClass }),
  }),
})

export interface IChatbot {
  id: string
  name: string
  description?: string | null
  avatar?: string | null
  standardModeConfig?: ChatbotStandardModeConfigShape | null
  customModeConfig?: ChatbotCustomModeConfigShape | null
  modelSelection: boolean
  allowedModelIds: string[]
  allowedReasoningEffortsByModel?: IChatbotReasoningConfig[]
  answerPreferencesEnabled: boolean
  interactiveExplanationsEnabled: boolean
  knowledgeGraphVisible: boolean
  knowledgeGraphRetrievalEnabled: boolean
  creditInitialCredits: number
  creditResetPeriod: DB.CreditResetPeriod
  creditResetAmount: number
  creditMaxCredits: number
  status: DB.ChatbotStatus
  publicationUseCase?: string | null
  expectedStudentCount?: number | null
  reviewComment?: string | null
  publishedAt?: Date | null
  courses?: ICourseListEntry[]
  createdAt?: Date | null
  updatedAt?: Date | null
  usageSummary?: IChatbotUsageSummary | null
  disclaimerSummary?: IChatbotDisclaimerSummary | null
  examSchedule?: ChatbotExamScheduleShape | null
  mcpConfigurations?: IChatbotMcpConfigurationSummary[]
  enabledKnowledgeBase?: IChatbotKnowledgeBaseSummary | null
  enabledKnowledgeBases?: IChatbotKnowledgeBaseSummary[]
  knowledgeBaseOptions?: IChatbotKnowledgeBasePickerOption[]
  authoringRevision?: ChatbotAuthoringRevisionProjection | null
  revisionStatus?: DB.ChatbotStatus | null
  revisionVersion?: number
  permissionLevel?: DB.PermissionLevel | null
  ownerShortname?: string
  numSharedUsers?: number
  isOwner?: boolean
  isManager?: boolean
  isEditor?: boolean
  isShared?: boolean
  canAddAdvancedModels?: boolean | null
}

export interface IChatbotKnowledgeBaseSummary {
  bindingId: string
  id: string | null
  name: string | null
  available: boolean
  canEdit: boolean
  metrics?: KBMetrics | null
}

export interface IChatbotKnowledgeBasePickerOption {
  id: string
  name: string
  available: boolean
}

export const ChatbotKnowledgeBasePickerOptionRef =
  builder.objectRef<IChatbotKnowledgeBasePickerOption>(
    'ChatbotKnowledgeBasePickerOption'
  )
export const ChatbotKnowledgeBasePickerOption =
  ChatbotKnowledgeBasePickerOptionRef.implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      name: t.exposeString('name'),
      available: t.exposeBoolean('available'),
    }),
  })

export const ChatbotKnowledgeBaseSummaryRef =
  builder.objectRef<IChatbotKnowledgeBaseSummary>('ChatbotKnowledgeBaseSummary')
export const ChatbotKnowledgeBaseSummary =
  ChatbotKnowledgeBaseSummaryRef.implement({
    fields: (t) => ({
      bindingId: t.exposeID('bindingId'),
      id: t.exposeID('id', { nullable: true }),
      name: t.exposeString('name', { nullable: true }),
      available: t.exposeBoolean('available'),
      canEdit: t.exposeBoolean('canEdit'),
    }),
  })

export interface IChatbotPublic {
  id: string
  name: string
  description?: string | null
  avatar?: string | null
}
export const ChatbotPublicRef =
  builder.objectRef<IChatbotPublic>('ChatbotPublic')
export const ChatbotPublic = ChatbotPublicRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    name: t.exposeString('name'),
    description: t.exposeString('description', { nullable: true }),
    avatar: t.exposeString('avatar', { nullable: true }),
  }),
})

export interface IChatbotUsageSummary {
  threadCount: number
  messageCount: number
  participantCount: number
  lastActivityAt?: Date | null
  totalCredits?: number | null
  currentCredits?: number | null
  totalResets?: number | null
  lastResetAt?: Date | null
}

export const ChatbotUsageSummaryRef = builder.objectRef<IChatbotUsageSummary>(
  'ChatbotUsageSummary'
)
export const ChatbotUsageSummary = ChatbotUsageSummaryRef.implement({
  fields: (t) => ({
    threadCount: t.exposeInt('threadCount'),
    messageCount: t.exposeInt('messageCount'),
    participantCount: t.exposeInt('participantCount'),
    lastActivityAt: t.expose('lastActivityAt', {
      type: 'Date',
      nullable: true,
    }),
    totalCredits: t.exposeFloat('totalCredits', { nullable: true }),
    currentCredits: t.exposeFloat('currentCredits', { nullable: true }),
    totalResets: t.exposeInt('totalResets', { nullable: true }),
    lastResetAt: t.expose('lastResetAt', { type: 'Date', nullable: true }),
  }),
})

export interface IChatbotDisclaimerSummary {
  id: string
  name: string
  title: string
  introText?: string | null
  acceptedCount: number
  declinedCount: number
  pendingCount: number
}

export const ChatbotDisclaimerSummaryRef =
  builder.objectRef<IChatbotDisclaimerSummary>('ChatbotDisclaimerSummary')
export const ChatbotDisclaimerSummary = ChatbotDisclaimerSummaryRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    name: t.exposeString('name'),
    title: t.exposeString('title'),
    introText: t.exposeString('introText', { nullable: true }),
    acceptedCount: t.exposeInt('acceptedCount'),
    declinedCount: t.exposeInt('declinedCount'),
    pendingCount: t.exposeInt('pendingCount'),
  }),
})

export interface IChatbotMcpConfigurationSummary {
  serverId: string
  serverName: string
  serverDescription?: string | null
  serverIsActive: boolean
  chatMode: string
  isEnabled: boolean
  priority: number
  allowedToolsCount?: number | null
}

export const ChatbotMcpConfigurationSummaryRef =
  builder.objectRef<IChatbotMcpConfigurationSummary>(
    'ChatbotMcpConfigurationSummary'
  )
export const ChatbotMcpConfigurationSummary =
  ChatbotMcpConfigurationSummaryRef.implement({
    fields: (t) => ({
      serverId: t.exposeID('serverId'),
      serverName: t.exposeString('serverName'),
      serverDescription: t.exposeString('serverDescription', {
        nullable: true,
      }),
      serverIsActive: t.exposeBoolean('serverIsActive'),
      chatMode: t.exposeString('chatMode'),
      isEnabled: t.exposeBoolean('isEnabled'),
      priority: t.exposeInt('priority'),
      allowedToolsCount: t.exposeInt('allowedToolsCount', { nullable: true }),
    }),
  })

export const ChatbotExamScheduleRef =
  builder.objectRef<ChatbotExamScheduleShape>('ChatbotExamSchedule')
export const ChatbotExamSchedule = ChatbotExamScheduleRef.implement({
  fields: (t) => ({
    // The chatbot id, so the schedule normalizes in client caches.
    id: t.exposeID('id'),
    opensAt: t.expose('opensAt', { type: 'Date', nullable: true }),
    closesAt: t.expose('closesAt', { type: 'Date', nullable: true }),
    durationMinutes: t.exposeInt('durationMinutes', { nullable: true }),
  }),
})

export const ChatbotExamScheduleAction = builder.enumType(
  'ChatbotExamScheduleAction',
  { values: ['OPEN_NOW', 'CLOSE_NOW', 'EXTEND'] as const }
)

export const ChatbotRef = builder.objectRef<IChatbot>('Chatbot')
export const Chatbot = ChatbotRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),
    name: t.exposeString('name'),
    description: t.exposeString('description', { nullable: true }),
    avatar: t.exposeString('avatar', { nullable: true }),
    // Kept for clients built before Writing Coach stopped depending on other
    // modes' tool bindings; it always resolves to null.
    writingCoachUnavailableReason: t.string({
      nullable: true,
      deprecationReason:
        'Writing Coach availability no longer depends on tool bindings.',
      resolve: () => null,
    }),
    standardModeConfig: t.field({
      type: ChatbotStandardModeConfigRef,
      nullable: true,
      resolve: (chatbot) => chatbot.standardModeConfig ?? null,
    }),
    customModeConfig: t.field({
      type: ChatbotCustomModeConfigRef,
      nullable: true,
      resolve: (chatbot) => chatbot.customModeConfig ?? null,
    }),
    modelSelection: t.exposeBoolean('modelSelection'),
    allowedModelIds: t.exposeStringList('allowedModelIds'),
    answerPreferencesEnabled: t.exposeBoolean('answerPreferencesEnabled'),
    interactiveExplanationsEnabled: t.exposeBoolean(
      'interactiveExplanationsEnabled'
    ),
    allowedReasoningEffortsByModel: t.field({
      type: [ChatbotReasoningConfigRef],
      resolve: (chatbot) => chatbot.allowedReasoningEffortsByModel ?? [],
    }),
    knowledgeGraphVisible: t.exposeBoolean('knowledgeGraphVisible'),
    knowledgeGraphRetrievalEnabled: t.exposeBoolean(
      'knowledgeGraphRetrievalEnabled'
    ),
    creditInitialCredits: t.exposeInt('creditInitialCredits'),
    creditResetPeriod: t.expose('creditResetPeriod', {
      type: CreditResetPeriod,
    }),
    creditResetAmount: t.exposeInt('creditResetAmount'),
    creditMaxCredits: t.exposeInt('creditMaxCredits'),
    status: t.expose('status', { type: ChatbotStatus }),
    publicationUseCase: t.exposeString('publicationUseCase', {
      nullable: true,
    }),
    expectedStudentCount: t.exposeInt('expectedStudentCount', {
      nullable: true,
    }),
    reviewComment: t.exposeString('reviewComment', { nullable: true }),
    publishedAt: t.expose('publishedAt', { type: 'Date', nullable: true }),
    courses: t.field({
      type: [CourseListEntryRef],
      resolve: (chatbot) => chatbot.courses ?? [],
    }),
    usageSummary: t.field({
      type: ChatbotUsageSummaryRef,
      nullable: true,
      resolve: (chatbot) => chatbot.usageSummary ?? null,
    }),
    // Exam window; null for chatbots outside assessment courses.
    examSchedule: t.field({
      type: ChatbotExamScheduleRef,
      nullable: true,
      resolve: (chatbot) => chatbot.examSchedule ?? null,
    }),
    disclaimerSummary: t.field({
      type: ChatbotDisclaimerSummaryRef,
      nullable: true,
      resolve: (chatbot) => chatbot.disclaimerSummary ?? null,
    }),
    mcpConfigurations: t.field({
      type: [ChatbotMcpConfigurationSummaryRef],
      deprecationReason:
        'Retrieval bindings are internal plumbing and are no longer projected; this field always resolves to an empty list.',
      resolve: (chatbot) => chatbot.mcpConfigurations ?? [],
    }),
    enabledKnowledgeBase: t.field({
      type: ChatbotKnowledgeBaseSummaryRef,
      nullable: true,
      deprecationReason:
        'Use enabledKnowledgeBases for all attached knowledge bases.',
      resolve: (chatbot) => chatbot.enabledKnowledgeBase ?? null,
    }),
    enabledKnowledgeBases: t.field({
      type: [ChatbotKnowledgeBaseSummaryRef],
      resolve: (chatbot) => chatbot.enabledKnowledgeBases ?? [],
    }),
    knowledgeBaseOptions: t.field({
      type: [ChatbotKnowledgeBasePickerOptionRef],
      resolve: (chatbot) => chatbot.knowledgeBaseOptions ?? [],
    }),
    authoringRevision: t.field({
      type: ChatbotAuthoringRevisionRef,
      nullable: true,
      resolve: (chatbot) => chatbot.authoringRevision ?? null,
    }),
    revisionStatus: t.expose('revisionStatus', {
      type: ChatbotStatus,
      nullable: true,
    }),
    revisionVersion: t.int({
      resolve: (chatbot) => chatbot.revisionVersion ?? 0,
    }),
    permissionLevel: t.expose('permissionLevel', {
      type: PermissionLevel,
      nullable: true,
    }),
    ownerShortname: t.exposeString('ownerShortname', { nullable: true }),
    numSharedUsers: t.exposeInt('numSharedUsers', { nullable: true }),
    isOwner: t.exposeBoolean('isOwner', { nullable: true }),
    isManager: t.exposeBoolean('isManager', { nullable: true }),
    isEditor: t.exposeBoolean('isEditor', { nullable: true }),
    isShared: t.exposeBoolean('isShared', { nullable: true }),
    canAddAdvancedModels: t.exposeBoolean('canAddAdvancedModels', {
      nullable: true,
    }),
    createdAt: t.expose('createdAt', { type: 'Date', nullable: true }),
    updatedAt: t.expose('updatedAt', { type: 'Date', nullable: true }),
  }),
})

// #endregion

interface IChatbotPublicationTool {
  serverName: string
  chatMode: string
  enabled: boolean
  allowedTools: string[] | null
}

const ChatbotPublicationTool = builder
  .objectRef<IChatbotPublicationTool>('ChatbotPublicationTool')
  .implement({
    fields: (t) => ({
      serverName: t.exposeString('serverName'),
      chatMode: t.exposeString('chatMode'),
      enabled: t.exposeBoolean('enabled'),
      allowedTools: t.exposeStringList('allowedTools', { nullable: true }),
    }),
  })

// Review-only owner information is reachable through the ADMIN query, never
// through the owner-facing Chatbot type or participant-facing projections.
export const ChatbotPublicationReview = builder
  .objectRef<{
    chatbot: IChatbot
    tools: IChatbotPublicationTool[]
    ownerShortname: string
    ownerEmail: string
    ownerPublishingEnabled: boolean
    disclaimerTitle: string | null
    disclaimerIntroText: string | null
  }>('ChatbotPublicationReview')
  .implement({
    fields: (t) => ({
      chatbot: t.expose('chatbot', { type: Chatbot }),
      tools: t.expose('tools', { type: [ChatbotPublicationTool] }),
      ownerShortname: t.exposeString('ownerShortname'),
      ownerEmail: t.exposeString('ownerEmail'),
      ownerPublishingEnabled: t.exposeBoolean('ownerPublishingEnabled'),
      disclaimerTitle: t.exposeString('disclaimerTitle', { nullable: true }),
      disclaimerIntroText: t.exposeString('disclaimerIntroText', {
        nullable: true,
      }),
    }),
  })
