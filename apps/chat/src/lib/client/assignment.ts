import type { AssignmentCanvasSnapshot } from '@klicker-uzh/types'

async function operation<T>(
  operationName: string,
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  const endpoint = process.env.NEXT_PUBLIC_API_URL
  if (!endpoint) throw new Error('The assignment service is unavailable.')
  const response = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'x-graphql-yoga-csrf': 'true',
    },
    body: JSON.stringify({ operationName, query, variables }),
    signal,
  })
  if (!response.ok) throw new Error('The assignment service is unavailable.')
  const body = await response.json()
  if (body.errors?.length || !body.data)
    throw new Error('The assignment changed or is unavailable.')
  return body.data
}

export async function readAssignment(
  instanceId: number,
  signal?: AbortSignal
): Promise<AssignmentCanvasSnapshot> {
  type Draft = Omit<
    AssignmentCanvasSnapshot,
    'instanceId' | 'current' | 'title'
  > & { model: AssignmentCanvasSnapshot['current'] }
  const { artifactAssignmentDraft: draft } = await operation<{
    artifactAssignmentDraft: Draft
  }>(
    'AssignmentDraft',
    'query AssignmentDraft($id:Int!){artifactAssignmentDraft(instanceId:$id)}',
    { id: instanceId },
    signal
  )
  return {
    instanceId,
    title: draft.model.title,
    current: draft.model,
    url: draft.url,
    frameUrl: draft.frameUrl,
    revisionId: draft.revisionId,
    starterId: draft.starterId,
    pending: draft.pending,
    threadId: draft.threadId,
  }
}

export async function submitTurn(
  input: {
    instanceId: number
    chatbotId: string
    threadId: string
    messageId: string
    replyId: string
    parentId?: string | null
    prompt: string
  },
  signal: AbortSignal
) {
  const draft = await readAssignment(input.instanceId, signal)
  const result = await operation<{
    courseChatAssignmentTurn: { message: string }
  }>(
    'NativeCourseChatTurn',
    `mutation NativeCourseChatTurn($instanceId:Int!,$baseRevision:String!,$chatbotId:String!,$threadId:String!,$messageId:String!,$replyId:String!,$parentId:String,$prompt:String!){courseChatAssignmentTurn(instanceId:$instanceId,baseRevision:$baseRevision,chatbotId:$chatbotId,threadId:$threadId,messageId:$messageId,replyId:$replyId,parentId:$parentId,prompt:$prompt)}`,
    { ...input, baseRevision: draft.revisionId },
    signal
  )
  window.dispatchEvent(new Event('klicker:assignment-updated'))
  return result.courseChatAssignmentTurn.message
}

export async function selectAssignment(item: AssignmentCanvasSnapshot) {
  if (!item.pending) throw new Error('Select a proposal first.')
  await operation(
    'SelectCourseChatRevision',
    'mutation SelectCourseChatRevision($i:Int!,$base:String!,$turn:String!){acceptArtifactAssignmentEdit(instanceId:$i,baseRevision:$base,turnId:$turn)}',
    { i: item.instanceId, base: item.pending.base, turn: item.pending.id }
  )
  window.dispatchEvent(new Event('klicker:assignment-updated'))
}
