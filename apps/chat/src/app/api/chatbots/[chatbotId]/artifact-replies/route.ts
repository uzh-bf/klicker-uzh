import { prisma } from '@klicker-uzh/prisma'
import { type NextRequest, NextResponse } from 'next/server'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import { withChatbotAuth } from '@/src/lib/server/apiGuards'
import {
  artifactReplyRequestSchema,
  replyInArtifact,
} from '@/src/services/artifactReplies'
import { findOpenCourseArtifact } from '@/src/services/courseArtifactTools'
import { DisclaimersService } from '@/src/services/disclaimers'

export const runtime = 'nodejs'

const refuse = (code: string, status: number) =>
  NextResponse.json({ code }, { status })

/** An AI reply inside an artifact. Called by the backend for a participant. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string }> }
) {
  const { chatbotId } = await params
  if (isAssessmentMode()) return refuse('unavailable', 404)
  const authResult = await withChatbotAuth(req, chatbotId)
  if ('response' in authResult) return authResult.response
  const { participantId, authMode } = authResult
  if (authMode !== 'account') return refuse('unavailable', 403)

  const parsed = artifactReplyRequestSchema.safeParse(
    await req.json().catch(() => null)
  )
  if (!parsed.success) return refuse('invalid_request', 400)

  const artifact = await findOpenCourseArtifact({
    courseArtifactId: parsed.data.courseArtifactId,
    courseId: authResult.chatbot.courseId,
    participantId,
  })
  if (!artifact) return refuse('not_found', 404)

  const disclaimer = await DisclaimersService.checkDisclaimerStatus(
    chatbotId,
    participantId
  )
  if (disclaimer.required && !disclaimer.accepted)
    return refuse('disclaimer', 403)

  const chatbot = await prisma.chatbot.findUniqueOrThrow({
    where: { id: chatbotId },
    include: {
      owner: {
        select: {
          aiFeaturesEnabled: true,
          aiSubscriptionTier: true,
          aiChatbotCostCenter: true,
        },
      },
    },
  })
  const result = await replyInArtifact({
    chatbot,
    participantId,
    request: parsed.data,
  })
  return 'text' in result
    ? NextResponse.json(result)
    : refuse(result.refusal, 409)
}
