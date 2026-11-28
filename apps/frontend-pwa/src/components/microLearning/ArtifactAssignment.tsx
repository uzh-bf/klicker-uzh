import { gql, useApolloClient, useQuery } from '@apollo/client'
import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import ActivityArtifactFrame from '@klicker-uzh/shared-components/src/ActivityArtifactFrame'
import DynamicMarkdown from '@klicker-uzh/shared-components/src/evaluation/DynamicMarkdown'
import { useEffect, useRef, useState } from 'react'

const draftQuery = gql`
  query AssignmentDraft($i: Int!) {
    artifactAssignmentDraft(instanceId: $i)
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
    try {
      const response = await client.mutate({
        mutation: acceptMutation,
        variables: {
          i: instanceId,
          b: draft.revisionId,
          turn: null,
          manual,
        },
      })
      if (response.data?.acceptArtifactAssignmentEdit) await refetch()
      setError('')
    } catch {
      setError(
        'The draft changed or access expired. Reopen the assignment before selecting a revision.'
      )
    }
  }
  const model = draft.model
  return (
    <section className="space-y-3">
      <DynamicMarkdown content={content} withProse />
      {submitted && (
        <p role="status">
          Submitted revision {submitted.answer.revisionId} · receipt{' '}
          {submitted.receipt}
        </p>
      )}
      {draft.frameUrl && (
        <ActivityArtifactFrame
          frameUrl={draft.frameUrl}
          canonicalUrl={draft.url}
          title={model.title}
          exercise={model}
          className="h-56 w-full"
        />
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
      {model.kind === 'liability-hedge-v1' && (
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
            <summary>Prompts included in your response</summary>
            <p>
              The lecturer can review your assignment prompts and proposed
              versions through submission.
            </p>
            <ol>
              {(draft.history?.length
                ? draft.history.map((turn: { prompt: string }) => turn.prompt)
                : draft.prompts
              ).map((p: string, i: number) => (
                <li key={i}>{p}</li>
              ))}
            </ol>
          </details>
        </>
      )}
    </section>
  )
}
