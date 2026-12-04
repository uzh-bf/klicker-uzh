'use client'

import type { KnowledgeGraphFocusRequest } from '@klicker-uzh/shared-components/src/knowledgeGraph/KnowledgeGraphViewer'
import type { KnowledgeGraphDataSource } from '@klicker-uzh/shared-components/src/knowledgeGraph/knowledgeGraphState'
import {
  KnowledgeGraphBuildChangedError,
  KnowledgeGraphUnavailableError,
} from '@klicker-uzh/shared-components/src/knowledgeGraph/knowledgeGraphState'
import type { KnowledgeGraphAskSelection } from '@klicker-uzh/shared-components/src/knowledgeGraph/knowledgeGraphView'
import type {
  KnowledgeGraphRelationStatus,
  KnowledgeGraphRelationType,
  KnowledgeGraphResponse,
} from '@klicker-uzh/types'
import { SelectField } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { authedFetch } from '@/src/lib/client/authedFetch'
import { useChatStore } from '@/src/stores/chatStore'
import { ChatKnowledgeGraphViewer } from './ChatKnowledgeGraphViewer'

type KnowledgeGraphFetch = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>

type PublicationStatus = 'EMPTY' | 'QUEUED' | 'PROCESSING' | 'FAILED'

const PUBLICATION_STATUSES = new Set<PublicationStatus>([
  'EMPTY',
  'QUEUED',
  'PROCESSING',
  'FAILED',
])

const RELATION_TYPES = new Set<KnowledgeGraphRelationType>([
  'prerequisite_of',
  'part_of',
  'example_of',
  'applies_to',
  'is_a',
  'has_formula',
  'has_variable',
  'decision_rule',
  'advantage_of',
  'disadvantage_of',
  'contrasts_with',
  'synonym_of',
  'related',
])

const RELATION_STATUSES = new Set<KnowledgeGraphRelationStatus>([
  'source',
  'inferred',
  'extracted',
])

type UnknownRecord = Record<string, unknown>

type GraphChoice = { id: string; name: string }

export class ChatKnowledgeGraphSelectionRequiredError extends KnowledgeGraphUnavailableError {
  constructor(readonly choices: GraphChoice[]) {
    super('Select an attached knowledge graph')
  }
}

export class ChatKnowledgeGraphUnavailableError extends KnowledgeGraphUnavailableError {
  readonly status = 409
  readonly publicationStatus?: PublicationStatus

  constructor(publicationStatus?: PublicationStatus) {
    super('Knowledge graph is not published')
    this.name = 'ChatKnowledgeGraphUnavailableError'
    this.publicationStatus = publicationStatus
  }
}

export class ChatKnowledgeGraphRequestError extends Error {
  readonly retryable: boolean
  readonly status: number

  constructor(status: number, retryable: boolean) {
    super(
      retryable
        ? 'Knowledge graph is temporarily unavailable'
        : 'Knowledge graph request failed'
    )
    this.name = 'ChatKnowledgeGraphRequestError'
    this.retryable = retryable
    this.status = status
  }
}

function knowledgeGraphUrl(
  chatbotId: string,
  operation: 'overview' | 'search' | 'neighbors',
  input?: { key: 'q' | 'nodeId'; value: string },
  kbId?: string,
  buildId?: string
): string {
  const searchParams = new URLSearchParams({ operation })
  if (kbId !== undefined) searchParams.set('kbId', kbId)
  if (buildId !== undefined) searchParams.set('buildId', buildId)
  if (input !== undefined) {
    searchParams.set(input.key, input.value)
  }
  return `/api/chatbots/${encodeURIComponent(chatbotId)}/knowledge-graph?${searchParams.toString()}`
}

async function isKnowledgeGraphDisabled(response: Response): Promise<boolean> {
  try {
    const body = (await response.json()) as { code?: unknown }
    return body.code === 'KNOWLEDGE_GRAPH_DISABLED'
  } catch {
    return false
  }
}

// The route admits one graph read per participant at a time. A read that
// meets another one still in flight, such as an answer's concept lookup, waits
// once for the slot instead of failing.
const BUSY_RETRY_MAX_WAIT_MS = 2000

