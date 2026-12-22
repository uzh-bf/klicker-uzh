import { ElementStatus } from '@klicker-uzh/prisma/client'
import {
  BasePlugin,
  type PothosOutputFieldConfig,
  type SchemaTypes,
} from '@pothos/core'
import SchemaBuilder from '@pothos/core'
import { GraphQLError, type GraphQLFieldResolver } from 'graphql'
import type { Context } from './context.js'

declare global {
  export namespace PothosSchemaTypes {
    interface Plugins<Types extends SchemaTypes> {
      mcpAuthorGate: PothosMcpAuthorGatePlugin
    }
    interface SchemaBuilderOptions<Types extends SchemaTypes> {
      mcpAuthorGate: Record<string, never>
    }
    interface V3SchemaBuilderOptions<Types extends SchemaTypes> {
      mcpAuthorGate: never
    }
  }
}

/**
 * Login scope of a backend token that the authorization server issues to the
 * lecturer MCP server on behalf of a lecturer. It is never stored on a login
 * record, so it is not part of the database enum. A token with this scope
 * passes the READ_ONLY and FULL_ACCESS checks, but may only reach the root
 * fields allowlisted below, and element writes are limited to the lecturer's
 * own DRAFT elements.
 */
export const MCP_AUTHOR_SCOPE = 'MCP_AUTHOR'

// Read access needed to find courses and elements to author against. Fields
// that expose participants, responses, analytics or settings stay out.
const allowedQueryFields = new Set([
  'userProfile',
  'userTags',
  'userElements',
  'element',
  'userCourses',
  'getActiveUserCourses',
  'getAnswerCollectionsInfo',
  'getAnswerCollectionsElements',
])

// Element create and edit only; publish, delete, sharing, status changes and
// every activity lifecycle mutation stay out.
const allowedMutationFields = new Set([
  'manipulateContentElement',
  'manipulateFlashcardElement',
  'manipulateChoicesQuestion',
  'manipulateNumericalQuestion',
  'manipulateFreeTextQuestion',
  'manipulateSelectionQuestion',
  'manipulateCaseStudyQuestion',
])

// MCP scope a lecturer must have granted before the token may write.
const MCP_DRAFT_SCOPE = 'manage:draft'

type McpAuthorUser = {
  sub: string
  scope: string
  mcp_scope?: unknown
  act?: { sub?: unknown }
}

export function isMcpAuthorContext(ctx: { user?: { scope?: unknown } }) {
  return ctx.user?.scope === MCP_AUTHOR_SCOPE
}

export function isMcpAuthorRootFieldAllowed(
  parentType: string,
  fieldName: string
) {
  if (parentType === 'Query') return allowedQueryFields.has(fieldName)
  if (parentType === 'Mutation') return allowedMutationFields.has(fieldName)
  return false
}

function unauthorized() {
  return new GraphQLError('Unauthorized')
}

/**
 * Rejects an MCP_AUTHOR caller before a root field that is not allowlisted
 * runs. A token with this scope must also name the acting service in its
 * `act` claim, so a plain user token that happens to carry the scope string
 * is refused. Mutations further need the lecturer's grant of `manage:draft`
 * in the space-separated `mcp_scope` claim, so a read-only grant cannot
 * write.
 */
export function assertMcpAuthorRootField(
  ctx: Context,
  parentType: string,
  fieldName: string
) {
  if (!isMcpAuthorContext(ctx)) return
  const user = ctx.user as unknown as McpAuthorUser
  if (typeof user.act?.sub !== 'string' || user.act.sub.length === 0) {
    throw unauthorized()
  }
  if (!isMcpAuthorRootFieldAllowed(parentType, fieldName)) {
    throw unauthorized()
  }
  if (
    parentType === 'Mutation' &&
    (typeof user.mcp_scope !== 'string' ||
      !user.mcp_scope.split(' ').includes(MCP_DRAFT_SCOPE))
  ) {
    throw unauthorized()
  }
}

/**
 * Element write rules for an MCP_AUTHOR caller: a new element is always a
 * DRAFT, and an existing element may only be edited while it is a DRAFT owned
 * by the caller. Edit rights granted through sharing do not count, and an
 * edit of an element that cannot be loaded (missing or deleted) is refused.
 * Returns the status to store.
 */
export function enforceMcpAuthorElementWrite(
  ctx: { user?: { sub?: string; scope?: unknown } },
  requestedStatus: ElementStatus | null | undefined,
  edit: {
    isEdit: boolean
    existing: { ownerId: string; status: ElementStatus } | null | undefined
  }
): ElementStatus | null | undefined {
  if (!isMcpAuthorContext(ctx)) return requestedStatus
  if (requestedStatus && requestedStatus !== ElementStatus.DRAFT) {
    throw unauthorized()
  }
  if (edit.isEdit) {
    const { existing } = edit
    if (
      !existing ||
      existing.ownerId !== ctx.user?.sub ||
      existing.status !== ElementStatus.DRAFT
    ) {
      throw unauthorized()
    }
  }
  return ElementStatus.DRAFT
}

function isRootField(fieldConfig: PothosOutputFieldConfig<SchemaTypes>) {
  return ['Query', 'Mutation', 'Subscription'].includes(fieldConfig.parentType)
}

export class PothosMcpAuthorGatePlugin extends BasePlugin<SchemaTypes> {
  override wrapResolve(
    resolver: GraphQLFieldResolver<unknown, SchemaTypes['Context'], object>,
    fieldConfig: PothosOutputFieldConfig<SchemaTypes>
  ): GraphQLFieldResolver<unknown, SchemaTypes['Context'], object> {
    if (!isRootField(fieldConfig)) return resolver
    return (source, args, ctx, info) => {
      assertMcpAuthorRootField(
        ctx as Context,
        fieldConfig.parentType,
        fieldConfig.name
      )
      return resolver(source, args, ctx, info)
    }
  }

  override wrapSubscribe(
    subscriber: GraphQLFieldResolver<unknown, SchemaTypes['Context'], object>,
    fieldConfig: PothosOutputFieldConfig<SchemaTypes>
  ): GraphQLFieldResolver<unknown, SchemaTypes['Context'], object> {
    if (!isRootField(fieldConfig)) return subscriber
    return (source, args, ctx, info) => {
      assertMcpAuthorRootField(
        ctx as Context,
        fieldConfig.parentType,
        fieldConfig.name
      )
      return subscriber(source, args, ctx, info)
    }
  }
}

export const mcpAuthorGatePluginName = 'mcpAuthorGate'

// Test files re-evaluate this module while the externalized Pothos builder
// keeps its static plugin registry, so registration must be idempotent.
try {
  SchemaBuilder.registerPlugin(
    mcpAuthorGatePluginName,
    PothosMcpAuthorGatePlugin
  )
} catch {
  // Already registered by an earlier evaluation of this module.
}
