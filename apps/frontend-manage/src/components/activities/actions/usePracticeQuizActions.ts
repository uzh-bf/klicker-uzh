import { useMutation } from '@apollo/client'
import {
  faCopy as faCopyRegular,
  faTrashCan,
} from '@fortawesome/free-regular-svg-icons'
import {
  faChartPie,
  faChartSimple,
  faCopy,
  faLink,
  faLock,
  faMagnifyingGlass,
  faMessage,
  faPencil,
  faShare,
  faUserGroup,
  faX,
} from '@fortawesome/free-solid-svg-icons'
import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import {
  type ActivityInfo,
  ActivityType,
  GetSingleCourseDocument,
  PracticeQuizMode,
  PublicationStatus,
  UnpublishPracticeQuizDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { publicUrls } from '@klicker-uzh/shared-components/src/deployment/publicUrls'
import { toast } from '@uzh-bf/design-system'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import { type Dispatch, type SetStateAction, useCallback, useMemo } from 'react'
import type { ActivityAction } from './useAvailableActions'

function usePracticeQuizActions({
  practiceQuiz,
  setPublishModal,
  setDeletionModal,
  setSharingModal,
  setRemovalModal,
  setActivityLogOpen,
  confirmUnpublish,
  refetchActivities,
}: {
  practiceQuiz: ActivityInfo
  setPublishModal: Dispatch<SetStateAction<boolean>>
  setDeletionModal: Dispatch<SetStateAction<boolean>>
  setSharingModal: Dispatch<SetStateAction<boolean>>
  setRemovalModal: Dispatch<SetStateAction<boolean>>
  setActivityLogOpen: Dispatch<SetStateAction<boolean>>
  // Asks before a published quiz is closed, then calls `unpublish`.
  confirmUnpublish: (unpublish: () => Promise<void>) => void
  refetchActivities?: () => Promise<void>
}): ActivityAction[] {
  const t = useTranslations()
  const router = useRouter()
  const learningAnalyticsEnabled = useFeatureFlag('learning-analytics')
  const [unpublishPracticeQuiz, { loading: unpublishing }] = useMutation(
    UnpublishPracticeQuizDocument
  )
  // Students of an assessment course are signed in to the assessment app.
  const studentAppUrl =
    practiceQuiz.mode === PracticeQuizMode.Adaptive &&
    practiceQuiz.isAssessmentEnabled
      ? publicUrls.assessment
      : publicUrls.pwa
  const href = `${studentAppUrl}${practiceQuiz.courseLanguage ? `/${practiceQuiz.courseLanguage}` : ''}/course/${practiceQuiz.courseId}/practiceQuizzes/${practiceQuiz.id}/`

  const onSuccessToast = useCallback(
    () =>
      toast({
        type: 'success',
        message: t('manage.course.linkAccessCopied'),
        options: { duration: 4000 },
      }),
    [t]
  )

  const actions = useMemo(
    () => [
      {
        id: 'publishPracticeQuiz',
        label: t('manage.course.publishItemPRACTICE_QUIZ'),
        icon: faUserGroup,
        onClick: () => setPublishModal(true),
        data: { cy: `publish-practice-quiz-${practiceQuiz.name}` },
      },
      {
        id: 'copyAccessLink',
        label: t('manage.course.copyAccessLink'),
        icon: faCopy,
        onClick: () => {
          try {
            navigator.clipboard.writeText(href)
            onSuccessToast()
          } catch {}
        },
        data: { cy: `copy-access-link-${practiceQuiz.name}` },
      },
      {
        id: 'copyLTIAccessLink',
        label: t('manage.course.copyLTIAccessLink'),
        icon: faLink,
        onClick: async () => {
          try {
            const link = `${publicUrls.lti}?redirectTo=${href}`
            await navigator.clipboard.writeText(link)
            onSuccessToast()
          } catch {}
        },
        data: { cy: `copy-lti-link-${practiceQuiz.name}` },
      },
      {
        id: 'openPreview',
        label: t('manage.courseList.openPreview'),
        icon: faMagnifyingGlass,
        onClick: () => window.open(href, '_blank'),
        data: { cy: `open-practice-quiz-${practiceQuiz.name}` },
      },
      {
        id: 'openEvaluation',
        label: t('manage.courseList.openEvaluation'),
        icon: faChartSimple,
        onClick: () =>
          window.open(
            `${router.locale ? `/${router.locale}` : ''}/practiceQuiz/${practiceQuiz.id}/evaluation`,
            '_blank'
          ),
        data: { cy: `evaluation-practice-quiz-${practiceQuiz.name}` },
      },
      {
        id: 'editPracticeQuiz',
        label: t('manage.course.editPracticeQuiz'),
        icon: faPencil,
        onClick: () =>
          router.push({
            pathname: '/',
            query: {
              elementId: practiceQuiz.id,
              editMode: ActivityType.PracticeQuiz,
            },
          }),
        data: { cy: `edit-practice-quiz-${practiceQuiz.name}` },
      },
      {
        id: 'duplicatePracticeQuiz',
        label: t('manage.course.duplicatePracticeQuiz'),
        icon: faCopyRegular,
        onClick: () =>
          router.push({
            pathname: '/',
            query: {
              elementId: practiceQuiz.id,
              duplicationMode: ActivityType.PracticeQuiz,
            },
          }),
        data: { cy: `duplicate-practice-quiz-${practiceQuiz.name}` },
      },
      {
        id: 'analyticsPracticeQuiz',
        label: t('manage.courseList.activityAnalytics'),
        icon: faChartPie,
        onClick: () =>
          router.push(
            `/analytics/${practiceQuiz.courseId}/quizzes/${practiceQuiz.id}`
          ),
        disabled: !learningAnalyticsEnabled,
        tooltip: !learningAnalyticsEnabled
          ? t('manage.analytics.featureUnavailable')
          : undefined,
        data: {
          cy: `open-analytics-practice-quiz-${practiceQuiz.name}`,
        },
      },
      {
        id: 'sharePracticeQuiz',
        label: t('manage.course.sharePracticeQuiz'),
        icon: faShare,
        onClick: () => setSharingModal(true),
        data: { cy: `share-practice-quiz-${practiceQuiz.name}` },
      },
      {
        id: 'unpublishPracticeQuiz',
        label: t('manage.course.unpublishPracticeQuiz'),
        icon: faLock,
        onClick: async () => {
          const unpublish = async () => {
            await unpublishPracticeQuiz({
              variables: { id: practiceQuiz.id! },
              update: (cache, { data: res }) => {
                // if the mutation was not successful, return early
                if (!res?.unpublishPracticeQuiz?.id) return

                // change the status of the practice quiz on the course overview back to draft
                cache.updateQuery(
                  {
                    query: GetSingleCourseDocument,
                    variables: { courseId: practiceQuiz.courseId! },
                  },
                  (data) => {
                    if (!data?.course) return data

                    return {
                      course: {
                        ...data.course,
                        practiceQuizzesInfo:
                          data.course.practiceQuizzesInfo?.map((quiz) =>
                            quiz.id === res.unpublishPracticeQuiz?.id
                              ? {
                                  ...quiz,
                                  status: res.unpublishPracticeQuiz?.status,
                                }
                              : quiz
                          ),
                      },
                    }
                  }
                )
              },
            })
            await refetchActivities?.()
          }
          // Closing a published quiz stops students who are taking it.
          if (practiceQuiz.status === PublicationStatus.Published) {
            confirmUnpublish(unpublish)
          } else {
            await unpublish()
          }
        },
        disabled: unpublishing,
        data: { cy: `unpublish-practice-quiz-${practiceQuiz.name}` },
        className: 'border-red-600 text-red-600 hover:text-red-600',
      },
      {
        id: 'removePracticeQuiz',
        label: t('manage.course.removePracticeQuiz'),
        icon: faX,
        onClick: () => setRemovalModal(true),
        data: { cy: `remove-practice-quiz-${practiceQuiz.name}` },
        className: 'border-red-600 text-red-600 hover:text-red-600',
      },
      {
        id: 'deletePracticeQuiz',
        label: t('manage.course.deletePracticeQuiz'),
        icon: faTrashCan,
        onClick: () => setDeletionModal(true),
        data: { cy: `delete-practice-quiz-${practiceQuiz.name}` },
        className: 'border-red-600 text-red-600 hover:text-red-600',
      },
      {
        id: 'activityLog',
        label: t('shared.comments.viewComments'),
        icon: faMessage,
        onClick: () => setActivityLogOpen(true),
        data: { cy: `view-activity-log-${practiceQuiz.name}` },
      },
    ],
    [
      t,
      practiceQuiz.id,
      practiceQuiz.name,
      practiceQuiz.courseId,
      href,
      learningAnalyticsEnabled,
      router,
      setPublishModal,
      setSharingModal,
      setRemovalModal,
      unpublishPracticeQuiz,
      setDeletionModal,
      confirmUnpublish,
      practiceQuiz.status,
      setActivityLogOpen,
      onSuccessToast,
      refetchActivities,
      unpublishing,
    ]
  )

  return actions
}

export default usePracticeQuizActions
