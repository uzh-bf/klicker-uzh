import { BlobServiceClient } from '@azure/storage-blob'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import type { FeatureFlagKey } from '@klicker-uzh/feature-flags'
import { getDefaultKBGraphDomainCatalog } from '@klicker-uzh/knowledge-graph'
import { prisma as prismaClient } from '@klicker-uzh/prisma'
import {
  AuditLogType,
  KBGraphBuildStatus,
  KBIngestionOperation,
  KBIngestionStatus,
  KBResourceMaterialType,
  KBResourceStatus,
  KBResourceType,
  PermissionLevel,
  type PrismaClient,
} from '@klicker-uzh/prisma/client'
import {
  MAX_KB_RESOURCE_COUNT,
  MAX_KB_SOURCE_SIZE_BYTES,
  MAX_KB_TOTAL_SIZE_BYTES,
} from '@klicker-uzh/types'
import { randomUUID } from 'crypto'
import { EventEmitter } from 'events'
import { readFileSync } from 'fs'
import {
  buildSchema,
  GraphQLEnumType,
  GraphQLObjectType,
  type GraphQLScalarType,
  getNamedType,
  parse,
  validate,
} from 'graphql'
import { vi } from 'vitest'
import type { ContextWithUser } from '../src/lib/context.js'

vi.mock('@/src/lib/config/toolNames', async () =>
  vi.importActual('../../../apps/chat/src/lib/config/toolNames.ts')
)
vi.mock('@/src/lib/server/mcpRuntimePolicy', async () =>
  vi.importActual('../../../apps/chat/src/lib/server/mcpRuntimePolicy.ts')
)
const { resolveMcpScope } = await vi.importActual<{
  resolveMcpScope: (
    configurations: readonly unknown[],
    selectedMode: string,
    effectiveConfigurations: readonly unknown[]
  ) => string[] | undefined
}>('../../../apps/chat/src/services/mcpScope.ts')

import {
  attachKbToChatbot,
  confirmKbFileReplacement,
  confirmKbFileUpload,
  createKb,
  createKbUrlResource,
  deleteKb,
  deleteKbResource,
  deleteKbResources,
  detachKbFromChatbot,
  getKb,
  getKbChatbotBindings,
  getKbImportedSourcesConnection,
  getKbKnowledgeGraphConfig,
  getKbKnowledgeGraphDomainConfig,
  getKbKnowledgeGraphNeighbors,
  getKbKnowledgeGraphOverview,
  getKbResourceIngestionRuns,
  getKbResourcesConnection,
  getUserKbsConnection,
  ingestAllKbResources,
  ingestKbResource,
  rebuildKbKnowledgeGraph,
  requestKbFileReplacement,
  requestKbFileUpload,
  searchKbKnowledgeGraph,
  setKbKnowledgeGraphEnabled,
  updateKb,
  updateKbResourceMaterialType,
} from '../src/services/knowledge.js'
import { getChatbotsInfo } from '../src/services/chatbots.js'
import { revokeObjectAccess, shareObject } from '../src/services/sharing.js'
import { seedCourse, testCleanup, testInitialization } from './helpers.js'

const previousManageAiEnvironment = vi.hoisted(() => {
  const previousGrowthbookEnvironment = process.env.GROWTHBOOK_ENV
  const previousFeatureFlagsForcedOn = process.env.FEATURE_FLAGS_FORCED_ON
  process.env.GROWTHBOOK_ENV = 'development'
  process.env.FEATURE_FLAGS_FORCED_ON = 'ai-beta'

  return {
    previousGrowthbookEnvironment,
    previousFeatureFlagsForcedOn,
  }
})

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

function legacyUrlResources(kbId: string, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    kbId,
    type: KBResourceType.URL,
    title: `Legacy URL ${index}`,
    sourceUrl: `https://example.com/legacy-${index}`,
  }))
}

/**
 * Denies one admission for a single actor while the shared fixture keeps the
 * others. The refusal is the actor's, not the deployment's, so the same request
 * on the original context still succeeds. An evaluator that is absent or fails
 * is covered by `featureFlagAccess.test.ts`, because every gate shares the same
 * fail-closed helper.
 */
function withDeniedFeatureFlag(
  ctx: ContextWithUser,
  deniedKey: FeatureFlagKey
): ContextWithUser {
  const evaluator = ctx.featureFlags
  return {
    ...ctx,
    featureFlags: {
      ...evaluator!,
      isEnabled: (key, attributes) =>
        key === deniedKey
          ? false
          : (evaluator?.isEnabled(key, attributes) ?? false),
    },
  }
}

function withIngestionLockAttemptSignal(
  ctx: ContextWithUser,
  onLockAttempt: () => void
): ContextWithUser {
  const prisma = ctx.prisma.$extends({
    query: {
      kBResource: {
        findFirst({ args, query }) {
          // The service resolves the resource's KB before taking row locks. The
          // signal lets the serialization test release its held transaction as
          // soon as that path begins waiting, without extending the transaction
          // or test timeout.
          onLockAttempt()
          return query(args)
        },
      },
    },
  })
  return { ...ctx, prisma: prisma as unknown as PrismaClient }
}

function withTombstonePause(
  ctx: ContextWithUser,
  model: 'kB' | 'kBResource',
  onTombstone: () => void,
  continueTombstone: Promise<void>
): ContextWithUser {
  const queryExtension = {
    async update({
      args,
      query,
    }: {
      args: { data: { deletedAt?: unknown } }
      query: (args: unknown) => Promise<unknown>
    }) {
      if (args.data.deletedAt) {
        onTombstone()
        await continueTombstone
      }
      return query(args)
    },
  }
  const prisma = ctx.prisma.$extends({
    query: (model === 'kB'
      ? { kB: queryExtension }
      : { kBResource: queryExtension }) as never,
  })
  return { ...ctx, prisma: prisma as unknown as PrismaClient }
}

function withKbBindingSnapshotPause(
  ctx: ContextWithUser,
  kbId: string,
  onSnapshot: () => void,
  continueSnapshot: Promise<void>
): ContextWithUser {
  const prisma = ctx.prisma.$extends({
    query: {
      kBChatbot: {
        async findMany({ args, query }) {
          const result = await query(args)
          if (args.where?.kbId === kbId && args.where.isEnabled === true) {
            onSnapshot()
            await continueSnapshot
          }
          return result
        },
      },
    },
  })
  return { ...ctx, prisma: prisma as unknown as PrismaClient }
}

function withLockedChatbotSignal(
  ctx: ContextWithUser,
  onLocked: () => void
): ContextWithUser {
  const prisma = ctx.prisma.$extends({
    query: {
      chatbot: {
        async findUnique({ args, query }) {
          const result = await query(args)
          // The FOR UPDATE lock precedes this read in the service. A result
          // therefore proves that the transaction acquired the chatbot row.
          if (result) onLocked()
          return result
        },
      },
    },
  })
  return { ...ctx, prisma: prisma as unknown as PrismaClient }
}

describe('Knowledge base GraphQL contract', () => {
  it('serializes aggregate byte metrics above the signed 32-bit range', () => {
    const schema = buildSchema(
      readFileSync(
        new URL('../src/public/schema.graphql', import.meta.url),
        'utf8'
      )
    )
    const fields = (
      schema.getType('KBMetrics') as GraphQLObjectType
    ).getFields()
    for (const name of [
      'visibleSizeBytes',
      'quotaSizeBytes',
      'storageLimitBytes',
      'pendingCleanupSizeBytes',
      'reservedSizeBytes',
    ]) {
      const scalar = getNamedType(fields[name]!.type) as GraphQLScalarType
      expect(scalar.serialize(4096 * 1024 * 1024)).toBe(4096 * 1024 * 1024)
    }
  })

  it('requires the resource id for ingestion', () => {
    const schema = buildSchema(
      readFileSync(
        new URL('../src/public/schema.graphql', import.meta.url),
        'utf8'
      )
    )
    const document = parse(`
      mutation {
        ingestKbResource {
          id
        }
      }
    `)

    expect(validate(schema, document).map(({ message }) => message)).toEqual([
      'Field "ingestKbResource" argument "id" of type "ID!" is required, but it was not provided.',
    ])
  })

  it('exposes complete-KB ingestion and material-category contracts', () => {
    const schema = buildSchema(
      readFileSync(
        new URL('../src/public/schema.graphql', import.meta.url),
        'utf8'
      )
    )
    const materialType = schema.getType('KBResourceMaterialType')
    const resourceConnection = schema.getType('KBResourceConnection')
    const ingestAll = schema.getMutationType()?.getFields().ingestAllKbResources
    const updateMaterialType = schema
      .getMutationType()
      ?.getFields().updateKbResourceMaterialType

    expect(materialType).toBeInstanceOf(GraphQLEnumType)
    expect(
      (materialType as GraphQLEnumType)
        .getValues()
        .map(({ name }) => name)
        .sort()
    ).toEqual(['ADMINISTRATIVE', 'COURSE_CONTENT', 'UNCLASSIFIED'])
    expect(resourceConnection).toBeInstanceOf(GraphQLObjectType)
    expect(
      (resourceConnection as GraphQLObjectType)
        .getFields()
        .needsIngestionCount!.type.toString()
    ).toBe('Int!')
    expect(
      (resourceConnection as GraphQLObjectType)
        .getFields()
        .failedIngestionCount!.type.toString()
    ).toBe('Int!')
    expect(
      (resourceConnection as GraphQLObjectType)
        .getFields()
        .inProgressCount!.type.toString()
    ).toBe('Int!')
    expect(
      ingestAll?.args.find(({ name }) => name === 'kbId')?.type.toString()
    ).toBe('ID!')
    expect(updateMaterialType?.args.map(({ name }) => name)).toEqual([
      'id',
      'materialType',
    ])
    expect(
      updateMaterialType?.args
        .find(({ name }) => name === 'materialType')
        ?.type.toString()
    ).toBe('KBResourceMaterialType!')
  })
})

