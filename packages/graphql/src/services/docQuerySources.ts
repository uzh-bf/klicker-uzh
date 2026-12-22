import { createHash } from 'node:crypto'
import {
  assertDocQueryTransportSecurity,
  createDocQueryMcpClient,
  type DocQueryMcpClient,
  type DocQueryMcpClientOptions,
  isDocQuerySessionNotFound,
  resolveDocQueryScopedRoute,
  signDocQueryScopeToken,
} from '@klicker-uzh/doc-query-client'
import { safeDecrypt } from '@klicker-uzh/util'

export const KB_SOURCES_TOOL_NAME = 'doc_query_sources'
export const KB_SOURCE_TEXT_TOOL_NAME = 'doc_query_source_text'
export const KB_SOURCES_REQUEST_TIMEOUT_MS = 30_000

export interface KbMcpServerEndpoint {
  id: string
  url: string | null
  authType: string
  authSecret?: string | null
  isActive?: boolean
}

export interface KbImportedSourceItem {
  id: string
  /** The stored field and value that identify the source's chunks. */
  identityField: string
  identityValue: string
  /**
   * Provenance recorded by the writing lane: the app-managed ingestion API
   * stores the KB resource id here, while operator imports either store their
   * own marker or nothing at all. Kept internal; the resolver decides the
   * user-facing origin by matching it against the knowledge base resources.
   */
  externalResourceId: string | null
  title: string
  sourceType: string | null
  sourceUrl: string | null
  ingestedAt: Date | null
  observedAt: Date | null
  chunkCount: number
}

export interface KbImportedSourceInventory {
  items: KbImportedSourceItem[]
  nextCursor: string | null
  totalSourcesInScan: number
  incomplete: boolean
  unidentifiedChunks: number
}

export interface KbSourceTextChunk {
  text: string
  startSec: number | null
  endSec: number | null
  pageStart: number | null
}

export interface KbSourceInventoryDeps {
  createClient?: (
    options: DocQueryMcpClientOptions
  ) => Promise<DocQueryMcpClient>
  decryptSecret?: (secret: string) => string
  signScopeToken?: typeof signDocQueryScopeToken
}

export class DocQueryInventoryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DocQueryInventoryError'
  }
}

function toNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

function parseDateOrNull(value: unknown): Date | null {
  const raw = toNonEmptyString(value)
  if (raw === null) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}

function toNonNegativeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
  }
  return value
}

function parseToolResultText(result: unknown): unknown {
  if (result === null || typeof result !== 'object') {
    throw new DocQueryInventoryError('Invalid Doc Query tool result')
  }
  const { content } = result as { content?: unknown }
  if (!Array.isArray(content)) {
    throw new DocQueryInventoryError('Invalid Doc Query tool result')
  }
  const textBlock = content.find(
    (block): block is { type: 'text'; text: string } =>
      block !== null &&
      typeof block === 'object' &&
      (block as { type?: unknown }).type === 'text' &&
      typeof (block as { text?: unknown }).text === 'string'
  )
  if (!textBlock) {
    throw new DocQueryInventoryError('Invalid Doc Query tool result')
  }
  try {
    return JSON.parse(textBlock.text)
  } catch {
    throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
  }
}

function parseInventory(payload: unknown): KbImportedSourceInventory {
  if (
    payload === null ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
  }
  const record = payload as Record<string, unknown>
  const error = toNonEmptyString(record.error)
  if (error !== null) {
    throw new DocQueryInventoryError(
      `Doc Query source inventory failed: ${error}`
    )
  }
  if (!Array.isArray(record.sources)) {
    throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
  }
  const items = record.sources.map((raw): KbImportedSourceItem => {
    if (raw === null || typeof raw !== 'object') {
      throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
    }
    const source = raw as Record<string, unknown>
    const identityField = toNonEmptyString(source.identity_field)
    const identityValue = toNonEmptyString(source.identity_value)
    if (identityField === null || identityValue === null) {
      throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
    }
    const chunkCount = toNonNegativeInt(source.chunk_count)
    if (chunkCount < 1) {
      throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
    }
    return {
      id: createHash('sha256')
        .update(`${identityField}\n${identityValue}`)
        .digest('hex'),
      identityField,
      identityValue,
      externalResourceId: toNonEmptyString(source.external_resource_id),
      title: toNonEmptyString(source.title) ?? identityValue,
      sourceType: toNonEmptyString(source.source_type),
      sourceUrl: toNonEmptyString(source.source_url),
      ingestedAt: parseDateOrNull(source.ingested_at),
      observedAt: parseDateOrNull(source.observed_at),
      chunkCount,
    }
  })
  const truncated = record.truncated
  if (typeof truncated !== 'boolean') {
    throw new DocQueryInventoryError('Malformed Doc Query inventory payload')
  }
  return {
    items,
    nextCursor: toNonEmptyString(record.next_cursor),
    totalSourcesInScan: toNonNegativeInt(record.total_sources_in_scan),
    incomplete: truncated,
    unidentifiedChunks: toNonNegativeInt(record.unidentified_chunks),
  }
}

function toNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function parseSourceTextPage(payload: unknown): {
  chunks: KbSourceTextChunk[]
  contentSha256: string
  totalChunks: number
  nextCursor: string | null
} {
  const malformed = () =>
    new DocQueryInventoryError('Malformed Doc Query source text payload')
  if (
    payload === null ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw malformed()
  }
  const record = payload as Record<string, unknown>
  const error = toNonEmptyString(record.error)
  if (error !== null) {
    throw new DocQueryInventoryError(`Doc Query source text failed: ${error}`)
  }
  const contentSha256 = toNonEmptyString(record.content_sha256)
  if (!Array.isArray(record.chunks) || contentSha256 === null) {
    throw malformed()
  }
  return {
    chunks: record.chunks.map((raw): KbSourceTextChunk => {
      const chunk = (raw ?? {}) as Record<string, unknown>
      const text = toNonEmptyString(chunk.text)
      if (text === null) throw malformed()
      return {
        text,
        startSec: toNumberOrNull(chunk.start_sec),
        endSec: toNumberOrNull(chunk.end_sec),
        pageStart: toNumberOrNull(chunk.page_start),
      }
    }),
    contentSha256,
    totalChunks: toNonNegativeInt(record.total_chunks),
    nextCursor: toNonEmptyString(record.next_cursor),
  }
}

/**
 * Runs `read` on one scoped doc-query client that is always closed. A
 * session-lost HTTP 404 is retried exactly once with a fresh client because the
 * initialize handshake is what re-establishes the session.
 */
async function withKbDocQueryClient<T>(
  {
    server,
    kbId,
    sourceText = false,
  }: { server: KbMcpServerEndpoint; kbId: string; sourceText?: boolean },
  {
    createClient = createDocQueryMcpClient,
    decryptSecret = safeDecrypt,
    signScopeToken = signDocQueryScopeToken,
  }: KbSourceInventoryDeps,
  read: (
    callTool: (name: string, args: Record<string, unknown>) => Promise<unknown>
  ) => Promise<T>
): Promise<T> {
  const serverUrl = server.url
  if (!serverUrl) {
    throw new DocQueryInventoryError('KB MCP server has no URL')
  }

  // All three deployment variables absent keeps the stored transport bearer;
  // a bound scoped route mints a fresh scope token per HTTP request and never
  // reads the stored credential, so a database URL or credential edit cannot
  // redirect or weaken the inventory call.
  const scopedTarget = resolveDocQueryScopedRoute(server)
  assertDocQueryTransportSecurity(scopedTarget?.href ?? serverUrl)

  const signToken: typeof signDocQueryScopeToken = sourceText
    ? (options) => signScopeToken({ ...options, sourceText: true })
    : signScopeToken
  let clientOptions: DocQueryMcpClientOptions
  if (scopedTarget) {
    clientOptions = {
      url: scopedTarget.href,
      scoped: { target: scopedTarget, kbIds: [kbId], signToken },
    }
  } else {
    clientOptions = {
      url: serverUrl,
      authorization:
        server.authType === 'bearer' && server.authSecret
          ? decryptSecret(server.authSecret)
          : undefined,
      scopeToken: await signToken({ kbIds: [kbId] }),
    }
  }

  const runOnce = async (): Promise<T> => {
    const handle = await createClient(clientOptions)
    try {
      return await read(async (name, args) =>
        parseToolResultText(
          await handle.client.callTool({ name, arguments: args }, undefined, {
            timeout: KB_SOURCES_REQUEST_TIMEOUT_MS,
          })
        )
      )
    } finally {
      await handle.close().catch(() => undefined)
    }
  }

  try {
    return await runOnce()
  } catch (error) {
    if (isDocQuerySessionNotFound(error)) {
      return await runOnce()
    }
    throw error
  }
}

/** Loads the source inventory from the scoped doc-query companion tool. */
export async function fetchKbSourceInventory(
  {
    server,
    kbId,
    limit,
    after,
    sourceTypes,
  }: {
    server: KbMcpServerEndpoint
    kbId: string
    limit: number
    after?: string | null
    /** Keeps only sources of these stored types. */
    sourceTypes?: string[]
  },
  deps: KbSourceInventoryDeps = {}
): Promise<KbImportedSourceInventory> {
  return withKbDocQueryClient({ server, kbId }, deps, async (callTool) =>
    parseInventory(
      await callTool(KB_SOURCES_TOOL_NAME, {
        limit,
        ...(after ? { after } : {}),
        ...(sourceTypes ? { source_types: sourceTypes } : {}),
      })
    )
  )
}

/** Reads the complete stored text of one source, in document order. */
export async function fetchKbSourceText(
  {
    server,
    kbId,
    identityField,
    identityValue,
  }: {
    server: KbMcpServerEndpoint
    kbId: string
    identityField: string
    identityValue: string
  },
  deps: KbSourceInventoryDeps = {}
): Promise<KbSourceTextChunk[]> {
  return withKbDocQueryClient(
    { server, kbId, sourceText: true },
    deps,
    async (callTool) => {
      const chunks: KbSourceTextChunk[] = []
      let contentSha256: string | null = null
      let after: string | null = null
      do {
        const page = parseSourceTextPage(
          await callTool(KB_SOURCE_TEXT_TOOL_NAME, {
            identity_field: identityField,
            identity_value: identityValue,
            limit: 200,
            ...(after ? { after } : {}),
          })
        )
        if (contentSha256 !== null && page.contentSha256 !== contentSha256) {
          throw new DocQueryInventoryError(
            'Doc Query source changed while it was read'
          )
        }
        contentSha256 = page.contentSha256
        chunks.push(...page.chunks)
        after = page.chunks.length > 0 ? page.nextCursor : null
        if (after === null && chunks.length !== page.totalChunks) {
          throw new DocQueryInventoryError(
            'Doc Query returned an incomplete source'
          )
        }
      } while (after !== null)
      return chunks
    }
  )
}
