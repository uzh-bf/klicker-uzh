import { useApolloClient, useMutation, useQuery } from '@apollo/client'
import {
  GetResponseExampleBaselineDocument,
  type ResponseExampleDataFragment,
  StartResponseExampleBaselineDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { Markdown } from '@klicker-uzh/markdown'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { citationTargetIdFor } from '@klicker-uzh/util/citations'
import { Badge, Button, UserNotification } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

type EvidenceReference = {
  citationIndex: number
  sourceId: string
  chunkId: string
  contentHash: string
  citationAnchor: string
}

type Assessment = { status: 'PASS' | 'NEEDS_ATTENTION'; explanation: string }
type PendingStart = { requestId: string; previousTestId: string | null }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseEvidence(value: unknown): EvidenceReference[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!isRecord(item)) return []
    const { citationIndex, sourceId, chunkId, contentHash, citationAnchor } =
      item
    if (
      typeof citationIndex !== 'number' ||
      !Number.isInteger(citationIndex) ||
      citationIndex < 1 ||
      typeof sourceId !== 'string' ||
      typeof chunkId !== 'string' ||
      typeof contentHash !== 'string' ||
      typeof citationAnchor !== 'string'
    ) {
      return []
    }
    return [{ citationIndex, sourceId, chunkId, contentHash, citationAnchor }]
  })
}

function parseAssessment(value: unknown): Assessment | null {
  if (
    !isRecord(value) ||
    (value.status !== 'PASS' && value.status !== 'NEEDS_ATTENTION') ||
    typeof value.explanation !== 'string' ||
    value.explanation.trim().length === 0
  ) {
    return null
  }
  return { status: value.status, explanation: value.explanation }
}

