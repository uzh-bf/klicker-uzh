import { ApolloError, useMutation, useQuery } from '@apollo/client'
import {
  ActivityTeamPlayDocument,
  type ActivityTeamPlayQuery,
  CreateActivityTeamDocument,
  type ElementStack,
  EscapeRoomJoinInfoDocument,
  type EscapeRoomJoinInfoQuery,
  EscapeRoomStatus,
  EscapeTeamSource,
  JoinActivityTeamDocument,
  LeaveActivityTeamDocument,
  ParameterType,
} from '@klicker-uzh/graphql/dist/ops'
import { Markdown } from '@klicker-uzh/markdown'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import {
  Button,
  H1,
  H2,
  TextField,
  UserNotification,
} from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import GroupActivityStack, {
  getGroupEscapeRoomView,
} from '../../components/groupActivity/GroupActivityStack'
import { useEscapeRoom } from '../../components/hooks/useEscapeRoom'
import Layout from '../../components/Layout'
import EscapeRoomOverlay from '../../components/practiceQuiz/EscapeRoomOverlay'

const PLAY_POLL_MS = 5000
const JOIN_POLL_MS = 15000

type JoinInfo = NonNullable<EscapeRoomJoinInfoQuery['escapeRoomJoinInfo']>
type TeamPlay = NonNullable<ActivityTeamPlayQuery['activityTeamPlay']>

const JOIN_ERRORS = {
  ACTIVITY_TEAM_PIN_INVALID: 'errorPin',
  ACTIVITY_TEAM_CODE_INVALID: 'errorCode',
  ACTIVITY_TEAM_FULL: 'errorFull',
  ACTIVITY_TEAM_LIMIT: 'errorLimit',
  ACTIVITY_TEAM_NAME_TAKEN: 'errorNameTaken',
  ACTIVITY_TEAM_NAME_INVALID: 'errorNameInvalid',
  ACTIVITY_TEAM_JOIN_RATE_LIMITED: 'errorRateLimited',
  ACTIVITY_TEAM_JOIN_CLOSED: 'errorClosed',
} as const

function JoinForm({
  info,
  onJoined,
}: {
  info: JoinInfo
  onJoined: () => Promise<unknown>
}) {
  const t = useTranslations()
  const [pin, setPin] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [createTeam, { loading: creating }] = useMutation(
    CreateActivityTeamDocument
  )
  const [joinTeam, { loading: joining }] = useMutation(JoinActivityTeamDocument)

  const pinMissing = info.pinRequired && pin.trim() === ''
  const busy = creating || joining

  const submit = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
      await onJoined()
    } catch (caught) {
      const errorCode =
        caught instanceof ApolloError
          ? caught.graphQLErrors[0]?.extensions?.code
          : undefined
      const key = JOIN_ERRORS[errorCode as keyof typeof JOIN_ERRORS]
      setError(
        key ? t(`pwa.activityTeam.${key}`) : t('shared.generic.systemError')
      )
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <p>{t('pwa.activityTeam.intro')}</p>
      {error && (
        <div role="alert">
          <UserNotification
            type="error"
            message={error}
            data={{ cy: 'activity-team-error' }}
          />
        </div>
      )}
      {info.pinRequired && (
        <div>
          <TextField
            label={t('pwa.activityTeam.pin')}
            value={pin}
            onChange={setPin}
            data={{ cy: 'activity-team-pin' }}
          />
          <p className="mt-1 text-sm text-slate-600">
            {t('pwa.activityTeam.pinHint')}
          </p>
        </div>
      )}
      <form
        className="rounded border p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(() =>
            createTeam({
              variables: {
                groupActivityId: info.id,
                name,
                pin: pin || undefined,
              },
            })
          )
        }}
      >
        <H2>{t('pwa.activityTeam.createTitle')}</H2>
        <TextField
          label={t('pwa.activityTeam.teamName')}
          value={name}
          onChange={setName}
          data={{ cy: 'activity-team-name' }}
        />
        <p className="mt-1 text-sm text-slate-600">
          {t('pwa.activityTeam.teamNameHint')}
        </p>
        <Button
          primary
          type="submit"
          loading={creating}
          disabled={busy || pinMissing || name.trim().length < 2}
          className={{ root: 'mt-4 w-full justify-center' }}
          data={{ cy: 'activity-team-create' }}
        >
          <Button.Label>{t('pwa.activityTeam.create')}</Button.Label>
        </Button>
      </form>
      <form
        className="rounded border p-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(() =>
            joinTeam({
              variables: {
                groupActivityId: info.id,
                code,
                pin: pin || undefined,
              },
            })
          )
        }}
      >
        <H2>{t('pwa.activityTeam.joinTitle')}</H2>
        <TextField
          label={t('pwa.activityTeam.teamCode')}
          value={code}
          onChange={(value) => setCode(value.toUpperCase())}
          data={{ cy: 'activity-team-code-input' }}
        />
        <p className="mt-1 text-sm text-slate-600">
          {t('pwa.activityTeam.teamCodeHint')}
        </p>
        <Button
          primary
          type="submit"
          loading={joining}
          disabled={busy || pinMissing || code.replace(/\s/g, '').length !== 6}
          className={{ root: 'mt-4 w-full justify-center' }}
          data={{ cy: 'activity-team-join' }}
        >
          <Button.Label>{t('pwa.activityTeam.join')}</Button.Label>
        </Button>
      </form>
    </div>
  )
}

