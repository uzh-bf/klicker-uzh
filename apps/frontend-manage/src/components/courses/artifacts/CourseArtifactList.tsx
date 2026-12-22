import { useMutation, useQuery } from '@apollo/client'
import {
  faArrowsRotate,
  faEye,
  faInbox,
  faPlus,
  faTrash,
} from '@fortawesome/free-solid-svg-icons'
import {
  type CourseArtifact,
  GetCourseArtifactsDocument,
  UpdateCourseArtifactVersionDocument,
  WithdrawCourseArtifactDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, Modal, toast, UserNotification } from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import AddCourseArtifactModal from './AddCourseArtifactModal'
import CourseArtifactHandInsModal from './CourseArtifactHandInsModal'
import CourseArtifactPreviewModal from './CourseArtifactPreviewModal'
import useArtifactErrorMessage from './useArtifactErrorMessage'

type OpenModal = {
  type: 'preview' | 'handIns' | 'withdraw'
  artifact: CourseArtifact
}

function CourseArtifactList({ courseId }: { courseId: string }) {
  const t = useTranslations()
  const errorMessage = useArtifactErrorMessage()
  const [adding, setAdding] = useState(false)
  const [modal, setModal] = useState<OpenModal | null>(null)
  const { data, loading, error } = useQuery(GetCourseArtifactsDocument, {
    variables: { courseId },
    fetchPolicy: 'cache-and-network',
  })
  const [updateVersion, { loading: updating }] = useMutation(
    UpdateCourseArtifactVersionDocument
  )
  const [withdraw, { loading: withdrawing }] = useMutation(
    WithdrawCourseArtifactDocument
  )

  if (error)
    return (
      <UserNotification
        type="error"
        message={t('shared.generic.systemError')}
      />
    )
  if (loading && !data) return <Loader />

  const artifacts = data?.courseArtifacts ?? []

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-row items-start justify-between gap-4">
        <p className="max-w-prose text-sm text-gray-600">
          {t('manage.artifacts.description')}
        </p>
        <Button
          onClick={() => setAdding(true)}
          className={{ root: 'shrink-0' }}
          data={{ cy: 'add-course-artifact' }}
        >
          <Button.Icon icon={faPlus} />
          <Button.Label>{t('manage.artifacts.add')}</Button.Label>
        </Button>
      </div>

      {artifacts.length === 0 && (
        <UserNotification message={t('manage.artifacts.empty')} />
      )}

      <ul className="flex flex-col gap-2">
        {artifacts.map((artifact) => (
          <li
            key={artifact.id}
            className="flex flex-col justify-between gap-2 rounded border p-3 md:flex-row md:items-center"
            data-cy={`course-artifact-${artifact.title}`}
          >
            <div className="min-w-0">
              <div className="truncate font-bold">{artifact.title}</div>
              <div className="text-sm text-gray-600">
                {artifact.withdrawnAt
                  ? t('manage.artifacts.withdrawn')
                  : !artifact.isHandInEnabled
                    ? t('manage.artifacts.noHandIn')
                    : artifact.handInDeadline
                      ? t('manage.artifacts.handInUntil', {
                          date: dayjs(artifact.handInDeadline).format(
                            'DD.MM.YYYY HH:mm'
                          ),
                        })
                      : t('manage.artifacts.handInOpen')}
              </div>
            </div>
            <div className="flex flex-row flex-wrap gap-2">
              {(artifact.isHandInEnabled || artifact.numOfHandIns > 0) && (
                <Button
                  onClick={() => setModal({ type: 'handIns', artifact })}
                  data={{ cy: `artifact-hand-ins-${artifact.title}` }}
                >
                  <Button.Icon icon={faInbox} />
                  <Button.Label>
                    {t('manage.artifacts.handIns', {
                      count: artifact.numOfHandIns,
                    })}
                  </Button.Label>
                </Button>
              )}
              {!artifact.withdrawnAt && (
                <>
                  <Button
                    onClick={() => setModal({ type: 'preview', artifact })}
                    data={{ cy: `open-artifact-${artifact.title}` }}
                  >
                    <Button.Icon icon={faEye} />
                    <Button.Label>{t('manage.artifacts.open')}</Button.Label>
                  </Button>
                  <Button
                    disabled={updating}
                    onClick={async () => {
                      try {
                        const { data: updated } = await updateVersion({
                          variables: { courseId, id: artifact.id },
                        })
                        if (!updated?.updateCourseArtifactVersion)
                          throw new Error('No access')
                        toast({
                          type: 'success',
                          message: t('manage.artifacts.updated'),
                        })
                      } catch (e) {
                        toast({ type: 'error', message: errorMessage(e) })
                      }
                    }}
                    data={{ cy: `update-artifact-${artifact.title}` }}
                  >
                    <Button.Icon icon={faArrowsRotate} />
                    <Button.Label>
                      {t('manage.artifacts.useLatest')}
                    </Button.Label>
                  </Button>
                  <Button
                    onClick={() => setModal({ type: 'withdraw', artifact })}
                    data={{ cy: `withdraw-artifact-${artifact.title}` }}
                  >
                    <Button.Icon icon={faTrash} />
                    <Button.Label>
                      {t('manage.artifacts.withdraw')}
                    </Button.Label>
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      {adding && (
        <AddCourseArtifactModal
          courseId={courseId}
          onClose={() => setAdding(false)}
        />
      )}
      {modal?.type === 'preview' && (
        <CourseArtifactPreviewModal
          courseId={courseId}
          artifact={modal.artifact}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === 'handIns' && (
        <CourseArtifactHandInsModal
          courseId={courseId}
          artifact={modal.artifact}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === 'withdraw' && (
        <Modal
          open
          onClose={() => setModal(null)}
          title={t('manage.artifacts.withdraw')}
          primaryLabel={t('shared.generic.confirm')}
          primaryLoading={withdrawing}
          onPrimaryAction={async () => {
            try {
              const { data: withdrawn } = await withdraw({
                variables: { courseId, id: modal.artifact.id },
              })
              if (!withdrawn?.withdrawCourseArtifact)
                throw new Error('No access')
              setModal(null)
            } catch (e) {
              toast({ type: 'error', message: errorMessage(e) })
            }
          }}
          dataPrimaryAction={{ cy: 'withdraw-artifact-confirm' }}
          secondaryLabel={t('shared.generic.cancel')}
          onSecondaryAction={() => setModal(null)}
          dataSecondaryAction={{ cy: 'withdraw-artifact-cancel' }}
          className={{ content: 'max-w-120' }}
        >
          <UserNotification
            type="warning"
            message={t('manage.artifacts.withdrawHint')}
          />
        </Modal>
      )}
    </div>
  )
}

export default CourseArtifactList
