import { useQuery } from '@apollo/client'
import {
  type Element,
  GetUserTagsDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { Card, CardContent, CardHeader, CardTitle } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { type Dispatch, type SetStateAction, useMemo } from 'react'
import Select from 'react-select'
import Creatable from 'react-select/creatable'
import { twMerge } from 'tailwind-merge'
import type { ElementBatchOperationActions } from '../types'

const toOption = (name: string) => ({ label: name, value: name })

function ElementTagsCard({
  disabled,
  selectedElements,
  selectedActions,
  setSelectedActions,
}: {
  disabled: boolean
  selectedElements: Element[]
  selectedActions: ElementBatchOperationActions
  setSelectedActions: Dispatch<SetStateAction<ElementBatchOperationActions>>
}) {
  const t = useTranslations()
  const { data } = useQuery(GetUserTagsDocument)
  const { addTags = [], removeTags = [] } = selectedActions

  const userTags = data?.userTags?.map((tag) => tag.name) ?? []
  const assignedTags = useMemo(
    () => [
      ...new Set(
        selectedElements.flatMap(
          (element) => element.tags?.map((tag) => tag.name) ?? []
        )
      ),
    ],
    [selectedElements]
  )

  const setTags = (
    field: 'addTags' | 'removeTags',
    options: readonly { value: string }[]
  ) => {
    setSelectedActions((prev) => ({
      ...prev,
      archive: false,
      unarchive: false,
      [field]:
        options.length > 0 ? options.map((option) => option.value) : undefined,
    }))
  }

  return (
    <Card
      className={twMerge(
        'gap-1 px-4 py-3',
        (addTags.length > 0 || removeTags.length > 0) &&
          'ring-primary-100 ring-1'
      )}
    >
      <CardHeader className="px-0">
        <CardTitle className="font-normal">
          {t('manage.questionPool.modifyTags')}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-3 px-0 text-sm lg:grid-cols-2">
        <div data-cy="batch-add-tags">
          <label htmlFor="batch-add-tags-input">
            {t('manage.questionPool.batchAddTags')}
          </label>
          <Creatable
            isMulti
            inputId="batch-add-tags-input"
            isDisabled={disabled}
            menuPosition="fixed"
            value={addTags.map(toOption)}
            options={userTags
              .filter((tag) => !removeTags.includes(tag))
              .map(toOption)}
            onChange={(options) => setTags('addTags', options)}
            placeholder={t('manage.questionPool.selectOrType')}
          />
        </div>
        <div data-cy="batch-remove-tags">
          <label htmlFor="batch-remove-tags-input">
            {t('manage.questionPool.batchRemoveTags')}
          </label>
          <Select
            isMulti
            inputId="batch-remove-tags-input"
            isDisabled={disabled || assignedTags.length === 0}
            menuPosition="fixed"
            value={removeTags.map(toOption)}
            options={assignedTags
              .filter((tag) => !addTags.includes(tag))
              .map(toOption)}
            onChange={(options) => setTags('removeTags', options)}
            placeholder=""
          />
        </div>
      </CardContent>
    </Card>
  )
}

export default ElementTagsCard