function AnswerPanel({
  title,
  answer,
  evidence,
  scope,
  testId,
}: Readonly<{
  title: string
  answer: string | null
  evidence: unknown
  scope: string
  testId: string
}>) {
  const t = useTranslations()
  const references = parseEvidence(evidence)

  return (
    <section
      className="min-w-0 rounded-md border border-gray-200 bg-white p-3"
      data-cy={testId}
    >
      <h5 className="text-sm font-medium text-gray-800">{title}</h5>
      {answer ? (
        <div className="prose prose-sm mt-2 max-w-none break-words text-gray-700">
          <Markdown
            className={{ root: 'leading-6' }}
            content={answer}
            citationLinkScope={scope}
            withCitationLinks
          />
        </div>
      ) : (
        <p className="mt-2 text-sm text-gray-500">
          {t('manage.resources.responseExampleBaselineAnswerUnavailable')}
        </p>
      )}
      <div className="mt-3 border-t pt-3">
        <h6 className="text-xs font-medium text-gray-700">
          {t('manage.resources.responseExampleBaselineSources')}
        </h6>
        {references.length === 0 ? (
          <p className="mt-1 text-xs text-gray-500">
            {t('manage.resources.responseExampleBaselineNoSources')}
          </p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm text-gray-700">
            {references.map((reference) => (
              <li
                key={reference.citationIndex}
                id={citationTargetIdFor(reference.citationIndex, scope)}
                className="flex min-w-0 items-start gap-2 rounded bg-gray-50 p-2"
              >
                <span
                  aria-hidden="true"
                  className="inline-flex size-5 shrink-0 items-center justify-center rounded bg-blue-50 font-mono text-xs font-semibold text-blue-700"
                >
                  {reference.citationIndex}
                </span>
                <span className="min-w-0 break-words">
                  {reference.citationAnchor}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function startErrorCode(error: unknown) {
  return (
    error as {
      graphQLErrors?: Array<{ extensions?: { code?: string } }>
    }
  ).graphQLErrors?.[0]?.extensions?.code
}

function BaselinePanel({
  chatbotId,
  exampleId,
  exampleUpdatedAt,
  canStart,
}: Readonly<{
  chatbotId: string
  exampleId: string
  exampleUpdatedAt: ResponseExampleDataFragment['updatedAt']
  canStart: boolean
}>) {
  const t = useTranslations()
  const client = useApolloClient()
  const variables = { chatbotId, exampleId }
  const storageKey = `response-example-test:${chatbotId}:${exampleId}`
  const [pendingStart, setPendingStart] = useState<PendingStart | null>()
  const [actionError, setActionError] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const startingRef = useRef(false)
  const previousUpdatedAt = useRef(exampleUpdatedAt)
  const { data, previousData, loading, error, refetch } = useQuery(
    GetResponseExampleBaselineDocument,
    {
      variables,
      fetchPolicy: 'network-only',
      notifyOnNetworkStatusChange: true,
    }
  )
  const [startBaseline, { loading: starting }] = useMutation(
    StartResponseExampleBaselineDocument
  )
  const test = data
    ? data.getResponseExampleBaseline
    : (previousData?.getResponseExampleBaseline ?? null)
  const active = test?.status === 'QUEUED' || test?.status === 'RUNNING'
  const awaitingAssessment =
    test?.status === 'COMPLETED' &&
    ['PENDING', 'SENDING', 'SUBMITTED'].includes(test.assessmentStatus)

  // Keep an uncertain start tied to the same request after a panel close or
  // reload. Checking its status never dispatches another chatbot turn.
  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(storageKey)
      const value: unknown = stored ? JSON.parse(stored) : null
      setPendingStart(
        isRecord(value) &&
          typeof value.requestId === 'string' &&
          (typeof value.previousTestId === 'string' ||
            value.previousTestId === null)
          ? {
              requestId: value.requestId,
              previousTestId: value.previousTestId,
            }
          : null
      )
    } catch {
      setPendingStart(null)
    }
  }, [storageKey])

  useEffect(() => {
    if (!pendingStart || test?.id !== pendingStart.requestId) return
    try {
      sessionStorage.removeItem(storageKey)
    } catch {
      // The in-memory state still prevents a second start in this panel.
    }
    setPendingStart(null)
    setActionError(null)
  }, [pendingStart, storageKey, test?.id])

  useEffect(() => {
    if (previousUpdatedAt.current === exampleUpdatedAt) return
    previousUpdatedAt.current = exampleUpdatedAt
    void refetch().catch(() => undefined)
  }, [exampleUpdatedAt, refetch])

  useEffect(() => {
    if (!autoRefresh || (!active && !awaitingAssessment && !pendingStart))
      return
    const interval = window.setInterval(() => {
      void refetch().catch(() => undefined)
    }, 5_000)
    const timeout = window.setTimeout(() => setAutoRefresh(false), 120_000)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(timeout)
    }
  }, [active, autoRefresh, awaitingAssessment, pendingStart, refetch])

  const clearPending = () => {
    try {
      sessionStorage.removeItem(storageKey)
    } catch {
      // A storage failure does not change the result held in memory.
    }
    setPendingStart(null)
  }

  const runTest = async () => {
    if (startingRef.current || loading) return
    // Retrying an unresolved start keeps its identity, because neither a failed
    // read nor a changed example tells us whether the first request arrived. A
    // new start still requires a healthy panel and an eligible example.
    if (!pendingStart && (error || active || !canStart)) return
    const request = pendingStart ?? {
      requestId: crypto.randomUUID(),
      previousTestId: test?.id ?? null,
    }
    startingRef.current = true
    setActionError(null)
    setAutoRefresh(true)
    if (!pendingStart) {
      setPendingStart(request)
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(request))
      } catch {
        // Keep the identity in memory when session storage is unavailable.
      }
    }

    try {
      const result = await startBaseline({
        variables: { ...variables, ...request },
      })
      const started = result.data?.startResponseExampleBaseline
      if (!started || started.id !== request.requestId) {
        setActionError('uncertain')
        return
      }
      client.writeQuery({
        query: GetResponseExampleBaselineDocument,
        variables,
        data: { getResponseExampleBaseline: started },
      })
      clearPending()
    } catch (error) {
      const code = startErrorCode(error)
      if (
        code &&
        [
          'BASELINE_INVALID_REQUEST',
          'BASELINE_UNAVAILABLE',
          'BASELINE_MODEL_UNAVAILABLE',
          'BASELINE_NO_ELIGIBLE_EXAMPLE',
          'BASELINE_BUDGET_EXHAUSTED',
          'BASELINE_REQUEST_REPLACED',
          'FORBIDDEN',
        ].includes(code)
      ) {
        clearPending()
        setActionError(code)
        if (code === 'BASELINE_REQUEST_REPLACED')
          void refetch().catch(() => undefined)
      } else {
        setActionError('uncertain')
      }
    } finally {
      startingRef.current = false
    }
  }

  const missingCitations = test?.errorCode === 'BASELINE_TARGET_UNASSESSED'
  const assessment =
    test?.status === 'COMPLETED' &&
    test.assessmentStatus === 'COMPLETE' &&
    !missingCitations &&
    test.actualAnswer?.trim()
      ? parseAssessment(test.assessment)
      : null
  const assessmentKey = missingCitations
    ? 'manage.resources.responseExampleBaselineMissingCitations'
    : assessment
      ? assessment.status === 'PASS'
        ? 'manage.resources.responseExampleBaselinePass'
        : 'manage.resources.responseExampleBaselineNeedsAttention'
      : awaitingAssessment
        ? 'manage.resources.responseExampleBaselineAssessmentPending'
        : test?.assessmentStatus === 'UNAVAILABLE'
          ? 'manage.resources.responseExampleBaselineAssessmentUnavailable'
          : 'manage.resources.responseExampleBaselineNotAssessed'

  return (
    <section
      className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-4"
      data-cy="response-example-baseline"
      data-test-status={test?.status ?? 'NONE'}
      data-assessment-status={test?.assessmentStatus ?? 'NONE'}
      data-verdict={assessment?.status ?? 'NONE'}
      data-test-stale={test?.stale ? 'true' : 'false'}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-700">
            {t('manage.resources.responseExampleBaselineDescription')}
          </p>
          <p className="mt-1 text-xs text-gray-600">
            {t('manage.resources.responseExampleBaselineAllowance')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={loading || starting}
            onClick={() => void refetch().catch(() => undefined)}
            data={{ cy: 'response-example-baseline-refresh' }}
          >
            <Button.Label>
              {t('manage.resources.responseExampleBaselineRefresh')}
            </Button.Label>
          </Button>
          <Button
            primary
            disabled={
              loading ||
              starting ||
              (!pendingStart &&
                (!canStart || Boolean(error) || Boolean(active)))
            }
            loading={starting}
            onClick={() => void runTest()}
            data={{ cy: 'response-example-baseline-start' }}
          >
            <Button.Label>
              {pendingStart
                ? t('manage.resources.responseExampleBaselineRetry')
                : test
                  ? t('manage.resources.responseExampleBaselineRunAgain')
                  : t('manage.resources.responseExampleBaselineRun')}
            </Button.Label>
          </Button>
        </div>
      </div>

      {!canStart && (
        <p className="mt-3 text-sm text-yellow-800">
          {t('manage.resources.responseExampleBaselineIneligible')}
        </p>
      )}
      {loading && !test && (
        <div className="mt-3" role="status">
          <Loader />
          <span className="sr-only">
            {t('manage.resources.responseExampleBaselineLoading')}
          </span>
        </div>
      )}
      {error && (
        <UserNotification
          className={{ root: 'mt-3' }}
          type="error"
          message={t(
            test
              ? 'manage.resources.responseExampleBaselineRefreshError'
              : 'manage.resources.responseExampleBaselineLoadError'
          )}
        />
      )}
      {actionError && actionError !== 'uncertain' && (
        <div role="alert" data-cy="response-example-baseline-action-error">
          <UserNotification
            className={{ root: 'mt-3' }}
            type="error"
            message={t(
              actionError === 'BASELINE_BUDGET_EXHAUSTED'
                ? 'manage.resources.responseExampleBaselineBudgetError'
                : 'manage.resources.responseExampleBaselineActionError'
            )}
          />
        </div>
      )}
      {pendingStart && !starting && (
        <div role="status" data-cy="response-example-baseline-uncertain">
          <UserNotification
            className={{ root: 'mt-3' }}
            type="info"
            message={t(
              'manage.resources.responseExampleBaselineStartUncertain'
            )}
          />
        </div>
      )}

      {test && (
        <div className="mt-4 border-t border-gray-200 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {(active || test.status === 'FAILED') && (
              <Badge className="whitespace-nowrap bg-gray-100 text-gray-700">
                {t(
                  active
                    ? 'manage.resources.responseExampleBaselineRunning'
                    : 'manage.resources.responseExampleBaselineFailed'
                )}
              </Badge>
            )}
            {test.stale && (
              <Badge className="whitespace-nowrap bg-yellow-100 text-yellow-800">
                {t('manage.resources.responseExampleBaselineStale')}
              </Badge>
            )}
          </div>
          {active && (
            <p className="mt-2 text-sm text-gray-600" role="status">
              {t('manage.resources.responseExampleBaselineProgress')}
            </p>
          )}
          {test.status === 'FAILED' && (
            <p className="mt-2 text-sm text-gray-600">
              {t('manage.resources.responseExampleBaselineFailedDescription')}
            </p>
          )}
          {test.stale && (
            <p className="mt-2 text-sm text-yellow-800">
              {t('manage.resources.responseExampleBaselineStaleDescription')}
            </p>
          )}
          {test.actualAnswer && (
            <>
              <p className="mt-3 text-sm text-gray-700">
                <span className="font-medium">
                  {t('manage.resources.responseExampleBaselineQuestion')}:
                </span>{' '}
                {test.question}
              </p>
              <div className="mt-3" role="status" aria-live="polite">
                <p
                  className="text-sm font-medium text-gray-800"
                  data-cy={
                    missingCitations
                      ? 'response-example-baseline-missing-citations'
                      : undefined
                  }
                >
                  {t(assessmentKey)}
                </p>
                {assessment && (
                  <p className="mt-1 text-sm text-gray-600">
                    {assessment.explanation}
                  </p>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {t(
                  'manage.resources.responseExampleBaselineSourceSupportUnassessed'
                )}
              </p>
              <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
                <AnswerPanel
                  testId="response-example-baseline-answer-actual"
                  title={t(
                    'manage.resources.responseExampleBaselineActualAnswer'
                  )}
                  answer={test.actualAnswer}
                  evidence={test.actualEvidence}
                  scope={`baseline-${test.id}-actual`}
                />
                <AnswerPanel
                  testId="response-example-baseline-answer-ideal"
                  title={t(
                    'manage.resources.responseExampleBaselineIdealAnswer'
                  )}
                  answer={test.idealAnswer}
                  evidence={test.expectedEvidence}
                  scope={`baseline-${test.id}-ideal`}
                />
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}

function ChatbotResponseExampleBaseline(
  props: Readonly<{
    chatbotId: string
    exampleId: string
    exampleUpdatedAt: ResponseExampleDataFragment['updatedAt']
    canStart: boolean
  }>
) {
  const t = useTranslations()
  const [open, setOpen] = useState(false)

  return (
    <details
      className="mt-3 border-t pt-3"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary
        className="cursor-pointer text-sm font-medium text-blue-700 hover:text-blue-900"
        data-cy="response-example-baseline-open"
      >
        {t('manage.resources.responseExampleBaselineTitle')}
      </summary>
      {open && <BaselinePanel {...props} />}
    </details>
  )
}

export default ChatbotResponseExampleBaseline
