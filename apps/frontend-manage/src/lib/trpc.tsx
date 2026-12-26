import type { AppRouter, RouterOutputs } from '@klicker-uzh/api'
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { createTRPCClient, httpBatchLink, TRPCClientError } from '@trpc/client'
import { createTRPCContext } from '@trpc/tanstack-react-query'
import Router from 'next/router'
import { type ReactNode, useState } from 'react'
import superjson from 'superjson'

export type { RouterOutputs }

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>()

const MAX_QUERY_RETRY_ATTEMPTS = 3

function getHttpStatus(error: unknown): number | undefined {
  return error instanceof TRPCClientError
    ? (error as TRPCClientError<AppRouter>).data?.httpStatus
    : undefined
}

function redirectExpiredSession(error: unknown) {
  if (getHttpStatus(error) !== 401 || window.location.pathname === '/login') {
    return
  }
  const { pathname, search } = window.location
  void Router.push(
    `/login?expired=true&redirect_to=${encodeURIComponent(pathname + search)}`
  )
}

function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: redirectExpiredSession }),
    mutationCache: new MutationCache({ onError: redirectExpiredSession }),
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        // A 4xx answer will not change on retry; network and server errors may.
        retry: (failureCount, error) => {
          const status = getHttpStatus(error)
          if (status !== undefined && status < 500) return false
          return failureCount < MAX_QUERY_RETRY_ATTEMPTS
        },
      },
    },
  })
}

function createClient() {
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        // The environment configures the GraphQL endpoint of the same backend.
        url: (process.env.NEXT_PUBLIC_API_URL ?? '/api/graphql').replace(
          /\/graphql\/?$/,
          '/trpc'
        ),
        transformer: superjson,
        maxItems: 10,
        // Keep inputs such as e-mail searches out of URLs and access logs.
        methodOverride: 'POST',
        headers: { 'x-klicker-csrf': 'true' },
        fetch: (url, options) =>
          fetch(url, { ...(options as RequestInit), credentials: 'include' }),
      }),
    ],
  })
}

export function ManageTRPCProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient)
  const [trpcClient] = useState(createClient)

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  )
}
