import { prisma } from '@klicker-uzh/prisma'
import {
  type PrismaTypes,
  UserLoginScope,
  UserRole,
} from '@klicker-uzh/prisma/client'
import SchemaBuilder from '@pothos/core'
import DirectivePlugin from '@pothos/plugin-directives'
import PrismaPlugin from '@pothos/plugin-prisma'
import ScopeAuthPlugin from '@pothos/plugin-scope-auth'
import ZodPlugin from '@pothos/plugin-zod'
import { GraphQLError } from 'graphql'
import { DateTimeResolver, JSONResolver } from 'graphql-scalars'
import { getActiveActivityTeamMember } from './lib/activityTeamMember.js'
import type {
  Context,
  ContextWithActivityTeamMember,
  ContextWithUser,
} from './lib/context.js'
import { isFeatureFlagEnabled } from './lib/featureFlags.js'
import { participantAccountGatePluginName } from './lib/participantAccountGate.js'
import './types/app.js'

const builder = new SchemaBuilder<{
  DefaultFieldNullability: false
  Directives: {
    // TEMPLATE for future directives
    // oneOf: {
    //   locations: 'INPUT_OBJECT'
    // }
  }
  Context: Context
  AuthContexts: {
    authenticated: ContextWithUser
    role: ContextWithUser
    scope: ContextWithUser
    catalyst: ContextWithUser
    aiBeta: ContextWithUser
    activityTeamMember: ContextWithActivityTeamMember
  }
  AuthScopes: {
    authenticated: boolean
    role?: UserRole
    scope?: UserLoginScope
    catalyst?: boolean
    aiBeta?: boolean
    // id of the Group Activity the anonymous team member must belong to
    activityTeamMember?: string
  }
  PrismaTypes: PrismaTypes
  Scalars: {
    Date: {
      Input: Date
      Output: Date
    }
    Json: {
      Input: any
      Output: any
    }
  }
}>({
  defaultFieldNullability: false,
  // The participant account gate registers after scope-auth so field
  // authorization runs before the data-use completion check.
  plugins: [
    ScopeAuthPlugin,
    participantAccountGatePluginName,
    PrismaPlugin,
    ZodPlugin,
    DirectivePlugin,
  ],
  prisma: {
    client: prisma,
    filterConnectionTotalCount: true,
  },
  directives: {
    useGraphQLToolsUnorderedDirectives: true,
  },
  scopeAuth: {
    // @ts-expect-error 'all' seems not to be implemented with pothos v4?
    defaultStrategy: 'all',
    authorizeOnSubscribe: true,
    unauthorizedError: () => new GraphQLError('Unauthorized'),
    authScopes: async (ctx) => ({
      authenticated: !!ctx.user?.sub && ctx.user.scope !== UserLoginScope.OTP,
      role: (role) => {
        if (role === UserRole.PARTICIPANT) {
          return ctx.user?.role === UserRole.PARTICIPANT
        } else if (role === UserRole.USER) {
          return (
            ctx.user?.role === UserRole.USER ||
            ctx.user?.role === UserRole.ADMIN
          )
        } else if (role === UserRole.ADMIN) {
          return ctx.user?.role === UserRole.ADMIN
        }

        return ctx.user?.role === role
      },
      scope: (requiredScope) => {
        switch (requiredScope) {
          case UserLoginScope.ACCOUNT_OWNER:
            return ctx?.user?.scope === UserLoginScope.ACCOUNT_OWNER

          case UserLoginScope.FULL_ACCESS:
            return (
              typeof ctx?.user?.scope === 'string' &&
              (ctx.user.scope === UserLoginScope.ACCOUNT_OWNER ||
                ctx.user.scope === UserLoginScope.FULL_ACCESS)
            )

          case UserLoginScope.SESSION_EXEC:
            return (
              typeof ctx?.user?.scope === 'string' &&
              (ctx.user.scope === UserLoginScope.ACCOUNT_OWNER ||
                ctx.user.scope === UserLoginScope.FULL_ACCESS ||
                ctx.user.scope === UserLoginScope.SESSION_EXEC)
            )

          case UserLoginScope.READ_ONLY:
            return (
              typeof ctx?.user?.scope === 'string' &&
              (ctx.user.scope === UserLoginScope.ACCOUNT_OWNER ||
                ctx.user.scope === UserLoginScope.FULL_ACCESS ||
                ctx.user.scope === UserLoginScope.SESSION_EXEC ||
                ctx.user.scope === UserLoginScope.READ_ONLY)
            )
        }

        return false
      },
      catalyst: ctx.user?.catalystInstitutional || ctx.user?.catalystIndividual,
      aiBeta: () =>
        ctx.user
          ? isFeatureFlagEnabled(ctx as ContextWithUser, 'ai-beta')
          : false,
      activityTeamMember: async (groupActivityId) =>
        !!groupActivityId &&
        (await getActiveActivityTeamMember(ctx, groupActivityId)) !== null,
    }),
  },
  zod: {
    validationError: (zodError) => {
      return new GraphQLError(
        zodError.issues.map((issue) => issue.message).join(', ')
      )
    },
  },
})

export const DateScalar = builder.addScalarType('Date', DateTimeResolver, {})
export const JsonScalar = builder.addScalarType('Json', JSONResolver, {})

export default builder
