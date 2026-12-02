import type { Chatbot, PrismaClient } from '@klicker-uzh/prisma/client'
import type { ResponseExampleSkillRole } from '@klicker-uzh/util/response-example-runtime'
import type { ToolSet } from 'ai'
import {
  type AnswerStyle,
  type AnswerTone,
  DEFAULT_ANSWER_STYLE,
  DEFAULT_ANSWER_TONE,
} from '@/src/lib/config/answerStyles'
import { getCustomModeTurnSettings } from '@/src/lib/server/effectiveChatModes'
import {
  formatMeetingClock,
  replyLanguageReminder,
} from '@/src/lib/server/languageInstructions'
import { isToolAllowed } from '@/src/lib/server/mcpRuntimePolicy'
import { resolveOwnerPreviewModeConfigurations } from '@/src/lib/server/previewAuthoringConfig'
import {
  createResponseExampleSearchTool,
  loadResponseExampleRuntimeSkill,
  RESPONSE_EXAMPLE_SEARCH_TOOL_NAME,
} from '@/src/lib/server/responseExampleRuntime'
import { compileSystemPrompt } from '@/src/lib/server/systemPromptCompiler'
import { isDocQueryToolName } from '@/src/lib/sources/normalizeSources'

/**
 * Narrows one effective preview binding to document retrieval without
 * widening what its stored allow-list permits. A required alias keeps its
 * single raw tool name so the MCP client can expose it as `doc_query`.
 */
export function previewDocQueryAllowedTools(configuration: {
  allowedTools?: unknown
  parameters?: unknown
}): string[] | null {
  const parameters =
    configuration.parameters &&
    typeof configuration.parameters === 'object' &&
    !Array.isArray(configuration.parameters)
      ? (configuration.parameters as Record<string, unknown>)
      : null
  const allowedTools = configuration.allowedTools

  if (parameters?.required === true) {
    if (parameters.toolAlias !== 'doc_query') return []
    if (
      Array.isArray(allowedTools) &&
      allowedTools.length === 1 &&
      typeof allowedTools[0] === 'string' &&
      allowedTools[0].length > 0 &&
      !/[*?]/.test(allowedTools[0])
    ) {
      return [allowedTools[0]]
    }
    return Array.isArray(allowedTools) &&
      allowedTools.every((name) => typeof name === 'string') &&
      allowedTools.length > 0 &&
      isToolAllowed('doc_query', allowedTools)
      ? ['doc_query']
      : []
  }

  if (allowedTools !== undefined && allowedTools !== null) {
    if (
      !Array.isArray(allowedTools) ||
      allowedTools.some((tool) => typeof tool !== 'string')
    ) {
      return null
    }
    if (allowedTools.length > 0 && !isToolAllowed('doc_query', allowedTools)) {
      return null
    }
  }

  return ['doc_query']
}

type OwnerPreviewPromptChatbot = Pick<
  Chatbot,
  | 'id'
  | 'systemPrompts'
  | 'standardModeConfig'
  | 'customModeConfig'
  | 'draftConfig'
  | 'answerPreferencesEnabled'
> & { course: { displayName: string } }

/** Shared authoring configuration; example roles are selected only by server callers. */
export async function prepareOwnerPreviewContext({
  prisma,
  chatbot,
  tools: configuredTools,
  selectedMode,
  answerStyle = DEFAULT_ANSWER_STYLE,
  answerTone = DEFAULT_ANSWER_TONE,
  responseExampleRole,
}: {
  prisma: PrismaClient
  chatbot: OwnerPreviewPromptChatbot
  tools: ToolSet
  selectedMode: string
  answerStyle?: AnswerStyle
  answerTone?: AnswerTone
  responseExampleRole: ResponseExampleSkillRole
}) {
  let tools = configuredTools
  let responseExampleSummary = ''
  try {
    const responseExampleSkill = await loadResponseExampleRuntimeSkill({
      prisma,
      chatbotId: chatbot.id,
      chatMode: selectedMode,
      role: responseExampleRole,
    })
    if (Object.hasOwn(tools, RESPONSE_EXAMPLE_SEARCH_TOOL_NAME)) {
      console.warn(
        'Response-example skill name conflicts with an existing tool; continuing without response examples',
        { chatbotId: chatbot.id }
      )
    } else {
      tools = {
        ...tools,
        [RESPONSE_EXAMPLE_SEARCH_TOOL_NAME]:
          createResponseExampleSearchTool(responseExampleSkill),
      }
      responseExampleSummary = responseExampleSkill.summary
    }
  } catch (error) {
    console.warn(
      'Response-example skill loading failed; continuing without response examples',
      {
        chatbotId: chatbot.id,
        errorType: error instanceof Error ? error.name : typeof error,
      }
    )
  }

  const toolNames = Object.keys(tools)
  const docQueryToolName = toolNames.find(isDocQueryToolName)
  const quizzerDocQueryToolName =
    selectedMode === 'quizzer' ? docQueryToolName : undefined

  const previewModeConfigurations =
    resolveOwnerPreviewModeConfigurations(chatbot)

  const draftConfig = chatbot.draftConfig
  const savedAnswerPreferencesEnabled =
    draftConfig &&
    typeof draftConfig === 'object' &&
    !Array.isArray(draftConfig)
      ? (draftConfig as Record<string, unknown>).answerPreferencesEnabled
      : undefined
  const answerPreferencesEnabled =
    typeof savedAnswerPreferencesEnabled === 'boolean'
      ? savedAnswerPreferencesEnabled
      : chatbot.answerPreferencesEnabled
  const systemPrompt = compileSystemPrompt(
    chatbot.systemPrompts,
    selectedMode,
    {
      courseDisplayName: chatbot.course.displayName,
      toolNames,
      answerStyle: answerPreferencesEnabled
        ? answerStyle
        : DEFAULT_ANSWER_STYLE,
      answerTone: answerPreferencesEnabled ? answerTone : DEFAULT_ANSWER_TONE,
      standardModeConfig: previewModeConfigurations.standardModeConfig,
      // Owner preview is an authoring surface, so it compiles the saved
      // revision's custom modes rather than the currently approved set.
      customModeConfig: previewModeConfigurations.customModeConfig,
    }
  )
  const effectiveSystemPrompt = responseExampleSummary
    ? `${systemPrompt}\n\n${responseExampleSummary}`
    : systemPrompt
  // Preview persists no thread and its messages carry no timestamps, so a
  // meeting clock reports zero elapsed minutes here.
  const turnSettings = getCustomModeTurnSettings(
    previewModeConfigurations.customModeConfig,
    selectedMode
  )
  const languageReminder = replyLanguageReminder(
    turnSettings.replyLanguage ?? null,
    formatMeetingClock(turnSettings.meetingClock ?? null, null, new Date())
  )

  return {
    tools,
    effectiveSystemPrompt,
    turnSettings,
    languageReminder,
    docQueryToolName,
    quizzerDocQueryToolName,
  }
}
