import { prisma } from '@klicker-uzh/prisma'
import type { HedgingExercise } from '@klicker-uzh/types'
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
        'query AssignmentForChat($i:Int!){artifactAssignmentDraft(instanceId:$i)}',
      variables: { i: instanceId },
    }),
  })
  if (!response.ok) throw Error('Assignment unavailable')
  const draft = (await response.json()).data?.artifactAssignmentDraft as
    | {
        courseId: string
        revisionId: string
        model: HedgingExercise
        prompts: string[]
      }
    | undefined
  if (
    !draft ||
    draft.courseId !== courseId ||
    draft.model.kind !== 'liability-hedge-v1'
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
      'Propose a change to the student’s current hedge for preview. Use for a requested change of typography or discounting. Preserve fields the student did not ask to change. Selection belongs to the student.',
    inputSchema: z
      .object({
        font: z.enum(['comic-sans', 'course']).optional(),
        discount: z.enum(['spot', 'flat']).optional(),
      })
      .strict(),
    execute: async ({ font, discount }) => {
      const model = { ...draft.model }
      if (font === 'course') delete model.font
      else if (font) model.font = font
      if (discount) model.discount = discount
      if (
        model.font === draft.model.font &&
        model.discount === draft.model.discount
      )
        return { changed: false }
      const prompts = [...draft.prompts, prompt]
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
