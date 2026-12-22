import { useMutation, useQuery } from '@apollo/client'
import {
  AddCourseArtifactDocument,
  GetCourseArtifactsDocument,
  GetUserArtifactsDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  Button,
  FormikDatetimePicker,
  FormikSwitchField,
  FormikTextareaField,
  FormikTextField,
  Modal,
  SelectField,
  UserNotification,
} from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { Form, Formik } from 'formik'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import * as yup from 'yup'
import useArtifactErrorMessage from './useArtifactErrorMessage'

type Source = 'existing' | 'paste'

function AddCourseArtifactModal({
  courseId,
  onClose,
}: {
  courseId: string
  onClose: () => void
}) {
  const t = useTranslations()
  const errorMessage = useArtifactErrorMessage()
  const [failure, setFailure] = useState<string | null>(null)
  const [chosenSource, setSource] = useState<Source | null>(null)
  const { data, loading } = useQuery(GetUserArtifactsDocument, {
    fetchPolicy: 'network-only',
  })
  const [addArtifact] = useMutation(AddCourseArtifactDocument, {
    refetchQueries: [
      { query: GetCourseArtifactsDocument, variables: { courseId } },
    ],
    awaitRefetchQueries: true,
  })
  const artifacts = data?.userArtifacts ?? []
  const source =
    chosenSource ?? (loading || artifacts.length > 0 ? 'existing' : 'paste')

  return (
    <Modal
      open
      onClose={onClose}
      title={t('manage.artifacts.add')}
      data={{ cy: 'add-course-artifact-modal' }}
      dataCloseButton={{ cy: 'close-add-course-artifact' }}
      className={{ content: 'max-w-3xl pb-2' }}
    >
      <Formik
        initialValues={{
          artifactId: '',
          html: '',
          title: '',
          instructions: '',
          isHandInEnabled: false,
          handInDeadline: undefined as Date | undefined,
        }}
        validationSchema={yup.object({
          title: yup
            .string()
            .trim()
            .max(200)
            .required(t('manage.artifacts.titleRequired')),
          instructions: yup.string().max(5000),
        })}
        onSubmit={async (values) => {
          setFailure(null)
          try {
            const { data: added } = await addArtifact({
              variables: {
                courseId,
                title: values.title,
                instructions: values.instructions || null,
                artifactId: source === 'existing' ? values.artifactId : null,
                html: source === 'paste' ? values.html : null,
                isHandInEnabled: values.isHandInEnabled,
                handInDeadline:
                  values.isHandInEnabled && values.handInDeadline
                    ? dayjs(values.handInDeadline).toISOString()
                    : null,
              },
            })
            if (!added?.addCourseArtifact) throw new Error('No access')
            onClose()
          } catch (error) {
            setFailure(errorMessage(error))
          }
        }}
      >
        {({ values, setFieldValue, isValid, isSubmitting }) => (
          <Form className="flex flex-col gap-4">
            <fieldset className="flex flex-row gap-2">
              <legend className="mb-1 text-sm font-bold">
                {t('manage.artifacts.source')}
              </legend>
              {(['existing', 'paste'] as const).map((option) => (
                <Button
                  key={option}
                  active={source === option}
                  onClick={() => setSource(option)}
                  data={{ cy: `artifact-source-${option}` }}
                >
                  <Button.Label>
                    {t(`manage.artifacts.sources.${option}`)}
                  </Button.Label>
                </Button>
              ))}
            </fieldset>

            {source === 'existing' ? (
              artifacts.length > 0 ? (
                <SelectField
                  required
                  value={values.artifactId}
                  label={t('manage.artifacts.artifact')}
                  placeholder={t('manage.artifacts.choose')}
                  items={artifacts.map((artifact) => ({
                    value: artifact.id,
                    label: `${artifact.title} (${dayjs(artifact.updatedAt).format('DD.MM.YYYY')})`,
                    shortLabel: artifact.title,
                    data: { cy: `select-artifact-${artifact.title}` },
                  }))}
                  onChange={(id: string) => {
                    setFieldValue('artifactId', id)
                    const chosen = artifacts.find((entry) => entry.id === id)
                    if (chosen && !values.title)
                      setFieldValue('title', chosen.title)
                  }}
                  data={{ cy: 'select-artifact' }}
                />
              ) : (
                <UserNotification
                  message={
                    loading
                      ? t('shared.generic.loading')
                      : t('manage.artifacts.noneYet')
                  }
                />
              )
            ) : (
              <FormikTextareaField
                required
                name="html"
                label={t('manage.artifacts.html')}
                placeholder="<!DOCTYPE html>"
                tooltip={t('manage.artifacts.htmlHint')}
                className={{ input: 'h-48 font-mono text-xs' }}
                data={{ cy: 'artifact-html' }}
              />
            )}

            <FormikTextField
              required
              name="title"
              label={t('manage.artifacts.title')}
              data={{ cy: 'artifact-title' }}
            />
            <FormikTextareaField
              name="instructions"
              label={t('manage.artifacts.instructions')}
              placeholder={t('manage.artifacts.instructionsPlaceholder')}
              className={{ label: 'mb-1' }}
              data={{ cy: 'artifact-instructions' }}
            />
            <div className="flex flex-col gap-4 md:flex-row md:items-end">
              <FormikSwitchField
                name="isHandInEnabled"
                label={t('manage.artifacts.allowHandIn')}
                data={{ cy: 'artifact-hand-in-enabled' }}
              />
              {values.isHandInEnabled && (
                <FormikDatetimePicker
                  name="handInDeadline"
                  label={t('manage.artifacts.deadline')}
                  placeholder={t('manage.artifacts.noDeadline')}
                  granularity="minute"
                  dataTrigger={{ cy: 'artifact-deadline' }}
                />
              )}
            </div>

            {failure && <UserNotification type="error" message={failure} />}

            <div className="flex justify-between gap-2">
              <Button
                onClick={onClose}
                data={{ cy: 'cancel-add-course-artifact' }}
              >
                <Button.Label>{t('shared.generic.cancel')}</Button.Label>
              </Button>
              <Button
                type="submit"
                primary
                loading={isSubmitting}
                disabled={
                  !isValid ||
                  isSubmitting ||
                  !values.title ||
                  !(source === 'existing' ? values.artifactId : values.html)
                }
                data={{ cy: 'submit-course-artifact' }}
              >
                <Button.Label>{t('manage.artifacts.submit')}</Button.Label>
              </Button>
            </div>
          </Form>
        )}
      </Formik>
    </Modal>
  )
}

export default AddCourseArtifactModal