function JoinView({
  info,
  onJoined,
}: {
  info: JoinInfo | null | undefined
  onJoined: () => Promise<unknown>
}) {
  const t = useTranslations()

  if (!info) {
    return (
      <UserNotification
        type="warning"
        message={t('pwa.activityTeam.notFound')}
        data={{ cy: 'activity-team-unavailable' }}
      />
    )
  }

  const beforeStart = dayjs().isBefore(info.scheduledStartAt)
  return (
    <>
      <H1>{info.displayName}</H1>
      {info.teamSource === EscapeTeamSource.CourseGroups ? (
        <UserNotification
          type="info"
          message={t('pwa.activityTeam.courseGroupsOnly')}
        />
      ) : info.isJoinable ? (
        <JoinForm info={info} onJoined={onJoined} />
      ) : (
        <UserNotification
          type="info"
          message={
            beforeStart
              ? t('pwa.activityTeam.opensAt', {
                  date: dayjs(info.scheduledStartAt).format('DD.MM.YYYY HH:mm'),
                })
              : t('pwa.activityTeam.closed')
          }
          data={{ cy: 'activity-team-closed' }}
        />
      )}
    </>
  )
}

function TeamHeader({
  activityId,
  team,
  onLeft,
  className,
}: {
  activityId: string
  team: TeamPlay['team']
  onLeft: () => Promise<unknown>
  className?: string
}) {
  const t = useTranslations()
  const [confirming, setConfirming] = useState(false)
  const [leaveTeam, { loading }] = useMutation(LeaveActivityTeamDocument)

  return (
    <div
      className={twMerge(
        'flex flex-col gap-2 rounded border bg-slate-50 p-3 text-slate-900',
        className
      )}
      data-cy="activity-team-header"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div>
          <span className="text-sm text-slate-600">
            {t('pwa.activityTeam.team')}
          </span>{' '}
          <span className="font-bold" data-cy="activity-team-title">
            {team.name}
          </span>{' '}
          <span className="text-sm text-slate-600">
            ({t('pwa.activityTeam.members', { count: team.memberCount })})
          </span>
        </div>
        <div>
          <span className="text-sm text-slate-600">
            {t('pwa.activityTeam.code')}
          </span>{' '}
          <span
            className="font-mono text-lg font-bold tracking-widest"
            data-cy="activity-team-code"
          >
            {team.code}
          </span>
        </div>
        {!confirming && (
          <Button
            className={{ root: 'px-2 py-1 text-sm' }}
            onClick={() => setConfirming(true)}
            data={{ cy: 'activity-team-leave' }}
          >
            <Button.Label>{t('pwa.activityTeam.leave')}</Button.Label>
          </Button>
        )}
      </div>
      <p className="text-sm text-slate-600">
        {t('pwa.activityTeam.shareCode')}
      </p>
      {confirming && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{t('pwa.activityTeam.leaveNote')}</span>
          <Button
            destructive
            className={{ root: 'px-2 py-1 text-sm' }}
            loading={loading}
            onClick={async () => {
              try {
                await leaveTeam({ variables: { groupActivityId: activityId } })
              } finally {
                // also covers a seat the lecturer removed in the meantime
                await onLeft()
              }
            }}
            data={{ cy: 'activity-team-leave-confirm' }}
          >
            <Button.Label>{t('pwa.activityTeam.leave')}</Button.Label>
          </Button>
          <Button
            basic
            className={{ root: 'px-2 py-1 text-sm' }}
            onClick={() => setConfirming(false)}
          >
            <Button.Label>{t('shared.generic.cancel')}</Button.Label>
          </Button>
        </div>
      )}
    </div>
  )
}

