import {
  MANAGE_SUGGESTION_CONTENT_MAX_LENGTH,
  MANAGE_SUGGESTION_MAX_OPTIONS,
  MANAGE_SUGGESTION_MAX_TAGS,
  MANAGE_SUGGESTION_OPTION_MAX_LENGTH,
  type ManageTagSuggestions,
  type ManageTagSuggestionsRequest,
} from '@klicker-uzh/types'
import { z } from 'zod'

const DECISION_MODEL = 'decision-1.1'
const TAGS_PER_REQUEST = 50
const MIN_PROBABILITY = 0.6
const MAX_SUGGESTED_TAGS = 5

export const tagSuggestionsRequestSchema = z.object({
  task: z.literal('tags'),
  name: z.string().max(MANAGE_SUGGESTION_OPTION_MAX_LENGTH),
  content: z.string().trim().min(1).max(MANAGE_SUGGESTION_CONTENT_MAX_LENGTH),
  options: z
    .array(z.string().max(MANAGE_SUGGESTION_OPTION_MAX_LENGTH))
    .max(MANAGE_SUGGESTION_MAX_OPTIONS),
  tags: z
    .array(z.string().min(1).max(MANAGE_SUGGESTION_OPTION_MAX_LENGTH))
    .min(1)
    .max(MANAGE_SUGGESTION_MAX_TAGS),
}) satisfies z.ZodType<ManageTagSuggestionsRequest>

const decisionResponseSchema = z.object({
  answers: z.record(z.string(), z.object({ noul: z.number().min(0).max(1) })),
})

function getDecisionModelConfig() {
  const endpoint = process.env.CHAT_DECISION_MODEL_ENDPOINT
  const apiKey = process.env.CHAT_DECISION_MODEL_API_KEY
  return endpoint && apiKey ? { endpoint, apiKey } : null
}

export function areTagSuggestionsConfigured() {
  return getDecisionModelConfig() !== null
}

/**
 * Asks the decision model for the probability that each existing tag fits.
 * In contrast to a text model, it cannot invent tags, and the probability
 * allows weak matches to be left out.
 */
export async function suggestTags(
  { name, content, options, tags }: ManageTagSuggestionsRequest,
  { abortSignal }: { abortSignal?: AbortSignal } = {}
): Promise<ManageTagSuggestions> {
  const config = getDecisionModelConfig()
  if (!config) throw new Error('The decision model is not configured')

  const batches = Array.from(
    { length: Math.ceil(tags.length / TAGS_PER_REQUEST) },
    (_, ix) => tags.slice(ix * TAGS_PER_REQUEST, (ix + 1) * TAGS_PER_REQUEST)
  )
  const matches = await Promise.all(
    batches.map(async (batch) => {
      const response = await fetch(config.endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'api-key': config.apiKey,
        },
        body: JSON.stringify({
          model: DECISION_MODEL,
          state: { title: name, question: content, options },
          questions: Object.fromEntries(
            batch.map((tag, ix) => [
              `tag_${ix}`,
              {
                type: 'noul',
                instructions: `A lecturer sorts teaching questions with tags. Does the tag ${JSON.stringify(tag)} fit this question?`,
                criteria: {
                  true: 'The tag names a topic, course part or property that clearly applies to the question.',
                  false:
                    'The tag does not apply, or the question does not show whether it applies.',
                },
              },
            ])
          ),
        }),
        signal: abortSignal,
      })
      if (!response.ok) {
        throw new Error(`The decision model returned HTTP ${response.status}`)
      }
      const { answers } = decisionResponseSchema.parse(await response.json())
      return batch.map((tag, ix) => {
        const answer = answers[`tag_${ix}`]
        if (!answer) throw new Error('The decision model skipped a tag')
        return { tag, probability: answer.noul }
      })
    })
  )

  return {
    tags: matches
      .flat()
      .filter(({ probability }) => probability >= MIN_PROBABILITY)
      .sort((a, b) => b.probability - a.probability)
      .slice(0, MAX_SUGGESTED_TAGS)
      .map(({ tag }) => tag),
  }
}
