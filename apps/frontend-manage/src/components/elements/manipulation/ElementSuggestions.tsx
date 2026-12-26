import {
  faSpinner,
  faWandMagicSparkles,
} from '@fortawesome/free-solid-svg-icons'
import { ElementType } from '@klicker-uzh/graphql/dist/ops'
import { Markdown } from '@klicker-uzh/markdown'
import {
  KPRIM_OPTION_COUNT,
  MANAGE_SUGGESTION_INSTRUCTION_MAX_LENGTH,
  type ManageQuestionSuggestionsRequest,
} from '@klicker-uzh/types'
import { Button } from '@uzh-bf/design-system'
import type { FormikErrors } from 'formik'
import { nanoid } from 'nanoid'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { requestManageSuggestions } from '../../../lib/manageSuggestions'
import type { ElementFormTypes, ElementFormTypesChoices } from './types'

const SUGGESTION_TYPES: Record<
  ElementFormTypesChoices['type'],
  ManageQuestionSuggestionsRequest['type']
> = {
  [ElementType.Sc]: 'SC',
  [ElementType.Mc]: 'MC',
  [ElementType.Kprim]: 'KPRIM',
}

type Suggestion = { id: string; text: string } & (
  | { kind: 'distractor'; feedback: string }
  | { kind: 'feedback'; choiceId: string }
  | { kind: 'explanation' }
)

interface ElementSuggestionsProps {
  values: ElementFormTypesChoices
  setFieldValue: (
    field: string,
    value: any,
    shouldValidate?: boolean
  ) => Promise<void | FormikErrors<ElementFormTypes>>
  onExplanationReplaced: () => void
}

// The rich text editor stores an empty field as a line break.
function getText(value?: string | null) {
  const text = value?.trim()
  return !text || text === '<br>' ? null : text
}

