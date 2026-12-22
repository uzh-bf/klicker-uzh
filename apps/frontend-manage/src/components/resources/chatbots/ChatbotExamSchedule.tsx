import { useMutation } from '@apollo/client'
import {
  ChatbotExamScheduleAction,
  MAdjustChatbotExamScheduleDocument,
  MUpdateChatbotExamScheduleDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  Button,
  FormikDatetimePicker,
  FormikNumberField,
  NumberField,
  UserNotification,
} from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { Form, Formik } from 'formik'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import * as Yup from 'yup'

type ExamSchedule = {
  id: string
  opensAt?: string | null
  closesAt?: string | null
  durationMinutes?: number | null
}

type ScheduleValues = {
  opensAt?: Date
  closesAt?: Date
  durationMinutes: number | ''
}

const toDate = (value?: string | null) => (value ? new Date(value) : undefined)

/**
 * Exam window of an assessment chatbot: opening, closing and the duration
 * per student, plus the exam-day controls. The exam chat enforces the
 * window; these settings take effect without a new revision.
 */
function ChatbotExamSchedule({
  chatbotId,
  schedule,
}: {
  chatbotId: string
  schedule: ExamSchedule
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
    } catch {
      setError(t('manage.resources.chatbotExamScheduleError'))
    }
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
        initialValues={{
          opensAt: toDate(schedule.opensAt),
          closesAt: toDate(schedule.closesAt),
          durationMinutes: schedule.durationMinutes ?? '',
        }}
        validationSchema={Yup.object({
          opensAt: Yup.date().nullable(),
          closesAt: Yup.date()
            .nullable()
            .test(
              'afterOpening',
              t('manage.resources.chatbotExamScheduleCloseAfterOpen'),
              function (value) {
                const { opensAt } = this.parent as ScheduleValues
                return !value || !opensAt || dayjs(value).isAfter(opensAt)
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
            await updateSchedule({
              variables: {
                chatbotId,
                opensAt: values.opensAt
                  ? dayjs(values.opensAt).utc().format()
                  : null,
                closesAt: values.closesAt
                  ? dayjs(values.closesAt).utc().format()
                  : null,
                durationMinutes:
                  values.durationMinutes === ''
                    ? null
                    : Number(values.durationMinutes),
              },
            })
          } catch {
            setError(t('manage.resources.chatbotExamScheduleError'))
          }
        }}
      >
        {({ isValid, dirty }) => (
          <Form className="flex flex-wrap items-end gap-4">
            <FormikDatetimePicker
              name="opensAt"
              label={t('manage.resources.chatbotExamOpensAt')}
              granularity="minute"
              dataTrigger={{ cy: 'chatbot-exam-opens-at' }}
            />
            <FormikDatetimePicker
              name="closesAt"
              label={t('manage.resources.chatbotExamClosesAt')}
              granularity="minute"
              dataTrigger={{ cy: 'chatbot-exam-closes-at' }}
            />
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
              disabled={!isValid || !dirty}
              data={{ cy: 'chatbot-exam-schedule-save' }}
            >
              {t('shared.generic.save')}
            </Button>
          </Form>
        )}
      </Formik>

      <div className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3">
        <Button
          onClick={() => void adjust(ChatbotExamScheduleAction.OpenNow)}
          loading={adjusting}
          data={{ cy: 'chatbot-exam-open-now' }}
        >
          {t('manage.resources.chatbotExamOpenNow')}
        </Button>
        <Button
          onClick={() => void adjust(ChatbotExamScheduleAction.CloseNow)}
          loading={adjusting}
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
          disabled={!extendValid || !hasEnd}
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
