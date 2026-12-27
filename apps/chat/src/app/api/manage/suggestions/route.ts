import { type NextRequest, NextResponse } from 'next/server'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import { getManageAssistantCapability } from '@/src/lib/server/featureFlags'
import { getAuthenticatedManageUser } from '@/src/lib/server/manageAuth'
import { readBoundedJson } from '@/src/lib/server/manageChatRequest'
import { getRequiredManageOrigin } from '@/src/services/manageProposals'
import {
  manageSuggestionsRequestSchema,
  suggestForQuestion,
  suggestTalkingPoints,
} from '@/src/services/manageSuggestionGeneration'
import { createRateLimiter } from '@/src/services/rateLimiter'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_BODY_BYTES = 256 * 1024
const BODY_TIMEOUT_MS = 10_000
const SUGGESTION_TIMEOUT_MS = 50_000

// Best-effort, per-pod limit for each lecturer (see rateLimiter.ts).
const suggestionRateLimiter = createRateLimiter(30, 10 * 60 * 1000)

/**
 * The Manage app calls this route from its own origin with the lecturer's
 * session cookie. Only that origin may do so.
 */
function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': getRequiredManageOrigin(),
    'Access-Control-Allow-Credentials': 'true',
    'Cache-Control': 'private, no-store',
    Vary: 'Origin',
  }
}

function errorResponse(error: string, status: number, headers?: HeadersInit) {
  return NextResponse.json(
    { error },
    { status, headers: { ...corsHeaders(), ...headers } }
  )
}

export function OPTIONS() {
  if (isAssessmentMode()) return new NextResponse(null, { status: 404 })
  return new NextResponse(null, {
    status: 204,
    headers: {
      ...corsHeaders(),
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  })
}

/** Stateless: neither the request nor the suggestions are stored here. */
export async function POST(req: NextRequest) {
  if (isAssessmentMode()) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 })
  }
  if (req.headers.get('origin') !== getRequiredManageOrigin()) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 })
  }

  const manageUser = await getAuthenticatedManageUser()
  if (!manageUser) return errorResponse('UNAUTHORIZED', 401)

  const capability = await getManageAssistantCapability(manageUser)
  if (capability === 'disabled') return errorResponse('NOT_AVAILABLE', 403)
  if (capability === 'temporarilyUnavailable') {
    return errorResponse('TEMPORARILY_UNAVAILABLE', 503, {
      'Retry-After': '30',
    })
  }

  const rateLimit = suggestionRateLimiter.check(manageUser.sub)
  if (!rateLimit.allowed) {
    return errorResponse('RATE_LIMITED', 429, {
      'Retry-After': String(Math.ceil(rateLimit.retryAfterMs / 1000)),
    })
  }

  const body = await readBoundedJson(
    req,
    MAX_BODY_BYTES,
    AbortSignal.any([req.signal, AbortSignal.timeout(BODY_TIMEOUT_MS)])
  )
  if (!body.ok) {
    return errorResponse(
      body.error,
      body.error === 'TOO_LARGE' ? 413 : body.error === 'TIMEOUT' ? 408 : 400
    )
  }
  const request = manageSuggestionsRequestSchema.safeParse(body.value)
  if (!request.success) return errorResponse('INVALID_REQUEST', 400)

  try {
    const options = {
      abortSignal: AbortSignal.any([
        req.signal,
        AbortSignal.timeout(SUGGESTION_TIMEOUT_MS),
      ]),
    }
    const suggestions =
      request.data.task === 'question'
        ? await suggestForQuestion(request.data, options)
        : await suggestTalkingPoints(request.data, options)
    return NextResponse.json(suggestions, { headers: corsHeaders() })
  } catch (error) {
    // Only the error name: provider errors can repeat the question.
    console.error('Manage suggestion failed', {
      error: error instanceof Error ? error.name : 'unknown',
    })
    return errorResponse('SUGGESTION_FAILED', 502)
  }
}
