import { createHash } from 'node:crypto'
import type * as DB from '@klicker-uzh/prisma/client'
import { GraphQLError } from 'graphql'
import {
  fetchKbSourceInventory,
  fetchKbSourceText,
  type KbImportedSourceItem,
  type KbMcpServerEndpoint,
  type KbSourceInventoryDeps,
  type KbSourceTextChunk,
} from './docQuerySources.js'

/**
 * Stored source types a graph may read from imported content. Web pages stay
 * out: a crawled web corpus can serve several knowledge bases, is not specific
 * to a course and would dominate its graph.
 */
export const KB_GRAPH_IMPORTED_SOURCE_TYPES = [
  'video',
  'document',
  'docx',
  'pdf',
  'slides',
]

const MAX_IMPORTED_SOURCES = 200
const MAX_IMPORTED_BYTES = 10 * 1024 * 1024
const INVENTORY_PAGE_SIZE = 200
const EXPORT_CONCURRENCY = 4
const READABLE_IDENTITY_FIELDS = new Set(['video_source_id', 'source_id'])

export interface KBGraphImportedSnapshot {
  resourceId: string
  title: string
  contentSha256: string
  blobName: string
  markdown: string
}

function importedContentError(message: string, code: string) {
  return new GraphQLError(message, { extensions: { code } })
}

/** A UUID that stays the same for one source of one KB across builds. */
export function getKBGraphImportedSourceId(
  kbId: string,
  identityField: string,
  identityValue: string
): string {
  const bytes = createHash('sha256')
    .update(`${kbId}\n${identityField}\n${identityValue}`)
    .digest()
    .subarray(0, 16)
  bytes[6] = (bytes[6]! & 0x0f) | 0x80
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-')
}

function formatSeconds(value: number): string {
  const total = Math.floor(value)
  const parts = [
    Math.floor(total / 3600),
    Math.floor(total / 60) % 60,
    total % 60,
  ]
  return parts.map((part) => String(part).padStart(2, '0')).join(':')
}

function chunkHeading(chunk: KbSourceTextChunk): string | null {
  if (chunk.startSec !== null && chunk.endSec !== null) {
    return `## ${formatSeconds(chunk.startSec)}–${formatSeconds(chunk.endSec)}`
  }
  return chunk.pageStart !== null ? `## Page ${chunk.pageStart}` : null
}

/**
 * Recording chunks repeat the transcript around them as retrieval context.
 * Read in order, that context is already covered by the neighbouring chunks, so
 * only each chunk's own excerpt is kept.
 */
function withoutRepeatedTranscript(text: string): string {
  return text.replace(
    /^Transcript context:\s[\s\S]*?^(Transcript excerpt:\s+(?=\S))/m,
    '$1'
  )
}

export function renderKBGraphImportedSource(
  title: string,
  chunks: KbSourceTextChunk[]
): string {
  const sections = [`# ${title.replace(/\s+/g, ' ').trim()}`]
  let previousHeading: string | null = null
  for (const chunk of chunks) {
    const heading = chunkHeading(chunk)
    if (heading !== null && heading !== previousHeading) sections.push(heading)
    previousHeading = heading
    sections.push(withoutRepeatedTranscript(chunk.text).trim())
  }
  return `${sections.join('\n\n')}\n`
}

async function listImportedSources(
  prisma: Pick<DB.PrismaClient, 'kBResource'>,
  server: KbMcpServerEndpoint,
  kbId: string,
  deps: KbSourceInventoryDeps
): Promise<KbImportedSourceItem[]> {
  const items: KbImportedSourceItem[] = []
  let after: string | null = null
  do {
    const page = await fetchKbSourceInventory(
      {
        server,
        kbId,
        limit: INVENTORY_PAGE_SIZE,
        after,
        sourceTypes: KB_GRAPH_IMPORTED_SOURCE_TYPES,
      },
      deps
    )
    if (page.incomplete) {
      throw importedContentError(
        'The imported content is too large for a knowledge graph.',
        'KB_GRAPH_IMPORTED_CONTENT_TOO_LARGE'
      )
    }
    if (page.unidentifiedChunks > 0) {
      throw importedContentError(
        'Some imported content has no stored source identity and cannot be read.',
        'KB_GRAPH_IMPORTED_CONTENT_UNREADABLE'
      )
    }
    // The type filter is applied by the service. One that does not know it yet
    // would return the web corpus too, so its answer is checked here.
    if (
      page.items.some(
        (item) =>
          item.sourceType === null ||
          !KB_GRAPH_IMPORTED_SOURCE_TYPES.includes(item.sourceType)
      )
    ) {
      throw new Error('Doc Query ignored the requested source types')
    }
    items.push(...page.items)
    after = page.nextCursor
  } while (after !== null)

  // Content added in the app reaches the graph through its resource already.
  const resources = await prisma.kBResource.findMany({
    where: { kbId },
    select: { id: true },
  })
  const resourceIds = new Set(resources.map((resource) => resource.id))
  return items.filter(
    (item) =>
      item.externalResourceId === null ||
      !resourceIds.has(item.externalResourceId)
  )
}

/**
 * Reads the imported recordings and documents of one KB as text snapshots. It
 * fails as a whole when any of them cannot be read completely, so a graph never
 * silently misses a source the lecturer expects in it.
 */
export async function exportKBGraphImportedSources(
  prisma: Pick<DB.PrismaClient, 'kBResource'>,
  { server, kbId }: { server: KbMcpServerEndpoint; kbId: string },
  deps: KbSourceInventoryDeps = {}
): Promise<KBGraphImportedSnapshot[]> {
  const items = await listImportedSources(prisma, server, kbId, deps)
  if (items.length > MAX_IMPORTED_SOURCES) {
    throw importedContentError(
      'The imported content is too large for a knowledge graph.',
      'KB_GRAPH_IMPORTED_CONTENT_TOO_LARGE'
    )
  }
  if (items.some((item) => !READABLE_IDENTITY_FIELDS.has(item.identityField))) {
    throw importedContentError(
      'Some imported content has no stored source identity and cannot be read.',
      'KB_GRAPH_IMPORTED_CONTENT_UNREADABLE'
    )
  }

  const snapshots: KBGraphImportedSnapshot[] = []
  let totalBytes = 0
  for (let start = 0; start < items.length; start += EXPORT_CONCURRENCY) {
    const batch = await Promise.all(
      items.slice(start, start + EXPORT_CONCURRENCY).map(async (item) => {
        const chunks = await fetchKbSourceText(
          {
            server,
            kbId,
            identityField: item.identityField,
            identityValue: item.identityValue,
          },
          deps
        )
        const markdown = renderKBGraphImportedSource(item.title, chunks)
        const contentSha256 = createHash('sha256')
          .update(markdown, 'utf8')
          .digest('hex')
        return {
          resourceId: getKBGraphImportedSourceId(
            kbId,
            item.identityField,
            item.identityValue
          ),
          title: item.title,
          contentSha256,
          blobName: `graph-sources/${kbId}/${contentSha256}.md`,
          markdown,
        }
      })
    )
    for (const snapshot of batch) {
      totalBytes += Buffer.byteLength(snapshot.markdown, 'utf8')
    }
    if (totalBytes > MAX_IMPORTED_BYTES) {
      throw importedContentError(
        'The imported content is too large for a knowledge graph.',
        'KB_GRAPH_IMPORTED_CONTENT_TOO_LARGE'
      )
    }
    snapshots.push(...batch)
  }
  return snapshots
}
