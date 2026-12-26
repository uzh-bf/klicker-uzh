import type {
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphRelationType,
  KnowledgeGraphResponse,
} from '@klicker-uzh/types'

export const KNOWLEDGE_GRAPH_MIN_ZOOM = 0.15
export const KNOWLEDGE_GRAPH_MAX_ZOOM = 3

export function nextKnowledgeGraphZoom(
  currentZoom: number,
  scale: number,
  minZoom = KNOWLEDGE_GRAPH_MIN_ZOOM,
  maxZoom = KNOWLEDGE_GRAPH_MAX_ZOOM
): number {
  return Math.min(maxZoom, Math.max(minZoom, currentZoom * scale))
}

export function relationshipLabels(
  edge: KnowledgeGraphEdge,
  nodes: Map<string, KnowledgeGraphNode>
): { source: string; target: string } {
  return {
    source: nodes.get(edge.source)?.displayLabel ?? edge.source,
    target: nodes.get(edge.target)?.displayLabel ?? edge.target,
  }
}

/** Symmetric relation types; views draw them without a direction. */
export const SYMMETRIC_RELATION_TYPES = [
  'contrasts_with',
  'synonym_of',
] as const satisfies readonly KnowledgeGraphRelationType[]

export function isSymmetricRelationType(
  relationType: KnowledgeGraphRelationType
): boolean {
  return (SYMMETRIC_RELATION_TYPES as readonly string[]).includes(relationType)
}

/**
 * A relationship is tentative when the graph build inferred it as a
 * pedagogical judgement or when no source supports it. Views draw tentative
 * relationships dashed so the map does not look more certain than its
 * sources are.
 */
export function isTentativeRelation(edge: KnowledgeGraphEdge): boolean {
  return (
    edge.relationStatus === 'inferred' || edge.sourceReferences.length === 0
  )
}

/**
 * Generated edges carry no label of their own, so their label falls back to
 * the relationship type (`RELATED`). Such edges show their relation type.
 */
export function relationshipDisplayLabel(
  edge: KnowledgeGraphEdge,
  relationTypeLabels: Record<KnowledgeGraphRelationType, string>
): string {
  return edge.label === edge.type
    ? (relationTypeLabels[edge.relationType] ?? edge.label)
    : edge.label
}

/**
 * Display-only payload a viewer hands to the host when the user asks the
 * chatbot about the selected concept or relationship. It intentionally carries
 * no concept ids, summaries, properties or source references, so only what the
 * user can already read on the canvas reaches the chat prompt.
 */
export type KnowledgeGraphAskSelection =
  | { kind: 'node'; label: string }
  | { kind: 'edge'; label: string; source: string; target: string }

/** Upper bound for every label that travels with an ask selection. */
export const KNOWLEDGE_GRAPH_ASK_LABEL_MAX_LENGTH = 200

export function boundKnowledgeGraphAskLabel(label: string): string {
  const trimmed = label.trim()
  return trimmed.length > KNOWLEDGE_GRAPH_ASK_LABEL_MAX_LENGTH
    ? trimmed.slice(0, KNOWLEDGE_GRAPH_ASK_LABEL_MAX_LENGTH)
    : trimmed
}

const CONCEPT_DEFINITION_MAX_LENGTH = 220
// Graph extraction joins the descriptions it merges for one concept with this
// separator; the first one is the concept's own definition.
const MERGED_DESCRIPTION_SEPARATOR = '<SEP>'

/**
 * A one- or two-sentence definition of a concept from its graph summary or
 * description, for hover cards and the details heading. Undefined when the
 * graph has no text for the concept.
 */
export function conceptDefinition(
  node: Pick<KnowledgeGraphNode, 'summary' | 'content'>
): string | undefined {
  const source = node.summary ?? node.content
  const text = source
    ?.split(MERGED_DESCRIPTION_SEPARATOR)[0]
    ?.replace(/\s+/g, ' ')
    .trim()
  if (!text) return undefined
  if (text.length <= CONCEPT_DEFINITION_MAX_LENGTH) return text
  const window = text.slice(0, CONCEPT_DEFINITION_MAX_LENGTH)
  const sentenceEnd = Math.max(
    window.lastIndexOf('. '),
    window.lastIndexOf('! '),
    window.lastIndexOf('? ')
  )
  if (sentenceEnd >= CONCEPT_DEFINITION_MAX_LENGTH / 3)
    return window.slice(0, sentenceEnd + 1)
  const wordEnd = window.lastIndexOf(' ')
  return `${window.slice(0, wordEnd > 0 ? wordEnd : undefined).trimEnd()}…`
}

/**
 * Shows merged graph descriptions as separate paragraphs. A graph merge can
 * store the same fragment more than once; each fragment is shown once.
 */
export function readableDescription(text: string): string {
  return text
    .split(MERGED_DESCRIPTION_SEPARATOR)
    .map((part) => part.trim())
    .filter(
      (part, index, parts) => part.length > 0 && parts.indexOf(part) === index
    )
    .join('\n\n')
}

export function nodeAskSelection(
  node: KnowledgeGraphNode
): KnowledgeGraphAskSelection {
  return {
    kind: 'node',
    label: boundKnowledgeGraphAskLabel(node.displayLabel),
  }
}

