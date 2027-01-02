'use client'

import type { KnowledgeGraphResponse } from '@klicker-uzh/types'
import { Lightbulb, ListChecks } from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { authedFetch } from '@/src/lib/client/authedFetch'
import {
  type ConceptLinkTerm,
  selectAnswerConcepts,
} from '@/src/lib/markdown/remarkConceptLinks'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import { isKnowledgeGraphResponse } from './ChatKnowledgeGraphWorkspace'

export type ChatGraphConceptContextValue = {
  chatbotId: string
  focusConcept: (response: KnowledgeGraphResponse, nodeId: string) => void
  /** Absent when the chatbot has no Quizzer mode. */
  quizConcept?: (label: string) => void
  explainConcept: (label: string) => void
}

/** Present only while the chatbot's participant concept map is enabled. */
export const ChatGraphConceptContext =
  createContext<ChatGraphConceptContextValue | null>(null)

export type ConceptMentions = {
  response: KnowledgeGraphResponse
  terms: ConceptLinkTerm[]
}

type Fetcher = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>

const MENTION_TEXT_LIMIT = 8000
const PART_SEPARATOR = '\u0000'
const MENTION_CACHE_LIMIT = 50
const MENTION_BUSY_RETRIES = 2
const MENTION_BUSY_MAX_WAIT_MS = 5000

/** The route admits one graph read per participant; wait and ask again. */
class ConceptMentionsBusyError extends Error {
  constructor(readonly retryAfterMs: number) {
    super('Concept mentions lookup is busy')
  }
}
// Finished answers do not change, so a remount or thread reload reuses the
// lookup instead of asking the graph again.
const mentionCache = new Map<string, Promise<ConceptMentions | null>>()
// The graph route admits one read per participant at a time, so a reloaded
// thread looks up its answers one after another instead of all at once.
let mentionQueue: Promise<unknown> = Promise.resolve()

const MATCH_KINDS = new Set(['label', 'alias', 'form'])

function isConceptTerm(value: unknown): value is ConceptLinkTerm {
  const match = (value as ConceptLinkTerm | null)?.match
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ConceptLinkTerm).nodeId === 'string' &&
    typeof (value as ConceptLinkTerm).text === 'string' &&
    (match === undefined || MATCH_KINDS.has(match))
  )
}

