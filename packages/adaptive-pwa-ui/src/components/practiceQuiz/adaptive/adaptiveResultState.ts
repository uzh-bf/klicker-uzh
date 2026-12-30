import type { AdaptiveResultState } from '@klicker-uzh/adaptive-contract'
import {
  type AdaptiveReportedLevelBand,
  getAdaptiveReportedLevelLabel,
} from './adaptiveReportedLevel'

// Shared with the lecturer results, so both sides show the same state.
export {
  type AdaptiveResultState,
  getAdaptiveResultCertainty,
  getAdaptiveResultState,
} from '@klicker-uzh/adaptive-contract'

/** True when a level lies beyond the bands with published elements. */
export function isAdaptiveLevelAtUnmeasuredEdge({
  levelLabel,
  levelBands,
}: {
  levelLabel: string
  levelBands: readonly AdaptiveReportedLevelBand[]
}) {
  const edge = measurableEdges(levelBands)
  const band = levelBands.find(({ label }) => label === levelLabel)
  return Boolean(
    edge &&
      band &&
      (band.order < edge.lowest.order || band.order > edge.highest.order)
  )
}

export type AdaptiveRangeText =
  | {
      key: 'pwa.practiceQuiz.adaptive.profile.likelyRange'
      values: { lower: string; upper: string }
    }
  | {
      key: 'pwa.practiceQuiz.adaptive.profile.likelyLevel'
      values: { level: string }
    }

/**
 * Range sentence with the real band names, including bands beyond the
 * levels with published elements ("Under A2 – A2.2"); the headline level
 * carries the note for an estimate outside that range.
 */
export function getAdaptiveRangeText({
  lowerLevelLabel,
  upperLevelLabel,
}: {
  lowerLevelLabel: string
  upperLevelLabel: string
  levelBands?: readonly AdaptiveReportedLevelBand[]
}): AdaptiveRangeText {
  return lowerLevelLabel === upperLevelLabel
    ? {
        key: 'pwa.practiceQuiz.adaptive.profile.likelyLevel',
        values: { level: lowerLevelLabel },
      }
    : {
        key: 'pwa.practiceQuiz.adaptive.profile.likelyRange',
        values: { lower: lowerLevelLabel, upper: upperLevelLabel },
      }
}

function measurableEdges(levelBands: readonly AdaptiveReportedLevelBand[]) {
  const measurable = levelBands
    .filter((band) => band.hasElements !== false)
    .sort((a, b) => a.order - b.order)
  const lowest = measurable[0]
  const highest = measurable.at(-1)
  return lowest && highest ? { lowest, highest } : null
}

export type AdaptiveEstimatedLevelText = {
  key:
    | 'pwa.practiceQuiz.adaptive.profile.estimatedLevel'
    | 'pwa.practiceQuiz.adaptive.profile.roughLevel'
  level: ReturnType<typeof getAdaptiveReportedLevelLabel>
}

/**
 * Label of an estimated (finished, not determined) row or headline:
 * "Estimated level: B1.2" ("Rough estimate: B1.2" for a node below the
 * reporting minimum), edge-aware ("A2.1 or below …").
 */
export function getAdaptiveEstimatedLevelText({
  state,
  levelBands,
  rough,
}: {
  state: Extract<AdaptiveResultState, { kind: 'ESTIMATED' }>
  levelBands: readonly AdaptiveReportedLevelBand[]
  rough: boolean
}): AdaptiveEstimatedLevelText {
  return {
    key: rough
      ? 'pwa.practiceQuiz.adaptive.profile.roughLevel'
      : 'pwa.practiceQuiz.adaptive.profile.estimatedLevel',
    level: getAdaptiveReportedLevelLabel({
      levelLabel: state.levelLabel,
      levelBands,
      classified: false,
    }),
  }
}
