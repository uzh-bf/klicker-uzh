import { useMutation, useQuery } from '@apollo/client'
import {
  ActivateLiveQuizBlockDocument,
  DeactivateLiveQuizBlockDocument,
  EndLiveQuizDocument,
  GetCockpitQuizDocument,
  GetUserRunningLiveQuizzesDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { toast, UserNotification } from '@uzh-bf/design-system'
import { GetStaticPropsContext } from 'next'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/router'
import AudienceInteraction from '../../../components/interaction/AudienceInteraction'
import Layout from '../../../components/Layout'
import LiveQuizTimeline from '../../../components/liveQuiz/cockpit/LiveQuizTimeline'

function Cockpit() {
  const router = useRouter()
  const t = useTranslations()

  const [activateLiveQuizBlock, { loading: activatingBlock }] = useMutation(
    ActivateLiveQuizBlockDocument
  )
  const [deactivateLiveQuizBlock, { loading: deactivatingBlock }] = useMutation(
    DeactivateLiveQuizBlockDocument
  )

  const [endLiveQuiz, { loading: endingLiveQuiz }] = useMutation(
    EndLiveQuizDocument,
    {
      update(cache, { data }) {
        // verify that the live quiz has ended successfully
        if (!data?.endLiveQuiz) return

        // update the list of running live quizzes
        cache.updateQuery(
          { query: GetUserRunningLiveQuizzesDocument },
          (qData) => {
            if (!qData?.userRunningLiveQuizzes) return qData
            return {
              userRunningLiveQuizzes: qData.userRunningLiveQuizzes.filter(
                (q) => q.id !== data.endLiveQuiz!.id
              ),
            }
          }
        )
      },
    }
  )

  const {
    loading: cockpitLoading,
    data: cockpitData,
    subscribeToMore,
    refetch,
  } = useQuery(GetCockpitQuizDocument, {
    variables: {
      id: router.query.id as string,
    },
    pollInterval: 2000,
    skip: !router.query.id,
  })

  // data has not been received yet
  if (cockpitLoading || !cockpitData?.cockpitQuiz)
    return (
      <Layout>
        <Loader />
      </Layout>
    )

  const {
    id,
    name,
    displayName,
    pinCode,
    isLiveQAEnabled,
    isGamificationEnabled,
    isAssessmentEnabled,
    isSecretVote,
    isConfusionFeedbackEnabled,
    isModerationEnabled,
    startedAt,
    course,
    blocks,
    confusionSummary,
    feedbacks,
  } = cockpitData.cockpitQuiz

  return (
    <Layout>
      <div className="mb-8 print:hidden">
        {isSecretVote ? (
          <UserNotification
            type="info"
            message={t('manage.cockpit.secretVote')}
            className={{ root: 'mb-4' }}
            data={{ cy: 'cockpit-secret-vote' }}
          />
        ) : null}
        <LiveQuizTimeline
          assessmentMode={isAssessmentEnabled}
          quizId={id}
          quizName={name}
          quizDisplayName={displayName}
          quizPin={pinCode}
          blocks={blocks ?? []}
          language={course?.language ?? null}
          isGamificationEnabled={isGamificationEnabled}
          handleEndLiveQuiz={async () => {
            const result = await endLiveQuiz({ variables: { id: id } })
            if (!result.data?.endLiveQuiz) {
              toast({
                type: 'error',
                message: t('shared.generic.systemError'),
              })
              await refetch()
              return
            }
            router.push('/activities')
          }}
          handleOpenBlock={async (blockId: number) => {
            const result = await activateLiveQuizBlock({
              variables: { quizId: id, blockId },
              // high stakes mutation where cache updates are hard due to cached and db data
              refetchQueries: [
                { query: GetCockpitQuizDocument, variables: { id } },
              ],
            })
            if (isSecretVote && !result.data?.activateLiveQuizBlock) {
              toast({
                type: 'error',
                message: t('manage.cockpit.secretVoteBlockRejected'),
                options: { duration: 10000 },
              })
            }
          }}
          handleCloseBlock={async (blockId: number) => {
            await deactivateLiveQuizBlock({
              variables: { quizId: id, blockId },
              // high stakes mutation where cache updates are hard due to cached and db data
              refetchQueries: [
                { query: GetCockpitQuizDocument, variables: { id } },
              ],
            })
          }}
          startedAt={startedAt}
          loading={activatingBlock || deactivatingBlock || endingLiveQuiz}
        />
      </div>

      <AudienceInteraction
        subscribeToMore={subscribeToMore}
        confusionValues={confusionSummary ?? undefined}
        feedbacks={feedbacks ?? []}
        isLiveQAEnabled={isLiveQAEnabled}
        isConfusionFeedbackEnabled={isConfusionFeedbackEnabled}
        isModerationEnabled={isModerationEnabled}
        quizId={id}
        liveQuizName={name}
      />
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

export function getStaticPaths() {
  return {
    paths: [],
    fallback: 'blocking',
  }
}

export default Cockpit
