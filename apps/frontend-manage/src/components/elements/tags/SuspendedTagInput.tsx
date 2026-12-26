import { useSuspenseQuery } from '@apollo/client'
import { GetUserTagsDocument } from '@klicker-uzh/graphql/dist/ops'
import { useField } from 'formik'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'
import Creatable from 'react-select/creatable'
import { useManageAssistantAvailable } from '../../featureFlags/ManageFeatureFlagProvider'
import { ElementFormTypes } from '../manipulation/types'
import TagSuggestions from './TagSuggestions'

function SuspendedTagInput({ disabled }: { disabled: boolean }) {
  const t = useTranslations()
  const [field, _, helpers] = useField<ElementFormTypes['tags']>('tags')
  const { data } = useSuspenseQuery(GetUserTagsDocument)
  const suggestionsAvailable = useManageAssistantAvailable()

  const tags = useMemo(
    () => field.value?.map((tag) => ({ label: tag, value: tag })),
    [field.value]
  )

  const options = [
    ...(tags ?? []),
    ...(data.userTags ?? []).map((tag) => ({
      label: tag.name,
      value: tag.name,
    })),
  ]

  return (
    <>
      <Creatable
        isClearable
        isMulti
        isDisabled={disabled}
        value={tags}
        options={options}
        classNames={{
          container: () => 'w-full h-9',
        }}
        onChange={(newValue) =>
          helpers.setValue(newValue.map((tag) => tag.value))
        }
        onCreateOption={(newTag) =>
          helpers.setValue([...(field.value ?? []), newTag])
        }
        placeholder={t('manage.questionPool.selectOrType')}
      />
      {suggestionsAvailable && !disabled ? (
        <TagSuggestions
          userTags={(data.userTags ?? []).map((tag) => tag.name)}
        />
      ) : null}
    </>
  )
}

export default SuspendedTagInput
