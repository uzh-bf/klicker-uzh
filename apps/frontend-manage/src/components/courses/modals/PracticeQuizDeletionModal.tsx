import { useMutation, useQuery } from '@apollo/client'
import {
  DeletePracticeQuizDocument,
  GetPracticeQuizSummaryDocument,
  GetSingleCourseDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import ConfirmationItem from '../../common/ConfirmationItem'
import ActivityConfirmationModal from './ActivityConfirmationModal'

function PracticeQuizDeletionModal({
  onClose,
  activityId,
  courseId,
  refetchActivities,
}: {
  onClose: () => void
  activityId: string
  courseId: string
  refetchActivities?: () => Promise<void>
}) {
  const t = useTranslations()
  const { data: summaryData, loading: summaryLoading } = useQuery(
    GetPracticeQuizSummaryDocument,
    {
      variables: { id: activityId },
      skip: !open,
    }
  )

  const [deletePracticeQuiz, { loading: deletingPracticeQuiz }] = useMutation(
    DeletePracticeQuizDocument,
    {
      variables: { id: activityId },
      update: (cache, { data: res }) => {
        // if the practice quiz is not part of a course or the mutation was not successful, return early
        if (!res?.deletePracticeQuiz?.id) return

        // change the status of the practice quiz on the course overview back to draft
        cache.updateQuery(
          {
            query: GetSingleCourseDocument,
            variables: { courseId },
          },
          (data) => {
            if (!data?.course) return data

            return {
              course: {
                ...data.course,
                practiceQuizzesInfo:
                  data.course.practiceQuizzesInfo?.filter(
                    (pq) => pq.id !== res.deletePracticeQuiz!.id
                  ) ?? [],
              },
            }
          }
        )
      },
    }
  )

  const [confirmations, setConfirmations] = useState({
    deleteResponses: false,
    deleteAnonymousResponses: false,
    deleteAdaptiveAttempts: false,
  })

  useEffect(() => {
    if (summaryData?.getPracticeQuizSummary) {
      setConfirmations({
        deleteResponses:
          summaryData?.getPracticeQuizSummary.numOfResponses === 0,
        deleteAnonymousResponses:
          summaryData.getPracticeQuizSummary.numOfAnonymousResponses === 0,
        deleteAdaptiveAttempts:
          !summaryData.getPracticeQuizSummary.numOfAdaptiveAttempts,
      })
    }
  }, [summaryData?.getPracticeQuizSummary])

  if (!summaryData?.getPracticeQuizSummary) return null

  const summary = summaryData.getPracticeQuizSummary
  // Set for adaptive quizzes only, whose answers are counted as attempts.
  const adaptiveAttempts = summary.numOfAdaptiveAttempts

  return (
    <ActivityConfirmationModal
      onClose={onClose}
      title={t('manage.course.deletePracticeQuiz')}
      message={t('manage.course.deletePracticeQuizMessage')}
      onSubmit={async () => {
        await deletePracticeQuiz()
        await refetchActivities?.()
      }}
      submitting={deletingPracticeQuiz}
      confirmations={confirmations}
      confirmationsInitializing={summaryLoading}
      confirmationType="delete"
    >
      <div className="flex flex-col gap-2">
        {typeof adaptiveAttempts === 'number' ? (
          <ConfirmationItem
            label={
              adaptiveAttempts === 0
                ? t('manage.course.noAdaptiveAttemptsToDelete')
                : t('manage.course.deleteAdaptiveAttempts', {
                    number: adaptiveAttempts,
                  })
            }
            onClick={() => {
              setConfirmations((prev) => ({
                ...prev,
                deleteAdaptiveAttempts: true,
              }))
            }}
            confirmed={confirmations.deleteAdaptiveAttempts}
            notApplicable={adaptiveAttempts === 0}
            confirmationType="delete"
            data={{ cy: 'confirm-deletion-adaptive-attempts' }}
          />
        ) : (
          <>
            <ConfirmationItem
              label={
                summary.numOfResponses === 0
                  ? t('manage.course.noResponsesToDelete')
                  : t('manage.course.deleteResponses', {
                      number: summary.numOfResponses,
                    })
              }
              onClick={() => {
                setConfirmations((prev) => ({
                  ...prev,
                  deleteResponses: true,
                }))
              }}
              confirmed={confirmations.deleteResponses}
              notApplicable={summary.numOfResponses === 0}
              confirmationType="delete"
              data={{ cy: 'confirm-deletion-responses' }}
            />
            <ConfirmationItem
              label={
                summary.numOfAnonymousResponses === 0
                  ? t('manage.course.noAnonymousResponsesToDelete')
                  : t('manage.course.deleteAnonymousResponses', {
                      number: summary.numOfAnonymousResponses,
                    })
              }
              onClick={() => {
                setConfirmations((prev) => ({
                  ...prev,
                  deleteAnonymousResponses: true,
                }))
              }}
              confirmed={confirmations.deleteAnonymousResponses}
              notApplicable={summary.numOfAnonymousResponses === 0}
              confirmationType="delete"
              data={{ cy: 'confirm-deletion-anonymous-responses' }}
            />
          </>
        )}
      </div>
    </ActivityConfirmationModal>
  )
}

export default PracticeQuizDeletionModal
