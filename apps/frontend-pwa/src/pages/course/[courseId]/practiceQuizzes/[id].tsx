/**
 * The shared embed protocol lives in `components/practiceQuiz/embed.ts`.
 * This page only owns the browser wiring and quiz state projection.
 */
import { useQuery } from '@apollo/client'
import { faRepeat } from '@fortawesome/free-solid-svg-icons'
import {
  GetPracticeQuizForPublicationDocument,
  GetPracticeQuizLaunchDocument,
  PracticeQuizMode,
  PublicationStatus,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { parseEmbedParam } from '@klicker-uzh/shared-components/src/utils/parseEmbedParam'
import { addApolloState, initializeApollo } from '@lib/apollo'
import getParticipantToken from '@lib/getParticipantToken'
import { resolvePracticeQuizLaunch } from '@lib/practiceQuizLaunch'
import useParticipantToken from '@lib/useParticipantToken'
import { Button, UserNotification } from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import type { GetServerSidePropsContext } from 'next'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import nookies from 'nookies'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { CourseChatDrawer } from '../../../../components/chatbot/CourseChatDrawer'
import Footer from '../../../../components/common/Footer'
import Layout, {
  LAYOUT_SCROLL_CONTAINER_ID,
} from '../../../../components/Layout'
import AdaptivePracticeQuiz, {
  type AdaptivePracticeQuizProgress,
} from '../../../../components/practiceQuiz/adaptive/AdaptivePracticeQuiz'
import {
  EMBED_RESIZE_MESSAGE_TYPE,
  EMBED_RESIZE_VERSION,
  type EmbedCapabilities,
  type EmbedQuizNavigationState,
  type EmbedQuizStatePayload,
  type EmbedResizePayload,
  isAllowedQuizAdvanceMessage,
  isEmbedInitMessage,
  isValidEmbedResizePayload,
  mergeEmbedCapabilities,
  QUIZ_STATE_MESSAGE_TYPE,
  QUIZ_STATE_VERSION,
} from '../../../../components/practiceQuiz/embed'
import PracticeQuiz, {
  resetPracticeQuizLocalStorage,
} from '../../../../components/practiceQuiz/PracticeQuiz'
import {
  findFirstUnansweredStack,
  type PracticeQuizCompletionSummary,
  type PracticeQuizProgressState,
  summarizePracticeQuizCompletion,
} from '../../../../components/practiceQuiz/progress'
import { buildPracticeQuizChatContext } from '../../../../lib/chatbot/chatContext'

const EMBED_READY_MESSAGE_TYPE = 'klicker:quiz-ready'

function getEmbeddingOrigin() {
  try {
    const origin = new URL(document.referrer).origin
    return origin === 'null' ? null : origin
  } catch {
    return null
  }
}

function PracticeQuizPage({
  courseId,
  id,
  participantToken,
  cookiesAvailable,
  embedded,
  focusedEmbedRequested,
}: {
  courseId: string
  id: string
  participantToken?: string
  cookiesAvailable?: boolean
  embedded: boolean
  focusedEmbedRequested: boolean
}) {
  const t = useTranslations()
  const router = useRouter()
  const [currentIx, setCurrentIx] = useState(-1)
  const [parentOrigin, setParentOrigin] = useState<string | null>(null)
  const [embedCapabilities, setEmbedCapabilities] = useState<EmbedCapabilities>(
    {}
  )
  const [resizeHeightValid, setResizeHeightValid] = useState(false)
  const [hostAdvanceRequest, setHostAdvanceRequest] = useState(0)
  const [hostNavigationState, setHostNavigationState] =
    useState<EmbedQuizNavigationState>({
      phase: 'overview',
      canAdvance: false,
    })
  const [isCompleted, setIsCompleted] = useState(false)
  const [completionLoaded, setCompletionLoaded] = useState(false)
  const [resumeIx, setResumeIx] = useState(0)

  const hostNavigationRequested =
    focusedEmbedRequested || embedCapabilities.hostNavigation === true
  const hostNavigationActive =
    embedded &&
    embedCapabilities.hostNavigation === true &&
    parentOrigin !== null

  const handleHostNavigationStateChange = useCallback(
    (nextState: EmbedQuizNavigationState) =>
      setHostNavigationState((currentState) =>
        currentState.phase === nextState.phase &&
        currentState.canAdvance === nextState.canAdvance
          ? currentState
          : nextState
      ),
    []
  )

  const embeddedAutoResize =
    embedded &&
    embedCapabilities.resize === true &&
    typeof window !== 'undefined' &&
    'ResizeObserver' in window
  const autoResize = embeddedAutoResize && resizeHeightValid
  const [adaptiveProgress, setAdaptiveProgress] =
    useState<AdaptivePracticeQuizProgress | null>(null)

  const isParticipantTokenReady = useParticipantToken({
    participantToken,
    cookiesAvailable,
  })

  const { loading, error, data } = useQuery(
    GetPracticeQuizForPublicationDocument,
    {
      variables: { id },
      skip: !isParticipantTokenReady,
      fetchPolicy: 'cache-and-network',
      nextFetchPolicy: 'cache-first',
    }
  )

  const isAdaptive = data?.practiceQuiz?.mode === PracticeQuizMode.Adaptive
  const totalSteps = isAdaptive
    ? (data?.practiceQuiz?.adaptiveMaximumQuestions ?? 0)
    : (data?.practiceQuiz?.stacks?.length ?? 0)
  const chatContext = useMemo(
    () =>
      buildPracticeQuizChatContext({
        courseId,
        currentIx,
        locale: router.locale ?? 'en',
        practiceQuiz: data?.practiceQuiz ?? null,
        totalSteps,
      }),
    [courseId, currentIx, data?.practiceQuiz, router.locale, totalSteps]
  )

  useEffect(() => {
    if (!embedded) return

    function handleMessage(event: MessageEvent) {
      if (event.source !== window.parent) return

      if (isEmbedInitMessage(event.data)) {
        if (event.origin === 'null') return

        setEmbedCapabilities((currentCapabilities) =>
          mergeEmbedCapabilities(
            currentCapabilities,
            event.data.capabilities ?? {}
          )
        )
        setParentOrigin((currentOrigin) =>
          currentOrigin === event.origin ? currentOrigin : event.origin
        )
        return
      }

      if (
        !hostNavigationActive ||
        event.origin !== parentOrigin ||
        !isAllowedQuizAdvanceMessage(event.data, hostNavigationState) ||
        isCompleted ||
        currentIx < 0
      ) {
        return
      }

      setHostAdvanceRequest((request) => request + 1)
    }

    window.addEventListener('message', handleMessage)

    const embeddingOrigin = getEmbeddingOrigin()
    if (window.parent !== window && embeddingOrigin) {
      window.parent.postMessage(
        {
          type: EMBED_READY_MESSAGE_TYPE,
          version: QUIZ_STATE_VERSION,
        },
        embeddingOrigin
      )
    }

    return () => {
      window.removeEventListener('message', handleMessage)
    }
  }, [
    currentIx,
    embedded,
    hostNavigationActive,
    hostNavigationState,
    isCompleted,
    parentOrigin,
  ])

  useEffect(() => {
    if (!autoResize) return

    const previousHtmlOverflow = document.documentElement.style.overflow
    const previousBodyOverflow = document.body.style.overflow
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'

    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow
      document.body.style.overflow = previousBodyOverflow
    }
  }, [autoResize])

  useEffect(() => {
    if (!embeddedAutoResize || !parentOrigin) return

    const container = document.getElementById(LAYOUT_SCROLL_CONTAINER_ID)
    if (!container) return

    let animationFrame: number | null = null

    const postHeight = () => {
      if (animationFrame !== null) {
        window.cancelAnimationFrame(animationFrame)
      }

      animationFrame = window.requestAnimationFrame(() => {
        const payload: EmbedResizePayload = {
          version: EMBED_RESIZE_VERSION,
          height: Math.ceil(
            Math.max(
              container.getBoundingClientRect().height,
              container.scrollHeight
            )
          ),
        }

        if (!isValidEmbedResizePayload(payload)) {
          setResizeHeightValid(false)
          return
        }

        setResizeHeightValid(true)

        window.parent.postMessage(
          {
            type: EMBED_RESIZE_MESSAGE_TYPE,
            payload,
          },
          parentOrigin
        )
      })
    }

    const resizeObserver = new ResizeObserver(postHeight)
    resizeObserver.observe(container)
    postHeight()

    return () => {
      resizeObserver.disconnect()
      if (animationFrame !== null) {
        window.cancelAnimationFrame(animationFrame)
      }
    }
  }, [embeddedAutoResize, parentOrigin])

  useEffect(() => {
    if (!embedded || !data?.practiceQuiz || isAdaptive) return

    const stackIds = data.practiceQuiz.stacks?.map((stack) => stack.id) ?? []
    const progressState = readStoredProgressState(id)
    setIsCompleted(
      stackIds.length > 0 &&
        findFirstUnansweredStack(progressState, stackIds) === stackIds.length
    )
    setResumeIx(findFirstUnansweredStack(progressState, stackIds))
    setCompletionLoaded(true)
  }, [embedded, id, data?.practiceQuiz, isAdaptive])

  useEffect(() => {
    if (
      isAdaptive ||
      !hostNavigationRequested ||
      (!isAdaptive && !completionLoaded) ||
      isCompleted ||
      currentIx >= 0 ||
      totalSteps === 0
    ) {
      return
    }

    setHostNavigationState({ phase: 'answering', canAdvance: false })
    setCurrentIx(Math.min(resumeIx, totalSteps - 1))
  }, [
    completionLoaded,
    currentIx,
    hostNavigationRequested,
    isCompleted,
    isAdaptive,
    resumeIx,
    totalSteps,
  ])

  useEffect(() => {
    if (!isAdaptive && currentIx >= 0) {
      setIsCompleted(false)
    }
  }, [currentIx, isAdaptive])

  useEffect(() => {
    if (
      !embedded ||
      !parentOrigin ||
      loading ||
      !data?.practiceQuiz ||
      (isAdaptive ? !adaptiveProgress : !completionLoaded)
    ) {
      return
    }

    const payload =
      isAdaptive && adaptiveProgress
        ? {
            version: QUIZ_STATE_VERSION,
            ...adaptiveProgress,
          }
        : buildQuizStatePayload({
            currentIx,
            isCompleted,
            totalSteps,
            hostNavigation: hostNavigationActive,
            hostNavigationState,
          })

    window.parent.postMessage(
      {
        type: QUIZ_STATE_MESSAGE_TYPE,
        payload,
      },
      parentOrigin
    )
  }, [
    embedded,
    parentOrigin,
    loading,
    data?.practiceQuiz,
    currentIx,
    isCompleted,
    totalSteps,
    hostNavigationActive,
    hostNavigationState,
    completionLoaded,
    isAdaptive,
    adaptiveProgress,
  ])

  if (!isParticipantTokenReady || loading)
    return (
      <Layout embedded={embedded} embeddedAutoResize={autoResize}>
        <Loader />
      </Layout>
    )

  if (!data?.practiceQuiz) {
    return (
      <Layout embedded={embedded} embeddedAutoResize={autoResize}>
        <UserNotification
          type="error"
          message={t('pwa.practiceQuiz.notFound')}
        />
      </Layout>
    )
  }

  if (
    data.practiceQuiz.isAssessmentEnabled &&
    process.env.NEXT_PUBLIC_IS_ASSESSMENT !== 'true' &&
    !data.practiceQuiz.isPreview
  ) {
    return (
      <Layout>
        <UserNotification
          type="warning"
          message={t(
            'pwa.practiceQuiz.adaptive.assessmentAccess.openAssessmentApp'
          )}
        />
        <Button
          onClick={() =>
            window.location.assign(
              `${process.env.NEXT_PUBLIC_ASSESSMENT_URL}/course/${courseId}/practiceQuizzes/${id}`
            )
          }
        >
          {t('pwa.practiceQuiz.adaptive.assessmentAccess.open')}
        </Button>
      </Layout>
    )
  }
  if (error) {
    return (
      <Layout embedded={embedded} embeddedAutoResize={autoResize}>
        {t('shared.generic.systemError')}
      </Layout>
    )
  }

  // show notification with activity start date
  if (
    data.practiceQuiz.status === PublicationStatus.Scheduled &&
    !data.practiceQuiz.isPreview
  ) {
    return (
      <Layout
        embedded={embedded}
        embeddedAutoResize={autoResize}
        displayName={data.practiceQuiz.displayName}
        course={data.practiceQuiz.course ?? undefined}
      >
        <UserNotification
          type="warning"
          message={t('pwa.practiceQuiz.scheduledAvailableFrom', {
            name: data.practiceQuiz.displayName,
            date: dayjs(data.practiceQuiz.availableFrom).format(
              'DD.MM.YYYY HH:mm'
            ),
          })}
        />
      </Layout>
    )
  }

  const handleNextQuestion = () => {
    document.getElementById(LAYOUT_SCROLL_CONTAINER_ID)?.scrollTo({ top: 0 })
    setHostNavigationState({ phase: 'answering', canAdvance: false })
    setCurrentIx((ix) => ix + 1)
  }

  return (
    <Layout
      embedded={embedded}
      embeddedAutoResize={autoResize}
      displayName={data.practiceQuiz.displayName}
      course={data.practiceQuiz.course ?? undefined}
    >
      {isAdaptive ? (
        <AdaptivePracticeQuiz
          key={data.practiceQuiz.id}
          practiceQuizId={data.practiceQuiz.id}
          name={data.practiceQuiz.name}
          displayName={data.practiceQuiz.displayName}
          description={data.practiceQuiz.description}
          maximumQuestions={
            data.practiceQuiz.adaptiveMaximumQuestions ?? totalSteps
          }
          isAssessment={data.practiceQuiz.isAssessmentEnabled ?? false}
          assessmentPublicationId={data.practiceQuiz.adaptivePublicationId}
          retakeCooldownDays={data.practiceQuiz.adaptiveRetakeCooldownDays}
          previewOnly={data.practiceQuiz.isPreview ?? undefined}
          embedded={embedded}
          onProgressChange={setAdaptiveProgress}
        />
      ) : focusedEmbedRequested && isCompleted ? (
        <div className="pb-20">
          <FocusedEmbedCompletedPanel
            quizId={id}
            displayName={data.practiceQuiz.displayName}
            stackIds={data.practiceQuiz.stacks?.map((stack) => stack.id) ?? []}
          />
        </div>
      ) : (
        <PracticeQuiz
          showResetLocalStorage
          embedded={embedded}
          focusedPresentation={focusedEmbedRequested}
          hostNavigation={hostNavigationActive}
          hostNavigationRequested={hostNavigationRequested}
          hostAdvanceRequest={hostAdvanceRequest}
          onHostNavigationStateChange={handleHostNavigationStateChange}
          quiz={{
            ...data.practiceQuiz,
            course: data.practiceQuiz.course!,
          }}
          currentIx={currentIx}
          setCurrentIx={setCurrentIx}
          handleNextElement={handleNextQuestion}
          onAllStacksCompletion={
            embedded
              ? () => {
                  setIsCompleted(true)
                  setCurrentIx(-1)
                }
              : () =>
                  router.push(`/course/${courseId}/practiceQuizzes/overview`)
          }
          previewOnly={data.practiceQuiz.isPreview ?? undefined}
        />
      )}
      <CourseChatDrawer
        courseId={courseId}
        context={chatContext}
        embedded={embedded}
        enabled={Boolean(participantToken)}
      />
      {!embedded && (
        <Footer
          browserLink={`${data.practiceQuiz.isAssessmentEnabled ? process.env.NEXT_PUBLIC_ASSESSMENT_URL : process.env.NEXT_PUBLIC_PWA_URL}/course/${courseId}/practiceQuizzes/${id}`}
        />
      )}
    </Layout>
  )
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const { createSsrRequestLogging } = await import('@lib/server/logger')
  const { logFailure, requestContext } = createSsrRequestLogging(
    ctx.req.headers,
    '/course/:courseId/practiceQuizzes/:id'
  )

  try {
    if (
      typeof ctx.params?.courseId !== 'string' ||
      typeof ctx.params?.id !== 'string'
    ) {
      return {
        redirect: {
          destination: `${ctx.locale ? `/${ctx.locale}` : ''}/404`,
          statusCode: 302,
        },
      }
    }

    const apolloClient = initializeApollo(undefined, ctx, requestContext)

    const isAssessmentApp =
      process.env.NEXT_PUBLIC_IS_ASSESSMENT === 'true' ||
      process.env.ASSESSMENT_MODE === 'true'
    const localePrefix = ctx.locale ? `/${ctx.locale}` : ''
    const path = `${localePrefix}/course/${ctx.params.courseId}/practiceQuizzes/${ctx.params.id}`
    const launch = await apolloClient.query({
      query: GetPracticeQuizLaunchDocument,
      variables: { id: ctx.params.id },
    })
    const decision = resolvePracticeQuizLaunch({
      quiz: launch.data.practiceQuizLaunch,
      courseId: ctx.params.courseId,
      isAssessmentApp,
      previewRequested: ctx.query.preview === '1',
      path,
      assessmentOrigin: process.env.NEXT_PUBLIC_ASSESSMENT_URL,
      practiceOrigin: process.env.NEXT_PUBLIC_PWA_URL,
    })
    if (decision.kind === 'not-found') return { notFound: true }
    if (decision.kind === 'redirect')
      return {
        redirect: { destination: decision.destination, permanent: false },
      }
    const named = decision.named
    const embedded = !named && parseEmbedParam(ctx.query.embed)
    const focusedEmbedRequested = embedded && ctx.query.embedMode === 'focused'

    const { participantToken, cookiesAvailable } = await getParticipantToken({
      apolloClient,
      courseId: ctx.params.courseId,
      ctx,
    })

    if (participantToken) {
      return {
        props: {
          participantToken,
          cookiesAvailable,
          id: ctx.params.id,
          courseId: ctx.params.courseId,
          embedded,
          focusedEmbedRequested,
          messages: (await import(`@klicker-uzh/i18n/messages/${ctx.locale}`))
            .default,
        },
      }
    }

    // The assessment app has no anonymous practice: signed-out students would
    // only see "not available", so send them to the login and back.
    if (isAssessmentApp) {
      return {
        redirect: {
          destination: `${localePrefix}/login?redirect_to=${encodeURIComponent(
            `${localePrefix}/course/${ctx.params.courseId}/practiceQuizzes/${ctx.params.id}`
          )}`,
          permanent: false,
        },
      }
    }

    return addApolloState(apolloClient, {
      props: {
        id: ctx.params.id,
        courseId: ctx.params.courseId,
        embedded,
        focusedEmbedRequested,
        messages: (await import(`@klicker-uzh/i18n/messages/${ctx.locale}`))
          .default,
      },
    })
  } catch {
    logFailure('data_load_failed')

    // remove the lti-token, if it is defined
    try {
      nookies.destroy(ctx, 'lti-token', {
        domain: process.env.COOKIE_DOMAIN,
        path: '/',
      })
    } catch {
      logFailure('cookie_cleanup_failed')
    }

    // redirect to lti error page with redirect back to this page
    return {
      redirect: {
        destination: `${ctx.locale ? `/${ctx.locale}` : ''}/serverError?redirectTo=${encodeURIComponent(`/${ctx.locale}/course/${ctx.params?.courseId}/practiceQuizzes/${ctx.params?.id}`)}`,
        permanent: false,
      },
    }
  }
}

