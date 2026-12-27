import {
  ApolloClient,
  type ApolloLink,
  from,
  HttpLink,
  InMemoryCache,
  type NormalizedCacheObject,
  type ObservableQuery,
  type OperationVariables,
  split,
} from '@apollo/client'
import { onError } from '@apollo/client/link/error'
import { createPersistedQueryLink } from '@apollo/client/link/persisted-queries'
import { RetryLink } from '@apollo/client/link/retry'
import { GraphQLWsLink } from '@apollo/client/link/subscriptions'
import hashes from '@klicker-uzh/graphql/dist/client.json'
import merge from 'deepmerge'
import { getOperationAST } from 'graphql'
import { usePregeneratedHashes } from 'graphql-codegen-persisted-query-ids/lib/apollo'
import { createClient } from 'graphql-ws'
import type { GetServerSidePropsContext } from 'next'
import Router from 'next/router'
import { useEffect, useMemo } from 'react'
import { isDeepEqual } from 'remeda'
import util from 'util'
import { nativeRoute } from './nativeRoute'
import {
  isNativeControl,
  logoutNativeSession,
  nativeAccessToken,
} from './nativeSession'

interface PageProps {
  __APOLLO_STATE__: NormalizedCacheObject
  props?: Record<string, any>
}

export const APOLLO_STATE_PROP_NAME = '__APOLLO_STATE__'

let apolloClient: ApolloClient<NormalizedCacheObject>

// Apollo can share a refetch with an older poll. Let it settle before asking
// for the server state that authorizes the next command.
export async function refetchAfterPending<T, V extends OperationVariables>(
  query: ObservableQuery<T, V>
) {
  if (query.getCurrentResult().loading) await query.refetch()
  return query.refetch()
}

function createIsomorphLink(nativeToken?: string | null) {
  const isBrowser = typeof window !== 'undefined'

  const persistedLink =
    process.env.NODE_ENV === 'development'
      ? []
      : [
          createPersistedQueryLink({
            // Same-origin GET omits Origin, which the API needs for cookie selection.
            useGETForHashedQueries:
              !isBrowser || !process.env.NEXT_PUBLIC_CONTROL_API_URL,
            // eslint-disable-next-line react-hooks/rules-of-hooks
            generateHash: usePregeneratedHashes(hashes),
          }),
        ]

  let nativeSignOut: Promise<void> | undefined
  const redirectToLogin = () => {
    const target = `/login?expired=true&redirect_to=${
      encodeURIComponent(
        window?.location?.pathname + (window?.location?.search ?? '')
      ) ?? '/'
    }`
    if (isNativeControl()) {
      if (nativeToken !== nativeAccessToken()) return
      const locale =
        new URLSearchParams(window.location.search).get('locale') ?? undefined
      nativeSignOut ??= logoutNativeSession().then(({ storageCleared }) => {
        if (nativeAccessToken()) return
        void Router.push(
          nativeRoute(
            target + (storageCleared ? '' : '&storage=unavailable'),
            locale
          )
        )
      })
      return
    }
    void Router.push(nativeRoute(target))
  }

  const errorLink = onError(({ graphQLErrors, networkError }) => {
    if (graphQLErrors)
      graphQLErrors.forEach(({ message, locations, path, extensions }) => {
        if (!isNativeControl())
          console.log(
            `[GraphQL error]: Message: ${message}, Locations: ${util.inspect(
              locations,
              false,
              null,
              true
            )}, Path: ${path}, Extensions: ${util.inspect(
              extensions,
              false,
              null,
              true
            )}`
          )

        // redirect the user to the login page on errors
        if (isBrowser && message === 'Unauthorized') {
          redirectToLogin()
        }
      })
    if (
      isBrowser &&
      isNativeControl() &&
      networkError &&
      'statusCode' in networkError &&
      networkError.statusCode === 401
    ) {
      redirectToLogin()
    }
    if (networkError && !isNativeControl())
      console.log(`[Network error]`, networkError)
  })

  let link: ApolloLink = new HttpLink({
    uri: isBrowser
      ? process.env.NEXT_PUBLIC_CONTROL_API_URL ||
        process.env.NEXT_PUBLIC_API_URL
      : process.env.API_URL_SSR ||
        process.env.NEXT_PUBLIC_API_URL_SSR ||
        process.env.NEXT_PUBLIC_API_URL,
    credentials:
      process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true' ? 'omit' : 'include',
    fetch: async (input, init) => {
      const token = isNativeControl() ? nativeToken : null
      const headers = new Headers(init?.headers)
      if (token) headers.set('Authorization', `Bearer ${token}`)
      return fetch(input, { ...init, headers })
    },
    headers: {
      'x-graphql-yoga-csrf': 'true',
    },
  })

  if (isBrowser) {
    const retryLink = new RetryLink({
      delay: {
        initial: 1000,
        max: 5000,
        jitter: true,
      },
      attempts: {
        max: 3,
        retryIf: (error, operation) =>
          !!error &&
          getOperationAST(operation.query, operation.operationName)
            ?.operation === 'query',
      },
    })

    if (process.env.NEXT_PUBLIC_CONTROL_BUNDLE === 'true') {
      return from([retryLink, errorLink, ...persistedLink, link])
    }

    const wsLink = new GraphQLWsLink(
      createClient({
        url: (process.env.NEXT_PUBLIC_API_URL as string)
          .replace('http://', 'ws://')
          .replace('https://', 'wss://'),
        // connectionParams: () => {
        //   // Note: getSession() is a placeholder function created by you
        //   const session = getSession();
        //   if (!session) {
        //     return {};
        //   }
        //   return {
        //     Authorization: `Bearer ${session.token}`,
        //   };
        // },
      })
    )

    link = split(
      ({ query, operationName }) => {
        const definition = getOperationAST(query, operationName)
        return (
          definition?.kind === 'OperationDefinition' &&
          definition.operation === 'subscription'
        )
      },
      wsLink,
      link
    )

    return from([retryLink, errorLink, ...persistedLink, link])
  }

  return from([errorLink, ...persistedLink, link])
}

