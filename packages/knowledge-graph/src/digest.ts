import { createHash } from 'node:crypto'
import {
  KBResourceMaterialType,
  type PrismaClient,
} from '@klicker-uzh/prisma/client'

type KBContentDigestPrisma = Pick<
  PrismaClient,
  'kBResource' | 'kBGraphBuildSource'
>

export type KBContentDigestEntry = {
  resourceId: string
  contentSha256: string
}

/**
 * The KB's content identity: every resource a graph build is made from, pinned by
 * the content hash ingestion last published for it. A graph build covers exactly
 * the course-content resources serving RAG, so comparing digests answers "has the
 * KB moved on since this build?".
 *
 * Imported content has no resource whose change could be observed. The imported
 * sources of `graphBuildId` therefore count as current, and only a newly
 * requested build replaces them.
 *
 * Computed on demand rather than materialized on KB, so it can never drift from
 * the resources it describes.
 */
export async function readKBContentDigestEntries(
  prisma: KBContentDigestPrisma,
  kbId: string,
  graphBuildId: string
): Promise<KBContentDigestEntry[]> {
  const importedSources = await prisma.kBGraphBuildSource.findMany({
    where: { buildId: graphBuildId, isImported: true, build: { kbId } },
    select: { resourceId: true, contentSha256: true },
  })
  const resources = await prisma.kBResource.findMany({
    where: {
      kbId,
      deletedAt: null,
      // `status` belongs to the newest ingestion operation. Its predecessor can
      // still be serving while that operation is queued or processing.
      activeContentSha256: { not: null },
      // A graph covers only lecturer-curated course material, so administrative
      // uploads must not count as the KB moving on. This filter mirrors the
      // build path; without it a re-uploaded syllabus reports the graph stale
      // while its content is unchanged.
      materialType: KBResourceMaterialType.COURSE_CONTENT,
    },
    select: { id: true, activeContentSha256: true },
    orderBy: { id: 'asc' },
  })

  const resourceEntries = resources.flatMap((resource) =>
    resource.activeContentSha256 === null
      ? []
      : [
          {
            resourceId: resource.id,
            contentSha256: resource.activeContentSha256,
          },
        ]
  )
  return [...resourceEntries, ...importedSources]
}

export function hashKBContentDigestEntries(
  entries: KBContentDigestEntry[]
): string {
  const hash = createHash('sha256')

  // Entries can come from two tables, so they are ordered here to keep the
  // digest reproducible, as the graph worker does when it checks it; the
  // separators keep concatenation from aliasing across entry boundaries.
  const ordered = [...entries].sort((a, b) =>
    a.resourceId < b.resourceId ? -1 : a.resourceId > b.resourceId ? 1 : 0
  )
  for (const entry of ordered) {
    hash.update(`${entry.resourceId}:${entry.contentSha256}\n`)
  }

  return hash.digest('hex')
}

export async function computeKBContentDigest(
  prisma: KBContentDigestPrisma,
  kbId: string,
  graphBuildId: string
): Promise<string> {
  return hashKBContentDigestEntries(
    await readKBContentDigestEntries(prisma, kbId, graphBuildId)
  )
}