async function fetchWhenAdmitted(
  url: string,
  fetcher: KnowledgeGraphFetch
): Promise<Response> {
  const response = await fetcher(url)
  if (response.status !== 429) return response
  const seconds = Number(response.headers.get('Retry-After'))
  const waitMs = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 500
  // A longer wait means a rate limit, which a retry would not lift.
  if (waitMs > BUSY_RETRY_MAX_WAIT_MS) return response
  await new Promise((resolve) => setTimeout(resolve, waitMs))
  return fetcher(url)
}

async function readKnowledgeGraphResponse(
  url: string,
  fetcher: KnowledgeGraphFetch
): Promise<KnowledgeGraphResponse> {
  const response = await fetchWhenAdmitted(url, fetcher)
  if (response.status === 409) {
    const body: unknown = await response.json().catch(() => null)
    if (isRecord(body) && body.code === 'KNOWLEDGE_GRAPH_BUILD_CHANGED') {
      throw new KnowledgeGraphBuildChangedError()
    }
    if (
      isRecord(body) &&
      body.code === 'KNOWLEDGE_GRAPH_SELECTION_REQUIRED' &&
      Array.isArray(body.choices) &&
      body.choices.every(
        (choice) =>
          isRecord(choice) &&
          typeof choice.id === 'string' &&
          typeof choice.name === 'string'
      )
    ) {
      throw new ChatKnowledgeGraphSelectionRequiredError(
        body.choices as GraphChoice[]
      )
    }
    throw new ChatKnowledgeGraphUnavailableError(
      isRecord(body) &&
        typeof body.publicationStatus === 'string' &&
        PUBLICATION_STATUSES.has(body.publicationStatus as PublicationStatus)
        ? (body.publicationStatus as PublicationStatus)
        : undefined
    )
  }
  if (response.status === 403) {
    // A disabled map is not a participation failure.
    if (!(await isKnowledgeGraphDisabled(response))) {
      useChatStore.getState().setParticipationRequired(true)
    }
    throw new ChatKnowledgeGraphRequestError(403, false)
  }
  if (!response.ok) {
    throw new ChatKnowledgeGraphRequestError(
      response.status,
      response.status === 503 || response.status === 429
    )
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new ChatKnowledgeGraphRequestError(502, false)
  }
  if (!isKnowledgeGraphResponse(body)) {
    throw new ChatKnowledgeGraphRequestError(502, false)
  }
  return body
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string'
}

function isSourceReference(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.resourceId === 'string' &&
    typeof value.title === 'string' &&
    isOptionalString(value.reference) &&
    (value.pages === undefined ||
      (Array.isArray(value.pages) &&
        value.pages.every(
          (page) => Number.isSafeInteger(page) && (page as number) > 0
        )))
  )
}

function isKnowledgeGraphNode(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    Array.isArray(value.labels) &&
    value.labels.every((label) => typeof label === 'string') &&
    typeof value.kind === 'string' &&
    typeof value.displayLabel === 'string' &&
    isOptionalString(value.summary) &&
    isOptionalString(value.content) &&
    typeof value.degree === 'number' &&
    Number.isSafeInteger(value.degree) &&
    value.degree >= 0 &&
    Array.isArray(value.sourceReferences) &&
    value.sourceReferences.every(isSourceReference)
  )
}

function isEdgeProperty(value: unknown): boolean {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
}

function isKnowledgeGraphEdge(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.source === 'string' &&
    typeof value.target === 'string' &&
    typeof value.type === 'string' &&
    typeof value.label === 'string' &&
    RELATION_TYPES.has(value.relationType as KnowledgeGraphRelationType) &&
    RELATION_STATUSES.has(
      value.relationStatus as KnowledgeGraphRelationStatus
    ) &&
    Array.isArray(value.sourceReferences) &&
    value.sourceReferences.every(isSourceReference) &&
    isRecord(value.properties) &&
    Object.values(value.properties).every(isEdgeProperty)
  )
}

