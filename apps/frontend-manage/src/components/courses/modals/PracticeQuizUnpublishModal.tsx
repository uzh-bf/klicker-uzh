import { useTranslations } from 'next-intl'
import { useState } from 'react'
import ActivityConfirmationModal from './ActivityConfirmationModal'

/** Closes a published adaptive quiz. Attempts and results are kept. */
function PracticeQuizUnpublishModal({
  onClose,
  onUnpublish,
}: {
  onClose: () => void
  onUnpublish: () => Promise<void>
}) {
  const t = useTranslations()
  const [submitting, setSubmitting] = useState(false)

  return (
    <ActivityConfirmationModal
      onClose={onClose}
      title={t('manage.course.unpublishPracticeQuiz')}
      message={t('manage.course.unpublishAdaptivePracticeQuizMessage')}
      onSubmit={async () => {
        setSubmitting(true)
        try {
          await onUnpublish()
        } finally {
          setSubmitting(false)
        }
      }}
      submitting={submitting}
      confirmations={{}}
      confirmationsInitializing={false}
      primaryLabel={t('manage.course.unpublishPracticeQuiz')}
    >
      {null}
    </ActivityConfirmationModal>
  )
}

export default PracticeQuizUnpublishModal
