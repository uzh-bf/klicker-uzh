// Request limits for external clients. They count lecturers and clients, not
// addresses, because everyone behind a gateway or the campus network shares
// one address. Counters live in the pod, so the effective limit grows with the
// number of pods.

import { createRateLimiter } from '@klicker-uzh/util/rate-limiter'
import type { LecturerMcpSession } from './auth.js'

const WINDOW_MS = 60_000

/** Requests per minute. */
export type RequestLimits = {
  /** One lecturer, across all clients they connected. */
  perLecturer: number
  /** One client, across all lecturers who connected it. */
  perClient: number
}

export const EXTERNAL_REQUEST_LIMITS: RequestLimits = {
  perClient: 1200,
  perLecturer: 120,
}

/**
 * Counts a request and returns the 429 to answer with once a limit is reached.
 * A refused request of one lecturer does not count towards the client, so a
 * single runaway session cannot use up the client's limit for everyone else.
 */
export function createRequestLimiter(limits: RequestLimits) {
  const lecturers = createRateLimiter(limits.perLecturer, WINDOW_MS)
  const clients = createRateLimiter(limits.perClient, WINDOW_MS)

  return ({ clientId, userId }: LecturerMcpSession): Response | null => {
    const lecturer = lecturers.check(userId)
    const result =
      lecturer.allowed && clientId ? clients.check(clientId) : lecturer
    if (result.allowed) return null

    return new Response(
      JSON.stringify({
        error: 'rate_limited',
        error_description: 'Too many requests, try again later',
      }),
      {
        headers: {
          'content-type': 'application/json',
          'retry-after': String(Math.ceil(result.retryAfterMs / 1000)),
        },
        status: 429,
      }
    )
  }
}

/**
 * Refuses a JSON-RPC batch, which would run any number of tool calls as one
 * counted request. MCP dropped batches with its 2025-06-18 revision.
 */
export async function refuseBatch(request: Request): Promise<Response | null> {
  if (request.method !== 'POST') return null
  const body = await request
    .clone()
    .json()
    .catch(() => null)
  if (!Array.isArray(body)) return null
  return Response.json(
    {
      error: { code: -32600, message: 'Send one message per request' },
      id: null,
      jsonrpc: '2.0',
    },
    { status: 400 }
  )
}
