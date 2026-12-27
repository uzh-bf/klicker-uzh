import { markdownToPlainText } from '@klicker-uzh/markdown'
import { suggestElementTitle } from '@lib/suggestElementTitle'
import { useFormikContext } from 'formik'
import { useEffect, useRef } from 'react'
import type { ElementFormTypes } from './types'

const suggest = (content?: string) =>
  suggestElementTitle(markdownToPlainText(content ?? ''))

/**
 * Fill the title of a new element from its content until the user enters a
 * title of their own.
 */
function ElementTitleSuggestion() {
  const { values, initialValues, setFieldValue } =
    useFormikContext<ElementFormTypes>()
  const previousContent = useRef(initialValues.content)

  useEffect(() => {
    if (values.content === previousContent.current) return

    const previousSuggestion = suggest(previousContent.current)
    previousContent.current = values.content

    if (!values.name || values.name === previousSuggestion) {
      setFieldValue('name', suggest(values.content))
    }
  }, [values.content, values.name, setFieldValue])

  return null
}

export default ElementTitleSuggestion
