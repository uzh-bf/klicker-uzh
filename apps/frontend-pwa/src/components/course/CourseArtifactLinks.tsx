import { useQuery } from '@apollo/client'
import { faChevronRight, faShapes } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { GetParticipantCourseArtifactsDocument } from '@klicker-uzh/graphql/dist/ops'
import { H3 } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

function CourseArtifactLinks({ courseId }: { courseId: string }) {
  const t = useTranslations()
  const { data } = useQuery(GetParticipantCourseArtifactsDocument, {
    variables: { courseId },
  })
  const artifacts = data?.participantCourseArtifacts ?? []
  if (artifacts.length === 0) return null

  return (
    <section className="mb-4 md:mx-auto md:w-full md:max-w-6xl">
      <H3>{t('pwa.artifacts.heading')}</H3>
      <ul className="mt-2 grid gap-2 md:grid-cols-2">
        {artifacts.map((artifact) => (
          <li key={artifact.id}>
            <Link
              href={`/course/${courseId}/artifacts/${artifact.id}`}
              className="hover:bg-uzh-grey-20 flex flex-row items-center gap-3 rounded border p-3"
              data-cy={`course-artifact-${artifact.title}`}
            >
              <FontAwesomeIcon icon={faShapes} />
              <span className="min-w-0 flex-1 truncate font-bold">
                {artifact.title}
              </span>
              <FontAwesomeIcon icon={faChevronRight} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default CourseArtifactLinks
