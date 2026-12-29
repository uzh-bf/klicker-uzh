import * as DB from '@klicker-uzh/prisma/client'
import { Prisma, type PrismaClient } from '@klicker-uzh/prisma/client'
import type {
  ChatbotAuthoringRevision,
  ChatbotAuthoringRevisionProjection,
  ChatbotCustomModeConfigInput,
  ChatbotStandardModeConfigInput,
} from '@klicker-uzh/types'
import {
  CHAT_BASE_MODEL_ID,
  CHATBOT_CUSTOM_MODE_PERSONA_EXTENDED_MAX_LENGTH,
  CHATBOT_CUSTOM_MODE_PERSONA_MAX_LENGTH,
  getAvailableChatbotCustomModeKeys,
  getChatModelAutoPolicyIssues,
  getChatModelBasePolicyIssues,
  getEffectiveChatbotStandardModeFlags,
  isChatUsageClassEntitled,
  normalizeChatbotCustomModeConfig,
  normalizeChatbotStandardModeConfig,
  parseChatbotCustomModeConfigInput,
  parseChatbotStandardModeConfigForStorage,
  parseStoredChatbotStandardModeConfig,
  resolveSharedObjectPermission,
  sharedObjectUserPermissionWhere,
} from '@klicker-uzh/util'
import { GraphQLError } from 'graphql'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { z } from 'zod'
import type { Context, ContextWithUser } from '../lib/context.js'
import {
  isFeatureFlagEnabled,
  requireFeatureFlagAccess,
} from '../lib/featureFlags.js'
import {
  assertManageAiEnabled,
  isManageAiEnabled,
} from '../lib/manageAiFeatureGate.js'
import {
  type ChatbotCreditPolicy,
  DEFAULT_CHATBOT_CREDIT_POLICY,
  MAX_SIGNED_INT32,
  normalizeAndValidateCreditPolicy,
} from './chatbotCreditPolicy.js'
import {
  getKbMetricsMap,
  getKnowledgeBasesWithLivePermissions,
  type KbWithLivePermissions,
  resolveKnowledgeBasePermissionLevel,
} from './knowledge.js'

const chatModelSchema = z
  .object({
    id: z.string().min(1),
    deploymentId: z.string().min(1),
    name: z.string().min(1),
    description: z.string().default(''),
    fallback: z.boolean().default(false),
    supportsReasoning: z.boolean().default(false),
    usesResponsesApi: z.boolean().optional(),
    supportedReasoningEfforts: z.array(z.string().min(1)).optional(),
    maxOutputTokens: z.number().int().min(1).max(4096),
    apiVersion: z.string().min(1).optional(),
    // Explicit usage class (BASE/ADVANCED). Older external registry JSON that
    // omits the class is conservatively normalized to ADVANCED, never BASE.
    usageClass: z.enum(['BASE', 'ADVANCED']).default('ADVANCED'),
    cost: z.object({
      input: z.number().nonnegative(),
      output: z.number().nonnegative(),
    }),
  })
  .superRefine((model, ctx) => {
    if (
      model.supportsReasoning &&
      (!model.supportedReasoningEfforts ||
        model.supportedReasoningEfforts.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['supportedReasoningEfforts'],
        message: `Model "${model.id}" has supportsReasoning=true but no supportedReasoningEfforts configured.`,
      })
    }
  })
const chatModelRegistrySchema = z
  .array(chatModelSchema)
  .min(1)
  .superRefine((models, ctx) => {
    const seenIds = new Set<string>()

    for (const [index, model] of models.entries()) {
      if (seenIds.has(model.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, 'id'],
          message: `Duplicate model id "${model.id}"`,
        })
      }
      seenIds.add(model.id)
    }

    for (const issue of getChatModelBasePolicyIssues(models)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        ...issue,
      })
    }
    for (const issue of getChatModelAutoPolicyIssues(models)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        ...issue,
      })
    }
  })

type RawChatModelConfig = z.infer<typeof chatModelSchema>
type ChatModelCapability = Omit<
  RawChatModelConfig,
  'supportedReasoningEfforts' | 'usesResponsesApi'
> & {
  usesResponsesApi: boolean
  supportedReasoningEfforts: string[]
}
type ChatbotReasoningConfigEntry = {
  modelId: string
  efforts: string[]
}

/** Parses and normalizes a raw registry value through the backend consumer. */
export function parseChatModelRegistry(value: unknown): ChatModelCapability[] {
  return chatModelRegistrySchema
    .parse(value)
    .map((model) => normalizeChatModel(model))
}

const DEFAULT_CHAT_MODEL_REGISTRY_INPUT = [
  {
    id: 'auto',
    deploymentId: 'auto-router-v2',
    name: 'Auto Mode',
    description: 'Automatic model selection through the LiteLLM auto router',
    fallback: false,
    supportsReasoning: false,
    usesResponsesApi: true,
    supportedReasoningEfforts: [],
    maxOutputTokens: 4096,
    usageClass: 'ADVANCED',
    apiVersion: 'preview',
    cost: { input: 1.0, output: 5.0 },
  },
  {
    id: 'gpt-6-luna',
    deploymentId: 'gpt-6-luna',
    name: 'GPT-6 Luna',
    description: 'OpenAI reasoning model',
    fallback: true,
    supportsReasoning: true,
    usesResponsesApi: true,
    supportedReasoningEfforts: ['low', 'medium', 'high', 'xhigh'],
    maxOutputTokens: 4096,
    usageClass: 'BASE',
    apiVersion: 'preview',
    cost: { input: 0.1, output: 0.5 },
  },
  {
    id: 'gpt-6-sol',
    deploymentId: 'gpt-6-sol',
    name: 'GPT-6 Sol',
    description: 'OpenAI reasoning model',
    fallback: false,
    supportsReasoning: true,
    usesResponsesApi: true,
    supportedReasoningEfforts: ['low', 'medium', 'high'],
    maxOutputTokens: 4096,
    usageClass: 'ADVANCED',
    apiVersion: 'preview',
    cost: { input: 2.0, output: 10.0 },
  },
  {
    id: 'gpt-6.1-sol',
    deploymentId: 'gpt-6.1-sol',
    name: 'GPT-6.1 Sol',
    description: 'OpenAI reasoning model',
    fallback: false,
    supportsReasoning: true,
    usesResponsesApi: true,
    supportedReasoningEfforts: ['low', 'medium', 'high'],
    maxOutputTokens: 4096,
    usageClass: 'ADVANCED',
    apiVersion: 'preview',
    cost: { input: 2.0, output: 10.0 },
  },
  {
    id: 'gpt-5.4',
    deploymentId: 'gpt-5.4',
    name: 'GPT-5.4',
    description: 'OpenAI frontier reasoning model',
    fallback: false,
    supportsReasoning: true,
    usesResponsesApi: true,
    supportedReasoningEfforts: ['none', 'low', 'medium', 'high', 'xhigh'],
    maxOutputTokens: 4096,
    apiVersion: 'preview',
    cost: { input: 2.5, output: 15.0 },
  },
  {
    id: 'gpt-4.1',
    deploymentId: 'gpt-4.1',
    name: 'GPT-4.1',
    description: 'OpenAI model',
    fallback: false,
    supportsReasoning: false,
    usesResponsesApi: false,
    supportedReasoningEfforts: [],
    maxOutputTokens: 4096,
    usageClass: 'ADVANCED',
    apiVersion: 'preview',
    cost: { input: 2.0, output: 8.0 },
  },
]

export const DEFAULT_CHAT_MODEL_REGISTRY: ChatModelCapability[] =
  parseChatModelRegistry(DEFAULT_CHAT_MODEL_REGISTRY_INPUT)

let cachedChatModelRegistry: ChatModelCapability[] | null = null

function dedupeStrings(values: readonly string[]) {
  return Array.from(new Set(values))
}

const CHATBOT_DISCLAIMER_TITLE_MAX_LENGTH = 160
const CHATBOT_DISCLAIMER_INTRO_MAX_LENGTH = 10_000
const BASIC_DISCLAIMER_MARKDOWN_NODES = new Set([
  'root',
  'paragraph',
  'text',
  'strong',
  'emphasis',
  'list',
  'listItem',
  'break',
])
const disclaimerMarkdownParser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)

function chatbotError(message: string, code: string) {
  return new GraphQLError(message, { extensions: { code } })
}

function normalizeDisclaimerText(value: string) {
  return value.replace(/\r\n?/g, '\n').trim()
}

function validateDisclaimerContent(title: string, introText: string) {
  if (title.length < 1 || title.length > CHATBOT_DISCLAIMER_TITLE_MAX_LENGTH) {
    throw chatbotError(
      'Disclaimer title must be between 1 and 160 characters long',
      'BAD_USER_INPUT'
    )
  }
  if (
    introText.length < 1 ||
    introText.length > CHATBOT_DISCLAIMER_INTRO_MAX_LENGTH
  ) {
    throw chatbotError(
      'Disclaimer introduction must be between 1 and 10000 characters long',
      'BAD_USER_INPUT'
    )
  }

  const nodes = [
    disclaimerMarkdownParser.parse(introText) as {
      type: string
      checked?: boolean | null
      children?: unknown[]
    },
  ]
  while (nodes.length > 0) {
    const node = nodes.pop()
    if (!node) continue

    if (
      !BASIC_DISCLAIMER_MARKDOWN_NODES.has(node.type) ||
      (node.type === 'listItem' &&
        node.checked !== null &&
        node.checked !== undefined)
    ) {
      throw chatbotError(
        'Disclaimer introduction contains unsupported Markdown',
        'BAD_USER_INPUT'
      )
    }

    for (const child of node.children ?? []) {
      if (typeof child === 'object' && child !== null && 'type' in child) {
        nodes.push(
          child as {
            type: string
            checked?: boolean | null
            children?: unknown[]
          }
        )
      }
    }
  }
}

function normalizeChatModel(model: RawChatModelConfig): ChatModelCapability {
  const usesResponsesApi = model.usesResponsesApi ?? model.supportsReasoning

  if (!model.supportsReasoning) {
    return { ...model, usesResponsesApi, supportedReasoningEfforts: [] }
  }
  return {
    ...model,
    usesResponsesApi,
    supportedReasoningEfforts: dedupeStrings(
      model.supportedReasoningEfforts ?? []
    ),
  }
}

export function getChatModelRegistry(): ChatModelCapability[] {
  if (cachedChatModelRegistry) return cachedChatModelRegistry

  const rawRegistry = process.env.CHAT_MODEL_REGISTRY_JSON
  if (!rawRegistry) {
    cachedChatModelRegistry = DEFAULT_CHAT_MODEL_REGISTRY
    return cachedChatModelRegistry
  }

  cachedChatModelRegistry = parseChatModelRegistry(JSON.parse(rawRegistry))
  return cachedChatModelRegistry
}

function parseAllowedReasoningEffortsByModel(
  rawConfig: unknown
): ChatbotReasoningConfigEntry[] {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    return []
  }

  const entries: ChatbotReasoningConfigEntry[] = []
  const activeModelIds = new Set(
    getChatModelRegistry().map((model) => model.id)
  )
  for (const [modelId, rawEfforts] of Object.entries(
    rawConfig as Record<string, unknown>
  )) {
    if (!activeModelIds.has(modelId)) continue
    if (!Array.isArray(rawEfforts)) continue
    const validEfforts = rawEfforts.filter(
      (effort): effort is string =>
        typeof effort === 'string' && effort.length > 0
    )
    const dedupedEfforts = dedupeStrings(validEfforts)
    if (dedupedEfforts.length === 0) continue

    entries.push({
      modelId,
      efforts: dedupedEfforts,
    })
  }

  return entries.sort((a, b) => a.modelId.localeCompare(b.modelId))
}

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) {
    return null
  }
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isNaN(parsed) ? null : parsed
  }
  if (typeof (value as { toNumber?: () => number }).toNumber === 'function') {
    return (value as { toNumber: () => number }).toNumber()
  }
  const parsed = Number(value)
  return Number.isNaN(parsed) ? null : parsed
}

