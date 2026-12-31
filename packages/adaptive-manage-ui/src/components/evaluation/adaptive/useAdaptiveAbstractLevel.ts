import { useTranslations } from 'next-intl'
import { useCallback } from 'react'
import { formatAdaptiveAbstractLevel } from './formatAdaptiveAbstractLevel'

/** Localized `formatAdaptiveAbstractLevel`. */
export function useAdaptiveAbstractLevel() {
  const t = useTranslations('manage.evaluation.adaptive.abstractLevel')
  return useCallback(
    (result: Parameters<typeof formatAdaptiveAbstractLevel>[0]) =>
      formatAdaptiveAbstractLevel(result, {
        mastered: (level) => t('mastered', { level }),
        notYetMastered: (level) => t('notYetMastered', { level }),
      }),
    [t]
  )
}