describe('Integration tests for knowledge base CRUD', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let userOneCtx: ContextWithUser
  let userTwoCtx: ContextWithUser
  let nonAiCtx: ContextWithUser
  let previousBlobAccountName: string | undefined
  let previousBlobAccessKey: string | undefined
  let previousBlobAccountUrl: string | undefined
  let previousBlobInternalAccountUrl: string | undefined
  let containerName: string
  let requestedBlobName: string
  let createIfNotExists: ReturnType<typeof vi.fn>
  let blobExists: ReturnType<typeof vi.fn>
  let getBlobProperties: ReturnType<typeof vi.fn>
  let deleteBlobIfExists: ReturnType<typeof vi.fn>
  let getBlobClient: ReturnType<typeof vi.fn>
  let blobServiceUrl: string
  const graphCostEnvironmentKeys = [
    'KB_GRAPH_DISABLED',
    'KB_GRAPH_DOMAIN_CATALOG_REVISION',
    'KB_GRAPH_COST_CURRENCY',
    'KB_GRAPH_STANDARD_ESTIMATE_MINOR_UNITS',
    'KB_GRAPH_HIGH_ESTIMATE_MINOR_UNITS',
    'KB_GRAPH_MAX_COST_MINOR_UNITS',
    'KB_GRAPH_SEMESTER_QUOTA_MINOR_UNITS',
    'KB_GRAPH_COST_PRICING_VERSION',
    'KB_GRAPH_SEMESTER_KEY',
  ] as const
  let previousGraphCostEnvironment: Partial<
    Record<(typeof graphCostEnvironmentKeys)[number], string | undefined>
  >

  beforeAll(async () => {
    prisma = prismaClient
    await testCleanup(prisma)
    hatchet = {
      task: vi.fn(() => ({ runNoWait: vi.fn() })),
    } as unknown as Hatchet
    emitter = new EventEmitter()
  })

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
    if (
      previousManageAiEnvironment.previousGrowthbookEnvironment === undefined
    ) {
      delete process.env.GROWTHBOOK_ENV
    } else {
      process.env.GROWTHBOOK_ENV =
        previousManageAiEnvironment.previousGrowthbookEnvironment
    }
    if (
      previousManageAiEnvironment.previousFeatureFlagsForcedOn === undefined
    ) {
      delete process.env.FEATURE_FLAGS_FORCED_ON
    } else {
      process.env.FEATURE_FLAGS_FORCED_ON =
        previousManageAiEnvironment.previousFeatureFlagsForcedOn
    }
  })

  beforeEach(async () => {
    const initialized = await testInitialization(prisma, hatchet, emitter)
    userOneCtx = initialized.userOneCtx
    userTwoCtx = initialized.userTwoCtx
    nonAiCtx = initialized.userThreeCtx
    // The shared fixture users default to no AI entitlement. Opt both active
    // owners in and leave nonAiCtx's backing user at the default.
    await prisma.user.updateMany({
      where: { id: { in: [userOneCtx.user.sub, userTwoCtx.user.sub] } },
      data: { aiFeaturesEnabled: true },
    })
    await prisma.chatbotMCPServer.upsert({
      where: { name: 'KB' },
      create: {
        name: 'KB',
        description: 'Knowledge base retrieval',
        url: 'http://localhost:1417/mcp',
        authType: 'scope_token',
        isActive: true,
      },
      update: {
        authType: 'scope_token',
        isActive: true,
      },
    })

    previousBlobAccountName = process.env.BLOB_STORAGE_ACCOUNT_NAME
    previousBlobAccessKey = process.env.BLOB_STORAGE_ACCESS_KEY
    previousBlobAccountUrl = process.env.BLOB_STORAGE_ACCOUNT_URL
    previousBlobInternalAccountUrl =
      process.env.BLOB_STORAGE_INTERNAL_ACCOUNT_URL
    process.env.BLOB_STORAGE_ACCOUNT_NAME = 'kbtestaccount'
    process.env.BLOB_STORAGE_ACCESS_KEY = Buffer.alloc(32).toString('base64')
    delete process.env.BLOB_STORAGE_ACCOUNT_URL
    delete process.env.BLOB_STORAGE_INTERNAL_ACCOUNT_URL

    previousGraphCostEnvironment = Object.fromEntries(
      graphCostEnvironmentKeys.map((key) => [key, process.env[key]])
    )
    Object.assign(process.env, {
      KB_GRAPH_COST_CURRENCY: 'CHF',
      KB_GRAPH_STANDARD_ESTIMATE_MINOR_UNITS: '100',
      KB_GRAPH_HIGH_ESTIMATE_MINOR_UNITS: '200',
      KB_GRAPH_MAX_COST_MINOR_UNITS: '200',
      KB_GRAPH_SEMESTER_QUOTA_MINOR_UNITS: '500',
      KB_GRAPH_COST_PRICING_VERSION: 'test-v1',
      KB_GRAPH_SEMESTER_KEY: '2026-H2',
    })

    containerName = ''
    requestedBlobName = ''
    blobServiceUrl = ''
    createIfNotExists = vi.fn().mockResolvedValue({ succeeded: true })
    blobExists = vi.fn().mockResolvedValue(true)
    getBlobProperties = vi.fn().mockResolvedValue({
      contentLength: 1024,
      contentType: 'application/pdf',
    })
    deleteBlobIfExists = vi.fn().mockResolvedValue({ succeeded: true })
    const blobClient = {
      get url() {
        return `https://kbtestaccount.blob.core.windows.net/${containerName}/${requestedBlobName}`
      },
      exists: blobExists,
      getProperties: getBlobProperties,
      deleteIfExists: deleteBlobIfExists,
    }
    getBlobClient = vi.fn().mockImplementation((blobName: string) => {
      requestedBlobName = blobName
      return blobClient
    })
    const containerClient = {
      get containerName() {
        return containerName
      },
      createIfNotExists,
      getBlobClient,
    }
    vi.spyOn(
      BlobServiceClient.prototype,
      'getContainerClient'
    ).mockImplementation(function (this: BlobServiceClient, name: string) {
      blobServiceUrl = this.url
      containerName = name
      return containerClient as never
    })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    if (previousBlobAccountName === undefined) {
      delete process.env.BLOB_STORAGE_ACCOUNT_NAME
    } else {
      process.env.BLOB_STORAGE_ACCOUNT_NAME = previousBlobAccountName
    }
    if (previousBlobAccessKey === undefined) {
      delete process.env.BLOB_STORAGE_ACCESS_KEY
    } else {
      process.env.BLOB_STORAGE_ACCESS_KEY = previousBlobAccessKey
    }
    if (previousBlobAccountUrl === undefined) {
      delete process.env.BLOB_STORAGE_ACCOUNT_URL
    } else {
      process.env.BLOB_STORAGE_ACCOUNT_URL = previousBlobAccountUrl
    }
    if (previousBlobInternalAccountUrl === undefined) {
      delete process.env.BLOB_STORAGE_INTERNAL_ACCOUNT_URL
    } else {
      process.env.BLOB_STORAGE_INTERNAL_ACCOUNT_URL =
        previousBlobInternalAccountUrl
    }
    for (const key of graphCostEnvironmentKeys) {
      const value = previousGraphCostEnvironment[key]
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await testCleanup(prisma)
  })

  it('opts a new knowledge base into the graph only for owners admitted to the AI beta', async () => {
    const optedIn = await createKb({ name: 'Auto graph' }, userOneCtx)
    const manual = await createKb(
      { name: 'Manual graph' },
      withDeniedFeatureFlag(userOneCtx, 'ai-beta')
    )

    expect(optedIn.knowledgeGraphEnabled).toBe(true)
    expect(manual.knowledgeGraphEnabled).toBe(false)
  })

  it('requires graph opt-in and the rollout admission before dispatching a build', async () => {
    const kb = await createKb({ name: 'Graph controls' }, userOneCtx)
    // New knowledge bases start opted in; switching off is never gated.
    await setKbKnowledgeGraphEnabled(
      { kbId: kb.id, enabled: false },
      userOneCtx
    )
    const deniedCtx = withDeniedFeatureFlag(userOneCtx, 'ai-beta')

    await expect(
      rebuildKbKnowledgeGraph({ kbId: kb.id }, userOneCtx)
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_NOT_ENABLED' },
    })

    // Opt-in and rebuild both start new work, so both are refused before any
    // cost reservation exists, and neither leaves a state change behind.
    await expect(
      setKbKnowledgeGraphEnabled({ kbId: kb.id, enabled: true }, deniedCtx)
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DISABLED' },
    })
    await expect(
      rebuildKbKnowledgeGraph({ kbId: kb.id }, deniedCtx)
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DISABLED' },
    })
    await expect(
      prisma.kB.findUniqueOrThrow({
        where: { id: kb.id },
        select: { knowledgeGraphEnabled: true },
      })
    ).resolves.toEqual({ knowledgeGraphEnabled: false })
    await expect(
      prisma.kBGraphBuild.count({ where: { kbId: kb.id } })
    ).resolves.toBe(0)

    await setKbKnowledgeGraphEnabled({ kbId: kb.id, enabled: true }, userOneCtx)
    await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Graph source',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        sourceUrl: 'https://example.com/graph-source',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'a'.repeat(64),
      },
    })

    const config = await rebuildKbKnowledgeGraph({ kbId: kb.id }, userOneCtx)

    expect(config).toMatchObject({
      status: KBGraphBuildStatus.QUEUED,
      costConfigurationReady: true,
      estimatedCostMinorUnits: 100,
      semesterReservedMinorUnits: 100,
    })
  })

  it('fences rebuilds after an accepted but uncorrelated graph dispatch', async () => {
    const kb = await createKb({ name: 'Ambiguous graph dispatch' }, userOneCtx)
    await setKbKnowledgeGraphEnabled({ kbId: kb.id, enabled: true }, userOneCtx)
    await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Graph source',
        sourceUrl: 'https://example.com/ambiguous-graph-source',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'b'.repeat(64),
      },
    })

    const initial = await rebuildKbKnowledgeGraph({ kbId: kb.id }, userOneCtx)
    expect(initial.buildId).not.toBeNull()
    await prisma.kBGraphBuild.update({
      where: { id: initial.buildId! },
      data: {
        status: KBGraphBuildStatus.FAILED,
        errorCode: 'KB_GRAPH_DISPATCH_AMBIGUOUS',
        statusMessage:
          'The external KB graph workflow may have been accepted but could not be correlated; manual review is required.',
        finishedAt: new Date(),
      },
    })

    await expect(
      rebuildKbKnowledgeGraph({ kbId: kb.id }, userOneCtx)
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DISPATCH_AMBIGUOUS' },
    })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kb.id } })
    ).resolves.toMatchObject({ activeGraphBuildId: initial.buildId })
    await expect(
      prisma.kBGraphBuild.count({ where: { kbId: kb.id } })
    ).resolves.toBe(1)
  })

  it('rejects an unusable selection on the knowledge base and freezes the stored pair onto the build', async () => {
    const catalog = getDefaultKBGraphDomainCatalog()
    process.env.KB_GRAPH_DOMAIN_CATALOG_REVISION = catalog.revision

    // The knowledge base owns the choice, so every rejection lands where the
    // lecturer makes it instead of when a build is dispatched.
    await expect(
      createKb(
        { name: 'Partial domain', domainPolicyId: 'finance' },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DOMAIN_SELECTION_INCOMPLETE' },
    })
    await expect(
      createKb(
        {
          name: 'Unknown domain',
          domainPolicyId: 'retired-policy',
          domainPolicyVersion: 1,
          domainPolicyLanguage: 'German',
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DOMAIN_UNKNOWN_POLICY' },
    })
    await expect(
      createKb(
        {
          name: 'Unsupported version',
          domainPolicyId: 'finance',
          domainPolicyVersion: 2,
          domainPolicyLanguage: 'German',
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DOMAIN_UNSUPPORTED_VERSION' },
    })

    const kb = await createKb(
      {
        name: 'Domain-scoped graph',
        domainPolicyId: 'finance',
        domainPolicyVersion: 1,
        domainPolicyLanguage: 'German',
      },
      userOneCtx
    )
    expect(kb).toMatchObject({
      domainPolicyId: 'finance',
      domainPolicyVersion: 1,
      domainPolicyLanguage: 'German',
    })
    await setKbKnowledgeGraphEnabled({ kbId: kb.id, enabled: true }, userOneCtx)
    await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Domain graph source',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        sourceUrl: 'https://example.com/domain-graph-source',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'c'.repeat(64),
      },
    })

    // The build carries no selection of its own: it reads the stored pair and
    // freezes it, so a later change to the knowledge base cannot relabel it.
    const config = await rebuildKbKnowledgeGraph({ kbId: kb.id }, userOneCtx)
    expect(config).toMatchObject({
      domainPolicyId: 'finance',
      domainPolicyVersion: 1,
      domainPolicyLanguage: 'German',
      publishedDomainPolicyId: null,
    })
    expect(config.domainCategories).not.toBeNull()
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({
        where: { id: config.buildId! },
        select: {
          domainPolicyId: true,
          domainPolicyVersion: true,
          domainPolicyLanguage: true,
        },
      })
    ).resolves.toEqual({
      domainPolicyId: 'finance',
      domainPolicyVersion: 1,
      domainPolicyLanguage: 'German',
    })

    // The catalog revision does not stand in for the actor's rollout. An actor
    // the rollout does not admit cannot record a selection, and the capability
    // handshake advertises no options for them.
    const deniedCtx = withDeniedFeatureFlag(userOneCtx, 'ai-beta')
    await expect(
      updateKb(
        {
          id: kb.id,
          domainPolicyId: 'economics',
          domainPolicyVersion: 1,
          domainPolicyLanguage: 'German',
        },
        deniedCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DOMAIN_CAPABILITY_DISABLED' },
    })
    await expect(
      getKbKnowledgeGraphDomainConfig({ kbId: kb.id }, deniedCtx)
    ).resolves.toMatchObject({ capabilityEnabled: false, options: [] })
  })

  it('builds on the provider default when the deployment cannot honor the stored pair', async () => {
    const catalog = getDefaultKBGraphDomainCatalog()
    process.env.KB_GRAPH_DOMAIN_CATALOG_REVISION = catalog.revision
    const kb = await createKb(
      {
        name: 'Unhonorable domain graph',
        domainPolicyId: 'finance',
        domainPolicyVersion: 1,
        domainPolicyLanguage: 'German',
      },
      userOneCtx
    )
    await setKbKnowledgeGraphEnabled({ kbId: kb.id, enabled: true }, userOneCtx)
    await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Unhonorable domain source',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        sourceUrl: 'https://example.com/unhonorable-domain-source',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'e'.repeat(64),
      },
    })

    // A deployment shipping another catalog cannot honor the stored pair, and
    // the same closed gate hides the controls that would replace it. Refusing
    // would leave a knowledge base that can neither be rebuilt nor
    // reconfigured, so the build runs on the provider default instead.
    delete process.env.KB_GRAPH_DOMAIN_CATALOG_REVISION
    const config = await rebuildKbKnowledgeGraph({ kbId: kb.id }, userOneCtx)
    expect(config).toMatchObject({
      domainPolicyId: null,
      domainPolicyVersion: null,
      domainPolicyLanguage: null,
    })
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({
        where: { id: config.buildId! },
        select: {
          domainPolicyId: true,
          domainPolicyVersion: true,
          domainPolicyLanguage: true,
        },
      })
    ).resolves.toEqual({
      domainPolicyId: null,
      domainPolicyVersion: null,
      domainPolicyLanguage: null,
    })
  })

  it('records a normalized lecturer focus and refuses one the deployment cannot honor', async () => {
    const catalog = getDefaultKBGraphDomainCatalog()
    const kb = await createKb({ name: 'Focused graph' }, userOneCtx)
    await setKbKnowledgeGraphEnabled({ kbId: kb.id, enabled: true }, userOneCtx)
    await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Focused graph source',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        sourceUrl: 'https://example.com/focused-graph-source',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'd'.repeat(64),
      },
    })
    process.env.KB_GRAPH_DOMAIN_CATALOG_REVISION = catalog.revision

    // The provider refuses a longer focus, so the request fails before a cost
    // reservation exists rather than after dispatch.
    await expect(
      rebuildKbKnowledgeGraph(
        { kbId: kb.id, focusTopic: 'x'.repeat(301) },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_FOCUS_TOPIC_TOO_LONG' },
    })

    // A focus rides the same capability gate as an explicit domain, so a
    // deployment that closed the gate must not record guidance it would drop.
    delete process.env.KB_GRAPH_DOMAIN_CATALOG_REVISION
    await expect(
      rebuildKbKnowledgeGraph(
        { kbId: kb.id, focusTopic: 'Capital budgeting' },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_DOMAIN_CAPABILITY_DISABLED' },
    })

    await expect(
      prisma.kBGraphBuild.count({ where: { kbId: kb.id } })
    ).resolves.toBe(0)

    // A blank focus is no focus: the build still reserves, and it stores no
    // empty string the panel would report back as a recorded focus.
    process.env.KB_GRAPH_DOMAIN_CATALOG_REVISION = catalog.revision
    const unfocusedConfig = await rebuildKbKnowledgeGraph(
      { kbId: kb.id, focusTopic: '   ' },
      userOneCtx
    )
    expect(unfocusedConfig.focusTopic).toBeNull()

    // A supplied focus is trimmed and frozen onto the build that reports it.
    const focusedKb = await createKb({ name: 'Padded focus graph' }, userOneCtx)
    await setKbKnowledgeGraphEnabled(
      { kbId: focusedKb.id, enabled: true },
      userOneCtx
    )
    await prisma.kBResource.create({
      data: {
        kbId: focusedKb.id,
        type: KBResourceType.URL,
        title: 'Padded focus graph source',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        sourceUrl: 'https://example.com/padded-focus-graph-source',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'e'.repeat(64),
      },
    })
    const focusedConfig = await rebuildKbKnowledgeGraph(
      { kbId: focusedKb.id, focusTopic: '  Capital budgeting  ' },
      userOneCtx
    )
    expect(focusedConfig.focusTopic).toBe('Capital budgeting')
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({
        where: { id: focusedConfig.buildId! },
        select: { focusTopic: true },
      })
    ).resolves.toEqual({ focusTopic: 'Capital budgeting' })
  })

  it('builds only from course-content resources and refuses builds without any', async () => {
    const kb = await createKb({ name: 'Tagged graph sources' }, userOneCtx)
    await setKbKnowledgeGraphEnabled({ kbId: kb.id, enabled: true }, userOneCtx)
    await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Lecture script',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        sourceUrl: 'https://example.com/script',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'c'.repeat(64),
      },
    })
    await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Platform tutorial',
        materialType: KBResourceMaterialType.ADMINISTRATIVE,
        sourceUrl: 'https://example.com/tutorial',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'd'.repeat(64),
      },
    })

    const config = await rebuildKbKnowledgeGraph({ kbId: kb.id }, userOneCtx)
    const sources = await prisma.kBGraphBuildSource.findMany({
      where: { buildId: config.buildId! },
    })
    expect(sources.map(({ title }) => title)).toEqual(['Lecture script'])

    const untaggedKb = await createKb(
      { name: 'Untagged graph sources' },
      userOneCtx
    )
    await setKbKnowledgeGraphEnabled(
      { kbId: untaggedKb.id, enabled: true },
      userOneCtx
    )
    await prisma.kBResource.create({
      data: {
        kbId: untaggedKb.id,
        type: KBResourceType.URL,
        title: 'Syllabus',
        materialType: KBResourceMaterialType.ADMINISTRATIVE,
        sourceUrl: 'https://example.com/syllabus',
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: 'e'.repeat(64),
      },
    })

    await expect(
      rebuildKbKnowledgeGraph({ kbId: untaggedKb.id }, userOneCtx)
    ).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_NO_COURSE_CONTENT' },
    })
    await expect(
      prisma.kBGraphBuild.count({ where: { kbId: untaggedKb.id } })
    ).resolves.toBe(0)
  })

  it('creates and lists only the current users knowledge bases', async () => {
    const created = await createKb(
      { name: 'Finance notes', description: 'Course material' },
      userOneCtx
    )
    await createKb({ name: 'Other owner' }, userTwoCtx)

    const userKbs = (await getUserKbsConnection({}, userOneCtx)).items

    expect(userKbs).toHaveLength(1)
    expect(userKbs[0]).toMatchObject({
      id: created.id,
      name: 'Finance notes',
      description: 'Course material',
      ownerId: userOneCtx.user.sub,
    })
  })

  it('returns owned knowledge base metadata without an unbounded child list', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)

    const kb = await getKb({ id: created.id }, userOneCtx)

    expect(kb.id).toBe(created.id)
  })

  it('denies reads through a stale positive derived grant after group removal', async () => {
    const kb = await createKb({ name: 'Stale positive KB' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Synthetic source',
        sourceUrl: 'https://example.com/stale-positive',
      },
    })
    const group = await prisma.userGroup.create({
      data: {
        name: 'Stale positive group',
        ownerId: userOneCtx.user.sub,
        members: { connect: { id: userTwoCtx.user.sub } },
      },
    })
    await shareObject(
      {
        kbId: kb.id,
        permissionLevel: PermissionLevel.READ,
        userGroupId: group.id,
        propagation: false,
      },
      userOneCtx
    )
    await prisma.userGroup.update({
      where: { id: group.id },
      data: { members: { disconnect: { id: userTwoCtx.user.sub } } },
    })

    await expect(
      prisma.derivedPermission.findUnique({
        where: {
          kbId_userId: { kbId: kb.id, userId: userTwoCtx.user.sub },
        },
      })
    ).resolves.toMatchObject({ permissionLevel: PermissionLevel.READ })
    await expect(getUserKbsConnection({}, userTwoCtx)).resolves.toMatchObject({
      items: [],
      totalCount: 0,
    })
    await expect(getKb({ id: kb.id }, userTwoCtx)).rejects.toThrow(
      'KB not found'
    )
    await expect(
      getKbResourcesConnection({ kbId: kb.id }, userTwoCtx)
    ).rejects.toThrow('KB not found')
    await expect(
      getKbResourceIngestionRuns({ resourceId: resource.id }, userTwoCtx)
    ).rejects.toThrow('KB resource not found')

    const createClient = vi.fn()
    await expect(
      getKbImportedSourcesConnection({ kbId: kb.id }, userTwoCtx, {
        createClient,
      })
    ).rejects.toThrow('KB not found')
    expect(createClient).not.toHaveBeenCalled()
  })

  it('keeps list, detail and resource reads through a surviving group grant when its derived row is stale negative', async () => {
    const kb = await createKb({ name: 'Surviving group KB' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Synthetic source',
        sourceUrl: 'https://example.com/surviving-group',
      },
    })
    const group = await prisma.userGroup.create({
      data: {
        name: 'Surviving group admin',
        ownerId: userOneCtx.user.sub,
        admins: { connect: { id: userTwoCtx.user.sub } },
      },
    })
    await shareObject(
      {
        kbId: kb.id,
        permissionLevel: PermissionLevel.READ,
        userGroupId: group.id,
        propagation: false,
      },
      userOneCtx
    )
    await prisma.derivedPermission.deleteMany({
      where: { kbId: kb.id, userId: userTwoCtx.user.sub },
    })
    await expect(
      prisma.derivedPermission.count({
        where: { kbId: kb.id, userId: userTwoCtx.user.sub },
      })
    ).resolves.toBe(0)

    await expect(getUserKbsConnection({}, userTwoCtx)).resolves.toMatchObject({
      items: [
        expect.objectContaining({
          id: kb.id,
          permissionLevel: PermissionLevel.READ,
          isOwner: false,
        }),
      ],
      totalCount: 1,
    })
    await expect(getKb({ id: kb.id }, userTwoCtx)).resolves.toMatchObject({
      id: kb.id,
      permissionLevel: PermissionLevel.READ,
      isOwner: false,
    })
    await expect(
      getKbResourcesConnection({ kbId: kb.id }, userTwoCtx)
    ).resolves.toMatchObject({
      items: [expect.objectContaining({ id: resource.id })],
    })
    await expect(
      getKbResourceIngestionRuns({ resourceId: resource.id }, userTwoCtx)
    ).resolves.toEqual(expect.any(Array))
  })

  it('lists owned chatbots with their enabled knowledge base', async () => {
    const kb = await createKb({ name: 'Finance notes' }, userOneCtx)
    const otherKb = await createKb({ name: 'Other notes' }, userTwoCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    const otherCourse = await seedCourse({}, userTwoCtx)
    const otherChatbot = await prisma.chatbot.create({
      data: {
        name: 'Other tutor',
        ownerId: userTwoCtx.user.sub,
        courseId: otherCourse.id,
      },
    })
    await prisma.kBChatbot.create({
      data: { kbId: otherKb.id, chatbotId: otherChatbot.id },
    })

    const attached = await attachKbToChatbot(
      { kbId: kb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    const bindings = await getKbChatbotBindings({ kbId: kb.id }, userOneCtx)

    expect(bindings).toEqual([
      {
        chatbotId: chatbot.id,
        chatbotName: chatbot.name,
        chatbotStatus: chatbot.status,
        canAttach: true,
        enabledKbId: kb.id,
        enabledKbName: kb.name,
        enabledKbs: [
          {
            bindingId: attached.enabledKbs[0]!.bindingId,
            id: kb.id,
            name: kb.name,
            available: true,
            canEdit: true,
          },
        ],
      },
    ])
  })

  it('replaces the enabled binding and provisions only doc_query', async () => {
    const firstKb = await createKb({ name: 'First KB' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second KB' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })

    await attachKbToChatbot(
      { kbId: firstKb.id, chatbotId: chatbot.id },
      userOneCtx
    )

    const readConfigurations = () =>
      prisma.chatbotMCPConfig.findMany({
        where: { chatbotId: chatbot.id, mcpServer: { name: 'KB' } },
        include: { mcpServer: { select: { id: true, name: true } } },
        orderBy: { chatMode: 'asc' },
      })
    const expectScopedConfigurations = async (kbId: string) => {
      const configurations = await readConfigurations()
      expect(configurations).toHaveLength(2)
      expect(configurations).toEqual([
        expect.objectContaining({
          chatMode: 'explainer',
          allowedTools: ['doc_query'],
          parameters: {
            required: true,
            toolAlias: 'doc_query',
            kb_id: kbId,
          },
          isEnabled: true,
        }),
        expect.objectContaining({
          chatMode: 'tutor',
          allowedTools: ['doc_query'],
          parameters: {
            required: true,
            toolAlias: 'doc_query',
            kb_id: kbId,
          },
          isEnabled: true,
        }),
      ])
      expect(
        resolveMcpScope(
          configurations,
          'tutor',
          configurations.filter(
            (configuration) => configuration.chatMode === 'tutor'
          )
        )
      ).toEqual([kbId])
      expect(
        resolveMcpScope(
          configurations,
          'explainer',
          configurations.filter(
            (configuration) => configuration.chatMode === 'explainer'
          )
        )
      ).toEqual([kbId])
    }

    await expectScopedConfigurations(firstKb.id)

    await attachKbToChatbot(
      { kbId: secondKb.id, chatbotId: chatbot.id },
      userOneCtx
    )

    const links = await prisma.kBChatbot.findMany({
      where: { chatbotId: chatbot.id },
      orderBy: { kbId: 'asc' },
    })
    expect(links).toHaveLength(2)
    expect(links.filter(({ isEnabled }) => isEnabled)).toEqual([
      expect.objectContaining({ kbId: secondKb.id }),
    ])

    await expectScopedConfigurations(secondKb.id)
  })

  it('provisions only standard retrieval rows for approved custom modes', async () => {
    const kb = await createKb({ name: 'Case notes' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Case interview trainer',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
        systemPrompts: {
          tutor: { enabled: false },
          explainer: { enabled: false },
          quizzer: { enabled: false },
          'unapproved-mode': { description: 'Draft' },
        },
        customModeConfig: {
          modes: [
            {
              key: 'cm_approved',
              name: 'Scenario',
              description: null,
              personaText: null,
            },
          ],
        },
      },
    })
    await attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    await attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    const configurations = await prisma.chatbotMCPConfig.findMany({
      where: { chatbotId: chatbot.id, mcpServer: { name: 'KB' } },
      include: { mcpServer: { select: { id: true, name: true } } },
      orderBy: { chatMode: 'asc' },
    })
    expect(configurations).toEqual(
      ['explainer', 'tutor'].map((chatMode) =>
        expect.objectContaining({
          chatMode,
          allowedTools: ['doc_query'],
          parameters: { required: true, toolAlias: 'doc_query', kb_id: kb.id },
          isEnabled: true,
        })
      )
    )
  })

  it('reconciles approved exact bindings and disables stale legacy rows', async () => {
    const firstKb = await createKb({ name: 'First KB' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second KB' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const mode = (key: string, name: string) => ({
      key,
      name,
      description: null,
      personaText: null,
    })
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Case interview trainer',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
        // A retained prompt key does not confer participant approval.
        systemPrompts: { 'legacy-removed': { description: 'Retained prompt' } },
        customModeConfig: {
          modes: [
            mode('cm_approved', 'Scenario'),
            mode('cm_disabled', 'Optional scenario'),
            mode('Case', 'Uppercase'),
            mode('', 'Blank'),
            mode('   ', 'Whitespace'),
            mode('quizzer', 'Platform collision'),
            mode('cm_approved', 'Duplicate'),
          ],
        },
      },
    })
    const mcpServer = await prisma.chatbotMCPServer.findUniqueOrThrow({
      where: { name: 'KB' },
      select: { id: true },
    })
    await attachKbToChatbot(
      { kbId: firstKb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    await prisma.chatbotMCPConfig.createMany({
      data: [
        { chatMode: 'cm_approved', isEnabled: true },
        { chatMode: 'cm_disabled', isEnabled: false },
        { chatMode: 'Case', isEnabled: true },
        { chatMode: 'case', isEnabled: true },
        { chatMode: '', isEnabled: true },
        { chatMode: '   ', isEnabled: true },
        { chatMode: 'legacy-removed', isEnabled: true },
        { chatMode: 'quizzer', isEnabled: false },
      ].map((configuration) => ({
        ...configuration,
        chatbotId: chatbot.id,
        mcpServerId: mcpServer.id,
        allowedTools: ['doc_query'],
        parameters: {
          required: true,
          toolAlias: 'doc_query',
          kb_id: firstKb.id,
        },
      })),
    })
    await attachKbToChatbot(
      { kbId: secondKb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    const configurations = await prisma.chatbotMCPConfig.findMany({
      where: { chatbotId: chatbot.id, mcpServer: { name: 'KB' } },
      include: { mcpServer: { select: { id: true, name: true } } },
      orderBy: { chatMode: 'asc' },
    })
    expect(configurations.filter(({ isEnabled }) => isEnabled)).toEqual(
      ['Case', 'cm_approved', 'explainer', 'tutor'].map((chatMode) =>
        expect.objectContaining({
          chatMode,
          parameters: {
            required: true,
            toolAlias: 'doc_query',
            kb_id: secondKb.id,
          },
        })
      )
    )
    expect(configurations.filter(({ isEnabled }) => !isEnabled)).toEqual(
      ['', '   ', 'case', 'cm_disabled', 'legacy-removed', 'quizzer'].map(
        (chatMode) =>
          expect.objectContaining({
            chatMode,
            parameters: {
              required: true,
              toolAlias: 'doc_query',
              kb_id: firstKb.id,
            },
          })
      )
    )
    expect(
      resolveMcpScope(
        configurations.filter(({ isEnabled }) => isEnabled),
        'cm_approved',
        configurations.filter(({ chatMode }) => chatMode === 'cm_approved')
      )
    ).toEqual([secondKb.id])

    // Removing the approved key retires its exact binding on reattachment.
    await prisma.chatbot.update({
      where: { id: chatbot.id },
      data: { customModeConfig: { modes: [] } },
    })
    await attachKbToChatbot(
      { kbId: secondKb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    expect(
      await prisma.chatbotMCPConfig.findFirstOrThrow({
        where: { chatbotId: chatbot.id, chatMode: 'cm_approved' },
      })
    ).toMatchObject({ isEnabled: false })
  })

  it('reconciles an enabled quizzer binding to the replacement knowledge base', async () => {
    const firstKb = await createKb({ name: 'First KB' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second KB' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    const mcpServer = await prisma.chatbotMCPServer.findUniqueOrThrow({
      where: { name: 'KB' },
      select: { id: true },
    })

    await attachKbToChatbot(
      { kbId: firstKb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    await prisma.chatbotMCPConfig.create({
      data: {
        chatbotId: chatbot.id,
        mcpServerId: mcpServer.id,
        chatMode: 'quizzer',
        allowedTools: ['doc_query'],
        parameters: {
          required: true,
          toolAlias: 'doc_query',
          kb_id: firstKb.id,
        },
        isEnabled: true,
      },
    })

    await attachKbToChatbot(
      { kbId: secondKb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    // Re-attaching the same knowledge base cannot add rows.
    await attachKbToChatbot(
      { kbId: secondKb.id, chatbotId: chatbot.id },
      userOneCtx
    )

    const configurations = await prisma.chatbotMCPConfig.findMany({
      where: { chatbotId: chatbot.id, mcpServer: { name: 'KB' } },
      include: { mcpServer: { select: { id: true, name: true } } },
      orderBy: { chatMode: 'asc' },
    })
    expect(configurations).toEqual(
      ['explainer', 'quizzer', 'tutor'].map((chatMode) =>
        expect.objectContaining({
          chatMode,
          allowedTools: ['doc_query'],
          parameters: {
            required: true,
            toolAlias: 'doc_query',
            kb_id: secondKb.id,
          },
          isEnabled: true,
        })
      )
    )
    expect(
      resolveMcpScope(
        configurations,
        'quizzer',
        configurations.filter(
          (configuration) => configuration.chatMode === 'quizzer'
        )
      )
    ).toEqual([secondKb.id])
  })

  it('serializes concurrent replacements to one enabled binding', async () => {
    const firstKb = await createKb({ name: 'First KB' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second KB' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })

    await Promise.all([
      attachKbToChatbot(
        { kbId: firstKb.id, chatbotId: chatbot.id },
        userOneCtx
      ),
      attachKbToChatbot(
        { kbId: secondKb.id, chatbotId: chatbot.id },
        userOneCtx
      ),
    ])

    await expect(
      prisma.kBChatbot.count({
        where: { chatbotId: chatbot.id, isEnabled: true },
      })
    ).resolves.toBe(1)
  })

  it('rejects bindings across ownership boundaries', async () => {
    const kb = await createKb({ name: 'Finance notes' }, userOneCtx)
    const otherKb = await createKb({ name: 'Other notes' }, userTwoCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    const otherCourse = await seedCourse({}, userTwoCtx)
    const otherChatbot = await prisma.chatbot.create({
      data: {
        name: 'Other tutor',
        ownerId: userTwoCtx.user.sub,
        courseId: otherCourse.id,
      },
    })

    await expect(
      attachKbToChatbot({ kbId: otherKb.id, chatbotId: chatbot.id }, userOneCtx)
    ).rejects.toThrow('KB not found')
    await expect(
      attachKbToChatbot({ kbId: kb.id, chatbotId: otherChatbot.id }, userOneCtx)
    ).rejects.toThrow('Chatbot not found')
  })

  it('lets a shared chatbot editor attach a KB readable by both roles and reflects owner revocation', async () => {
    const kb = await createKb({ name: 'Shared editor KB' }, userOneCtx)
    const course = await seedCourse({}, userTwoCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Shared editor chatbot',
        ownerId: userTwoCtx.user.sub,
        courseId: course.id,
      },
    })
    await prisma.permission.createMany({
      data: [
        {
          chatbotId: chatbot.id,
          userId: userOneCtx.user.sub,
          permissionLevel: PermissionLevel.WRITE,
        },
        {
          kbId: kb.id,
          userId: userTwoCtx.user.sub,
          permissionLevel: PermissionLevel.READ,
        },
      ],
    })

    const attached = await attachKbToChatbot(
      { kbId: kb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    expect(attached.enabledKbs).toEqual([
      {
        bindingId: expect.any(String),
        id: kb.id,
        name: kb.name,
        available: true,
        canEdit: true,
      },
    ])

    await prisma.permission.deleteMany({
      where: { kbId: kb.id, userId: userTwoCtx.user.sub },
    })
    await prisma.derivedPermission.create({
      data: {
        kbId: kb.id,
        userId: userTwoCtx.user.sub,
        permissionLevel: PermissionLevel.READ,
      },
    })
    const [revoked] = (await getChatbotsInfo(userOneCtx)) ?? []
    expect(revoked?.enabledKnowledgeBases).toEqual([
      expect.objectContaining({
        id: kb.id,
        name: kb.name,
        available: false,
        canEdit: true,
      }),
    ])
    expect(revoked?.knowledgeBaseOptions).toEqual([
      { id: kb.id, name: kb.name, available: false },
    ])
    await expect(
      getKbChatbotBindings({ kbId: kb.id }, userOneCtx)
    ).resolves.toEqual([
      expect.objectContaining({ chatbotId: chatbot.id, canAttach: false }),
    ])
    await expect(
      attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    ).rejects.toMatchObject({ extensions: { code: 'KB_OWNER_READ_REQUIRED' } })

    await prisma.permission.create({
      data: {
        kbId: kb.id,
        userId: userTwoCtx.user.sub,
        permissionLevel: PermissionLevel.READ,
      },
    })
    await prisma.derivedPermission.deleteMany({
      where: { kbId: kb.id, userId: userTwoCtx.user.sub },
    })
    const [restored] = (await getChatbotsInfo(userOneCtx)) ?? []
    await expect(
      getKbChatbotBindings({ kbId: kb.id }, userOneCtx)
    ).resolves.toEqual([
      expect.objectContaining({ chatbotId: chatbot.id, canAttach: true }),
    ])
    expect(restored?.enabledKnowledgeBases).toEqual([
      expect.objectContaining({
        id: kb.id,
        name: kb.name,
        available: true,
      }),
    ])
  })

  it('uses live direct and group grants while ignoring overlapping stale derived access', async () => {
    const kb = await createKb({ name: 'Group shared KB' }, userTwoCtx)
    const course = await seedCourse({}, userTwoCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Group shared chatbot',
        ownerId: userTwoCtx.user.sub,
        courseId: course.id,
      },
    })
    const group = await prisma.userGroup.create({
      data: {
        name: 'KB chatbot collaborators',
        ownerId: userTwoCtx.user.sub,
        members: { connect: { id: userOneCtx.user.sub } },
      },
    })
    const directChatbotPermission = await prisma.permission.create({
      data: {
        chatbotId: chatbot.id,
        userId: userOneCtx.user.sub,
        permissionLevel: PermissionLevel.ADMIN,
      },
    })
    await prisma.permission.create({
      data: {
        chatbotId: chatbot.id,
        userGroupId: group.id,
        permissionLevel: PermissionLevel.WRITE,
      },
    })
    const directKbPermission = await prisma.permission.create({
      data: {
        kbId: kb.id,
        userId: userOneCtx.user.sub,
        permissionLevel: PermissionLevel.WRITE,
      },
    })
    await prisma.permission.create({
      data: {
        kbId: kb.id,
        userGroupId: group.id,
        permissionLevel: PermissionLevel.READ,
      },
    })

    await expect(
      attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    ).resolves.toMatchObject({
      enabledKbs: [expect.objectContaining({ canEdit: true })],
    })

    await prisma.permission.delete({ where: { id: directKbPermission.id } })
    await prisma.derivedPermission.create({
      data: {
        kbId: kb.id,
        userId: userOneCtx.user.sub,
        permissionLevel: PermissionLevel.ADMIN,
      },
    })
    const [projected] = (await getChatbotsInfo(userOneCtx)) ?? []
    expect(projected?.enabledKnowledgeBases).toEqual([
      expect.objectContaining({ id: kb.id, available: true, canEdit: false }),
    ])

    await prisma.permission.delete({
      where: { id: directChatbotPermission.id },
    })
    const [binding] = await getKbChatbotBindings({ kbId: kb.id }, userOneCtx)
    expect(binding).toMatchObject({
      chatbotId: chatbot.id,
      enabledKbId: kb.id,
    })
    await expect(
      detachKbFromChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    ).resolves.toBe(true)
  })

  it('requires the chatbot owner to retain KB Read when a shared editor attaches it', async () => {
    const kb = await createKb({ name: 'Editor only KB' }, userOneCtx)
    const course = await seedCourse({}, userTwoCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Owner without KB access',
        ownerId: userTwoCtx.user.sub,
        courseId: course.id,
      },
    })
    await prisma.permission.create({
      data: {
        chatbotId: chatbot.id,
        userId: userOneCtx.user.sub,
        permissionLevel: PermissionLevel.WRITE,
      },
    })

    await expect(
      attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    ).rejects.toMatchObject({
      extensions: { code: 'KB_OWNER_READ_REQUIRED' },
    })
    await expect(
      prisma.kBChatbot.count({ where: { chatbotId: chatbot.id } })
    ).resolves.toBe(0)
  })

  it('redacts an attached KB from an editor without Read and detaches it by binding handle', async () => {
    const kb = await createKb({ name: 'Hidden shared KB' }, userTwoCtx)
    const course = await seedCourse({}, userTwoCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Shared chatbot without KB access',
        ownerId: userTwoCtx.user.sub,
        courseId: course.id,
      },
    })
    const binding = await prisma.kBChatbot.create({
      data: { kbId: kb.id, chatbotId: chatbot.id, isEnabled: true },
    })
    await prisma.permission.create({
      data: {
        chatbotId: chatbot.id,
        userId: userOneCtx.user.sub,
        permissionLevel: PermissionLevel.WRITE,
      },
    })

    await expect(
      attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    ).rejects.toThrow('KB not found')
    const [projected] = (await getChatbotsInfo(userOneCtx)) ?? []
    expect(projected?.enabledKnowledgeBases).toEqual([
      {
        bindingId: binding.id,
        id: null,
        name: null,
        available: false,
        canEdit: false,
        metrics: null,
      },
    ])
    expect(projected?.knowledgeBaseOptions).toEqual([])

    await expect(
      detachKbFromChatbot(
        { bindingId: binding.id, chatbotId: chatbot.id },
        userOneCtx
      )
    ).resolves.toBe(true)
    await expect(
      prisma.kBChatbot.findUnique({ where: { id: binding.id } })
    ).resolves.toBeNull()
    await expect(
      prisma.chatbot.findUnique({ where: { id: chatbot.id } })
    ).resolves.toMatchObject({ id: chatbot.id, ownerId: userTwoCtx.user.sub })
  })

  it('fails closed when knowledge retrieval is inactive', async () => {
    const kb = await createKb({ name: 'Finance notes' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    await prisma.chatbotMCPServer.update({
      where: { name: 'KB' },
      data: { isActive: false },
    })

    await expect(
      attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    ).rejects.toThrow('Knowledge base retrieval is not configured')
    await expect(
      prisma.kBChatbot.count({ where: { chatbotId: chatbot.id } })
    ).resolves.toBe(0)
  })

  it('accepts the existing KB server row during the compatible rollout', async () => {
    const kb = await createKb({ name: 'Finance notes' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    await prisma.chatbotMCPServer.update({
      where: { name: 'KB' },
      data: {
        authType: 'bearer',
        authSecret: 'encrypted-legacy-auth-placeholder',
      },
    })

    await expect(
      attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)
    ).resolves.toMatchObject({
      chatbotId: chatbot.id,
      enabledKbId: kb.id,
    })
  })

  it('does not reactivate a previous KB when the replacement loses Read and is disconnected', async () => {
    const previous = await createKb({ name: 'Core' }, userOneCtx)
    const shared = await createKb({ name: 'Extensions' }, userTwoCtx)
    const course = await seedCourse({}, userOneCtx)
    const { id: chatbotId } = await prisma.chatbot.create({
      data: {
        name: 'Tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    const grant = await prisma.permission.create({
      data: {
        kbId: shared.id,
        userId: userOneCtx.user.sub,
        permissionLevel: PermissionLevel.READ,
      },
    })
    await attachKbToChatbot({ kbId: previous.id, chatbotId }, userOneCtx)
    const replacement = await attachKbToChatbot(
      { kbId: shared.id, chatbotId },
      userOneCtx
    )
    const bindingId = replacement.enabledKbs[0]!.bindingId
    await prisma.permission.delete({ where: { id: grant.id } })
    const [bot] = (await getChatbotsInfo(userOneCtx)) ?? []
    expect(bot?.enabledKnowledgeBases).toEqual([
      expect.objectContaining({
        bindingId,
        id: null,
        name: null,
        available: false,
      }),
    ])
    await detachKbFromChatbot({ chatbotId, bindingId }, userOneCtx)
    await expect(
      prisma.kBChatbot.findMany({
        where: { chatbotId },
        select: { kbId: true, isEnabled: true },
      })
    ).resolves.toEqual([{ kbId: previous.id, isEnabled: false }])
    await expect(
      prisma.chatbotMCPConfig.count({
        where: { chatbotId, isEnabled: true, mcpServer: { name: 'KB' } },
      })
    ).resolves.toBe(0)

    await attachKbToChatbot({ kbId: previous.id, chatbotId }, userOneCtx)
    const active = await prisma.chatbotMCPConfig.findMany({
      where: { chatbotId, isEnabled: true, mcpServer: { name: 'KB' } },
      include: { mcpServer: { select: { id: true, name: true } } },
    })
    expect(
      resolveMcpScope(
        active,
        'tutor',
        active.filter((config) => config.chatMode === 'tutor')
      )
    ).toEqual([previous.id])
  })

  it('detaches the binding and disables KB MCP configurations', async () => {
    const kb = await createKb({ name: 'Finance notes' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    await attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)

    await detachKbFromChatbot(
      { kbId: kb.id, chatbotId: chatbot.id },
      userOneCtx
    )

    await expect(
      prisma.kBChatbot.count({ where: { chatbotId: chatbot.id } })
    ).resolves.toBe(0)
    const configurations = await prisma.chatbotMCPConfig.findMany({
      where: { chatbotId: chatbot.id, mcpServer: { name: 'KB' } },
      include: { mcpServer: { select: { id: true, name: true } } },
    })
    expect(configurations).toHaveLength(2)
    expect(configurations.every(({ isEnabled }) => !isEnabled)).toBe(true)
    const enabledConfigurations = configurations.filter(
      ({ isEnabled }) => isEnabled
    )
    expect(
      resolveMcpScope(
        enabledConfigurations,
        'tutor',
        enabledConfigurations.filter(
          (configuration) => configuration.chatMode === 'tutor'
        )
      )
    ).toBeUndefined()
  })

  it('disables chatbot retrieval when its knowledge base is tombstoned', async () => {
    const kb = await createKb({ name: 'Finance notes' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    await attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)

    await deleteKb({ id: kb.id }, userOneCtx)

    await expect(
      prisma.kBChatbot.findUnique({
        where: { kbId_chatbotId: { kbId: kb.id, chatbotId: chatbot.id } },
      })
    ).resolves.toMatchObject({ isEnabled: false })
    const configurations = await prisma.chatbotMCPConfig.findMany({
      where: { chatbotId: chatbot.id, mcpServer: { name: 'KB' } },
    })
    expect(configurations).toHaveLength(2)
    expect(configurations.every(({ isEnabled }) => !isEnabled)).toBe(true)
  })

  it('preserves retrieval when another knowledge base is attached during deletion', async () => {
    const firstKb = await createKb({ name: 'First KB' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second KB' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Finance tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    await attachKbToChatbot(
      { kbId: firstKb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    const bindingSnapshotted = createDeferred<void>()
    const finishDeletion = createDeferred<void>()
    const deleteCtx = withKbBindingSnapshotPause(
      userOneCtx,
      firstKb.id,
      () => bindingSnapshotted.resolve(undefined),
      finishDeletion.promise
    )

    const deletion = deleteKb({ id: firstKb.id }, deleteCtx)
    await bindingSnapshotted.promise
    await attachKbToChatbot(
      { kbId: secondKb.id, chatbotId: chatbot.id },
      userOneCtx
    )
    finishDeletion.resolve(undefined)
    await deletion

    await expect(
      prisma.kBChatbot.findFirst({
        where: { chatbotId: chatbot.id, isEnabled: true },
        select: { kbId: true },
      })
    ).resolves.toEqual({ kbId: secondKb.id })
    const configurations = await prisma.chatbotMCPConfig.findMany({
      where: { chatbotId: chatbot.id, mcpServer: { name: 'KB' } },
    })
    expect(configurations).toHaveLength(2)
    expect(configurations.every(({ isEnabled }) => isEnabled)).toBe(true)
  })

  it('locks the knowledge base before the chatbot during concurrent deletion and attachment', async () => {
    const kb = await createKb({ name: 'Deletion lock order KB' }, userOneCtx)
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Deletion lock order chatbot',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    await attachKbToChatbot({ kbId: kb.id, chatbotId: chatbot.id }, userOneCtx)

    const deletionHoldsKb = createDeferred<void>()
    const finishDeletion = createDeferred<void>()
    const deleteCtx = withTombstonePause(
      userOneCtx,
      'kB',
      () => deletionHoldsKb.resolve(undefined),
      finishDeletion.promise
    )
    const attachmentHoldsChatbot = createDeferred<void>()
    const attachCtx = withLockedChatbotSignal(userOneCtx, () =>
      attachmentHoldsChatbot.resolve(undefined)
    )

    const deletion = deleteKb({ id: kb.id }, deleteCtx)
    await deletionHoldsKb.promise
    const attachment = attachKbToChatbot(
      { kbId: kb.id, chatbotId: chatbot.id },
      attachCtx
    )
    // The KB-first path waits on the held KB row. The bounded fallback releases
    // deletion when no chatbot lock was attempted, preserving the regression
    // check without leaving the test blocked.
    const acquiredChatbotBeforeDeletion = await Promise.race([
      attachmentHoldsChatbot.promise.then(() => true),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), 500)),
    ])
    finishDeletion.resolve(undefined)

    const [deletionResult, attachmentResult] = await Promise.allSettled([
      deletion,
      attachment,
    ])
    expect(acquiredChatbotBeforeDeletion).toBe(false)
    expect(deletionResult.status).toBe('fulfilled')
    expect(attachmentResult).toMatchObject({
      status: 'rejected',
      reason: { message: 'KB not found' },
    })
  })

  it('rejects an empty knowledge base name', async () => {
    await expect(createKb({ name: '   ' }, userOneCtx)).rejects.toThrow(
      'KB name is required'
    )

    await expect(getUserKbsConnection({}, userOneCtx)).resolves.toMatchObject({
      items: [],
    })
  })

  it('hides an owned knowledge base behind a durable tombstone', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)

    await deleteKb({ id: created.id }, userOneCtx)

    await expect(getUserKbsConnection({}, userOneCtx)).resolves.toMatchObject({
      items: [],
    })
    await expect(getKb({ id: created.id }, userOneCtx)).rejects.toThrow(
      'KB not found'
    )
    await expect(
      prisma.kB.findUnique({ where: { id: created.id } })
    ).resolves.toMatchObject({
      deletedById: userOneCtx.user.sub,
      deletedAt: expect.any(Date),
    })
  })

  it('tombstones blob resources without deleting storage synchronously', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: created.id,
        type: KBResourceType.BLOB,
        title: 'Finance notes',
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: 'd6c22240-7380-4bbf-8c7a-2f907b8e2677.pdf',
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/container/notes.pdf',
      },
    })
    const runNoWait = vi.spyOn(userOneCtx.tasks.deleteKBResource, 'runNoWait')

    await deleteKb({ id: created.id }, userOneCtx)

    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    expect(runNoWait).toHaveBeenCalledOnce()
    await expect(
      prisma.kB.findUnique({ where: { id: created.id } })
    ).resolves.toMatchObject({ deletedAt: expect.any(Date) })
    await expect(
      prisma.kBResource.findUnique({ where: { id: resource.id } })
    ).resolves.toMatchObject({
      deletedAt: expect.any(Date),
      ingestionOperation: KBIngestionOperation.DELETE,
      status: KBResourceStatus.QUEUED,
      resourceVersion: 1,
    })
  })

  it.each([
    KBResourceStatus.QUEUED,
    KBResourceStatus.PROCESSING,
  ])('does not delete a knowledge base with a %s resource', async (status) => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: created.id,
        type: KBResourceType.BLOB,
        title: 'Finance notes',
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: '83fa9dfa-d796-4f8e-868f-b87a220127b3.pdf',
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/container/notes.pdf',
        status,
      },
    })

    await expect(deleteKb({ id: created.id }, userOneCtx)).rejects.toThrow(
      'KB cannot be deleted'
    )

    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kB.findUnique({ where: { id: created.id } })
    ).resolves.toBeTruthy()
    await expect(
      prisma.kBResource.findUnique({ where: { id: resource.id } })
    ).resolves.toBeTruthy()
  })

  it('denies reads and deletion to a foreign owner without revealing existence', async () => {
    const created = await createKb({ name: 'Private notes' }, userOneCtx)

    await expect(getKb({ id: created.id }, userTwoCtx)).rejects.toThrow(
      'KB not found'
    )
    await expect(deleteKb({ id: created.id }, userTwoCtx)).rejects.toThrow(
      'KB not found'
    )
    await expect(
      prisma.kB.findUnique({ where: { id: created.id } })
    ).resolves.toBeTruthy()
  })

  it('rejects invalid file uploads and foreign knowledge bases before storage access', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)

    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'malware.exe',
          contentType: 'application/octet-stream',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).rejects.toThrow('KB file type is not supported')
    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'slides.pptx',
          contentType:
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          sizeBytes: 25 * 1024 * 1024 + 1,
        },
        userOneCtx
      )
    ).rejects.toThrow('KB file size is invalid')
    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'slides.pptx',
          contentType:
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).rejects.toThrow('KB file type is not supported')
    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'notes.md',
          contentType: 'text/plain',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).resolves.toMatchObject({ blobName: expect.stringMatching(/\.md$/) })
    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'notes.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1024,
        },
        userTwoCtx
      )
    ).rejects.toThrow('KB not found')
  })

  it('confirms delegated uploads in the owner container and refuses an outstanding ticket after revocation', async () => {
    const kb = await createKb({ name: 'Teaching team' }, userOneCtx)
    const editor = await prisma.user.findUniqueOrThrow({
      where: { id: userTwoCtx.user.sub },
      select: { shortname: true },
    })
    const grant = await shareObject(
      {
        kbId: kb.id,
        shortnameOrEmail: editor.shortname,
        permissionLevel: PermissionLevel.WRITE,
        propagation: false,
      },
      userOneCtx
    )
    expect(grant).toBeTruthy()
    const file = {
      kbId: kb.id,
      fileName: 'notes.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1024,
    }
    const confirm = (blobName: string) =>
      confirmKbFileUpload(
        {
          kbId: kb.id,
          blobName,
          title: 'Notes',
          originalFilename: file.fileName,
          mimeType: file.contentType,
          sizeBytes: file.sizeBytes,
        },
        userTwoCtx
      )
    const accepted = await requestKbFileUpload(file, userTwoCtx)
    expect(accepted.containerName).toBe(`kb-${userOneCtx.user.sub}`)
    expect(new URL(accepted.uploadSasURL).searchParams.get('sp')).toBe('c')
    const resource = await confirm(accepted.blobName)
    expect(containerName).toBe(accepted.containerName)
    expect(resource.kbId).toBe(kb.id)
    expect(resource.blobHref).toContain(`/${accepted.containerName}/`)
    await expect(confirm(accepted.blobName)).resolves.toMatchObject({
      id: resource.id,
    })
    const auditWhere = { type: AuditLogType.KB_MODIFIED, objectId: kb.id }
    await expect(
      prisma.auditLogEntry.findMany({ where: auditWhere })
    ).resolves.toEqual([
      expect.objectContaining({
        sourceUserId: userTwoCtx.user.sub,
        message: expect.stringContaining(resource.id),
      }),
    ])
    const pending = await requestKbFileUpload(file, userTwoCtx)
    await revokeObjectAccess(
      { kbId: kb.id, permissionId: grant!.permissionId },
      userOneCtx
    )
    blobExists.mockClear()
    await expect(confirm(pending.blobName)).rejects.toThrow()
    expect(blobExists).not.toHaveBeenCalled()
    expect(await prisma.auditLogEntry.count({ where: auditWhere })).toBe(1)
    expect(await prisma.kBResource.count({ where: { kbId: kb.id } })).toBe(1)
  })

  it('lets a Read collaborator inspect sources without authoring or storage access', async () => {
    const kb = await createKb({ name: 'Shared reading' }, userOneCtx)
    const source = await createKbUrlResource(
      { kbId: kb.id, title: 'Reading', url: 'https://example.com/reading' },
      userOneCtx
    )
    const reader = await prisma.user.findUniqueOrThrow({
      where: { id: userTwoCtx.user.sub },
      select: { shortname: true },
    })
    await shareObject(
      {
        kbId: kb.id,
        shortnameOrEmail: reader.shortname,
        permissionLevel: PermissionLevel.READ,
        propagation: false,
      },
      userOneCtx
    )

    const listing = await getUserKbsConnection({}, userTwoCtx)
    const owner = await prisma.user.findUniqueOrThrow({
      where: { id: userOneCtx.user.sub },
      select: { shortname: true },
    })
    const entry = listing.items.find((item) => item.id === kb.id)
    expect(entry?.ownerShortname).toBe(owner.shortname)
    expect(entry?.numSharedUsers).toBeUndefined()
    const ownListing = await getUserKbsConnection({}, userOneCtx)
    expect(
      ownListing.items.find((item) => item.id === kb.id)?.numSharedUsers
    ).toBe(1)
    expect(listing.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: kb.id,
          permissionLevel: PermissionLevel.READ,
          isOwner: false,
        }),
      ])
    )
    await expect(getKb({ id: kb.id }, userTwoCtx)).resolves.toMatchObject({
      id: kb.id,
      permissionLevel: PermissionLevel.READ,
      isOwner: false,
    })
    await expect(
      getKbResourcesConnection({ kbId: kb.id }, userTwoCtx)
    ).resolves.toMatchObject({
      items: [expect.objectContaining({ id: source.id })],
    })

    createIfNotExists.mockClear()
    await expect(
      requestKbFileUpload(
        {
          kbId: kb.id,
          fileName: 'notes.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1024,
        },
        userTwoCtx
      )
    ).rejects.toThrow('KB not found')
    expect(createIfNotExists).not.toHaveBeenCalled()
    await expect(
      createKbUrlResource(
        {
          kbId: kb.id,
          title: 'Unauthorized',
          url: 'https://example.com/unauthorized',
        },
        userTwoCtx
      )
    ).rejects.toThrow('KB not found')
    await expect(deleteKb({ id: kb.id }, userTwoCtx)).rejects.toThrow(
      'KB not found'
    )
  })

  it('issues a private blob-scoped upload ticket without creating a resource', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    process.env.BLOB_STORAGE_ACCOUNT_URL =
      'https://blob.klicker.localhost/kbtestaccount/'
    process.env.BLOB_STORAGE_INTERNAL_ACCOUNT_URL =
      'http://kb-poc-azurite:10000/kbtestaccount/'

    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )

    expect(containerName).toBe(`kb-${userOneCtx.user.sub}`)
    expect(blobServiceUrl).toBe('http://kb-poc-azurite:10000/kbtestaccount')
    expect(createIfNotExists).toHaveBeenCalledWith()
    expect(ticket.containerName).toBe(containerName)
    expect(ticket.blobName).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$/
    )
    const uploadUrl = new URL(ticket.uploadSasURL)
    expect(uploadUrl.origin).toBe('https://blob.klicker.localhost')
    expect(uploadUrl.pathname).toBe('/kbtestaccount')
    expect(uploadUrl.searchParams.get('sp')).toBe('c')
    expect(uploadUrl.searchParams.get('sr')).toBe('b')
    const expiry = Date.parse(uploadUrl.searchParams.get('se') ?? '')
    expect(expiry).toBeGreaterThan(Date.now() + 14 * 60 * 1000)
    expect(expiry).toBeLessThanOrEqual(Date.now() + 15 * 60 * 1000 + 1000)
    await expect(
      prisma.kBResource.count({ where: { kbId: created.id } })
    ).resolves.toBe(0)
    const persistedTicket = await prisma.kBUploadTicket.findUniqueOrThrow({
      where: { id: ticket.blobName.slice(0, -4) },
    })
    expect(persistedTicket).toMatchObject({
      kbId: created.id,
      blobName: ticket.blobName,
      sizeBytes: 1024,
    })
    expect(Math.abs(persistedTicket.expiresAt.getTime() - expiry)).toBeLessThan(
      1000
    )
  })

  it('does not issue an upload ticket after whole-KB deletion wins the lock', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const deletionStarted = createDeferred<void>()
    const finishDeletion = createDeferred<void>()
    const storageReady = createDeferred<void>()
    const deleteCtx = withTombstonePause(
      userOneCtx,
      'kB',
      () => deletionStarted.resolve(undefined),
      finishDeletion.promise
    )
    createIfNotExists.mockImplementationOnce(async () => {
      storageReady.resolve(undefined)
      return { succeeded: true }
    })

    const deletion = deleteKb({ id: created.id }, deleteCtx)
    await deletionStarted.promise
    const uploadRequest = requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    await storageReady.promise
    finishDeletion.resolve(undefined)

    await expect(deletion).resolves.toMatchObject({ id: created.id })
    await expect(uploadRequest).rejects.toThrow('KB not found')
    await expect(
      prisma.kBUploadTicket.count({ where: { kbId: created.id } })
    ).resolves.toBe(0)
  })

  it('reserves the final resource slot and rejects concurrent claims beyond it', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    await prisma.kBResource.createMany({
      data: Array.from({ length: MAX_KB_RESOURCE_COUNT - 1 }, (_, index) => ({
        kbId: created.id,
        type: KBResourceType.URL,
        title: `Resource ${index}`,
        sourceUrl: `https://example.com/resource-${index}`,
        sizeBytes: 1,
      })),
    })

    const requests = await Promise.allSettled([
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'first.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      ),
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'second.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      ),
    ])

    expect(
      requests.filter(({ status }) => status === 'fulfilled')
    ).toHaveLength(1)
    const rejected = requests.find(({ status }) => status === 'rejected')
    expect(rejected).toMatchObject({
      status: 'rejected',
      reason: expect.objectContaining({
        extensions: { code: 'KB_RESOURCE_LIMIT_REACHED' },
      }),
    })
    await expect(
      prisma.kBUploadTicket.count({ where: { kbId: created.id } })
    ).resolves.toBe(1)
  })

  it('reserves the final byte-quota placeholder and rejects concurrent URL claims beyond it', async () => {
    const created = await createKb({ name: 'Legacy URLs' }, userOneCtx)
    await prisma.kBResource.createMany({
      data: legacyUrlResources(created.id, 19),
    })

    const requests = await Promise.allSettled([
      createKbUrlResource(
        {
          kbId: created.id,
          title: 'First',
          url: 'https://example.com/concurrent-first',
        },
        userOneCtx
      ),
      createKbUrlResource(
        {
          kbId: created.id,
          title: 'Second',
          url: 'https://example.com/concurrent-second',
        },
        userOneCtx
      ),
    ])

    expect(
      requests.filter(({ status }) => status === 'fulfilled')
    ).toHaveLength(1)
    const rejected = requests.find(({ status }) => status === 'rejected')
    expect(rejected).toMatchObject({
      status: 'rejected',
      reason: expect.objectContaining({
        extensions: { code: 'KB_STORAGE_LIMIT_REACHED' },
      }),
    })
    await expect(
      prisma.kBResource.count({
        where: {
          kbId: created.id,
          sourceUrl: { startsWith: 'https://example.com/concurrent' },
        },
      })
    ).resolves.toBe(1)
  })

  it('retains tombstones in quota usage until hard cleanup removes them', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const rows = Array.from({ length: MAX_KB_RESOURCE_COUNT }, (_, index) => ({
      kbId: created.id,
      type: KBResourceType.URL,
      title: `Resource ${index}`,
      sourceUrl: `https://example.com/resource-${index}`,
      sizeBytes: 1,
      ...(index === 0
        ? { deletedAt: new Date(), deletedById: userOneCtx.user.sub }
        : {}),
    }))
    await prisma.kBResource.createMany({ data: rows })

    const request = () =>
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'notes.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    await expect(request()).rejects.toMatchObject({
      extensions: { code: 'KB_RESOURCE_LIMIT_REACHED' },
    })

    await prisma.kBResource.deleteMany({
      where: { kbId: created.id, deletedAt: { not: null } },
    })
    await expect(request()).resolves.toMatchObject({
      blobName: expect.stringMatching(/\.pdf$/),
    })
  })

  it('conservatively reserves 25 MiB for retained resources with unknown size', async () => {
    const created = await createKb({ name: 'Legacy URLs' }, userOneCtx)
    await prisma.kBResource.createMany({
      data: legacyUrlResources(created.id, 20),
    })

    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'notes.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_STORAGE_LIMIT_REACHED' },
    })
  })

  it('charges a URL resource its unknown-size placeholder against the byte quota', async () => {
    const atCap = await createKb({ name: 'Legacy URLs at cap' }, userOneCtx)
    await prisma.kBResource.createMany({
      data: legacyUrlResources(atCap.id, 20),
    })

    await expect(
      createKbUrlResource(
        {
          kbId: atCap.id,
          title: 'One too many',
          url: 'https://example.com/one-too-many',
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_STORAGE_LIMIT_REACHED' },
    })

    const underCap = await createKb(
      { name: 'Legacy URLs under cap' },
      userOneCtx
    )
    await prisma.kBResource.createMany({
      data: legacyUrlResources(underCap.id, 19),
    })

    await expect(
      createKbUrlResource(
        {
          kbId: underCap.id,
          title: 'Fits under cap',
          url: 'https://example.com/fits-under-cap',
        },
        userOneCtx
      )
    ).resolves.toMatchObject({
      kbId: underCap.id,
      type: KBResourceType.URL,
    })
  })

  it('counts upload reservations toward the byte quota without double counting confirmation', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    await prisma.kBResource.create({
      data: {
        kbId: created.id,
        type: KBResourceType.URL,
        title: 'Large resource',
        sourceUrl: 'https://example.com/large',
        sizeBytes: MAX_KB_TOTAL_SIZE_BYTES - 1024,
      },
    })
    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )

    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'extra.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_STORAGE_LIMIT_REACHED' },
    })

    await expect(
      confirmKbFileUpload(
        {
          kbId: created.id,
          blobName: ticket.blobName,
          title: 'Notes',
          originalFilename: 'notes.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).resolves.toMatchObject({ sizeBytes: 1024 })
    await expect(
      prisma.kBResource.aggregate({
        where: { kbId: created.id },
        _sum: { sizeBytes: true },
      })
    ).resolves.toMatchObject({
      _sum: { sizeBytes: MAX_KB_TOTAL_SIZE_BYTES },
    })
  })

  it('rejects confirmation metadata that differs from the reserved upload size', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    getBlobProperties.mockResolvedValue({
      contentLength: 2048,
      contentType: 'application/pdf',
    })

    await expect(
      confirmKbFileUpload(
        {
          kbId: created.id,
          blobName: ticket.blobName,
          title: 'Notes',
          originalFilename: 'notes.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })
    await expect(
      prisma.kBUploadTicket.findUnique({
        where: { id: ticket.blobName.slice(0, -4) },
      })
    ).resolves.toBeTruthy()
  })

  it('confirms a matching blob idempotently', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    process.env.BLOB_STORAGE_ACCOUNT_URL =
      'https://blob.klicker.localhost/kbtestaccount'
    process.env.BLOB_STORAGE_INTERNAL_ACCOUNT_URL =
      'http://kb-poc-azurite:10000/kbtestaccount'
    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    const args = {
      kbId: created.id,
      blobName: ticket.blobName,
      title: 'Finance notes',
      originalFilename: 'notes.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    }

    const runNoWait = vi.spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')

    const first = await confirmKbFileUpload(args, userOneCtx)
    const second = await confirmKbFileUpload(args, userOneCtx)
    await expect(
      confirmKbFileUpload({ ...args, title: 'Changed title' }, userOneCtx)
    ).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })

    expect(first.id).toBe(ticket.blobName.slice(0, -4))
    expect(first.blobHref).toBe(
      `https://blob.klicker.localhost/kbtestaccount/${containerName}/${ticket.blobName}`
    )
    expect(second.id).toBe(first.id)
    expect(blobExists).toHaveBeenCalledOnce()
    expect(getBlobProperties).toHaveBeenCalledOnce()
    await expect(
      prisma.kBResource.count({ where: { blobName: ticket.blobName } })
    ).resolves.toBe(1)
    await expect(
      prisma.kBUploadTicket.findUnique({ where: { id: first.id } })
    ).resolves.toBeNull()

    // Confirmation now starts ingestion immediately instead of waiting for a
    // separate manual trigger: the resource is claimed for its first upsert
    // and the same attempt id backs both the resource and its run row.
    expect(first).toMatchObject({
      status: KBResourceStatus.QUEUED,
      ingestionAttemptId: expect.any(String),
      resourceVersion: 1,
      ingestionOperation: KBIngestionOperation.UPSERT,
    })
    await expect(
      prisma.kBIngestionRun.count({
        where: { id: first.ingestionAttemptId!, resourceId: first.id },
      })
    ).resolves.toBe(1)
    expect(runNoWait).toHaveBeenCalledOnce()
    expect(runNoWait).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceId: first.id,
        resourceVersion: 1,
      })
    )

    // Closing the rollout after a confirmation succeeded must not turn a
    // client retry into a refusal: the resource exists and is already queued,
    // so the retry is asking for nothing new.
    await expect(
      confirmKbFileUpload(args, withDeniedFeatureFlag(userOneCtx, 'ai-beta'))
    ).resolves.toMatchObject({ id: first.id })
    expect(runNoWait).toHaveBeenCalledOnce()
  })

  it('leaves a confirmed upload queue-failed rather than stranded in QUEUED when dispatch is rejected', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    const runNoWait = vi
      .spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')
      .mockRejectedValueOnce(new Error('queue unavailable'))

    await expect(
      confirmKbFileUpload(
        {
          kbId: created.id,
          blobName: ticket.blobName,
          title: 'Finance notes',
          originalFilename: 'notes.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_INGESTION_QUEUE_FAILED' },
    })
    expect(runNoWait).toHaveBeenCalledOnce()

    const blobId = ticket.blobName.slice(0, -4)
    const failed = await prisma.kBResource.findUniqueOrThrow({
      where: { id: blobId },
    })
    expect(failed).toMatchObject({
      status: KBResourceStatus.FAILED,
      statusMessage: 'The ingestion operation could not be queued.',
      errorCode: 'QUEUE_DISPATCH_FAILED',
    })
    await expect(
      prisma.kBIngestionRun.findUniqueOrThrow({
        where: { id: failed.ingestionAttemptId! },
      })
    ).resolves.toMatchObject({
      status: KBIngestionStatus.FAILED,
      resourceId: blobId,
      errorCode: 'QUEUE_DISPATCH_FAILED',
    })
  })

  it('safely converts a legacy zero-size upload ticket under the KB quota lock', async () => {
    const created = await createKb({ name: 'Legacy upload' }, userOneCtx)
    const blobId = randomUUID()
    const blobName = `${blobId}.pdf`
    await prisma.kBUploadTicket.create({
      data: {
        id: blobId,
        kbId: created.id,
        blobName,
        sizeBytes: 0,
        expiresAt: new Date(Date.now() + 60_000),
      },
    })

    await expect(
      confirmKbFileUpload(
        {
          kbId: created.id,
          blobName,
          title: 'Legacy notes',
          originalFilename: 'notes.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).resolves.toMatchObject({
      id: blobId,
      sizeBytes: 1024,
    })
    await expect(
      prisma.kBUploadTicket.findUnique({ where: { id: blobId } })
    ).resolves.toBeNull()
  })

  it('rejects an expired upload ticket while preserving its blob for cleanup', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    await prisma.kBUploadTicket.update({
      where: { id: ticket.blobName.slice(0, -4) },
      data: { expiresAt: new Date(Date.now() - 1) },
    })

    await expect(
      confirmKbFileUpload(
        {
          kbId: created.id,
          blobName: ticket.blobName,
          title: 'Finance notes',
          originalFilename: 'notes.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).rejects.toThrow('KB upload ticket is invalid')
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBUploadTicket.findUnique({
        where: { id: ticket.blobName.slice(0, -4) },
      })
    ).resolves.toBeTruthy()
  })

  it('does not reveal a foreign resource through blob confirmation', async () => {
    const ownedKb = await createKb({ name: 'Owned notes' }, userOneCtx)
    const foreignKb = await createKb({ name: 'Foreign notes' }, userTwoCtx)
    const foreignBlobId = 'a38eec07-5125-40b2-a245-019d58eab5d1'
    await prisma.kBResource.create({
      data: {
        id: foreignBlobId,
        kbId: foreignKb.id,
        type: KBResourceType.BLOB,
        title: 'Foreign file',
        originalFilename: 'foreign.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: `${foreignBlobId}.pdf`,
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/foreign/foreign.pdf',
      },
    })
    blobExists.mockResolvedValue(false)

    const confirm = (blobName: string) =>
      confirmKbFileUpload(
        {
          kbId: ownedKb.id,
          blobName,
          title: 'Probe',
          originalFilename: 'probe.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )

    blobExists.mockClear()
    await expect(confirm(`${foreignBlobId}.pdf`)).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })
    await expect(
      confirm('b151cb31-064b-49c0-b53b-fe732171660f.pdf')
    ).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })
    expect(blobExists).not.toHaveBeenCalled()
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
  })

  it('rejects a delegated upload ticket from another KB before shared-storage access', async () => {
    const firstKb = await createKb({ name: 'First shared KB' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second shared KB' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: firstKb.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    blobExists.mockClear()

    await expect(
      confirmKbFileUpload(
        {
          kbId: secondKb.id,
          blobName: ticket.blobName,
          title: 'Notes',
          originalFilename: 'notes.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })
    expect(blobExists).not.toHaveBeenCalled()
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBUploadTicket.findUnique({
        where: { id: ticket.blobName.slice(0, -4) },
      })
    ).resolves.toMatchObject({ kbId: firstKb.id })
    await expect(
      prisma.kBResource.count({
        where: { kbId: { in: [firstKb.id, secondKb.id] } },
      })
    ).resolves.toBe(0)
  })

  it('does not delete the winning blob during concurrent cross-KB confirmation', async () => {
    const firstKb = await createKb({ name: 'First notes' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second notes' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: firstKb.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    const confirm = (kbId: string) =>
      confirmKbFileUpload(
        {
          kbId,
          blobName: ticket.blobName,
          title: 'Finance notes',
          originalFilename: 'notes.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
        },
        userOneCtx
      )

    const results = await Promise.allSettled([
      confirm(firstKb.id),
      confirm(secondKb.id),
    ])

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(
      1
    )
    expect(results.filter(({ status }) => status === 'rejected')).toHaveLength(
      1
    )
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBResource.count({ where: { blobName: ticket.blobName } })
    ).resolves.toBe(1)
  })

  it('does not access shared storage for a ticket from another KB', async () => {
    const firstKb = await createKb({ name: 'First notes' }, userOneCtx)
    const secondKb = await createKb({ name: 'Second notes' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: firstKb.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    const args = {
      blobName: ticket.blobName,
      title: 'Finance notes',
      originalFilename: 'notes.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    }

    const resource = await confirmKbFileUpload(
      { ...args, kbId: firstKb.id },
      userOneCtx
    )
    getBlobProperties.mockClear()
    deleteBlobIfExists.mockClear()

    await expect(
      confirmKbFileUpload(
        { ...args, kbId: secondKb.id, sizeBytes: 1025 },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })
    expect(getBlobProperties).not.toHaveBeenCalled()
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBResource.findUniqueOrThrow({ where: { id: resource.id } })
    ).resolves.toMatchObject({
      kbId: firstKb.id,
      blobName: ticket.blobName,
      sizeBytes: 1024,
    })
  })

  it('returns one resource for concurrent confirmation retries', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    const args = {
      kbId: created.id,
      blobName: ticket.blobName,
      title: 'Finance notes',
      originalFilename: 'notes.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    }

    const runNoWait = vi.spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')

    const [first, second] = await Promise.all([
      confirmKbFileUpload(args, userOneCtx),
      confirmKbFileUpload(args, userOneCtx),
    ])

    expect(second.id).toBe(first.id)
    await expect(
      prisma.kBResource.count({ where: { blobName: ticket.blobName } })
    ).resolves.toBe(1)
    // The race must dispatch ingestion exactly once: whichever call loses
    // the claim returns the winner's already-dispatched resource instead of
    // queuing a second, duplicate attempt.
    expect(runNoWait).toHaveBeenCalledOnce()
  })

  it('rejects absent blobs and leaves mismatched uploads for ticket cleanup', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const ticket = await requestKbFileUpload(
      {
        kbId: created.id,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    const args = {
      kbId: created.id,
      blobName: ticket.blobName,
      title: 'Finance notes',
      originalFilename: 'notes.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
    }
    blobExists.mockResolvedValueOnce(false)
    await expect(confirmKbFileUpload(args, userOneCtx)).rejects.toThrow(
      'KB blob was not found'
    )

    getBlobProperties.mockResolvedValue({
      contentLength: 1025,
      contentType: 'application/pdf',
    })

    await expect(confirmKbFileUpload(args, userOneCtx)).rejects.toThrow(
      'KB blob metadata is invalid'
    )
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBUploadTicket.findUnique({
        where: { id: ticket.blobName.slice(0, -4) },
      })
    ).resolves.toBeTruthy()
    await expect(
      prisma.kBResource.count({ where: { kbId: created.id } })
    ).resolves.toBe(0)
  })

  async function createReadyFileResource(kbId: string) {
    process.env.BLOB_STORAGE_ACCOUNT_URL =
      'https://blob.klicker.localhost/kbtestaccount'
    process.env.BLOB_STORAGE_INTERNAL_ACCOUNT_URL =
      'http://kb-poc-azurite:10000/kbtestaccount'
    const originalTicket = await requestKbFileUpload(
      {
        kbId,
        fileName: 'notes.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1024,
      },
      userOneCtx
    )
    const resource = await confirmKbFileUpload(
      {
        kbId,
        blobName: originalTicket.blobName,
        title: 'Finance notes',
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        materialType: KBResourceMaterialType.COURSE_CONTENT,
      },
      userOneCtx
    )
    await prisma.kBResource.update({
      where: { id: resource.id },
      data: {
        status: KBResourceStatus.READY,
        resourceVersion: 1,
        contentSha256: 'a'.repeat(64),
        activeResourceVersion: 1,
        activeContentSha256: 'a'.repeat(64),
        ingestedAt: new Date(),
      },
    })
    return { resource, originalTicket }
  }

  it('reserves replacement bytes without consuming another resource slot', async () => {
    const created = await createKb({ name: 'Quota replacement' }, userOneCtx)
    const { resource } = await createReadyFileResource(created.id)
    await prisma.kBResource.createMany({
      data: Array.from({ length: MAX_KB_RESOURCE_COUNT - 1 }, (_, index) => {
        const id = randomUUID()
        return {
          id,
          kbId: created.id,
          type: KBResourceType.BLOB,
          title: `Archive ${index}`,
          originalFilename: `archive-${index}.txt`,
          mimeType: 'text/plain',
          sizeBytes: 1,
          blobName: `${id}.txt`,
          blobHref: `https://blob.example/${id}.txt`,
        }
      }),
    })

    const ticket = await requestKbFileReplacement(
      {
        kbId: created.id,
        resourceId: resource.id,
        fileName: 'updated.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
      },
      userOneCtx
    )
    expect(new URL(ticket.uploadSasURL).searchParams.get('sp')).toBe('c')
    await expect(
      requestKbFileUpload(
        {
          kbId: created.id,
          fileName: 'extra.pdf',
          contentType: 'application/pdf',
          sizeBytes: 1,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_RESOURCE_LIMIT_REACHED' },
    })

    getBlobProperties.mockResolvedValue({
      contentLength: 2048,
      contentType: 'application/pdf',
    })
    await expect(
      confirmKbFileUpload(
        {
          kbId: created.id,
          blobName: ticket.blobName,
          title: 'Wrong confirmation path',
          originalFilename: 'updated.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })
  })

  it('replaces a file in place and immediately queues its ingestion', async () => {
    const created = await createKb({ name: 'Replaceable notes' }, userOneCtx)
    const { resource, originalTicket } = await createReadyFileResource(
      created.id
    )
    const replacementTicket = await requestKbFileReplacement(
      {
        kbId: created.id,
        resourceId: resource.id,
        fileName: 'updated.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
      },
      userOneCtx
    )
    getBlobProperties.mockResolvedValue({
      contentLength: 2048,
      contentType: 'application/pdf',
    })
    const runNoWait = vi.spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')

    const replaced = await confirmKbFileReplacement(
      {
        kbId: created.id,
        resourceId: resource.id,
        blobName: replacementTicket.blobName,
        originalFilename: 'updated.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
      },
      userOneCtx
    )

    expect(replaced).toMatchObject({
      id: resource.id,
      blobName: replacementTicket.blobName,
      originalFilename: 'updated.pdf',
      sizeBytes: 2048,
      status: KBResourceStatus.QUEUED,
      title: 'Finance notes',
      materialType: KBResourceMaterialType.COURSE_CONTENT,
      resourceVersion: 2,
      activeResourceVersion: 1,
      activeContentSha256: 'a'.repeat(64),
      contentSha256: null,
      ingestionAttemptId: expect.any(String),
    })
    expect(replaced.blobHref).toBe(
      `https://blob.klicker.localhost/kbtestaccount/${containerName}/${replacementTicket.blobName}`
    )
    expect(runNoWait).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceId: resource.id,
        blobName: replacementTicket.blobName,
        resourceVersion: 2,
      })
    )
    await expect(
      prisma.kBUploadTicket.findFirst({
        where: { blobName: replacementTicket.blobName },
      })
    ).resolves.toBeNull()
    await expect(
      prisma.kBIngestionRun.count({
        where: { resourceId: resource.id, resourceVersion: 2 },
      })
    ).resolves.toBe(1)
    expect(deleteBlobIfExists).toHaveBeenCalledOnce()
    expect(requestedBlobName).toBe(originalTicket.blobName)

    await expect(
      confirmKbFileReplacement(
        {
          kbId: created.id,
          resourceId: resource.id,
          blobName: replacementTicket.blobName,
          originalFilename: 'updated.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).resolves.toMatchObject({
      id: resource.id,
      blobName: replacementTicket.blobName,
      resourceVersion: 2,
    })
    expect(runNoWait).toHaveBeenCalledOnce()
    await expect(
      prisma.kBIngestionRun.count({
        where: { resourceId: resource.id, resourceVersion: 2 },
      })
    ).resolves.toBe(1)
  })

  it('allows multiple replacement uploads but accepts only one confirmation', async () => {
    const created = await createKb(
      { name: 'Concurrent replacement' },
      userOneCtx
    )
    const { resource } = await createReadyFileResource(created.id)
    const tickets = await Promise.all([
      requestKbFileReplacement(
        {
          kbId: created.id,
          resourceId: resource.id,
          fileName: 'first.pdf',
          contentType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      ),
      requestKbFileReplacement(
        {
          kbId: created.id,
          resourceId: resource.id,
          fileName: 'second.pdf',
          contentType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      ),
    ])
    getBlobProperties.mockResolvedValue({
      contentLength: 2048,
      contentType: 'application/pdf',
    })
    const runNoWait = vi.spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')
    const confirm = (blobName: string, originalFilename: string) =>
      confirmKbFileReplacement(
        {
          kbId: created.id,
          resourceId: resource.id,
          blobName,
          originalFilename,
          mimeType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )

    const results = await Promise.allSettled([
      confirm(tickets[0]!.blobName, 'first.pdf'),
      confirm(tickets[1]!.blobName, 'second.pdf'),
    ])

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(
      1
    )
    expect(results.filter(({ status }) => status === 'rejected')).toHaveLength(
      1
    )
    await expect(
      prisma.kBResource.findUniqueOrThrow({ where: { id: resource.id } })
    ).resolves.toMatchObject({
      resourceVersion: 2,
      status: KBResourceStatus.QUEUED,
    })
    await expect(
      prisma.kBIngestionRun.count({
        where: { resourceId: resource.id, resourceVersion: 2 },
      })
    ).resolves.toBe(1)
    expect(runNoWait).toHaveBeenCalledOnce()
  })

  it('leaves a mismatched replacement blob for ticket cleanup', async () => {
    const created = await createKb(
      { name: 'Safe replacement cleanup' },
      userOneCtx
    )
    const { resource } = await createReadyFileResource(created.id)
    const ticket = await requestKbFileReplacement(
      {
        kbId: created.id,
        resourceId: resource.id,
        fileName: 'updated.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
      },
      userOneCtx
    )
    getBlobProperties.mockResolvedValue({
      contentLength: 1025,
      contentType: 'application/pdf',
    })

    await expect(
      confirmKbFileReplacement(
        {
          kbId: created.id,
          resourceId: resource.id,
          blobName: ticket.blobName,
          originalFilename: 'updated.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).rejects.toThrow('KB blob metadata is invalid')
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBUploadTicket.findUnique({
        where: { id: ticket.blobName.slice(0, -4) },
      })
    ).resolves.toBeTruthy()
    await expect(
      prisma.kBResource.findUniqueOrThrow({ where: { id: resource.id } })
    ).resolves.toMatchObject({ blobName: resource.blobName })
  })

  it('keeps the canonical replacement retryable when queueing and cleanup fail', async () => {
    const created = await createKb(
      { name: 'Retryable replacement' },
      userOneCtx
    )
    const { resource } = await createReadyFileResource(created.id)
    const replacementTicket = await requestKbFileReplacement(
      {
        kbId: created.id,
        resourceId: resource.id,
        fileName: 'updated.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
      },
      userOneCtx
    )
    getBlobProperties.mockResolvedValue({
      contentLength: 2048,
      contentType: 'application/pdf',
    })
    const runNoWait = vi
      .spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')
      .mockRejectedValueOnce(new Error('queue unavailable'))
    deleteBlobIfExists.mockRejectedValueOnce(new Error('cleanup unavailable'))

    await expect(
      confirmKbFileReplacement(
        {
          kbId: created.id,
          resourceId: resource.id,
          blobName: replacementTicket.blobName,
          originalFilename: 'updated.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_INGESTION_QUEUE_FAILED' },
    })
    await expect(
      prisma.kBResource.findUniqueOrThrow({ where: { id: resource.id } })
    ).resolves.toMatchObject({
      blobName: replacementTicket.blobName,
      originalFilename: 'updated.pdf',
      status: KBResourceStatus.FAILED,
      resourceVersion: 2,
      activeResourceVersion: 1,
      activeContentSha256: 'a'.repeat(64),
      errorCode: 'QUEUE_DISPATCH_FAILED',
    })

    runNoWait.mockResolvedValueOnce([])
    await ingestKbResource({ id: resource.id }, userOneCtx)
    expect(runNoWait).toHaveBeenLastCalledWith(
      expect.objectContaining({
        resourceId: resource.id,
        blobName: replacementTicket.blobName,
        resourceVersion: 3,
        mimeType: 'application/pdf',
        sizeBytes: 2048,
      })
    )
  })

  it('rejects expired, foreign, and non-file replacement requests', async () => {
    const created = await createKb(
      { name: 'Validated replacement' },
      userOneCtx
    )
    const { resource, originalTicket } = await createReadyFileResource(
      created.id
    )
    const urlResource = await createKbUrlResource(
      { kbId: created.id, title: 'Website', url: 'https://example.com' },
      userOneCtx
    )
    await expect(
      requestKbFileReplacement(
        {
          kbId: created.id,
          resourceId: urlResource.id,
          fileName: 'updated.pdf',
          contentType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).rejects.toThrow('KB resource is not a file')
    const foreignKb = await createKb({ name: 'Foreign notes' }, userTwoCtx)
    await expect(
      requestKbFileReplacement(
        {
          kbId: foreignKb.id,
          resourceId: resource.id,
          fileName: 'updated.pdf',
          contentType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).rejects.toThrow('KB not found')

    const ticket = await requestKbFileReplacement(
      {
        kbId: created.id,
        resourceId: resource.id,
        fileName: 'updated.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
      },
      userOneCtx
    )
    await prisma.kBUploadTicket.updateMany({
      where: { blobName: ticket.blobName },
      data: { expiresAt: new Date(Date.now() - 1) },
    })
    await expect(
      confirmKbFileReplacement(
        {
          kbId: created.id,
          resourceId: resource.id,
          blobName: ticket.blobName,
          originalFilename: 'updated.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 2048,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_UPLOAD_TICKET_MISMATCH' },
    })
    await expect(
      prisma.kBResource.findUniqueOrThrow({ where: { id: resource.id } })
    ).resolves.toMatchObject({ blobName: originalTicket.blobName })
  })

  it('validates URL resources and denies foreign knowledge bases', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)

    await expect(
      createKbUrlResource(
        { kbId: created.id, title: 'Invalid', url: 'not-a-url' },
        userOneCtx
      )
    ).rejects.toThrow('KB resource URL is invalid')
    await expect(
      createKbUrlResource(
        { kbId: created.id, title: 'FTP', url: 'ftp://example.com/file' },
        userOneCtx
      )
    ).rejects.toThrow('KB resource URL is invalid')
    await expect(
      createKbUrlResource(
        {
          kbId: created.id,
          title: 'Private',
          url: 'http://169.254.169.254/latest/meta-data',
        },
        userOneCtx
      )
    ).rejects.toThrow('KB resource URL is invalid')
    await expect(
      createKbUrlResource(
        {
          kbId: created.id,
          title: 'Credentials',
          url: 'https://user:password@example.com/file',
        },
        userOneCtx
      )
    ).rejects.toThrow('KB resource URL is invalid')
    await expect(
      createKbUrlResource(
        {
          kbId: created.id,
          title: 'Foreign',
          url: 'https://example.com',
        },
        userTwoCtx
      )
    ).rejects.toThrow('KB not found')
  })

  it('creates and deletes an owned URL resource', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const runNoWait = vi.spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')
    const resource = await createKbUrlResource(
      {
        kbId: created.id,
        title: 'Lecture recording',
        url: 'https://video.example.com/watch?id=123',
      },
      userOneCtx
    )

    expect(resource).toMatchObject({
      kbId: created.id,
      title: 'Lecture recording',
      type: KBResourceType.URL,
      sourceUrl: 'https://video.example.com/watch?id=123',
      status: KBResourceStatus.QUEUED,
      ingestionAttemptId: expect.any(String),
      resourceVersion: 1,
      ingestionOperation: KBIngestionOperation.UPSERT,
    })
    await expect(
      prisma.kBIngestionRun.count({
        where: { id: resource.ingestionAttemptId!, resourceId: resource.id },
      })
    ).resolves.toBe(1)
    expect(runNoWait).toHaveBeenCalledOnce()
    expect(runNoWait).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceId: resource.id,
        resourceVersion: 1,
      })
    )
    await expect(
      deleteKbResource({ id: resource.id }, userTwoCtx)
    ).rejects.toThrow('KB resource not found')

    // Creation auto-starts ingestion, so the resource must settle out of
    // QUEUED before deletion is permitted; this update stands in for that
    // completed ingestion rather than exercising deletion timing itself.
    await prisma.kBResource.update({
      where: { id: resource.id },
      data: { status: KBResourceStatus.READY },
    })

    await deleteKbResource({ id: resource.id }, userOneCtx)
    await expect(
      prisma.kBResource.findUnique({ where: { id: resource.id } })
    ).resolves.toMatchObject({
      deletedById: userOneCtx.user.sub,
      deletedAt: expect.any(Date),
      ingestionOperation: KBIngestionOperation.DELETE,
      status: KBResourceStatus.QUEUED,
      resourceVersion: 2,
    })
    await expect(
      getKbResourcesConnection({ kbId: created.id }, userOneCtx)
    ).resolves.toMatchObject({ items: [] })
  })

  it('leaves a created URL resource queue-failed rather than stranded in QUEUED when dispatch is rejected', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const runNoWait = vi
      .spyOn(userOneCtx.tasks.ingestKBResource, 'runNoWait')
      .mockRejectedValueOnce(new Error('queue unavailable'))

    await expect(
      createKbUrlResource(
        {
          kbId: created.id,
          title: 'Lecture recording',
          url: 'https://video.example.com/watch?id=123',
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_INGESTION_QUEUE_FAILED' },
    })
    expect(runNoWait).toHaveBeenCalledOnce()

    const failed = await prisma.kBResource.findFirstOrThrow({
      where: { kbId: created.id },
    })
    expect(failed).toMatchObject({
      status: KBResourceStatus.FAILED,
      statusMessage: 'The ingestion operation could not be queued.',
      errorCode: 'QUEUE_DISPATCH_FAILED',
    })
    await expect(
      prisma.kBIngestionRun.findUniqueOrThrow({
        where: { id: failed.ingestionAttemptId! },
      })
    ).resolves.toMatchObject({
      status: KBIngestionStatus.FAILED,
      resourceId: failed.id,
      errorCode: 'QUEUE_DISPATCH_FAILED',
    })
  })

  it('keeps a tombstone hidden when queueing its delete task fails', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const resource = await createKbUrlResource(
      {
        kbId: created.id,
        title: 'Lecture recording',
        url: 'https://video.example.com/watch?id=123',
      },
      userOneCtx
    )
    // Creation auto-starts ingestion, so the resource must settle out of
    // QUEUED before deletion is permitted; this update stands in for that
    // completed ingestion rather than exercising deletion timing itself.
    await prisma.kBResource.update({
      where: { id: resource.id },
      data: { status: KBResourceStatus.READY },
    })
    vi.spyOn(
      userOneCtx.tasks.deleteKBResource,
      'runNoWait'
    ).mockRejectedValueOnce(new Error('queue unavailable'))

    await expect(
      deleteKbResource({ id: resource.id }, userOneCtx)
    ).resolves.toMatchObject({ id: resource.id })

    const tombstone = await prisma.kBResource.findUniqueOrThrow({
      where: { id: resource.id },
    })
    expect(tombstone).toMatchObject({
      deletedAt: expect.any(Date),
      status: KBResourceStatus.QUEUED,
      errorCode: 'DELETION_QUEUE_FAILED',
    })
    await expect(
      prisma.kBIngestionRun.findUniqueOrThrow({
        where: { id: tombstone.ingestionAttemptId! },
      })
    ).resolves.toMatchObject({
      operation: KBIngestionOperation.DELETE,
      status: KBIngestionStatus.QUEUED,
      errorCode: 'DELETION_QUEUE_FAILED',
    })
    await expect(
      getKbResourcesConnection({ kbId: created.id }, userOneCtx)
    ).resolves.toMatchObject({ items: [] })
  })

  it('returns only the five newest ingestion runs to the resource owner', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    // A direct create keeps this resource free of the automatic ingestion
    // run that the ordinary creation mutation would enqueue, so the six
    // runs seeded below are the only ones competing for the top five.
    const resource = await prisma.kBResource.create({
      data: legacyUrlResources(created.id, 1)[0]!,
    })
    const runIds = Array.from({ length: 6 }, () => randomUUID())

    for (const [index, id] of runIds.entries()) {
      await prisma.kBIngestionRun.create({
        data: {
          id,
          resourceId: resource.id,
          resourceVersion: index + 1,
          status: KBIngestionStatus.SUCCEEDED,
          createdAt: new Date(Date.UTC(2026, 6, 27, 10, index)),
        },
      })
    }

    await expect(
      getKbResourceIngestionRuns({ resourceId: resource.id }, userTwoCtx)
    ).rejects.toThrow('KB resource not found')
    await expect(
      getKbResourceIngestionRuns({ resourceId: resource.id }, userOneCtx)
    ).resolves.toMatchObject(
      runIds
        .slice(1)
        .reverse()
        .map((id, index) => ({
          id,
          resourceVersion: 6 - index,
        }))
    )
  })

  it('keeps the current lecturer attempt visible after a platform refresh', async () => {
    const kb = await createKb({ name: 'Refresh projection test' }, userOneCtx)
    const lecturerAttemptId = randomUUID()
    const platformRefreshId = randomUUID()
    const resource = await prisma.kBResource.create({
      data: {
        kbId: kb.id,
        type: KBResourceType.URL,
        title: 'Refreshable resource',
        sourceUrl: 'https://example.com/refreshable-resource',
        status: KBResourceStatus.PROCESSING,
        ingestionAttemptId: lecturerAttemptId,
        resourceVersion: 2,
      },
    })
    await prisma.kBIngestionRun.createMany({
      data: [
        {
          id: lecturerAttemptId,
          resourceId: resource.id,
          resourceVersion: 2,
          status: KBIngestionStatus.PROCESSING,
          createdAt: new Date('2026-08-01T08:00:00.000Z'),
        },
        {
          id: platformRefreshId,
          resourceId: resource.id,
          resourceVersion: 1,
          status: KBIngestionStatus.SUCCEEDED,
          externalOperationId: 'platform-refresh-operation',
          createdAt: new Date('2026-08-01T08:01:00.000Z'),
        },
      ],
    })

    await expect(
      getKbResourcesConnection({ kbId: kb.id }, userOneCtx)
    ).resolves.toMatchObject({
      items: [
        {
          id: resource.id,
          ingestionRuns: [
            { id: lecturerAttemptId, status: KBIngestionStatus.PROCESSING },
          ],
        },
      ],
    })
    await expect(
      getKbResourcesConnection(
        { kbId: kb.id, status: KBIngestionStatus.PROCESSING },
        userOneCtx
      )
    ).resolves.toMatchObject({ items: [{ id: resource.id }] })
    await expect(
      getKbResourcesConnection(
        { kbId: kb.id, status: KBIngestionStatus.SUCCEEDED },
        userOneCtx
      )
    ).resolves.toMatchObject({ items: [] })
  })

  it('defers blob storage deletion to asynchronous cleanup', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: created.id,
        type: KBResourceType.BLOB,
        title: 'Finance notes',
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: '8d2140ef-04b4-41cb-a5a9-ff25381f9fdb.pdf',
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/container/notes.pdf',
      },
    })
    await expect(
      deleteKbResource({ id: resource.id }, userOneCtx)
    ).resolves.toMatchObject({ id: resource.id })
    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBResource.findUnique({ where: { id: resource.id } })
    ).resolves.toMatchObject({ deletedAt: expect.any(Date) })
  })

  it.each([
    KBResourceStatus.QUEUED,
    KBResourceStatus.PROCESSING,
  ])('does not delete a %s blob resource', async (status) => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: created.id,
        type: KBResourceType.BLOB,
        title: 'Finance notes',
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: 'bc1b27e4-b616-4403-8223-e6e8b3136c7e.pdf',
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/container/notes.pdf',
        status,
      },
    })

    await expect(
      deleteKbResource({ id: resource.id }, userOneCtx)
    ).rejects.toThrow('KB resource cannot be deleted')

    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    await expect(
      prisma.kBResource.findUnique({ where: { id: resource.id } })
    ).resolves.toBeTruthy()
  })

  it('serializes resource deletion against a concurrent ingestion claim', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: created.id,
        type: KBResourceType.BLOB,
        title: 'Finance notes',
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: 'ad135b54-bc2a-4888-b356-631e5a76627c.pdf',
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/container/notes.pdf',
      },
    })
    const deletionStarted = createDeferred<void>()
    const finishDeletion = createDeferred<void>()
    const deleteCtx = withTombstonePause(
      userOneCtx,
      'kBResource',
      () => deletionStarted.resolve(undefined),
      finishDeletion.promise
    )
    const lockAttemptStarted = createDeferred<void>()
    const ingestCtx = withIngestionLockAttemptSignal(userOneCtx, () =>
      lockAttemptStarted.resolve(undefined)
    )
    const runNoWait = vi
      .spyOn(ingestCtx.tasks.ingestKBResource, 'runNoWait')
      .mockResolvedValue({} as never)

    const deletion = deleteKbResource({ id: resource.id }, deleteCtx)
    await deletionStarted.promise
    const ingestion = ingestKbResource({ id: resource.id }, ingestCtx).then(
      (result) => ({ status: 'resolved' as const, result }),
      (error: unknown) => ({ status: 'rejected' as const, error })
    )
    await lockAttemptStarted.promise

    expect(runNoWait).not.toHaveBeenCalled()
    finishDeletion.resolve(undefined)
    await expect(deletion).resolves.toMatchObject({ id: resource.id })
    await expect(ingestion).resolves.toMatchObject({
      status: 'rejected',
      error: { message: 'KB resource not found' },
    })

    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    expect(runNoWait).not.toHaveBeenCalled()
    await expect(
      prisma.kBResource.findUnique({ where: { id: resource.id } })
    ).resolves.toMatchObject({ deletedAt: expect.any(Date) })
  })

  it('serializes knowledge base deletion against a concurrent ingestion claim', async () => {
    const created = await createKb({ name: 'Finance notes' }, userOneCtx)
    const resource = await prisma.kBResource.create({
      data: {
        kbId: created.id,
        type: KBResourceType.BLOB,
        title: 'Finance notes',
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: '0f1320e3-0458-4874-a949-bc093be069fb.pdf',
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/container/notes.pdf',
      },
    })
    const deletionStarted = createDeferred<void>()
    const finishDeletion = createDeferred<void>()
    const deleteCtx = withTombstonePause(
      userOneCtx,
      'kB',
      () => deletionStarted.resolve(undefined),
      finishDeletion.promise
    )
    const lockAttemptStarted = createDeferred<void>()
    const ingestCtx = withIngestionLockAttemptSignal(userOneCtx, () =>
      lockAttemptStarted.resolve(undefined)
    )
    const runNoWait = vi
      .spyOn(ingestCtx.tasks.ingestKBResource, 'runNoWait')
      .mockResolvedValue({} as never)

    const deletion = deleteKb({ id: created.id }, deleteCtx)
    await deletionStarted.promise
    const ingestion = ingestKbResource({ id: resource.id }, ingestCtx).then(
      (result) => ({ status: 'resolved' as const, result }),
      (error: unknown) => ({ status: 'rejected' as const, error })
    )
    await lockAttemptStarted.promise

    expect(runNoWait).not.toHaveBeenCalled()
    finishDeletion.resolve(undefined)
    await expect(deletion).resolves.toMatchObject({ id: created.id })
    await expect(ingestion).resolves.toMatchObject({
      status: 'rejected',
      error: { message: 'KB resource not found' },
    })

    expect(deleteBlobIfExists).not.toHaveBeenCalled()
    expect(runNoWait).not.toHaveBeenCalled()
    await expect(
      prisma.kB.findUnique({ where: { id: created.id } })
    ).resolves.toMatchObject({ deletedAt: expect.any(Date) })
    await expect(
      prisma.kBResource.findUnique({ where: { id: resource.id } })
    ).resolves.toMatchObject({ deletedAt: expect.any(Date) })
  })

  it('paginates owned knowledge bases with tied timestamps and filter-bound cursors', async () => {
    const timestamp = new Date('2026-07-28T12:00:00.000Z')
    const ids = Array.from({ length: 4 }, () => randomUUID())
      .sort()
      .reverse()
    await prisma.kB.createMany({
      data: ids.map((id, index) => ({
        id,
        ownerId: userOneCtx.user.sub,
        name: index === 0 ? 'Finance handbook' : `Course notes ${index}`,
        createdAt: timestamp,
        updatedAt: timestamp,
      })),
    })
    await createKb({ name: 'Other owner' }, userTwoCtx)

    const firstPage = await getUserKbsConnection({ first: 2 }, userOneCtx)
    expect(firstPage.items.map(({ id }) => id)).toEqual(ids.slice(0, 2))
    expect(firstPage).toMatchObject({
      totalCount: 4,
      pageInfo: { hasNextPage: true },
    })
    expect(firstPage.pageInfo.endCursor).toBeTruthy()

    const secondPage = await getUserKbsConnection(
      { first: 2, after: firstPage.pageInfo.endCursor },
      userOneCtx
    )
    expect(secondPage.items.map(({ id }) => id)).toEqual(ids.slice(2))
    expect(secondPage).toMatchObject({
      totalCount: 4,
      pageInfo: { hasNextPage: false },
    })
    await expect(
      getUserKbsConnection(
        {
          first: 2,
          after: firstPage.pageInfo.endCursor,
          search: 'finance',
        },
        userOneCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    await expect(
      getUserKbsConnection(
        { first: 2, after: firstPage.pageInfo.endCursor },
        userTwoCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    await expect(
      getUserKbsConnection({ after: 'not+a+cursor' }, userOneCtx)
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })

    const searchResult = await getUserKbsConnection(
      { search: '  FINANCE  ' },
      userOneCtx
    )
    expect(searchResult.items.map(({ name }) => name)).toEqual([
      'Finance handbook',
    ])
    expect(searchResult.totalCount).toBe(1)
  })

  it('keeps resource pagination stable across status updates and hides tombstones', async () => {
    const kb = await createKb({ name: 'Scale test' }, userOneCtx)
    const timestamp = new Date('2026-07-28T13:00:00.000Z')
    const ids = Array.from({ length: 5 }, () => randomUUID())
      .sort()
      .reverse()
    await prisma.kBResource.createMany({
      data: ids.map((id, index) => ({
        id,
        kbId: kb.id,
        type: index % 2 === 0 ? KBResourceType.URL : KBResourceType.BLOB,
        title: index === 0 ? 'Finance syllabus' : `Resource ${index}`,
        sourceUrl:
          index % 2 === 0 ? `https://example.com/resource-${index}` : null,
        originalFilename: index % 2 === 1 ? `resource-${index}.pdf` : null,
        mimeType: index % 2 === 1 ? 'application/pdf' : null,
        sizeBytes: index % 2 === 1 ? 100 + index : null,
        blobName: index % 2 === 1 ? `${id}.pdf` : null,
        blobHref:
          index % 2 === 1
            ? `https://kbtestaccount.blob.core.windows.net/container/${id}.pdf`
            : null,
        createdAt: timestamp,
        updatedAt: timestamp,
      })),
    })
    await prisma.kBResource.update({
      where: { id: ids[4] },
      data: {
        deletedAt: new Date(),
        deletedById: userOneCtx.user.sub,
      },
    })

    const firstPage = await getKbResourcesConnection(
      { kbId: kb.id, first: 2 },
      userOneCtx
    )
    expect(firstPage.items.map(({ id }) => id)).toEqual(ids.slice(0, 2))
    expect(firstPage.totalCount).toBe(4)

    const currentAttemptId = randomUUID()
    await prisma.kBResource.update({
      where: { id: ids[0] },
      data: {
        status: KBResourceStatus.PROCESSING,
        ingestionAttemptId: currentAttemptId,
      },
    })
    await prisma.kBIngestionRun.createMany({
      data: [
        {
          id: randomUUID(),
          resourceId: ids[0]!,
          resourceVersion: 1,
          status: KBIngestionStatus.FAILED,
          createdAt: new Date('2026-07-28T13:01:00.000Z'),
        },
        {
          id: currentAttemptId,
          resourceId: ids[0]!,
          resourceVersion: 2,
          status: KBIngestionStatus.PROCESSING,
          createdAt: new Date('2026-07-28T13:02:00.000Z'),
        },
        {
          id: randomUUID(),
          resourceId: ids[1]!,
          resourceVersion: 1,
          status: KBIngestionStatus.SUCCEEDED,
          createdAt: new Date('2026-07-28T13:02:00.000Z'),
        },
      ],
    })
    const secondPage = await getKbResourcesConnection(
      {
        kbId: kb.id,
        first: 2,
        after: firstPage.pageInfo.endCursor,
      },
      userOneCtx
    )
    expect(secondPage.items.map(({ id }) => id)).toEqual(ids.slice(2, 4))
    expect(
      new Set([
        ...firstPage.items.map(({ id }) => id),
        ...secondPage.items.map(({ id }) => id),
      ]).size
    ).toBe(4)
    expect(secondPage.pageInfo.hasNextPage).toBe(false)

    await expect(
      getKbResourcesConnection(
        {
          kbId: kb.id,
          after: firstPage.pageInfo.endCursor,
          type: KBResourceType.BLOB,
        },
        userOneCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    await expect(
      getKbResourcesConnection(
        { kbId: kb.id, after: firstPage.pageInfo.endCursor },
        userTwoCtx
      )
    ).rejects.toThrow('KB not found')

    const filtered = await getKbResourcesConnection(
      {
        kbId: kb.id,
        search: 'finance',
        type: KBResourceType.URL,
        status: KBIngestionStatus.PROCESSING,
      },
      userOneCtx
    )
    expect(filtered.items.map(({ id }) => id)).toEqual([ids[0]])
    expect(filtered.totalCount).toBe(1)
  })

  it('keeps a storage override scoped to one KB and accounts for reservations above 2 GiB', async () => {
    const enlarged = await createKb({ name: 'Capacity fixture' }, userOneCtx)
    const ordinary = await createKb(
      { name: 'Default capacity fixture' },
      userOneCtx
    )
    await prisma.kB.update({
      where: { id: enlarged.id },
      data: { storageLimitMiB: 4096 },
    })
    await prisma.kBResource.createMany({
      data: Array.from({ length: 90 }, (_, index) => ({
        kbId: enlarged.id,
        type: KBResourceType.URL,
        title: `Synthetic source ${index}`,
      })),
    })
    const metrics = (await getKb({ id: enlarged.id }, userOneCtx)).metrics
    expect(metrics.storageLimitBytes).toBe(4096 * 1024 * 1024)
    expect(metrics.quotaSizeBytes).toBe(90 * MAX_KB_SOURCE_SIZE_BYTES)
    expect(
      (await getKb({ id: ordinary.id }, userOneCtx)).metrics.storageLimitBytes
    ).toBe(MAX_KB_TOTAL_SIZE_BYTES)
    await expect(
      createKbUrlResource(
        {
          kbId: enlarged.id,
          title: 'Synthetic URL',
          url: 'https://example.com/capacity',
        },
        userOneCtx
      )
    ).resolves.toBeDefined()
    await prisma.kBResource.updateMany({
      where: { kbId: enlarged.id },
      data: { sizeBytes: MAX_KB_SOURCE_SIZE_BYTES },
    })
    const measuredMetrics = (await getKb({ id: enlarged.id }, userOneCtx))
      .metrics
    expect(measuredMetrics.quotaSizeBytes).toBe(91 * MAX_KB_SOURCE_SIZE_BYTES)
    await expect(
      createKbUrlResource(
        {
          kbId: enlarged.id,
          title: 'Synthetic measured-capacity URL',
          url: 'https://example.com/measured-capacity',
        },
        userOneCtx
      )
    ).resolves.toBeDefined()
    await prisma.kB.update({
      where: { id: enlarged.id },
      data: { storageLimitMiB: null },
    })
    await expect(
      createKbUrlResource(
        {
          kbId: enlarged.id,
          title: 'Synthetic URL',
          url: 'https://example.com/over-capacity',
        },
        userOneCtx
      )
    ).rejects.toMatchObject({
      extensions: { code: 'KB_STORAGE_LIMIT_REACHED' },
    })
  })

  it('returns exact visible, retained, reserved, cleanup, and limit metrics', async () => {
    const kb = await createKb({ name: 'Metrics test' }, userOneCtx)
    await prisma.kBResource.createMany({
      data: [
        {
          kbId: kb.id,
          type: KBResourceType.BLOB,
          title: 'Visible file',
          sizeBytes: 100,
          // A failed replacement keeps serving the previous revision.
          status: KBResourceStatus.FAILED,
          resourceVersion: 2,
          activeResourceVersion: 1,
        },
        {
          kbId: kb.id,
          type: KBResourceType.URL,
          title: 'Visible URL',
          status: KBResourceStatus.QUEUED,
        },
        {
          kbId: kb.id,
          type: KBResourceType.BLOB,
          title: 'Pending cleanup',
          sizeBytes: 50,
          deletedAt: new Date(),
          deletedById: userOneCtx.user.sub,
          status: KBResourceStatus.READY,
          activeResourceVersion: 1,
        },
      ],
    })
    await prisma.kBUploadTicket.create({
      data: {
        id: randomUUID(),
        kbId: kb.id,
        blobName: `${randomUUID()}.pdf`,
        sizeBytes: 25,
        expiresAt: new Date(Date.now() + 60_000),
      },
    })

    const result = await getKb({ id: kb.id }, userOneCtx)
    expect(result.metrics).toEqual({
      visibleResourceCount: 2,
      visibleSizeBytes: 100,
      unknownSizeResourceCount: 1,
      quotaResourceCount: 4,
      quotaSizeBytes: 25 * 1024 * 1024 + 175,
      resourceLimit: MAX_KB_RESOURCE_COUNT,
      storageLimitBytes: MAX_KB_TOTAL_SIZE_BYTES,
      pendingCleanupCount: 1,
      pendingCleanupSizeBytes: 50,
      reservedResourceCount: 1,
      reservedSizeBytes: 25,
      linkedConsumerCount: 0,
      servingResourceCount: 1,
      processingResourceCount: 1,
      failedResourceCount: 1,
      lastChangedAt: expect.any(Date),
    })
  })

  it('attributes the six-grouped-query metrics to each KB independently when multiple KBs share one connection page', async () => {
    // Three KBs for the same owner, each with a deliberately distinct
    // composition, to prove getKbMetricsMap's per-kbId groupBy attribution
    // doesn't bleed a sibling KB's rows into another's metrics.
    const kbA = await createKb({ name: 'Alpha KB' }, userOneCtx)
    const kbB = await createKb({ name: 'Beta KB' }, userOneCtx)
    const kbC = await createKb({ name: 'Gamma KB' }, userOneCtx)
    const alphaLastChangedAt = new Date('2026-02-01T00:00:00Z')

    await prisma.kBResource.createMany({
      data: [
        // Alpha: 2 visible resources (one unknown-size), 1 tombstone, 1 reservation, 1 linked consumer
        {
          kbId: kbA.id,
          type: KBResourceType.BLOB,
          title: 'Alpha visible blob',
          sizeBytes: 100,
          updatedAt: new Date('2026-01-01T00:00:00Z'),
        },
        {
          kbId: kbA.id,
          type: KBResourceType.URL,
          title: 'Alpha visible url (unknown size)',
          updatedAt: alphaLastChangedAt,
        },
        // The tombstone changed last, but a deleted resource is not a change
        // the lecturer can see.
        {
          kbId: kbA.id,
          type: KBResourceType.BLOB,
          title: 'Alpha tombstone',
          sizeBytes: 30,
          deletedAt: new Date(),
          deletedById: userOneCtx.user.sub,
          updatedAt: new Date('2026-03-01T00:00:00Z'),
        },
        // Beta: 1 visible resource, 2 unknown-size tombstones, no reservation, no consumer
        {
          kbId: kbB.id,
          type: KBResourceType.BLOB,
          title: 'Beta visible blob',
          sizeBytes: 200,
        },
        {
          kbId: kbB.id,
          type: KBResourceType.BLOB,
          title: 'Beta tombstone (unknown size) 1',
          deletedAt: new Date(),
          deletedById: userOneCtx.user.sub,
        },
        {
          kbId: kbB.id,
          type: KBResourceType.BLOB,
          title: 'Beta tombstone (unknown size) 2',
          deletedAt: new Date(),
          deletedById: userOneCtx.user.sub,
        },
        // Gamma: no resources at all, only an upload reservation
      ],
    })
    await prisma.kBUploadTicket.createMany({
      data: [
        {
          id: randomUUID(),
          kbId: kbA.id,
          blobName: `${randomUUID()}.pdf`,
          sizeBytes: 10,
          expiresAt: new Date(Date.now() + 60_000),
        },
        {
          id: randomUUID(),
          kbId: kbC.id,
          blobName: `${randomUUID()}.pdf`,
          sizeBytes: 5,
          expiresAt: new Date(Date.now() + 60_000),
        },
      ],
    })
    const course = await seedCourse({}, userOneCtx)
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Alpha tutor',
        ownerId: userOneCtx.user.sub,
        courseId: course.id,
      },
    })
    await prisma.kBChatbot.create({
      data: { kbId: kbA.id, chatbotId: chatbot.id, isEnabled: true },
    })

    const page = await getUserKbsConnection({ first: 20 }, userOneCtx)
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect(byId.has(kbA.id)).toBe(true)
    expect(byId.has(kbB.id)).toBe(true)
    expect(byId.has(kbC.id)).toBe(true)

    expect(byId.get(kbA.id)?.metrics).toEqual({
      visibleResourceCount: 2,
      visibleSizeBytes: 100,
      unknownSizeResourceCount: 1,
      quotaResourceCount: 4,
      quotaSizeBytes: 25 * 1024 * 1024 + 140,
      resourceLimit: MAX_KB_RESOURCE_COUNT,
      storageLimitBytes: MAX_KB_TOTAL_SIZE_BYTES,
      pendingCleanupCount: 1,
      pendingCleanupSizeBytes: 30,
      reservedResourceCount: 1,
      reservedSizeBytes: 10,
      linkedConsumerCount: 1,
      servingResourceCount: 0,
      processingResourceCount: 0,
      failedResourceCount: 0,
      lastChangedAt: alphaLastChangedAt,
    })
    expect(byId.get(kbB.id)?.metrics).toEqual({
      visibleResourceCount: 1,
      visibleSizeBytes: 200,
      unknownSizeResourceCount: 0,
      quotaResourceCount: 3,
      quotaSizeBytes: 25 * 1024 * 1024 * 2 + 200,
      resourceLimit: MAX_KB_RESOURCE_COUNT,
      storageLimitBytes: MAX_KB_TOTAL_SIZE_BYTES,
      pendingCleanupCount: 2,
      pendingCleanupSizeBytes: 25 * 1024 * 1024 * 2,
      reservedResourceCount: 0,
      reservedSizeBytes: 0,
      linkedConsumerCount: 0,
      servingResourceCount: 0,
      processingResourceCount: 0,
      failedResourceCount: 0,
      lastChangedAt: expect.any(Date),
    })
    expect(byId.get(kbC.id)?.metrics).toEqual({
      visibleResourceCount: 0,
      visibleSizeBytes: 0,
      unknownSizeResourceCount: 0,
      quotaResourceCount: 1,
      quotaSizeBytes: 5,
      resourceLimit: MAX_KB_RESOURCE_COUNT,
      storageLimitBytes: MAX_KB_TOTAL_SIZE_BYTES,
      pendingCleanupCount: 0,
      pendingCleanupSizeBytes: 0,
      reservedResourceCount: 1,
      reservedSizeBytes: 5,
      linkedConsumerCount: 0,
      servingResourceCount: 0,
      processingResourceCount: 0,
      failedResourceCount: 0,
      lastChangedAt: null,
    })

    // cross-check the single-KB detail path against the multi-KB catalog
    // path: both call the same getKbMetricsMap, so a KB's metrics must be
    // identical however many sibling KBs are aggregated alongside it.
    expect((await getKb({ id: kbB.id }, userOneCtx)).metrics).toEqual(
      byId.get(kbB.id)?.metrics
    )
  })

  it('bulk deletes a bounded selection with one independently queued attempt per resource', async () => {
    const kb = await createKb({ name: 'Bulk delete' }, userOneCtx)
    const resources = await Promise.all(
      ['First', 'Second'].map((title) =>
        createKbUrlResource(
          {
            kbId: kb.id,
            title,
            url: `https://example.com/${title.toLowerCase()}`,
          },
          userOneCtx
        )
      )
    )
    // Creation auto-started ingestion, so each resource must settle out of
    // QUEUED before bulk deletion is permitted; this stands in for that
    // completed ingestion rather than exercising deletion timing itself.
    await prisma.kBResource.updateMany({
      where: { id: { in: resources.map(({ id }) => id) } },
      data: { status: KBResourceStatus.READY },
    })
    const runNoWait = vi
      .spyOn(userOneCtx.tasks.deleteKBResource, 'runNoWait')
      .mockRejectedValueOnce(new Error('queue unavailable'))
      .mockResolvedValueOnce({} as never)

    const deleted = await deleteKbResources(
      { kbId: kb.id, ids: resources.map(({ id }) => id).reverse() },
      userOneCtx
    )

    expect(deleted).toHaveLength(2)
    expect(runNoWait).toHaveBeenCalledTimes(2)
    const persisted = await prisma.kBResource.findMany({
      where: { id: { in: resources.map(({ id }) => id) } },
      orderBy: { id: 'asc' },
    })
    expect(persisted.every(({ deletedAt }) => deletedAt !== null)).toBe(true)
    expect(
      persisted.filter(({ errorCode }) => errorCode === 'DELETION_QUEUE_FAILED')
    ).toHaveLength(1)
    expect(
      await prisma.kBIngestionRun.count({
        where: {
          resourceId: { in: resources.map(({ id }) => id) },
          operation: KBIngestionOperation.DELETE,
        },
      })
    ).toBe(2)
  })

  it('rejects an invalid or unsafe bulk deletion atomically', async () => {
    const kb = await createKb({ name: 'Bulk guards' }, userOneCtx)
    const foreignKb = await createKb({ name: 'Foreign' }, userTwoCtx)
    const safe = await createKbUrlResource(
      {
        kbId: kb.id,
        title: 'Safe',
        url: 'https://example.com/safe',
      },
      userOneCtx
    )
    const active = await createKbUrlResource(
      {
        kbId: kb.id,
        title: 'Active',
        url: 'https://example.com/active',
      },
      userOneCtx
    )
    await prisma.kBResource.update({
      where: { id: active.id },
      data: { status: KBResourceStatus.PROCESSING },
    })
    const foreign = await createKbUrlResource(
      {
        kbId: foreignKb.id,
        title: 'Foreign',
        url: 'https://example.com/foreign',
      },
      userTwoCtx
    )

    await expect(
      deleteKbResources({ kbId: kb.id, ids: [safe.id, active.id] }, userOneCtx)
    ).rejects.toMatchObject({ extensions: { code: 'KB_RESOURCE_ACTIVE' } })
    await expect(
      deleteKbResources({ kbId: kb.id, ids: [safe.id, foreign.id] }, userOneCtx)
    ).rejects.toThrow('KB resource not found')
    await expect(
      deleteKbResources({ kbId: kb.id, ids: [safe.id, safe.id] }, userOneCtx)
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    await expect(
      deleteKbResources(
        {
          kbId: kb.id,
          ids: Array.from({ length: 51 }, () => randomUUID()),
        },
        userOneCtx
      )
    ).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } })
    await expect(
      prisma.kBResource.findUnique({ where: { id: safe.id } })
    ).resolves.toMatchObject({ deletedAt: null })
  })

  it('rejects every KB entry point without an AI entitlement', async () => {
    const nonAiUser = await prisma.user.findUnique({
      where: { id: nonAiCtx.user.sub },
    })
    expect(nonAiUser?.aiFeaturesEnabled).toBe(false)

    const kbId = randomUUID()
    const resourceId = randomUUID()
    const chatbotId = randomUUID()

    const entryPoints: Array<() => Promise<unknown>> = [
      () => createKb({ name: 'Blocked KB' }, nonAiCtx),
      () => deleteKb({ id: kbId }, nonAiCtx),
      () =>
        createKbUrlResource(
          { kbId, url: 'https://example.com/blocked', title: 'Blocked' },
          nonAiCtx
        ),
      () => deleteKbResource({ id: resourceId }, nonAiCtx),
      () => deleteKbResources({ kbId, ids: [resourceId] }, nonAiCtx),
      () => ingestKbResource({ id: resourceId }, nonAiCtx),
      () => ingestAllKbResources({ kbId }, nonAiCtx),
      () =>
        updateKbResourceMaterialType(
          {
            id: resourceId,
            materialType: KBResourceMaterialType.ADMINISTRATIVE,
          },
          nonAiCtx
        ),
      () =>
        requestKbFileUpload(
          {
            kbId,
            fileName: 'blocked.pdf',
            contentType: 'application/pdf',
            sizeBytes: 1024,
          },
          nonAiCtx
        ),
      () =>
        confirmKbFileUpload(
          {
            kbId,
            blobName: `${randomUUID()}.pdf`,
            title: 'Blocked',
            originalFilename: 'blocked.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
          },
          nonAiCtx
        ),
      () => attachKbToChatbot({ kbId, chatbotId }, nonAiCtx),
      () => detachKbFromChatbot({ kbId, chatbotId }, nonAiCtx),
      () => getUserKbsConnection({}, nonAiCtx),
      () => getKb({ id: kbId }, nonAiCtx),
      () => getKbResourcesConnection({ kbId }, nonAiCtx),
      () => getKbChatbotBindings({ kbId }, nonAiCtx),
      () => getKbResourceIngestionRuns({ resourceId }, nonAiCtx),
      () => getKbKnowledgeGraphConfig({ kbId }, nonAiCtx),
      () => getKbKnowledgeGraphOverview({ kbId }, nonAiCtx),
      () => searchKbKnowledgeGraph({ kbId, query: 'blocked' }, nonAiCtx),
      () => getKbKnowledgeGraphNeighbors({ kbId, nodeId: 'blocked' }, nonAiCtx),
      () => setKbKnowledgeGraphEnabled({ kbId, enabled: true }, nonAiCtx),
      () => rebuildKbKnowledgeGraph({ kbId }, nonAiCtx),
    ]

    expect(entryPoints).toHaveLength(23)
    for (const callEntryPoint of entryPoints) {
      await expect(callEntryPoint()).rejects.toMatchObject({
        extensions: { code: 'AI_BETA_ACCESS_REQUIRED' },
      })
    }
  })

  it('refuses new KB content dispatch for an actor the ingestion rollout does not admit', async () => {
    const kb = await createKb({ name: 'Denied ingestion KB' }, userOneCtx)
    const existingResource = await createKbUrlResource(
      { kbId: kb.id, title: 'Existing', url: 'https://example.com/existing' },
      userOneCtx
    )
    const deniedCtx = withDeniedFeatureFlag(userOneCtx, 'ai-beta')
    const deniedUploadBlobId = randomUUID()
    const replayedBlobId = randomUUID()
    const replayedBlobName = `${replayedBlobId}.pdf`
    const replayedUpload = await prisma.kBResource.create({
      data: {
        id: replayedBlobId,
        kbId: kb.id,
        type: KBResourceType.BLOB,
        title: 'Already confirmed',
        originalFilename: 'confirmed.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1024,
        blobName: replayedBlobName,
        blobHref:
          'https://kbtestaccount.blob.core.windows.net/container/confirmed.pdf',
        status: KBResourceStatus.READY,
      },
    })

    const blockedCalls: Array<() => Promise<unknown>> = [
      () =>
        createKbUrlResource(
          {
            kbId: kb.id,
            title: 'Blocked',
            url: 'https://example.com/blocked',
          },
          deniedCtx
        ),
      () =>
        confirmKbFileUpload(
          {
            kbId: kb.id,
            blobName: `${deniedUploadBlobId}.pdf`,
            title: 'Blocked upload',
            originalFilename: 'blocked.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
          },
          deniedCtx
        ),
      () =>
        requestKbFileUpload(
          {
            kbId: kb.id,
            fileName: 'blocked.pdf',
            contentType: 'application/pdf',
            sizeBytes: 1024,
          },
          deniedCtx
        ),
      () =>
        requestKbFileReplacement(
          {
            kbId: kb.id,
            resourceId: existingResource.id,
            fileName: 'blocked.pdf',
            contentType: 'application/pdf',
            sizeBytes: 1024,
          },
          deniedCtx
        ),
      () =>
        confirmKbFileReplacement(
          {
            kbId: kb.id,
            resourceId: existingResource.id,
            blobName: 'blocked.pdf',
            originalFilename: 'blocked.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
          },
          deniedCtx
        ),
      () => ingestKbResource({ id: existingResource.id }, deniedCtx),
      () => ingestAllKbResources({ kbId: kb.id }, deniedCtx),
    ]
    for (const callBlockedEntryPoint of blockedCalls) {
      await expect(callBlockedEntryPoint()).rejects.toMatchObject({
        extensions: { code: 'KB_INGESTION_DISABLED' },
      })
    }
    // Upload confirmation starts real ingestion work, so a refusal must also
    // leave no resource row behind rather than parking one that depends on a
    // manual trigger the lecturer can no longer reach.
    await expect(
      prisma.kBResource.findUnique({ where: { id: deniedUploadBlobId } })
    ).resolves.toBeNull()
    await expect(
      confirmKbFileUpload(
        {
          kbId: kb.id,
          blobName: replayedBlobName,
          title: replayedUpload.title,
          originalFilename: replayedUpload.originalFilename!,
          mimeType: replayedUpload.mimeType!,
          sizeBytes: replayedUpload.sizeBytes!,
        },
        deniedCtx
      )
    ).resolves.toMatchObject({ id: replayedUpload.id })

    // The denied actor keeps everything it already owns: reads, deletion and
    // the graph lifecycle configuration stay independent of new-work admission.
    await expect(getKb({ id: kb.id }, deniedCtx)).resolves.toMatchObject({
      id: kb.id,
    })
    await expect(
      updateKbResourceMaterialType(
        {
          id: existingResource.id,
          materialType: KBResourceMaterialType.ADMINISTRATIVE,
        },
        deniedCtx
      )
    ).resolves.toMatchObject({
      id: existingResource.id,
      materialType: KBResourceMaterialType.ADMINISTRATIVE,
    })
    await expect(
      getKbKnowledgeGraphConfig({ kbId: kb.id }, deniedCtx)
    ).resolves.toMatchObject({ isEnabled: true })
    // Creation auto-started ingestion, so the resource must settle out of
    // QUEUED before deletion is permitted; this stands in for that
    // completed ingestion rather than exercising deletion timing itself.
    await prisma.kBResource.update({
      where: { id: existingResource.id },
      data: { status: KBResourceStatus.READY },
    })
    const deleted = await deleteKbResource(
      { id: existingResource.id },
      deniedCtx
    )
    expect(deleted.id).toBe(existingResource.id)
  })

  it('classifies resources and keeps complete-KB ingestion counts across filters', async () => {
    const kb = await createKb({ name: 'Material categories' }, userOneCtx)
    // Direct creation keeps these resources at their pre-ingestion ADDED
    // status so the reconciliation counts below reflect the classification
    // and status overrides this test applies, not the ordinary creation
    // mutation's automatic QUEUED transition.
    const resources = await Promise.all(
      ['content', 'administrative', 'unclassified'].map((title) =>
        prisma.kBResource.create({
          data: {
            kbId: kb.id,
            type: KBResourceType.URL,
            title,
            sourceUrl: `https://example.com/${title}`,
            materialType:
              title === 'content'
                ? KBResourceMaterialType.COURSE_CONTENT
                : title === 'administrative'
                  ? KBResourceMaterialType.ADMINISTRATIVE
                  : undefined,
          },
        })
      )
    )
    const [content, administrative, unclassified] = resources as [
      (typeof resources)[number],
      (typeof resources)[number],
      (typeof resources)[number],
    ]

    await expect(content.materialType).toBe(
      KBResourceMaterialType.COURSE_CONTENT
    )
    await expect(administrative.materialType).toBe(
      KBResourceMaterialType.ADMINISTRATIVE
    )
    await expect(unclassified.materialType).toBe(
      KBResourceMaterialType.UNCLASSIFIED
    )

    const failedAttemptId = randomUUID()
    await prisma.kBResource.update({
      where: { id: administrative.id },
      data: {
        status: KBResourceStatus.FAILED,
        ingestionAttemptId: failedAttemptId,
        resourceVersion: 1,
      },
    })
    await prisma.kBIngestionRun.create({
      data: {
        id: failedAttemptId,
        resourceId: administrative.id,
        operation: KBIngestionOperation.UPSERT,
        resourceVersion: 1,
        status: KBIngestionStatus.FAILED,
      },
    })

    const filtered = await getKbResourcesConnection(
      {
        kbId: kb.id,
        materialType: KBResourceMaterialType.COURSE_CONTENT,
      },
      userOneCtx
    )
    expect(filtered.items.map(({ id }) => id)).toEqual([content.id])
    expect(filtered.totalCount).toBe(1)
    expect(filtered.needsIngestionCount).toBe(3)
    expect(filtered.failedIngestionCount).toBe(1)
    expect(filtered.inProgressCount).toBe(0)

    const changed = await updateKbResourceMaterialType(
      {
        id: unclassified.id,
        materialType: KBResourceMaterialType.ADMINISTRATIVE,
      },
      userOneCtx
    )
    expect(changed.materialType).toBe(KBResourceMaterialType.ADMINISTRATIVE)
    await expect(
      prisma.kBResource.findUniqueOrThrow({ where: { id: unclassified.id } })
    ).resolves.toMatchObject({
      materialType: KBResourceMaterialType.ADMINISTRATIVE,
    })
  })
})
