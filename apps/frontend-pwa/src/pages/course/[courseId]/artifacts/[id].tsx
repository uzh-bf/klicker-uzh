import { ApolloError, useMutation, useQuery } from '@apollo/client'
import {
  GetBasicCourseInformationDocument,
  GetCourseChatbotsDocument,
  GetParticipantCourseArtifactDocument,
  HandInCourseArtifactDocument,
  OpenParticipantCourseArtifactDocument,
  RemixCourseArtifactDocument,
  ReplyInCourseArtifactDocument,
} from '@klicker-uzh/graphql/dist/ops'
import ArtifactFrame, {
  type ArtifactReplyRequest,
  type ArtifactReplyResult,
} from '@klicker-uzh/shared-components/src/ArtifactFrame'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, H2, UserNotification } from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { GetStaticPropsContext } from 'next'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useMemo, useState } from 'react'
import Layout from '../../../../components/Layout'
import { CourseChatDrawer } from '../../../../components/chatbot/CourseChatDrawer'
import { buildArtifactChatContext } from '../../../../lib/chatbot/chatContext'

const REPLY_ERRORS = {
  ARTIFACT_REPLY_BUSY: 'busy',
  ARTIFACT_REPLY_LIMIT: 'limit',
  ARTIFACT_REPLY_NO_CHATBOT: 'noChatbot',
  ARTIFACT_REPLY_DISCLAIMER: 'disclaimer',
  ARTIFACT_REPLY_INVALID_REQUEST: 'invalidRequest',
} as const

const errorCode = (error: unknown) =>
  error instanceof ApolloError
    ? error.graphQLErrors[0]?.extensions?.code
    : undefined

const formatDate = (date: string) => dayjs(date).format('DD.MM.YYYY HH:mm')

