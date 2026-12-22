import { useMutation, useQuery } from '@apollo/client'
import { faCommentDots } from '@fortawesome/free-regular-svg-icons'
import {
  faArrowsRotate,
  faExclamationCircle,
  faQuestion,
  faRankingStar,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  ElementBlockStatus,
  ElementType,
  GetFeedbacksDocument,
  GetLiveQuizEligibilityDocument,
  GetRunningLiveQuizDocument,
  SelfDocument,
  SetLiveQuizPinDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { QUESTION_GROUPS } from '@klicker-uzh/shared-components/src/constants'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { addApolloState, initializeApollo } from '@lib/apollo'
import {
  Button,
  FormikAlphaNumericPinField,
  H1,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  toast,
} from '@uzh-bf/design-system'
import { Form, Formik } from 'formik'
import type { GetServerSidePropsContext } from 'next'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import * as Yup from 'yup'
import Layout from '../../components/Layout'
import LiveQuizEligibilityCard from '../../components/liveQuiz/LiveQuizEligibilityCard'
import {
  isNotOnList,
  needsPin,
  shouldLoadRunningQuiz,
  shouldPollPreCheck,
} from '../../lib/liveQuizPreCheck'
import LiveQuizQuestionColumn from '../../components/liveQuiz/LiveQuizQuestionColumn'
import LiveQuizSidebarColumn from '../../components/liveQuiz/LiveQuizSidebarColumn'
import LiveQuizSubscriber from '../../components/liveQuiz/LiveQuizSubscriber'

const DynamicAccountSelector = dynamic(
  () => import('../../components/liveQuiz/AccountSelector'),
  { ssr: false }
)

async function handleNewResponse({
  liveQuizId,
  instanceId,
  type,
  answer,
  correlationKey,
  submissionId,
}: {
  liveQuizId: string
  instanceId: number
  type: ElementType
  answer: any
  correlationKey?: string | null
  submissionId: string
}): // statusCode: 0 = client-side invalid input / general error; otherwise HTTP status codes 200, 208, 400, 401, 404, 500
Promise<{
  statusCode: number
  responseTimestamp?: number
  submissionId?: string
  hatchetEventId?: string
}> {
  let requestOptions: RequestInit = {
    method: 'POST',
    credentials: 'include',
  }

  if (QUESTION_GROUPS.CHOICES.includes(type)) {
    requestOptions = {
      ...requestOptions,
      body: JSON.stringify({
        correlationKey,
        instanceId,
        liveQuizId,
        submissionId,
        response: { choices: answer },
      }),
    }
  } else if (
    QUESTION_GROUPS.NUMERICAL.includes(type) ||
    QUESTION_GROUPS.FREE_TEXT.includes(type)
  ) {
    requestOptions = {
      ...requestOptions,
      body: JSON.stringify({
        correlationKey,
        instanceId,
        liveQuizId,
        submissionId,
        response: { value: answer },
      }),
    }
  } else if (type === ElementType.Selection) {
    requestOptions = {
      ...requestOptions,
      body: JSON.stringify({
        correlationKey,
        instanceId,
        liveQuizId,
        submissionId,
        response: { selection: answer },
      }),
    }
  } else if (type === ElementType.CaseStudy) {
    requestOptions = {
      ...requestOptions,
      body: JSON.stringify({
        correlationKey,
        instanceId,
        liveQuizId,
        submissionId,
        response: { assessment: answer },
      }),
    }
  } else if (type === ElementType.Content) {
    requestOptions = {
      ...requestOptions,
      body: JSON.stringify({
        correlationKey,
        instanceId,
        liveQuizId,
        submissionId,
        response: { viewed: true },
      }),
    }
  } else {
    return { statusCode: 1 }
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(
        process.env.NEXT_PUBLIC_ADD_RESPONSE_URL as string,
        requestOptions
      )
      let body: Record<string, unknown> = {}
      try {
        body = await response.json()
      } catch {
        // Not every response is required to carry JSON.
      }
      if (response.status === 503 && attempt === 0) continue
      // An accepted assessment submission must echo its receipt; a 208
      // "already recorded" reply carries no Hatchet event.
      if (
        correlationKey &&
        response.status === 200 &&
        (body.submissionId !== submissionId ||
          typeof body.hatchetEventId !== 'string')
      ) {
        return { statusCode: 1 }
      }
      return {
        statusCode: response.status,
        responseTimestamp:
          typeof body.responseTimestamp === 'number'
            ? body.responseTimestamp
            : undefined,
        submissionId:
          typeof body.submissionId === 'string' ? body.submissionId : undefined,
        hatchetEventId:
          typeof body.hatchetEventId === 'string'
            ? body.hatchetEventId
            : undefined,
      }
    } catch {
      if (attempt === 0) continue
    }
  }
  return { statusCode: 1 }
}

