import { useMutation } from '@apollo/client'
import {
  type CourseArtifact,
  OpenCourseArtifactDocument,
} from '@klicker-uzh/graphql/dist/ops'
import ArtifactFrame from '@klicker-uzh/shared-components/src/ArtifactFrame'
import { Modal } from '@uzh-bf/design-system'

function CourseArtifactPreviewModal({
  courseId,
  artifact,
  onClose,
}: {
  courseId: string
  artifact: CourseArtifact
  onClose: () => void
}) {
  const [openArtifact] = useMutation(OpenCourseArtifactDocument)
  return (
    <Modal
      open
      onClose={onClose}
      title={artifact.title}
      dataCloseButton={{ cy: 'close-artifact-preview' }}
      className={{ content: 'max-w-6xl' }}
    >
      <ArtifactFrame
        title={artifact.title}
        version={artifact.id}
        requestUrl={async () =>
          (await openArtifact({ variables: { courseId, id: artifact.id } }))
            .data?.openCourseArtifact?.url
        }
      />
    </Modal>
  )
}

export default CourseArtifactPreviewModal
