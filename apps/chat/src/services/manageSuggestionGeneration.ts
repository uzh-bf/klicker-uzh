import { createOpenAI } from '@ai-sdk/openai'
import {
  KPRIM_OPTION_COUNT,
  MANAGE_SUGGESTION_CONTENT_MAX_LENGTH,
  MANAGE_SUGGESTION_INSTRUCTION_MAX_LENGTH,
  MANAGE_SUGGESTION_MAX_DISTRACTORS,
  MANAGE_SUGGESTION_MAX_OPTIONS,
  MANAGE_SUGGESTION_OPTION_MAX_LENGTH,
  type ManageQuestionSuggestions,
  type ManageQuestionSuggestionsRequest,
} from '@klicker-uzh/types'
import { generateText, type LanguageModel, tool } from 'ai'
import { z } from 'zod'
import { getChatModelRegistry } from '@/src/lib/server/chatModelRegistry'
import { renderPromptTemplate } from '@/src/lib/server/promptTemplates'
import {
  getManageAssistantOpenAIProviderOptions,
  selectManageAssistantModel,
} from '@/src/services/manageAssistantRuntime'

const MAX_OUTPUT_TOKENS = 8_000

type SuggestionOptions = { abortSignal?: AbortSignal; model?: LanguageModel }

export const questionSuggestionsRequestSchema = z.object({
  task: z.literal('question'),
  type: z.enum(['SC', 'MC', 'KPRIM']),
  content: z.string().trim().min(1).max(MANAGE_SUGGESTION_CONTENT_MAX_LENGTH),
  explanation: z.string().max(MANAGE_SUGGESTION_CONTENT_MAX_LENGTH).nullable(),
  options: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(MANAGE_SUGGESTION_OPTION_MAX_LENGTH),
        correct: z.boolean(),
      })
    )
    .min(1)
    .max(MANAGE_SUGGESTION_MAX_OPTIONS),
  instruction: z
    .string()
    .trim()
    .max(MANAGE_SUGGESTION_INSTRUCTION_MAX_LENGTH)
    .nullable(),
}) satisfies z.ZodType<ManageQuestionSuggestionsRequest>

const questionSuggestionsSchema = z.object({
  distractors: z.array(z.object({ text: z.string(), feedback: z.string() })),
  feedbacks: z.array(z.object({ option: z.number().int(), text: z.string() })),
  explanation: z.string().nullable(),
})

function createSuggestionModel(): LanguageModel {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is required for suggestions')
  }
  const { deploymentId } = selectManageAssistantModel(getChatModelRegistry())
  return createOpenAI({ baseURL: process.env.OPENAI_BASE_URL, apiKey })(
    deploymentId
  )
}

function comparable(text: string) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}

export async function suggestForQuestion(
  request: ManageQuestionSuggestionsRequest,
  { abortSignal, model = createSuggestionModel() }: SuggestionOptions = {}
): Promise<ManageQuestionSuggestions> {
  const maxDistractors =
    request.type === 'KPRIM'
      ? Math.max(0, KPRIM_OPTION_COUNT - request.options.length)
      : MANAGE_SUGGESTION_MAX_DISTRACTORS

  const result = await generateText({
    model,
    abortSignal,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    system: renderPromptTemplate('manage-question-suggestions', {
      maxDistractors,
    }),
    prompt: JSON.stringify({
      type: request.type,
      question: request.content,
      options: request.options.map((option, ix) => ({
        number: ix + 1,
        ...option,
      })),
      explanation: request.explanation,
      wish: request.instruction,
    }),
    tools: {
      submit_question_suggestions: tool({
        description: 'Submit the suggestions for the question.',
        inputSchema: questionSuggestionsSchema,
      }),
    },
    toolChoice: 'required',
    providerOptions: { openai: getManageAssistantOpenAIProviderOptions() },
    // Unpublished questions and their solutions stay out of traces.
    telemetry: { isEnabled: false },
  })

  const call = result.toolCalls.find(
    ({ toolName }) => toolName === 'submit_question_suggestions'
  )
  const suggestions = questionSuggestionsSchema.safeParse(call?.input)
  if (!suggestions.success) {
    throw new Error('The model returned no valid suggestions')
  }

  const knownOptions = new Set(
    request.options.map((option) => comparable(option.text))
  )
  const distractors = suggestions.data.distractors
    .map(({ text, feedback }) => ({
      text: text.trim(),
      feedback: feedback.trim(),
    }))
    .filter(({ text }) => {
      const key = comparable(text)
      if (!key || knownOptions.has(key)) return false
      knownOptions.add(key)
      return true
    })
    .slice(0, maxDistractors)

  const feedbacks = request.options.flatMap((_, option) => {
    const text = suggestions.data.feedbacks
      .find((feedback) => feedback.option === option + 1)
      ?.text.trim()
    return text ? [{ option, text }] : []
  })

  return {
    distractors,
    feedbacks,
    explanation: suggestions.data.explanation?.trim() || null,
  }
}
