import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  areTagSuggestionsConfigured,
  suggestTags,
} from '@/src/services/manageTagSuggestions'

const request = {
  task: 'tags' as const,
  name: 'Balance sheet',
  content: 'Which positions belong to the assets?',
  options: ['Cash'],
  tags: Array.from({ length: 60 }, (_, ix) => `Tag ${ix}`),
}

function stubModel(probability: (tagName: string) => number | undefined) {
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const { questions } = JSON.parse(init.body as string) as {
      questions: Record<string, { instructions: string }>
    }
    const answers = Object.fromEntries(
      Object.entries(questions).flatMap(([id, { instructions }]) => {
        const noul = probability(instructions.match(/"(.+)"/)![1]!)
        return noul === undefined ? [] : [[id, { noul }]]
      })
    )
    return Response.json({ model: 'decision-1.1', answers })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('tag suggestions', () => {
  beforeEach(() => {
    vi.stubEnv('CHAT_DECISION_MODEL_ENDPOINT', 'https://decision.test')
    vi.stubEnv('CHAT_DECISION_MODEL_API_KEY', 'key')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  test('returns clear matches across all batches, best first', async () => {
    const fetchMock = stubModel(
      (tag) => ({ 'Tag 3': 0.7, 'Tag 4': 0.5, 'Tag 55': 0.9 })[tag] ?? 0
    )
    expect(await suggestTags(request)).toEqual({ tags: ['Tag 55', 'Tag 3'] })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  test('limits the number of suggestions', async () => {
    stubModel(() => 1)
    expect((await suggestTags(request)).tags).toHaveLength(5)
  })

  test('fails when the model skips a tag', async () => {
    stubModel((tag) => (tag === 'Tag 7' ? undefined : 1))
    await expect(suggestTags(request)).rejects.toThrow()
  })

  test('is off without an endpoint and a key', async () => {
    expect(areTagSuggestionsConfigured()).toBe(true)
    vi.stubEnv('CHAT_DECISION_MODEL_API_KEY', '')
    expect(areTagSuggestionsConfigured()).toBe(false)
  })
})