export async function getManageChatModelRegistry(ctx: ContextWithUser) {
  await requireFeatureFlagAccess(ctx, 'ai-beta')
  return getChatModelRegistry()
}

export async function getParticipantCourseChatbots(
  { courseId }: { courseId: string },
  ctx: Context
) {
  // the course overview page is publicly accessible, so anonymous visitors and
  // logged-in lecturers must receive an empty list instead of an auth error
  if (!ctx.user?.sub || ctx.user.role !== DB.UserRole.PARTICIPANT) {
    return []
  }

  const participation = await ctx.prisma.participation.findUnique({
    select: { id: true },
    where: {
      courseId_participantId: {
        courseId,
        participantId: ctx.user.sub,
      },
    },
  })

  if (!participation) {
    return []
  }

  const chatbots = await ctx.prisma.chatbot.findMany({
    orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      description: true,
      avatar: true,
    },
    // Participants only see PUBLISHED bots; drafts and in-review bots stay hidden
    // in the course overview (F2, mirrors the chat-app access gate).
    where: {
      courseId,
      course: { deletionRequestedAt: null },
      status: DB.ChatbotStatus.PUBLISHED,
    },
  })

  return chatbots.map(({ id, name, description, avatar }) => ({
    id,
    name,
    description,
    avatar,
  }))
}

// Owner-facing column projection shared by every service that returns the
// full (lecturer) Chatbot shape. Keeping it in one place ensures newly added
// owner fields (e.g. lifecycle status) are selected everywhere IChatbot is
// returned, so the GraphQL type never sees a missing non-nullable field.
const chatbotOwnerSelect = {
  id: true,
  ownerId: true,
  name: true,
  description: true,
  avatar: true,
  systemPrompts: true,
  standardModeConfig: true,
  customModeConfig: true,
  draftConfig: true,
  modelSelection: true,
  allowedModelIds: true,
  allowedReasoningEffortsByModel: true,
  answerPreferencesEnabled: true,
  interactiveExplanationsEnabled: true,
  knowledgeGraphVisible: true,
  knowledgeGraphRetrievalEnabled: true,
  creditInitialCredits: true,
  creditResetPeriod: true,
  creditResetAmount: true,
  creditMaxCredits: true,
  status: true,
  publicationUseCase: true,
  expectedStudentCount: true,
  reviewComment: true,
  publishedAt: true,
  disclaimerId: true,
  revisionStatus: true,
  revisionVersion: true,
  creditResetPeriodChangedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ChatbotSelect

const KB_READ_PERMISSION_LEVELS: DB.PermissionLevel[] = [
  DB.PermissionLevel.READ,
  DB.PermissionLevel.WRITE,
  DB.PermissionLevel.ADMIN,
  DB.PermissionLevel.OWNER,
]
const KB_WRITE_PERMISSION_LEVELS: DB.PermissionLevel[] = [
  DB.PermissionLevel.WRITE,
  DB.PermissionLevel.ADMIN,
  DB.PermissionLevel.OWNER,
]

function canReadKb(kb: KbWithLivePermissions, userId: string) {
  const permissionLevel = resolveKnowledgeBasePermissionLevel(kb, userId)
  return (
    permissionLevel !== null &&
    KB_READ_PERMISSION_LEVELS.includes(permissionLevel)
  )
}

function canEditKb(kb: KbWithLivePermissions, userId: string) {
  const permissionLevel = resolveKnowledgeBasePermissionLevel(kb, userId)
  return (
    permissionLevel !== null &&
    KB_WRITE_PERMISSION_LEVELS.includes(permissionLevel)
  )
}

type ChatbotWithOwnerCourse = {
  id: string
  ownerId: string
  directPermissions?: {
    id: number
    permissionLevel: DB.PermissionLevel
  }[]
  name: string
  description: string | null
  avatar: string | null
  systemPrompts: unknown
  standardModeConfig: unknown
  customModeConfig: unknown
  modelSelection: boolean
  allowedModelIds: string[]
  allowedReasoningEffortsByModel: unknown
  answerPreferencesEnabled: boolean
  interactiveExplanationsEnabled: boolean
  knowledgeGraphVisible: boolean
  knowledgeGraphRetrievalEnabled: boolean
  creditInitialCredits: number
  creditResetPeriod: DB.CreditResetPeriod
  creditResetAmount: number
  creditMaxCredits: number
  status: DB.ChatbotStatus
  publicationUseCase: string | null
  expectedStudentCount: number | null
  reviewComment: string | null
  publishedAt: Date | null
  draftConfig: unknown
  revisionStatus: DB.ChatbotStatus | null
  revisionVersion: number
  disclaimerId: string | null
  creditResetPeriodChangedAt: Date | null
  course: { id: string; name: string } | null
}

function getChatbotPermissionLevel(
  chatbot: Pick<ChatbotWithOwnerCourse, 'ownerId' | 'directPermissions'>,
  viewerId?: string
) {
  if (!viewerId) return null
  return (
    resolveSharedObjectPermission({
      ownerId: chatbot.ownerId,
      userId: viewerId,
      directPermissions: chatbot.directPermissions ?? [],
    })?.permissionLevel ?? null
  )
}

function getChatbotPermissionFlags(permissionLevel: DB.PermissionLevel | null) {
  return {
    permissionLevel,
    isOwner: permissionLevel === DB.PermissionLevel.OWNER,
    isManager:
      permissionLevel === DB.PermissionLevel.ADMIN ||
      permissionLevel === DB.PermissionLevel.OWNER,
    isEditor:
      permissionLevel === DB.PermissionLevel.WRITE ||
      permissionLevel === DB.PermissionLevel.ADMIN ||
      permissionLevel === DB.PermissionLevel.OWNER,
    isShared:
      permissionLevel !== null && permissionLevel !== DB.PermissionLevel.OWNER,
  }
}

function resolveLegacyFixedModelId(allowedModelIds: readonly string[]) {
  const registry = getChatModelRegistry()
  const activeModelIds = new Set(registry.map((model) => model.id))
  const normalized = dedupeStrings(allowedModelIds).filter((modelId) =>
    activeModelIds.has(modelId)
  )
  const candidates =
    normalized.length > 0
      ? registry.filter((model) => normalized.includes(model.id))
      : allowedModelIds.length === 0
        ? registry
        : registry.filter((model) => model.id === CHAT_BASE_MODEL_ID)

  const configuredPrimary = process.env.CHAT_PRIMARY_MODEL_ID
  const defaultPrimary = candidates.find((model) => !model.fallback)
  return (
    candidates.find((model) => model.id === configuredPrimary)?.id ??
    defaultPrimary?.id ??
    candidates[0]?.id ??
    CHAT_BASE_MODEL_ID
  )
}

function normalizeAllowedModelIds(
  allowedModelIds: string[],
  modelSelection: boolean,
  resolveLegacyFixedPolicy: boolean
) {
  if (!modelSelection && resolveLegacyFixedPolicy) {
    return [resolveLegacyFixedModelId(allowedModelIds)]
  }

  const activeModelIds = new Set(
    getChatModelRegistry().map((model) => model.id)
  )
  const normalized = dedupeStrings(allowedModelIds).filter((modelId) =>
    activeModelIds.has(modelId)
  )

  if (normalized.length > 0 || allowedModelIds.length === 0) {
    return normalized
  }

  // Keep a chatbot with an allow-list made entirely of retired or unknown
  // models on the narrowest current model instead of silently widening it to
  // every active model.
  return [CHAT_BASE_MODEL_ID]
}

function shapeChatbotResponse<T extends ChatbotWithOwnerCourse>(
  chatbot: T,
  options: {
    resolveLegacyFixedPolicy?: boolean
    viewerId?: string
    permissionLevel?: DB.PermissionLevel
    ownerShortname?: string
    numSharedUsers?: number
  } = {}
) {
  const {
    systemPrompts,
    draftConfig: _draftConfig,
    directPermissions: _directPermissions,
    ...chatbotWithoutSystemPrompts
  } = chatbot
  const resolveLegacyFixedPolicy = options.resolveLegacyFixedPolicy ?? true
  const permissionLevel =
    options.permissionLevel ??
    getChatbotPermissionLevel(chatbot, options.viewerId)
  const authoringRevision = projectAuthoringRevision(chatbot)
  // A grant covers setup. The owner's submission and the reviewer's
  // feedback stay private on both the live record and the saved draft.
  const hiddenReviewFields =
    options.viewerId !== undefined && options.viewerId !== chatbot.ownerId
      ? {
          publicationUseCase: null,
          expectedStudentCount: null,
          reviewComment: null,
        }
      : {}

  return {
    ...chatbotWithoutSystemPrompts,
    ...hiddenReviewFields,
    ...getChatbotPermissionFlags(permissionLevel),
    ownerShortname: options.ownerShortname,
    numSharedUsers: options.numSharedUsers,
    standardModeConfig: normalizeChatbotStandardModeConfig(
      chatbot.standardModeConfig,
      systemPrompts
    ),
    customModeConfig: normalizeChatbotCustomModeConfig(
      chatbot.customModeConfig
    ),
    allowedModelIds: normalizeAllowedModelIds(
      chatbot.allowedModelIds,
      chatbot.modelSelection,
      resolveLegacyFixedPolicy
    ),
    allowedReasoningEffortsByModel: parseAllowedReasoningEffortsByModel(
      chatbot.allowedReasoningEffortsByModel
    ),
    authoringRevision: authoringRevision
      ? { ...authoringRevision, ...hiddenReviewFields }
      : null,
    revisionStatus: chatbot.revisionStatus ?? null,
    revisionVersion: chatbot.revisionVersion ?? 0,
    courses: chatbot.course ? [chatbot.course] : [],
  }
}

type ChatbotDisclaimerRevisionSource = {
  id: string
  name: string
  description: string | null
  title: string
  introText: string | null
  mediaUrl: string | null
  mediaType: string | null
}

type ChatbotRevisionRecord = ChatbotWithOwnerCourse & {
  ownerId: string
  disclaimer: ChatbotDisclaimerRevisionSource | null
  owner: { aiFeaturesEnabled: boolean; shortname: string }
}

const chatbotRevisionSelect = {
  ...chatbotOwnerSelect,
  ownerId: true,
  course: { select: { id: true, name: true } },
  disclaimer: {
    select: {
      id: true,
      name: true,
      description: true,
      title: true,
      introText: true,
      mediaUrl: true,
      mediaType: true,
    },
  },
  owner: { select: { aiFeaturesEnabled: true, shortname: true } },
} satisfies Prisma.ChatbotSelect

type RevisionPrismaClient = PrismaClient | Prisma.TransactionClient

const REVISION_CONFLICT_MESSAGE = 'Chatbot revision changed since it was loaded'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cloneJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((entry) => cloneJson(entry))
  if (!isRecord(value)) return value

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .map(([key, entry]) => [key, cloneJson(entry)])
  )
}

type ChatbotRevisionLiveFlags = Pick<
  DB.Chatbot,
  | 'answerPreferencesEnabled'
  | 'interactiveExplanationsEnabled'
  | 'knowledgeGraphVisible'
  | 'knowledgeGraphRetrievalEnabled'
>

