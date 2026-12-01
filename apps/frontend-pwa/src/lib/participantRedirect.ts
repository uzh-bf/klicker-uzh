import type { GetServerSidePropsContext } from 'next'
import { addApolloState, initializeApollo } from './apollo'
import getParticipantToken from './getParticipantToken'

export function preserveLtiQuery(
  destination: string,
  query: GetServerSidePropsContext['query']
) {
  if (typeof query.jwt !== 'string') return destination
  const separator = destination.includes('?') ? '&' : '?'
  return `${destination}${separator}${new URLSearchParams({ jwt: query.jwt })}`
}

type ParticipantAuth = Awaited<ReturnType<typeof getParticipantToken>>

// A confirmed cookie session only needs to clear a stale browser token.
export function participantSessionProps(auth: ParticipantAuth) {
  return {
    ...(auth.participantToken && !auth.cookiesAvailable
      ? { participantToken: auth.participantToken }
      : {}),
    cookiesAvailable: Boolean(auth.participantToken && auth.cookiesAvailable),
    ...(auth.tokenSource ? { tokenSource: auth.tokenSource } : {}),
  }
}

export async function participantPageProps(
  auth: ParticipantAuth,
  ctx: GetServerSidePropsContext
) {
  return {
    ...participantSessionProps(auth),
    messages: (
      await import(
        `@klicker-uzh/i18n/messages/${ctx.locale ?? ctx.defaultLocale ?? 'en'}`
      )
    ).default,
  }
}

export async function coursePageProps(
  ctx: GetServerSidePropsContext,
  courseId: string,
  props: Record<string, unknown>
) {
  const apolloClient = initializeApollo()
  const auth = await getParticipantToken({ apolloClient, courseId, ctx })
  const page = {
    props: { ...props, ...(await participantPageProps(auth, ctx)) },
  }
  return auth.participantToken ? page : addApolloState(apolloClient, page)
}

export async function participantRedirect({
  destination,
  auth,
  ctx,
  relayToServer = false,
}: {
  destination: string
  auth: ParticipantAuth
  ctx: GetServerSidePropsContext
  relayToServer?: boolean
}) {
  if (auth.participantToken) {
    return {
      props: {
        ...(await participantPageProps(auth, ctx)),
        redirectTo: destination,
        relayToServer,
      },
    }
  }

  return { redirect: { destination, permanent: false } }
}
