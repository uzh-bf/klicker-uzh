import {
  type ElementSourceLocator,
  type ElementSourceReference,
  getElementSourceLocatorTarget,
  isSafeElementSourceUrl,
} from '@klicker-uzh/types'
import { extractCitationIndexes } from '@klicker-uzh/util/citations'
import type { ResponseExampleSearchEvidence } from '@klicker-uzh/util/response-example-runtime'
import { TOOL_NAME_SUFFIX_LENGTH } from '../config/toolNames'
import { isFailedPersonalElementPart } from '../personalElements/failure'
import { maskCodeRegions } from '../markdown/streamingMath'
import { isVideoSourceType } from './sourceType'
import { getPublicSourceUrl } from './sourceUrl'
import type {
  ChatSource,
  ChatSourceType,
  ChatSourceVideoPassage,
} from './types'

// 99 is the largest index the two-digit marker parser and `parseCitationHref`
// accept, so it is also the citation cap: sources beyond it stay model-visible
// with a null `citation_index` instead of being dropped or renumbered.
export const MAX_SOURCES = 99
// Generated cards are bounded by their tool schema, five cards with up to 32
// sources each, so they stay outside the citation cap and keep their chips.
const MAX_CANDIDATE_SOURCES = 1_024
const EXCERPT_MAX_LENGTH = 240
const GENERIC_DOCUMENT_TITLE = 'Document'
const SANITIZED_DOCUMENT_REFERENCE_RE = /^document-[0-9a-f]{16}$/

// MCP tools are namespaced by server, e.g. `KB_doc_query` (see
// `toSafeToolName` in `services/mcpClients.ts`). Match the namespaced form or
// the bare tool name.
//
// The optional trailing group covers the disambiguation suffix `toSafeToolName`
// appends — hex characters of a sha256 — when two servers expose the same tool
// name or the namespaced name exceeds its length cap. Without it, a chatbot
// with two RAG servers would silently lose sources, citations and the friendly
// chip for whichever server got the suffix. The length comes from the same
// constant `toSafeToolName` slices the hash to, so the two cannot drift.
const DOC_QUERY_TOOL_NAME_RE = new RegExp(
  `(^|_)doc_query(_[0-9a-f]{${TOOL_NAME_SUFFIX_LENGTH}})?$`
)
const VIDEO_CLOCK_MARKER_RE =
  /\[\d{1,2}[ \t]*,[ \t]*t\.[ \t]*(?:\d{1,2}:)?[0-5]?\d:[0-5]\d\]/i

/**
 * Minimal structural shape shared by live (streamed) and persisted assistant
 * message content parts, so this module needs no import from assistant-ui or
 * the persisted-content types.
 */
export interface ChatSourcePart {
  type: string
  toolName?: string
  result?: unknown
  isError?: boolean
  /** Assistant text parts carry the answer Markdown, cited pages included. */
  text?: string
}

interface SourceCandidate {
  type: ChatSourceType
  title: string
  page?: number
  pageEnd?: number
  labeledPage?: string
  labeledPageEnd?: string
  startSec?: number
  endSec?: number
  videoPassages?: ChatSourceVideoPassage[]
  url?: string
  excerpt?: string
  elementReference?: ElementSourceReference
  dedupeKey: string
  evidence?: Omit<ResponseExampleSourceEvidence, 'citationIndex'>
}

export function getCandidateSourceKey(source: {
  candidateId?: string
  sourceId: string
}): string {
  return (
    'candidate:' +
    (source.candidateId ? source.candidateId + ':' : '') +
    source.sourceId
  )
}

export type ResponseExampleSourceEvidence = ResponseExampleSearchEvidence

export function isDocQueryToolName(toolName: string): boolean {
  return DOC_QUERY_TOOL_NAME_RE.test(toolName)
}