// Live columns are the fallback for revisions saved before these fields existed.
function parseStoredRevision(
  value: unknown,
  live: ChatbotRevisionLiveFlags
): ChatbotAuthoringRevision | null {
  if (!isRecord(value)) return null

  if (typeof value.name !== 'string') return null
  if (value.description !== null && typeof value.description !== 'string') {
    return null
  }
  if (value.avatar !== null && typeof value.avatar !== 'string') return null
  if (
    value.standardModeConfig !== null &&
    value.standardModeConfig !== undefined &&
    !isRecord(value.standardModeConfig)
  ) {
    return null
  }
  if (typeof value.modelSelection !== 'boolean') return null
  if (
    !Array.isArray(value.allowedModelIds) ||
    value.allowedModelIds.some((modelId) => typeof modelId !== 'string')
  ) {
    return null
  }

  let allowedReasoningEffortsByModel: Record<string, string[]> | null = null
  if (
    value.allowedReasoningEffortsByModel !== null &&
    value.allowedReasoningEffortsByModel !== undefined
  ) {
    if (!isRecord(value.allowedReasoningEffortsByModel)) return null
    const entries = Object.entries(value.allowedReasoningEffortsByModel)
    if (
      entries.some(
        ([, efforts]) =>
          !Array.isArray(efforts) ||
          efforts.some((effort) => typeof effort !== 'string')
      )
    ) {
      return null
    }
    allowedReasoningEffortsByModel = Object.fromEntries(
      entries.map(([modelId, efforts]) => [modelId, [...(efforts as string[])]])
    )
  }

  const creditValues = [
    value.creditInitialCredits,
    value.creditResetAmount,
    value.creditMaxCredits,
  ]
  if (
    creditValues.some(
      (credit) => typeof credit !== 'number' || !Number.isInteger(credit)
    )
  ) {
    return null
  }
  if (
    typeof value.creditResetPeriod !== 'string' ||
    !Object.values(DB.CreditResetPeriod).includes(
      value.creditResetPeriod as DB.CreditResetPeriod
    )
  ) {
    return null
  }

  const nullableStringFields = [
    value.disclaimerTitle,
    value.disclaimerIntroText,
    value.publicationUseCase,
  ]
  if (
    nullableStringFields.some(
      (field) => field !== null && typeof field !== 'string'
    )
  ) {
    return null
  }
  if (
    value.expectedStudentCount !== null &&
    value.expectedStudentCount !== undefined &&
    (typeof value.expectedStudentCount !== 'number' ||
      !Number.isInteger(value.expectedStudentCount))
  ) {
    return null
  }
  if (
    value.disclaimerId !== null &&
    value.disclaimerId !== undefined &&
    typeof value.disclaimerId !== 'string'
  ) {
    return null
  }

  // A missing flag inherits the live value; a non-boolean is rejected.
  if (
    value.knowledgeGraphVisible !== undefined &&
    typeof value.knowledgeGraphVisible !== 'boolean'
  ) {
    return null
  }
  if (
    value.answerPreferencesEnabled !== undefined &&
    typeof value.answerPreferencesEnabled !== 'boolean'
  ) {
    return null
  }
  if (
    value.interactiveExplanationsEnabled !== undefined &&
    typeof value.interactiveExplanationsEnabled !== 'boolean'
  ) {
    return null
  }
  if (
    value.knowledgeGraphRetrievalEnabled !== undefined &&
    typeof value.knowledgeGraphRetrievalEnabled !== 'boolean'
  ) {
    return null
  }

  return {
    name: value.name,
    description: value.description,
    avatar: value.avatar,
    standardModeConfig:
      value.standardModeConfig === null ||
      value.standardModeConfig === undefined
        ? null
        : (cloneJson(
            value.standardModeConfig
          ) as ChatbotAuthoringRevision['standardModeConfig']),
    // Read-tolerant: a malformed stored value normalizes to no custom modes
    // instead of invalidating the whole revision.
    customModeConfig: normalizeChatbotCustomModeConfig(value.customModeConfig),
    modelSelection: value.modelSelection,
    allowedModelIds: [...value.allowedModelIds] as string[],
    allowedReasoningEffortsByModel,
    answerPreferencesEnabled:
      value.answerPreferencesEnabled === undefined
        ? live.answerPreferencesEnabled
        : value.answerPreferencesEnabled,
    interactiveExplanationsEnabled:
      value.interactiveExplanationsEnabled === undefined
        ? live.interactiveExplanationsEnabled
        : value.interactiveExplanationsEnabled,
    creditInitialCredits: value.creditInitialCredits as number,
    creditResetPeriod: value.creditResetPeriod as DB.CreditResetPeriod,
    creditResetAmount: value.creditResetAmount as number,
    creditMaxCredits: value.creditMaxCredits as number,
    disclaimerTitle: value.disclaimerTitle as string | null,
    disclaimerIntroText: value.disclaimerIntroText as string | null,
    publicationUseCase: value.publicationUseCase as string | null,
    expectedStudentCount:
      value.expectedStudentCount === undefined
        ? null
        : (value.expectedStudentCount as number | null),
    disclaimerId:
      value.disclaimerId === undefined
        ? null
        : (value.disclaimerId as string | null),
    knowledgeGraphVisible:
      value.knowledgeGraphVisible === undefined
        ? live.knowledgeGraphVisible
        : value.knowledgeGraphVisible,
    knowledgeGraphRetrievalEnabled:
      value.knowledgeGraphRetrievalEnabled === undefined
        ? live.knowledgeGraphRetrievalEnabled
        : value.knowledgeGraphRetrievalEnabled,
  }
}

function buildRevisionFromLive(
  chatbot: ChatbotRevisionRecord
): ChatbotAuthoringRevision {
  return {
    name: chatbot.name,
    description: chatbot.description,
    avatar: chatbot.avatar,
    // Keep the persisted representation intact. The owner projection applies
    // the legacy display fallback without rewriting the live configuration.
    standardModeConfig: cloneJson(
      chatbot.standardModeConfig
    ) as ChatbotAuthoringRevision['standardModeConfig'],
    customModeConfig: normalizeChatbotCustomModeConfig(
      chatbot.customModeConfig
    ),
    modelSelection: chatbot.modelSelection,
    allowedModelIds: [...chatbot.allowedModelIds],
    allowedReasoningEffortsByModel: cloneJson(
      chatbot.allowedReasoningEffortsByModel
    ) as ChatbotAuthoringRevision['allowedReasoningEffortsByModel'],
    answerPreferencesEnabled: chatbot.answerPreferencesEnabled,
    interactiveExplanationsEnabled: chatbot.interactiveExplanationsEnabled,
    creditInitialCredits: chatbot.creditInitialCredits,
    creditResetPeriod: chatbot.creditResetPeriod,
    creditResetAmount: chatbot.creditResetAmount,
    creditMaxCredits: chatbot.creditMaxCredits,
    disclaimerTitle: chatbot.disclaimer?.title ?? null,
    disclaimerIntroText: chatbot.disclaimer?.introText ?? null,
    publicationUseCase: chatbot.publicationUseCase,
    expectedStudentCount: chatbot.expectedStudentCount,
    disclaimerId: chatbot.disclaimer?.id ?? chatbot.disclaimerId,
    knowledgeGraphVisible: chatbot.knowledgeGraphVisible,
    knowledgeGraphRetrievalEnabled: chatbot.knowledgeGraphRetrievalEnabled,
  }
}

function revisionProjection(
  chatbot: ChatbotWithOwnerCourse,
  revision: ChatbotAuthoringRevision,
  status: DB.ChatbotStatus,
  version: number,
  reviewComment: string | null
): ChatbotAuthoringRevisionProjection {
  const { disclaimerId: _disclaimerId, ...safeRevision } = revision
  const reasoningEntries = parseAllowedReasoningEffortsByModel(
    revision.allowedReasoningEffortsByModel
  )

  return {
    ...safeRevision,
    standardModeConfig: normalizeChatbotStandardModeConfig(
      revision.standardModeConfig,
      chatbot.systemPrompts
    ),
    customModeConfig: normalizeChatbotCustomModeConfig(
      revision.customModeConfig
    ),
    allowedReasoningEffortsByModel:
      reasoningEntries.length > 0
        ? Object.fromEntries(
            reasoningEntries.map(({ modelId, efforts }) => [modelId, efforts])
          )
        : null,
    version,
    status,
    reviewComment,
    chatbotId: chatbot.id,
  }
}

function projectAuthoringRevision(
  chatbot: ChatbotWithOwnerCourse
): ChatbotAuthoringRevisionProjection | null {
  if (chatbot.draftConfig === null || chatbot.draftConfig === undefined) {
    return null
  }
  const revision = parseStoredRevision(chatbot.draftConfig, chatbot)
  if (!revision) return null

  return revisionProjection(
    chatbot,
    revision,
    chatbot.revisionStatus ?? DB.ChatbotStatus.DRAFT,
    chatbot.revisionVersion ?? 0,
    chatbot.reviewComment ?? null
  )
}

async function readChatbotRevision(
  prisma: RevisionPrismaClient,
  chatbotId: string,
  viewerId?: string
): Promise<ChatbotRevisionRecord | null> {
  return (await prisma.chatbot.findFirst({
    where: viewerId
      ? {
          id: chatbotId,
          OR: [
            { ownerId: viewerId },
            {
              directPermissions: {
                some: sharedObjectUserPermissionWhere(viewerId),
              },
            },
          ],
        }
      : { id: chatbotId },
    select: viewerId
      ? {
          ...chatbotRevisionSelect,
          directPermissions: {
            where: sharedObjectUserPermissionWhere(viewerId),
            select: { id: true, permissionLevel: true },
          },
        }
      : chatbotRevisionSelect,
  })) as ChatbotRevisionRecord | null
}

async function lockChatbotRevision(
  prisma: Prisma.TransactionClient,
  chatbotId: string
) {
  await prisma.$queryRaw<{ id: string }[]>(
    Prisma.sql`SELECT "id" FROM "public"."Chatbot" WHERE "id" = ${chatbotId}::uuid FOR UPDATE`
  )
}

function assertExpectedRevisionVersion(
  currentVersion: number,
  expectedRevisionVersion: number | null | undefined
) {
  if (
    typeof expectedRevisionVersion !== 'number' ||
    !Number.isInteger(expectedRevisionVersion) ||
    expectedRevisionVersion < 0 ||
    currentVersion !== expectedRevisionVersion
  ) {
    throw chatbotError(REVISION_CONFLICT_MESSAGE, 'CHATBOT_EDIT_CONFLICT')
  }
}

function assertRevisionEditable(chatbot: ChatbotRevisionRecord) {
  if (
    chatbot.status === DB.ChatbotStatus.PAUSED ||
    chatbot.status === DB.ChatbotStatus.PENDING_APPROVAL ||
    chatbot.revisionStatus === DB.ChatbotStatus.PAUSED ||
    chatbot.revisionStatus === DB.ChatbotStatus.PENDING_APPROVAL
  ) {
    throw chatbotError(
      'Chatbot revision is not editable in its current status',
      'CHATBOT_NOT_EDITABLE'
    )
  }
  if (
    ![
      DB.ChatbotStatus.DRAFT,
      DB.ChatbotStatus.REJECTED,
      DB.ChatbotStatus.PUBLISHED,
    ].includes(chatbot.status)
  ) {
    throw chatbotError(
      'Chatbot revision is not editable in its current status',
      'CHATBOT_NOT_EDITABLE'
    )
  }
}

function assertChatbotOwner(chatbot: ChatbotRevisionRecord, viewerId: string) {
  if (
    getChatbotPermissionLevel(chatbot, viewerId) !== DB.PermissionLevel.OWNER
  ) {
    throw chatbotError(
      'Only the chatbot owner can change publication or lifecycle state',
      'CHATBOT_OWNER_REQUIRED'
    )
  }
}

