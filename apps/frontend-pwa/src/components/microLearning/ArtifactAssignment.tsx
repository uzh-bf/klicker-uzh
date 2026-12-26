import { gql, useApolloClient, useQuery } from '@apollo/client'
import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import ActivityArtifactFrame from '@klicker-uzh/shared-components/src/ActivityArtifactFrame'
import type { ArtifactHistoryTurn } from '@klicker-uzh/types'
import { Button } from '@uzh-bf/design-system'
import DynamicMarkdown from '@klicker-uzh/shared-components/src/evaluation/DynamicMarkdown'
import { useEffect, useRef, useState } from 'react'

const draftQuery = gql`
  query AssignmentDraft($i: Int!) {
    artifactAssignmentDraft(instanceId: $i)
  }
`
const explanationMutation = gql`
 mutation ExplainArtifactHedge($instanceId:Int!, $revisionId:String!, $requestId:String!, $rates:[Float!]!){
  explainArtifactHedge(instanceId:$instanceId,revisionId:$revisionId,requestId:$requestId,rates:$rates)
 }
`

const acceptMutation = gql`
  mutation SelectModel($i: Int!, $b: String!, $turn: String, $manual: String) {
    acceptArtifactAssignmentEdit(
      instanceId: $i
      baseRevision: $b
      turnId: $turn
      manualDiscount: $manual
    )
  }
`

