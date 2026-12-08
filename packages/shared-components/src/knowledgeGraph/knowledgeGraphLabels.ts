import type {
  KnowledgeGraphRelationStatus,
  KnowledgeGraphRelationType,
} from '@klicker-uzh/types'

export type KnowledgeGraphDetailsLabels = {
  detailsFallback: string
  ariaLabel: string
  relationship: string
  concept: string
  closeAriaLabel: string
  type: string
  connections: string
  summary: string
  content: string
  sources: string
  loadingConnections: string
  expandConnections: string
  allConnectionsShown: string
  aiGeneratedNote: string
  quiz: string
  inferredRelation: string
  unsourcedRelation: string
  from: string
  to: string
  concepts: string
  evidence: string
  relationTypes: Record<KnowledgeGraphRelationType, string>
  relationStatuses: Record<KnowledgeGraphRelationStatus, string>
  pages: (pages: number[]) => string
  properties: string
  ask: string
  missingEndpoint: string
}

export type KnowledgeGraphViewerLabels = {
  explorerAriaLabel: string
  searchAriaLabel: string
  searchLabel: string
  searchPlaceholder: string
  searching: string
  search: string
  truncatedNotice: string
  viewLimitNotice: string
  suggestionsAriaLabel: string
  noSuggestions: string
  suggestionsUnavailable: string
  backToOverview: string
  guidedStartLabel: string
  showFullMap: string
  showGuidedStart: string
  fullMapAnnouncement: string
  retry: string
  canvasAriaLabel: string
  zoomInAriaLabel: string
  zoomIn: string
  zoomOutAriaLabel: string
  zoomOut: string
  fitView: string
  resetLayout: string
  legendAriaLabel: string
  conceptTypes: string
  inferredRelationLegend: string
  shapeCircle: string
  shapeDiamond: string
  shapeRoundedSquare: string
  shapeHexagon: string
  shapeTriangle: string
  shapePentagon: string
  shapeStar: string
  shapeOctagon: string
  loading: string
  searchFirstPrompt: string
  unavailableTitle: string
  notReadyTitle: string
  checkAgain: string
  searchResults: string
  showAsList: string
  loadedConcepts: (count: number) => string
  noConceptsLoaded: string
  loadedRelationships: (count: number) => string
  noRelationshipsLoaded: string
  selectRelationshipAriaLabel: (
    source: string,
    target: string,
    label: string,
    symmetric: boolean
  ) => string
  searchUnavailable: string
  connectionsUnavailable: string
  graphUnavailable: string
  searchResultsLoadedAnnouncement: (count: number) => string
  conceptsLoadedAnnouncement: (count: number) => string
  selectedConceptAnnouncement: (label: string) => string
  selectedRelationshipAnnouncement: string
  detailsClosedAnnouncement: string
  defaultUnavailableMessage: string
  details: KnowledgeGraphDetailsLabels
}

export type KnowledgeGraphViewerLabelOverrides = Partial<
  Omit<KnowledgeGraphViewerLabels, 'details'>
> & {
  details?: Partial<KnowledgeGraphDetailsLabels>
}

