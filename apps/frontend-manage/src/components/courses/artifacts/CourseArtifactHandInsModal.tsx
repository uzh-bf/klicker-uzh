import { useMutation, useQuery } from '@apollo/client'
import {
  type CourseArtifact,
  type CourseArtifactHandIn,
  GetCourseArtifactHandInsDocument,
  OpenCourseArtifactHandInDocument,
  ReviewCourseArtifactHandInDocument,
} from '@klicker-uzh/graphql/dist/ops'
import ArtifactFrame from '@klicker-uzh/shared-components/src/ArtifactFrame'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import {
  Button,
  Modal,
  NumberField,
  TextareaField,
  toast,
  UserNotification,
} from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { twMerge } from 'tailwind-merge'
import useArtifactErrorMessage from './useArtifactErrorMessage'

function CourseArtifactHandInsModal({
  courseId,
  artifact,
  onClose,
}: {
  courseId: string
  artifact: CourseArtifact
  onClose: () => void
}) {
  const t = useTranslations()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { data, loading, error, refetch } = useQuery(
    GetCourseArtifactHandInsDocument,
    {
      variables: { courseId, id: artifact.id },
      fetchPolicy: 'network-only',
    }
  )
  const handIns = data?.courseArtifactHandIns ?? []
  const selected =
    handIns.find((handIn) => handIn.id === selectedId) ?? handIns[0]

  return (
    <Modal
      open
      onClose={onClose}
      title={`${artifact.title}: ${t('manage.artifacts.handIns', {
        count: handIns.length,
      })}`}
      dataCloseButton={{ cy: 'close-artifact-hand-ins' }}
      className={{ content: 'max-w-7xl' }}
    >
      {error ? (
        <UserNotification
          type="error"
          message={t('shared.generic.systemError')}
        />
      ) : loading && !data ? (
        <Loader />
      ) : !selected ? (
        <UserNotification message={t('manage.artifacts.noHandIns')} />
      ) : (
        <div className="flex flex-col gap-4 md:flex-row">
          <ul className="flex shrink-0 flex-col gap-1 md:w-56">
            {handIns.map((handIn) => (
              <li key={handIn.id}>
                <button
                  type="button"
                  aria-current={handIn.id === selected.id}
                  onClick={() => setSelectedId(handIn.id)}
                  className={twMerge(
                    'w-full rounded border px-3 py-2 text-left hover:bg-uzh-grey-20',
                    handIn.id === selected.id &&
                      'border-uzh-blue bg-uzh-grey-20'
                  )}
                  data-cy={`artifact-hand-in-${handIn.username}`}
                >
                  <div className="truncate font-bold">{handIn.username}</div>
                  <div className="text-xs text-gray-600">
                    {dayjs(handIn.handedInAt).format('DD.MM.YYYY HH:mm')}
                    {handIn.reviewedAt
                      ? `, ${t('manage.artifacts.reviewed')}`
                      : ''}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <HandInReview
            key={`${selected.id}-${selected.revisionId}`}
            courseId={courseId}
            handIn={selected}
            onOutdated={() => refetch()}
          />
        </div>
      )}
    </Modal>
  )
}

function HandInReview({
  courseId,
  handIn,
  onOutdated,
}: {
  courseId: string
  handIn: CourseArtifactHandIn
  onOutdated: () => void
}) {
  const t = useTranslations()
  const errorMessage = useArtifactErrorMessage()
  const [points, setPoints] = useState(handIn.points?.toString() ?? '')
  const [feedback, setFeedback] = useState(handIn.feedback ?? '')
  const [openHandIn] = useMutation(OpenCourseArtifactHandInDocument)
  const [review, { loading }] = useMutation(ReviewCourseArtifactHandInDocument)

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <ArtifactFrame
        title={handIn.username}
        version={handIn.revisionId ?? handIn.id}
        className="h-[55vh]"
        requestUrl={async () =>
          (
            await openHandIn({
              variables: { courseId, handInId: handIn.id },
            })
          ).data?.openCourseArtifactHandIn?.url
        }
      />
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <NumberField
          label={t('shared.generic.points')}
          value={points}
          onChange={setPoints}
          min={0}
          max={1000}
          className={{ field: 'md:w-32' }}
          data={{ cy: 'artifact-review-points' }}
        />
        <div className="flex-1">
          <TextareaField
            label={t('manage.artifacts.feedback')}
            value={feedback}
            onChange={setFeedback}
            maxLength={5000}
            data={{ cy: 'artifact-review-feedback' }}
          />
        </div>
        <Button
          primary
          loading={loading}
          disabled={!handIn.revisionId || (!points && !feedback.trim())}
          onClick={async () => {
            try {
              const { data } = await review({
                variables: {
                  courseId,
                  handInId: handIn.id,
                  revisionId: handIn.revisionId!,
                  points: points === '' ? null : Number(points),
                  feedback: feedback.trim() || null,
                },
              })
              if (!data?.reviewCourseArtifactHandIn)
                throw new Error('No access')
              toast({
                type: 'success',
                message: t('manage.artifacts.reviewSaved'),
              })
            } catch (e) {
              toast({ type: 'error', message: errorMessage(e) })
              onOutdated()
            }
          }}
          data={{ cy: 'artifact-review-save' }}
        >
          <Button.Label>{t('manage.artifacts.saveReview')}</Button.Label>
        </Button>
      </div>
    </div>
  )
}

export default CourseArtifactHandInsModal
