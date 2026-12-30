import hashes from '@klicker-uzh/graphql/dist/client.json'
import {
  COOKIE_NAMES,
  cookieName,
  cookieSecurityOptions,
  cookiesAvailableViaLtiProbe,
} from '@klicker-uzh/util/auth'
import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { PWA_CHAT_EMBED_QUERY_KEY } from '@/src/lib/pwaEmbedAuth'
import { configuredGraphqlEndpoint } from '@/src/lib/server/graphqlEndpoint'
import {
  findOrCreateGuestPersona,
  signChatGuestToken,
  verifyLtiToken,
} from '@/src/lib/server/ltiGuest'
import { createLoggedRoute } from '@/src/lib/server/requestLogging'
import { signPwaEmbedSessionToken } from '@/src/lib/server/pwaEmbed'
import type { AppLogger } from '@klicker-uzh/logging/node'
import { toSafeError } from '@klicker-uzh/logging/node'

const querySchema = z.object({
  jwt: z.string().min(1),
  courseId: z.string().guid(),
  chatbotId: z.string().guid(),
})

function noLoginRedirect(chatbotId: string | null) {
  // A route handler resolves `req.nextUrl` against the origin the server is
  // bound to, which behind the ingress is an in-cluster service address. An
  // absolute redirect built from it is unreachable from the browser, so the
  // refusal is issued as a path-relative `Location` that the browser resolves
  // against the origin it actually requested.
  const search = new URLSearchParams({ lti: '1' })
  if (chatbotId) search.set('redirectTo', `/${chatbotId}`)
  const response = new NextResponse(null, {
    status: 307,
    headers: { location: `/noLogin?${search.toString()}` },
  })
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')
  return response
}

