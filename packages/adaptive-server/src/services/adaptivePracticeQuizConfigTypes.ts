import type * as DB from '@klicker-uzh/prisma/client'

export type AdaptivePracticeQuizNodeOverrideInput = {
  nodeId: number
  enabled: boolean
  weight?: number | null
  questionCap?: number | null
}

export type AdaptivePracticeQuizElementOverrideInput = {
  assignmentId: number
  enabled: boolean
  discrimination?: number | null
}

export type AdaptivePracticeQuizResearchSettingsInput = {
  levelMappingRule?: DB.AdaptiveLevelMappingRule | null
  attemptSelectionPolicy?: DB.AdaptiveAttemptSelectionPolicy | null
  topInformationRatio?: number | null
  defaultDiscrimination?: number | null
}

export type AdaptivePracticeQuizConfigInput = {
  competenceTreeId: string
  scaleVersionId?: string | null
  preset: DB.AdaptivePracticeQuizPreset
  totalQuestionCap?: number | null
  timeLimitSeconds?: number | null
  perLeafQuestionCap?: number | null
  minQuestionsPerLeaf?: number | null
  minItemsPerCoverageCell?: number | null
  classificationZ?: number | null
  classificationToleranceBands?: number | null
  levelReachedFrom?: number | null
  /** Tier of the student mastery note; LEVEL when omitted. */
  masteryTier?: DB.AdaptiveMasteryTier | null
  showTimer?: boolean | null
  retakeStartFromPreviousResult?: boolean | null
  retakeStartMaxAgeDays?: number | null
  retakePreferNewQuestions?: boolean | null
  randomizedRouting?: boolean | null
  /** false: students take the quiz once (no retake). Diagnostic only. */
  allowRetakes?: boolean | null
  nodeOverrides?: AdaptivePracticeQuizNodeOverrideInput[] | null
  elementOverrides?: AdaptivePracticeQuizElementOverrideInput[] | null
  researchSettings?: AdaptivePracticeQuizResearchSettingsInput | null
}

export type AdaptivePracticeQuizConfigView = Pick<
  DB.PracticeQuizAdaptiveConfig,
  | 'competenceTreeId'
  | 'scaleVersionId'
  | 'measurementVersion'
  | 'calibrationPolicyVersion'
  | 'preset'
  | 'attemptSelectionPolicy'
  | 'totalQuestionCap'
  | 'timeLimitSeconds'
  | 'perLeafQuestionCap'
  | 'minQuestionsPerLeaf'
  | 'minItemsPerCoverageCell'
  | 'classificationZ'
  | 'classificationToleranceBands'
  | 'levelReachedFrom'
  | 'masteryTier'
  | 'topInformationRatio'
  | 'defaultDiscrimination'
  | 'levelMappingRule'
  | 'showTimer'
  | 'retakeStartFromPreviousResult'
  | 'retakeStartMaxAgeDays'
  | 'retakePreferNewQuestions'
  | 'randomizedRouting'
>