function TeamPlayView({
  activity,
  refetch,
}: {
  activity: TeamPlay
  refetch: () => Promise<unknown>
}) {
  const t = useTranslations()
  // The bonus question can be answered once after completion, while time remains
  const [bonusActive, setBonusActive] = useState(false)
  const {
    attempt,
    isStarted,
    isCompleted,
    isExpired,
    remainingSeconds,
    lockoutRemaining,
    sessionPhase,
    startAttempt,
    loading,
  } = useEscapeRoom({ activity, activityType: 'activityTeam', refetch })
  const { stages, bonusInstanceId, bonusAvailable, bonusOutcome } =
    getGroupEscapeRoomView({
      activity,
      isCompleted,
      sessionPhase,
      remainingSeconds,
    })
  const config = activity.escapeRoomConfig
  const stack = activity.stacks[0]
  if (!config || !stack) return null

  const bonusOpen = bonusActive && bonusAvailable
  const startDialogOpen = activity.isOpen && !isStarted
  const teamHeader = (className?: string) => (
    <TeamHeader
      activityId={activity.id}
      team={activity.team}
      onLeft={refetch}
      className={className}
    />
  )

  return (
    <>
      {!startDialogOpen && teamHeader('mb-4')}
      {!activity.isOpen && !isStarted ? (
        <UserNotification
          type="info"
          message={t('pwa.activityTeam.closed')}
          data={{ cy: 'activity-team-closed' }}
        />
      ) : (
        <EscapeRoomOverlay
          isStarted={isStarted}
          isCompleted={isCompleted && !bonusOpen}
          isExpired={isExpired}
          remainingSeconds={remainingSeconds}
          mode="groupActivity"
          title={activity.displayName}
          rules={config}
          flush
          session={
            config.sessionClock
              ? {
                  phase: sessionPhase,
                  timing: {
                    sessionClock: config.sessionClock,
                    sessionPauses: config.sessionPauses,
                    sessionPausedAt: config.sessionPausedAt,
                  },
                }
              : undefined
          }
          onStart={startAttempt}
          loading={loading}
          attempt={attempt}
          stages={stages}
          introText={config.introText}
          startInfo={startDialogOpen ? teamHeader() : undefined}
          bonus={
            bonusInstanceId !== undefined
              ? {
                  seconds: config.bonusSeconds ?? 0,
                  available: bonusAvailable,
                  outcome: bonusOutcome,
                  onStart: () => setBonusActive(true),
                }
              : undefined
          }
        />
      )}
      {isStarted && (
        <div className="mx-auto flex w-full max-w-[1800px] flex-col rounded border p-4 lg:flex-row lg:gap-12">
          <div className="lg:flex-1">
            <H1>{t('pwa.groupActivity.initialSituation')}</H1>
            <Markdown
              withProse
              className={{
                root: 'prose-img:max-w-[250px] prose-img:mx-auto prose-p:mt-0',
              }}
              content={activity.description ?? undefined}
            />
            {activity.clues.length > 0 && (
              <div className="py-4">
                <H1>{t('pwa.groupActivity.yourHints')}</H1>
                <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                  {activity.clues.map((clue) => (
                    <div
                      key={clue.id}
                      className="rounded border px-3 py-2 text-sm shadow"
                    >
                      <div className="font-bold">{clue.displayName}</div>
                      {clue.type === ParameterType.Number ? (
                        <div>{`${clue.value} ${clue.unit ?? ''}`}</div>
                      ) : (
                        <Markdown
                          withProse
                          content={clue.value}
                          className={{ root: 'prose-sm' }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="py-4 lg:flex-1 lg:pt-0">
            <H1>{t('pwa.groupActivity.yourTasks')}</H1>
            <GroupActivityStack
              isActivityTeam
              activityEnded={
                !activity.isOpen || isExpired || (isCompleted && !bonusOpen)
              }
              stack={stack as ElementStack}
              stageDecisions={
                activity.escapeRoomAttempts.at(-1)?.stageDecisions
              }
              groupActivityId={activity.id}
              hintPenalty={config.hintPenalty}
              escapeRoomRules={{
                hintPenalties: config.hintPenalties,
                maxWrongAttempts: config.maxWrongAttempts,
                revealPenalty: config.revealPenalty,
                skipPenalty: config.skipPenalty,
                stageOutcomes: attempt?.stageOutcomes ?? [],
                attemptInProgress:
                  attempt?.status === EscapeRoomStatus.InProgress,
                bonusInstanceId,
                bonusOpen,
                // the bonus answer is accepted during a lockout
                lockoutRemaining: bonusOpen ? 0 : lockoutRemaining,
              }}
              onEscapeRoomStateChanged={refetch}
            />
          </div>
        </div>
      )}
    </>
  )
}

function ActivityTeamPage() {
  const router = useRouter()
  const groupActivityId = router.query.groupActivityId as string | undefined
  const variables = { groupActivityId: groupActivityId ?? '' }

  const {
    data: playData,
    loading: playLoading,
    refetch,
    startPolling,
    stopPolling,
  } = useQuery(ActivityTeamPlayDocument, {
    variables,
    skip: !groupActivityId,
    fetchPolicy: 'network-only',
    nextFetchPolicy: 'cache-first',
  })
  const activity = playData?.activityTeamPlay

  const { data: joinData, loading: joinLoading } = useQuery(
    EscapeRoomJoinInfoDocument,
    {
      variables,
      skip: !groupActivityId || playLoading || !!activity,
      // opens the form on its own once the lecturer starts the activity
      pollInterval: JOIN_POLL_MS,
      fetchPolicy: 'cache-and-network',
    }
  )

  // Members play on their own devices, so poll for a start, a cleared stage or
  // a new member until the attempt is over.
  const status = activity?.escapeRoomAttempts.at(-1)?.status
  const isLive =
    !!activity?.isOpen && (!status || status === EscapeRoomStatus.InProgress)
  useEffect(() => {
    if (!isLive) return
    startPolling(PLAY_POLL_MS)
    return () => stopPolling()
  }, [isLive, startPolling, stopPolling])

  if (
    !groupActivityId ||
    (!playData && playLoading) ||
    (!activity && !joinData && joinLoading)
  ) {
    return (
      <Layout>
        <Loader />
      </Layout>
    )
  }

  const info = joinData?.escapeRoomJoinInfo
  return (
    <Layout displayName={activity?.displayName ?? info?.displayName}>
      {activity ? (
        <TeamPlayView activity={activity} refetch={refetch} />
      ) : (
        <div className="mx-auto w-full max-w-md">
          <JoinView info={info} onJoined={refetch} />
        </div>
      )}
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

export default ActivityTeamPage