function assertChatbotEditor(chatbot: ChatbotRevisionRecord, viewerId: string) {
  const permissionLevel = getChatbotPermissionLevel(chatbot, viewerId)
  if (
    permissionLevel !== DB.PermissionLevel.WRITE &&
    permissionLevel !== DB.PermissionLevel.ADMIN &&
    permissionLevel !== DB.PermissionLevel.OWNER
  ) {
    throw chatbotError('Write access to the chatbot is required', 'FORBIDDEN')
  }
  return permissionLevel
}

function isLegacyPendingRevision(chatbot: ChatbotRevisionRecord) {
  return (
    chatbot.status === DB.ChatbotStatus.PENDING_APPROVAL &&
    chatbot.revisionStatus === null &&
    chatbot.revisionVersion === 0 &&
    chatbot.draftConfig === null
  )
}

function getRevisionSnapshot(chatbot: ChatbotRevisionRecord) {
  const snapshot =
    chatbot.draftConfig === null || chatbot.draftConfig === undefined
      ? buildRevisionFromLive(chatbot)
      : parseStoredRevision(chatbot.draftConfig, chatbot)
  if (!snapshot) {
    throw chatbotError(
      'Saved chatbot revision is invalid and must be edited again',
      'BAD_USER_INPUT'
    )
  }
  return snapshot
}

function revisionInput(revision: ChatbotAuthoringRevision) {
  return cloneJson(revision) as ChatbotAuthoringRevision
}

function revisionSaveStatus(chatbot: ChatbotRevisionRecord) {
  return chatbot.revisionStatus === DB.ChatbotStatus.REJECTED
    ? DB.ChatbotStatus.REJECTED
    : DB.ChatbotStatus.DRAFT
}

function revisionLiveData(
  revision: ChatbotAuthoringRevision
): Prisma.ChatbotUncheckedUpdateInput {
  return {
    name: revision.name,
    description: revision.description,
    avatar: revision.avatar,
    standardModeConfig:
      revision.standardModeConfig === null
        ? Prisma.JsonNull
        : (revision.standardModeConfig as PrismaJson.PrismaChatbotStandardModeConfig),
    customModeConfig:
      revision.customModeConfig === null
        ? Prisma.JsonNull
        : (revision.customModeConfig as PrismaJson.PrismaChatbotCustomModeConfig),
    modelSelection: revision.modelSelection,
    allowedModelIds: revision.allowedModelIds,
    allowedReasoningEffortsByModel:
      revision.allowedReasoningEffortsByModel === null
        ? Prisma.JsonNull
        : (revision.allowedReasoningEffortsByModel as Prisma.InputJsonValue),
    answerPreferencesEnabled: revision.answerPreferencesEnabled,
    interactiveExplanationsEnabled: revision.interactiveExplanationsEnabled,
    knowledgeGraphVisible: revision.knowledgeGraphVisible,
    knowledgeGraphRetrievalEnabled: revision.knowledgeGraphRetrievalEnabled,
    creditInitialCredits: revision.creditInitialCredits,
    creditResetPeriod: revision.creditResetPeriod,
    creditResetAmount: revision.creditResetAmount,
    creditMaxCredits: revision.creditMaxCredits,
    publicationUseCase: revision.publicationUseCase,
    expectedStudentCount: revision.expectedStudentCount,
    disclaimerId: revision.disclaimerId,
  }
}

async function saveRevisionSnapshot(
  tx: Prisma.TransactionClient,
  chatbot: ChatbotRevisionRecord,
  revision: ChatbotAuthoringRevision,
  status: DB.ChatbotStatus = revisionSaveStatus(chatbot),
  reviewComment: string | null | undefined = undefined,
  liveStatus: DB.ChatbotStatus | undefined = undefined,
  viewerId?: string
) {
  await tx.chatbot.update({
    where: { id: chatbot.id },
    data: {
      ...(chatbot.status !== DB.ChatbotStatus.PUBLISHED
        ? revisionLiveData(revision)
        : {}),
      draftConfig: revisionInput(revision),
      revisionStatus: status,
      revisionVersion: { increment: 1 },
      ...(liveStatus === undefined ? {} : { status: liveStatus }),
      ...(reviewComment === undefined ? {} : { reviewComment }),
    },
  })

  const updated = await readChatbotRevision(tx, chatbot.id, viewerId)
  if (!updated) return null
  return shapeChatbotResponse(updated, { viewerId })
}

function normalizeRevisionReasoningMap(
  revision: ChatbotAuthoringRevision
): Record<string, string[]> | null {
  if (revision.allowedReasoningEffortsByModel === null) return null
  return Object.fromEntries(
    Object.entries(revision.allowedReasoningEffortsByModel).map(
      ([modelId, efforts]) => [modelId, dedupeStrings(efforts)]
    )
  )
}

function validateRevisionModelConfig(revision: ChatbotAuthoringRevision) {
  const modelRegistry = getChatModelRegistry()
  const modelById = new Map(modelRegistry.map((model) => [model.id, model]))
  const unknownAllowedModelIds = dedupeStrings(revision.allowedModelIds).filter(
    (modelId) => !modelById.has(modelId)
  )
  if (unknownAllowedModelIds.length > 0) {
    throw chatbotError(
      `Unknown model id(s): ${unknownAllowedModelIds.join(', ')}`,
      'BAD_USER_INPUT'
    )
  }

  for (const [modelId, efforts] of Object.entries(
    revision.allowedReasoningEffortsByModel ?? {}
  )) {
    const model = modelById.get(modelId)
    if (!model) {
      throw chatbotError(
        `Unknown model id in reasoning config: ${modelId}`,
        'BAD_USER_INPUT'
      )
    }
    if (!model.supportsReasoning) {
      throw chatbotError(
        `Model ${modelId} does not support configurable reasoning efforts`,
        'BAD_USER_INPUT'
      )
    }
    const unsupportedEfforts = dedupeStrings(efforts).filter(
      (effort) => !model.supportedReasoningEfforts.includes(effort)
    )
    if (unsupportedEfforts.length > 0) {
      throw chatbotError(
        `Unsupported reasoning effort(s) for ${modelId}: ${unsupportedEfforts.join(', ')}`,
        'BAD_USER_INPUT'
      )
    }
    if (dedupeStrings(efforts).length === 0) {
      throw chatbotError(
        `At least one reasoning effort must be configured for model: ${modelId}`,
        'BAD_USER_INPUT'
      )
    }
  }
}

function validateCompleteRevision(
  revision: ChatbotAuthoringRevision,
  requirePublicationFields: boolean,
  systemPrompts: unknown
) {
  if (revision.name.trim().length === 0) {
    throw chatbotError('Chatbot name must not be empty', 'BAD_USER_INPUT')
  }

  if (revision.standardModeConfig !== null) {
    try {
      parseStoredChatbotStandardModeConfig(
        revision.standardModeConfig,
        systemPrompts
      )
    } catch (error) {
      throw chatbotError(
        error instanceof Error
          ? error.message
          : 'Invalid standard mode configuration',
        'BAD_USER_INPUT'
      )
    }
  }

  if (revision.customModeConfig !== null) {
    try {
      // The stored keys are the identity the runtime matches; passing the
      // config as its own existing set preserves them through validation.
      parseChatbotCustomModeConfigInput(
        revision.customModeConfig,
        revision.customModeConfig
      )
    } catch (error) {
      throw chatbotError(
        error instanceof Error
          ? error.message
          : 'Invalid custom mode configuration',
        'BAD_USER_INPUT'
      )
    }
  }

  validateRevisionModelConfig(revision)
  const normalizedPolicy = normalizeAndValidateCreditPolicy({
    creditInitialCredits: revision.creditInitialCredits,
    creditResetPeriod: revision.creditResetPeriod,
    creditResetAmount: revision.creditResetAmount,
    creditMaxCredits: revision.creditMaxCredits,
  })

  const normalizedRevision = {
    ...revision,
    ...normalizedPolicy,
    allowedReasoningEffortsByModel: normalizeRevisionReasoningMap(revision),
  }

  if (requirePublicationFields) {
    const standardFlags = getEffectiveChatbotStandardModeFlags(
      revision.standardModeConfig,
      systemPrompts
    )
    const hasStandardMode = Object.values(standardFlags).some(Boolean)
    const customModeKeys = getAvailableChatbotCustomModeKeys(
      revision.customModeConfig,
      systemPrompts
    )
    if (!hasStandardMode && customModeKeys.length === 0) {
      throw chatbotError(
        'Enable at least one chat mode before publication',
        'CHATBOT_MODE_REQUIRED'
      )
    }

    const useCase = normalizedRevision.publicationUseCase
    if (
      typeof useCase !== 'string' ||
      useCase.trim().length < 1 ||
      useCase.trim().length > 2000
    ) {
      throw chatbotError(
        'useCase must be between 1 and 2000 characters long',
        'BAD_USER_INPUT'
      )
    }
    if (
      typeof normalizedRevision.expectedStudentCount !== 'number' ||
      !Number.isInteger(normalizedRevision.expectedStudentCount) ||
      normalizedRevision.expectedStudentCount < 1 ||
      normalizedRevision.expectedStudentCount > MAX_SIGNED_INT32
    ) {
      throw chatbotError(
        'expectedStudentCount must be a positive signed 32-bit integer',
        'BAD_USER_INPUT'
      )
    }

    if (
      !normalizedRevision.disclaimerId ||
      typeof normalizedRevision.disclaimerTitle !== 'string' ||
      typeof normalizedRevision.disclaimerIntroText !== 'string'
    ) {
      throw chatbotError(
        'A complete disclaimer is required before publication',
        'CHATBOT_DISCLAIMER_REQUIRED'
      )
    }
    try {
      validateDisclaimerContent(
        normalizeDisclaimerText(normalizedRevision.disclaimerTitle),
        normalizeDisclaimerText(normalizedRevision.disclaimerIntroText)
      )
    } catch {
      throw chatbotError(
        'A complete disclaimer is required before publication',
        'CHATBOT_DISCLAIMER_REQUIRED'
      )
    }

    normalizedRevision.publicationUseCase = useCase.trim()
  }

  return normalizedRevision
}

type RevisionModelPolicyInput = {
  modelSelection: boolean
  allowedModelIds: string[]
  answerPreferencesEnabled?: boolean | null
  interactiveExplanationsEnabled?: boolean | null
  allowedReasoningEffortsByModel?: Array<{
    modelId: string
    efforts: string[]
  }> | null
}

type RevisionDisclaimerInput = {
  expectedDisclaimerId?: string | null
  title: string
  introText: string
}

type RevisionKnowledgeGraphPolicyInput = {
  visible: boolean
  retrievalEnabled: boolean
}

// Omitted sections retain the saved revision. Metadata patches individual fields;
// other supplied sections use their existing complete-section normalization.
export type ChatbotRevisionSaveInput = {
  metadata?: {
    name?: string | null
    description?: string | null
    avatar?: string | null
  } | null
  modelPolicy?: RevisionModelPolicyInput | null
  standardModeConfig?: ChatbotStandardModeConfigInput | null
  customModeConfig?: ChatbotCustomModeConfigInput | null
  creditPolicy?: ChatbotCreditPolicy | null
  disclaimer?: RevisionDisclaimerInput | null
  knowledgeGraphPolicy?: RevisionKnowledgeGraphPolicyInput | null
}

async function assertGraphRetrievalTransition(
  ctx: ContextWithUser,
  ownerId: string,
  wasEnabled: boolean,
  enabled: boolean
): Promise<void> {
  if (!enabled || wasEnabled) return
  const owner = await ctx.prisma.user.findUnique({
    where: { id: ownerId },
    select: {
      role: true,
      catalystInstitutional: true,
      catalystIndividual: true,
      betaEnabled: true,
    },
  })
  let allowed = false
  try {
    allowed =
      owner !== null &&
      owner.betaEnabled === true &&
      ctx.featureFlags?.isEnabled('ai-beta', {
        id: ownerId,
        actorType: 'user',
        role: owner.role,
        catalyst: owner.catalystInstitutional || owner.catalystIndividual,
        betaEnabled: owner.betaEnabled,
      }) === true
  } catch {
    /* Missing or unavailable rollout policy denies activation. */
  }
  if (!allowed)
    throw chatbotError('Graph retrieval is not available', 'FORBIDDEN')
}

