import { gql, useApolloClient, useQuery } from '@apollo/client'
import {
  useFeatureFlag,
  useFeatureFlagsReady,
} from '@klicker-uzh/feature-flags/react'
import { GetCourseChatbotsDocument } from '@klicker-uzh/graphql/dist/ops'
import type {
  AssignmentCanvasSnapshot,
  KlickerChatContext,
} from '@klicker-uzh/types'
import { useRouter } from 'next/router'
import { type ComponentProps, useCallback, useEffect, useRef } from 'react'
import { CourseChatDrawer } from './CourseChatDrawer'

const assignmentDraftQuery = gql`
  query DrawerAssignmentDraft($id: Int!) {
    artifactAssignmentDraft(instanceId: $id)
  }
`
const assignmentTurnMutation = gql`
  mutation NativeCourseChatTurn(
    $i: Int!
    $b: String!
    $bot: String!
    $thread: String!
    $user: String!
    $reply: String!
    $parent: String
    $prompt: String!
  ) {
    courseChatAssignmentTurn(
      instanceId: $i
      baseRevision: $b
      chatbotId: $bot
      threadId: $thread
      messageId: $user
      replyId: $reply
      parentId: $parent
      prompt: $prompt
    )
  }
`
const selectRevision = gql`
  mutation SelectCourseChatRevision($i: Int!, $base: String!, $turn: String!) {
    acceptArtifactAssignmentEdit(
      instanceId: $i
      baseRevision: $base
      turnId: $turn
    )
  }
`

export function AssignmentChatLauncher(
  props: ComponentProps<typeof CourseChatDrawer>
) {
  const enabled = useFeatureFlag('activity-artifacts')
  return (
    <CourseChatDrawer
      {...props}
      workspaceHref={enabled ? props.workspaceHref : undefined}
    />
  )
}

export default function AssignmentChatWorkspace({
  courseId,
  context,
  backHref,
}: {
  courseId: string
  context: KlickerChatContext
  backHref: string
}) {
  const router = useRouter(),
    client = useApolloClient(),
    enabled = useFeatureFlag('activity-artifacts')
  const flagsReady = useFeatureFlagsReady()
  const id = context.question?.elementInstanceId
  const frame = useRef<HTMLIFrameElement>(null)
  const seq = useRef(0)
  const { data, refetch, error } = useQuery(assignmentDraftQuery, {
    variables: { id },
    skip: !enabled || !id,
    fetchPolicy: 'network-only',
  })
  const draft = data?.artifactAssignmentDraft
  const bots = useQuery(GetCourseChatbotsDocument, {
    variables: { courseId },
    skip: !enabled,
  }).data?.courseChatbots
  const bot = bots?.find((b) => b.id === draft?.chatbotId) ?? bots?.[0]
  const origin = process.env.NEXT_PUBLIC_CHAT_URL
    ? new URL(process.env.NEXT_PUBLIC_CHAT_URL).origin
    : undefined
  const sync = useCallback(() => {
    const target = frame.current?.contentWindow
    if (!enabled || !id || !bot || !target || !origin || !draft) return
    target.postMessage(
      {
        type: 'klicker:chat-context',
        payload: context,
        messageId: ++seq.current,
      },
      origin
    )
    const snapshot: AssignmentCanvasSnapshot = {
      instanceId: id,
      title: draft.model.title,
      url: draft.url,
      frameUrl: draft.frameUrl,
      revisionId: draft.revisionId,
      starterId: draft.starterId,
      current: draft.model,
      pending: draft.pending,
      threadId: draft.chatbotId === bot.id ? draft.threadId : null,
    }
    target.postMessage({ type: 'klicker:assignment-canvas', snapshot }, origin)
  }, [bot, context, draft, enabled, id, origin])
  useEffect(() => {
    if (!enabled || !id || !origin || !bot || !draft) return
    const handle = (event: MessageEvent) => {
      if (
        event.origin !== origin ||
        !frame.current ||
        event.source !== frame.current.contentWindow
      )
        return
      const m = event.data
      if (
        m?.type === 'klicker:chat-context-ready' ||
        m?.type === 'klicker:assignment-canvas-ready'
      ) {
        sync()
        return
      }
      if (
        m?.type !== 'klicker:assignment-turn' &&
        m?.type !== 'klicker:select-assignment-revision'
      )
        return
      const port = event.ports[0]
      if (!port) return
      const respond = async () => {
        if (m.instanceId !== id) throw Error()
        if (m.type === 'klicker:assignment-turn') {
          if (m.chatbotId !== bot.id) throw Error()
          const r = await client.mutate({
            mutation: assignmentTurnMutation,
            variables: {
              i: id,
              b: draft.revisionId,
              bot: bot.id,
              thread: m.threadId,
              user: m.messageId,
              reply: m.replyId,
              parent: m.parentId,
              prompt: m.prompt,
            },
          })
          await refetch()
          return { message: r.data.courseChatAssignmentTurn.message }
        }
        if (
          !draft.pending ||
          draft.pending.id !== m.turnId ||
          draft.pending.base !== m.baseRevision
        )
          throw Error()
        await client.mutate({
          mutation: selectRevision,
          variables: { i: id, base: m.baseRevision, turn: m.turnId },
        })
        await refetch()
        const channel = new BroadcastChannel('klicker-assignment-' + id)
        channel.postMessage('revision-selected')
        channel.close()
        return { selected: true }
      }
      void respond()
        .then((value) => port.postMessage(value))
        .catch(() =>
          port.postMessage({
            error:
              'The model changed or is unavailable. Refresh the workspace.',
          })
        )
        .finally(() => port.close())
    }
    window.addEventListener('message', handle)
    sync()
    return () => window.removeEventListener('message', handle)
  }, [bot, client, draft, enabled, id, origin, refetch, sync])
  return (
    <main className="flex h-dvh flex-col bg-white">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-2">
        <span className="truncate font-semibold">
          {context.activity?.displayName}
        </span>
        <a
          href={backHref}
          className="shrink-0 text-blue-800 underline"
          onClick={() => {
            if (window.history.length === 1) window.close()
          }}
        >
          Return to Microlearning
        </a>
      </header>
      {enabled && bot && draft && origin ? (
        <iframe
          ref={frame}
          onLoad={sync}
          title="Assignment course chat"
          className="block min-h-0 w-full flex-1 border-0"
          src={`/${router.locale ?? 'en'}/course/${courseId}/chatbot/${bot.id}?embed=true`}
        />
      ) : (
        <p role="status" className="p-4">
          {(flagsReady && !enabled) || error || bots?.length === 0
            ? 'Assignment unavailable.'
            : 'Opening assignment workspace…'}
        </p>
      )}
    </main>
  )
}
