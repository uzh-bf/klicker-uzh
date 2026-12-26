import { useMutation } from '@apollo/client'
import {
  ChatbotExamScheduleAction,
  MAdjustChatbotExamScheduleDocument,
  MUpdateChatbotExamScheduleDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  Button,
  FormikNumberField,
  NumberField,
  UserNotification,
} from '@uzh-bf/design-system'
import { Field, Form, Formik } from 'formik'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import * as Yup from 'yup'
import { NavigationStateReporter } from './ChatbotAuthoring'
import type { ChatbotNavigationState } from './chatbotWorkspace'
import {
  EXAM_TIME_ZONE,
  fromZonedInputValue,
  toZonedInputValue,
} from './examScheduleTime'

type ExamSchedule = {
  id: string
  opensAt?: string | null
  closesAt?: string | null
  durationMinutes?: number | null
}

type ScheduleValues = {
  // datetime-local values, read as Zurich wall-clock time
  opensAt: string
  closesAt: string
  durationMinutes: number | ''
}

/**
 * Exam window of an assessment chatbot: opening, closing and the duration
 * per student, plus the exam-day controls. The exam chat enforces the
 * window; these settings take effect without a new revision.
 */
function ChatbotExamSchedule({
  chatbotId,
  schedule,
  onChanged,
  onNavigationStateChange,
}: {
  chatbotId: string
  schedule: ExamSchedule
  onChanged?: () => void
  onNavigationStateChange: (state: ChatbotNavigationState) => void
}) {
  const t = useTranslations()
  const [extendMinutes, setExtendMinutes] = useState<string>('5')
  const [error, setError] = useState<string | null>(null)
  const [updateSchedule, { loading: saving }] = useMutation(
    MUpdateChatbotExamScheduleDocument
  )
  const [adjustSchedule, { loading: adjusting }] = useMutation(
    MAdjustChatbotExamScheduleDocument
  )

  const adjust = async (action: ChatbotExamScheduleAction) => {
    setError(null)
    try {
      await adjustSchedule({
        variables: {
          chatbotId,
          action,
          minutes:
            action === ChatbotExamScheduleAction.Extend
              ? Number(extendMinutes)
              : undefined,
        },
      })
      onChanged?.()
    } catch {
      setError(t('manage.resources.chatbotExamScheduleError'))
    }
  }

  const initialValues: ScheduleValues = {
    opensAt: toZonedInputValue(schedule.opensAt),
    closesAt: toZonedInputValue(schedule.closesAt),
    durationMinutes: schedule.durationMinutes ?? '',
  }

  const extendValue = Number(extendMinutes)
  const extendValid =
    Number.isInteger(extendValue) && extendValue >= 1 && extendValue <= 240
  const hasEnd =
    Boolean(schedule.closesAt) ||
    (schedule.durationMinutes !== null &&
      schedule.durationMinutes !== undefined)

  return (
    <section
      className="space-y-3 rounded-lg border border-gray-200 bg-white px-4 py-3"
      data-cy="chatbot-exam-schedule"
    >
      <div>
        <h3 className="font-semibold text-gray-900">
          {t('manage.resources.chatbotExamScheduleTitle')}
        </h3>
        <p className="text-sm text-gray-600">
          {t('manage.resources.chatbotExamScheduleDescription')}
        </p>
      </div>

      <Formik<ScheduleValues>
        enableReinitialize
        initialValues={initialValues}
        validationSchema={Yup.object({
          opensAt: Yup.string(),
          closesAt: Yup.string().test(
            'afterOpening',
            t('manage.resources.chatbotExamScheduleCloseAfterOpen'),
            (value, context) => {
              const opensAt = fromZonedInputValue(
                (context.parent as ScheduleValues).opensAt ?? ''
              )
              const closesAt = fromZonedInputValue(value ?? '')
              return !opensAt || !closesAt || closesAt > opensAt
            }
          ),
          durationMinutes: Yup.number()
            .transform((value, original) =>
              original === '' ? undefined : value
            )
            .integer()
            .min(1)
            .max(1440),
        })}
        onSubmit={async (values) => {
          setError(null)
          try {
            // Only edited fields are sent: the server keeps the others, with
            // their exact time and any change made elsewhere since.
            await updateSchedule({
              variables: {
                chatbotId,
                ...(values.opensAt !== initialValues.opensAt && {
                  opensAt: fromZonedInputValue(values.opensAt),
                }),
                ...(values.closesAt !== initialValues.closesAt && {
                  closesAt: fromZonedInputValue(values.closesAt),
                }),
                ...(values.durationMinutes !==
                  initialValues.durationMinutes && {
                  durationMinutes:
                    values.durationMinutes === ''
                      ? null
                      : Number(values.durationMinutes),
                }),
              },
            })
            onChanged?.()
          } catch {
            setError(t('manage.resources.chatbotExamScheduleError'))
          }
        }}
      >
        {({ isValid, dirty, errors }) => (
          <Form className="flex flex-wrap items-end gap-4">
            <NavigationStateReporter
              dirty={dirty}
              pending={saving || adjusting}
              onChange={onNavigationStateChange}
            />
            {(['opensAt', 'closesAt'] as const).map((name) => (
              <label
                key={name}
                htmlFor={`chatbot-exam-${name}`}
                className="flex flex-col gap-1 text-sm font-medium"
              >
                {t(
                  name === 'opensAt'
                    ? 'manage.resources.chatbotExamOpensAt'
                    : 'manage.resources.chatbotExamClosesAt',
                  { timeZone: EXAM_TIME_ZONE }
                )}
                <Field
                  id={`chatbot-exam-${name}`}
                  type="datetime-local"
                  name={name}
                  className="h-10 rounded-md border border-slate-300 px-2 font-normal"
                  data-cy={`chatbot-exam-${name === 'opensAt' ? 'opens' : 'closes'}-at`}
                />
              </label>
            ))}
            <FormikNumberField
              name="durationMinutes"
              label={t('manage.resources.chatbotExamDuration')}
              tooltip={t('manage.resources.chatbotExamDurationTooltip')}
              precision={0}
              min={1}
              max={1440}
              className={{ root: 'w-40' }}
              data={{ cy: 'chatbot-exam-duration' }}
            />
            <Button
              type="submit"
              primary
              loading={saving}
              disabled={!isValid || !dirty || adjusting}
              data={{ cy: 'chatbot-exam-schedule-save' }}
            >
              {t('shared.generic.save')}
            </Button>
            {errors.closesAt ? (
              <p role="alert" className="w-full text-xs text-red-600">
                {errors.closesAt}
              </p>
            ) : null}
          </Form>
        )}
      </Formik>

      {hasEnd ? null : (
        <UserNotification
          type="warning"
          message={t('manage.resources.chatbotExamNoEndWarning')}
          data={{ cy: 'chatbot-exam-no-end-warning' }}
        />
      )}

      <div className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3">
        <Button
          onClick={() => void adjust(ChatbotExamScheduleAction.OpenNow)}
          loading={adjusting}
          disabled={saving}
          data={{ cy: 'chatbot-exam-open-now' }}
        >
          {t('manage.resources.chatbotExamOpenNow')}
        </Button>
        <Button
          onClick={() => void adjust(ChatbotExamScheduleAction.CloseNow)}
          loading={adjusting}
          disabled={saving}
          data={{ cy: 'chatbot-exam-close-now' }}
        >
          {t('manage.resources.chatbotExamCloseNow')}
        </Button>
        <NumberField
          value={extendMinutes}
          onChange={(value) => setExtendMinutes(value)}
          label={t('manage.resources.chatbotExamExtendMinutes')}
          precision={0}
          min={1}
          max={240}
          className={{ field: 'w-32' }}
          data={{ cy: 'chatbot-exam-extend-minutes' }}
        />
        <Button
          onClick={() => void adjust(ChatbotExamScheduleAction.Extend)}
          loading={adjusting}
          disabled={!extendValid || !hasEnd || saving}
          data={{ cy: 'chatbot-exam-extend' }}
        >
          {t('manage.resources.chatbotExamExtend')}
        </Button>
      </div>
      <p className="text-xs text-gray-500">
        {t('manage.resources.chatbotExamControlsHint')}
      </p>

      {error ? (
        <UserNotification
          type="error"
          message={error}
          data={{ cy: 'chatbot-exam-schedule-error' }}
        />
      ) : null}
    </section>
  )
}

export default ChatbotExamSchedule
