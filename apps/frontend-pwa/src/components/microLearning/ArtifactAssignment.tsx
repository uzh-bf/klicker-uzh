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
const turnMutation = gql`
  mutation ModelTurn($i: Int!, $b: String!, $p: String!, $previous: String) {
    artifactAssignmentTurn(
      instanceId: $i
      baseRevision: $b
      prompt: $p
      previous: $previous
    )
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
}: {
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
  const draft = data?.artifactAssignmentDraft
  const [reflection, setReflection] = useState('')
  const [chat, setChat] = useState(false)
  const [turn, setTurn] = useState<{
    turnId: string
    model: any
    message: string
    prompts: string[]
  } | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const [acceptedPrompts, setAcceptedPrompts] = useState<string[]>([])
  const iframe = useRef<HTMLIFrameElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const busy = useRef(false)
  const base = useRef('')
  const chatUrl = process.env.NEXT_PUBLIC_CHAT_URL
  const chatOrigin = chatUrl ? new URL(chatUrl).origin : null
  const submitted = draft?.submitted
  useEffect(() => {
    if (handedIn && enabled) void refetch()
  }, [handedIn, enabled, refetch])
  useEffect(() => {
    if (!enabled || !chat || !chatOrigin || !draft) return
    const listener = async (event: MessageEvent) => {
      if (
        event.source !== iframe.current?.contentWindow ||
        event.origin !== chatOrigin ||
        event.data?.type !== 'assignment-prompt' ||
        typeof event.data.prompt !== 'string' ||
        busy.current
      )
        return
      busy.current = true
      try {
        const result = await client.mutate({
          mutation: turnMutation,
          variables: {
            i: instanceId,
            b: base.current,
            p: event.data.prompt,
            previous: turn?.model ? null : turn?.turnId,
          },
        })
        const next = result.data.artifactAssignmentTurn
        setTurn(next)
        iframe.current?.contentWindow?.postMessage(
          { type: 'assignment-reply', text: next.message },
          chatOrigin
        )
      } catch {
        setError('The draft changed or access expired. Reopen course chat.')
        iframe.current?.contentWindow?.postMessage(
          {
            type: 'assignment-reply',
            text: 'Please reopen course chat to refresh the assignment.',
          },
          chatOrigin
        )
      } finally {
        busy.current = false
      }
    }
    window.addEventListener('message', listener)
    return () => window.removeEventListener('message', listener)
  }, [chat, chatOrigin, client, draft, enabled, instanceId, turn])
  if (!enabled || !draft) return <p>Assignment unavailable.</p>
  const revision =
    selected || (draft.revisionId !== draft.starterId ? draft.revisionId : '')
  async function accept(manual?: string) {
    try {
      const response = await client.mutate({
        mutation: acceptMutation,
        variables: {
          i: instanceId,
          b: chat ? base.current : draft.revisionId,
          turn: manual ? null : turn?.turnId,
          manual,
        },
      })
      const next = response.data.acceptArtifactAssignmentEdit
      setSelected(next.revisionId)
      setAcceptedPrompts(next.prompts)
      onAnswer(next.revisionId, reflection)
      setChat(false)
      setTurn(null)
      setError('')
      await refetch()
      launcher.current?.focus()
    } catch {
      setError(
        'The draft changed or access expired. Reopen the assignment before selecting a revision.'
      )
    }
  }
  const model = turn?.model ?? draft.model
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
      {chat && chatOrigin ? (
        <section aria-label="Course chat" className="space-y-2">
          <iframe
            title="Course chat"
            ref={iframe}
            src={chatOrigin + '/artifact-assignment'}
            className="h-96 w-full"
          />
          {turn?.model && (
            <button type="button" onClick={() => accept()}>
              Use this version
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setChat(false)
              setTurn(null)
              launcher.current?.focus()
            }}
          >
            Close chat
          </button>
        </section>
      ) : (
        <button
          type="button"
          ref={launcher}
          onClick={async () => {
            const fresh = (await refetch()).data.artifactAssignmentDraft
            base.current = fresh.revisionId
            setTurn(null)
            setChat(true)
            setError('')
          }}
          disabled={!chatOrigin}
        >
          Adapt in course chat
        </button>
      )}
      <details>
        <summary>Edit the discount rule manually</summary>
        <button type="button" onClick={() => accept('spot')}>
          Use maturity-specific spot rates
        </button>
        <button type="button" onClick={() => accept('flat')}>
          Use one flat rate
        </button>
      </details>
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
                onAnswer(revision, e.target.value)
              }}
            />
          </label>
          <details>
            <summary>Prompts included in your response</summary>
            <ol>
              {(selected ? acceptedPrompts : draft.prompts).map(
                (p: string, i: number) => (
                  <li key={i}>{p}</li>
                )
              )}
            </ol>
          </details>
        </>
      )}
    </section>
  )
}
