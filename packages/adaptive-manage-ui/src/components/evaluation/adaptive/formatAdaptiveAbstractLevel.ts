export type AbstractLevelLabels = {
  mastered: (level: string) => string
  notYetMastered: (level: string) => string
}

/**
 * Abstract level next to a reported level, e.g. "B1 mastered" for B1.2. Null
 * when the quiz does not show mastery for abstract levels.
 */
export function formatAdaptiveAbstractLevel(
  result: {
    abstractLevelLabel?: string | null
    abstractMastered?: boolean | null
  },
  labels: AbstractLevelLabels
): string | null {
  const { abstractLevelLabel, abstractMastered } = result
  if (!abstractLevelLabel) return null
  // Without a mark for this level, still tell which abstract level it is in.
  if (typeof abstractMastered !== 'boolean') return abstractLevelLabel
  return abstractMastered
    ? labels.mastered(abstractLevelLabel)
    : labels.notYetMastered(abstractLevelLabel)
}