export async function readConceptMentions(
  chatbotId: string,
  text: string,
  fetcher: Fetcher = authedFetch
): Promise<ConceptMentions | null> {
  const response = await fetcher(
    `/api/chatbots/${encodeURIComponent(chatbotId)}/knowledge-graph?operation=mentions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, MENTION_TEXT_LIMIT) }),
    }
  )
  if (response.status === 429) {
    const seconds = Number(response.headers.get('Retry-After'))
    const waitMs =
      Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 1000
    // A longer wait means a rate limit, not a concurrent read; waiting would
    // only hold up the answers queued behind this one.
    if (waitMs > MENTION_BUSY_MAX_WAIT_MS) return null
    throw new ConceptMentionsBusyError(waitMs)
  }
  if (!response.ok) return null
  const body: unknown = await response.json().catch(() => null)
  if (!isKnowledgeGraphResponse(body)) return null
  const mentions = (body as { mentions?: unknown }).mentions
  if (!Array.isArray(mentions) || !mentions.every(isConceptTerm)) return null
  const nodeIds = new Set(body.nodes.map((node) => node.id))
  return {
    response: body,
    terms: mentions.filter((mention) => nodeIds.has(mention.nodeId)),
  }
}

async function readWhenAdmitted(chatbotId: string, text: string) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await readConceptMentions(chatbotId, text)
    } catch (error) {
      if (
        !(error instanceof ConceptMentionsBusyError) ||
        attempt >= MENTION_BUSY_RETRIES
      )
        return null
      await new Promise((resolve) => setTimeout(resolve, error.retryAfterMs))
    }
  }
}

function cachedConceptMentions(chatbotId: string, text: string) {
  const key = `${chatbotId}\u0000${text}`
  const cached = mentionCache.get(key)
  if (cached) return cached
  const loaded = mentionQueue
    .then(() => readWhenAdmitted(chatbotId, text))
    .catch(() => null)
  mentionQueue = loaded
  mentionCache.set(key, loaded)
  // A busy route is retried above; a failed lookup is evicted so the answer
  // asks again the next time it mounts.
  void loaded.then((value) => {
    if (value === null) mentionCache.delete(key)
  })
  if (mentionCache.size > MENTION_CACHE_LIMIT) {
    const oldest = mentionCache.keys().next().value
    if (oldest !== undefined) mentionCache.delete(oldest)
  }
  return loaded
}

/**
 * Concepts named in a finished answer. Returns null while the answer streams,
 * when the concept map is disabled, or when the lookup fails, so the answer
 * renders exactly as before.
 */
export function useConceptMentions(
  text: string,
  complete: boolean
): (ConceptMentions & ChatGraphConceptContextValue) | null {
  const context = useContext(ChatGraphConceptContext)
  const [state, setState] = useState<{
    key: string
    value: ConceptMentions | null
  } | null>(null)
  const chatbotId = context?.chatbotId
  const key =
    chatbotId && complete && text.trim() ? `${chatbotId}:${text}` : null

  useEffect(() => {
    if (key === null || chatbotId === undefined) return
    let active = true
    void cachedConceptMentions(chatbotId, text).then((value) => {
      if (active) setState({ key, value })
    })
    return () => {
      active = false
    }
  }, [chatbotId, key, text])

  const value = state?.key === key ? state.value : null
  return useMemo(
    () =>
      context === null || value === null || value.terms.length === 0
        ? null
        : { ...value, ...context },
    [context, value]
  )
}

/**
 * The confident concepts of a finished answer, from the lookups its text parts
 * already made for their links, so the strip adds no request.
 */
function useAnswerConcepts(texts: string[], complete: boolean) {
  const context = useContext(ChatGraphConceptContext)
  const chatbotId = context?.chatbotId
  const joined = texts.filter((text) => text.trim()).join(PART_SEPARATOR)
  const parts = useMemo(
    () => (joined ? joined.split(PART_SEPARATOR) : []),
    [joined]
  )
  const key =
    chatbotId && complete && joined
      ? `${chatbotId}${PART_SEPARATOR}${joined}`
      : null
  const [state, setState] = useState<{
    key: string
    value: (ConceptMentions | null)[]
  } | null>(null)

  useEffect(() => {
    if (key === null || chatbotId === undefined) return
    let active = true
    void Promise.all(
      parts.map((text) => cachedConceptMentions(chatbotId, text))
    ).then((value) => {
      if (active) setState({ key, value })
    })
    return () => {
      active = false
    }
  }, [chatbotId, key, parts])

  const lookups = state?.key === key ? state.value : null
  return useMemo(() => {
    if (context === null || lookups === null) return null
    const found = lookups.filter((lookup) => lookup !== null)
    const nodes = selectAnswerConcepts(
      found.map((lookup) => ({
        nodes: lookup.response.nodes,
        terms: lookup.terms,
      }))
    )
    if (nodes.length === 0) return null
    // Focus needs a response that holds the concept with its details.
    const responseOf = (nodeId: string) =>
      found.find((lookup) =>
        lookup.response.nodes.some((node) => node.id === nodeId)
      )?.response
    return { nodes, responseOf, ...context }
  }, [context, lookups])
}

const chipButton =
  'focus-visible:ring-ring inline-flex items-center focus-visible:outline-none focus-visible:ring-2 hover:bg-accent'

/**
 * "Concepts in this answer": up to five confident concept matches under a
 * finished answer. Each offers its place on the map, a quiz and an
 * explanation. Renders nothing without a confident match or a concept map.
 */
export function AnswerConcepts({
  texts,
  complete,
}: {
  texts: string[]
  complete: boolean
}) {
  const t = useTranslations('chat.graphPanel')
  const concepts = useAnswerConcepts(texts, complete)
  if (concepts === null) return null
  return (
    <section
      aria-label={t('answerConceptsLabel')}
      className="mt-3 flex flex-wrap items-center gap-2"
      data-cy="chat-answer-concepts"
    >
      <h3 className="text-muted-foreground text-xs font-medium">
        {t('answerConceptsLabel')}
      </h3>
      {concepts.nodes.map((node) => {
        const label = node.displayLabel
        const response = concepts.responseOf(node.id)
        return (
          <div
            key={node.id}
            className="divide-border inline-flex items-stretch divide-x overflow-hidden rounded-full border text-xs"
            data-cy="chat-answer-concept"
          >
            <button
              type="button"
              className={`${chipButton} px-3 py-1 font-medium`}
              aria-label={t('answerConceptFocus', { topic: label })}
              onClick={() =>
                response && concepts.focusConcept(response, node.id)
              }
              data-cy="chat-answer-concept-focus"
            >
              {label}
            </button>
            {concepts.quizConcept ? (
              <ChipAction
                label={t('answerConceptQuiz', { topic: label })}
                onClick={() => concepts.quizConcept?.(label)}
                dataCy="chat-answer-concept-quiz"
              >
                <ListChecks className="size-3.5" aria-hidden="true" />
              </ChipAction>
            ) : null}
            <ChipAction
              label={t('answerConceptExplain', { topic: label })}
              onClick={() => concepts.explainConcept(label)}
              dataCy="chat-answer-concept-explain"
            >
              <Lightbulb className="size-3.5" aria-hidden="true" />
            </ChipAction>
          </div>
        )
      })}
    </section>
  )
}

function ChipAction({
  label,
  onClick,
  dataCy,
  children,
}: {
  label: string
  onClick: () => void
  dataCy: string
  children: ReactNode
}) {
  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={`${chipButton} px-2`}
          aria-label={label}
          onClick={onClick}
          data-cy={dataCy}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