/**
 * Resolves a `[n]` citation marker against the message's normalized sources.
 * Valid only when `1 <= n <= sources.length` — sources are always 1-based
 * and contiguous in first-appearance order (see `normalizeSourcesFromParts`),
 * so a simple bounds check is enough; no separate lookup by `.index` is
 * needed.
 *
 * Returns `undefined` for an out-of-range marker or when the message has no
 * sources at all, in which case the caller (`CitationChip`) renders the
 * original `[n]` text instead of a citation chip.
 *
 * If this bounds rule or the numbering in `normalizeSourcesFromParts` changes,
 * update `CITATION_CONTRACT` in `lib/server/citationInstructions.ts` to match.
 * That prose is what tells the model which number to write, and no compiler
 * checks the two against each other.
 */
export function resolveCitationSource(
  index: number,
  sources: readonly ChatSource[]
): ChatSource | undefined {
  if (!Number.isInteger(index) || index < 1 || index > sources.length) {
    return undefined
  }
  return sources[index - 1]
}

export function normalizeSourcesFromParts(
  parts: readonly ChatSourcePart[]
): ChatSource[] {
  return normalizeSourceCandidatesFromParts(parts).map((candidate, index) => ({
    id: candidate.dedupeKey,
    index: index + 1,
    type: candidate.type,
    title: candidate.title,
    page: candidate.page,
    pageEnd: candidate.pageEnd,
    labeledPage: candidate.labeledPage,
    labeledPageEnd: candidate.labeledPageEnd,
    startSec: candidate.startSec,
    endSec: candidate.endSec,
    videoPassages: candidate.videoPassages,
    url: candidate.url,
    excerpt: candidate.excerpt,
    elementReference: candidate.elementReference,
  }))
}

export function normalizeResponseExampleEvidenceFromParts(
  parts: readonly ChatSourcePart[],
  referenceAnswer: string
): ResponseExampleSourceEvidence[] | null {
  // Saved examples support bare citation indexes only. Do not issue a receipt
  // for an answer whose video locators cannot be replayed by capture.
  if (VIDEO_CLOCK_MARKER_RE.test(maskCodeRegions(referenceAnswer))) return null

  const citationIndexes = [
    ...new Set(extractCitationIndexes(referenceAnswer)),
  ].sort((left, right) => left - right)
  if (citationIndexes.length === 0) return null

  const candidates = normalizeSourceCandidatesFromParts(parts)
  const evidence: ResponseExampleSourceEvidence[] = []
  for (const citationIndex of citationIndexes) {
    const candidate = candidates[citationIndex - 1]
    if (!candidate?.evidence) return null
    evidence.push({ citationIndex, ...candidate.evidence })
  }

  return evidence
}

function normalizeSourceCandidatesFromParts(
  parts: readonly ChatSourcePart[]
): SourceCandidate[] {
  if (!Array.isArray(parts)) return []

  const candidatesByDedupeKey = new Map<string, SourceCandidate>()
  const normalizedCandidates: SourceCandidate[] = []
  let cardSourceCount = 0

  for (const part of parts) {
    const cardPart = isCandidatePart(part)
    const payloadCandidates = cardPart
      ? normalizeCandidateSources(part.result)
      : isQualifyingPart(part)
        ? normalizeDocQuerySources(part.result)
        : []

    for (const candidate of payloadCandidates) {
      const dedupeKey = candidate.dedupeKey
      const existing = candidatesByDedupeKey.get(dedupeKey)
      if (existing) {
        mergeVideoPassages(existing, candidate)
        continue
      }
      if (cardPart) {
        if (cardSourceCount >= MAX_CANDIDATE_SOURCES) continue
        cardSourceCount += 1
      } else if (normalizedCandidates.length - cardSourceCount >= MAX_SOURCES) {
        continue
      }

      candidatesByDedupeKey.set(dedupeKey, candidate)
      normalizedCandidates.push(candidate)
    }
  }

  return normalizedCandidates
}

function mergeVideoPassages(
  existing: SourceCandidate,
  repeated: SourceCandidate
): void {
  if (existing.type !== 'video' || repeated.type !== 'video') return

  const passages = [...(existing.videoPassages ?? [])]
  const seen = new Set(passages.map(videoPassageKey))
  for (const passage of repeated.videoPassages ?? []) {
    const key = videoPassageKey(passage)
    if (seen.has(key)) continue
    seen.add(key)
    passages.push(passage)
  }
  existing.videoPassages = passages
}

