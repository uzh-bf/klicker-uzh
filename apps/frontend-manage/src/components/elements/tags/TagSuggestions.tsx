import {
  faPlus,
  faSpinner,
  faWandMagicSparkles,
} from '@fortawesome/free-solid-svg-icons'
import { MANAGE_SUGGESTION_MAX_TAGS } from '@klicker-uzh/types'
import { Button } from '@uzh-bf/design-system'
import { useFormikContext } from 'formik'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import {
  getManageSuggestionAvailability,
  requestManageSuggestions,
} from '../../../lib/manageSuggestions'
import type { ElementFormTypes } from '../manipulation/types'

function isFilled(value?: string | null): value is string {
  // The rich text editor stores an empty field as a line break.
  return !!value?.trim() && value.trim() !== '<br>'
}

/** Offers matching tags that the lecturer already uses, never new ones. */
function TagSuggestions({ userTags }: { userTags: string[] }) {
  const t = useTranslations()
  const { values, setFieldValue } = useFormikContext<ElementFormTypes>()
  const [available, setAvailable] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<'RATE_LIMITED' | 'FAILED'>()
  const [suggestions, setSuggestions] = useState<string[]>()
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let mounted = true
    void getManageSuggestionAvailability().then(({ tags }) => {
      if (mounted) setAvailable(tags)
    })
    return () => {
      mounted = false
      abortControllerRef.current?.abort()
    }
  }, [])

  const selectedTags = values.tags ?? []
  const candidates = userTags.filter((tag) => !selectedTags.includes(tag))
  if (!available || userTags.length === 0) return null

  const requestTags = async () => {
    const abortController = new AbortController()
    abortControllerRef.current = abortController
    setLoading(true)
    setError(undefined)
    setSuggestions(undefined)
    const result = await requestManageSuggestions(
      {
        task: 'tags',
        name: values.name ?? '',
        content: values.content,
        options:
          'options' in values && values.options && 'choices' in values.options
            ? values.options.choices
                .map((choice) => choice.value)
                .filter(isFilled)
            : [],
        tags: candidates.slice(0, MANAGE_SUGGESTION_MAX_TAGS),
      },
      abortController.signal
    )
    if (abortController.signal.aborted) return
    setLoading(false)
    if (result.ok) setSuggestions(result.suggestions.tags)
    else setError(result.error)
  }

  const visibleSuggestions = suggestions?.filter(
    (tag) => !selectedTags.includes(tag)
  )

  return (
    <div
      aria-live="polite"
      className="mt-1 flex flex-row flex-wrap items-center gap-2 text-sm"
      data-cy="tag-suggestions"
    >
      <Button
        basic
        disabled={
          loading || candidates.length === 0 || !isFilled(values.content)
        }
        onClick={() => void requestTags()}
        className={{
          root: 'text-primary-100 gap-1.5 disabled:text-slate-500',
        }}
        data={{ cy: 'request-tag-suggestions' }}
      >
        <Button.Icon
          icon={loading ? faSpinner : faWandMagicSparkles}
          className={{ root: loading ? 'animate-spin' : '' }}
        />
        <Button.Label>
          {t('manage.elements.tagSuggestions.request')}
        </Button.Label>
      </Button>
      {visibleSuggestions?.map((tag, ix) => (
        <Button
          key={tag}
          onClick={() => void setFieldValue('tags', [...selectedTags, tag])}
          className={{ root: 'h-7 px-2 text-sm' }}
          data={{ cy: `accept-tag-suggestion-${ix}` }}
        >
          <Button.Icon icon={faPlus} />
          <Button.Label>{tag}</Button.Label>
        </Button>
      ))}
      {suggestions?.length === 0 ? (
        <span>{t('manage.elements.tagSuggestions.empty')}</span>
      ) : null}
      {error ? (
        <span role="alert" className="text-red-700">
          {error === 'RATE_LIMITED'
            ? t('manage.elements.suggestions.rateLimited')
            : t('manage.elements.suggestions.failed')}
        </span>
      ) : null}
    </div>
  )
}

export default TagSuggestions