function ElementSuggestions({
  values,
  setFieldValue,
  onExplanationReplaced,
}: ElementSuggestionsProps) {
  const t = useTranslations()
  const [open, setOpen] = useState(false)
  const [instruction, setInstruction] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<'RATE_LIMITED' | 'FAILED'>()
  const [suggestions, setSuggestions] = useState<Suggestion[]>()
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => abortControllerRef.current?.abort(), [])

  const { choices, hasSampleSolution, hasAnswerFeedbacks } = values.options
  const content = getText(values.content)
  const filledChoices = choices.flatMap((choice) => {
    const text = getText(choice.value)
    return text ? [{ id: choice.id, text, correct: !!choice.correct }] : []
  })
  const ready =
    hasSampleSolution &&
    content !== null &&
    filledChoices.some((choice) => choice.correct)
  const distractorsFull =
    values.type === ElementType.Kprim &&
    filledChoices.length >= KPRIM_OPTION_COUNT

  const requestSuggestions = async () => {
    if (!content) return
    abortControllerRef.current?.abort()
    const abortController = new AbortController()
    abortControllerRef.current = abortController

    setLoading(true)
    setError(undefined)
    setSuggestions(undefined)
    const result = await requestManageSuggestions(
      {
        task: 'question',
        type: SUGGESTION_TYPES[values.type],
        content,
        explanation: getText(values.explanation),
        options: filledChoices.map(({ text, correct }) => ({ text, correct })),
        instruction: instruction.trim() || null,
      },
      abortController.signal
    )
    if (abortController.signal.aborted) return

    setLoading(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    const { distractors, feedbacks, explanation } = result.suggestions
    setSuggestions([
      ...distractors.map(({ text, feedback }) => ({
        id: nanoid(),
        kind: 'distractor' as const,
        text,
        feedback,
      })),
      ...feedbacks.map(({ option, text }) => ({
        id: nanoid(),
        kind: 'feedback' as const,
        choiceId: filledChoices[option]!.id,
        text,
      })),
      ...(explanation
        ? [{ id: nanoid(), kind: 'explanation' as const, text: explanation }]
        : []),
    ])
  }

  // The editor of a field only picks up external content when it is remounted,
  // which a new choice id or a new revision of the explanation triggers.
  const accept = async (suggestion: Suggestion) => {
    if (suggestion.kind === 'explanation') {
      await setFieldValue('explanation', suggestion.text)
      onExplanationReplaced()
    } else if (suggestion.kind === 'distractor') {
      const newChoice = {
        id: nanoid(),
        value: suggestion.text,
        correct: false,
        feedback: suggestion.feedback,
      }
      const emptyIx = choices.findIndex((choice) => !getText(choice.value))
      await setFieldValue(
        'options.choices',
        emptyIx === -1
          ? [...choices, { ...newChoice, ix: choices.length }]
          : choices.map((choice, ix) =>
              ix === emptyIx ? { ...newChoice, ix: choice.ix } : choice
            )
      )
    } else {
      const choiceId = nanoid()
      await setFieldValue('options', {
        ...values.options,
        hasAnswerFeedbacks: true,
        choices: choices.map((choice) =>
          choice.id === suggestion.choiceId
            ? { ...choice, id: choiceId, feedback: suggestion.text }
            : choice
        ),
      })
    }
    setSuggestions((prev) => prev?.filter(({ id }) => id !== suggestion.id))
  }

  if (!open) {
    return (
      <Button
        fluid
        className={{ root: 'mt-2' }}
        onClick={() => setOpen(true)}
        data={{ cy: 'open-element-suggestions' }}
      >
        <Button.Icon icon={faWandMagicSparkles} />
        <Button.Label>{t('manage.elements.suggestions.open')}</Button.Label>
      </Button>
    )
  }

  const visibleSuggestions = suggestions?.filter(
    (suggestion) =>
      suggestion.kind !== 'feedback' ||
      choices.some((choice) => choice.id === suggestion.choiceId)
  )
  const sections = [
    {
      kind: 'distractor',
      title: t('manage.elements.suggestions.distractors'),
      acceptLabel: t('manage.elements.suggestions.add'),
    },
    {
      kind: 'feedback',
      title: t('manage.elements.suggestions.feedbacks'),
      hint: hasAnswerFeedbacks
        ? undefined
        : t('manage.elements.suggestions.feedbacksEnable'),
      acceptLabel: t('manage.elements.suggestions.accept'),
    },
    {
      kind: 'explanation',
      title: t('shared.generic.explanation'),
      acceptLabel: t('manage.elements.suggestions.accept'),
    },
  ] as const

  return (
    <section
      aria-labelledby="element-suggestions-title"
      className="border-uzh-grey-80 mt-2 flex flex-col gap-3 rounded border p-3 text-sm"
      data-cy="element-suggestions"
    >
      <div>
        <h3 id="element-suggestions-title" className="font-bold">
          {t('manage.elements.suggestions.open')}
        </h3>
        <p>{t('manage.elements.suggestions.description')}</p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="element-suggestions-instruction">
          {t('manage.elements.suggestions.instruction')}
        </label>
        <div className="flex flex-row gap-2">
          <input
            id="element-suggestions-instruction"
            type="text"
            maxLength={MANAGE_SUGGESTION_INSTRUCTION_MAX_LENGTH}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              // must not submit the surrounding form
              if (e.key !== 'Enter') return
              e.preventDefault()
              if (ready && !loading) void requestSuggestions()
            }}
            placeholder={t(
              'manage.elements.suggestions.instructionPlaceholder'
            )}
            className="border-uzh-grey-80 focus:border-primary-40 h-9 flex-1 rounded border px-2 text-sm"
            data-cy="element-suggestions-instruction"
          />
          <Button
            primary
            disabled={!ready || loading}
            onClick={() => void requestSuggestions()}
            data={{ cy: 'request-element-suggestions' }}
          >
            <Button.Icon
              icon={loading ? faSpinner : faWandMagicSparkles}
              className={{ root: loading ? 'animate-spin' : '' }}
            />
            <Button.Label>
              {t('manage.elements.suggestions.request')}
            </Button.Label>
          </Button>
        </div>
      </div>
      {!ready ? (
        <p data-cy="element-suggestions-requirements">
          {t('manage.elements.suggestions.requirements')}
        </p>
      ) : null}
      <div aria-live="polite" className="flex flex-col gap-3">
        {loading ? <p>{t('manage.elements.suggestions.loading')}</p> : null}
        {error ? (
          <p role="alert" className="text-red-700">
            {error === 'RATE_LIMITED'
              ? t('manage.elements.suggestions.rateLimited')
              : t('manage.elements.suggestions.failed')}
          </p>
        ) : null}
        {visibleSuggestions?.length === 0 ? (
          <p>{t('manage.elements.suggestions.empty')}</p>
        ) : null}
        {sections.map((section) => {
          const entries = visibleSuggestions?.filter(
            ({ kind }) => kind === section.kind
          )
          if (!entries || entries.length === 0) return null
          return (
            <div key={section.kind} className="flex flex-col gap-1">
              <h4 className="font-bold">{section.title}</h4>
              {'hint' in section && section.hint ? <p>{section.hint}</p> : null}
              <ul className="flex flex-col gap-2">
                {entries.map((entry, ix) => (
                  <li
                    key={entry.id}
                    className="flex flex-row items-start justify-between gap-3 rounded bg-slate-50 p-2"
                  >
                    <div className="min-w-0 flex-1">
                      {entry.kind === 'feedback' ? (
                        <Markdown
                          className={{ root: 'prose-sm font-bold' }}
                          content={
                            choices.find(({ id }) => id === entry.choiceId)
                              ?.value ?? ''
                          }
                        />
                      ) : null}
                      <Markdown
                        className={{ root: 'prose-sm' }}
                        content={entry.text}
                      />
                      {entry.kind === 'distractor' && entry.feedback ? (
                        <Markdown
                          className={{ root: 'prose-sm text-slate-600' }}
                          content={entry.feedback}
                        />
                      ) : null}
                    </div>
                    <Button
                      disabled={entry.kind === 'distractor' && distractorsFull}
                      onClick={() => void accept(entry)}
                      className={{ root: 'h-8 text-sm' }}
                      data={{ cy: `accept-suggestion-${entry.kind}-${ix}` }}
                    >
                      <Button.Label>{section.acceptLabel}</Button.Label>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default ElementSuggestions
