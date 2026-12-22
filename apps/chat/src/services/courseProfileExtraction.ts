import { randomUUID } from 'node:crypto'
import { createOpenAI } from '@ai-sdk/openai'
import {
  COURSE_PROFILE_BLOOM_LEVELS,
  COURSE_PROFILE_GOAL_MAX_LENGTH,
  COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH,
  COURSE_PROFILE_GRADED_WORK_RULES,
  COURSE_PROFILE_MAX_GOALS,
  COURSE_PROFILE_MAX_TOPICS,
  COURSE_PROFILE_NOTE_MAX_LENGTH,
  COURSE_PROFILE_TOPIC_MAX_LENGTH,
  COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH,
  type CourseProfileExtraction,
  type CourseProfileNote,
} from '@klicker-uzh/types'
import { generateText, type LanguageModel, tool } from 'ai'
import { z } from 'zod'
import { getChatModelRegistry } from '@/src/lib/server/chatModelRegistry'
import { renderPromptTemplate } from '@/src/lib/server/promptTemplates'
import {
  getManageAssistantOpenAIProviderOptions,
  selectManageAssistantModel,
} from '@/src/services/manageAssistantRuntime'

export const COURSE_DOCUMENT_MAX_PAGES = 60
export const COURSE_DOCUMENT_MAX_CHARACTERS = 150_000
// Shorter matches occur by chance and would make a weak quote look supported.
const MIN_QUOTE_CHARACTERS = 8
const MAX_OUTPUT_TOKENS = 32_000

export type CourseDocumentError = 'UNREADABLE' | 'NO_TEXT' | 'TOO_LONG'

export type CourseDocument = {
  pages: string[]
  /** Plain text has no pages that a lecturer could look up. */
  paginated: boolean
}

export async function readCourseDocument(
  bytes: Uint8Array,
  mediaType: 'application/pdf' | 'text/plain'
): Promise<
  | { ok: true; document: CourseDocument }
  | { ok: false; error: CourseDocumentError }
> {
  let pages: string[]
  try {
    if (mediaType === 'application/pdf') {
      const { extractText, getDocumentProxy } = await import('unpdf')
      const pdf = await getDocumentProxy(bytes)
      try {
        if (pdf.numPages > COURSE_DOCUMENT_MAX_PAGES) {
          return { ok: false, error: 'TOO_LONG' }
        }
        pages = (await extractText(pdf, { mergePages: false })).text
      } finally {
        await pdf.loadingTask.destroy()
      }
    } else {
      pages = [new TextDecoder('utf-8', { fatal: true }).decode(bytes)]
    }
  } catch {
    return { ok: false, error: 'UNREADABLE' }
  }

  if (pages.every((page) => page.trim().length === 0)) {
    return { ok: false, error: 'NO_TEXT' }
  }
  const characters = pages.reduce((sum, page) => sum + page.length, 0)
  if (characters > COURSE_DOCUMENT_MAX_CHARACTERS) {
    return { ok: false, error: 'TOO_LONG' }
  }
  return {
    ok: true,
    document: { pages, paginated: mediaType === 'application/pdf' },
  }
}

const quote = z.string().nullable()
const note = z.object({ text: z.string(), quote }).nullable()

// Lengths and counts are enforced after the call: a proposal that is slightly
// too long is still useful to a lecturer, a rejected one is not.
const proposalSchema = z.object({
  goals: z.array(
    z.object({
      module: z.string().nullable(),
      text: z.string(),
      bloomLevel: z.enum(COURSE_PROFILE_BLOOM_LEVELS).nullable(),
      quote,
    })
  ),
  topics: z.array(
    z.object({ period: z.string().nullable(), title: z.string(), quote })
  ),
  audience: note,
  examFormat: note,
  gradedWork: z.object({
    rule: z.enum(COURSE_PROFILE_GRADED_WORK_RULES),
    quote,
  }),
})
export type CourseProfileProposal = z.infer<typeof proposalSchema>

// PDF text differs from the visible text in spacing, hyphenation and
// ligatures, so quotes are compared by their letters and digits only.
function comparable(text: string) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

