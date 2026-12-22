import { prisma } from '@klicker-uzh/prisma'
import { type NextRequest, NextResponse } from 'next/server'
import { isAssessmentMode } from '@/src/lib/assessmentMode'
import { getManageAssistantCapability } from '@/src/lib/server/featureFlags'
import { getAuthenticatedManageUser } from '@/src/lib/server/manageAuth'
import {
  extractCourseProfile,
  readCourseDocument,
} from '@/src/services/courseProfileExtraction'
import { getRequiredManageOrigin } from '@/src/services/manageProposals'
import { createRateLimiter } from '@/src/services/rateLimiter'

export const runtime = 'nodejs'
export const maxDuration = 120

const MAX_BODY_BYTES = 5 * 1024 * 1024
const EXTRACTION_TIMEOUT_MS = 110_000

// Best-effort, per-pod limit for each lecturer (see rateLimiter.ts).
const extractionRateLimiter = createRateLimiter(10, 10 * 60 * 1000)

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

function parseMediaType(req: NextRequest) {
  const mediaType = req.headers.get('content-type')?.split(';')[0]?.trim()
  return mediaType === 'application/pdf' || mediaType === 'text/plain'
    ? mediaType
    : null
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

/**
 * Proposes a course profile from an uploaded document. The route is stateless:
 * neither the document nor the proposal is stored here.
 */
export async function POST(req: NextRequest) {
  if (isAssessmentMode()) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 })
  }
  if (req.headers.get('origin') !== getRequiredManageOrigin()) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 })
  }

  const manageUser = await getAuthenticatedManageUser()
  if (!manageUser) return errorResponse('UNAUTHORIZED', 401)

  const account = await prisma.user.findUnique({
    where: { id: manageUser.sub },
    select: { aiFeaturesEnabled: true },
  })
  if (!account?.aiFeaturesEnabled) return errorResponse('NOT_AVAILABLE', 403)
  const capability = await getManageAssistantCapability(manageUser)
  if (capability === 'disabled') return errorResponse('NOT_AVAILABLE', 403)
  if (capability === 'temporarilyUnavailable') {
    return errorResponse('TEMPORARILY_UNAVAILABLE', 503, {
      'Retry-After': '30',
    })
  }

  const mediaType = parseMediaType(req)
  if (!mediaType) return errorResponse('UNSUPPORTED_TYPE', 415)
  // Browsers always declare the length of a file body, and the HTTP server
  // stops reading there, so the declared length bounds the memory used.
  const contentLength = req.headers.get('content-length') ?? ''
  if (!/^\d+$/.test(contentLength)) {
    return errorResponse('LENGTH_REQUIRED', 411)
  }
  if (Number(contentLength) > MAX_BODY_BYTES)
    return errorResponse('TOO_LARGE', 413)

  const rateLimit = extractionRateLimiter.check(manageUser.sub)
  if (!rateLimit.allowed) {
    return errorResponse('RATE_LIMITED', 429, {
      'Retry-After': String(Math.ceil(rateLimit.retryAfterMs / 1000)),
    })
  }

  const bytes = new Uint8Array(await req.arrayBuffer())
  const read = await readCourseDocument(bytes, mediaType)
  if (!read.ok) return errorResponse(read.error, 422)

  try {
    const extraction = await extractCourseProfile(read.document, {
      abortSignal: AbortSignal.any([
        req.signal,
        AbortSignal.timeout(EXTRACTION_TIMEOUT_MS),
      ]),
    })
    return NextResponse.json(extraction, { headers: corsHeaders() })
  } catch (error) {
    // Only the error name: provider errors can repeat the document.
    console.error('Course profile extraction failed', {
      error: error instanceof Error ? error.name : 'unknown',
    })
    return errorResponse('EXTRACTION_FAILED', 502)
  }
}