export const DEFAULT_KNOWLEDGE_GRAPH_LABELS: KnowledgeGraphViewerLabels = {
  explorerAriaLabel: 'Knowledge graph explorer',
  searchAriaLabel: 'Search the knowledge graph',
  searchLabel: 'Search concepts',
  searchPlaceholder: 'Search concepts…',
  searching: 'Searching…',
  search: 'Search',
  truncatedNotice:
    'This view shows only part of the knowledge graph. Search for a concept to focus on it.',
  viewLimitNotice:
    'This view is limited to a selection of concepts. Search for a concept to focus on it.',
  suggestionsAriaLabel: 'Concept suggestions',
  noSuggestions: 'No matching concepts.',
  suggestionsUnavailable: 'Suggestions are temporarily unavailable.',
  backToOverview: 'Back to overview',
  guidedStartLabel: 'Start with',
  showFullMap: 'Show full map',
  showGuidedStart: 'Show starting concepts',
  fullMapAnnouncement: 'Showing the full map.',
  retry: 'Retry',
  canvasAriaLabel:
    'Interactive knowledge graph. Use the concept and relationship lists below for keyboard navigation.',
  zoomInAriaLabel: 'Zoom in on the knowledge graph',
  zoomIn: 'Zoom in',
  zoomOutAriaLabel: 'Zoom out of the knowledge graph',
  zoomOut: 'Zoom out',
  fitView: 'Fit view',
  resetLayout: 'Reset layout',
  legendAriaLabel: 'Concept type legend',
  conceptTypes: 'Concept types',
  inferredRelationLegend: 'Dashed: inferred or without a source',
  shapeCircle: 'circle',
  shapeDiamond: 'diamond',
  shapeRoundedSquare: 'rounded square',
  shapeHexagon: 'hexagon',
  shapeTriangle: 'triangle',
  shapePentagon: 'pentagon',
  shapeStar: 'star',
  shapeOctagon: 'octagon',
  loading: 'Loading knowledge graph…',
  searchFirstPrompt: 'Search for a concept to explore the knowledge graph.',
  unavailableTitle: 'Knowledge graph unavailable',
  notReadyTitle: 'Knowledge graph not ready',
  checkAgain: 'Check again',
  searchResults: 'Search results',
  showAsList: 'Show as list',
  loadedConcepts: (count) => `Loaded concepts (${count})`,
  noConceptsLoaded: 'No concepts loaded.',
  loadedRelationships: (count) => `Loaded relationships (${count})`,
  noRelationshipsLoaded: 'No relationships loaded.',
  selectRelationshipAriaLabel: (source, target, label, symmetric) =>
    symmetric
      ? `Select relationship between ${source} and ${target}: ${label}`
      : `Select relationship ${source} to ${target}: ${label}`,
  searchUnavailable: 'Search is temporarily unavailable. Try again.',
  connectionsUnavailable: 'Connections are temporarily unavailable. Try again.',
  graphUnavailable: 'The knowledge graph is temporarily unavailable.',
  searchResultsLoadedAnnouncement: (count) => `${count} search results loaded.`,
  conceptsLoadedAnnouncement: (count) => `${count} concepts loaded.`,
  selectedConceptAnnouncement: (label) => `Selected ${label}.`,
  selectedRelationshipAnnouncement: 'Selected relationship.',
  detailsClosedAnnouncement: 'Details closed.',
  defaultUnavailableMessage:
    'The knowledge graph is not available for the current resource selection.',
  details: {
    detailsFallback: 'Details',
    ariaLabel: 'Knowledge graph details',
    relationship: 'Relationship',
    concept: 'Concept',
    closeAriaLabel: 'Close details',
    type: 'Type',
    connections: 'Connections',
    summary: 'Summary',
    content: 'Content',
    sources: 'Sources',
    loadingConnections: 'Loading connections…',
    expandConnections: 'Expand connections',
    allConnectionsShown: 'All connections shown',
    aiGeneratedNote: 'AI-generated from course materials. Check the sources.',
    quiz: 'Quiz me on this',
    inferredRelation:
      'Inferred: this relationship is drawn from the course materials but not stated in them directly.',
    unsourcedRelation:
      'No supporting source is recorded for this relationship.',
    from: 'From',
    to: 'To',
    concepts: 'Concepts',
    evidence: 'Evidence',
    relationTypes: {
      prerequisite_of: 'Prerequisite of',
      part_of: 'Part of',
      example_of: 'Example of',
      applies_to: 'Applies to',
      is_a: 'Is a',
      has_formula: 'Has formula',
      has_variable: 'Has variable',
      decision_rule: 'Decision rule for',
      advantage_of: 'Advantage of',
      disadvantage_of: 'Disadvantage of',
      contrasts_with: 'Contrasts with',
      synonym_of: 'Synonym of',
      related: 'Related',
    },
    relationStatuses: {
      source: 'Stated in the source',
      inferred: 'Inferred',
      extracted: 'Co-occurs in the source',
    },
    pages: (pages) =>
      `${pages.length === 1 ? 'Page' : 'Pages'} ${pages.join(', ')}`,
    properties: 'Properties',
    ask: 'Ask about this',
    missingEndpoint: 'Unknown concept',
  },
}

export function resolveKnowledgeGraphLabels(
  overrides?: KnowledgeGraphViewerLabelOverrides
): KnowledgeGraphViewerLabels {
  if (overrides === undefined) {
    return DEFAULT_KNOWLEDGE_GRAPH_LABELS
  }

  return {
    ...DEFAULT_KNOWLEDGE_GRAPH_LABELS,
    ...overrides,
    details: {
      ...DEFAULT_KNOWLEDGE_GRAPH_LABELS.details,
      ...overrides.details,
    },
  }
}