function Index({ id }: { id: string }) {
  const t = useTranslations()
  const router = useRouter()
  const [selectedBlock, setSelectedBlock] = useState<number | null>(null)
  const [activeView, setActiveView] = useState<
    'questions' | 'feedbacks' | 'leaderboard'
  >('questions')
  const [rightTab, setRightTab] = useState<'feedbacks' | 'leaderboard'>(
    'feedbacks'
  )
  const [isDesktop, setIsDesktop] = useState<boolean>(false)

  const [setLiveQuizPin] = useMutation(SetLiveQuizPinDocument)
  const { data, loading, error, subscribeToMore, refetch } = useQuery(
    GetRunningLiveQuizDocument,
    { variables: { id } }
  )
  const { data: selfData } = useQuery(SelfDocument, {
    variables: { liveQuizId: id },
  })
  // pre-check of an assessment quiz that is not running (or that the
  // participant may not join): only read when the quiz itself is unavailable
  // a network failure counts as an error too, so it never triggers a reload
  const errorMessages = error
    ? error.graphQLErrors?.length
      ? error.graphQLErrors.map((e) => e.message)
      : [error.message]
    : []
  const {
    data: eligibilityData,
    startPolling,
    stopPolling,
  } = useQuery(GetLiveQuizEligibilityDocument, {
    variables: { id },
    skip: loading || !!data?.studentLiveQuiz || needsPin(errorMessages),
  })
  const eligibility = eligibilityData?.liveQuizEligibility

  // only a shown pre-check keeps checking, so it notices the quiz start and
  // a corrected list
  const keepPolling =
    !!eligibility && shouldPollPreCheck(eligibility.quizStatus)
  useEffect(() => {
    if (!keepPolling) return
    startPolling(30_000)
    return () => stopPolling()
  }, [keepPolling, startPolling, stopPolling])

  // the quiz started, or the participant was added while it runs: load it
  const loadRunningQuiz = shouldLoadRunningQuiz({
    status: eligibility?.status,
    quizStatus: eligibility?.quizStatus,
    errorMessages,
  })
  useEffect(() => {
    if (loadRunningQuiz) router.reload()
  }, [loadRunningQuiz, router])

  // if a block is active when the page is loaded or a new block is activated, switch to the corresponding block
  useEffect(() => {
    if (data?.studentLiveQuiz?.activeBlock) {
      const activeBlockIndex = data.studentLiveQuiz.blocks?.findIndex(
        (b) => b.id === data.studentLiveQuiz?.activeBlock?.id
      )

      if (activeBlockIndex !== -1 && typeof activeBlockIndex === 'number') {
        setSelectedBlock(activeBlockIndex)
      }
    } else if (selectedBlock === null || selectedBlock === -1) {
      const lastCompletedBlockIndex =
        data?.studentLiveQuiz?.blocks?.findLastIndex(
          (b) => b.status === ElementBlockStatus.Executed
        )

      if (
        lastCompletedBlockIndex !== -1 &&
        typeof lastCompletedBlockIndex === 'number'
      ) {
        setSelectedBlock(lastCompletedBlockIndex)
      } else {
        setSelectedBlock(-1)
      }
    }
  }, [data])

  // keep right-side tab valid when availability changes, without overriding user choice
  useEffect(() => {
    const feedbackAvailable =
      data?.studentLiveQuiz?.isLiveQAEnabled ||
      data?.studentLiveQuiz?.isConfusionFeedbackEnabled
    const leaderboardAvailable =
      !!selfData?.self && !!data?.studentLiveQuiz?.isGamificationEnabled
    if (
      rightTab === 'feedbacks' &&
      !feedbackAvailable &&
      leaderboardAvailable
    ) {
      setRightTab('leaderboard')
    } else if (
      rightTab === 'leaderboard' &&
      !leaderboardAvailable &&
      feedbackAvailable
    ) {
      setRightTab('feedbacks')
    }
  }, [
    data?.studentLiveQuiz?.isLiveQAEnabled,
    data?.studentLiveQuiz?.isConfusionFeedbackEnabled,
    data?.studentLiveQuiz?.isGamificationEnabled,
    selfData?.self,
    rightTab,
  ])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    const mediaQuery = window.matchMedia('(min-width: 768px)')
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches)
    }

    setIsDesktop(mediaQuery.matches)

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange)
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleChange)
    }

    return () => {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleChange)
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(handleChange)
      }
    }
  }, [])

  // if the live quiz was loaded correctly, but does not contain any blocks, directly switch to the feedback view
  useEffect(() => {
    if (
      data?.studentLiveQuiz?.id &&
      (!data?.studentLiveQuiz?.blocks ||
        data?.studentLiveQuiz?.blocks.length === 0)
    ) {
      setActiveView('feedbacks')
    }
  }, [data?.studentLiveQuiz])

  if (loading) {
    return (
      <Layout>
        <Loader />
      </Layout>
    )
  }

  // pin error handling
  const isPinMissing =
    error?.graphQLErrors?.some(
      (e) =>
        e.message === 'LIVE_QUIZ_PIN_MISSING' ||
        e.message === 'LIVE_QUIZ_PIN_MISSING_ASSESSMENT'
    ) ||
    error?.message === 'LIVE_QUIZ_PIN_MISSING' ||
    error?.message === 'LIVE_QUIZ_PIN_MISSING_ASSESSMENT'
  const isPinInvalid =
    error?.graphQLErrors?.some((e) => e.message === 'LIVE_QUIZ_PIN_INVALID') ||
    error?.message === 'LIVE_QUIZ_PIN_INVALID'

  if (isPinMissing || isPinInvalid) {
    return (
      <Layout>
        <div className="mx-auto flex h-full w-full max-w-md flex-col items-center justify-center gap-4 py-8 text-center">
          <H1>{t('pwa.liveQuiz.enterPinTitle')}</H1>
          <p className="text-gray-600">{t('pwa.liveQuiz.pinRequired')}</p>
          <Formik
            enableReinitialize
            validateOnMount
            initialValues={{
              pin:
                typeof router.query.pin === 'string'
                  ? (router.query.pin as string)
                  : '',
            }}
            validationSchema={Yup.object({
              pin: Yup.string()
                .length(6, t('pwa.liveQuiz.pinRequired'))
                .required(t('pwa.liveQuiz.pinRequired')),
            })}
            onSubmit={async (values, { setSubmitting }) => {
              try {
                await setLiveQuizPin({
                  variables: { liveQuizId: id, pin: values.pin },
                })
                await refetch()
              } catch (e: any) {
                // show toast on invalid pin
                const msg = t('pwa.liveQuiz.invalidPin')
                toast({ type: 'error', message: msg })
              } finally {
                setSubmitting(false)
              }
            }}
          >
            {({ handleSubmit, isSubmitting, isValid }) => (
              <Form
                onSubmit={handleSubmit}
                className="flex w-max flex-col items-end gap-4"
              >
                <FormikAlphaNumericPinField
                  name="pin"
                  uppercaseOnly
                  label={t('pwa.liveQuiz.enterPinLabel')}
                  length={6}
                  data={{ cy: 'live-quiz-pin-input' }}
                />
                <Button
                  primary
                  type="submit"
                  disabled={isSubmitting || !isValid}
                  className={{ root: 'w-full' }}
                  data={{ cy: 'live-quiz-submit-pin' }}
                >
                  <Button.Label>{t('pwa.liveQuiz.submitPin')}</Button.Label>
                </Button>
              </Form>
            )}
          </Formik>
        </div>
      </Layout>
    )
  }

  if (!data?.studentLiveQuiz && eligibility) {
    return (
      <Layout>
        <LiveQuizEligibilityCard eligibility={eligibility} />
      </Layout>
    )
  }

  if (!data?.studentLiveQuiz) {
    return (
      <Layout>
        <div className="flex h-full flex-col items-center justify-center text-center">
          <div className="flex flex-row items-center gap-4 text-red-600">
            <FontAwesomeIcon icon={faExclamationCircle} size="3x" />
            <H1 className={{ root: 'mb-0' }}>
              {t('pwa.liveQuiz.noQuizTitle')}
            </H1>
          </div>
          <p className="my-4 max-w-96 text-gray-600">
            {isNotOnList(errorMessages)
              ? t('pwa.assessment.missingAssessmentCourseParticipation')
              : t('pwa.liveQuiz.noQuizDescription')}
          </p>
          <Button onClick={() => router.reload()} className={{ root: 'h-8' }}>
            <Button.Icon icon={faArrowsRotate} />
            <Button.Label>{t('pwa.liveQuiz.refreshPage')}</Button.Label>
          </Button>
        </div>
      </Layout>
    )
  }

  const {
    activeBlock,
    blocks,
    displayName,
    description,
    beforeFirstBlock,
    isLiveQAEnabled,
    isConfusionFeedbackEnabled,
    isGamificationEnabled,
    isAssessmentEnabled,
    isSecretVote,
    isPartOfGamifiedCourse,
    course,
  } = data.studentLiveQuiz

  const feedbackAvailable = isLiveQAEnabled || isConfusionFeedbackEnabled
  const leaderboardAvailable = !!selfData?.self && !!isGamificationEnabled
  const hasQuestionPanel = !!(blocks && blocks.length > 0)
  const hasSidebarPanel = feedbackAvailable || leaderboardAvailable

  const mobileMenuItems: {
    value: string
    label: string
    icon: React.ReactElement
    unseenItems?: number
    showBadge?: boolean
    data?: { cy?: string; test?: string }
  }[] = [
    ...(!blocks || blocks.length === 0
      ? []
      : [
          {
            value: 'questions',
            label: t('shared.generic.questions'),
            icon: <FontAwesomeIcon icon={faQuestion} size="lg" />,
            unseenItems: activeBlock?.elements?.length,
            data: { cy: 'mobile-menu-questions' },
          },
        ]),
    ...(isLiveQAEnabled || isConfusionFeedbackEnabled
      ? [
          {
            value: 'feedbacks',
            label: t('shared.generic.feedbacks'),
            icon: <FontAwesomeIcon icon={faCommentDots} size="lg" />,
            data: { cy: 'mobile-menu-feedbacks' },
          },
        ]
      : []),
    ...(selfData?.self && isGamificationEnabled
      ? [
          {
            value: 'leaderboard',
            label: t('shared.generic.leaderboard'),
            icon: <FontAwesomeIcon icon={faRankingStar} size="lg" />,
            data: { cy: 'mobile-menu-leaderboard' },
          },
        ]
      : []),
  ]

  const renderQuestionColumn = (extraClassName?: string) => {
    if (!hasQuestionPanel) {
      return null
    }

    return (
      <LiveQuizQuestionColumn
        quizId={id}
        blocks={blocks}
        activeBlock={activeBlock}
        beforeFirstBlock={beforeFirstBlock}
        displayName={displayName}
        description={description}
        selectedBlock={selectedBlock}
        onSelectBlock={setSelectedBlock}
        isGamificationEnabled={isGamificationEnabled}
        isSecretVote={isSecretVote}
        handleNewResponse={handleNewResponse}
        className={extraClassName}
      />
    )
  }

  const renderSidebarColumn = (
    extraClassName?: string,
    { standalone }: { standalone?: boolean } = {}
  ) => {
    if (!hasSidebarPanel) {
      return null
    }

    return (
      <LiveQuizSidebarColumn
        quizId={id}
        courseId={course?.id}
        activeView={activeView}
        feedbackAvailable={feedbackAvailable}
        leaderboardAvailable={leaderboardAvailable}
        isLiveQAEnabled={isLiveQAEnabled}
        isConfusionFeedbackEnabled={isConfusionFeedbackEnabled}
        isGamificationEnabled={isGamificationEnabled}
        hasParticipant={!!selfData?.self}
        rightTab={rightTab}
        onRightTabChange={setRightTab}
        beforeFirstBlock={beforeFirstBlock}
        isPartOfGamifiedCourse={isPartOfGamifiedCourse}
        isAssessmentEnabled={isAssessmentEnabled}
        isStandalone={standalone}
        className={extraClassName}
      />
    )
  }

  return (
    <Layout
      displayName={displayName}
      course={course ?? { name: 'KlickerUZH' }}
      mobileMenuItems={mobileMenuItems}
      setActiveMobilePage={setActiveView}
      liveQuizId={id}
      className={{ body: 'p-0 px-4 pb-4' }}
    >
      <LiveQuizSubscriber
        id={id}
        isAssessmentEnabled={isAssessmentEnabled}
        refetch={refetch}
        subscribeToMore={subscribeToMore}
      />
      <DynamicAccountSelector
        isGamificationEnabled={isGamificationEnabled}
        quizId={id}
      />

      <div className="md:mx-auto md:w-full md:max-w-[88rem] md:pt-5">
        {isDesktop ? (
          hasQuestionPanel && hasSidebarPanel ? (
            <ResizablePanelGroup
              direction="horizontal"
              autoSaveId={`live-quiz-${id}-panels`}
              className="flex h-full w-full"
            >
              <ResizablePanel
                defaultSize={60}
                minSize={45}
                className="h-full min-w-0 pr-5"
              >
                {renderQuestionColumn()}
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel
                defaultSize={40}
                minSize={25}
                className="h-full min-w-0 pl-5"
              >
                {renderSidebarColumn()}
              </ResizablePanel>
            </ResizablePanelGroup>
          ) : hasQuestionPanel ? (
            renderQuestionColumn()
          ) : hasSidebarPanel ? (
            renderSidebarColumn('md:w-1/2', { standalone: true })
          ) : null
        ) : (
          <>
            {activeView === 'questions' ? renderQuestionColumn() : null}
            {activeView !== 'questions' ? renderSidebarColumn() : null}
          </>
        )}
      </div>
    </Layout>
  )
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  if (typeof ctx.params?.id !== 'string') {
    return {
      redirect: {
        destination: `${ctx.locale ? `/${ctx.locale}` : ''}/404`,
        statusCode: 302,
      },
    }
  }

  const apolloClient = initializeApollo()

  let liveQuiz = null
  let pinRequired = false
  try {
    liveQuiz = await apolloClient.query({
      query: GetRunningLiveQuizDocument,
      variables: { id: ctx.query?.id as string },
      context: {
        headers: {
          authorization: ctx.req.cookies?.[
            'next-auth.participant-session-token'
          ]
            ? `Bearer ${ctx.req.cookies?.['next-auth.participant-session-token'] ?? ''}`
            : undefined,
        },
      },
    })
  } catch (e: any) {
    pinRequired = needsPin(
      e.graphQLErrors?.map((err: any) => err.message as string) ?? []
    )

    // if the user is requesting an assessment quiz from the PWA domain, redirect them to the assessment domain
    if (
      e.graphQLErrors?.some(
        (err: any) => err.message === 'LIVE_QUIZ_PIN_MISSING_ASSESSMENT'
      ) &&
      ctx.req.headers.host &&
      !process.env.APP_ORIGIN_ASSESSMENT_PWA!.includes(ctx.req.headers.host)
    ) {
      return {
        redirect: {
          destination: `${
            process.env.APP_ORIGIN_ASSESSMENT_PWA ?? ''
          }${ctx.locale ? `/${ctx.locale}` : ''}/session/${ctx.params?.id as string}`,
          permanent: false,
        },
      }
    }

    // if the user is requesting a standard PWA quiz with PIN protection from the assessment domain, redirect them to the PWA domain
    if (
      e.graphQLErrors?.some(
        (err: any) => err.message === 'LIVE_QUIZ_PIN_MISSING'
      ) &&
      ctx.req.headers.host &&
      !process.env.APP_ORIGIN_PWA!.includes(ctx.req.headers.host)
    ) {
      return {
        redirect: {
          destination: `${
            process.env.APP_ORIGIN_PWA ?? ''
          }${ctx.locale ? `/${ctx.locale}` : ''}/session/${ctx.params?.id as string}`,
          permanent: false,
        },
      }
    }

    // if the user is requesting access to an assessment live quiz and is not authenticated, redirect to the assessment login
    if (
      e.graphQLErrors?.some(
        (err: any) => err.message === 'UNAUTHORIZED_ASSESSMENT'
      )
    ) {
      return {
        redirect: {
          destination: `${
            process.env.APP_ORIGIN_ASSESSMENT_PWA ?? ''
          }${ctx.locale ? `/${ctx.locale}` : ''}/login?redirect_to=${encodeURIComponent(
            ctx.req.url && ctx.req.url.startsWith('/')
              ? ctx.req.url
              : `/session/${ctx.params?.id as string}`
          )}`,
          permanent: false,
        },
      }
    }

    // a participant who is not on the list sees the pre-check card, which
    // names the addresses that were compared with the list
    // ignore all other errors that might be thrown -> they will be handled in the component
  }

  // an assessment quiz that is not running, or that the participant may not
  // join, answers with the pre-check instead
  if (!liveQuiz?.data.studentLiveQuiz && !pinRequired) {
    try {
      const eligibility = await apolloClient.query({
        query: GetLiveQuizEligibilityDocument,
        variables: { id: ctx.params.id },
        context: {
          headers: {
            authorization: ctx.req.cookies?.[
              'next-auth.participant-session-token'
            ]
              ? `Bearer ${ctx.req.cookies?.['next-auth.participant-session-token'] ?? ''}`
              : undefined,
          },
        },
      })
      if (
        eligibility.data.liveQuizEligibility &&
        ctx.req.headers.host &&
        !process.env.APP_ORIGIN_ASSESSMENT_PWA!.includes(ctx.req.headers.host)
      ) {
        return {
          redirect: {
            destination: `${
              process.env.APP_ORIGIN_ASSESSMENT_PWA ?? ''
            }${ctx.locale ? `/${ctx.locale}` : ''}/session/${ctx.params.id}`,
            permanent: false,
          },
        }
      }
    } catch (e: any) {
      if (
        e.graphQLErrors?.some(
          (err: any) => err.message === 'UNAUTHORIZED_ASSESSMENT'
        )
      ) {
        return {
          redirect: {
            destination: `${
              process.env.APP_ORIGIN_ASSESSMENT_PWA ?? ''
            }${ctx.locale ? `/${ctx.locale}` : ''}/login?redirect_to=${encodeURIComponent(
              ctx.req.url && ctx.req.url.startsWith('/')
                ? ctx.req.url
                : `/session/${ctx.params.id}`
            )}`,
            permanent: false,
          },
        }
      }
    }
  }

  // if the fetch was successful, redirect based on the assessment boolean
  // -> if student entered valid PIN for an assessment quiz and then visits quiz through PWA domain (or vice-versa)
  if (liveQuiz?.data.studentLiveQuiz) {
    if (
      liveQuiz.data.studentLiveQuiz.isAssessmentEnabled &&
      ctx.req.headers.host &&
      !process.env.APP_ORIGIN_ASSESSMENT_PWA!.includes(ctx.req.headers.host)
    ) {
      return {
        redirect: {
          destination: `${
            process.env.APP_ORIGIN_ASSESSMENT_PWA ?? ''
          }${ctx.locale ? `/${ctx.locale}` : ''}/session/${ctx.params?.id as string}`,
          permanent: false,
        },
      }
    }

    if (
      !liveQuiz.data.studentLiveQuiz.isAssessmentEnabled &&
      ctx.req.headers.host &&
      !process.env.APP_ORIGIN_PWA!.includes(ctx.req.headers.host)
    ) {
      return {
        redirect: {
          destination: `${
            process.env.APP_ORIGIN_PWA ?? ''
          }${ctx.locale ? `/${ctx.locale}` : ''}/session/${ctx.params?.id as string}`,
          permanent: false,
        },
      }
    }
  }

  await apolloClient.query({
    query: GetFeedbacksDocument,
    variables: {
      quizId: ctx.query?.id as string,
      skip: !ctx.query?.id,
    },
  })

  return addApolloState(apolloClient, {
    props: {
      id: ctx.params.id,
      messages: (await import(`@klicker-uzh/i18n/messages/${ctx.locale}`))
        .default,
    },
  })
}

export default Index
