import { useApolloClient, useQuery } from '@apollo/client'
import {
  GetControlCourseOverviewDocument,
  GetUnassignedControlLiveQuizzesDocument,
  GetUserRunningLiveQuizzesDocument,
  PublicationStatus,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, UserNotification } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import { useLocale, useTranslations } from 'next-intl'
import { twMerge } from 'tailwind-merge'
import ListRow from '../components/common/ListRow'
import { cardClass } from '../components/common/styles'
import Layout from '../components/Layout'
import HomeHeader from '../components/layout/HomeHeader'
import RunningQuizBanner from '../components/liveQuizzes/RunningQuizBanner'
import { nativeRoute } from '../lib/nativeRoute'

// quizzes the controller can still act on (start or control); matches the
// running + planned lists on the course page
const CONTROLLABLE = [
  PublicationStatus.Draft,
  PublicationStatus.Scheduled,
  PublicationStatus.Published,
]

function countControllable(quizzes?: { status: PublicationStatus }[] | null) {
  return quizzes?.filter((quiz) => CONTROLLABLE.includes(quiz.status)).length
}

function Index() {
  const t = useTranslations()
  const locale = useLocale()
  const client = useApolloClient()
  // quizzes are started and ended on other screens, so revalidate on every
  // visit instead of showing a stale running banner or stale counts
  const {
    loading,
    data: currentData,
    refetch,
  } = useQuery(GetControlCourseOverviewDocument, {
    fetchPolicy: 'cache-and-network',
  })
  const { data: currentRunningData } = useQuery(
    GetUserRunningLiveQuizzesDocument,
    {
      fetchPolicy: 'cache-and-network',
    }
  )
  const { data: currentUnassignedData } = useQuery(
    GetUnassignedControlLiveQuizzesDocument,
    {
      fetchPolicy: 'cache-and-network',
    }
  )

  const data =
    currentData ?? client.readQuery({ query: GetControlCourseOverviewDocument })
  const runningData =
    currentRunningData ??
    client.readQuery({ query: GetUserRunningLiveQuizzesDocument })
  const unassignedData =
    currentUnassignedData ??
    client.readQuery({ query: GetUnassignedControlLiveQuizzesDocument })

  const title = t('control.home.courseSelection')
  const header = <HomeHeader />

  if (loading && !data) {
    return (
      <Layout title={title} header={header}>
        <Loader />
      </Layout>
    )
  }

  // a failed background refetch keeps the cached overview visible
  if (!data) {
    return (
      <Layout title={title} header={header}>
        <UserNotification
          type="error"
          className={{ root: 'text-base' }}
          message={t('control.home.errorLoadingCourse')}
        />
        <Button
          onClick={() => void refetch().catch(() => {})}
          data={{ cy: 'control-overview-retry' }}
          className={{ root: 'mt-3 min-h-11' }}
        >
          {t('control.accessibility.retry')}
        </Button>
      </Layout>
    )
  }

  // archived courses go last; the reversed API order matches the order the
  // previous controller displayed
  const courses = [...(data.controlCourses ?? [])]
    .reverse()
    .sort((a, b) => Number(a.isArchived) - Number(b.isArchived))

  const unassignedCount = countControllable(
    unassignedData?.unassignedLiveQuizzes
  )

  return (
    <Layout title={title} header={header}>
      {runningData?.userRunningLiveQuizzes?.map((quiz) => (
        <RunningQuizBanner key={quiz.id} quiz={quiz} />
      ))}

      <h1 className="text-ctrl-ink text-xl font-bold">
        {t('control.home.chooseCourse')}
      </h1>
      <div className={twMerge(cardClass, 'mt-2 overflow-hidden')}>
        {courses.map((course) => (
          <ListRow
            key={course.id}
            href={nativeRoute(
              `/course/${encodeURIComponent(course.id)}`,
              locale
            )}
            title={course.name}
            meta={
              course.isArchived
                ? t('control.home.archived')
                : t('control.home.liveQuizCount', {
                    count: countControllable(course.liveQuizzes) ?? 0,
                  })
            }
            dimmed={course.isArchived ?? false}
            dataCy={`course-${course.name}`}
          />
        ))}
        <ListRow
          href={nativeRoute('/course/unassigned', locale)}
          title={t('control.home.noCourse')}
          meta={
            typeof unassignedCount === 'number'
              ? t('control.home.liveQuizCount', { count: unassignedCount })
              : undefined
          }
          dataCy="unassigned-live-quizzes"
        />
      </div>
    </Layout>
  )
}

export async function getStaticProps({ locale }: GetStaticPropsContext) {
  if (process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true') {
    const [en, de] = await Promise.all([
      import('@klicker-uzh/i18n/messages/en'),
      import('@klicker-uzh/i18n/messages/de'),
    ])
    const bundledMessages = { en: en.default, de: de.default }

    return {
      props: {
        messages: bundledMessages.en,
        bundledMessages,
      },
    }
  }

  return {
    props: {
      messages: (await import(`@klicker-uzh/i18n/messages/${locale ?? 'en'}`))
        .default,
    },
  }
}

export default Index
