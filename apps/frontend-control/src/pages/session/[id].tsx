import { NetworkStatus, useMutation, useQuery } from '@apollo/client'
import { faPlay, faStop } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  ActivateLiveQuizBlockDocument,
  DeactivateLiveQuizBlockDocument,
  ElementBlockStatus,
  EndLiveQuizDocument,
  GetControlCourseLiveQuizzesDocument,
  GetControlCourseOverviewDocument,
  GetControlLiveQuizEvaluationDocument,
  GetControlLiveQuizFeedbacksDocument,
  GetControlLiveQuizSessionDocument,
  GetControlLiveQuizStatusDocument,
  GetUnassignedControlLiveQuizzesDocument,
  GetUserRunningLiveQuizzesDocument,
  PublicationStatus,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { Button, toast, UserNotification } from '@uzh-bf/design-system'
import type { GetStaticPropsContext } from 'next'
import { useRouter } from 'next/router'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { findLast, sort } from 'remeda'
import ResponsiveSheet from '../../components/common/ResponsiveSheet'
import {
  dangerButtonClass,
  largeButtonClass,
  outlineButtonClass,
  primaryButtonClass,
  sheetButtonClass,
} from '../../components/common/styles'
import Layout from '../../components/Layout'
import AppBar from '../../components/layout/AppBar'
import AudienceFeedback from '../../components/session/AudienceFeedback'
import BlockProgress from '../../components/session/BlockProgress'
import BlockStatusCard from '../../components/session/BlockStatusCard'
import LeinwandCard from '../../components/session/LeinwandCard'
import LiveEvaluationCard from '../../components/session/LiveEvaluationCard'
import QAPanel from '../../components/session/QAPanel'
import QuizEnded from '../../components/session/QuizEnded'
import SessionTabs, {
  type SessionTab,
} from '../../components/session/SessionTabs'
import StatsPanel from '../../components/session/StatsPanel'
import { refetchAfterPending } from '../../lib/apollo'
import { nativeRoute } from '../../lib/nativeRoute'

