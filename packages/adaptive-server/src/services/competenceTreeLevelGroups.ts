import {
  findAdaptiveLevelGroupIssue,
  normalizeAdaptiveLevelGroupLabel,
} from '@klicker-uzh/adaptive-contract'
import type { PrismaTransactionClient } from '@klicker-uzh/util'
import { GraphQLError } from 'graphql'

// Abstract levels (B1 for B1.1–B1.3) are one optional tier above the levels.
// Like colors they are presentation settings: editable at any time (also when
// a practice quiz locks the tree structure) and never part of the structure,
// scales or fingerprints. Unlike colors, each IRT_V1 publication freezes the
// grouping, because mastery of an abstract level depends on it.

export type CompetenceTreeLevelGroupInput = {
  levelId: number
  /** Blank or null removes the level from its abstract level. */
  groupLabel?: string | null
}

export function assertValidCompetenceTreeLevelGroups(
  levels: ReadonlyArray<{ order: number; groupLabel?: string | null }>
): void {
  const issue = findAdaptiveLevelGroupIssue(levels)
  if (issue === 'GROUP_LABEL_TOO_LONG') {
    throw new GraphQLError(
      'Abstract level names have at most 100 characters.',
      {
        extensions: { code: 'COMPETENCE_TREE_LEVEL_GROUPS_INVALID' },
      }
    )
  }
  if (issue === 'GROUP_NOT_CONTIGUOUS') {
    throw new GraphQLError(
      'The levels of an abstract level must follow each other.',
      { extensions: { code: 'COMPETENCE_TREE_LEVEL_GROUPS_INVALID' } }
    )
  }
}

/**
 * Replaces the abstract levels of a tree. The entries must cover every level
 * of the tree exactly once, so the grouping can be validated as a whole. The
 * caller must hold the owner lock of the tree. An empty list keeps the stored
 * grouping.
 */
export async function persistCompetenceTreeLevelGroups(
  tx: PrismaTransactionClient,
  treeId: string,
  entries: readonly CompetenceTreeLevelGroupInput[]
): Promise<void> {
  if (entries.length === 0) return
  const levels = await tx.competenceTreeLevel.findMany({
    where: { treeId },
    select: { id: true, order: true },
  })
  const groupByLevel = new Map(
    entries.map((entry) => [
      entry.levelId,
      normalizeAdaptiveLevelGroupLabel(entry.groupLabel),
    ])
  )
  if (
    groupByLevel.size !== entries.length ||
    groupByLevel.size !== levels.length ||
    levels.some(({ id }) => !groupByLevel.has(id))
  ) {
    throw new GraphQLError(
      'Abstract levels must list every level of this competence tree once.',
      { extensions: { code: 'COMPETENCE_TREE_LEVEL_GROUPS_INVALID' } }
    )
  }
  assertValidCompetenceTreeLevelGroups(
    levels.map((level) => ({
      order: level.order,
      groupLabel: groupByLevel.get(level.id),
    }))
  )
  for (const level of levels) {
    await tx.competenceTreeLevel.update({
      where: { treeId_id: { treeId, id: level.id } },
      data: { groupLabel: groupByLevel.get(level.id) ?? null },
    })
  }
}