// TODO: use the schema link when working on the server?
function createApolloClient(
  ctx?: GetServerSidePropsContext,
  nativeToken?: string | null
) {
  // TODO: switch to yoga link
  // const yogaLink = new YogaLink({
  //   endpoint: publicRuntimeConfig.API_URL,
  //   credentials: true
  // })

  return new ApolloClient({
    ssrMode: typeof window === 'undefined',
    link: createIsomorphLink(nativeToken),
    cache: new InMemoryCache(),
    connectToDevTools: process.env.NODE_ENV === 'development',
  })
}

export function initializeApollo(
  initialState?: NormalizedCacheObject,
  ctx?: GetServerSidePropsContext
): ApolloClient<NormalizedCacheObject> {
  const _apolloClient = apolloClient ?? createApolloClient(ctx)

  // If your page has Next.js data fetching methods that use Apollo Client, the initial state
  // gets hydrated here
  if (initialState) {
    // Get existing cache, loaded during client side data fetching
    const existingCache = _apolloClient.extract()

    // Merge the initialState from getStaticProps/getServerSideProps in the existing cache
    const data = merge(existingCache, initialState, {
      // combine arrays using object equality (like in sets)
      arrayMerge: (destinationArray, sourceArray) => [
        ...sourceArray,
        ...destinationArray.filter((d) =>
          sourceArray.every((s) => !isDeepEqual(d, s))
        ),
      ],
    })

    // Restore the cache with the merged data
    _apolloClient.cache.restore(data)
  }
  // For SSG and SSR always create a new Apollo Client
  if (typeof window === 'undefined') return _apolloClient
  // Create the Apollo Client once in the client
  if (!apolloClient) apolloClient = _apolloClient

  return _apolloClient
}

export function addApolloState(
  client: ApolloClient<NormalizedCacheObject>,
  pageProps: Omit<PageProps, '__APOLLO_STATE__'>
) {
  if (pageProps?.props) {
    pageProps.props[APOLLO_STATE_PROP_NAME] = client.cache.extract()
  }

  return pageProps
}

export function useApollo(pageProps: PageProps) {
  const state = pageProps[APOLLO_STATE_PROP_NAME]
  const nativeToken = isNativeControl() ? nativeAccessToken() : null
  const store = useMemo(
    () =>
      isNativeControl()
        ? createApolloClient(undefined, nativeToken)
        : initializeApollo(state),
    [state, nativeToken]
  )
  useEffect(
    () => () => {
      if (isNativeControl()) store.stop()
    },
    [store]
  )
  return store
}