export default PracticeQuizPage

function buildQuizStatePayload({
  currentIx,
  isCompleted,
  totalSteps,
  hostNavigation,
  hostNavigationState,
}: {
  currentIx: number
  isCompleted: boolean
  totalSteps: number
  hostNavigation: boolean
  hostNavigationState: EmbedQuizNavigationState
}): EmbedQuizStatePayload {
  if (currentIx >= 0) {
    const payload: EmbedQuizStatePayload = {
      version: QUIZ_STATE_VERSION,
      status: 'in-progress',
      currentStep: currentIx + 1,
      totalSteps,
    }

    return hostNavigation ? { ...payload, ...hostNavigationState } : payload
  }

  if (isCompleted) {
    const payload: EmbedQuizStatePayload = {
      version: QUIZ_STATE_VERSION,
      status: 'completed',
      currentStep: totalSteps,
      totalSteps,
    }

    return hostNavigation
      ? { ...payload, phase: 'completed', canAdvance: false }
      : payload
  }

  const payload: EmbedQuizStatePayload = {
    version: QUIZ_STATE_VERSION,
    status: 'overview',
    currentStep: 0,
    totalSteps,
  }

  return hostNavigation
    ? { ...payload, phase: 'overview', canAdvance: false }
    : payload
}

function readStoredProgressState(
  quizId: string
): PracticeQuizProgressState | undefined {
  if (typeof window === 'undefined') return undefined

  try {
    const rawProgressState = window.localStorage.getItem(`pq-${quizId}`)
    return rawProgressState
      ? (JSON.parse(rawProgressState) as PracticeQuizProgressState)
      : undefined
  } catch (error) {
    console.warn(
      'Failed to read stored practice quiz progress for embed state',
      { quizId, error }
    )
    return undefined
  }
}

