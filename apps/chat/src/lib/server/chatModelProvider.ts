import { createOpenAI } from '@ai-sdk/openai'
import type { Chatbot } from '@klicker-uzh/prisma/client'
import { safeDecrypt } from '@klicker-uzh/util'
import {
  assertEvaluationRouting,
  createOpenAIFetch,
} from '@/src/lib/server/openaiCachePolicy'
import type { ChatModelConfig } from './chatModelRegistry'

export type ChatModelRouting = {
  source: 'custom' | 'default'
}

function getOpenAIModel(
  provider: ReturnType<typeof createOpenAI>,
  modelConfig: ChatModelConfig
) {
  return modelConfig.usesResponsesApi
    ? provider.responses(modelConfig.deploymentId)
    : provider.chat(modelConfig.deploymentId)
}

export function getChatModel(
  chatbot: Chatbot,
  modelConfig: ChatModelConfig,
  // Keeps the texts of a request out of the gateway's logs and traces.
  { redactLogs = false }: { redactLogs?: boolean } = {}
) {
  assertEvaluationRouting(chatbot)
  const hasCustomKey =
    typeof chatbot.openaiApiKey === 'string' && chatbot.openaiApiKey.length > 0
  const hasCustomBaseUrl =
    typeof chatbot.openaiBaseUrl === 'string' &&
    chatbot.openaiBaseUrl.length > 0
  const hasCustomConfig = hasCustomKey || hasCustomBaseUrl
  const source: ChatModelRouting['source'] = hasCustomConfig
    ? 'custom'
    : 'default'
  let apiKey = process.env.OPENAI_API_KEY

  if (hasCustomKey) {
    try {
      apiKey = safeDecrypt(chatbot.openaiApiKey!)
    } catch (error) {
      console.error('Failed to decrypt API key for chatbot:', {
        chatbotId: chatbot.id,
        error,
      })
      throw new Error(`Failed to decrypt API key for chatbot ${chatbot.id}`)
    }
  }

  return {
    model: getOpenAIModel(
      createOpenAI({
        baseURL: hasCustomBaseUrl
          ? chatbot.openaiBaseUrl!
          : process.env.OPENAI_BASE_URL,
        apiKey: apiKey || 'no-key',
        fetch: createOpenAIFetch(source),
        ...(redactLogs && source === 'default'
          ? { headers: { 'x-litellm-enable-message-redaction': 'true' } }
          : {}),
      }),
      modelConfig
    ),
    routing: { source },
  }
}
