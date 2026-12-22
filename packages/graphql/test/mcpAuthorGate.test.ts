import {
  ElementStatus,
  UserLoginScope,
  UserRole,
} from '@klicker-uzh/prisma/client'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import builder from '../src/builder.js'
import {
  enforceMcpAuthorElementWrite,
  MCP_AUTHOR_SCOPE,
} from '../src/lib/mcpAuthorGate.js'

// Pothos loads GraphQL through CommonJS; execute with that same module instance.
const { graphql } = createRequire(import.meta.url)(
  'graphql'
) as typeof import('graphql')

const asUserFullAccess = {
  authenticated: true,
  role: UserRole.USER,
  scope: UserLoginScope.FULL_ACCESS,
} as const

// Synthetic root fields that reuse real field names: two on the allowlist,
// two that an MCP_AUTHOR token must never reach.
builder.queryType({
  fields: (t) => ({
    userTags: t.withAuth(asUserFullAccess).string({ resolve: () => 'tags' }),
    userLogins: t.withAuth(asUserFullAccess).string({
      resolve: () => 'logins',
    }),
  }),
})
builder.mutationType({
  fields: (t) => ({
    manipulateChoicesQuestion: t.withAuth(asUserFullAccess).string({
      resolve: () => 'saved',
    }),
    deleteElement: t.withAuth(asUserFullAccess).string({
      resolve: () => 'deleted',
    }),
  }),
})
const schema = builder.toSchema()

const lecturerId = '11111111-1111-4111-8111-111111111111'

function contextFor(user: Record<string, unknown>) {
  return { user: { sub: lecturerId, role: UserRole.USER, ...user } }
}

const mcpAuthor = contextFor({
  scope: MCP_AUTHOR_SCOPE,
  mcp_scope: 'manage:read manage:draft',
  act: { sub: 'mcp-lecturer', client_id: 'https://client.example/cimd' },
})

async function run(source: string, contextValue: object) {
  return graphql({ schema, source, contextValue })
}

describe('MCP_AUTHOR gate on root fields', () => {
  it('runs allowlisted queries and mutations', async () => {
    const query = await run('{ userTags }', mcpAuthor)
    expect(query.errors).toBeUndefined()
    expect(query.data).toEqual({ userTags: 'tags' })

    const mutation = await run(
      'mutation { manipulateChoicesQuestion }',
      mcpAuthor
    )
    expect(mutation.errors).toBeUndefined()
    expect(mutation.data).toEqual({ manipulateChoicesQuestion: 'saved' })
  })

  it('refuses root fields outside the allowlist', async () => {
    const query = await run('{ userLogins }', mcpAuthor)
    expect(query.errors?.[0]?.message).toBe('Unauthorized')

    const mutation = await run('mutation { deleteElement }', mcpAuthor)
    expect(mutation.errors?.[0]?.message).toBe('Unauthorized')
  })

  it('refuses mutations under a read-only grant', async () => {
    const readOnly = contextFor({
      scope: MCP_AUTHOR_SCOPE,
      mcp_scope: 'manage:read',
      act: { sub: 'mcp-lecturer' },
    })
    const query = await run('{ userTags }', readOnly)
    expect(query.errors).toBeUndefined()

    const mutation = await run(
      'mutation { manipulateChoicesQuestion }',
      readOnly
    )
    expect(mutation.errors?.[0]?.message).toBe('Unauthorized')
  })

  it('refuses the scope without an acting service', async () => {
    const result = await run(
      '{ userTags }',
      contextFor({ scope: MCP_AUTHOR_SCOPE })
    )
    expect(result.errors?.[0]?.message).toBe('Unauthorized')
  })

  it('leaves a full-access session unrestricted', async () => {
    const result = await run(
      'mutation { deleteElement }',
      contextFor({ scope: UserLoginScope.FULL_ACCESS })
    )
    expect(result.errors).toBeUndefined()
    expect(result.data).toEqual({ deleteElement: 'deleted' })
  })
})

describe('MCP_AUTHOR element write rules', () => {
  const edit = (
    existing: { ownerId: string; status: ElementStatus } | null
  ) => ({ isEdit: true, existing })
  const mcpCtx = { user: { sub: lecturerId, scope: MCP_AUTHOR_SCOPE } }

  it('stores a new element as DRAFT', () => {
    expect(
      enforceMcpAuthorElementWrite(mcpCtx, undefined, {
        isEdit: false,
        existing: null,
      })
    ).toBe(ElementStatus.DRAFT)
    expect(
      enforceMcpAuthorElementWrite(mcpCtx, ElementStatus.DRAFT, {
        isEdit: false,
        existing: undefined,
      })
    ).toBe(ElementStatus.DRAFT)
  })

  it('refuses any status other than DRAFT', () => {
    expect(() =>
      enforceMcpAuthorElementWrite(mcpCtx, ElementStatus.READY, {
        isEdit: false,
        existing: null,
      })
    ).toThrow('Unauthorized')
  })

  it('edits only own DRAFT elements', () => {
    expect(
      enforceMcpAuthorElementWrite(
        mcpCtx,
        undefined,
        edit({
          ownerId: lecturerId,
          status: ElementStatus.DRAFT,
        })
      )
    ).toBe(ElementStatus.DRAFT)
    expect(() =>
      enforceMcpAuthorElementWrite(
        mcpCtx,
        undefined,
        edit({
          ownerId: lecturerId,
          status: ElementStatus.READY,
        })
      )
    ).toThrow('Unauthorized')
    expect(() =>
      enforceMcpAuthorElementWrite(
        mcpCtx,
        undefined,
        edit({
          ownerId: '22222222-2222-4222-8222-222222222222',
          status: ElementStatus.DRAFT,
        })
      )
    ).toThrow('Unauthorized')
    expect(() =>
      enforceMcpAuthorElementWrite(mcpCtx, undefined, edit(null))
    ).toThrow('Unauthorized')
  })

  it('passes other callers through unchanged', () => {
    const ctx = { user: { sub: lecturerId, scope: UserLoginScope.FULL_ACCESS } }
    expect(
      enforceMcpAuthorElementWrite(
        ctx,
        ElementStatus.READY,
        edit({ ownerId: 'someone-else', status: ElementStatus.READY })
      )
    ).toBe(ElementStatus.READY)
  })
})
