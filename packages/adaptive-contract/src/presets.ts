import {
  DEFAULT_DISCRIMINATION,
  DEFAULT_TOP_INFORMATION_RATIO,
} from './core.js'

export const ADAPTIVE_SECONDS_PER_ITEM = 60
export const ADAPTIVE_PLANNING_BUDGET_MINUTES = 30
// Recommended (and default) number of enabled elements per enabled
// subcompetence × level coverage cell for product presets. Authors may lower
// the per-quiz minimum down to MIN_CONFIGURABLE_ITEMS_PER_COVERAGE_CELL for
// fine-grained trees; readiness then reports an advisory warning.
export const MIN_PRODUCT_ITEMS_PER_COVERAGE_CELL = 5
export const MIN_CONFIGURABLE_ITEMS_PER_COVERAGE_CELL = 1
export const MAX_CONFIGURABLE_ITEMS_PER_COVERAGE_CELL =
  MIN_PRODUCT_ITEMS_PER_COVERAGE_CELL

// IRT_V1 classification tolerance (Catalyst routing SEQUENTIAL_ROOTS_V6): a
// node is classified when its interval lies within the bands k−t … k+t
// around the band k containing θ. 0 is the exact (previous) rule; the engine
// accepts up to 5, the authoring UI offers 0–2. Values above 0 require an
// engine with SEQUENTIAL_ROOTS_V6 and are only sent when above 0.
export const ADAPTIVE_DEFAULT_CLASSIFICATION_TOLERANCE_BANDS = 0
export const ADAPTIVE_MAX_CLASSIFICATION_TOLERANCE_BANDS = 5
// "Required certainty" offered to authors: within ±1 or ±2 levels. An exact
// level is not offered: on fine scales the uncertainty interval almost never
// fits into one level, so the quiz would always run to its question cap.
// Existing exact configurations keep 0 and still show it.
export const ADAPTIVE_REQUIRED_CERTAINTY_OPTIONS = [1, 2] as const
// Required certainty of new quizzes.
export const ADAPTIVE_RECOMMENDED_CLASSIFICATION_TOLERANCE_BANDS = 1

export function isValidAdaptiveClassificationToleranceBands(value: number) {
  return (
    Number.isInteger(value) &&
    value >= 0 &&
    value <= ADAPTIVE_MAX_CLASSIFICATION_TOLERANCE_BANDS
  )
}

// Retakes (IRT_V1, Catalyst routing SEQUENTIAL_ROOTS_V7): a retake starts at
// the learner's previous result when it is at most this many days old.
export const ADAPTIVE_DEFAULT_RETAKE_START_MAX_AGE_DAYS = 30
export const ADAPTIVE_MIN_RETAKE_START_MAX_AGE_DAYS = 1
export const ADAPTIVE_MAX_RETAKE_START_MAX_AGE_DAYS = 365

export function isValidAdaptiveRetakeStartMaxAgeDays(value: number) {
  return (
    Number.isInteger(value) &&
    value >= ADAPTIVE_MIN_RETAKE_START_MAX_AGE_DAYS &&
    value <= ADAPTIVE_MAX_RETAKE_START_MAX_AGE_DAYS
  )
}

export type AdaptivePresetName = 'PLACEMENT' | 'DIAGNOSTIC' | 'RESEARCH'
export type AdaptiveAttemptSelectionPolicyName =
  | 'FIRST_COMPLETED'
  | 'LATEST_COMPLETED'

