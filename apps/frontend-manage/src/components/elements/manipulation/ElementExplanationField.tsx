import { ElementType } from '@klicker-uzh/graphql/dist/ops'
import { FormLabel } from '@uzh-bf/design-system'
import { FastField, FastFieldProps, FormikErrors } from 'formik'
import { useTranslations } from 'next-intl'
import ContentInput from '../../common/ContentInput'
import { ElementFormTypes } from './types'

interface ElementExplanationFieldProps {
  disabled?: boolean
  // increased to show content that was set outside of the editor
  revision?: number
  values: ElementFormTypes
  setFieldValue: (
    field: string,
    value: any,
    shouldValidate?: boolean
  ) => Promise<void | FormikErrors<ElementFormTypes>>
}

function ElementExplanationField({
  disabled,
  revision = 0,
  values,
  setFieldValue,
}: ElementExplanationFieldProps) {
  const t = useTranslations()

  return values.type !== ElementType.Content ? (
    <div className="mt-4">
      <FastField
        key={revision}
        name="explanation"
        questionType={values.type}
        shouldUpdate={(
          next?: { formik: { values: ElementFormTypes } },
          prev?: { formik: { values: ElementFormTypes } }
        ) =>
          (next &&
            prev &&
            'explanation' in next.formik.values &&
            'explanation' in prev.formik.values &&
            next.formik.values.explanation !==
              prev?.formik.values.explanation) ||
          next?.formik.values.type !== prev?.formik.values.type
        }
      >
        {({ field, meta }: FastFieldProps) => (
          <>
            <FormLabel
              required={values.type === ElementType.Flashcard}
              label={t('shared.generic.explanation')}
              labelType="small"
              tooltip={t('manage.elements.explanationTooltip')}
            />
            <ContentInput
              key={`${values.type}-explanation`}
              disabled={disabled}
              error={meta.error}
              touched={meta.touched}
              content={field.value || '<br>'}
              onChange={(newValue: string) =>
                setFieldValue('explanation', newValue)
              }
              placeholder={t('manage.elements.explanationPlaceholder')}
              showToolbarOnFocus={disabled} // show toolbar only when not disabled
              data={{ cy: 'insert-question-explanation' }}
            />
          </>
        )}
      </FastField>
    </div>
  ) : null
}

export default ElementExplanationField
