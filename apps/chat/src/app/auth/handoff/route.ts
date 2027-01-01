import type { AppLogger } from '@klicker-uzh/logging/node'
import { toSafeError } from '@klicker-uzh/logging/node'
import {
  COOKIE_NAMES,
  cookieName,
  cookieSecurityOptions,
} from '@klicker-uzh/util/auth'
import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeIdentityForChatbot } from '@/src/lib/server/apiGuards'
import { signChatGuestToken } from '@/src/lib/server/ltiGuest'
import {
  type ChatTabHandoffPayload,
  signPwaEmbedSessionToken,
  verifyChatTabHandoffToken,
} from '@/src/lib/server/pwaEmbed'
import { createLoggedRoute } from '@/src/lib/server/requestLogging'

// Same lifetimes as the LTI launch issues for these cookies.
const GUEST_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14
const EMBED_SESSION_MAX_AGE_SECONDS = 60 * 60 * 12

const querySchema = z.object({
  token: z.string().min(1),
  threadId: z.string().guid().optional(),
})

function noLoginRedirect(chatbotId: string | null) {
  // Path-relative `Location`: behind the ingress `req.nextUrl` resolves to an
  // in-cluster address the browser cannot reach (see `/auth/lti`).
  const search = new URLSearchParams()
  if (chatbotId) search.set('redirectTo', `/${chatbotId}`)
  const query = search.toString()
  const response = new NextResponse(null, {
    status: 307,
    headers: { location: query ? `/noLogin?${query}` : '/noLogin' },
  })
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}

// A tab opened from the frame can inherit the frame's sessionStorage fallback
// tokens; clearing them makes the new first-party cookie the only transport.
function navigateResponse(path: string) {
  return new NextResponse(
    `<!doctype html><meta charset="utf-8"><script>try { sessionStorage.removeItem('chat_participant_token'); sessionStorage.removeItem('chat_pwa_embed_token') } catch {} window.location.replace(${JSON.stringify(path).replaceAll('<', '\\u003c')})</script>`,
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    }
  )
}

/**
 * Turn a handoff token minted by `POST /api/chatbots/:id/handoff` into a
 * first-party chat session for a new top-level tab, then open the chatbot.
 */
async function handleGET(req: NextRequest, _context: unknown, log: AppLogger) {
  const chatParticipantTokenCookieName = cookieName(
    COOKIE_NAMES.CHAT_PARTICIPANT_TOKEN
  )
  const pwaEmbedSessionCookieName = cookieName(
    COOKIE_NAMES.PWA_CHAT_EMBED_SESSION
  )
  const query = querySchema.safeParse({
    token: req.nextUrl.searchParams.get('token'),
    threadId: req.nextUrl.searchParams.get('threadId') ?? undefined,
  })
  if (!query.success) {
    return noLoginRedirect(null)
  }

  let payload: ChatTabHandoffPayload
  try {
    payload = await verifyChatTabHandoffToken(query.data.token)
  } catch (error) {
    log.warn(
      {
        event: 'auth.handoff.token.rejected',
        err: toSafeError('Handoff token verification failed', error),
      },
      'Handoff token verification failed'
    )
    return noLoginRedirect(null)
  }

  const {
    sub: participantId,
    kind,
    chatbotId,
    courseId,
    learnerBinding,
  } = payload

  // Re-check access at exchange time: publication, course binding and
  // participation may have changed since the token was minted.
  const authorization = await authorizeIdentityForChatbot(
    {
      participantId,
      authMode: kind === 'guest' ? 'anonymous' : 'account',
      ...(kind === 'account' ? { pwaEmbedScope: { chatbotId, courseId } } : {}),
      ...(learnerBinding ? { learnerBinding } : {}),
    },
    chatbotId
  )
  if ('response' in authorization) {
    return noLoginRedirect(chatbotId)
  }

  const path = query.data.threadId
    ? `/${chatbotId}/threads/${query.data.threadId}`
    : `/${chatbotId}`
  const response = navigateResponse(path)

  const isProduction =
    process.env.NODE_ENV === 'production' &&
    process.env.COOKIE_DOMAIN !== '127.0.0.1'
  const cookieOptions = {
    httpOnly: true,
    ...cookieSecurityOptions({ isProduction }),
    path: '/',
  }

  try {
    if (kind === 'guest') {
      response.cookies.set(
        chatParticipantTokenCookieName,
        await signChatGuestToken(participantId, learnerBinding),
        { ...cookieOptions, maxAge: GUEST_SESSION_MAX_AGE_SECONDS }
      )
      response.cookies.set(pwaEmbedSessionCookieName, '', {
        ...cookieOptions,
        maxAge: 0,
      })
    } else {
      response.cookies.set(
        pwaEmbedSessionCookieName,
        await signPwaEmbedSessionToken({
          chatbotId,
          courseId,
          participantId,
          learnerBinding,
        }),
        { ...cookieOptions, maxAge: EMBED_SESSION_MAX_AGE_SECONDS }
      )
      // The guest cookie takes precedence in identity resolution, so a stale
      // one would replace the account identity being handed over.
      response.cookies.set(chatParticipantTokenCookieName, '', {
        ...cookieOptions,
        maxAge: 0,
      })
    }
  } catch (error) {
    log.error(
      {
        event: 'auth.handoff.session.sign_failed',
        err: toSafeError('Failed to sign the new-tab session', error),
      },
      'Failed to sign the new-tab session'
    )
    return noLoginRedirect(chatbotId)
  }

  return response
}

export const GET = createLoggedRoute('/auth/handoff', handleGET)