function videoPassageKey(passage: ChatSourceVideoPassage): string {
  return `${passage.startSec}|${passage.endSec ?? ''}|${passage.excerpt ?? ''}`
}

/**
 * Counts retrieved documents for the doc_query activity chip. Documents-mode
 * results count valid source entries with chunks, once per source document;
 * this is intentionally independent of the capped, deduplicated card list.
 */
export function countDocQueryDocuments(
  payload: Record<string, unknown>
): number {
  if (payload.mode !== 'documents') {
    return normalizeAnswerModeSources(payload).length
  }

  const rawSources = Array.isArray(payload.sources) ? payload.sources : []
  return rawSources.reduce((count, rawSource) => {
    if (
      !rawSource ||
      typeof rawSource !== 'object' ||
      Array.isArray(rawSource)
    ) {
      return count
    }

    const source = rawSource as Record<string, unknown>
    if (!getFirstChunk(source)) return count

    return count + 1
  }, 0)
}

/** Maps original source positions to the message registry without renumbering. */
export function sourceCitationIndices(
  payload: Record<string, unknown>,
  sources: readonly ChatSource[]
): Array<number | null> {
  if (!Array.isArray(payload.sources)) return []
  const indices = new Map(sources.map((source) => [source.id, source.index]))
  return payload.sources.map((source) => {
    const [normalized] = normalizeSourcesFromParts([
      {
        type: 'tool-call',
        toolName: 'doc_query',
        result: { ...payload, sources: [source] },
      },
    ])
    return normalized ? (indices.get(normalized.id) ?? null) : null
  })
}

function normalizeDocQuerySources(raw: unknown): SourceCandidate[] {
  const payload = parseDocQueryPayload(raw)
  if (!payload || 'error' in payload) return []
  return payload.mode === 'documents'
    ? normalizeDocumentsModeSources(payload)
    : normalizeAnswerModeSources(payload)
}

function isCandidatePart(
  part: ChatSourcePart
): part is ChatSourcePart & { toolName: string; result: unknown } {
  const toolName = part.toolName === 'generate_cards' ? 'generate_cards' : null
  return (
    part.type === 'tool-call' &&
    toolName !== null &&
    !part.isError &&
    !isFailedPersonalElementPart(part, toolName) &&
    part.result !== undefined &&
    part.result !== null
  )
}

function isQualifyingPart(
  part: ChatSourcePart
): part is ChatSourcePart & { toolName: string; result: unknown } {
  return (
    part.type === 'tool-call' &&
    typeof part.toolName === 'string' &&
    isDocQueryToolName(part.toolName) &&
    !part.isError &&
    part.result !== undefined &&
    part.result !== null
  )
}

function normalizeCandidateSources(raw: unknown): SourceCandidate[] {
  if (!raw || typeof raw !== 'object') return []
  const values = (raw as { candidates?: unknown }).candidates
  if (!Array.isArray(values)) return []

  return values.flatMap((candidate) => {
    if (!candidate || typeof candidate !== 'object') return []
    const candidateValue = candidate as {
      candidateId?: unknown
      sources?: unknown
    }
    const candidateId = cleanString(candidateValue.candidateId)
    const sources = candidateValue.sources
    if (!Array.isArray(sources)) return []
    if (!candidateId) return []

    return normalizeCandidateReferenceValues(candidateId, sources)
  })
}