// Clear previous Chat transport state before choosing this launch's identity.
function launchResponse(destination: URL) {
  const path = `${destination.pathname}${destination.search}`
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

export async function handleGET(
  req: NextRequest,
  _context: unknown,
  log: AppLogger
) {
  const { searchParams } = req.nextUrl
  const ltiTokenCookieName = cookieName(COOKIE_NAMES.LTI_TOKEN)
  const participantTokenCookieName = cookieName(COOKIE_NAMES.PARTICIPANT_TOKEN)
  const chatParticipantTokenCookieName = cookieName(
    COOKIE_NAMES.CHAT_PARTICIPANT_TOKEN
  )
  const pwaEmbedSessionCookieName = cookieName(
    COOKIE_NAMES.PWA_CHAT_EMBED_SESSION
  )

  const queryResult = querySchema.safeParse({
    jwt: searchParams.get('jwt'),
    courseId: searchParams.get('courseId'),
    chatbotId: searchParams.get('chatbotId'),
  })

  if (!queryResult.success) {
    log.warn(
      { event: 'auth.lti.query.rejected' },
      'Missing or invalid LTI auth query parameters'
    )
    return NextResponse.json(
      {
        error: 'Missing or invalid query parameters (jwt, courseId, chatbotId)',
      },
      { status: 400 }
    )
  }

  const { jwt, courseId, chatbotId } = queryResult.data

  let ltiPayload: Awaited<ReturnType<typeof verifyLtiToken>>
  try {
    ltiPayload = await verifyLtiToken(jwt)
  } catch {
    log.warn(
      {
        event: 'auth.lti.token.rejected',
        err: toSafeError('LTI JWT verification failed'),
      },
      'LTI JWT verification failed'
    )
    return noLoginRedirect(chatbotId)
  }

  if (
    ltiPayload.chatbotLaunch?.courseId !== courseId ||
    ltiPayload.chatbotLaunch?.chatbotId !== chatbotId
  ) {
    return NextResponse.json(
      { error: 'Invalid launch target' },
      { status: 403 }
    )
  }
  let decision: {
    status: 'ACCOUNT' | 'GUEST'
    participantId?: string
    participantToken?: string
  }
  try {
    const endpoint = configuredGraphqlEndpoint()
    if (!endpoint)
      return NextResponse.json({ error: 'Login unavailable' }, { status: 503 })
    const result = await fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      redirect: 'error',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'x-graphql-yoga-csrf': '1',
      },
      body: JSON.stringify({
        operationName: 'LoginParticipantForLtiChatbot',
        extensions: {
          persistedQuery: {
            version: 1,
            sha256Hash: hashes.LoginParticipantForLtiChatbot,
          },
        },
        variables: {
          signedLtiData: jwt,
          courseId,
          chatbotId,
          participantToken: req.cookies.get(participantTokenCookieName)?.value,
        },
      }),
    })
    if (!result.ok) throw new Error('Login unavailable')
    const body = await result.json()
    const parsed = z
      .object({
        status: z.enum(['ACCOUNT', 'GUEST', 'DENIED']),
        participantId: z.string().guid().nullable(),
        participantToken: z.string().nullable(),
      })
      .parse(body.data?.loginParticipantForLtiChatbot)
    if (body.errors) throw new Error('Login unavailable')
    if (parsed.status === 'DENIED') return noLoginRedirect(chatbotId)
    if (
      parsed.status === 'ACCOUNT' &&
      (!parsed.participantId || !parsed.participantToken)
    )
      throw new Error('Login unavailable')
    decision = {
      status: parsed.status,
      participantId: parsed.participantId ?? undefined,
      participantToken: parsed.participantToken ?? undefined,
    }
    if (decision.status === 'GUEST') {
      const guest = await findOrCreateGuestPersona(
        ltiPayload.sub,
        ltiPayload.scope,
        courseId
      )
      decision.participantId = guest.participantId
    }
  } catch {
    return NextResponse.json(
      { error: 'Unable to establish chatbot session' },
      { status: 503 }
    )
  }

  // Probe whether third-party cookies survived the LMS iframe context.
  // `apps/lti` sets `lti-token` with `secure; sameSite=none; domain=COOKIE_DOMAIN`;
  // browsers blocking 3p cookies (Safari ITP, Brave, Firefox total cookie protection
  // pre-141, Chrome with Tracking Protection) strip it before this request lands.
  // Mirrors the PWA pattern in `getParticipantToken.ts`.
  const cookiesAvailable = cookiesAvailableViaLtiProbe({
    [ltiTokenCookieName]: req.cookies.get(ltiTokenCookieName)?.value,
  })

  const chatbotUrl = req.nextUrl.clone()
  chatbotUrl.pathname = `/${chatbotId}`
  chatbotUrl.search = ''

  const isProduction =
    process.env.NODE_ENV === 'production' &&
    process.env.COOKIE_DOMAIN !== '127.0.0.1'

  if (decision.status === 'ACCOUNT') {
    const scopedToken = await signPwaEmbedSessionToken({
      chatbotId,
      courseId,
      participantId: decision.participantId!,
    })
    if (!cookiesAvailable)
      chatbotUrl.searchParams.set(PWA_CHAT_EMBED_QUERY_KEY, scopedToken)
    const response = launchResponse(chatbotUrl)
    response.cookies.set(ltiTokenCookieName, '', {
      ...cookieSecurityOptions({ isProduction }),
      domain: process.env.COOKIE_DOMAIN,
      path: '/',
      maxAge: 0,
    })
    response.cookies.set(chatParticipantTokenCookieName, '', {
      httpOnly: true,
      ...cookieSecurityOptions({ isProduction }),
      path: '/',
      maxAge: 0,
    })
    response.cookies.set(pwaEmbedSessionCookieName, scopedToken, {
      httpOnly: true,
      ...cookieSecurityOptions({ isProduction }),
      path: '/',
      maxAge: 12 * 60 * 60,
    })
    response.cookies.set(
      participantTokenCookieName,
      decision.participantToken!,
      {
        httpOnly: true,
        ...cookieSecurityOptions({ isProduction }),
        domain: process.env.COOKIE_DOMAIN,
        path: '/',
        maxAge: 14 * 24 * 60 * 60,
      }
    )
    return response
  }

  // Guest path. Issue chat_participant_token; never override participant_token.
  let chatGuestToken: string
  try {
    chatGuestToken = await signChatGuestToken(decision.participantId!)
  } catch {
    log.error(
      {
        event: 'auth.lti.token.sign_failed',
        err: toSafeError('Failed to sign chat guest token'),
      },
      'Failed to sign chat guest token'
    )
    return NextResponse.json(
      { error: 'Failed to create guest session' },
      { status: 500 }
    )
  }

  // sessionStorage fallback for browsers where CHIPS is not yet supported
  // (pre-Safari 26.2, Firefox <141). Hand the token off via `?_t=` query so
  // the client bootstrap (`useChatGuestTokenBootstrap`) can stuff it into
  // sessionStorage and strip the URL parameter via `router.replace`.
  if (!cookiesAvailable) chatbotUrl.searchParams.set('_t', chatGuestToken)

  const response = launchResponse(chatbotUrl)
  response.cookies.set(ltiTokenCookieName, '', {
    ...cookieSecurityOptions({ isProduction }),
    domain: process.env.COOKIE_DOMAIN,
    path: '/',
    maxAge: 0,
  })
  response.cookies.set(pwaEmbedSessionCookieName, '', {
    httpOnly: true,
    ...cookieSecurityOptions({ isProduction }),
    path: '/',
    maxAge: 0,
  })

  // Host-only cookie: no `domain` set → cookie never leaves the chat subdomain.
  // Backend GraphQL on api.<domain> never sees this token even if leaked.
  // `Partitioned` (CHIPS) lets modern browsers keep the cookie in third-party
  // iframe contexts (Chrome 114+, Edge 114+, Firefox 141+, Safari 26.2+).
  response.cookies.set(chatParticipantTokenCookieName, chatGuestToken, {
    httpOnly: true,
    ...cookieSecurityOptions({ isProduction }),
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  })

  return response
}

export const GET = createLoggedRoute('/auth/lti', handleGET)
