import { useQuery } from '@apollo/client'
import { GetControlCourseLiveQuizzesDocument } from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useLocale, useTranslations } from 'next-intl'
import { twMerge } from 'tailwind-merge'
import {
  cardClass,
  outlineButtonClass,
  primaryButtonClass,
  smallButtonClass,
} from '../../components/common/styles'
import Layout from '../../components/Layout'
import AppBar from '../../components/layout/AppBar'
import LiveQuizList from '../../components/liveQuizzes/LiveQuizList'
import { nativeRoute } from '../../lib/nativeRoute'

interface CourseIssueProps {
  title: string
  description?: string
  loading: boolean
  canRetry: boolean
  onRetry: () => void
  onBack: () => void
  alert?: boolean
  className?: string
}

function CourseIssue({
  title,
  description,
  loading,
  canRetry,
  onRetry,
  onBack,
  alert,
  className,
}: CourseIssueProps) {
  const t = useTranslations()

  return (
    <section
      role={alert ? 'alert' : undefined}
      className={twMerge(cardClass, 'p-4', className)}
    >
      <h2 className="text-ctrl-ink text-base leading-snug font-bold [overflow-wrap:anywhere]">
        {title}
      </h2>
      {description && (
        <p className="text-ctrl-ink-2 mt-2 text-sm leading-relaxed">
          {description}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {canRetry && (
          <Button
            loading={loading}
            onClick={onRetry}
            className={{
              root: twMerge(smallButtonClass, primaryButtonClass),
            }}
            data={{ cy: 'retry-course-load' }}
          >
            {t('control.accessibility.retry')}
          </Button>
        )}
        <Button
          onClick={onBack}
          className={{
            root: twMerge(smallButtonClass, outlineButtonClass),
          }}
          data={{ cy: 'back-to-courses' }}
        >
          {t('control.accessibility.backHome')}
        </Button>
      </div>
    </section>
  )
}

function Course() {
  const t = useTranslations()
  const locale = useLocale()
  const router = useRouter()
  const courseId =
    typeof router.query.id === 'string' ? router.query.id : undefined

  const { loading, data, error, refetch } = useQuery(
    GetControlCourseLiveQuizzesDocument,
    {
      variables: { courseId: courseId as string },
      // quizzes are started and ended on other screens; revalidate on visit
      fetchPolicy: 'cache-and-network',
      notifyOnNetworkStatusChange: true,
      skip: !router.isReady || !courseId,
    }
  )

  const fallbackTitle = t('control.course.courseOverview')
  const controlCourse = data?.controlCourse
  const title = controlCourse?.name ?? fallbackTitle
  const header = <AppBar title={title} backHref="/" />
  const backHome = () => router.push(nativeRoute('/', locale))
  const retry = () => {
    void refetch()
  }

  if (!router.isReady || (loading && !data && !error)) {
    return (
      <Layout title={fallbackTitle} header={header}>
        <div role="status" aria-label={t('control.accessibility.loading')}>
          <Loader />
        </div>
      </Layout>
    )
  }

  // A failed request is not proof that the course is missing. Keep that state
  // separate so a transient network problem never redirects to the 404 page.
  if (!controlCourse && error) {
    return (
      <Layout title={fallbackTitle} header={header}>
        <CourseIssue
          title={t('control.course.loadingFailed')}
          loading={loading}
          canRetry={Boolean(courseId)}
          onRetry={retry}
          onBack={backHome}
          alert
        />
      </Layout>
    )
  }

  // Once the query succeeds without an error, a null course is an authoritative
  // not-found result. Keep recovery on this screen so the active locale survives.
  if (!controlCourse) {
    return (
      <Layout
        title={t('control.accessibility.notFound')}
        header={<AppBar title={fallbackTitle} backHref="/" />}
      >
        <CourseIssue
          title={t('control.accessibility.notFound')}
          description={t('control.accessibility.notFoundHint')}
          loading={loading}
          canRetry={Boolean(courseId)}
          onRetry={retry}
          onBack={backHome}
        />
      </Layout>
    )
  }

  return (
    <Layout title={controlCourse.name} header={header}>
      {error && (
        <CourseIssue
          title={t('control.course.loadingFailed')}
          loading={loading}
          canRetry={Boolean(courseId)}
          onRetry={retry}
          onBack={backHome}
          alert
          className="mb-4"
        />
      )}
      <LiveQuizList liveQuizzes={controlCourse.liveQuizzes ?? []} />
    </Layout>
  )
}

export async function getStaticProps({ locale }: GetStaticPropsContext) {
  return {
    props: {
      messages: (await import(`@klicker-uzh/i18n/messages/${locale ?? 'en'}`))
        .default,
    },
  }
}

export function getStaticPaths() {
  return {
    paths: [],
    fallback:
      process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true' ? false : 'blocking',
  }
}

export default Course