/** Checks every proposal against the document and brings it into profile form. */
export function buildCourseProfileExtraction(
  proposal: CourseProfileProposal,
  document: CourseDocument
): CourseProfileExtraction {
  const pages = document.pages.map(comparable)
  const unsupported: string[] = []

  const locate = (key: string, passage: string | null) => {
    const needle = comparable(passage ?? '')
    const index =
      needle.length < MIN_QUOTE_CHARACTERS
        ? -1
        : pages.findIndex((page) => page.includes(needle))
    if (index === -1) unsupported.push(key)
    return index === -1 || !document.paginated ? null : index + 1
  }

  const toNote = (
    key: 'audience' | 'examFormat',
    value: CourseProfileProposal['audience']
  ): CourseProfileNote | null => {
    const text = value?.text.trim().slice(0, COURSE_PROFILE_NOTE_MAX_LENGTH)
    if (!value || !text) return null
    return { text, sourcePage: locate(key, value.quote) }
  }

  const goals = proposal.goals
    .filter((goal) => goal.text.trim())
    .slice(0, COURSE_PROFILE_MAX_GOALS)
    .map((goal) => {
      const id = randomUUID()
      return {
        id,
        module:
          goal.module?.trim().slice(0, COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH) ||
          null,
        text: goal.text.trim().slice(0, COURSE_PROFILE_GOAL_MAX_LENGTH),
        bloomLevel: goal.bloomLevel,
        sourcePage: locate(id, goal.quote),
      }
    })
  const topics = proposal.topics
    .filter((topic) => topic.title.trim())
    .slice(0, COURSE_PROFILE_MAX_TOPICS)
    .map((topic) => {
      const id = randomUUID()
      return {
        id,
        period:
          topic.period
            ?.trim()
            .slice(0, COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH) || null,
        title: topic.title.trim().slice(0, COURSE_PROFILE_TOPIC_MAX_LENGTH),
        sourcePage: locate(id, topic.quote),
      }
    })
  const audience = toNote('audience', proposal.audience)
  const examFormat = toNote('examFormat', proposal.examFormat)
  const gradedWorkRule = proposal.gradedWork.rule
  if (gradedWorkRule !== 'STANDARD') {
    locate('gradedWorkRule', proposal.gradedWork.quote)
  }

  return {
    profile: { goals, topics, audience, examFormat, gradedWorkRule },
    unsupported,
  }
}

function createExtractionModel(): LanguageModel {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is required for course profile extraction')
  }
  const { deploymentId } = selectManageAssistantModel(getChatModelRegistry())
  return createOpenAI({ baseURL: process.env.OPENAI_BASE_URL, apiKey })(
    deploymentId
  )
}

export async function extractCourseProfile(
  document: CourseDocument,
  {
    abortSignal,
    model = createExtractionModel(),
  }: { abortSignal?: AbortSignal; model?: LanguageModel } = {}
): Promise<CourseProfileExtraction> {
  const result = await generateText({
    model,
    abortSignal,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    system: renderPromptTemplate('course-profile-extraction', {
      maxGoals: COURSE_PROFILE_MAX_GOALS,
      maxTopics: COURSE_PROFILE_MAX_TOPICS,
    }),
    prompt: JSON.stringify(
      document.pages.map((text, ix) =>
        document.paginated ? { page: ix + 1, text } : { text }
      )
    ),
    tools: {
      submit_course_profile: tool({
        description: 'Submit the proposed course profile.',
        inputSchema: proposalSchema,
      }),
    },
    toolChoice: 'required',
    providerOptions: { openai: getManageAssistantOpenAIProviderOptions() },
    // Unpublished course documents stay out of traces.
    telemetry: { isEnabled: false },
  })

  const call = result.toolCalls.find(
    ({ toolName }) => toolName === 'submit_course_profile'
  )
  const proposal = proposalSchema.safeParse(call?.input)
  if (!proposal.success) {
    throw new Error('The model returned no valid course profile')
  }
  return buildCourseProfileExtraction(proposal.data, document)
}