function canAddModelForOwner(
  owner: Pick<DB.User, 'aiSubscriptionTier' | 'aiChatbotCostCenter'>,
  usageClass: DB.ChatUsageClass
) {
  // Drafts can precede AI approval. Publication checks approval separately.
  return isChatUsageClassEntitled({
    usageClass,
    aiFeaturesEnabled: true,
    aiSubscriptionTier: owner.aiSubscriptionTier,
    aiChatbotCostCenter: owner.aiChatbotCostCenter,
  })
}

// Rejects a model policy that adds a model the owner's account cannot use, so
// an owner cannot configure a chatbot whose turns are refused. Models the
// current policy already allows stay saveable: an owner whose entitlement was
// withdrawn must still be able to edit the chatbot and remove them.
async function assertModelPolicyEntitled(
  tx: Prisma.TransactionClient,
  ownerId: string,
  currentModelIds: readonly string[],
  nextModelIds: readonly string[]
): Promise<void> {
  const addedModelIds = nextModelIds.filter(
    (modelId) => !currentModelIds.includes(modelId)
  )
  if (addedModelIds.length === 0) return

  const owner = await tx.user.findUnique({
    where: { id: ownerId },
    select: { aiSubscriptionTier: true, aiChatbotCostCenter: true },
  })
  const modelById = new Map(
    getChatModelRegistry().map((model) => [model.id, model])
  )
  const unavailableModelIds = addedModelIds.filter((modelId) => {
    const model = modelById.get(modelId)
    return !owner || !model || !canAddModelForOwner(owner, model.usageClass)
  })
  if (unavailableModelIds.length > 0) {
    throw chatbotError(
      `Model(s) not available for this account: ${unavailableModelIds.join(', ')}`,
      'BAD_USER_INPUT'
    )
  }
}

export async function saveChatbotRevision(
  args: {
    chatbotId: string
    expectedRevisionVersion: number
    input: ChatbotRevisionSaveInput
  },
  ctx: ContextWithUser
) {
  if (
    !Number.isInteger(args.expectedRevisionVersion) ||
    args.expectedRevisionVersion < 0
  ) {
    throw chatbotError(REVISION_CONFLICT_MESSAGE, 'CHATBOT_EDIT_CONFLICT')
  }
  const { input } = args
  const sections = [
    'metadata',
    'modelPolicy',
    'standardModeConfig',
    'customModeConfig',
    'creditPolicy',
    'disclaimer',
    'knowledgeGraphPolicy',
  ] as const
  if (
    !input ||
    sections.some((section) => input[section] === null) ||
    !sections.some((section) => input[section] !== undefined)
  ) {
    throw chatbotError(
      'Provide at least one non-null revision section',
      'BAD_USER_INPUT'
    )
  }
  if (
    input.metadata &&
    (input.metadata.name === null ||
      (input.metadata.name === undefined &&
        input.metadata.description === undefined &&
        input.metadata.avatar === undefined))
  ) {
    throw chatbotError(
      'Provide metadata fields; name cannot be null',
      'BAD_USER_INPUT'
    )
  }
  const patch: Partial<ChatbotAuthoringRevision> = {
    ...(input.metadata ? normalizeRevisionMetadata(input.metadata) : {}),
    ...(input.modelPolicy
      ? normalizeRevisionModelPolicy(input.modelPolicy)
      : {}),
    ...(input.creditPolicy
      ? normalizeAndValidateCreditPolicy(input.creditPolicy)
      : {}),
    ...(input.knowledgeGraphPolicy
      ? normalizeRevisionKnowledgeGraphPolicy(input.knowledgeGraphPolicy)
      : {}),
  }
  const disclaimer = input.disclaimer
  await requireFeatureFlagAccess(ctx, 'ai-beta')
  const personaMaxLength =
    input.customModeConfig &&
    (await isFeatureFlagEnabled(ctx, 'chatbot-long-custom-prompts'))
      ? CHATBOT_CUSTOM_MODE_PERSONA_EXTENDED_MAX_LENGTH
      : CHATBOT_CUSTOM_MODE_PERSONA_MAX_LENGTH
  return await ctx.prisma.$transaction(async (tx) => {
    await lockChatbotRevision(tx, args.chatbotId)
    const chatbot = await readChatbotRevision(tx, args.chatbotId, ctx.user.sub)
    if (!chatbot) return null

    const permissionLevel = assertChatbotEditor(chatbot, ctx.user.sub)
    if (permissionLevel !== DB.PermissionLevel.OWNER) {
      await assertManageAiEnabled({ ...ctx, prisma: tx })
    }
    if (
      input.creditPolicy !== undefined &&
      permissionLevel !== DB.PermissionLevel.OWNER
    ) {
      throw chatbotError(
        'Only the chatbot owner can change credit or billing settings',
        'CHATBOT_CREDIT_POLICY_OWNER_ONLY'
      )
    }
    assertRevisionEditable(chatbot)
    assertExpectedRevisionVersion(
      chatbot.revisionVersion,
      args.expectedRevisionVersion
    )

    const current = getRevisionSnapshot(chatbot)
    let next = { ...current, ...patch }
    // An older client omits writingCoachEnabled; keep the stored choice instead
    // of silently disabling the mode.
    if (input.standardModeConfig) {
      next = {
        ...next,
        standardModeConfig: parseRevisionStandardModeConfig({
          ...input.standardModeConfig,
          writingCoachEnabled:
            input.standardModeConfig.writingCoachEnabled ??
            normalizeChatbotStandardModeConfig(
              current.standardModeConfig,
              chatbot.systemPrompts
            ).writingCoachEnabled,
        }),
      }
    }
    // Custom-mode keys are minted here so a stale version throws before any key
    // is generated, and an existing mode keeps the key stored on messages.
    if (input.customModeConfig) {
      next = {
        ...next,
        customModeConfig: parseRevisionCustomModeConfig(
          input.customModeConfig,
          current.customModeConfig,
          personaMaxLength
        ),
      }
    }
    await assertGraphRetrievalTransition(
      ctx,
      chatbot.ownerId,
      current.knowledgeGraphRetrievalEnabled,
      next.knowledgeGraphRetrievalEnabled
    )
    // Only turning the setting on needs the flag; an unrelated save that
    // carries an already-enabled value stays allowed.
    if (
      next.interactiveExplanationsEnabled &&
      !current.interactiveExplanationsEnabled &&
      !(await isFeatureFlagEnabled(ctx, 'interactive-explanations'))
    ) {
      throw chatbotError(
        'Interactive explanations are not available',
        'FORBIDDEN'
      )
    }
    await assertModelPolicyEntitled(
      tx,
      chatbot.ownerId,
      current.allowedModelIds,
      next.allowedModelIds
    )
    if (disclaimer) {
      const title = normalizeDisclaimerText(disclaimer.title)
      const introText = normalizeDisclaimerText(disclaimer.introText)
      validateDisclaimerContent(title, introText)
      const currentDisclaimerId = current.disclaimerId ?? chatbot.disclaimerId
      if (
        disclaimer.expectedDisclaimerId !== undefined &&
        disclaimer.expectedDisclaimerId !== currentDisclaimerId
      ) {
        throw chatbotError(
          'Chatbot disclaimer changed since it was loaded',
          'CHATBOT_DISCLAIMER_CONFLICT'
        )
      }

      if (
        current.disclaimerTitle !== title ||
        current.disclaimerIntroText !== introText
      ) {
        const replacement = await tx.chatbotDisclaimer.create({
          data: {
            name: chatbot.disclaimer?.name ?? `${chatbot.name} disclaimer`,
            description: chatbot.disclaimer?.description ?? null,
            title,
            introText,
            mediaUrl: chatbot.disclaimer?.mediaUrl ?? null,
            mediaType: chatbot.disclaimer?.mediaType ?? null,
            ownerId: chatbot.ownerId,
          },
          select: { id: true },
        })

        next = {
          ...next,
          disclaimerId: replacement.id,
          disclaimerTitle: title,
          disclaimerIntroText: introText,
        }
      }
    }
    if (next.name === '') {
      throw chatbotError('Chatbot name must not be empty', 'BAD_USER_INPUT')
    }
    return await saveRevisionSnapshot(
      tx,
      chatbot,
      next,
      undefined,
      undefined,
      undefined,
      ctx.user.sub
    )
  })
}

type RevisionExpectedArgs = {
  chatbotId: string
  expectedRevisionVersion: number
}

type AdminRevisionExpectedArgs = {
  id: string
  expectedRevisionVersion: number
}

export async function getChatbotPendingRevision(
  args: { id: string; expectedRevisionVersion?: number | null },
  ctx: ContextWithUser
) {
  if (ctx.user.role !== DB.UserRole.ADMIN) {
    throw new GraphQLError('Not authorized')
  }
  const chatbot = await readChatbotRevision(ctx.prisma, args.id)
  if (!chatbot) return null

  if (
    chatbot.revisionStatus !== DB.ChatbotStatus.PENDING_APPROVAL &&
    !isLegacyPendingRevision(chatbot)
  ) {
    throw chatbotError(
      'Chatbot does not have a pending revision',
      'CHATBOT_REVISION_NOT_PENDING'
    )
  }
  if (
    args.expectedRevisionVersion !== undefined &&
    args.expectedRevisionVersion !== null
  ) {
    if (chatbot.revisionVersion !== args.expectedRevisionVersion) {
      throw chatbotError(REVISION_CONFLICT_MESSAGE, 'CHATBOT_EDIT_CONFLICT')
    }
  }

  return revisionProjection(
    chatbot,
    getRevisionSnapshot(chatbot),
    chatbot.revisionStatus ?? DB.ChatbotStatus.PENDING_APPROVAL,
    chatbot.revisionVersion,
    chatbot.reviewComment
  )
}

function normalizeRevisionMetadata(
  args: NonNullable<ChatbotRevisionSaveInput['metadata']>
) {
  return {
    ...(args.name !== undefined && args.name !== null
      ? { name: args.name }
      : {}),
    ...(args.description !== undefined
      ? { description: args.description }
      : {}),
    ...(args.avatar !== undefined ? { avatar: args.avatar } : {}),
  }
}

function normalizeRevisionKnowledgeGraphPolicy(
  args: RevisionKnowledgeGraphPolicyInput
) {
  // GraphQL enforces required booleans; reject non-booleans at this seam too.
  if (
    typeof args.visible !== 'boolean' ||
    typeof args.retrievalEnabled !== 'boolean'
  ) {
    throw chatbotError(
      'Knowledge-graph policy values must be booleans',
      'BAD_USER_INPUT'
    )
  }

  return {
    knowledgeGraphVisible: args.visible,
    knowledgeGraphRetrievalEnabled: args.retrievalEnabled,
  }
}