export function edgeAskSelection(
  edge: KnowledgeGraphEdge,
  nodes: Map<string, KnowledgeGraphNode>,
  missingEndpointLabel: string,
  relationTypeLabels: Record<KnowledgeGraphRelationType, string>
): KnowledgeGraphAskSelection {
  const fallback = boundKnowledgeGraphAskLabel(missingEndpointLabel)
  return {
    kind: 'edge',
    label: boundKnowledgeGraphAskLabel(
      relationshipDisplayLabel(edge, relationTypeLabels)
    ),
    // An endpoint outside the loaded view falls back to a generic label; a raw
    // concept id must never reach the chat prompt.
    source: boundKnowledgeGraphAskLabel(
      nodes.get(edge.source)?.displayLabel ?? fallback
    ),
    target: boundKnowledgeGraphAskLabel(
      nodes.get(edge.target)?.displayLabel ?? fallback
    ),
  }
}

/** Overviews with at most this many concepts open whole. */
export const GUIDED_START_MIN_CONCEPTS = 9
const GUIDED_START_NEIGHBORS_PER_CORE = 3

export type KnowledgeGraphGuidedStart = {
  /** The core concepts, best first. */
  coreNodeIds: string[]
  /** The core concepts with their nearest neighbours. */
  response: KnowledgeGraphResponse
}

function guidedStartCoreCount(conceptCount: number): number {
  if (conceptCount >= 20) return 5
  if (conceptCount >= 12) return 4
  return 3
}

/** Cited pages across a concept's sources; a source without pages counts once. */
function sourcePassageCount(node: KnowledgeGraphNode): number {
  return node.sourceReferences.reduce(
    (count, source) => count + Math.max(source.pages?.length ?? 0, 1),
    0
  )
}

/**
 * How early a concept first appears in its course material, from 0 (first
 * page) to 1 (last cited page). Each document is measured against the latest
 * page any of the concepts cites in it; documents are never ordered against
 * each other, because nothing records their teaching order. Undefined without
 * cited pages.
 */
function teachingPositions(
  nodes: KnowledgeGraphNode[]
): Map<string, number | undefined> {
  const lastPage = new Map<string, number>()
  for (const node of nodes) {
    for (const source of node.sourceReferences) {
      for (const page of source.pages ?? []) {
        lastPage.set(
          source.resourceId,
          Math.max(lastPage.get(source.resourceId) ?? 0, page)
        )
      }
    }
  }
  return new Map(
    nodes.map((node) => {
      let earliest: number | undefined
      for (const source of node.sourceReferences) {
        const last = lastPage.get(source.resourceId)
        const first = source.pages?.[0]
        if (last === undefined || first === undefined) continue
        const position = last <= 1 ? 0 : (first - 1) / (last - 1)
        earliest =
          earliest === undefined ? position : Math.min(earliest, position)
      }
      return [node.id, earliest]
    })
  )
}

/**
 * Percentile rank of each value: the share of the other values it beats, 1
 * for the best. Equal values share a rank, so a signal every concept shares
 * adds nothing to the order.
 */
function percentileRanks(
  values: Map<string, number>,
  higherIsBetter: boolean
): Map<string, number> {
  const all = Array.from(values.values())
  return new Map(
    Array.from(values, ([id, value]) => {
      const beaten = all.filter((other) =>
        higherIsBetter ? value > other : value < other
      ).length
      return [id, all.length <= 1 ? 1 : beaten / (all.length - 1)]
    })
  )
}

/**
 * Picks the concepts a map opens on: the overview's best-connected concepts
 * re-ranked by the mean of three percentile ranks, which are connections,
 * cited source passages and how early the concept appears in the material.
 * Each core concept brings its best-connected neighbours, and only edges that
 * touch a core concept remain, so every core forms its own group. Returns
 * undefined when the overview is small enough to show whole.
 */
export function selectGuidedStart(
  response: KnowledgeGraphResponse
): KnowledgeGraphGuidedStart | undefined {
  const { nodes, edges } = response
  if (nodes.length < GUIDED_START_MIN_CONCEPTS) return undefined

  const byId = new Map(nodes.map((node) => [node.id, node]))
  const positions = teachingPositions(nodes)
  const connections = percentileRanks(
    new Map(nodes.map((node) => [node.id, node.degree])),
    true
  )
  const passages = percentileRanks(
    new Map(nodes.map((node) => [node.id, sourcePassageCount(node)])),
    true
  )
  // Concepts without cited pages rank after every cited position.
  const order = percentileRanks(
    new Map(nodes.map((node) => [node.id, positions.get(node.id) ?? 2])),
    false
  )
  const score = (id: string) =>
    ((connections.get(id) ?? 0) +
      (passages.get(id) ?? 0) +
      (order.get(id) ?? 0)) /
    3
  const coreNodeIds = [...nodes]
    .sort(
      (a, b) =>
        score(b.id) - score(a.id) ||
        b.degree - a.degree ||
        a.displayLabel.localeCompare(b.displayLabel)
    )
    .slice(0, guidedStartCoreCount(nodes.length))
    .map((node) => node.id)
  const cores = new Set(coreNodeIds)

  const shown = new Set(coreNodeIds)
  for (const coreId of coreNodeIds) {
    const neighbors = new Set<string>()
    for (const edge of edges) {
      if (edge.source === coreId) neighbors.add(edge.target)
      if (edge.target === coreId) neighbors.add(edge.source)
    }
    const nearest = Array.from(neighbors)
      .filter((id) => !shown.has(id) && byId.has(id))
      .sort((a, b) => (byId.get(b)?.degree ?? 0) - (byId.get(a)?.degree ?? 0))
      .slice(0, GUIDED_START_NEIGHBORS_PER_CORE)
    for (const id of nearest) shown.add(id)
  }

  return {
    coreNodeIds,
    response: {
      ...response,
      nodes: nodes.filter((node) => shown.has(node.id)),
      edges: edges.filter(
        (edge) =>
          shown.has(edge.source) &&
          shown.has(edge.target) &&
          (cores.has(edge.source) || cores.has(edge.target))
      ),
    },
  }
}
