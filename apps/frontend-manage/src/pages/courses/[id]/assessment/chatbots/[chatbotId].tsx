import { useQuery } from '@apollo/client'
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import {
  ChatbotStatus,
  type FChatbotExamStudentFragment,
  QGetChatbotExamMonitorDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, H1, H2, UserNotification } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import ChatbotExamHealth from '../../../../../components/courses/chatbotExam/ChatbotExamHealth'
import ChatbotExamResetModal from '../../../../../components/courses/chatbotExam/ChatbotExamResetModal'
import ChatbotExamStudentsTable from '../../../../../components/courses/chatbotExam/ChatbotExamStudentsTable'
import Layout from '../../../../../components/Layout'
import ChatbotExamSchedule from '../../../../../components/resources/chatbots/ChatbotExamSchedule'
import { EXAM_TIME_ZONE } from '../../../../../components/resources/chatbots/examScheduleTime'
import useChatbotNavigationGuard from '../../../../../components/resources/chatbots/useChatbotNavigationGuard'

const POLL_INTERVAL_SECONDS = 15

function ChatbotExam() {
  const t = useTranslations()
  const formatter = useFormatter()
  const router = useRouter()
  const { id: courseId, chatbotId } = router.query
  const ready = typeof courseId === 'string' && typeof chatbotId === 'string'

  const [resetStudent, setResetStudent] =
    useState<FChatbotExamStudentFragment | null>(null)

  const { data, previousData, error, refetch } = useQuery(
    QGetChatbotExamMonitorDocument,
    {
      variables: {
        courseId: ready ? courseId : '',
        chatbotId: ready ? chatbotId : '',
      },
      skip: !ready,
      fetchPolicy: 'network-only',
      nextFetchPolicy: 'cache-first',
      pollInterval: POLL_INTERVAL_SECONDS * 1000,
    }
  )

  const [scheduleState, setScheduleState] = useState({
    dirty: false,
    pending: false,
  })
  useChatbotNavigationGuard({
    router,
    state: scheduleState,
    discardMessage: t('manage.resources.chatbotDiscardChangesConfirmation'),
    pendingMessage: t('manage.resources.chatbotNavigationPending'),
  })

  // A failed refresh keeps the last known state on screen.
  const lastMonitor = (data ?? previousData)?.chatbotExamMonitor
  const monitor = lastMonitor?.id === chatbotId ? lastMonitor : undefined

  if (!monitor) {
    return (
      <Layout>
        {error || data ? (
          <UserNotification
            type="error"
            message={t('manage.chatbotExam.loadingError')}
            data={{ cy: 'chatbot-exam-loading-error' }}
          />
        ) : (
          <Loader />
        )}
      </Layout>
    )
  }

  const generatedAt = formatter.dateTime(new Date(monitor.generatedAt), {
    timeStyle: 'medium',
    timeZone: EXAM_TIME_ZONE,
  })
  const windowTime = (value: string | null | undefined) =>
    value
      ? formatter.dateTime(new Date(value), {
          dateStyle: 'short',
          timeStyle: 'short',
          timeZone: EXAM_TIME_ZONE,
        })
      : t('manage.chatbotExam.windowNotSet')
  const hasDuration = typeof monitor.schedule.durationMinutes === 'number'

  return (
    <Layout>
      <Button
        basic
        onClick={() => router.push(`/courses/${courseId}`)}
        className={{ root: 'mb-3 h-8 w-fit px-2 text-sm' }}
        data={{ cy: 'chatbot-exam-back' }}
      >
        <Button.Icon icon={faArrowLeft} />
        <Button.Label>{t('manage.chatbotExam.backToCourse')}</Button.Label>
      </Button>

      <div className="mb-4">
        <H1 className={{ root: 'mb-1' }}>
          {t('manage.chatbotExam.title', { name: monitor.name })}
        </H1>
        <p className="text-slate-600">{monitor.courseName}</p>
      </div>

      <div className="flex flex-col gap-6">
        {monitor.status !== ChatbotStatus.Published ? (
          <UserNotification
            type="warning"
            message={t('manage.chatbotExam.notPublished')}
            data={{ cy: 'chatbot-exam-not-published' }}
          />
        ) : null}

        <div>
          <ChatbotExamHealth health={monitor.health} />
          {error ? (
            <UserNotification
              type="error"
              message={t('manage.chatbotExam.updateFailed', {
                time: generatedAt,
              })}
              className={{ root: 'mt-2' }}
              data={{ cy: 'chatbot-exam-update-failed' }}
            />
          ) : (
            <p className="mt-1 text-xs text-slate-600">
              {t('manage.chatbotExam.updatedAt', {
                time: generatedAt,
                seconds: POLL_INTERVAL_SECONDS,
              })}
            </p>
          )}
        </div>

        <details>
          <summary
            className="mb-2 cursor-pointer font-medium"
            data-cy="chatbot-exam-window"
          >
            {t('manage.chatbotExam.window', {
              opensAt: windowTime(monitor.schedule.opensAt),
              closesAt: windowTime(monitor.schedule.closesAt),
              hasDuration: String(hasDuration),
              minutes: monitor.schedule.durationMinutes ?? 0,
            })}
          </summary>
          <ChatbotExamSchedule
            chatbotId={monitor.id}
            schedule={monitor.schedule}
            onChanged={() => void refetch()}
            onNavigationStateChange={setScheduleState}
          />
        </details>

        <section aria-labelledby="chatbot-exam-students">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <H2 id="chatbot-exam-students" className={{ root: 'mb-0' }}>
              {t('manage.chatbotExam.students')}
            </H2>
            <span
              className="text-sm font-medium text-slate-700"
              data-cy="chatbot-exam-started"
            >
              {t('manage.chatbotExam.studentsStarted', {
                started: monitor.startedCount,
                total: monitor.studentCount,
              })}
            </span>
          </div>
          {monitor.students.length > 0 ? (
            <ChatbotExamStudentsTable
              students={monitor.students}
              onReset={setResetStudent}
            />
          ) : (
            <p className="text-sm text-slate-600">
              {t('manage.chatbotExam.noStudents')}
            </p>
          )}
        </section>

        {monitor.testAccounts.length > 0 ? (
          <section
            aria-labelledby="chatbot-exam-test-accounts"
            data-cy="chatbot-exam-test-accounts"
          >
            <H2 id="chatbot-exam-test-accounts" className={{ root: 'mb-1' }}>
              {t('manage.chatbotExam.testAccounts')}
            </H2>
            <p className="mb-3 text-sm text-slate-600">
              {t('manage.chatbotExam.testAccountsDescription')}
            </p>
            <ChatbotExamStudentsTable
              students={monitor.testAccounts}
              onReset={setResetStudent}
            />
          </section>
        ) : null}

        {monitor.unusedInvitations.length > 0 ? (
          <section
            aria-labelledby="chatbot-exam-unused-invitations"
            data-cy="chatbot-exam-unused-invitations"
          >
            <H2
              id="chatbot-exam-unused-invitations"
              className={{ root: 'mb-1' }}
            >
              {t('manage.chatbotExam.unusedInvitations')}
            </H2>
            <p className="mb-2 text-sm text-slate-600">
              {t('manage.chatbotExam.unusedInvitationsDescription')}
            </p>
            <ul className="list-disc pl-6 text-sm">
              {monitor.unusedInvitations.map((invitation) => (
                <li key={invitation.key}>
                  {invitation.email} ({invitation.matriculationNumber})
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      {resetStudent?.participantId ? (
        <ChatbotExamResetModal
          courseId={courseId as string}
          chatbotId={monitor.id}
          participantId={resetStudent.participantId}
          student={resetStudent}
          schedule={monitor.schedule}
          now={new Date(monitor.generatedAt)}
          onReset={() => void refetch()}
          onClose={() => setResetStudent(null)}
        />
      ) : null}
    </Layout>
  )
}

export async function getStaticProps({ locale }: GetStaticPropsContext) {
  return {
    props: {
      messages: (await import(`@klicker-uzh/i18n/messages/${locale}`)).default,
    },
    revalidate: 600,
  }
}

export function getStaticPaths() {
  return {
    paths: [],
    fallback: 'blocking',
  }
}

export default ChatbotExam
