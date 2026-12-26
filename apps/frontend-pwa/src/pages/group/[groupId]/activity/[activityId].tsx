import { useMutation, useQuery } from '@apollo/client'
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  EscapeRoomSessionPhase,
  EscapeRoomStatus,
  GroupActivityDetailsDocument,
  GroupActivityGrading,
  PublicationStatus,
  StartGroupActivityDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { Markdown } from '@klicker-uzh/markdown'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import DynamicMarkdown from '@klicker-uzh/shared-components/src/evaluation/DynamicMarkdown'
import { getGroupEscapeRoomStages } from '@lib/escapeRoomStages'
import { Button, H1, UserNotification } from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { GetStaticPropsContext } from 'next'
import { useTranslations } from 'next-intl'
import Head from 'next/head'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import Layout from '../../../../components/Layout'
import GroupActivityClue from '../../../../components/groupActivity/GroupActivityClue'
import GroupActivityStack, {
  isGroupEscapeRoomResponseType,
} from '../../../../components/groupActivity/GroupActivityStack'
import GroupActivitySubscriber from '../../../../components/groupActivity/GroupActivitySubscriber'
import {
  hasBonusStage,
  useEscapeRoom,
} from '../../../../components/hooks/useEscapeRoom'
import EscapeRoomOverlay from '../../../../components/practiceQuiz/EscapeRoomOverlay'

