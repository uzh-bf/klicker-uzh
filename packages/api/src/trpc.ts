import type { Context } from '@klicker-uzh/graphql/dist/services.js'
import { UserLoginScope, UserRole } from '@klicker-uzh/prisma/client'
import { initTRPC, TRPCError } from '@trpc/server'
import { GraphQLError } from 'graphql'
import superjson from 'superjson'

function getServiceErrorCode(error: unknown) {
  const code = error instanceof GraphQLError ? error.extensions.code : undefined
  return typeof code === 'string' ? code : null
}

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  // Opt in to stack traces instead of tRPC's default of hiding them only when
  // NODE_ENV is exactly `production`.
  isDev: process.env.NODE_ENV === 'development',
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      // Unexpected errors can carry SQL or paths; the backend logs the cause.
      message:
        error.code === 'INTERNAL_SERVER_ERROR'
          ? 'Internal server error'
          : shape.message,
      data: { ...shape.data, serviceCode: getServiceErrorCode(error.cause) },
    }
  },
})

// Services signal expected failures as `GraphQLError` for both transports.
// Without this mapping tRPC would report every one of them as a 500.
const mapServiceErrors = t.middleware(async ({ next }) => {
  const result = await next()
  if (result.ok || !(result.error.cause instanceof GraphQLError)) return result

  const cause = result.error.cause
  const serviceCode = getServiceErrorCode(cause)
  const code =
    serviceCode === 'FORBIDDEN' ||
    serviceCode === 'NOT_FOUND' ||
    serviceCode === 'INTERNAL_SERVER_ERROR'
      ? serviceCode
      : 'BAD_REQUEST'
  throw new TRPCError({ code, message: cause.message, cause })
})

export const router = t.router

// Only audience-specific procedures are exported so that a router cannot expose
// a service without choosing one. A participant procedure must also run
// `requireParticipantAccountCompletion` after its role check, as GraphQL does.
export const userFullAccessProcedure = t.procedure
  .use(mapServiceErrors)
  .use(({ ctx, next }) => {
    const { user } = ctx
    if (!user?.sub || user.scope === UserLoginScope.OTP) {
      throw new TRPCError({ code: 'UNAUTHORIZED' })
    }
    if (user.role !== UserRole.USER && user.role !== UserRole.ADMIN) {
      throw new TRPCError({ code: 'FORBIDDEN' })
    }
    if (
      user.scope !== UserLoginScope.ACCOUNT_OWNER &&
      user.scope !== UserLoginScope.FULL_ACCESS
    ) {
      throw new TRPCError({ code: 'FORBIDDEN' })
    }
    return next({ ctx: { user } })
  })