function CourseArtifactPage() {
  const t = useTranslations()
  const router = useRouter()
  const courseId = router.query.courseId as string
  const id = router.query.id as string
  const [chosenView, setView] = useState<'original' | 'mine' | null>(null)
  const [changes, setChanges] = useState(0)
  const [failure, setFailure] = useState<
    'unavailable' | 'unchanged' | 'closed' | null
  >(null)

  const { data, loading, refetch } = useQuery(
    GetParticipantCourseArtifactDocument,
    { variables: { id }, skip: !id, fetchPolicy: 'network-only' }
  )
  const { data: courseData } = useQuery(GetBasicCourseInformationDocument, {
    variables: { courseId },
    skip: !courseId,
  })
  const { data: chatbotData } = useQuery(GetCourseChatbotsDocument, {
    variables: { courseId },
    skip: !courseId,
  })
  const [openArtifact] = useMutation(OpenParticipantCourseArtifactDocument)
  const [remix, { loading: remixing }] = useMutation(
    RemixCourseArtifactDocument
  )
  const [handIn, { loading: handingIn }] = useMutation(
    HandInCourseArtifactDocument
  )

  const [requestReply] = useMutation(ReplyInCourseArtifactDocument)
  const [usesReplies, setUsesReplies] = useState(false)

  const artifact = data?.participantCourseArtifact
  const course = courseData?.basicCourseInformation ?? undefined

  const chatContext = useMemo(
    () =>
      buildArtifactChatContext({
        courseId,
        locale: router.locale ?? 'en',
        artifact,
      }),
    [artifact, courseId, router.locale]
  )

  if (loading && !artifact)
    return (
      <Layout course={course}>
        <Loader />
      </Layout>
    )
  if (!artifact || artifact.courseId !== courseId)
    return (
      <Layout course={course}>
        <UserNotification
          type="info"
          message={t('pwa.artifacts.notFound')}
          data={{ cy: 'artifact-not-found' }}
        />
      </Layout>
    )

  const view = chosenView ?? (artifact.hasRemix ? 'mine' : 'original')
  const hasChatbot = (chatbotData?.courseChatbots?.length ?? 0) > 0

  const run = async (action: () => Promise<unknown>) => {
    setFailure(null)
    try {
      await action()
    } catch (error) {
      const code = errorCode(error)
      setFailure(
        code === 'ARTIFACT_UNCHANGED'
          ? 'unchanged'
          : code === 'ARTIFACT_HAND_IN_CLOSED'
            ? 'closed'
            : 'unavailable'
      )
    }
  }

  const reply = async (
    request: ArtifactReplyRequest
  ): Promise<ArtifactReplyResult> => {
    setUsesReplies(true)
    try {
      const { data } = await requestReply({
        variables: { id, requestId: crypto.randomUUID(), ...request },
      })
      if (data?.replyInCourseArtifact)
        return { text: data.replyInCourseArtifact }
    } catch (error) {
      const code = REPLY_ERRORS[errorCode(error) as keyof typeof REPLY_ERRORS]
      if (code) return { code, message: t(`pwa.artifacts.replyErrors.${code}`) }
    }
    return {
      code: 'unavailable',
      message: t('pwa.artifacts.replyErrors.unavailable'),
    }
  }

  return (
    <Layout course={course} displayName={artifact.title}>
      <div className="flex flex-col gap-3 pb-24 md:mx-auto md:w-full md:max-w-6xl">
        <Link
          href={`/course/${courseId}`}
          className="text-primary-100 w-fit text-sm underline"
          data-cy="artifact-back"
        >
          {t('pwa.artifacts.back')}
        </Link>
        <H2 className={{ root: 'mb-0' }}>{artifact.title}</H2>
        {artifact.instructions && (
          <p className="max-w-prose whitespace-pre-line">
            {artifact.instructions}
          </p>
        )}

        {artifact.hasRemix ? (
          <div className="flex flex-row gap-2">
            {(['original', 'mine'] as const).map((option) => (
              <Button
                key={option}
                active={view === option}
                onClick={() => setView(option)}
                data={{ cy: `artifact-view-${option}` }}
              >
                <Button.Label>{t(`pwa.artifacts.${option}`)}</Button.Label>
              </Button>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <Button
              loading={remixing}
              onClick={() =>
                run(async () => {
                  await remix({ variables: { id } })
                  setView('mine')
                })
              }
              data={{ cy: 'artifact-create-mine' }}
            >
              <Button.Label>{t('pwa.artifacts.createMine')}</Button.Label>
            </Button>
            <span className="text-sm text-gray-600">
              {t('pwa.artifacts.createMineHint')}
            </span>
          </div>
        )}

        <ArtifactFrame
          title={artifact.title}
          version={`${view}-${changes}`}
          requestUrl={async () =>
            (
              await openArtifact({
                variables: { id, remix: view === 'mine' },
              })
            ).data?.openParticipantCourseArtifact?.url
          }
          onReply={reply}
        />

        {usesReplies && (
          <p
            className="text-sm text-gray-600"
            data-cy="artifact-replies-credits"
          >
            {t('pwa.artifacts.repliesUseCredits')}
          </p>
        )}

        {view === 'mine' && (
          <p className="text-sm text-gray-600">
            {hasChatbot
              ? t('pwa.artifacts.editHint')
              : t('pwa.artifacts.noChatbot')}
          </p>
        )}

        {failure && (
          <UserNotification
            type="error"
            message={t(`pwa.artifacts.errors.${failure}`)}
            data={{ cy: `artifact-error-${failure}` }}
          />
        )}

        {artifact.isHandInEnabled && (
          <section className="flex flex-col gap-2 rounded border p-3">
            {artifact.handedInAt && (
              <div data-cy="artifact-handed-in">
                {t('pwa.artifacts.handedIn', {
                  date: formatDate(artifact.handedInAt),
                  version: artifact.handedInVersion ?? 1,
                })}
              </div>
            )}
            {artifact.reviewedAt ? (
              <div data-cy="artifact-review">
                <div className="font-bold">
                  {t('pwa.artifacts.review')}
                  {artifact.points != null &&
                    ` (${artifact.points} ${t('shared.generic.points')})`}
                </div>
                {artifact.feedback && (
                  <p className="whitespace-pre-line">{artifact.feedback}</p>
                )}
              </div>
            ) : artifact.isHandInOpen ? (
              <>
                {artifact.handInDeadline && (
                  <div>
                    {t('pwa.artifacts.deadline', {
                      date: formatDate(artifact.handInDeadline),
                    })}
                  </div>
                )}
                <div className="text-sm text-gray-600">
                  {t('pwa.artifacts.handInHint')}
                </div>
                <Button
                  primary
                  disabled={!artifact.hasRemix}
                  loading={handingIn}
                  onClick={() => run(() => handIn({ variables: { id } }))}
                  className={{ root: 'w-fit' }}
                  data={{ cy: 'artifact-hand-in' }}
                >
                  <Button.Label>
                    {artifact.handedInAt
                      ? t('pwa.artifacts.handInAgain')
                      : t('pwa.artifacts.handIn')}
                  </Button.Label>
                </Button>
              </>
            ) : (
              <div>{t('pwa.artifacts.closed')}</div>
            )}
          </section>
        )}
      </div>
      <CourseChatDrawer
        courseId={courseId}
        context={chatContext}
        onArtifactUpdated={async () => {
          await refetch()
          setView('mine')
          setChanges((current) => current + 1)
        }}
      />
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

export default CourseArtifactPage