function GroupActivityDetails() {
  const t = useTranslations()
  const router = useRouter()
  const [activityEnded, setActivityEnded] = useState(false)
  // The bonus question can be answered once after completion, while time remains
  const [bonusActive, setBonusActive] = useState(false)

  const {
    data,
    loading,
    error,
    subscribeToMore,
    refetch,
    startPolling,
    stopPolling,
  } = useQuery(GroupActivityDetailsDocument, {
    variables: {
      groupId: router.query.groupId as string,
      activityId: router.query.activityId as string,
    },
  })

  const [startGroupActivity, { loading: startLoading }] = useMutation(
    StartGroupActivityDocument,
    {
      variables: {
        groupId: router.query.groupId as string,
        activityId: router.query.activityId as string,
      },
      // after activating the group activity, the details need to be loaded
      // to avoid code duplication, it makes sense to simply use a refetch here
      // -> no relevant performance implications
      refetchQueries: [
        {
          query: GroupActivityDetailsDocument,
          variables: {
            groupId: router.query.groupId,
            activityId: router.query.activityId,
          },
        },
      ],
    }
  )

  const hookActivity = data?.groupActivityDetails
  const isEscapeRoom = !!hookActivity?.escapeRoomConfig
  const {
    attempt,
    isStarted,
    isCompleted,
    isExpired,
    remainingSeconds,
    lockoutRemaining,
    sessionPhase,
    startAttempt,
    loading: attemptLoading,
    refetch: refetchEscapeRoom,
  } = useEscapeRoom({
    activity: hookActivity,
    activityType: 'groupActivity',
    groupId: router.query.groupId as string,
    refetch,
  })

  // Team members clear stages independently, so poll while an escape-room
  // attempt is running to show stages unlocked by teammates.
  const escapeRoomInProgress =
    isEscapeRoom && attempt?.status === EscapeRoomStatus.InProgress
  useEffect(() => {
    if (!escapeRoomInProgress) return
    startPolling(5000)
    return () => stopPolling()
  }, [escapeRoomInProgress, startPolling, stopPolling])

  if (!data || loading) {
    return (
      <Layout>
        <Loader />
      </Layout>
    )
  }

  if (!data.groupActivityDetails) {
    return <Layout>{t('pwa.groupActivity.activityNotYetActive')}</Layout>
  }

  if (error) {
    return <Layout>{t('shared.generic.systemError')}</Layout>
  }

  const groupActivity = data.groupActivityDetails
  const escapeRoomHintPenalty =
    groupActivity.escapeRoomConfig?.hintPenalty ?? 120
  const instance = groupActivity.activityInstance
  // the overlay covers the page, so it would hide the graded results
  const showEscapeRoomOverlay =
    isEscapeRoom &&
    !!instance &&
    groupActivity.status !== PublicationStatus.Graded
  const escapeRoomConfig = groupActivity.escapeRoomConfig
  const escapeStages = (groupActivity.stacks[0]?.elements ?? []).filter(
    (element) => isGroupEscapeRoomResponseType(element.elementType)
  )
  // Locked stages are withheld, so the total comes from the server.
  const escapeStageTotal =
    groupActivity.escapeRoomStageCount ?? escapeStages.length
  const hasEscapeBonus =
    isEscapeRoom && hasBonusStage(escapeRoomConfig, escapeStageTotal)
  // The bonus stage is the last response element, known once every stage is
  // exposed; a decision records the team's answer and the stage outcome
  // records whether it was correct.
  const bonusInstanceId =
    hasEscapeBonus && escapeStages.length === escapeStageTotal
      ? escapeStages[escapeStages.length - 1]?.id
      : undefined
  const lastEscapeAttempt = groupActivity.escapeRoomAttempts?.at(-1)
  const escapeRoomStages = getGroupEscapeRoomStages({
    stageInstanceIds: escapeStages.map((element) => element.id),
    totalStages: escapeStageTotal,
    hasBonus: hasEscapeBonus,
    stageDecisions: lastEscapeAttempt?.stageDecisions,
    stageOutcomes: lastEscapeAttempt?.stageOutcomes,
  })
  const bonusOutcome = lastEscapeAttempt?.stageOutcomes?.find(
    (entry) => entry.stageKey === String(bonusInstanceId)
  )?.outcome
  const bonusAnswered =
    bonusInstanceId !== undefined &&
    !!attempt &&
    !!groupActivity.escapeRoomAttempts
      ?.at(-1)
      ?.stageDecisions?.some(
        (decision) => decision.instanceId === bonusInstanceId
      )
  const bonusAvailable =
    bonusInstanceId !== undefined &&
    isCompleted &&
    sessionPhase !== EscapeRoomSessionPhase.Ended &&
    !bonusAnswered &&
    remainingSeconds !== null &&
    remainingSeconds > 0
  const maxTotalPoints = instance?.results?.grading.reduce(
    (acc: number, grading: GroupActivityGrading) => {
      return acc + grading.maxPoints
    },
    0
  )

  return (
    <Layout
      course={groupActivity.course}
      displayName={groupActivity.displayName}
    >
      <Head>
        <base target="_blank" />
      </Head>
      <GroupActivitySubscriber
        activityId={groupActivity.id}
        groupActivityName={groupActivity.displayName}
        setActivityEnded={setActivityEnded}
        subscribeToMore={subscribeToMore}
      />
      {showEscapeRoomOverlay && (
        <EscapeRoomOverlay
          isStarted={isStarted}
          isCompleted={isCompleted && !(bonusActive && bonusAvailable)}
          isExpired={isExpired}
          remainingSeconds={remainingSeconds}
          mode="groupActivity"
          title={groupActivity.displayName}
          rules={
            groupActivity.escapeRoomConfig ?? {
              timeLimit: 3600,
              hintPenalty: escapeRoomHintPenalty,
            }
          }
          flush
          session={
            escapeRoomConfig?.sessionClock
              ? {
                  phase: sessionPhase,
                  timing: {
                    sessionClock: escapeRoomConfig.sessionClock,
                    sessionPauses: escapeRoomConfig.sessionPauses,
                    sessionPausedAt: escapeRoomConfig.sessionPausedAt,
                  },
                }
              : undefined
          }
          exit={{
            label: t('pwa.practiceQuiz.escapeRoomBackToCourse'),
            onClick: () => router.push(`/course/${groupActivity.course.id}`),
          }}
          onStart={async () => {
            await startAttempt()
            await refetch()
          }}
          loading={attemptLoading}
          attempt={attempt}
          stages={escapeRoomStages}
          introText={groupActivity.escapeRoomConfig?.introText}
          bonus={
            bonusInstanceId !== undefined
              ? {
                  seconds: escapeRoomConfig?.bonusSeconds ?? 0,
                  available: bonusAvailable,
                  outcome:
                    bonusOutcome ?? (bonusAnswered ? 'SUBMITTED' : undefined),
                  onStart: () => setBonusActive(true),
                }
              : undefined
          }
        />
      )}
      <div className="mx-auto flex w-full max-w-[1800px] flex-col rounded border p-4 lg:flex-row lg:gap-12">
        <div className="lg:flex-1">
          <div>
            {(groupActivity.status === PublicationStatus.Ended ||
              groupActivity.status === PublicationStatus.Graded) && (
              <UserNotification
                type="warning"
                message={t('pwa.groupActivity.groupActivityEnded')}
                className={{ root: 'mb-4 text-base' }}
              />
            )}
            <H1>{t('pwa.groupActivity.initialSituation')}</H1>

            <Markdown
              withProse
              className={{
                root: 'prose-img:max-w-[250px] prose-img:mx-auto prose-p:mt-0',
              }}
              content={groupActivity.description ?? undefined}
            />
          </div>

          <div className="py-4">
            <H1>{t('pwa.groupActivity.yourHints')}</H1>

            <div className="mt-2 grid grid-cols-1 gap-2 text-xs md:grid-cols-2">
              {!instance &&
                groupActivity.clues.map((clue) => {
                  return (
                    <div
                      key={clue.id}
                      className="rounded border px-3 py-2 shadow"
                    >
                      <div className="font-bold">{clue.displayName}</div>
                    </div>
                  )
                })}
              {instance &&
                instance.clues?.map((clue) => {
                  return <GroupActivityClue clue={clue} key={clue.id} />
                })}
            </div>
            <div className="mt-4 rounded bg-slate-100 p-2 text-center text-sm text-slate-500">
              {t.rich('pwa.groupActivity.coordinateHints', {
                br: () => <br />,
              })}
            </div>
          </div>
        </div>

        <div className="lg:flex-1">
          {!groupActivity?.activityInstance && (
            <div className="flex flex-col pt-4 lg:pt-0">
              <H1>{t('pwa.groupActivity.yourGroup')}</H1>

              <div className="flex flex-row gap-2">
                {groupActivity.group.participants?.map((participant) => (
                  <div
                    key={participant.id}
                    className="flex h-full w-[100px] flex-col items-center rounded border p-2 shadow"
                  >
                    <Image
                      src={
                        participant.avatar
                          ? `${process.env.NEXT_PUBLIC_AVATAR_BASE_PATH}/${participant.avatar}.svg`
                          : '/user-solid.svg'
                      }
                      alt=""
                      height={40}
                      width={50}
                    />
                    <div>{participant.username}</div>
                  </div>
                ))}
              </div>

              {groupActivity.status === PublicationStatus.Published ? (
                <>
                  <p className="prose mt-4 max-w-none">
                    {t('pwa.groupActivity.groupCompleteQuestion')}
                  </p>
                  <Button
                    primary
                    disabled={groupActivity.group.participants?.length === 1}
                    loading={startLoading}
                    className={{ root: 'mt-4 self-end text-lg font-bold' }}
                    onClick={() => startGroupActivity()}
                    data={{ cy: 'start-group-activity' }}
                  >
                    <Button.Label>
                      {t('pwa.groupActivity.startCaps')}
                    </Button.Label>
                  </Button>
                </>
              ) : null}

              {groupActivity.group.participants?.length === 1 && (
                <div className="mt-4 rounded bg-red-100 p-2 text-center text-sm text-red-500">
                  {t.rich('pwa.groupActivity.minTwoPersons', {
                    br: () => <br />,
                  })}
                </div>
              )}
            </div>
          )}

          {instance && (
            <div className="py-4 lg:pt-0">
              <H1>{t('pwa.groupActivity.yourTasks')}</H1>
              {instance?.results && (
                <div
                  className={twMerge(
                    'mb-6 rounded shadow',
                    instance.results.passed
                      ? 'border-l-4! border-l-green-500!'
                      : 'border-l-4! border-l-red-700!'
                  )}
                >
                  <div
                    className={twMerge(
                      'flex flex-col justify-between px-2 py-1 text-base md:flex-row md:text-lg',
                      instance.results.passed ? 'bg-green-100' : 'bg-red-200'
                    )}
                  >
                    {instance.results.passed ? (
                      <div className="flex flex-row items-center gap-2 leading-6">
                        <FontAwesomeIcon icon={faCheck} />
                        <div>{t('pwa.groupActivity.groupActivityPassed')}</div>
                      </div>
                    ) : (
                      <div className="flex flex-row items-center gap-2 leading-6">
                        <FontAwesomeIcon icon={faXmark} />
                        <div>{t('pwa.groupActivity.groupActivityFailed')}</div>
                      </div>
                    )}
                    <div className="min-w-max self-end font-bold">{`${
                      instance.results.points
                    }/${maxTotalPoints} ${t('shared.generic.points')}`}</div>
                  </div>
                  {instance.results.comment && (
                    <DynamicMarkdown
                      className={{ root: 'pt-0! mt-1 p-2' }}
                      content={instance.results.comment}
                      data={{ cy: 'group-activity-results-comment' }}
                    />
                  )}
                </div>
              )}
              <GroupActivityStack
                key={`group-activity-stack-ended-${activityEnded}`}
                activityId={instance.id}
                activityEnded={groupActivity.status === PublicationStatus.Ended}
                stack={groupActivity.stacks[0]}
                decisions={instance.decisions}
                stageDecisions={
                  isEscapeRoom
                    ? groupActivity.escapeRoomAttempts?.at(-1)?.stageDecisions
                    : undefined
                }
                results={instance.results}
                submittedAt={dayjs(instance.decisionsSubmittedAt).format(
                  'DD.MM.YYYY HH:mm:ss'
                )}
                groupActivityId={isEscapeRoom ? groupActivity.id : undefined}
                groupId={isEscapeRoom ? groupActivity.group.id : undefined}
                hintPenalty={isEscapeRoom ? escapeRoomHintPenalty : undefined}
                escapeRoomRules={
                  isEscapeRoom && escapeRoomConfig
                    ? {
                        hintPenalties: escapeRoomConfig.hintPenalties,
                        maxWrongAttempts: escapeRoomConfig.maxWrongAttempts,
                        revealPenalty: escapeRoomConfig.revealPenalty,
                        skipPenalty: escapeRoomConfig.skipPenalty,
                        stageOutcomes: attempt?.stageOutcomes ?? [],
                        attemptInProgress:
                          attempt?.status === EscapeRoomStatus.InProgress,
                        bonusInstanceId,
                        bonusOpen: bonusActive && bonusAvailable,
                        // the bonus answer is accepted during a lockout
                        lockoutRemaining:
                          bonusActive && bonusAvailable ? 0 : lockoutRemaining,
                      }
                    : undefined
                }
                onEscapeRoomStateChanged={
                  isEscapeRoom ? refetchEscapeRoom : undefined
                }
              />
            </div>
          )}
        </div>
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

export default GroupActivityDetails
