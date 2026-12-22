import { useQuery } from '@apollo/client'
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons'
import {
  GetCourseProfileDocument,
  GetSingleCourseDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, H1, UserNotification } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import AiBetaUnavailable from '../../../components/AiBetaUnavailable'
import CourseProfileEditor from '../../../components/courses/profile/CourseProfileEditor'
import Layout from '../../../components/Layout'
import { useAiFeaturesEnabled } from '../../../lib/hooks/useAiFeaturesEnabled'

function CourseProfilePage() {
  const t = useTranslations('manage.courseProfile')
  const router = useRouter()
  const aiFeaturesEnabled = useAiFeaturesEnabled()
  const courseId =
    typeof router.query.id === 'string' ? router.query.id : undefined
  const skip = !courseId || !aiFeaturesEnabled

  const course = useQuery(GetSingleCourseDocument, {
    variables: { courseId: courseId ?? '' },
    skip,
  })
  const profile = useQuery(GetCourseProfileDocument, {
    variables: { courseId: courseId ?? '' },
    skip,
    fetchPolicy: 'network-only',
    nextFetchPolicy: 'cache-first',
  })

  if (!aiFeaturesEnabled) {
    return (
      <Layout>
        <AiBetaUnavailable />
      </Layout>
    )
  }

  if (!courseId || course.loading || profile.loading) {
    return (
      <Layout>
        <Loader />
      </Layout>
    )
  }

  if (profile.error || !course.data?.course?.isEditor) {
    return (
      <Layout>
        <UserNotification type="error" message={t('loadingError')} />
      </Layout>
    )
  }

  return (
    <Layout displayName={course.data.course.name}>
      <div className="mx-auto w-full max-w-5xl">
        <Button
          basic
          onClick={() => router.push(`/courses/${courseId}`)}
          className={{ root: 'mb-3 h-8 px-2 text-sm' }}
          data={{ cy: 'course-profile-back' }}
        >
          <Button.Icon icon={faArrowLeft} />
          <Button.Label>{t('backToCourse')}</Button.Label>
        </Button>
        <H1 className={{ root: 'mb-1' }}>{t('title')}</H1>
        <p className="mb-6 max-w-3xl text-slate-600">{t('description')}</p>
        <CourseProfileEditor
          key={courseId}
          courseId={courseId}
          profile={profile.data?.courseProfile ?? null}
        />
      </div>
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

export default CourseProfilePage
