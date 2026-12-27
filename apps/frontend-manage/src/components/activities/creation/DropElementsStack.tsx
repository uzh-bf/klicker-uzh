import { faPlus } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Dropdown } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import type { ReactElement } from 'react'
import type { ConnectableElement } from 'react-dnd'
import { twMerge } from 'tailwind-merge'

function DropElementsStack({
  type,
  drop,
  isOver,
  index,
  onCreateElement,
  onChooseFromLibrary,
}: {
  type: 'block' | 'stack'
  drop: (
    elementOrNode: ConnectableElement,
    options?: any
  ) => ReactElement | null
  isOver: boolean
  index: number
  onCreateElement?: () => void
  onChooseFromLibrary?: () => void
}) {
  const t = useTranslations()

  return drop(
    <div
      className={twMerge(
        'w-full rounded border border-solid text-center',
        isOver && 'bg-primary-20'
      )}
      data-cy={`drop-elements-${type}-${index}`}
    >
      {onCreateElement && onChooseFromLibrary ? (
        <Dropdown
          items={[
            {
              id: 'create-element',
              label: t('manage.activityWizard.addNewQuestion'),
              onClick: onCreateElement,
              data: { cy: `create-element-${type}-${index}` },
            },
            {
              id: 'choose-from-library',
              label: t('manage.activityWizard.chooseFromLibrary'),
              onClick: onChooseFromLibrary,
              data: { cy: `choose-from-library-${type}-${index}` },
            },
          ]}
          trigger={
            <>
              <FontAwesomeIcon icon={faPlus} size="lg" />
              <span className="sr-only">
                {t('manage.activityWizard.addQuestionToBlock', {
                  number: index + 1,
                })}
              </span>
            </>
          }
          className={{
            viewport: 'z-20',
            trigger: 'h-7 w-full justify-center border-0 bg-transparent p-0.5',
          }}
          data={{ cy: `add-element-${type}-${index}` }}
        />
      ) : (
        <div className="p-0.5">
          <FontAwesomeIcon icon={faPlus} size="lg" />
        </div>
      )}
    </div>
  )
}

export default DropElementsStack