function normalizeRevisionModelPolicy(args: RevisionModelPolicyInput) {
  const modelRegistry = getChatModelRegistry()
  const modelById = new Map(modelRegistry.map((model) => [model.id, model]))
  const allowedModelIds = dedupeStrings(args.allowedModelIds)
  if (allowedModelIds.some((modelId) => !modelById.has(modelId))) {
    throw chatbotError('Unknown model id in model policy', 'BAD_USER_INPUT')
  }
  const selectedModels = allowedModelIds
    .map((modelId) => modelById.get(modelId))
    .filter((model): model is ChatModelCapability => model !== undefined)
  if (
    (args.modelSelection && selectedModels.length === 0) ||
    (!args.modelSelection && selectedModels.length !== 1)
  ) {
    throw chatbotError(
      args.modelSelection
        ? 'Participant model selection requires at least one active model'
        : 'Fixed model policy requires exactly one active model',
      'BAD_USER_INPUT'
    )
  }

  const normalizedReasoningConfig = normalizeStrictReasoningConfig(
    args,
    selectedModels,
    modelById
  )
  if (
    !args.modelSelection &&
    selectedModels[0]?.supportsReasoning &&
    normalizedReasoningConfig[0]?.efforts.length !== 1
  ) {
    throw chatbotError(
      `Fixed model policy requires exactly one reasoning effort for model: ${selectedModels[0].id}`,
      'BAD_USER_INPUT'
    )
  }

  return {
    ...(typeof args.answerPreferencesEnabled === 'boolean'
      ? { answerPreferencesEnabled: args.answerPreferencesEnabled }
      : {}),
    ...(typeof args.interactiveExplanationsEnabled === 'boolean'
      ? { interactiveExplanationsEnabled: args.interactiveExplanationsEnabled }
      : {}),
    modelSelection: args.modelSelection,
    allowedModelIds,
    allowedReasoningEffortsByModel:
      normalizedReasoningConfig.length > 0
        ? Object.fromEntries(
            normalizedReasoningConfig.map(({ modelId, efforts }) => [
              modelId,
              efforts,
            ])
          )
        : null,
  }
}

function parseRevisionStandardModeConfig(
  input: ChatbotStandardModeConfigInput
) {
  try {
    return parseChatbotStandardModeConfigForStorage(input)
  } catch (error) {
    throw chatbotError(
      error instanceof Error
        ? error.message
        : 'Invalid standard mode configuration',
      'BAD_USER_INPUT'
    )
  }
}

function parseRevisionCustomModeConfig(
  input: ChatbotCustomModeConfigInput,
  existing: ChatbotAuthoringRevision['customModeConfig'],
  personaMaxLength: number
) {
  try {
    return parseChatbotCustomModeConfigInput(input, existing, personaMaxLength)
  } catch (error) {
    throw chatbotError(
      error instanceof Error
        ? error.message
        : 'Invalid custom mode configuration',
      'BAD_USER_INPUT'
    )
  }
}