function FocusedEmbedCompletedPanel({
  quizId,
  displayName,
  stackIds,
}: {
  quizId: string
  displayName: string
  stackIds: Array<string | number>
}) {
  const t = useTranslations()
  const [summary] = useState<PracticeQuizCompletionSummary>(() =>
    summarizePracticeQuizCompletion(readStoredProgressState(quizId), stackIds)
  )

  return (
    <div className="flex flex-col items-center gap-3 rounded-lg bg-slate-50 px-4 py-5 text-center">
      <div
        role="status"
        className="text-sm font-medium text-slate-700"
        data-cy="focused-embed-completed"
      >
        {t.rich('pwa.practiceQuiz.solvedPracticeQuiz', {
          name: displayName,
          it: (text) => <span className="italic">{text}</span>,
        })}
      </div>

      {summary.score !== null ? (
        <div className="text-sm text-slate-600" data-cy="focused-embed-score">
          {t('pwa.practiceQuiz.totalPoints', {
            points: summary.score,
          })}
        </div>
      ) : summary.answeredCount > 0 ? (
        <div className="text-sm text-slate-600" data-cy="focused-embed-score">
          {t('pwa.practiceQuiz.answeredMinOnce', {
            answered: summary.answeredCount,
            total: stackIds.length,
          })}
        </div>
      ) : null}

      <Button
        className={{ root: 'flex h-7 flex-row text-sm' }}
        onClick={() => {
          resetPracticeQuizLocalStorage(quizId)
          window.location.reload()
        }}
        data={{ cy: 'focused-embed-retry' }}
      >
        <Button.Icon icon={faRepeat} className={{ root: 'mr-2' }} />
        <Button.Label>{t('pwa.practiceQuiz.resetAnswers')}</Button.Label>
      </Button>
    </div>
  )
}
