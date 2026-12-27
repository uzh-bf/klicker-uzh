import { useQuery } from '@apollo/client'
import {
  GetPracticeCoursesDocument,
  SelfDocument,
  UserRole,
} from '@klicker-uzh/graphql/dist/ops'
import { UserNotification } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import InstallGuide from '../components/docs/InstallGuide'
import PracticeDemo from '../components/docs/PracticeDemo'
import Layout from '../components/Layout'
import { resetPracticeQuizLocalStorage } from '../components/practiceQuiz/PracticeQuiz'

const IS_ASSESSMENT = process.env.NEXT_PUBLIC_IS_ASSESSMENT === 'true'
const MAX_PRACTICE_COURSES = 3
const LEARNING_STRATEGIES_URL =
  'https://www.psychologicalscience.org/news/releases/which-study-strategies-make-the-grade.html'

const FEATURES = [
  { key: 'live', href: '/' },
  { key: 'chatbot', href: '/' },
  { key: 'microlearning', href: '/' },
  { key: 'practiceQuiz', href: '/repetition' },
  { key: 'bookmarks', href: '/bookmarks' },
  { key: 'groups', href: '/' },
] as const

const QUESTIONS = [
  'account',
  'anonymous',
  'points',
  'leaderboard',
  'mistake',
] as const

function ActionLink({
  href,
  primary,
  cy,
  onClick,
  children,
}: {
  href: string
  primary?: boolean
  cy: string
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      data-cy={cy}
      onClick={onClick}
      className={`focus-visible:outline-primary-100 inline-flex min-h-11 items-center rounded border px-4 py-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
        primary
          ? 'border-primary-100 bg-primary-100 hover:bg-primary-80 text-white'
          : 'hover:border-primary-100 border-slate-300 bg-white'
      }`}
    >
      {children}
    </Link>
  )
}

function PracticeActions() {
  const t = useTranslations()
  const { data: selfData, loading: selfLoading } = useQuery(SelfDocument)
  const isParticipant = selfData?.self?.role === UserRole.Participant

  // the query redirects to the login if it runs without a participant
  const { data, loading, error } = useQuery(GetPracticeCoursesDocument, {
    skip: !isParticipant,
  })

  if (selfLoading || loading) return <div className="min-h-11" />

  if (!isParticipant) {
    return (
      <ActionLink primary href="/login?redirect_to=/practice" cy="docs-login">
        {t('pwa.studentDocs.practice.login')}
      </ActionLink>
    )
  }

  // offer the course list instead of claiming that there are no courses
  if (error) {
    return (
      <ActionLink primary href="/practice" cy="docs-practice-all">
        {t('pwa.studentDocs.practice.allCourses')}
      </ActionLink>
    )
  }

  const courses = data?.getPracticeCourses ?? []

  if (courses.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p>{t('pwa.studentDocs.practice.noCourses')}</p>
        <ActionLink primary href="/join" cy="docs-join">
          {t('pwa.general.joinCourse')}
        </ActionLink>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {courses.slice(0, MAX_PRACTICE_COURSES).map((course, ix) => (
        <ActionLink
          key={course.id}
          primary={ix === 0}
          href={`/course/${course.id}/practice`}
          cy="docs-practice-course"
          onClick={() => resetPracticeQuizLocalStorage(course.id)}
        >
          {t('pwa.studentDocs.practice.start', { name: course.displayName })}
        </ActionLink>
      ))}
      {courses.length > MAX_PRACTICE_COURSES && (
        <ActionLink href="/practice" cy="docs-practice-all">
          {t('pwa.studentDocs.practice.allCourses')}
        </ActionLink>
      )}
    </div>
  )
}

function StudentDocs() {
  const t = useTranslations()

  return (
    <Layout displayName={t('pwa.studentDocs.title')}>
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 pb-8 text-base text-slate-800">
        {IS_ASSESSMENT && (
          <UserNotification type="warning" className={{ root: 'text-base' }}>
            {t.rich('pwa.studentDocs.assessmentInstanceWarning', {
              b: (text) => <b>{text}</b>,
            })}
          </UserNotification>
        )}

        <section className="bg-primary-20/50 grid items-center gap-6 rounded-lg p-5 md:grid-cols-2 md:gap-10 md:p-10">
          <div>
            <h1 className="text-balance text-3xl font-bold leading-tight md:text-4xl">
              {t('pwa.studentDocs.practice.title')}
            </h1>
            <p className="mb-5 mt-3 text-lg">
              {t('pwa.studentDocs.practice.description')}
            </p>
            {!IS_ASSESSMENT && <PracticeActions />}
          </div>
          <PracticeDemo />
        </section>

        <section className="px-1">
          <h2 className="text-2xl font-bold">
            {t('pwa.studentDocs.why.title')}
          </h2>
          <p className="mt-2 max-w-prose">
            {t.rich('pwa.studentDocs.why.description', {
              link: (text) => (
                <a
                  href={LEARNING_STRATEGIES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary-100 underline"
                >
                  {text}
                </a>
              ),
            })}
          </p>
        </section>

        {!IS_ASSESSMENT && <InstallGuide />}

        <section className="px-1">
          <h2 className="text-2xl font-bold">
            {t('pwa.studentDocs.features.title')}
          </h2>
          <p className="mb-4 mt-1 text-slate-600">
            {t('pwa.studentDocs.features.availability')}
          </p>
          <ul className="divide-y divide-slate-200 border-y border-slate-200">
            {FEATURES.map(({ key, href }) => (
              <li
                key={key}
                className="grid items-center gap-x-6 gap-y-2 py-4 md:grid-cols-[14rem_1fr_auto]"
              >
                <h3 className="text-lg font-bold">
                  {t(`pwa.studentDocs.features.${key}.title`)}
                </h3>
                <p>{t(`pwa.studentDocs.features.${key}.description`)}</p>
                {!IS_ASSESSMENT && (
                  <div>
                    <ActionLink href={href} cy={`docs-feature-${key}`}>
                      {t(`pwa.studentDocs.features.${key}.action`)}
                    </ActionLink>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="px-1">
          <h2 className="mb-2 text-2xl font-bold">
            {t('pwa.studentDocs.help.title')}
          </h2>
          {QUESTIONS.map((key) => (
            <details key={key} className="border-b border-slate-200">
              <summary className="cursor-pointer py-3 font-semibold">
                {t(`pwa.studentDocs.help.${key}.question`)}
              </summary>
              <div className="max-w-prose pb-4">
                {t.rich(`pwa.studentDocs.help.${key}.answer`, {
                  p: (text) => <p className="mb-2">{text}</p>,
                  ul: (text) => <ul className="mb-2 list-disc pl-5">{text}</ul>,
                  li: (text) => <li>{text}</li>,
                })}
              </div>
            </details>
          ))}
        </section>
      </main>
    </Layout>
  )
}

export async function getStaticProps({ locale }: GetStaticPropsContext) {
  return {
    props: {
      messages: (await import(`@klicker-uzh/i18n/messages/${locale}`)).default,
    },
  }
}

export default StudentDocs
