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
  type ManageTalkingPoints,
  type ManageTalkingPointsRequest,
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
const MAX_TALKING_POINTS = 3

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

export const talkingPointsRequestSchema = z.object({
  task: z.literal('talkingPoints'),
  type: z.enum(['SC', 'MC', 'KPRIM']),
  content: z.string().trim().min(1).max(MANAGE_SUGGESTION_CONTENT_MAX_LENGTH),
  explanation: z.string().max(MANAGE_SUGGESTION_CONTENT_MAX_LENGTH).nullable(),
  totalAnswers: z.number().int().positive(),
  options: z
    .array(
      z.object({
        text: z.string().max(MANAGE_SUGGESTION_OPTION_MAX_LENGTH),
        correct: z.boolean().nullable(),
        count: z.number().int().nonnegative(),
      })
    )
    .min(1)
    .max(MANAGE_SUGGESTION_MAX_OPTIONS),
}) satisfies z.ZodType<ManageTalkingPointsRequest>

export const manageSuggestionsRequestSchema = z.discriminatedUnion('task', [
  questionSuggestionsRequestSchema,
  talkingPointsRequestSchema,
])

const talkingPointsSchema = z.object({
  talkingPoints: z.array(z.string()),
  followUpQuestion: z.string().nullable(),
})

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

/** One model call that must answer with a single, validated tool call. */
async function generateSubmission<Schema extends z.ZodType>({
  toolName,
  description,
  schema,
  system,
  input,
  abortSignal,
  model = createSuggestionModel(),
}: SuggestionOptions & {
  toolName: string
  description: string
  schema: Schema
  system: string
  input: object
}): Promise<z.infer<Schema>> {
  const result = await generateText({
    model,
    abortSignal,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    system,
    prompt: JSON.stringify(input),
    tools: { [toolName]: tool({ description, inputSchema: schema }) },
    toolChoice: 'required',
    providerOptions: { openai: getManageAssistantOpenAIProviderOptions() },
    // Unpublished questions and their solutions stay out of traces.
    telemetry: { isEnabled: false },
  })

  const call = result.toolCalls.find((entry) => entry.toolName === toolName)
  const submission = schema.safeParse(call?.input)
  if (!submission.success) {
    throw new Error('The model returned no valid suggestions')
  }
  return submission.data
}

export async function suggestForQuestion(
  request: ManageQuestionSuggestionsRequest,
  options: SuggestionOptions = {}
): Promise<ManageQuestionSuggestions> {
  const maxDistractors =
    request.type === 'KPRIM'
      ? Math.max(0, KPRIM_OPTION_COUNT - request.options.length)
      : MANAGE_SUGGESTION_MAX_DISTRACTORS

  const suggestions = await generateSubmission({
    ...options,
    toolName: 'submit_question_suggestions',
    description: 'Submit the suggestions for the question.',
    schema: questionSuggestionsSchema,
    system: renderPromptTemplate('manage-question-suggestions', {
      maxDistractors,
    }),
    input: {
      type: request.type,
      question: request.content,
      options: request.options.map((option, ix) => ({
        number: ix + 1,
        ...option,
      })),
      explanation: request.explanation,
      wish: request.instruction,
    },
  })

  const knownOptions = new Set(
    request.options.map((option) => comparable(option.text))
  )
  const distractors = suggestions.distractors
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
    const text = suggestions.feedbacks
      .find((feedback) => feedback.option === option + 1)
      ?.text.trim()
    return text ? [{ option, text }] : []
  })

  return {
    distractors,
    feedbacks,
    explanation: suggestions.explanation?.trim() || null,
  }
}

export async function suggestTalkingPoints(
  request: ManageTalkingPointsRequest,
  options: SuggestionOptions = {}
): Promise<ManageTalkingPoints> {
  const submission = await generateSubmission({
    ...options,
    toolName: 'submit_talking_points',
    description: 'Submit the talking points for the results.',
    schema: talkingPointsSchema,
    system: renderPromptTemplate('manage-talking-points', {
      statements: request.type === 'KPRIM',
    }),
    input: {
      type: request.type,
      question: request.content,
      explanation: request.explanation,
      totalAnswers: request.totalAnswers,
      // the model should interpret the shares, not calculate them
      options: request.options.map(({ text, correct, count }) => ({
        text,
        correct,
        count,
        percent: Math.round((100 * count) / request.totalAnswers),
      })),
    },
  })

  const talkingPoints = submission.talkingPoints
    .map((point) => point.trim())
    .filter(Boolean)
    .slice(0, MAX_TALKING_POINTS)
  if (talkingPoints.length === 0) {
    throw new Error('The model returned no talking points')
  }
  return {
    talkingPoints,
    followUpQuestion: submission.followUpQuestion?.trim() || null,
  }
}