function normalizeCandidateReferenceValues(
  candidateId: string,
  values: unknown[]
): SourceCandidate[] {
  const references: ElementSourceReference[] = []
  const legacy = new Map<
    string,
    {
      title: string
      url?: string
      chunkIds: string[]
      pages: Array<{ page: number }>
    }
  >()

  for (const rawSource of values) {
    if (!rawSource || typeof rawSource !== 'object') continue
    const source = rawSource as Record<string, unknown>
    const sourceId = cleanString(source.sourceId)
    if (!sourceId) continue

    const chunkIds = cleanStringArray(source.chunkIds)
    const kind =
      source.kind === 'WEB'
        ? 'WEB'
        : source.kind === 'DOCUMENT'
          ? 'DOCUMENT'
          : undefined
    const title = cleanString(source.title)
    const locators = normalizeElementLocators(source.locators)
    if (kind && title && chunkIds.length > 0 && locators) {
      const canonicalUrl = cleanSafeUrl(source.canonicalUrl)
      references.push({
        sourceId,
        kind,
        title,
        ...(canonicalUrl ? { canonicalUrl } : {}),
        chunkIds,
        locators,
      })
      continue
    }

    const chunkId = cleanString(source.chunkId)
    if (!chunkId) continue
    const rawUrl = cleanSafeUrl(source.url)
    const existing = legacy.get(sourceId)
    const entry = existing ?? {
      title: title ?? sourceId,
      ...(rawUrl ? { url: rawUrl } : {}),
      chunkIds: [],
      pages: [],
    }
    entry.chunkIds.push(chunkId)
    const page = cleanPage(source.page)
    if (page !== undefined) entry.pages.push({ page })
    legacy.set(sourceId, entry)
  }

  for (const [sourceId, source] of legacy) {
    const pages = [...new Set(source.pages.map(({ page }) => page))].sort(
      (left, right) => left - right
    )
    const kind =
      pages.length > 0 || isPdfSourceUrl(source.url) ? 'DOCUMENT' : 'WEB'
    references.push({
      sourceId,
      kind,
      title: source.title,
      ...(source.url ? { canonicalUrl: source.url } : {}),
      chunkIds: [...new Set(source.chunkIds)],
      locators:
        kind === 'DOCUMENT'
          ? pages.map((page) => ({
              type: 'PAGE_RANGE' as const,
              pageFrom: page,
              pageTo: page,
            }))
          : source.url
            ? [{ type: 'WEB_ANCHOR' as const, url: source.url }]
            : [],
    })
  }

  return references.map((reference) => {
    const firstPage = reference.locators.find(
      (locator) => locator.type === 'PAGE_RANGE'
    )
    const firstTarget = reference.locators
      .map((locator) => getElementSourceLocatorTarget(reference, locator))
      .find(Boolean)
    return {
      type: reference.kind === 'DOCUMENT' ? 'document' : 'link',
      title: reference.title,
      ...(firstPage?.type === 'PAGE_RANGE'
        ? {
            page: firstPage.pageFrom,
            ...(firstPage.labelFrom
              ? { labeledPage: firstPage.labelFrom }
              : {}),
          }
        : {}),
      ...(firstTarget ? { url: firstTarget } : {}),
      elementReference: reference,
      dedupeKey: getCandidateSourceKey({
        candidateId,
        sourceId: reference.sourceId,
      }),
    }
  })
}

function isPdfSourceUrl(url: string | undefined) {
  if (!url) return false
  try {
    return new URL(url).pathname.toLowerCase().endsWith('.pdf')
  } catch {
    return false
  }
}

function cleanStringArray(value: unknown) {
  if (!Array.isArray(value)) return []
  const strings = value.flatMap((item) => {
    const cleaned = cleanString(item)
    return cleaned ? [cleaned] : []
  })
  return strings.length === value.length ? [...new Set(strings)] : []
}

function cleanSafeUrl(value: unknown) {
  const url = cleanString(value)
  return url && isSafeElementSourceUrl(url) ? url : undefined
}