export type AdaptivePresetDefaults = {
  totalQuestionCap: number
  perLeafQuestionCap: number | null
  minQuestionsPerLeaf: number
  minItemsPerCoverageCell: number
  classificationZ: number
  classificationToleranceBands: number
  /**
   * IRT_V1 mastery mark ("mastered from"), see `levelMasteryOf`. Stored under
   * its former name; it annotates the reported level and moves no band.
   */
  levelReachedFrom: number
  topInformationRatio: number
  defaultDiscrimination: number
  levelMappingRule: 'NEAREST' | 'MASTERY'
  attemptSelectionPolicy: AdaptiveAttemptSelectionPolicyName
  showTimer: boolean
  retakeStartFromPreviousResult: boolean
  retakeStartMaxAgeDays: number
  retakePreferNewQuestions: boolean
  /**
   * IRT_V1 randomized routing (Catalyst SEQUENTIAL_ROOTS_V8). false sends
   * `randomizedRouting: false`: no seeded choices, so the same answers give
   * the same questions.
   */
  randomizedRouting: boolean
}

/**
 * Mastery mark for new IRT_V1 quizzes: the reported level counts as mastered
 * from 70% of its band (the client definition of a mastered sublevel). Authors
 * may enter any share up to the maximum; 0 switches the indicator off.
 */
export const ADAPTIVE_DEFAULT_LEVEL_REACHED_FROM = 0.7
export const MAX_ADAPTIVE_LEVEL_REACHED_FROM = 0.95
/** Smallest mastery mark the quiz settings offer while mastery is on. */
export const MIN_ADAPTIVE_MASTERY_FROM = 0.05

export function isValidAdaptiveLevelReachedFrom(value: number) {
  return (
    Number.isFinite(value) &&
    value >= 0 &&
    value <= MAX_ADAPTIVE_LEVEL_REACHED_FROM
  )
}

const SHARED_PRESET_DEFAULTS = {
  totalQuestionCap: 50,
  perLeafQuestionCap: null,
  minQuestionsPerLeaf: 2,
  minItemsPerCoverageCell: MIN_PRODUCT_ITEMS_PER_COVERAGE_CELL,
  classificationZ: 1.28,
  classificationToleranceBands: ADAPTIVE_DEFAULT_CLASSIFICATION_TOLERANCE_BANDS,
  levelReachedFrom: ADAPTIVE_DEFAULT_LEVEL_REACHED_FROM,
  topInformationRatio: DEFAULT_TOP_INFORMATION_RATIO,
  defaultDiscrimination: DEFAULT_DISCRIMINATION,
  showTimer: true,
  // Only used where retakes are allowed (LATEST_COMPLETED).
  retakeStartFromPreviousResult: true,
  retakeStartMaxAgeDays: ADAPTIVE_DEFAULT_RETAKE_START_MAX_AGE_DAYS,
  retakePreferNewQuestions: true,
  randomizedRouting: true,
} as const

export const ADAPTIVE_PRESET_DEFAULTS = {
  PLACEMENT: {
    ...SHARED_PRESET_DEFAULTS,
    levelMappingRule: 'MASTERY',
    attemptSelectionPolicy: 'FIRST_COMPLETED',
  },
  DIAGNOSTIC: {
    ...SHARED_PRESET_DEFAULTS,
    levelMappingRule: 'NEAREST',
    attemptSelectionPolicy: 'LATEST_COMPLETED',
  },
  RESEARCH: {
    ...SHARED_PRESET_DEFAULTS,
    levelMappingRule: 'NEAREST',
    attemptSelectionPolicy: 'LATEST_COMPLETED',
  },
} as const satisfies Record<AdaptivePresetName, AdaptivePresetDefaults>

export function getAdaptivePresetDefaults(
  preset: AdaptivePresetName,
  options?: { treeDefaultDiscrimination?: number }
): AdaptivePresetDefaults {
  const defaults = ADAPTIVE_PRESET_DEFAULTS[preset]
  return {
    ...defaults,
    defaultDiscrimination:
      preset === 'RESEARCH' &&
      typeof options?.treeDefaultDiscrimination === 'number'
        ? options.treeDefaultDiscrimination
        : defaults.defaultDiscrimination,
  }
}

export function isAdaptiveProductPreset(preset: AdaptivePresetName) {
  return preset === 'PLACEMENT' || preset === 'DIAGNOSTIC'
}
