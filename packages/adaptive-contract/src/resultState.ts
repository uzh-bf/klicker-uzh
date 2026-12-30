import type { AdaptiveResultLevelBand } from './presentation.js'
import {
  type AdaptiveCertaintyLevel,
  type AdaptiveRangeWidth,
  getAdaptiveEstimatedCertainty,
  getAdaptiveProfileCertainty,
  getAdaptiveRangeWidth,
  getAdaptiveRoughEstimateDisplay,
} from './resultCertainty.js'
import { getAdaptiveProfileIndication } from './resultRange.js'

/**
 * Presentation state of one result estimate (overall, competence or nested
 * node). Presentation only: classification and stopping are unchanged.
 *
 * - DETERMINED: the host determination classified the level (including the
 *   quiz tolerance).
 * - ESTIMATED: not determined, but an estimate with a usable range exists.
 *   Always the estimated level itself; the certainty badge and range
 *   sentence carry the uncertainty.
 * - NOT_ENOUGH_ANSWERS: no estimate at all (no answers or no range).
 * - OTHER: between levels, pool limited, research only (existing copy).
 */
export type AdaptiveResultState =
  | { kind: 'DETERMINED'; levelLabel: string; width: AdaptiveRangeWidth | null }
  | {
      kind: 'ESTIMATED'
      levelLabel: string
      width: AdaptiveRangeWidth
    }
  | { kind: 'NOT_ENOUGH_ANSWERS' }
  | { kind: 'OTHER'; width: AdaptiveRangeWidth | null }

export type AdaptiveResultEstimate = {
  classification: string
  levelLabel?: string | null
  roughLevelLabel?: string | null
  responseCount: number
  position?: number | null
  lowerPosition?: number | null
  upperPosition?: number | null
  levelBands: AdaptiveResultLevelBand[]
}

export function getAdaptiveResultState({
  classification,
  levelLabel,
  roughLevelLabel,
  responseCount,
  position,
  lowerPosition,
  upperPosition,
  levelBands,
}: AdaptiveResultEstimate): AdaptiveResultState {
  const width = getAdaptiveRangeWidth({
    lowerPosition,
    upperPosition,
    levelBands,
  })
  if (classification === 'CLASSIFIED') {
    return levelLabel
      ? { kind: 'DETERMINED', levelLabel, width }
      : { kind: 'NOT_ENOUGH_ANSWERS' }
  }
  if (classification !== 'INSUFFICIENT_EVIDENCE') {
    return { kind: 'OTHER', width }
  }
  const indication = getAdaptiveProfileIndication({
    responseCount,
    classification,
    position,
    lowerPosition,
    upperPosition,
    levelBands,
  })
  if (!indication || !width) return { kind: 'NOT_ENOUGH_ANSWERS' }
  const rough = getAdaptiveRoughEstimateDisplay({
    levelLabel: roughLevelLabel ?? indication.levelLabel,
    width,
    levelBands,
  })
  if (rough.kind === 'notEnoughAnswers') return { kind: 'NOT_ENOUGH_ANSWERS' }
  return { kind: 'ESTIMATED', levelLabel: rough.levelLabel, width }
}

/**
 * Certainty shown next to an estimate, or null when none is shown. Not for
 * placement pilots, which read `getAdaptiveProfileCertainty` directly.
 */
export function getAdaptiveResultCertainty(
  estimate: AdaptiveResultEstimate
): AdaptiveCertaintyLevel | null {
  const state = getAdaptiveResultState(estimate)
  if (state.kind === 'NOT_ENOUGH_ANSWERS') return null
  return state.kind === 'ESTIMATED' && !estimate.roughLevelLabel
    ? getAdaptiveEstimatedCertainty(state.width)
    : getAdaptiveProfileCertainty({
        classification: estimate.classification,
        width: state.width,
      })
}