export function isKnowledgeGraphResponse(
  value: unknown
): value is KnowledgeGraphResponse {
  return (
    isRecord(value) &&
    typeof value.kbId === 'string' &&
    typeof value.buildId === 'string' &&
    typeof value.isStale === 'boolean' &&
    Array.isArray(value.nodes) &&
    value.nodes.every(isKnowledgeGraphNode) &&
    Array.isArray(value.edges) &&
    value.edges.every(isKnowledgeGraphEdge) &&
    typeof value.truncated === 'boolean'
  )
}

export function createChatKnowledgeGraphDataSource(
  chatbotId: string,
  fetcher: KnowledgeGraphFetch = authedFetch,
  kbId?: string
): KnowledgeGraphDataSource {
  return {
    overview: () =>
      readKnowledgeGraphResponse(
        knowledgeGraphUrl(chatbotId, 'overview', undefined, kbId),
        fetcher
      ),
    search: (query) =>
      readKnowledgeGraphResponse(
        knowledgeGraphUrl(
          chatbotId,
          'search',
          { key: 'q', value: query },
          kbId
        ),
        fetcher
      ),
    neighbors: (nodeId, origin) =>
      readKnowledgeGraphResponse(
        knowledgeGraphUrl(
          chatbotId,
          'neighbors',
          {
            key: 'nodeId',
            value: nodeId,
          },
          origin.kbId,
          origin.buildId
        ),
        fetcher
      ),
  }
}

export function ChatKnowledgeGraphWorkspace({
  chatbotId,
  onAsk,
  onQuiz,
  focusRequest,
}: {
  chatbotId: string
  onAsk?: (selection: KnowledgeGraphAskSelection) => void
  onQuiz?: (selection: KnowledgeGraphAskSelection) => void
  focusRequest?: KnowledgeGraphFocusRequest
}) {
  const t = useTranslations('pwa.chatbot')
  const tg = useTranslations('chat.graphPanel')
  const [selection, setSelection] = useState<{
    chatbotId: string
    kbId?: string
    choices: GraphChoice[]
  }>({ chatbotId, choices: [] })
  const kbId = selection.chatbotId === chatbotId ? selection.kbId : undefined
  const choices = selection.chatbotId === chatbotId ? selection.choices : []
  const activeSource = useRef<KnowledgeGraphDataSource | null>(null)
  const dataSource = useMemo(() => {
    const source = createChatKnowledgeGraphDataSource(
      chatbotId,
      authedFetch,
      kbId
    )
    const observe = async (request: Promise<KnowledgeGraphResponse>) => {
      try {
        return await request
      } catch (error) {
        if (
          activeSource.current === wrapped &&
          error instanceof ChatKnowledgeGraphSelectionRequiredError
        ) {
          setSelection({ chatbotId, choices: error.choices })
        }
        throw error
      }
    }
    const wrapped: KnowledgeGraphDataSource = {
      overview: () => observe(source.overview()),
      search: (query) => observe(source.search(query)),
      neighbors: (nodeId, origin) => observe(source.neighbors(nodeId, origin)),
    }
    return wrapped
  }, [chatbotId, kbId])

  useLayoutEffect(() => {
    activeSource.current = dataSource
    return () => {
      activeSource.current = null
    }
  }, [dataSource])

  return (
    <section
      aria-label={tg('workspaceAriaLabel')}
      className="flex min-h-0 flex-1 flex-col gap-2 bg-[#FAFAFA] p-2"
      data-cy="chat-knowledge-graph-workspace"
    >
      {choices.length > 0 ? (
        <SelectField
          label={t('graphChoiceLabel')}
          placeholder={t('graphChoicePlaceholder')}
          data={{ cy: 'chat-knowledge-graph-choice' }}
          items={choices.map((choice) => ({
            value: choice.id,
            label: choice.name,
          }))}
          value={kbId}
          onChange={(value) =>
            setSelection({ chatbotId, kbId: value, choices })
          }
        />
      ) : null}
      {choices.length === 0 || kbId !== undefined ? (
        <ChatKnowledgeGraphViewer
          key={`${chatbotId}:${kbId ?? ''}`}
          dataSource={dataSource}
          onAsk={onAsk}
          onQuiz={onQuiz}
          focusRequest={focusRequest}
        />
      ) : null}
    </section>
  )
}
