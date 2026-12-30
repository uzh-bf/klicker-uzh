import { getAdaptiveLevelLabelGroups } from './levelPalette.js'

/**
 * Abstract levels: an optional second tier above the levels of a competence
 * tree (B1.1, B1.2, B1.3 -> B1). A level belongs to at most one abstract
 * level, and the levels of one abstract level are contiguous in level order.
 * There is no deeper nesting. Abstract levels are presentation and mastery
 * only: estimates, routing, stopping and the reported level never use them.
 */

export const MAX_ADAPTIVE_LEVEL_GROUP_LABEL_LENGTH = 100

export type AdaptiveGroupableLevel = {
  id: number
  label: string
  order: number
  groupLabel?: string | null
}

export type AdaptiveLevelGroup = {
  label: string
  /** Level ids of the group, in level order. */
  levelIds: number[]
}

/** Trimmed abstract-level label; blank means "no abstract level". */
export function normalizeAdaptiveLevelGroupLabel(
  value: string | null | undefined
): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

function ordered<T extends { order: number }>(levels: readonly T[]) {
  return levels
    .map((level, index) => ({ level, index }))
    .sort((a, b) => a.level.order - b.level.order || a.index - b.index)
    .map(({ level }) => level)
}

/**
 * Why a grouping is invalid, or null: a label is too long, or one abstract
 * level is split by levels of another (or by ungrouped levels).
 */
export function findAdaptiveLevelGroupIssue(
  levels: ReadonlyArray<Pick<AdaptiveGroupableLevel, 'order' | 'groupLabel'>>
): 'GROUP_LABEL_TOO_LONG' | 'GROUP_NOT_CONTIGUOUS' | null {
  const closed = new Set<string>()
  let current: string | null = null
  for (const level of ordered(levels)) {
    const label = normalizeAdaptiveLevelGroupLabel(level.groupLabel)
    if (label && label.length > MAX_ADAPTIVE_LEVEL_GROUP_LABEL_LENGTH)
      return 'GROUP_LABEL_TOO_LONG'
    if (label === current) continue
    if (current !== null) closed.add(current)
    if (label !== null && closed.has(label)) return 'GROUP_NOT_CONTIGUOUS'
    current = label
  }
  return null
}

/**
 * The abstract levels of a valid grouping in level order, or null when no
 * level has one (a flat scale). Ungrouped levels belong to no group.
 */
export function resolveAdaptiveLevelGroups(
  levels: readonly AdaptiveGroupableLevel[]
): AdaptiveLevelGroup[] | null {
  const groups: AdaptiveLevelGroup[] = []
  for (const level of ordered(levels)) {
    const label = normalizeAdaptiveLevelGroupLabel(level.groupLabel)
    if (label === null) continue
    const last = groups.at(-1)
    if (last?.label === label) last.levelIds.push(level.id)
    else groups.push({ label, levelIds: [level.id] })
  }
  return groups.length > 0 ? groups : null
}

/**
 * Suggested abstract level per label (in the given order) from main-level
 * prefixes such as A2.1 -> A2 or B1-2 -> B1, or null for every level when the
 * labels do not follow a contiguous prefix scheme.
 */
export function suggestAdaptiveLevelGroupLabels(
  labels: readonly string[]
): Array<string | null> {
  return getAdaptiveLevelLabelGroups(labels) ?? labels.map(() => null)
}
