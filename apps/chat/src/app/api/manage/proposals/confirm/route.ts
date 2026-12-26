import { isAssessmentMode } from '@/src/lib/assessmentMode'
import type { AppLogger } from '@klicker-uzh/logging/node'
import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getManageAssistantCapability } from '@/src/lib/server/featureFlags'
import { getAuthenticatedManageUser } from '@/src/lib/server/manageAuth'
import {
  getRouteLogger,
  withRouteLogging,
} from '@/src/lib/server/requestLogging'
import {
  confirmManageProposal,
  getRequiredManageOrigin,
  recordProposalConfirmationAudit,
  verifyManageProposalToken,
} from '@/src/services/manageProposals'
import { createRateLimiter } from '@/src/services/rateLimiter'

export const runtime = 'nodejs'

// Best-effort, per-pod limiter (see rateLimiter.ts) — 10 requests / 5 minutes
// per authenticated lecturer. Proposal confirmation is rarer and more
// consequential than plain chat turns, hence the tighter budget.
const confirmRateLimiter = createRateLimiter(10, 5 * 60 * 1000)

const confirmProposalSchema = z.object({
  proposalToken: z.string().trim().min(1),
})

function getGraphqlEndpoint() {
  const origin = process.env.APP_ORIGIN_API?.replace(/\/$/, '')
  if (!origin) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('APP_ORIGIN_API is required')
    }
    getRouteLogger().warn(
      { event: 'chat.manage.api_origin.defaulted' },
      'APP_ORIGIN_API is not set; falling back to http://localhost:3000 for local dev only'
    )
  }
  return `${origin ?? 'http://localhost:3000'}/api/graphql`
}

async function handlePOST(req: NextRequest, log: AppLogger) {
  if (isAssessmentMode()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const manageUser = await getAuthenticatedManageUser()
  if (!manageUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const userId = manageUser.sub

  // Proposals can only originate from the lecturer MCP tools, so confirmation
  // follows the same gate. A proposal token minted while the beta was open to
  // this lecturer must not stay redeemable after it is closed again.
  const aiCapability = await getManageAssistantCapability(manageUser)
  if (aiCapability === 'disabled') {
    return NextResponse.json({ error: 'Not available' }, { status: 403 })
  }
  if (aiCapability === 'temporarilyUnavailable') {
    return NextResponse.json(
      { error: 'Manage assistant temporarily unavailable' },
      { status: 503, headers: { 'Retry-After': '30' } }
    )
  }

  const rateLimit = confirmRateLimiter.check(userId)
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil(rateLimit.retryAfterMs / 1000)),
        },
      }
    )
  }

  const cookieStore = await cookies()
  const sessionToken = cookieStore.get('next-auth.session-token')?.value
  if (!sessionToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = confirmProposalSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const secret = process.env.MCP_LECTURER_JWT_SECRET ?? process.env.APP_SECRET
  const issuer = process.env.APP_ORIGIN_AUTH
  let manageOrigin: string
  let graphqlEndpoint: string
  try {
    manageOrigin = getRequiredManageOrigin()
    graphqlEndpoint = getGraphqlEndpoint()
  } catch (error) {
    log.error(
      { event: 'chat.manage.proposal.misconfigured' },
      'Manage proposal confirmation misconfigured'
    )
    return NextResponse.json(
      { error: 'Proposal confirmation is not configured' },
      { status: 500 }
    )
  }

  if (!secret || !issuer) {
    log.error(
      { event: 'chat.manage.proposal.misconfigured' },
      'Manage proposal confirmation misconfigured: missing MCP_LECTURER_JWT_SECRET/APP_SECRET or APP_ORIGIN_AUTH'
    )
    return NextResponse.json(
      { error: 'Proposal confirmation is not configured' },
      { status: 500 }
    )
  }

  try {
    const proposal = await verifyManageProposalToken(
      parsed.data.proposalToken,
      userId,
      { issuer, secret }
    )

    const confirmation = await confirmManageProposal({
      graphqlEndpoint,
      manageOrigin,
      proposal,
      sessionToken,
    })

    // Best-effort audit record (extension roadmap X5) — never fails the
    // response; persistence above already succeeded.
    await recordProposalConfirmationAudit({
      jti: proposal.jti,
      kind: proposal.kind,
      objectId: String(confirmation.element.id),
      summary: proposal.summary,
      userId,
    })

    return NextResponse.json(confirmation)
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'Manage proposal token already used'
    ) {
      return NextResponse.json(
        { error: 'Proposal already confirmed' },
        { status: 409 }
      )
    }

    if (
      error instanceof Error &&
      error.message === 'Invalid Manage proposal token'
    ) {
      return NextResponse.json({ error: 'Invalid proposal' }, { status: 403 })
    }

    log.error(
      { event: 'chat.manage.proposal.failed' },
      'Manage proposal confirmation failed'
    )
    return NextResponse.json(
      { error: 'Proposal confirmation failed' },
      { status: 502 }
    )
  }
}

export function POST(req: NextRequest) {
  return withRouteLogging(req, '/api/manage/proposals/confirm', (log) =>
    handlePOST(req, log)
  )
}
