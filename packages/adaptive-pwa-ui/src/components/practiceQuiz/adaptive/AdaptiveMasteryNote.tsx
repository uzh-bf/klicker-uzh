import { useTranslations } from 'next-intl'

function MasteryPill({
  mastered,
  levelLabel,
  nextLevelLabel,
  cy,
}: {
  mastered: boolean
  levelLabel: string
  nextLevelLabel?: string | null
  cy: string
}) {
  const t = useTranslations('pwa.practiceQuiz.adaptive.mastery')
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${
        mastered ? 'bg-green-100 text-green-900' : 'bg-amber-100 text-amber-900'
      }`}
      data-cy={mastered ? `${cy}-mastered` : `${cy}-not-mastered`}
    >
      {mastered
        ? nextLevelLabel
          ? t('masteredNext', { level: levelLabel, next: nextLevelLabel })
          : t('mastered', { level: levelLabel })
        : t('notYetMastered', { level: levelLabel })}
    </span>
  )
}

// Mastery indication of a reported level and, when the scale has abstract
// levels, of its abstract level (B1 for B1.2): mastered from the quiz's
// mastery mark of the (combined) level band on, otherwise still being
// acquired. Only annotates the level; it never changes it.
function AdaptiveMasteryNote({
  mastered,
  levelLabel,
  nextLevelLabel,
  abstractMastered,
  abstractLevelLabel,
  nextAbstractLevelLabel,
  className,
}: {
  mastered?: boolean | null
  levelLabel: string
  nextLevelLabel?: string | null
  abstractMastered?: boolean | null
  abstractLevelLabel?: string | null
  nextAbstractLevelLabel?: string | null
  className?: string
}) {
  const showLevel = typeof mastered === 'boolean'
  const showAbstract =
    typeof abstractMastered === 'boolean' && Boolean(abstractLevelLabel)
  if (!showLevel && !showAbstract) return null
  return (
    <span
      className={`inline-flex flex-wrap gap-1 ${className ?? ''}`}
      data-cy="adaptive-mastery-notes"
    >
      {showLevel ? (
        <MasteryPill
          mastered={mastered}
          levelLabel={levelLabel}
          nextLevelLabel={nextLevelLabel}
          cy="adaptive-level"
        />
      ) : null}
      {showAbstract ? (
        <MasteryPill
          mastered={abstractMastered}
          levelLabel={abstractLevelLabel!}
          nextLevelLabel={nextAbstractLevelLabel}
          cy="adaptive-abstract-level"
        />
      ) : null}
    </span>
  )
}

export default AdaptiveMasteryNote