function RunningLiveQuiz() {
  const t = useTranslations()
  const router = useRouter()
  const locale = useLocale()
  const [endSheetOpen, setEndSheetOpen] = useState(false)
  const [tab, setTab] = useState<SessionTab>('control')
  // selected question of the evaluated block, shared by evaluation + Leinwand
  const [selectedQuestion, setSelectedQuestion] = useState<{
    blockId: number | null
    index: number
  }>({ blockId: null, index: 0 })
  const [ended, setEnded] = useState<{
    name: string
    numOfBlocks: number
    backHref: string
  } | null>(null)

  const quizId = router.query.id as string

  const [online, setOnline] = useState(true)
  const [recovering, setRecovering] = useState(false)
  const recovery = useRef({ attempt: 0, blocked: false, refreshing: false })
  const pendingAction = useRef(false)
  const observedSessionStatus = useRef<NetworkStatus | null>(null)
  const {
    loading,
    data,
    error: sessionError,
    networkStatus,
    observable: sessionQuery,
  } = useQuery(GetControlLiveQuizSessionDocument, {
    variables: { id: quizId },
    pollInterval: 1000,
    notifyOnNetworkStatusChange: true,
    skip: !quizId || !!ended,
  })

  // the session query only returns running quizzes; when it comes back empty
  // (e.g. after a reload once the quiz was ended), look up whether it ended
  const sessionMissing =
    !!quizId &&
    !ended &&
    !!data &&
    data.controlLiveQuiz === null &&
    !sessionError
  const {
    data: statusData,
    error: statusError,
    refetch: refetchStatus,
  } = useQuery(GetControlLiveQuizStatusDocument, {
    variables: { id: quizId },
    skip: !sessionMissing,
  })
  const endedQuiz =
    statusData?.liveQuiz?.status === PublicationStatus.Ended
      ? statusData.liveQuiz
      : null
  const derivedEnded = endedQuiz
    ? {
        name: endedQuiz.name,
        numOfBlocks: endedQuiz.blocks?.length ?? 0,
        backHref: endedQuiz.course
          ? `/course/${encodeURIComponent(endedQuiz.course.id)}`
          : '/course/unassigned',
      }
    : null
  // keep the looked-up ended state so the session and Q&A polls stop
  useEffect(() => {
    if (derivedEnded && !ended) setEnded(derivedEnded)
  }, [derivedEnded, ended])

  // polled across all tabs for the Q&A counter and audience feedback strip
  const {
    data: qaData,
    previousData: previousQaData,
    loading: qaLoading,
    error: qaError,
    observable: feedbackQuery,
    refetch: refetchQA,
  } = useQuery(GetControlLiveQuizFeedbacksDocument, {
    variables: { id: quizId },
    pollInterval: 3000,
    notifyOnNetworkStatusChange: true,
    skip: !quizId || !!ended,
  })
  const qa = qaData?.controlLiveQuizFeedbacks
  // Q&A keeps its existing data semantics. Audience feedback can use Apollo's
  // previous result after a network error, but an explicit null is authoritative.
  const audienceFeedbackResult =
    qaData !== undefined
      ? qaData.controlLiveQuizFeedbacks
      : previousQaData?.controlLiveQuizFeedbacks
  const audienceFeedbackData =
    audienceFeedbackResult && audienceFeedbackResult.id !== quizId
      ? undefined
      : audienceFeedbackResult
  const pendingQuestions = qa?.isModerationEnabled
    ? (qa.feedbacks ?? []).filter(
        (feedback) => !feedback.isPublished && !feedback.isResolved
      ).length
    : 0

  const refetchQueries = [GetControlLiveQuizSessionDocument]
  const [activateLiveQuizBlock, { loading: activatingBlock }] = useMutation(
    ActivateLiveQuizBlockDocument,
    { refetchQueries }
  )
  const [deactivateLiveQuizBlock, { loading: deactivatingBlock }] = useMutation(
    DeactivateLiveQuizBlockDocument,
    {
      // polling of the evaluation stops once the block is closed, so fetch
      // the final results once to include the last answers
      refetchQueries: [...refetchQueries, GetControlLiveQuizEvaluationDocument],
    }
  )
  const [endLiveQuiz, { loading: endingLiveQuiz }] = useMutation(
    EndLiveQuizDocument,
    {
      // the ended quiz leaves the lists, the overview counts and the banner
      refetchQueries: [
        GetControlCourseLiveQuizzesDocument,
        GetUnassignedControlLiveQuizzesDocument,
        GetControlCourseOverviewDocument,
        GetUserRunningLiveQuizzesDocument,
      ],
    }
  )

  const refreshState = useCallback(async () => {
    if (recovery.current.refreshing) return
    recovery.current.refreshing = true
    const attempt = ++recovery.current.attempt
    recovery.current.blocked = true
    setRecovering(true)
    try {
      const [result, feedbackResult] = await Promise.all([
        refetchAfterPending(sessionQuery),
        refetchAfterPending(feedbackQuery),
      ])
      if (
        attempt === recovery.current.attempt &&
        !result.error &&
        !result.errors?.length &&
        !feedbackResult.error &&
        !feedbackResult.errors?.length &&
        navigator.onLine &&
        document.visibilityState === 'visible'
      ) {
        recovery.current.blocked = false
        setRecovering(false)
      }
    } catch {
      /* Keep commands blocked until authoritative state is available. */
    } finally {
      recovery.current.refreshing = false
    }
  }, [sessionQuery, feedbackQuery])

  useEffect(() => {
    const previous = observedSessionStatus.current
    observedSessionStatus.current = networkStatus
    // A recovered poll triggers a new read after uncertainty began. Only that
    // explicit network refetch restores command authority.
    if (
      recovery.current.blocked &&
      previous !== null &&
      previous !== NetworkStatus.ready &&
      networkStatus === NetworkStatus.ready &&
      data &&
      !sessionError &&
      !qaError &&
      !qaLoading &&
      qaData !== undefined &&
      navigator.onLine &&
      document.visibilityState === 'visible'
    )
      void refreshState()
  }, [
    data,
    networkStatus,
    sessionError,
    qaData,
    qaError,
    qaLoading,
    refreshState,
  ])

  useEffect(() => {
    const unavailable = () => {
      ++recovery.current.attempt
      recovery.current.blocked = true
      setRecovering(true)
      setOnline(navigator.onLine)
    }
    const resume = () => {
      setOnline(navigator.onLine)
      if (navigator.onLine && document.visibilityState === 'visible')
        void refreshState()
      else unavailable()
    }
    const visibility = () => {
      if (document.visibilityState === 'visible') resume()
      else unavailable()
    }
    setOnline(navigator.onLine)
    if (!navigator.onLine) unavailable()
    window.addEventListener('offline', unavailable)
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', visibility)
    const currentRecovery = recovery.current
    return () => {
      ++currentRecovery.attempt
      window.removeEventListener('offline', unavailable)
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [refreshState])

  useEffect(() => {
    if (sessionError || qaError) {
      recovery.current.blocked = true
      setRecovering(true)
    }
  }, [sessionError, qaError])

  const commandsBlocked = !online || recovering || !!sessionError || !!qaError
  const runAction = useCallback(
    async (action: () => Promise<unknown>) => {
      if (pendingAction.current) {
        toast({
          message: t('control.accessibility.actionPending'),
        })
        return false
      }
      if (recovery.current.blocked || commandsBlocked || !navigator.onLine) {
        toast({
          type: 'error',
          message: t(
            navigator.onLine
              ? 'control.accessibility.recovering'
              : 'control.accessibility.offline'
          ),
        })
        return false
      }
      pendingAction.current = true
      try {
        await action()
        return true
      } catch {
        // A read that began before the command settled cannot confirm its outcome.
        ++recovery.current.attempt
        recovery.current.blocked = true
        setRecovering(true)
        void refreshState()
        toast({
          type: 'error',
          message: t('control.accessibility.actionUncertain'),
          options: { duration: 5000 },
        })
        return false
      } finally {
        pendingAction.current = false
      }
    },
    [commandsBlocked, refreshState, t]
  )

  const endedState = ended ?? derivedEnded
  if (endedState) {
    return (
      <Layout
        title={t('control.liveQuiz.ended')}
        header={
          <AppBar title={endedState.name} backHref={endedState.backHref} />
        }
      >
        <QuizEnded {...endedState} />
      </Layout>
    )
  }

  // keep the loader while checking whether a missing quiz has ended
  if ((loading && !data) || (sessionMissing && !statusData && !statusError)) {
    return (
      <Layout
        title={t('control.liveQuiz.liveQuizControl')}
        header={
          <AppBar title={t('control.liveQuiz.liveQuizControl')} backHref="/" />
        }
      >
        <Loader />
      </Layout>
    )
  }

  // a single failed poll keeps the last state on screen; only show the
  // error when there is nothing to control
  if (!data?.controlLiveQuiz) {
    return (
      <Layout
        title={t('control.liveQuiz.liveQuizControl')}
        header={
          <AppBar title={t('control.liveQuiz.liveQuizControl')} backHref="/" />
        }
      >
        <UserNotification
          message={t(
            !online
              ? 'control.accessibility.offline'
              : sessionMissing && !statusError
                ? 'control.accessibility.quizUnavailable'
                : 'control.liveQuiz.errorLoadingLiveQuiz'
          )}
          type="error"
        />
        <div className="mt-4 flex flex-wrap gap-3">
          <Button
            onClick={() => {
              void refreshState()
              if (sessionMissing) void refetchStatus().catch(() => {})
            }}
            data={{ cy: 'retry-load-live-quiz' }}
            className={{ root: 'min-h-11' }}
          >
            {t('control.accessibility.retry')}
          </Button>
          <Button
            onClick={() => void router.push(nativeRoute('/', locale))}
            data={{ cy: 'back-to-control-courses' }}
            className={{ root: 'min-h-11' }}
          >
            {t('control.accessibility.backHome')}
          </Button>
        </div>
      </Layout>
    )
  }

  const { id, name, course, isAssessmentEnabled } = data.controlLiveQuiz
  const backHref = course
    ? `/course/${encodeURIComponent(course.id)}`
    : '/course/unassigned'
  const blocks = sort(
    data.controlLiveQuiz.blocks ?? [],
    (a, b) => a.order - b.order
  )

  const header = (
    <AppBar
      title={name}
      eyebrow={
        isAssessmentEnabled ? t('control.course.assessmentBadge') : undefined
      }
      backHref={backHref}
    />
  )

  if (blocks.length === 0) {
    return (
      <Layout title={name} header={header}>
        <UserNotification
          type="warning"
          message={t('control.liveQuiz.containsNoQuestions')}
        />
      </Layout>
    )
  }

  const activeBlock = blocks.find(
    (block) => block.status === ElementBlockStatus.Active
  )
  const nextBlock = blocks.find(
    (block) => block.status === ElementBlockStatus.Scheduled
  )
  // evaluation: the running block, otherwise the most recently closed one
  const evaluationBlock =
    activeBlock ??
    findLast(blocks, (block) => block.status === ElementBlockStatus.Executed)
  // a new evaluated block starts at its first question
  const selectedIndex =
    selectedQuestion.blockId === evaluationBlock?.id
      ? selectedQuestion.index
      : 0
  const selectQuestion = (index: number) =>
    setSelectedQuestion({ blockId: evaluationBlock?.id ?? null, index })

  // one main action per state: close the running block, start the next one,
  // or end the quiz once all blocks are done
  let mainAction
  if (activeBlock) {
    mainAction = (
      <Button
        loading={deactivatingBlock}
        disabled={commandsBlocked}
        onClick={() =>
          runAction(async () => {
            const result = await deactivateLiveQuizBlock({
              variables: { quizId: id, blockId: activeBlock.id },
            })
            if (result.data?.deactivateLiveQuizBlock !== true) {
              throw new Error('running block not closed')
            }
          })
        }
        className={{ root: `${largeButtonClass} ${primaryButtonClass}` }}
        data={{ cy: 'deactivate-block' }}
      >
        <FontAwesomeIcon icon={faStop} className="h-3 w-3" />
        {t('control.liveQuiz.closeBlockN', { number: activeBlock.order + 1 })}
      </Button>
    )
  } else if (nextBlock) {
    mainAction = (
      <Button
        loading={activatingBlock}
        disabled={commandsBlocked}
        onClick={() =>
          runAction(async () => {
            const result = await activateLiveQuizBlock({
              variables: { quizId: id, blockId: nextBlock.id },
            })
            if (!result.data?.activateLiveQuizBlock) {
              throw new Error('next block not started')
            }
          })
        }
        className={{ root: `${largeButtonClass} ${primaryButtonClass}` }}
        data={{ cy: 'activate-next-block' }}
      >
        <FontAwesomeIcon icon={faPlay} className="h-3 w-3" />
        {t('control.liveQuiz.startBlockN', { number: nextBlock.order + 1 })}
      </Button>
    )
  } else {
    mainAction = (
      <Button
        disabled={commandsBlocked}
        onClick={() => setEndSheetOpen(true)}
        className={{ root: `${largeButtonClass} ${dangerButtonClass}` }}
        data={{ cy: 'end-live-quiz' }}
      >
        {t('control.liveQuiz.endQuiz')}
      </Button>
    )
  }

  return (
    <Layout title={name} header={header}>
      {commandsBlocked && (
        <div
          role="status"
          className="border-ctrl-border bg-ctrl-surface text-ctrl-ink mb-4 rounded-md border p-3"
        >
          <p>
            {t(
              online
                ? 'control.accessibility.recovering'
                : 'control.accessibility.offline'
            )}
          </p>
          {online && (
            <Button
              onClick={() => void refreshState()}
              className={{ root: 'mt-2 min-h-11' }}
              data={{ cy: 'retry-control-state' }}
            >
              {t('control.accessibility.retry')}
            </Button>
          )}
        </div>
      )}
      <BlockProgress blocks={blocks} />
      <SessionTabs
        tab={tab}
        onChange={setTab}
        pendingQuestions={pendingQuestions}
      />
      <AudienceFeedback
        quizId={id}
        data={audienceFeedbackData}
        loading={qaLoading}
        error={qaError}
        refetch={refetchQA}
        unavailable={commandsBlocked}
        runAction={runAction}
      />

      {tab === 'qa' ? (
        <div
          role="tabpanel"
          id="control-session-panel-qa"
          aria-labelledby="control-session-tab-qa"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: APG tab panels need a keyboard target when their first content is noninteractive.
          tabIndex={0}
          className="mt-4 max-w-[720px] focus-visible:outline-ctrl-accent focus-visible:outline-2"
        >
          {qa ? (
            <QAPanel
              quizId={id}
              data={qa}
              unavailable={commandsBlocked}
              runAction={runAction}
            />
          ) : (
            <Loader />
          )}
        </div>
      ) : tab === 'stats' ? (
        <div
          role="tabpanel"
          id="control-session-panel-stats"
          aria-labelledby="control-session-tab-stats"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: APG tab panels need a keyboard target when their first content is noninteractive.
          tabIndex={0}
          className="mt-4 focus-visible:outline-ctrl-accent focus-visible:outline-2"
        >
          <StatsPanel
            quizId={id}
            blocks={blocks}
            isAssessment={isAssessmentEnabled}
            questions={
              qa && (qa.isLiveQAEnabled || (qa.feedbacks?.length ?? 0) > 0)
                ? {
                    total: qa.feedbacks?.length ?? 0,
                    unanswered: (qa.feedbacks ?? []).filter(
                      (feedback) => !feedback.isResolved
                    ).length,
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="control-session-panel-control"
          aria-labelledby="control-session-tab-control"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: APG tab panels need a keyboard target when their first content is noninteractive.
          tabIndex={0}
          className="focus-visible:outline-ctrl-accent focus-visible:outline-2"
        >
          {/* bottom padding keeps content clear of the fixed action bar on phones */}
          {/* one grid item per card (no duplicated test hooks): phones stack them,
          from 720px status + evaluation sit left, action + Leinwand right */}
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 pb-[calc(5rem_+_env(safe-area-inset-bottom))] min-[720px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] min-[720px]:pb-0">
            <div className="flex min-w-0 flex-col gap-3 min-[720px]:row-span-2">
              <BlockStatusCard
                quizId={id}
                activeBlock={activeBlock}
                nextBlock={nextBlock}
                numOfBlocks={blocks.length}
                isAssessment={isAssessmentEnabled}
              />
              {evaluationBlock && (
                <LiveEvaluationCard
                  key={evaluationBlock.id}
                  quizId={id}
                  blockOrder={evaluationBlock.order}
                  live={!!activeBlock}
                  isAssessment={isAssessmentEnabled}
                  selected={selectedIndex}
                  onSelect={selectQuestion}
                />
              )}
            </div>
            {/* fixed bottom bar on phones, sticky right column from 720px */}
            <div className="border-ctrl-border control-action-bar fixed inset-x-0 bottom-0 z-10 border-t bg-ctrl-surface p-4 pb-[calc(1rem_+_env(safe-area-inset-bottom))] min-[720px]:sticky min-[720px]:top-[4.5rem] min-[720px]:z-auto min-[720px]:col-start-2 min-[720px]:row-start-1 min-[720px]:border-0 min-[720px]:bg-transparent min-[720px]:p-0">
              {mainAction}
            </div>
            {evaluationBlock && (
              <div className="min-w-0 min-[720px]:col-start-2 min-[720px]:row-start-2">
                <LeinwandCard
                  quizId={id}
                  blockOrder={evaluationBlock.order}
                  selected={selectedIndex}
                  live={!!activeBlock}
                  isAssessment={isAssessmentEnabled}
                  unavailable={commandsBlocked}
                  runAction={runAction}
                />
              </div>
            )}
          </div>
        </div>
      )}

      <ResponsiveSheet
        open={endSheetOpen}
        onClose={() => setEndSheetOpen(false)}
        title={t('control.liveQuiz.endSheetTitle')}
        dataCy="end-live-quiz-sheet"
        actions={
          <>
            <Button
              onClick={() => setEndSheetOpen(false)}
              className={{ root: `${sheetButtonClass} ${outlineButtonClass}` }}
              data={{ cy: 'cancel-end-live-quiz' }}
            >
              {t('shared.generic.cancel')}
            </Button>
            <Button
              loading={endingLiveQuiz}
              disabled={commandsBlocked}
              onClick={() =>
                runAction(async () => {
                  const result = await endLiveQuiz({ variables: { id } })
                  // a null result means the quiz was not ended (e.g. changed
                  // state meanwhile); keep the controls instead of "ended"
                  if (!result.data?.endLiveQuiz) {
                    throw new Error('live quiz not ended')
                  }
                  setEndSheetOpen(false)
                  setEnded({ name, numOfBlocks: blocks.length, backHref })
                })
              }
              className={{ root: `${sheetButtonClass} ${dangerButtonClass}` }}
              data={{ cy: 'confirm-end-live-quiz' }}
            >
              {t('control.liveQuiz.endConfirm')}
            </Button>
          </>
        }
      >
        {t('control.liveQuiz.endSheetBody')}
      </ResponsiveSheet>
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

export default RunningLiveQuiz
