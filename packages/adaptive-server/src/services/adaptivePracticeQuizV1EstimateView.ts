import {
  classificationIntervalWithinLevelBand,
  isNearLevelBoundary,
  levelMasteryOf,
} from '@klicker-uzh/adaptive-contract'
import type * as DB from '@klicker-uzh/prisma/client'
import {
  type AdaptiveRuntimeLevel,
  type AdaptiveRuntimeSettings,
  MIN_REPORTING_RESPONSES,
  normalizeRuntimeEstimateForChart,
} from './adaptivePracticeQuizRuntime.js'

type ReportedEstimate = Pick<
  DB.AdaptivePracticeQuizEstimate,
  'theta' | 'standardError' | 'responseCount' | 'levelId'
>

export const NO_MASTERY = {
  mastered: null,
  nextLevelLabel: null,
  abstractLevelLabel: null,
  abstractMastered: null,
  nextAbstractLevelLabel: null,
} as const

export function serializeEstimateView({
  estimate,
  levelsById,
  settings,
}: {
  estimate: ReportedEstimate | undefined
  levelsById: Map<number, AdaptiveRuntimeLevel>
  settings: AdaptiveRuntimeSettings
}) {
  if (
    !estimate ||
    estimate.responseCount < MIN_REPORTING_RESPONSES ||
    estimate.theta === null ||
    estimate.standardError === null ||
    estimate.levelId === null
  ) {
    return {
      levelLabel: null,
      confidence: 'INSUFFICIENT_DATA' as const,
      nearBoundary: false,
      position: null,
      lowerPosition: null,
      upperPosition: null,
    }
  }
  const level = levelsById.get(estimate.levelId)
  const normalized = normalizeRuntimeEstimateForChart({ estimate, settings })!
  const classified = classificationIntervalWithinLevelBand({
    theta: estimate.theta,
    standardError: estimate.standardError,
    levels: [...levelsById.values()],
    range: settings.thetaRange,
    mappingRule: settings.levelMappingRule,
    reachedFrom: settings.levelReachedFrom ?? 0,
    z: settings.classificationZ,
    toleranceBands: settings.classificationToleranceBands ?? 0,
  })
  const nearBoundary = isNearLevelBoundary({
    theta: estimate.theta,
    levels: [...levelsById.values()],
    range: settings.thetaRange,
    mappingRule: settings.levelMappingRule,
    reachedFrom: settings.levelReachedFrom ?? 0,
    margin: settings.classificationZ * estimate.standardError,
  })
  return {
    levelLabel: level?.label ?? null,
    confidence: classified
      ? ('HIGH' as const)
      : nearBoundary
        ? ('LOW' as const)
        : ('MODERATE' as const),
    nearBoundary,
    ...normalized,
  }
}

/**
 * Mastery indication of a reported level and of its abstract level
 * (`levelMasteryOf`); it annotates the level and never changes it.
 */
export function serializeMasteryView({
  estimate,
  levelsById,
  settings,
  masteryFrom,
  levelGroups = null,
  masteryTier = 'LEVEL',
}: {
  estimate: Pick<ReportedEstimate, 'theta' | 'levelId'> | undefined
  levelsById: Map<number, AdaptiveRuntimeLevel>
  settings: AdaptiveRuntimeSettings
  masteryFrom: number
  /**
   * The tier the lecturer chose for the note. With ABSTRACT_LEVEL a level
   * without an abstract level keeps its own note.
   */
  masteryTier?: 'LEVEL' | 'ABSTRACT_LEVEL'
  /** Abstract levels frozen with the publication, by runtime level id. */
  levelGroups?: ReadonlyArray<{ label: string; levelIds: number[] }> | null
}) {
  const level =
    estimate?.levelId != null ? levelsById.get(estimate.levelId) : undefined
  if (!level || estimate?.theta == null) return NO_MASTERY
  const levels = [...levelsById.values()].sort((a, b) => a.order - b.order)
  const groupLabelByOrder = new Map(
    (levelGroups ?? []).flatMap(({ label, levelIds }) =>
      levelIds.flatMap((id) => {
        const member = levelsById.get(id)
        return member ? [[member.order, label] as const] : []
      })
    )
  )
  const mastery = levelMasteryOf({
    theta: estimate.theta,
    levels,
    range: settings.thetaRange,
    mappingRule: settings.levelMappingRule,
    masteryFrom,
    groupLabelByOrder,
  })
  const abstractLevelLabel = groupLabelByOrder.get(level.order) ?? null
  const groupLabels = [
    ...new Set(
      levels.flatMap(({ order }) => groupLabelByOrder.get(order) ?? [])
    ),
  ]
  // Only one tier is reported, so the student sees one note.
  if (masteryTier === 'ABSTRACT_LEVEL' && abstractLevelLabel !== null) {
    return {
      ...NO_MASTERY,
      abstractLevelLabel,
      // Only when the estimate lies in the abstract level of the reported
      // level (it can differ near a group edge under a classification
      // tolerance).
      abstractMastered:
        mastery?.group?.label === abstractLevelLabel
          ? mastery.group.mastered
          : null,
      nextAbstractLevelLabel:
        groupLabels[groupLabels.indexOf(abstractLevelLabel) + 1] ?? null,
    }
  }
  return {
    ...NO_MASTERY,
    // Only for the band of the reported level, so it never contradicts it.
    mastered: mastery?.order === level.order ? mastery.mastered : null,
    nextLevelLabel: levels[levels.indexOf(level) + 1]?.label ?? null,
  }
}
