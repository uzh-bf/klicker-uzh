import type { Prisma } from '@klicker-uzh/prisma/client'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import type { PersistedAssistantContentPart } from './persistedAssistantContent'
import { prisma } from '@klicker-uzh/prisma'
import type { AssignmentModel, SourceArtifact } from '@klicker-uzh/types'
import { tool } from 'ai'
import type { NextRequest } from 'next/server'
import { z } from 'zod'

export async function readAssignmentForChat(
  req: NextRequest,
  instanceId: number,
  courseId: string | null
) {
  const token = req.cookies.get('participant_token')?.value
  const endpoint = process.env.API_URL_SSR || process.env.NEXT_PUBLIC_API_URL
  if (!token || !endpoint || !courseId) throw Error('Assignment unavailable')
  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
    headers: {
      'Content-Type': 'application/json',
      'x-graphql-yoga-csrf': 'true',
      cookie: 'participant_token=' + encodeURIComponent(token),
    },
    body: JSON.stringify({
      query:
        'query AssignmentForChat($i:Int!){artifactAssignmentDraft(instanceId:$i, includeSource:true)}',
      variables: { i: instanceId },
    }),
  })
  if (!response.ok) throw Error('Assignment unavailable')
  const draft = (await response.json()).data?.artifactAssignmentDraft as
    | {
        courseId: string
        revisionId: string
        model: AssignmentModel
        starterId: string
        selectedSourceHtml: string
        sourceHtml: string
        editPrompts?: string[]
        prompts: string[]
      }
    | undefined
  if (
    !draft ||
    draft.courseId !== courseId ||
    typeof draft.sourceHtml !== 'string' ||
    !draft.sourceHtml
  )
    throw Error('Assignment unavailable')
  return draft
}

export function assignmentEditTool(
  draft: Awaited<ReturnType<typeof readAssignmentForChat>>,
  instanceId: number,
  participantId: string,
  replyId: string,
  prompt: string
) {
  return tool({
    description:
      'Propose a complete self-contained HTML app revision. Replace the whole document or use exact, unique text replacements against the current source. HTML, inline CSS and JS are editable. The student chooses whether to accept.',
    inputSchema: z
      .object({
        title: z.string().trim().min(1).max(100).optional(),
        html: z.string().min(1).max(100000).optional(),
        edits: z
          .array(
            z.object({ find: z.string().min(1), replace: z.string() }).strict()
          )
          .min(1)
          .max(24)
          .optional(),
      })
      .strict(),
    toModelOutput: ({ output }) => ({
      type: 'text',
      value:
        typeof output === 'object' &&
        output !== null &&
        'changed' in output &&
        output.changed
          ? 'Revision available for preview.'
          : 'The source is unchanged.',
    }),
    execute: async ({ title, html, edits }) => {
      if ((html === undefined) === (edits === undefined))
        throw Error('Supply either html or edits.')
      let source = html ?? draft.sourceHtml
      for (const edit of edits ?? []) {
        const start = source.indexOf(edit.find)
        if (start === -1 || start !== source.lastIndexOf(edit.find))
          throw Error(
            'The edit must match exactly once. Try a more specific edit.'
          )
        source =
          source.slice(0, start) +
          edit.replace +
          source.slice(start + edit.find.length)
      }
      if (!source.trim() || Buffer.byteLength(source) > 100000)
        throw Error('The proposed document is empty or exceeds 100 KB.')
      const model: SourceArtifact = {
        kind: 'html-document',
        title: title ?? draft.model.title,
        html: source,
      }
      if (source === draft.sourceHtml && model.title === draft.model.title)
        return { changed: false }
      const prompts = [...(draft.editPrompts ?? draft.prompts), prompt]
      if (!prompt.trim() || prompt.length > 2000 || prompts.length > 40)
        throw Error('Assignment prompt limit exceeded')
      const turn = await prisma.artifactAssignmentTurn.upsert({
        where: { id: replyId },
        update: {},
        create: {
          id: replyId,
          instanceId,
          participantId,
          baseRevision: draft.revisionId,
          prompts,
        },
      })
      if (
        turn.participantId !== participantId ||
        turn.instanceId !== instanceId ||
        turn.baseRevision !== draft.revisionId
      )
        throw Error('Assignment turn changed')
      return { changed: true, model }
    },
  })
}

export async function recordCourseArtifactHistory(
  db: Prisma.TransactionClient,
  draft: Awaited<ReturnType<typeof readAssignmentForChat>>,
  instanceId: number,
  participantId: string,
  replyId: string,
  prompt: string,
  content: PersistedAssistantContentPart[]
) {
  const before = draft.selectedSourceHtml
  if (!before || !prompt.trim() || prompt.length > 2000)
    throw Error('Assignment history unavailable')
  const part = content.find(
    (p) =>
      p.type === 'tool-call' &&
      !p.isError &&
      p.toolName === 'proposeArtifactRevision' &&
      (p.result as { changed?: boolean } | undefined)?.changed
  )
  const result =
    part?.type === 'tool-call'
      ? (part.result as { model?: SourceArtifact })
      : undefined
  const proposed = result?.model?.html
  async function store(source: string) {
    const digest = createHash('sha256').update(source).digest('hex')
    const key = { instanceId, participantId, digest }
    await db.artifactHistoryState.upsert({
      where: { instanceId_participantId_digest: key },
      create: { ...key, source: new Uint8Array(gzipSync(source)) },
      update: {},
    })
    return digest
  }
  const history = {
    starterId: draft.starterId,
    beforeHash: await store(before),
    proposalHash: proposed ? await store(proposed) : null,
  }
  const old = await db.artifactAssignmentTurn.findUnique({
    where: { id: replyId },
  })
  if (
    old &&
    (old.instanceId !== instanceId ||
      old.participantId !== participantId ||
      old.baseRevision !== draft.revisionId)
  )
    throw Error('Assignment turn changed')
  if (old?.beforeHash) return
  await db.artifactAssignmentTurn.upsert({
    where: { id: replyId },
    update: history,
    create: {
      id: replyId,
      instanceId,
      participantId,
      baseRevision: draft.revisionId,
      prompts: [prompt],
      ...history,
    },
  })
}
