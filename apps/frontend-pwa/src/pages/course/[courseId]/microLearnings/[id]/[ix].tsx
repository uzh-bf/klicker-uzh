import { useQuery } from '@apollo/client'
import {
  GetMicroLearningDocument,
  PublicationStatus,
  SelfDocument,
  StackFeedbackStatus,
  UserRole,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { parseEmbedParam } from '@klicker-uzh/shared-components/src/utils/parseEmbedParam'
import { getIndividualEscapeRoomStages } from '@lib/escapeRoomStages'
import { Progress, UserNotification } from '@uzh-bf/design-system'
import { GetStaticPropsContext } from 'next'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import Layout from '../../../../../components/Layout'
import { CourseChatDrawer } from '../../../../../components/chatbot/CourseChatDrawer'
import PreviewMessage from '../../../../../components/common/PreviewMessage'
import {
  getEscapeRoomStageRules,
  getStageOutcome,
  hasBonusStage,
  isStageCleared,
  getStackStorageId,
  useEscapeRoom,
} from '../../../../../components/hooks/useEscapeRoom'
import MicroLearningSubscriber from '../../../../../components/microLearning/MicroLearningSubscriber'
import ElementStack from '../../../../../components/practiceQuiz/ElementStack'
import { buildMicroLearningChatContext } from '../../../../../lib/chatbot/chatContext'
import EscapeRoomOverlay from '../../../../../components/practiceQuiz/EscapeRoomOverlay'

function MicrolearningInstance() {
  const t = useTranslations()
  const router = useRouter()
  const ix = parseInt(router.query.ix as string)
  const id = router.query.id as string
  const embedded = parseEmbedParam(router.query.embed)

  const { loading, data, error, subscribeToMore, refetch } = useQuery(
    GetMicroLearningDocument,
    {
      variables: { id },
      skip: !id,
    }
  )
  const { data: selfData } = useQuery(SelfDocument, {
    skip: data?.microLearning?.isOwner ?? false,
  })
  const microLearning = data?.microLearning
  const courseId = microLearning?.course?.id
  const chatContext = useMemo(
    () =>
      courseId
        ? buildMicroLearningChatContext({
            courseId,
            currentIx: Number.isFinite(ix) ? ix : undefined,
            locale: router.locale ?? 'en',
            microLearning: microLearning ?? null,
            totalSteps: microLearning?.stacks?.length ?? 0,
          })
        : null,
    [courseId, ix, microLearning, router.locale]
  )
  const nextQuery = embedded ? '?embed=true' : ''

  const previewMode = microLearning?.isOwner ?? undefined

  const isEscapeRoom = !!microLearning?.escapeRoomConfig
  const [escapeRetryNonce, setEscapeRetryNonce] = useState(0)
  // The bonus stage can be answered once after completion, while time remains
  const [bonusActive, setBonusActive] = useState(false)
  const {
    attempt,
    isStarted,
    isCompleted,
    isExpired,
    remainingSeconds,
    lockoutRemaining,
    startAttempt,
    loading: attemptLoading,
  } = useEscapeRoom({
    activity: microLearning,
    activityType: 'microLearning',
    refetch,
  })

  // Leave the bonus question once its time is up
  useEffect(() => {
    if (bonusActive && remainingSeconds === 0) setBonusActive(false)
  }, [bonusActive, remainingSeconds])

  // Escape rooms always resume at the first uncleared stack. This prevents
  // skipping ahead and also advances a stale/reloaded URL that still points to
  // an already-cleared stack. Revealed and skipped stacks count as cleared.
  useEffect(() => {
    if (isEscapeRoom && !previewMode && microLearning?.stacks) {
      const activeFirstUncleared = microLearning.stacks.findIndex(
        (stack) => !stack.isCorrect && !isStageCleared(attempt, stack.id)
      )
      if (activeFirstUncleared !== -1 && ix !== activeFirstUncleared) {
        router.replace(
          `/course/${courseId}/microLearnings/${id}/${activeFirstUncleared}${nextQuery}`
        )
      }
    }
  }, [
    isEscapeRoom,
    previewMode,
    microLearning?.stacks,
    attempt,
    ix,
    courseId,
    id,
    nextQuery,
    router,
  ])

  if (loading) {
    return (
      <Layout embedded={embedded}>
        <Loader />
      </Layout>
    )
  }

  if (!microLearning) {
    return (
      <Layout embedded={embedded}>
        <UserNotification
          type="error"
          message={t('pwa.microLearning.notFound')}
        />
      </Layout>
    )
  }

  if (error) {
    return (
      <Layout embedded={embedded}>{t('shared.generic.systemError')}</Layout>
    )
  }

  if (!courseId) {
    throw new Error('Course not found')
  }

  const escapeRoomHintPenalty =
    microLearning.escapeRoomConfig?.hintPenalty ?? 120

  const escapeTotalStacks =
    microLearning.numOfStacks ?? microLearning.stacks?.length ?? 0
  // The bonus stage is the last stack; it is not required to complete the room
  const escapeHasBonus = hasBonusStage(
    microLearning.escapeRoomConfig,
    escapeTotalStacks
  )
  const escapeStages = getIndividualEscapeRoomStages({
    stacks: microLearning.stacks,
    totalStages: escapeTotalStacks,
    hasBonus: escapeHasBonus,
    stageOutcomes: attempt?.stageOutcomes,
  })
  const escapeRequiredStacks = escapeStages.requiredCount
  const bonusStack =
    escapeHasBonus &&
    isCompleted &&
    microLearning.stacks?.length === escapeTotalStacks
      ? microLearning.stacks[escapeTotalStacks - 1]
      : undefined
  const bonusOutcome = bonusStack
    ? getStageOutcome(attempt, bonusStack.id)?.outcome
    : undefined
  const bonusAvailable =
    !!bonusStack &&
    !bonusOutcome &&
    remainingSeconds !== null &&
    remainingSeconds > 0

  const escapeRoomOverlay = isEscapeRoom && !previewMode && (
    <EscapeRoomOverlay
      isStarted={isStarted}
      isCompleted={isCompleted && !bonusActive}
      isExpired={isExpired}
      remainingSeconds={remainingSeconds}
      mode="microLearning"
      title={microLearning.displayName}
      rules={
        microLearning.escapeRoomConfig ?? {
          timeLimit: 3600,
          hintPenalty: escapeRoomHintPenalty,
        }
      }
      flush
      exit={{
        label: t('pwa.practiceQuiz.escapeRoomBackToCourse'),
        onClick: () => router.push(courseId ? `/course/${courseId}` : '/'),
      }}
      onStart={async () => {
        await startAttempt()
        await refetch()
      }}
      loading={attemptLoading}
      attempt={attempt}
      stages={escapeStages}
      introText={microLearning.escapeRoomConfig?.introText}
      bonus={
        bonusStack
          ? {
              seconds: microLearning.escapeRoomConfig?.bonusSeconds ?? 0,
              available: bonusAvailable,
              outcome: bonusOutcome,
              onStart: async () => {
                await router.push(
                  `/course/${courseId}/microLearnings/${id}/${escapeTotalStacks - 1}`
                )
                setBonusActive(true)
              },
            }
          : undefined
      }
    />
  )

  const currentStack = microLearning.stacks?.[ix]

  if (!currentStack) {
    // Escape rooms withhold their stacks until an attempt is started (or
    // after it expired) — show the intro/lockout overlay instead of failing.
    if (isEscapeRoom && !previewMode) {
      return (
        <Layout
          embedded={embedded}
          displayName={microLearning.displayName}
          course={microLearning.course ?? undefined}
        >
          <MicroLearningSubscriber
            activityId={microLearning.id}
            microLearningName={microLearning.displayName}
            subscribeToMore={subscribeToMore}
          />
          {escapeRoomOverlay}
        </Layout>
      )
    }

    throw new Error('Stack not found')
  }

  // A revealed or skipped stack counts as cleared and is never retried; the
  // bonus stack is answered once and returns to the completion card.
  const handleEscapeAdvance = async (gradedStatus?: StackFeedbackStatus) => {
    if (bonusActive && currentStack.id === bonusStack?.id) {
      await refetch()
      setBonusActive(false)
      return
    }
    if (
      gradedStatus === StackFeedbackStatus.Correct ||
      isStageCleared(attempt, currentStack.id)
    ) {
      await refetch()
      if (ix + 1 < escapeRequiredStacks) {
        await router.push(
          `/course/${courseId}/microLearnings/${id}/${ix + 1}${nextQuery}`
        )
      }
      return
    }

    localStorage.removeItem(
      `qi-${getStackStorageId(microLearning.id, attempt)}-${currentStack.id}`
    )
    setEscapeRetryNonce((nonce) => nonce + 1)
    await refetch()
  }

  return (
    <Layout
      embedded={embedded}
      displayName={microLearning.displayName}
      course={microLearning.course ?? undefined}
    >
      <MicroLearningSubscriber
        activityId={microLearning.id}
        microLearningName={microLearning.displayName}
        subscribeToMore={subscribeToMore}
      />
      {escapeRoomOverlay}
      <div className="flex-1">
        <div
          className={twMerge(
            'w-full space-y-4 md:mx-auto md:mb-4 md:max-w-6xl md:rounded md:border md:p-8 md:pt-6'
          )}
        >
          <Progress
            isMaxVisible
            formatter={(v) => v}
            value={ix + 1}
            max={
              isEscapeRoom
                ? escapeTotalStacks
                : (microLearning?.stacks?.length ?? -1) + 1
            }
          />
          {previewMode ? (
            <PreviewMessage
              activityType={t('shared.generic.microlearning')}
              name={microLearning.name}
              displayName={microLearning.displayName}
            />
          ) : null}
          <ElementStack
            embedded={embedded}
            hideBookmark
            singleSubmission={!isEscapeRoom}
            key={`${currentStack.id}-${isEscapeRoom ? escapeRetryNonce : 0}`}
            parentId={microLearning.id}
            storageId={getStackStorageId(microLearning.id, attempt)}
            courseId={microLearning.course!.id}
            stack={currentStack}
            currentStep={ix + 1}
            totalSteps={microLearning.stacks?.length ?? 0}
            handleNextElement={
              isEscapeRoom
                ? handleEscapeAdvance
                : () =>
                    router.push(
                      `/course/${courseId}/microLearnings/${id}/${ix + 1}${nextQuery}`
                    )
            }
            onAllStacksCompletion={
              isEscapeRoom
                ? handleEscapeAdvance
                : () =>
                    router.push(
                      `/course/${courseId}/microLearnings/${id}/evaluation${nextQuery}`
                    )
            }
            withParticipant={
              !!selfData?.self &&
              selfData.self.role !== UserRole.TemporaryParticipant
            }
            activityExpired={microLearning.status === PublicationStatus.Ended}
            activityExpiredMessage={t('pwa.microLearning.activityExpired')}
            previewOnly={previewMode}
            escapeRoom={
              isEscapeRoom
                ? {
                    activityType: 'microLearning',
                    hintPenalty: escapeRoomHintPenalty,
                    onStateChanged: refetch,
                    lockoutRemaining,
                    ...getEscapeRoomStageRules({
                      config: microLearning.escapeRoomConfig!,
                      attempt,
                      stageKey: currentStack.id,
                      isBonusStage: currentStack.id === bonusStack?.id,
                    }),
                  }
                : undefined
            }
          />
        </div>
      </div>
      {courseId && chatContext && (
        <CourseChatDrawer
          courseId={courseId}
          context={chatContext}
          embedded={embedded}
          enabled={selfData?.self?.role === UserRole.Participant}
        />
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

export default MicrolearningInstance
