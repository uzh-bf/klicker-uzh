import { ElementType } from '@klicker-uzh/graphql/dist/ops'
import { Button } from '@uzh-bf/design-system'
import { nanoid } from 'nanoid'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { ElementFormTypesChoices } from '../types'
import { isEmptyAnswerOption, parseAnswerOptionList } from './answerOptionList'

type Choices = ElementFormTypesChoices['options']['choices']

interface AnswerOptionListInputProps {
  type: ElementFormTypesChoices['type']
  choices: Choices
  onChange: (choices: Choices) => void
  onClose: () => void
}

function AnswerOptionListInput({
  type,
  choices,
  onChange,
  onClose,
}: AnswerOptionListInputProps) {
  const t = useTranslations()
  const [text, setText] = useState('')

  const newOptions = parseAnswerOptionList(text)
  const filledCount = choices.filter(
    (choice) => !isEmptyAnswerOption(choice.value)
  ).length
  const tooManyOptions =
    type === ElementType.Kprim && filledCount + newOptions.length > 4

  const addOptions = () => {
    const remaining = [...newOptions]

    // the editor of an option only picks up external content under a new id
    const filledChoices = choices.map((choice) =>
      remaining.length > 0 && isEmptyAnswerOption(choice.value)
        ? { ...choice, id: nanoid(), value: remaining.shift()! }
        : choice
    )
    const addedChoices = remaining.map((value, ix) => ({
      id: nanoid(),
      ix: choices.length + ix,
      value,
      correct: false,
      feedback: '',
    }))

    onChange([...filledChoices, ...addedChoices])
    onClose()
  }

  return (
    <div className="border-uzh-grey-80 flex flex-col gap-2 rounded border p-2">
      <label htmlFor="answer-option-list" className="text-sm font-bold">
        {t('manage.elements.pasteAnswerList')}
      </label>
      <p id="answer-option-list-help" className="text-sm">
        {t('manage.elements.pasteAnswerListHelp')}
      </p>
      <textarea
        autoFocus
        id="answer-option-list"
        aria-describedby="answer-option-list-help"
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="border-uzh-grey-80 focus:border-primary-40 w-full rounded border p-2 text-sm"
        data-cy="answer-option-list"
      />
      {tooManyOptions ? (
        <p role="alert" className="text-sm text-red-700">
          {t('manage.elements.pasteAnswerListKprimLimit')}
        </p>
      ) : null}
      <div className="flex flex-row justify-end gap-2">
        <Button onClick={onClose} data={{ cy: 'cancel-answer-option-list' }}>
          <Button.Label>{t('shared.generic.cancel')}</Button.Label>
        </Button>
        <Button
          primary
          disabled={newOptions.length === 0 || tooManyOptions}
          onClick={addOptions}
          data={{ cy: 'confirm-answer-option-list' }}
        >
          <Button.Label>
            {t('manage.elements.pasteAnswerListConfirm', {
              count: newOptions.length,
            })}
          </Button.Label>
        </Button>
      </div>
    </div>
  )
}

export default AnswerOptionListInput