function normalizeElementLocators(
  value: unknown
): ElementSourceLocator[] | undefined {
  if (!Array.isArray(value)) return undefined
  const locators: ElementSourceLocator[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') return undefined
    const locator = raw as Record<string, unknown>
    if (locator.type === 'PAGE_RANGE') {
      const pageFrom = cleanPage(locator.pageFrom)
      const pageTo = cleanPage(locator.pageTo)
      if (pageFrom === undefined || pageTo === undefined || pageTo < pageFrom) {
        return undefined
      }
      locators.push({
        type: 'PAGE_RANGE',
        pageFrom,
        pageTo,
        ...(cleanString(locator.labelFrom)
          ? { labelFrom: cleanString(locator.labelFrom) }
          : {}),
        ...(cleanString(locator.labelTo)
          ? { labelTo: cleanString(locator.labelTo) }
          : {}),
      })
    } else if (locator.type === 'WEB_ANCHOR') {
      const url = cleanSafeUrl(locator.url)
      if (!url) return undefined
      locators.push({
        type: 'WEB_ANCHOR',
        url,
        ...(cleanString(locator.label)
          ? { label: cleanString(locator.label) }
          : {}),
      })
    } else {
      return undefined
    }
  }
  return locators
}

/**
 * Tolerates the raw MCP CallToolResult envelope (what @ai-sdk/mcp returns
 * when no outputSchema is configured), an already-parsed doc_query payload,
 * and its JSON-string form; never throws on garbage/truncated JSON.
 *
 * Exported because "no payload at all" and "a payload that reports zero
 * sources" mean different things to a caller: the live tool-call parts carry
 * `'Loading...'`/`'Executing...'` placeholder strings while a call is in
 * flight (see `hooks/useChatResponse.ts`), and those must not be mistaken for
 * a search that genuinely came back empty.
 */
export function parseDocQueryPayload(
  raw: unknown
): Record<string, unknown> | undefined {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const envelope = raw as Record<string, unknown>

    if (Array.isArray(envelope.content)) {
      if (
        envelope.structuredContent &&
        typeof envelope.structuredContent === 'object' &&
        !Array.isArray(envelope.structuredContent)
      ) {
        return parseStructuredContent(
          envelope.structuredContent as Record<string, unknown>
        )
      }

      const textItem = envelope.content.find(
        (item): item is Record<string, unknown> =>
          !!item &&
          typeof item === 'object' &&
          (item as Record<string, unknown>).type === 'text'
      )
      return textItem ? parseJsonObject(textItem.text) : undefined
    }

    return envelope
  }

  return parseJsonObject(raw)
}

function parseStructuredContent(
  raw: Record<string, unknown>
): Record<string, unknown> {
  // FastMCP may wrap the JSON tool result as `{ result: '<json>' }` inside
  // the MCP envelope. Unwrap that layer before source normalization; direct
  // structured payloads remain supported for clients that do not wrap them.
  const nested = parseDocQueryPayload(raw.result)
  return nested ?? raw
}

function parseJsonObject(raw: unknown): Record<string, unknown> | undefined {
  if (typeof raw !== 'string') return undefined
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

// doc_query answer mode may report any field as the literal string "N/A"
// instead of omitting it.
function isNAValue(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toUpperCase() === 'N/A'
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== 'string' || isNAValue(value)) return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function cleanEvidence(
  source: Record<string, unknown>,
  chunk?: Record<string, unknown>
): Omit<ResponseExampleSourceEvidence, 'citationIndex'> | undefined {
  const sourceId =
    cleanString(chunk?.source_id) ?? cleanString(source.source_id)
  const chunkId = cleanString(chunk?.chunk_id) ?? cleanString(source.chunk_id)
  const contentHash =
    cleanString(chunk?.content_hash) ?? cleanString(source.content_hash)
  const citationAnchor =
    cleanString(chunk?.citation_anchor) ?? cleanString(source.citation_anchor)
  if (
    !sourceId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      sourceId
    ) ||
    !chunkId ||
    chunkId.length > 256 ||
    !contentHash ||
    !/^[0-9a-f]{64}$/.test(contentHash) ||
    !citationAnchor ||
    citationAnchor.length > 1_024
  ) {
    return undefined
  }

  return { sourceId, chunkId, contentHash, citationAnchor }
}

