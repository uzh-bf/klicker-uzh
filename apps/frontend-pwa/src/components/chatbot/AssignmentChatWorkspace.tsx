import { gql, useQuery } from '@apollo/client'
import {
  useFeatureFlag,
  useFeatureFlagsReady,
} from '@klicker-uzh/feature-flags/react'
import { GetCourseChatbotsDocument } from '@klicker-uzh/graphql/dist/ops'
import type { KlickerChatContext } from '@klicker-uzh/types'
import { useRouter } from 'next/router'
import { type ComponentProps, useEffect } from 'react'
import { CourseChatDrawer } from './CourseChatDrawer'

const assignmentDraftQuery = gql`
  query DrawerAssignmentDraft($id: Int!) {
    artifactAssignmentDraft(instanceId: $id)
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
  const router = useRouter()
  const enabled = useFeatureFlag('activity-artifacts')
  const flagsReady = useFeatureFlagsReady()
  const id = context.question?.elementInstanceId
  const { data, error } = useQuery(assignmentDraftQuery, {
    variables: { id },
    skip: !enabled || !id,
    fetchPolicy: 'network-only',
  })
  const draft = data?.artifactAssignmentDraft
  const bots = useQuery(GetCourseChatbotsDocument, {
    variables: { courseId },
    skip: !enabled,
  })
  const available = bots.data?.courseChatbots
  const bot =
    available?.find((b) => b.id === draft?.chatbotId) ?? available?.[0]
  const origin = process.env.NEXT_PUBLIC_CHAT_URL
  useEffect(() => {
    if (!enabled || !id || !origin || !bot || !draft) return
    const thread =
      draft.chatbotId === bot.id && draft.threadId
        ? '/threads/' + encodeURIComponent(draft.threadId)
        : ''
    const dest = new URL('/' + encodeURIComponent(bot.id) + thread, origin)
    dest.searchParams.set('assignment', String(id))
    dest.searchParams.set(
      'activityPath',
      new URL(backHref, location.origin).pathname
    )
    dest.searchParams.set('locale', router.locale ?? 'en')
    location.replace(dest.href)
  }, [enabled, id, origin, bot, draft, backHref, router.locale])
  return (
    <p role="status" className="p-4">
      {(flagsReady && !enabled) ||
      error ||
      bots.error ||
      available?.length === 0 ||
      !origin
        ? 'Assignment unavailable.'
        : 'Opening course chat…'}
    </p>
  )
}