export default function ArtifactAssignment({
  instanceId,
  content,
  handedIn,
  onAnswer,
  onOpenCourseChat,
}: {
  onOpenCourseChat?: (instanceId: number) => void
  instanceId: number
  content: string
  handedIn: boolean
  onAnswer: (revision: string, reflection: string) => void
}) {
  const enabled = useFeatureFlag('activity-artifacts')
  const client = useApolloClient()
  const [comparison, setComparison] = useState<'starter' | 'selected' | null>(
    null
  )
  const [rates, setRates] = useState<number[] | null>(null)
  const [explaining, setExplaining] = useState(false)
  const [explanation, setExplanation] = useState<{
    scenario: string
    text: string
  } | null>(null)
  const lastRequest = useRef<{ scenario: string; id: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const { data, refetch } = useQuery(draftQuery, {
    variables: { i: instanceId },
    skip: !enabled,
    fetchPolicy: 'network-only',
  })
  useEffect(() => {
    if (!enabled) return
    const refresh = () => {
      if (document.visibilityState === 'visible') void refetch()
    }
    const channel = new BroadcastChannel('klicker-assignment-' + instanceId)
    // Cross-tab messages only invalidate the cache; the API rechecks the student and pin.
    const url = new URL(window.location.href)
    const returning =
      url.searchParams.get('returnAssignment') === String(instanceId)
    channel.onmessage = (event) => {
      if (event.data === 'returned' && !returning) {
        void refetch()
        channel.postMessage('activity-open')
      } else if (event.data === 'activity-open' && returning) window.close()
    }
    if (returning) {
      channel.postMessage('returned')
      url.searchParams.delete('returnAssignment')
      window.history.replaceState(window.history.state, '', url)
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      channel.close()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [enabled, instanceId, refetch])
  const draft = data?.artifactAssignmentDraft
  const [reflection, setReflection] = useState('')
  const [error, setError] = useState('')
  const onAnswerRef = useRef(onAnswer)
  useEffect(() => {
    onAnswerRef.current = onAnswer
  }, [onAnswer])
  const revision =
    enabled && draft && draft.revisionId !== draft.starterId
      ? draft.revisionId
      : ''
  useEffect(() => {
    if (enabled && !handedIn) onAnswerRef.current(revision, reflection)
  }, [enabled, revision, reflection, handedIn])
  const submitted = draft?.submitted
  useEffect(() => {
    if (handedIn && enabled) void refetch()
  }, [handedIn, enabled, refetch])
  if (!enabled || !draft) return <p>Assignment unavailable.</p>
  async function accept(manual?: string) {
    if (saving) return
    setSaving(true)
    try {
      const response = await client.mutate({
        mutation: acceptMutation,
        variables: {
          i: instanceId,
          b: manual ? draft.revisionId : draft.pending.base,
          turn: manual ? null : draft.pending.id,
          manual,
        },
      })
      if (response.data?.acceptArtifactAssignmentEdit) await refetch()
      setComparison(null)
      setError('')
    } catch {
      setError(
        'The draft changed or access expired. Reopen the assignment before selecting a revision.'
      )
      await refetch()
    } finally {
      setSaving(false)
    }
  }
  const pending = !submitted && draft.pending
  const latest = submitted?.answer.model ?? pending?.model ?? draft.model
  const showingStarter =
    comparison === 'starter' || (!submitted && !pending && !revision)
  const showingSelected =
    !showingStarter && comparison === 'selected' && pending && revision
  const model = showingStarter
    ? draft.starter
    : showingSelected
      ? draft.model
      : latest
  const remixLabel = submitted
    ? 'Submitted version'
    : pending
      ? 'Proposed remix'
      : 'Your selected version'
  const canExplain = Boolean(showingStarter && draft.canExplain)
  const scenario = JSON.stringify([instanceId, draft.starterId, rates])
  async function explain() {
    if (!canExplain || !rates || explaining) return
    if (lastRequest.current?.scenario !== scenario)
      lastRequest.current = { scenario, id: crypto.randomUUID() }
    setExplaining(true)
    try {
      const result = await client.mutate({
        mutation: explanationMutation,
        variables: {
          instanceId,
          revisionId: draft.starterId,
          requestId: lastRequest.current.id,
          rates,
        },
      })
      setExplanation({ scenario, text: result.data.explainArtifactHedge.text })
    } catch {
      setExplanation({
        scenario,
        text: 'The course-funded explanation is unavailable. You can still use and submit the hedge.',
      })
    } finally {
      setExplaining(false)
    }
  }
  const turns: ArtifactHistoryTurn[] =
    submitted?.answer.history ?? (submitted ? [] : (draft.history ?? []))
  return (
    <section className="space-y-3">
      <DynamicMarkdown content={content} withProse />
      {submitted && (
        <p role="status">
          Submitted revision {submitted.answer.revisionId} · receipt{' '}
          {submitted.receipt}
        </p>
      )}
      <div className="rounded border border-uzh-grey-40">
        <div
          className="flex flex-wrap items-center gap-2 border-b px-3 py-2"
          role="group"
          aria-label="Compare artifact versions"
        >
          <Button
            basic={!showingStarter}
            aria-pressed={showingStarter}
            onClick={() => setComparison('starter')}
          >
            <Button.Label>Starting version</Button.Label>
          </Button>
          {pending && revision && (
            <Button
              basic={!showingSelected}
              aria-pressed={Boolean(showingSelected)}
              onClick={() => setComparison('selected')}
            >
              <Button.Label>Previously selected version</Button.Label>
            </Button>
          )}
          {(submitted || pending || revision) && (
            <Button
              basic={Boolean(showingStarter || showingSelected)}
              aria-pressed={!showingStarter && !showingSelected}
              onClick={() => setComparison(null)}
            >
              <Button.Label>{remixLabel}</Button.Label>
            </Button>
          )}
        </div>
        {draft.frameUrl && (
          <ActivityArtifactFrame
            key={
              showingStarter
                ? draft.starterId
                : showingSelected
                  ? revision
                  : (submitted?.answer.revisionId ?? pending?.id ?? revision)
            }
            frameUrl={draft.frameUrl}
            canonicalUrl={draft.url}
            title={
              (showingStarter
                ? 'Starting version'
                : showingSelected
                  ? 'Previously selected version'
                  : remixLabel) +
              ' · ' +
              model.title
            }
            onScenarioChange={canExplain ? setRates : undefined}
            exercise={model}
            fitContent
            className="block min-h-64 w-full"
          />
        )}
        {canExplain && (
          <div className="space-y-2 border-t p-3">
            <Button
              disabled={!rates || explaining}
              onClick={() => void explain()}
            >
              <Button.Label>
                {explaining ? 'Explaining…' : 'Explain this scenario with AI'}
              </Button.Label>
            </Button>
            <p className="text-sm">
              Funded by your lecturer for this assigned hedge.
            </p>
            {explanation?.scenario === scenario && (
              <p role="status">{explanation.text}</p>
            )}
          </div>
        )}
        {pending && !showingStarter && !showingSelected && (
          <div className="flex flex-wrap items-center gap-3 border-t p-3">
            <Button disabled={saving} onClick={() => void accept()}>
              <Button.Label>Use this version for submission</Button.Label>
            </Button>
            <span className="text-sm">
              You can add your reflection before submitting.
            </span>
          </div>
        )}
      </div>
      {(turns.length > 0 || revision || submitted) && (
        <section aria-label="What changed">
          <h3 className="font-semibold">What changed</h3>
          {turns.length > 0 ? (
            <ol className="list-decimal space-y-1 pl-5">
              {turns.map((turn) => (
                <li key={turn.id} className="break-words">
                  {turn.prompt}{' '}
                  <span className="text-sm text-slate-600">
                    ·{' '}
                    {
                      {
                        applied: 'Applied',
                        declined: 'Declined',
                        proposed: 'Proposed',
                        unchanged: 'No change',
                      }[turn.status]
                    }
                  </span>
                </li>
              ))}
            </ol>
          ) : (submitted?.answer.prompts ?? draft.prompts).length > 0 ? (
            <ol className="list-decimal pl-5">
              {(submitted?.answer.prompts ?? draft.prompts).map(
                (prompt: string, i: number) => (
                  <li key={i}>{prompt}</li>
                )
              )}
            </ol>
          ) : draft.starter.discount &&
            latest.discount &&
            draft.starter.discount !== latest.discount ? (
            <p>
              {latest.discount === 'spot'
                ? 'Changed from one flat rate to maturity-specific spot rates.'
                : 'Changed from maturity-specific spot rates to one flat rate.'}
            </p>
          ) : (
            <p>Compare the two versions above.</p>
          )}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {onOpenCourseChat && (
        <button
          type="button"
          className="rounded border px-3 py-2 font-medium"
          onClick={() => onOpenCourseChat(instanceId)}
        >
          Adapt in course chat
        </button>
      )}
      {!submitted && draft.model.kind === 'liability-hedge-v1' && !pending && (
        <details>
          <summary>Edit the discount rule manually</summary>
          <button type="button" onClick={() => accept('spot')}>
            Use maturity-specific spot rates
          </button>
          <button type="button" onClick={() => accept('flat')}>
            Use one flat rate
          </button>
        </details>
      )}
      {!submitted && (
        <>
          <p>
            {revision
              ? 'Selected revision ' + revision
              : pending
                ? 'Choose Use this version for submission on the proposed remix.'
                : 'Select a version to submit.'}
          </p>
          <label className="block">
            Describe your work or reflect on the hedge
            <textarea
              className="block w-full border p-2"
              required
              maxLength={8000}
              value={reflection}
              onChange={(e) => {
                setReflection(e.target.value)
              }}
            />
          </label>
          <details>
            <summary>What is shared with the lecturer?</summary>
            <p>
              The lecturer can review your assignment prompts and proposed
              versions through submission.
            </p>
          </details>
        </>
      )}
    </section>
  )
}