// page_number may arrive as a number or a numeric string.
function cleanPage(value: unknown): number | undefined {
  if (isNAValue(value)) return undefined
  if (typeof value === 'number')
    return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return undefined
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function cleanSeconds(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : undefined
  }
  if (typeof value !== 'string') return undefined

  const trimmed = value.trim()
  if (!trimmed) return undefined
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

function cleanVideoRange(source: Record<string, unknown>): {
  startSec?: number
  endSec?: number
} {
  const startSec = cleanSeconds(source.start_sec)
  const endCandidate = cleanSeconds(source.end_sec)
  const endSec =
    endCandidate !== undefined &&
    (startSec === undefined || endCandidate >= startSec)
      ? endCandidate
      : undefined

  return { startSec, endSec }
}

function getVideoPassages(
  rawChunks: readonly unknown[]
): ChatSourceVideoPassage[] {
  const passages: ChatSourceVideoPassage[] = []
  for (const rawChunk of rawChunks) {
    if (!isChunkRecord(rawChunk)) continue
    const { startSec, endSec } = cleanVideoRange(rawChunk)
    if (startSec === undefined) continue
    passages.push({
      startSec,
      endSec,
      excerpt: truncateExcerpt(cleanString(rawChunk.content)),
    })
  }
  return passages
}

function lastPathSegment(value: string): string | undefined {
  const withoutQuery = value.split(/[?#]/)[0]
  const segments = withoutQuery.split('/').filter(Boolean)
  const last = segments[segments.length - 1]
  if (!last) return undefined
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}

// Resource ingestion gateways are machine-to-machine fetch endpoints, never
// participant source links, even when exposed through a public API hostname.
export function isIngestionReference(value: string | undefined): boolean {
  if (!value) return false
  try {
    const url = new URL(value)
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
    return (
      hostname.endsWith('.svc') ||
      hostname.endsWith('.svc.cluster.local') ||
      url.pathname.startsWith('/api/ingestion/resources/')
    )
  } catch {
    return false
  }
}

function isUrlLike(value: string): boolean {
  return /^https?:\/\//i.test(value)
}

function hasFileExtension(value: string): boolean {
  return /\.[a-z0-9]{1,8}$/i.test(value)
}

function isSanitizedDocumentReference(value: string | undefined): boolean {
  return value !== undefined && SANITIZED_DOCUMENT_REFERENCE_RE.test(value)
}

// One shared guard for the chunk shape, so the reader and the page-envelope
// helper cannot drift apart on what counts as a chunk record.
function isChunkRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function getFirstChunk(
  source: Record<string, unknown>
): Record<string, unknown> | undefined {
  const rawChunks = Array.isArray(source.chunks) ? source.chunks : []
  const firstChunk = rawChunks[0]
  return isChunkRecord(firstChunk) ? firstChunk : undefined
}

/**
 * The page envelope of one source's retrieved chunks.
 *
 * The payload carries no relevance score or rank (see the doc_query payload
 * contract), so the lowest and highest page across the chunks is a lossless
 * summary of the material retrieval returned. `page` keeps its meaning as the
 * navigation anchor and is the lowest physical page; `pageEnd` is only set
 * when retrieval spans more than one page. A printed page label is free-form
 * ("Kapitel IV", "S. 8"), so `labeledPageEnd` is only derived when every
 * chunk label is a plain integer, and the first label is kept as a fallback
 * whenever a range cannot be formed.
 */
function getPageEnvelope(rawChunks: readonly unknown[]): {
  page?: number
  pageEnd?: number
  labeledPage?: string
  labeledPageEnd?: string
} {
  const pages: number[] = []
  const labels: string[] = []

  for (const rawChunk of rawChunks) {
    if (!isChunkRecord(rawChunk)) continue
    const page = cleanPage(rawChunk.page_number)
    if (page !== undefined) pages.push(page)
    const label = cleanString(rawChunk.labeled_page_number)
    if (label !== undefined) labels.push(label)
  }

  // A chunk set is bounded by the retrieval payload, not by this module, so
  // the extremes are taken in one pass rather than by spreading the array into
  // `Math.min`/`Math.max`, which would throw a `RangeError` on a very large set
  // and abort normalization of every source instead of degrading one card.
  let page: number | undefined
  let maxPage: number | undefined
  for (const value of pages) {
    page = page === undefined ? value : Math.min(page, value)
    maxPage = maxPage === undefined ? value : Math.max(maxPage, value)
  }

  // NaN marks a label that is not a plain integer, so `every` over the numbers
  // decides whether the set can carry a range at all.
  const labelNumbers = labels.map((label) =>
    /^\d+$/.test(label) ? Number(label) : Number.NaN
  )
  const numberedLabels =
    labels.length > 0 && labelNumbers.every((value) => Number.isFinite(value))

  let labeledPage = labels[0]
  let labeledPageEnd: string | undefined
  if (numberedLabels) {
    let lowest = Number.POSITIVE_INFINITY
    let highest = Number.NEGATIVE_INFINITY
    let lowestIndex = 0
    let highestIndex = 0
    for (const [index, value] of labelNumbers.entries()) {
      if (value < lowest) {
        lowest = value
        lowestIndex = index
      }
      if (value > highest) {
        highest = value
        highestIndex = index
      }
    }
    // `numberedLabels` already proves the array is non-empty and every entry
    // finite, so the loop always leaves `lowestIndex` on a real label.
    labeledPage = labels[lowestIndex]
    const highestLabel = labels[highestIndex]
    if (highest > lowest && highestLabel !== undefined) {
      labeledPageEnd = highestLabel
    }
  }

  return {
    page,
    pageEnd:
      maxPage !== undefined && page !== undefined && maxPage > page
        ? maxPage
        : undefined,
    labeledPage,
    labeledPageEnd,
  }
}

function truncateExcerpt(value: string | undefined): string | undefined {
  if (!value) return undefined
  if (value.length <= EXCERPT_MAX_LENGTH) return value
  return `${value.slice(0, EXCERPT_MAX_LENGTH).trimEnd()}…`
}

// Case-insensitive, tolerant of whatever a source/reference type label the
// doc_query pipeline sends; a URL with no file name reads as a plain link
// rather than a document.
function inferSourceType(
  typeHint: string | undefined,
  url: string | undefined
): ChatSourceType {
  const lower = (typeHint ?? '').toLowerCase()
  if (isVideoSourceType(typeHint)) return 'video'
  if (
    lower.includes('image') ||
    lower.includes('figure') ||
    lower.includes('img')
  )
    return 'image'
  if (url) {
    const fileName = lastPathSegment(url)
    if (!fileName || !hasFileExtension(fileName)) return 'link'
  }
  return 'document'
}

function buildDedupeKey(params: {
  url?: string
  title: string
  page?: number
  labeledPage?: string
  startSec?: number
  endSec?: number
}): string {
  const { url, title, page, labeledPage, startSec, endSec } = params
  // Deliberately keyed on the start page/label, never on the retrieved range:
  // two doc_query calls for the same resource can return overlapping but
  // different chunk sets, and keying on the envelope would then split one
  // document into duplicate cards. `page` is the lowest retrieved page, so it
  // is stable for the same resource even when the first chunk changes.
  const base = url
    ? `url:${url}|${page ?? ''}|${labeledPage ?? ''}`
    : `title:${title}|${page ?? ''}|${labeledPage ?? ''}`
  return startSec === undefined && endSec === undefined
    ? base
    : `${base}|${startSec ?? ''}|${endSec ?? ''}`
}

function normalizeAnswerModeSources(
  payload: Record<string, unknown>
): SourceCandidate[] {
  const rawSources = Array.isArray(payload.sources) ? payload.sources : []
  const candidates: SourceCandidate[] = []

  for (const rawSource of rawSources) {
    if (!rawSource || typeof rawSource !== 'object') continue
    const source = rawSource as Record<string, unknown>

    const rawUrl = cleanString(source.source_url)
    // Only an http(s) value becomes a link target, matching the `isUrlLike`
    // gate documents mode already applies to `reference`. This payload comes
    // from an external RAG service over uploaded course documents, so it is
    // untrusted input that reaches an `href` directly. React 19 does neuter a
    // `javascript:` href on its own, so this is a second line rather than the
    // only one — it also keeps relative paths and other schemes from
    // rendering as links that go nowhere useful from this origin. The raw
    // value still feeds the title and type fallbacks.
    const ingestionReference = isIngestionReference(rawUrl)
    const url =
      rawUrl && isUrlLike(rawUrl) && !ingestionReference ? rawUrl : undefined
    const fileName = cleanString(source.file_name)
    const expert = cleanString(source.expert)
    // Title fallback chain: display name -> file_name -> URL path -> expert
    // name -> skip (no usable title/url means the entry is useless to show).
    const title =
      cleanString(source.display_name) ??
      fileName ??
      (rawUrl && !ingestionReference ? lastPathSegment(rawUrl) : undefined) ??
      expert
    if (!title) continue

    const page = cleanPage(source.page_number)
    const labeledPage = cleanString(source.labeled_page_number)
    const type = inferSourceType(cleanString(source.source_type), rawUrl)

    candidates.push({
      type,
      title,
      page,
      labeledPage,
      url: getPublicSourceUrl(url),
      evidence: cleanEvidence(source),
      dedupeKey: buildDedupeKey({
        url: ingestionReference ? rawUrl : url,
        title,
        page,
        labeledPage,
      }),
    })
  }

  return candidates
}

function normalizeDocumentsModeSources(
  payload: Record<string, unknown>
): SourceCandidate[] {
  const rawSources = Array.isArray(payload.sources) ? payload.sources : []
  const candidates: SourceCandidate[] = []

  for (const rawSource of rawSources) {
    if (!rawSource || typeof rawSource !== 'object') continue
    const source = rawSource as Record<string, unknown>

    const reference = cleanString(source.reference)
    const firstChunk = getFirstChunk(source)
    const explicitTitle =
      cleanString(source.title) ??
      cleanString(source.display_name) ??
      cleanString(source.file_name)
    const ingestionReference = isIngestionReference(reference)
    const sanitizedDocumentReference = isSanitizedDocumentReference(reference)
    const referenceIsUrl = reference ? isUrlLike(reference) : false
    const url = referenceIsUrl && !ingestionReference ? reference : undefined

    // Title fallback: explicit title -> (if reference is a URL) a short name
    // derived from its last path segment -> a generic document label for a
    // sanitized opaque identity with chunks -> raw reference -> skip. An
    // unnamed ingestion reference is never a source: its retrieval still
    // renders from the raw payload, but it must not become a citation.
    const title =
      explicitTitle ??
      (ingestionReference
        ? undefined
        : sanitizedDocumentReference
          ? firstChunk
            ? GENERIC_DOCUMENT_TITLE
            : undefined
          : referenceIsUrl && reference
            ? (lastPathSegment(reference) ?? reference)
            : reference)
    if (!title) continue

    const excerpt = truncateExcerpt(cleanString(firstChunk?.content))
    const rawChunks = Array.isArray(source.chunks) ? source.chunks : []
    const { page, pageEnd, labeledPage, labeledPageEnd } =
      getPageEnvelope(rawChunks)
    const { startSec, endSec } = cleanVideoRange(firstChunk ?? {})

    const typeHint = [
      cleanString(source.source_type),
      cleanString(source.reference_type),
    ]
      .filter((part): part is string => Boolean(part))
      .join(' ')
    const type = inferSourceType(typeHint, url)
    const videoPassages =
      type === 'video' ? getVideoPassages(rawChunks) : undefined

    candidates.push({
      type,
      title,
      page,
      pageEnd,
      labeledPage,
      labeledPageEnd,
      url: getPublicSourceUrl(source.source_url) ?? getPublicSourceUrl(url),
      excerpt,
      startSec,
      endSec,
      videoPassages,
      evidence: cleanEvidence(source, firstChunk),
      dedupeKey: buildDedupeKey({
        // Non-link references still identify distinct resources with the same title.
        url: reference,
        title,
        page,
        labeledPage,
        startSec,
        endSec,
      }),
    })
  }

  return candidates
}