export async function submitChatbotRevision(
  args: RevisionExpectedArgs & {
    useCase: string
    expectedStudentCount: number
  },
  ctx: ContextWithUser
) {
  await requireFeatureFlagAccess(ctx, 'ai-beta')

  return await ctx.prisma.$transaction(async (tx) => {
    await lockChatbotRevision(tx, args.chatbotId)
    const chatbot = await readChatbotRevision(tx, args.chatbotId, ctx.user.sub)
    if (!chatbot) return null
    assertChatbotOwner(chatbot, ctx.user.sub)
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "public"."User" WHERE "id" = ${chatbot.ownerId}::uuid FOR SHARE`
    )
    const owner = await tx.user.findUniqueOrThrow({
      where: { id: chatbot.ownerId },
      select: { aiFeaturesEnabled: true },
    })
    if (!owner.aiFeaturesEnabled) {
      throw chatbotError(
        'Account is not approved for chatbot publishing',
        'CHATBOT_PUBLISHING_NOT_AUTHORIZED'
      )
    }
    assertRevisionEditable(chatbot)
    assertExpectedRevisionVersion(
      chatbot.revisionVersion,
      args.expectedRevisionVersion
    )
    const revision = getRevisionSnapshot(chatbot)
    revision.publicationUseCase = args.useCase
    revision.expectedStudentCount = args.expectedStudentCount
    const completeRevision = validateCompleteRevision(
      revision,
      true,
      chatbot.systemPrompts
    )
    await assertGraphRetrievalTransition(
      ctx,
      chatbot.ownerId,
      chatbot.knowledgeGraphRetrievalEnabled,
      completeRevision.knowledgeGraphRetrievalEnabled
    )
    const currentStatus = chatbot.status
    if (
      currentStatus !== DB.ChatbotStatus.DRAFT &&
      currentStatus !== DB.ChatbotStatus.REJECTED &&
      currentStatus !== DB.ChatbotStatus.PUBLISHED
    ) {
      throw chatbotError(
        `Cannot submit revision from status ${currentStatus}`,
        'CHATBOT_NOT_EDITABLE'
      )
    }

    return await saveRevisionSnapshot(
      tx,
      chatbot,
      completeRevision,
      DB.ChatbotStatus.PENDING_APPROVAL,
      null,
      currentStatus === DB.ChatbotStatus.PUBLISHED
        ? DB.ChatbotStatus.PUBLISHED
        : DB.ChatbotStatus.PENDING_APPROVAL,
      ctx.user.sub
    )
  })
}

export async function withdrawChatbotRevision(
  args: RevisionExpectedArgs,
  ctx: ContextWithUser
) {
  await requireFeatureFlagAccess(ctx, 'ai-beta')
  return await ctx.prisma.$transaction(async (tx) => {
    await lockChatbotRevision(tx, args.chatbotId)
    const chatbot = await readChatbotRevision(tx, args.chatbotId, ctx.user.sub)
    if (!chatbot) return null
    assertChatbotOwner(chatbot, ctx.user.sub)
    if (chatbot.revisionStatus !== DB.ChatbotStatus.PENDING_APPROVAL) {
      throw chatbotError(
        'Chatbot revision is not pending approval',
        'CHATBOT_REVISION_NOT_PENDING'
      )
    }
    assertExpectedRevisionVersion(
      chatbot.revisionVersion,
      args.expectedRevisionVersion
    )

    const updated = await tx.chatbot.update({
      where: { id: chatbot.id },
      data: {
        status:
          chatbot.status === DB.ChatbotStatus.PENDING_APPROVAL
            ? DB.ChatbotStatus.DRAFT
            : chatbot.status,
        revisionStatus: DB.ChatbotStatus.DRAFT,
        revisionVersion: { increment: 1 },
      },
    })
    const shaped = await readChatbotRevision(tx, updated.id, ctx.user.sub)
    return shaped
      ? shapeChatbotResponse(shaped, { viewerId: ctx.user.sub })
      : null
  })
}

export async function rejectChatbotRevision(
  args: AdminRevisionExpectedArgs & { comment: string },
  ctx: ContextWithUser
) {
  if (ctx.user.role !== DB.UserRole.ADMIN) {
    throw new GraphQLError('Not authorized')
  }

  return await ctx.prisma.$transaction(async (tx) => {
    await lockChatbotRevision(tx, args.id)
    const chatbot = await readChatbotRevision(tx, args.id)
    if (!chatbot) return null
    const comment = args.comment.trim()
    if (!comment) {
      throw chatbotError('Review comment must not be empty', 'BAD_USER_INPUT')
    }
    if (
      chatbot.revisionStatus !== DB.ChatbotStatus.PENDING_APPROVAL &&
      !isLegacyPendingRevision(chatbot)
    ) {
      throw chatbotError(
        'Chatbot revision is not pending approval',
        'CHATBOT_REVISION_NOT_PENDING'
      )
    }
    assertExpectedRevisionVersion(
      chatbot.revisionVersion,
      args.expectedRevisionVersion
    )
    const revision = getRevisionSnapshot(chatbot)
    const saved = await tx.chatbot.update({
      where: { id: chatbot.id },
      data: {
        draftConfig: revisionInput(revision),
        revisionStatus: DB.ChatbotStatus.REJECTED,
        revisionVersion: { increment: 1 },
        reviewComment: comment,
        status:
          chatbot.status === DB.ChatbotStatus.PENDING_APPROVAL
            ? DB.ChatbotStatus.REJECTED
            : chatbot.status,
      },
    })
    const shaped = await readChatbotRevision(tx, saved.id)
    return shaped ? shapeChatbotResponse(shaped) : null
  })
}

export async function approveChatbotRevision(
  args: AdminRevisionExpectedArgs,
  ctx: ContextWithUser
) {
  if (ctx.user.role !== DB.UserRole.ADMIN) {
    throw new GraphQLError('Not authorized')
  }

  return await ctx.prisma.$transaction(async (tx) => {
    await lockChatbotRevision(tx, args.id)
    const chatbot = await readChatbotRevision(tx, args.id)
    if (!chatbot) return null
    if (chatbot.status === DB.ChatbotStatus.PAUSED) {
      throw chatbotError(
        'Paused chatbots cannot be approved',
        'CHATBOT_NOT_EDITABLE'
      )
    }
    const legacyPending = isLegacyPendingRevision(chatbot)
    if (
      chatbot.revisionStatus !== DB.ChatbotStatus.PENDING_APPROVAL &&
      !legacyPending
    ) {
      throw chatbotError(
        'Chatbot revision is not pending approval',
        'CHATBOT_REVISION_NOT_PENDING'
      )
    }
    assertExpectedRevisionVersion(
      chatbot.revisionVersion,
      args.expectedRevisionVersion
    )
    await tx.$queryRaw(
      Prisma.sql`SELECT "id" FROM "public"."User" WHERE "id" = ${chatbot.ownerId}::uuid FOR SHARE`
    )
    const owner = await tx.user.findUniqueOrThrow({
      where: { id: chatbot.ownerId },
      select: { aiFeaturesEnabled: true },
    })
    if (!owner.aiFeaturesEnabled) {
      throw chatbotError(
        'Account is no longer approved for chatbot publishing',
        'CHATBOT_PUBLISHING_NOT_AUTHORIZED'
      )
    }

    const revision = getRevisionSnapshot(chatbot)
    const completeRevision = validateCompleteRevision(
      revision,
      true,
      chatbot.systemPrompts
    )
    await assertGraphRetrievalTransition(
      ctx,
      chatbot.ownerId,
      chatbot.knowledgeGraphRetrievalEnabled,
      completeRevision.knowledgeGraphRetrievalEnabled
    )
    const periodChanged =
      completeRevision.creditResetPeriod !== chatbot.creditResetPeriod
    const updateData: Prisma.ChatbotUncheckedUpdateInput = {
      ...revisionLiveData(completeRevision),
      draftConfig: Prisma.JsonNull,
      revisionStatus: null,
      revisionVersion: { increment: 1 },
      reviewComment: null,
      status: DB.ChatbotStatus.PUBLISHED,
      publishedAt: chatbot.publishedAt ?? new Date(),
      ...(periodChanged ? { creditResetPeriodChangedAt: new Date() } : {}),
    }

    const updated = await tx.chatbot.update({
      where: { id: chatbot.id },
      data: updateData,
      select: chatbotRevisionSelect,
    })
    return shapeChatbotResponse(updated as ChatbotRevisionRecord)
  })
}

export async function getChatbotPublishingCapability(ctx: ContextWithUser) {
  const user = await ctx.prisma.user.findUniqueOrThrow({
    where: { id: ctx.user.sub },
    select: { aiFeaturesEnabled: true },
  })

  return user.aiFeaturesEnabled
}

export async function getPendingChatbotPublications(ctx: ContextWithUser) {
  if (ctx.user.role !== DB.UserRole.ADMIN) {
    throw new GraphQLError('Not authorized')
  }

  const chatbots = await ctx.prisma.chatbot.findMany({
    where: {
      status: { not: DB.ChatbotStatus.PAUSED },
      OR: [
        { revisionStatus: DB.ChatbotStatus.PENDING_APPROVAL },
        {
          status: DB.ChatbotStatus.PENDING_APPROVAL,
          revisionStatus: null,
          revisionVersion: 0,
          draftConfig: { equals: Prisma.AnyNull },
        },
      ],
    },
    orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
    select: {
      ...chatbotOwnerSelect,
      owner: {
        select: { shortname: true, email: true, aiFeaturesEnabled: true },
      },
      course: { select: { id: true, name: true } },
      disclaimer: { select: { title: true, introText: true } },
      mcpConfigurations: {
        select: {
          chatMode: true,
          isEnabled: true,
          priority: true,
          allowedTools: true,
          mcpServer: {
            select: { id: true, name: true, isActive: true },
          },
        },
      },
    },
  })

  return chatbots.map(
    ({ owner, disclaimer, mcpConfigurations, ...chatbot }) => ({
      ownerShortname: owner.shortname,
      ownerEmail: owner.email,
      ownerPublishingEnabled: owner.aiFeaturesEnabled,
      disclaimerTitle: disclaimer?.title ?? null,
      disclaimerIntroText: disclaimer?.introText ?? null,
      chatbot: shapeChatbotResponse(chatbot),
      tools: mcpConfigurations.map((config) => ({
        serverName: config.mcpServer.name,
        chatMode: config.chatMode,
        enabled: config.isEnabled && config.mcpServer.isActive,
        // Empty/null allow-lists allow all tools in the existing MCP client.
        // Unknown shapes stay null so review never mislabels them as unrestricted.
        allowedTools:
          config.allowedTools == null
            ? []
            : Array.isArray(config.allowedTools) &&
                config.allowedTools.every((tool) => typeof tool === 'string')
              ? (config.allowedTools as string[])
              : null,
      })),
    })
  )
}

export async function getChatbotsInfo(ctx: ContextWithUser) {
  if (!(await isManageAiEnabled(ctx))) return null

  const chatbots = await ctx.prisma.chatbot.findMany({
    where: {
      OR: [
        { ownerId: ctx.user.sub },
        {
          directPermissions: {
            some: sharedObjectUserPermissionWhere(ctx.user.sub),
          },
        },
      ],
    },
    select: {
      ...chatbotOwnerSelect,
      owner: {
        select: {
          shortname: true,
          aiSubscriptionTier: true,
          aiChatbotCostCenter: true,
        },
      },
      directPermissions: {
        where: sharedObjectUserPermissionWhere(ctx.user.sub),
        select: { id: true, permissionLevel: true },
      },
      _count: {
        select: {
          permissions: {
            where: { permissionLevel: { not: DB.PermissionLevel.OWNER } },
          },
        },
      },
      ownerId: true,
      course: {
        select: {
          id: true,
          name: true,
          isAssessmentEnabled: true,
          // Prefills the expected student count of a publication request.
          _count: { select: { participations: true } },
        },
      },
      examOpensAt: true,
      examClosesAt: true,
      examDurationMinutes: true,
      disclaimer: {
        select: { id: true, name: true, title: true, introText: true },
      },
      knowledgeBases: {
        where: { isEnabled: true },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          kb: {
            select: {
              id: true,
              name: true,
              ownerId: true,
              deletedAt: true,
            },
          },
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  })

  if (chatbots.length === 0) {
    return []
  }

  const ownerChatbotIds = chatbots
    .filter((chatbot) => chatbot.ownerId === ctx.user.sub)
    .map((chatbot) => chatbot.id)
  const chatbotOwnerIds = [
    ...new Set(chatbots.map((chatbot) => chatbot.ownerId)),
  ]

  const bindingKbIds = [
    ...new Set(
      chatbots.flatMap((chatbot) =>
        chatbot.knowledgeBases.map(({ kb }) => kb.id)
      )
    ),
  ]
  const relevantUserIds = [...new Set([ctx.user.sub, ...chatbotOwnerIds])]

  const [creditAggregates, threadAggregates, acceptedCounts, declinedCounts] =
    await Promise.all([
      ctx.prisma.chatUsageCredits.groupBy({
        by: ['chatbotId'],
        where: { chatbotId: { in: ownerChatbotIds } },
        _count: { _all: true },
        _sum: {
          total: true,
          current: true,
          resetCount: true,
        },
        _max: {
          lastResetAt: true,
        },
      }),
      ctx.prisma.chatThread.groupBy({
        by: ['chatbotId'],
        where: { chatbotId: { in: ownerChatbotIds } },
        _count: { _all: true },
        _max: { updatedAt: true },
      }),
      ctx.prisma.chatUsageCredits.groupBy({
        by: ['chatbotId', 'acceptedDisclaimerId'],
        where: {
          chatbotId: { in: ownerChatbotIds },
          acceptedDisclaimerId: { not: null },
        },
        _count: { _all: true },
      }),
      ctx.prisma.chatUsageCredits.groupBy({
        by: ['chatbotId'],
        where: { chatbotId: { in: ownerChatbotIds }, disclaimerDeclined: true },
        _count: { _all: true },
      }),
    ])

  const creditAggregateById = new Map(
    creditAggregates.map((entry) => [entry.chatbotId, entry])
  )
  const threadAggregateById = new Map(
    threadAggregates.map((entry) => [entry.chatbotId, entry])
  )
  const acceptedCountByDisclaimer = new Map(
    acceptedCounts.map((entry) => [
      `${entry.chatbotId}:${entry.acceptedDisclaimerId}`,
      entry._count._all,
    ])
  )
  const declinedCountById = new Map(
    declinedCounts.map((entry) => [entry.chatbotId, entry._count._all])
  )

  const messageCountRows = await ctx.prisma.$queryRaw<
    { chatbotId: string; count: bigint }[]
  >(
    Prisma.sql`
      SELECT t."chatbotId", COUNT(m.id) AS count
      FROM "public"."ChatMessage" m
      JOIN "public"."ChatThread" t ON t.id = m."threadId"
      WHERE t."chatbotId" = ANY(${ownerChatbotIds}::uuid[])
      GROUP BY t."chatbotId"
    `
  )
  const messageCountById = new Map(
    messageCountRows.map((row) => [row.chatbotId, Number(row.count)])
  )
  const knowledgeBases = await getKnowledgeBasesWithLivePermissions(
    ctx.prisma,
    {
      where: {
        OR: [
          ...(bindingKbIds.length > 0 ? [{ id: { in: bindingKbIds } }] : []),
          { deletedAt: null, ownerId: ctx.user.sub },
          {
            deletedAt: null,
            directPermissions: {
              some: sharedObjectUserPermissionWhere(ctx.user.sub),
            },
          },
        ],
      },
      userIds: relevantUserIds,
    }
  )
  const knowledgeBaseById = new Map(knowledgeBases.map((kb) => [kb.id, kb]))
  const kbPickerCandidates = knowledgeBases.filter(
    (kb) => kb.deletedAt === null && canReadKb(kb, ctx.user.sub)
  )
  const kbMetricsById = await getKbMetricsMap(ctx.prisma, [
    ...new Set(
      chatbots.flatMap((chatbot) =>
        chatbot.knowledgeBases.flatMap(({ kb }) => {
          const liveKb = knowledgeBaseById.get(kb.id)
          return liveKb &&
            liveKb.deletedAt === null &&
            canReadKb(liveKb, ctx.user.sub)
            ? [liveKb.id]
            : []
        })
      )
    ),
  ])

  return chatbots.map(
    ({
      owner,
      _count,
      directPermissions: viewerDirectPermissions,
      ...chatbot
    }) => {
      const permissionLevel = getChatbotPermissionLevel(
        {
          ownerId: chatbot.ownerId,
          directPermissions: viewerDirectPermissions,
        },
        ctx.user.sub
      )
      if (!permissionLevel)
        throw new GraphQLError('Chatbot access is unavailable')
      const { isOwner, isManager, isEditor } =
        getChatbotPermissionFlags(permissionLevel)
      const creditAggregate = creditAggregateById.get(chatbot.id)
      const threadAggregate = threadAggregateById.get(chatbot.id)
      const participantCount = creditAggregate?._count._all ?? 0
      const acceptedCount = chatbot.disclaimer
        ? (acceptedCountByDisclaimer.get(
            `${chatbot.id}:${chatbot.disclaimer.id}`
          ) ?? 0)
        : 0
      const declinedCount = declinedCountById.get(chatbot.id) ?? 0
      const pendingCount = Math.max(
        participantCount - acceptedCount - declinedCount,
        0
      )

      const usageSummary = {
        threadCount: threadAggregate?._count._all ?? 0,
        messageCount: messageCountById.get(chatbot.id) ?? 0,
        participantCount,
        lastActivityAt: threadAggregate?._max.updatedAt ?? null,
        totalCredits: toNumber(creditAggregate?._sum.total),
        currentCredits: toNumber(creditAggregate?._sum.current),
        totalResets: creditAggregate?._sum.resetCount ?? 0,
        lastResetAt: creditAggregate?._max.lastResetAt ?? null,
      }

      const disclaimerSummary = chatbot.disclaimer
        ? {
            ...chatbot.disclaimer,
            acceptedCount: isOwner ? acceptedCount : 0,
            declinedCount: isOwner ? declinedCount : 0,
            pendingCount: isOwner ? pendingCount : 0,
          }
        : null

      const enabledKnowledgeBases = chatbot.knowledgeBases.map((binding) => {
        const kb = knowledgeBaseById.get(binding.kb.id)
        const canRead = kb ? canReadKb(kb, ctx.user.sub) : false
        if (!kb || kb.deletedAt !== null || !canRead) {
          return {
            bindingId: binding.id,
            id: null,
            name: null,
            available: false,
            canEdit: false,
            metrics: null,
          }
        }

        return {
          bindingId: binding.id,
          id: kb.id,
          name: kb.name,
          available: canReadKb(kb, chatbot.ownerId),
          canEdit: canEditKb(kb, ctx.user.sub),
          metrics: kbMetricsById.get(kb.id) ?? null,
        }
      })
      const knowledgeBaseOptions = kbPickerCandidates.map((kb) => ({
        id: kb.id,
        name: kb.name,
        available: canReadKb(kb, chatbot.ownerId),
      }))

      return {
        ...shapeChatbotResponse(chatbot, {
          viewerId: ctx.user.sub,
          permissionLevel,
          ownerShortname: owner.shortname,
          numSharedUsers: isManager ? _count.permissions : undefined,
        }),
        courses: chatbot.course
          ? [
              {
                id: chatbot.course.id,
                name: chatbot.course.name,
                numOfParticipants: isOwner
                  ? chatbot.course._count.participations
                  : null,
              },
            ]
          : [],
        canAddAdvancedModels: isEditor
          ? canAddModelForOwner(owner, DB.ChatUsageClass.ADVANCED)
          : null,
        usageSummary: isOwner ? usageSummary : null,
        disclaimerSummary,
        examSchedule:
          isOwner && chatbot.course?.isAssessmentEnabled
            ? toExamSchedule(chatbot.id, chatbot)
            : null,
        enabledKnowledgeBases,
        knowledgeBaseOptions,
        enabledKnowledgeBase:
          enabledKnowledgeBases.length === 1
            ? (enabledKnowledgeBases[0] ?? null)
            : null,
      }
    }
  )
}

function normalizeStrictReasoningConfig(
  args: RevisionModelPolicyInput,
  selectedModels: ChatModelCapability[],
  modelById: Map<string, ChatModelCapability>
) {
  const selectedModelIds = new Set(selectedModels.map((model) => model.id))
  const entries = args.allowedReasoningEffortsByModel ?? []
  const seenModelIds = new Set<string>()
  const normalizedEntries = new Map<string, string[]>()

  for (const entry of entries) {
    const model = modelById.get(entry.modelId)
    if (!model) {
      throw chatbotError(
        `Unknown model id in reasoning config: ${entry.modelId}`,
        'BAD_USER_INPUT'
      )
    }
    if (seenModelIds.has(entry.modelId)) {
      throw chatbotError(
        `Duplicate reasoning configuration for model: ${entry.modelId}`,
        'BAD_USER_INPUT'
      )
    }
    seenModelIds.add(entry.modelId)

    if (!selectedModelIds.has(model.id)) {
      throw chatbotError(
        `Reasoning configuration is only allowed for selected model: ${model.id}`,
        'BAD_USER_INPUT'
      )
    }
    if (!model.supportsReasoning) {
      throw chatbotError(
        `Model ${model.id} does not support configurable reasoning efforts`,
        'BAD_USER_INPUT'
      )
    }

    const supportedEfforts = new Set(model.supportedReasoningEfforts)
    const requestedEfforts = dedupeStrings(entry.efforts)
    const unsupportedEfforts = requestedEfforts.filter(
      (effort) => !supportedEfforts.has(effort)
    )
    if (unsupportedEfforts.length > 0) {
      throw chatbotError(
        `Unsupported reasoning effort(s) for ${model.id}: ${unsupportedEfforts.join(', ')}`,
        'BAD_USER_INPUT'
      )
    }
    if (requestedEfforts.length === 0) {
      throw chatbotError(
        `At least one reasoning effort must be configured for model: ${model.id}`,
        'BAD_USER_INPUT'
      )
    }

    normalizedEntries.set(
      model.id,
      model.supportedReasoningEfforts.filter((effort) =>
        requestedEfforts.includes(effort)
      )
    )
  }

  for (const model of selectedModels) {
    if (model.supportsReasoning && !normalizedEntries.has(model.id)) {
      throw chatbotError(
        `At least one reasoning effort must be configured for model: ${model.id}`,
        'BAD_USER_INPUT'
      )
    }
  }

  return Array.from(normalizedEntries.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([modelId, efforts]) => ({ modelId, efforts }))
}

type CreateChatbotArgs = {
  name: string
  description?: string | null
  avatar?: string | null
  courseId: string
  disclaimerTitle?: string | null
  disclaimerIntroText?: string | null
}

// New chatbots start on GPT-6 Luna, the BASE default model, which is also the
// participant-credit fallback. A registry without it keeps the single-Auto
// default.
const NEW_CHATBOT_MODEL_ID = 'gpt-6-luna'

export function getNewChatbotModelId(
  registry: readonly ChatModelCapability[]
): string | null {
  const preferred = registry.find((model) => model.id === NEW_CHATBOT_MODEL_ID)
  if (preferred?.usageClass === 'BASE') {
    return preferred.id
  }
  const auto = registry.find((model) => model.id === 'auto')
  return auto && getChatModelAutoPolicyIssues(registry).length === 0
    ? auto.id
    : null
}

export async function createChatbot(
  args: CreateChatbotArgs,
  ctx: ContextWithUser
) {
  // Creating a chatbot needs the account's AI approval, like knowledge bases.
  // Editing and withdrawing existing chatbots keep the authoring gate alone.
  await assertManageAiEnabled(ctx)

  // Resource-level authorization: the target course must belong to the
  // requesting lecturer. Pothos already checked authenticate + catalyst; this
  // is the third (execute-time ownership) layer of the auth model.
  const course = await ctx.prisma.course.findFirst({
    where: { id: args.courseId, ownerId: ctx.user.sub },
    select: { id: true },
  })
  if (!course) {
    throw new GraphQLError('Course not found')
  }
  if (args.name === '') {
    throw chatbotError('Chatbot name must not be empty', 'BAD_USER_INPUT')
  }

  // The client passes its localized suggested disclaimer so a new chatbot can
  // request publication without a separate disclaimer step. Both texts are
  // required together; omitting them keeps the chatbot without a disclaimer.
  const hasDisclaimer =
    args.disclaimerTitle != null || args.disclaimerIntroText != null
  const disclaimerTitle = normalizeDisclaimerText(args.disclaimerTitle ?? '')
  const disclaimerIntroText = normalizeDisclaimerText(
    args.disclaimerIntroText ?? ''
  )
  if (hasDisclaimer) {
    validateDisclaimerContent(disclaimerTitle, disclaimerIntroText)
  }

  const defaultModelId = getNewChatbotModelId(getChatModelRegistry())
  if (!defaultModelId) {
    throw new GraphQLError(
      'Chatbot defaults require a BASE GPT-6 Luna model or exactly one valid Auto model'
    )
  }

  const created = await ctx.prisma.chatbot.create({
    data: {
      name: args.name,
      description: args.description ?? null,
      avatar: args.avatar ?? null,
      status: DB.ChatbotStatus.DRAFT,
      modelSelection: false,
      allowedModelIds: [defaultModelId],
      allowedReasoningEffortsByModel: Prisma.DbNull,
      // New chatbots start with the participant map off (lecturer opts in).
      knowledgeGraphVisible: false,
      knowledgeGraphRetrievalEnabled: false,
      ...DEFAULT_CHATBOT_CREDIT_POLICY,
      owner: { connect: { id: ctx.user.sub } },
      course: { connect: { id: args.courseId } },
      ...(hasDisclaimer
        ? {
            disclaimer: {
              create: {
                name: `${args.name} disclaimer`,
                title: disclaimerTitle,
                introText: disclaimerIntroText,
                owner: { connect: { id: ctx.user.sub } },
              },
            },
          }
        : {}),
      // systemPrompts intentionally left unset (null): the chat runtime
      // composes its Tutor and Explainer platform defaults and exposes Quizzer
      // only when course retrieval is available. Custom modes are added and
      // reviewed post-approval — see docs/adr/0021.
    },
    select: {
      ...chatbotOwnerSelect,
      course: { select: { id: true, name: true } },
    },
  })

  return shapeChatbotResponse(created, { viewerId: ctx.user.sub })
}

// ----- Exam window of assessment chatbots -----

export type ChatbotExamScheduleShape = {
  id: string
  opensAt: Date | null
  closesAt: Date | null
  durationMinutes: number | null
}

type ExamScheduleColumns = {
  examOpensAt: Date | null
  examClosesAt: Date | null
  examDurationMinutes: number | null
}

export const EXAM_DURATION_MAX_MINUTES = 24 * 60
export const EXAM_EXTEND_MAX_MINUTES = 4 * 60

function toExamSchedule(
  chatbotId: string,
  columns: ExamScheduleColumns
): ChatbotExamScheduleShape {
  return {
    id: chatbotId,
    opensAt: columns.examOpensAt,
    closesAt: columns.examClosesAt,
    durationMinutes: columns.examDurationMinutes,
  }
}

function toExamScheduleRecord(columns: ExamScheduleColumns) {
  return {
    opensAt: columns.examOpensAt?.toISOString() ?? null,
    closesAt: columns.examClosesAt?.toISOString() ?? null,
    durationMinutes: columns.examDurationMinutes,
  }
}

function validateExamSchedule(columns: ExamScheduleColumns) {
  if (
    columns.examDurationMinutes !== null &&
    (!Number.isInteger(columns.examDurationMinutes) ||
      columns.examDurationMinutes < 1 ||
      columns.examDurationMinutes > EXAM_DURATION_MAX_MINUTES)
  ) {
    throw chatbotError(
      `Exam duration must be between 1 and ${EXAM_DURATION_MAX_MINUTES} minutes`,
      'BAD_USER_INPUT'
    )
  }
  if (
    columns.examOpensAt &&
    columns.examClosesAt &&
    columns.examClosesAt.getTime() <= columns.examOpensAt.getTime()
  ) {
    throw chatbotError(
      'The exam must close after it opens',
      'EXAM_SCHEDULE_INVALID'
    )
  }
}

/**
 * Locks the owner's assessment chatbot, applies `change` to its exam window,
 * validates the result and records the change. Only chatbots of
 * assessment-enabled courses have a window; the revision and approval flow
 * does not cover it, so it can change while the bot is published.
 */
async function changeExamSchedule(
  chatbotId: string,
  ctx: ContextWithUser,
  change: (current: ExamScheduleColumns, now: Date) => ExamScheduleColumns
): Promise<ChatbotExamScheduleShape> {
  return await ctx.prisma.$transaction(async (tx) => {
    await lockChatbotRevision(tx, chatbotId)
    const chatbot = await tx.chatbot.findFirst({
      where: { id: chatbotId, ownerId: ctx.user.sub },
      select: {
        examOpensAt: true,
        examClosesAt: true,
        examDurationMinutes: true,
        course: { select: { isAssessmentEnabled: true } },
      },
    })
    if (!chatbot) {
      throw chatbotError('Chatbot not found', 'CHATBOT_NOT_FOUND')
    }
    if (!chatbot.course.isAssessmentEnabled) {
      throw chatbotError(
        'Only chatbots of assessment courses have an exam window',
        'COURSE_NOT_ASSESSMENT'
      )
    }

    const current: ExamScheduleColumns = {
      examOpensAt: chatbot.examOpensAt,
      examClosesAt: chatbot.examClosesAt,
      examDurationMinutes: chatbot.examDurationMinutes,
    }
    const next = change(current, new Date())
    validateExamSchedule(next)

    await tx.chatbot.update({
      where: { id: chatbotId },
      data: next,
    })
    await tx.chatbotExamScheduleChange.create({
      data: {
        chatbotId,
        userId: ctx.user.sub,
        previous: toExamScheduleRecord(current),
        next: toExamScheduleRecord(next),
      },
    })

    return toExamSchedule(chatbotId, next)
  })
}

/** Replaces the whole exam window; null clears a setting. */
export async function updateChatbotExamSchedule(
  args: {
    chatbotId: string
    opensAt?: Date | null
    closesAt?: Date | null
    durationMinutes?: number | null
  },
  ctx: ContextWithUser
) {
  return await changeExamSchedule(args.chatbotId, ctx, () => ({
    examOpensAt: args.opensAt ?? null,
    examClosesAt: args.closesAt ?? null,
    examDurationMinutes: args.durationMinutes ?? null,
  }))
}

export type ExamScheduleAction = 'OPEN_NOW' | 'CLOSE_NOW' | 'EXTEND'

/**
 * Exam-day controls, computed with the server clock. Open now and close now
 * set the opening or closing time; close now leaves each student's extra time
 * in place. Extend adds minutes to the closing time and to the duration, so
 * every student, started or not, gets the same extra time.
 */
export async function adjustChatbotExamSchedule(
  args: {
    chatbotId: string
    action: ExamScheduleAction
    minutes?: number | null
  },
  ctx: ContextWithUser
) {
  return await changeExamSchedule(args.chatbotId, ctx, (current, now) => {
    switch (args.action) {
      case 'OPEN_NOW':
        return {
          ...current,
          examOpensAt: now,
          examClosesAt:
            current.examClosesAt && current.examClosesAt <= now
              ? null
              : current.examClosesAt,
        }
      case 'CLOSE_NOW':
        return {
          ...current,
          examOpensAt:
            current.examOpensAt && current.examOpensAt >= now
              ? null
              : current.examOpensAt,
          examClosesAt: now,
        }
      case 'EXTEND': {
        const minutes = args.minutes ?? 0
        if (
          !Number.isInteger(minutes) ||
          minutes < 1 ||
          minutes > EXAM_EXTEND_MAX_MINUTES
        ) {
          throw chatbotError(
            `Extensions must be between 1 and ${EXAM_EXTEND_MAX_MINUTES} minutes`,
            'BAD_USER_INPUT'
          )
        }
        if (!current.examClosesAt && current.examDurationMinutes === null) {
          throw chatbotError(
            'The exam has no closing time or duration to extend',
            'EXAM_SCHEDULE_INVALID'
          )
        }
        return {
          ...current,
          examClosesAt: current.examClosesAt
            ? new Date(current.examClosesAt.getTime() + minutes * 60_000)
            : null,
          examDurationMinutes:
            current.examDurationMinutes === null
              ? null
              : current.examDurationMinutes + minutes,
        }
      }
    }
  })
}
