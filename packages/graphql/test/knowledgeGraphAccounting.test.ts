import { randomUUID } from 'node:crypto'
import {
  markKBGraphBuildDispatchFailed,
  monitorActiveKBGraphBuilds,
} from '@klicker-uzh/hatchet'
import { hashKBContentDigestEntries } from '@klicker-uzh/knowledge-graph'
import {
  prisma as prismaClient,
  requireDisposableDatabase,
} from '@klicker-uzh/prisma'
import {
  KBGraphBuildStatus,
  KBGraphCostStatus,
  KBGraphQualityTier,
  KBIngestionOperation,
  KBResourceMaterialType,
  KBResourceStatus,
  KBResourceType,
} from '@klicker-uzh/prisma/client'
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  releaseKBGraphCostReservation,
  reserveKBGraphCost,
  settleKBGraphBuildCost,
} from '../src/services/knowledgeGraphAccounting.js'

vi.mock('@hatchet-dev/typescript-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@hatchet-dev/typescript-sdk')>()),
  HatchetClient: { init: vi.fn().mockReturnValue({}) },
}))

const NOW = new Date('2026-08-15T19:30:00.000Z')
const DEFAULT_RESOURCE_ID = 'a3a0ff71-3cdd-4f87-bdba-5661229a9e9a'
const DEFAULT_CONTENT_SHA256 = 'a'.repeat(64)
const SOURCE_CONTENT_DIGEST = hashKBContentDigestEntries([
  { resourceId: DEFAULT_RESOURCE_ID, contentSha256: DEFAULT_CONTENT_SHA256 },
])
const LATE_RESOURCE_ID = '17af8b84-58bf-4a92-8f8b-197556ed98f4'
const LATE_CONTENT_SHA256 =
  '2c26b46b68ffc68ff99b453c1d30413413422f164490f3d7c1d7d7d6d4b1f6b3'
const LATE_SOURCE_CONTENT_DIGEST = hashKBContentDigestEntries([
  { resourceId: LATE_RESOURCE_ID, contentSha256: LATE_CONTENT_SHA256 },
])
const GRAPH_BUNDLE_CONTAINER = 'kg-graph-artifacts'

const costEnv = {
  KB_GRAPH_COST_CURRENCY: 'CHF',
  KB_GRAPH_STANDARD_ESTIMATE_MINOR_UNITS: '100',
  KB_GRAPH_HIGH_ESTIMATE_MINOR_UNITS: '200',
  KB_GRAPH_MAX_COST_MINOR_UNITS: '200',
  KB_GRAPH_SEMESTER_QUOTA_MINOR_UNITS: '200',
  KB_GRAPH_COST_PRICING_VERSION: 'test-v1',
  KB_GRAPH_SEMESTER_KEY: '2026-H2',
}

const prisma = prismaClient
let ownerId: string
let kbId: string

async function createBuild({
  costStatus = KBGraphCostStatus.RESERVED,
  active = true,
  status = KBGraphBuildStatus.PROCESSING,
  errorCode = null,
  createdAt,
  sourceContentDigest = SOURCE_CONTENT_DIGEST,
  cleanupStartedAt = null,
  cleanedAt = null,
}: {
  costStatus?: KBGraphCostStatus
  active?: boolean
  status?: KBGraphBuildStatus
  errorCode?: string | null
  createdAt?: Date
  sourceContentDigest?: string
  cleanupStartedAt?: Date | null
  cleanedAt?: Date | null
} = {}) {
  if (sourceContentDigest === SOURCE_CONTENT_DIGEST) {
    await prisma.kBResource.upsert({
      where: { id: DEFAULT_RESOURCE_ID },
      create: {
        id: DEFAULT_RESOURCE_ID,
        kbId,
        type: KBResourceType.URL,
        title: 'Source fixture',
        sourceUrl: 'https://content.example.org/source.pdf',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: DEFAULT_CONTENT_SHA256,
      },
      update: {},
    })
  }
  const buildId = randomUUID()
  const runId = `run-${buildId}`
  const graphmlBlobName = `knowledge-graphs/${buildId}.graphml`
  const graphBundleBlobPrefix = `graph-artifacts/${buildId}/${buildId}`
  const quota = await prisma.kBGraphQuota.findUniqueOrThrow({
    where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
    select: { id: true },
  })
  const build = await prisma.kBGraphBuild.create({
    data: {
      id: buildId,
      kbId,
      requestedById: ownerId,
      status,
      qualityTier: KBGraphQualityTier.STANDARD,
      sourceContentDigest,
      graphName: `klickeruzh:kb:${kbId}:${buildId}`,
      graphmlBlobName,
      graphBundleContainerName: GRAPH_BUNDLE_CONTAINER,
      graphBundleBlobPrefix,
      estimatedCostMinorUnits: 100,
      costCurrency: 'CHF',
      costPricingVersion: 'test-v1',
      costStatus,
      semesterKey: '2026-H2',
      quotaId: quota.id,
      externalOperationId: runId,
      errorCode,
      ...(createdAt ? { createdAt } : {}),
      cleanupStartedAt,
      cleanedAt,
    },
  })
  if (active) {
    await prisma.kB.update({
      where: { id: kbId },
      data: { activeGraphBuildId: buildId },
    })
  }
  return { build, runId, graphmlBlobName, graphBundleBlobPrefix }
}

function successfulResult({
  buildId,
  runId,
  amountMinorUnits = 60,
  graphmlBlobName,
  sourceContentDigest = SOURCE_CONTENT_DIGEST,
}: {
  buildId: string
  runId: string
  amountMinorUnits?: number
  graphmlBlobName: string
  sourceContentDigest?: string
}) {
  return {
    contract_version: 'klicker-kb-graph/v1',
    result_id: `${buildId}:${runId}`,
    build_id: buildId,
    kb_id: kbId,
    owner_id: ownerId,
    run_id: runId,
    source_content_digest: sourceContentDigest,
    graph_name: `klickeruzh:kb:${kbId}:${buildId}`,
    status: 'SUCCEEDED',
    edge_count: 1,
    failed_document_count: 0,
    graphml_artifact: {
      container_name: `kb-${ownerId}`,
      blob_name: graphmlBlobName,
    },
    graph_bundle: null,
    metered_cost: {
      currency: 'CHF',
      amount_minor_units: amountMinorUnits,
      components: [
        {
          provider: 'test-provider',
          model: 'test-model',
          amount_minor_units: amountMinorUnits,
          pricing_version: 'test-v1',
          embedding_tokens: 7,
          input_tokens: 11,
          output_tokens: 13,
          request_count: 2,
        },
      ],
      metering_source: 'configured_pricing',
    },
    node_count: 2,
    processed_document_count: 1,
    error_code: null,
  }
}

async function createSource({
  sourceSha256 = 'f'.repeat(64),
  resourceVersion = 1,
}: {
  sourceSha256?: string
  resourceVersion?: number
} = {}) {
  const resourceId = randomUUID()
  await prisma.kBResource.create({
    data: {
      id: resourceId,
      kbId,
      type: KBResourceType.URL,
      title: 'Source fixture',
      sourceUrl: 'https://content.example.org/source.pdf',
      materialType: KBResourceMaterialType.COURSE_CONTENT,
      status: KBResourceStatus.READY,
      activeResourceVersion: resourceVersion,
      activeContentSha256: sourceSha256,
    },
  })
  return {
    resourceId,
    resourceVersion,
    sourceContentDigest: hashKBContentDigestEntries([
      { resourceId, contentSha256: sourceSha256 },
    ]),
  }
}

describe('KB graph cost accounting', () => {
  beforeEach(async () => {
    await requireDisposableDatabase(prisma)
    ownerId = randomUUID()
    kbId = randomUUID()
    await prisma.user.create({
      data: {
        id: ownerId,
        email: `${ownerId}@example.org`,
        shortname: `kb-graph-${ownerId.slice(0, 8)}`,
      },
    })
    await prisma.kB.create({
      data: {
        id: kbId,
        ownerId,
        name: 'Accounting test KB',
      },
    })
  })

  afterEach(async () => {
    await requireDisposableDatabase(prisma)
    await prisma.user.delete({ where: { id: ownerId } })
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('serializes concurrent reservations against the same semester quota', async () => {
    const results = await Promise.allSettled([
      prisma.$transaction((tx) =>
        reserveKBGraphCost(tx, {
          ownerId,
          qualityTier: KBGraphQualityTier.STANDARD,
          env: { ...costEnv, KB_GRAPH_SEMESTER_QUOTA_MINOR_UNITS: '150' },
          now: NOW,
        })
      ),
      prisma.$transaction((tx) =>
        reserveKBGraphCost(tx, {
          ownerId,
          qualityTier: KBGraphQualityTier.STANDARD,
          env: { ...costEnv, KB_GRAPH_SEMESTER_QUOTA_MINOR_UNITS: '150' },
          now: NOW,
        })
      ),
    ])

    expect(
      results.filter((result) => result.status === 'fulfilled')
    ).toHaveLength(1)
    expect(
      results.filter((result) => result.status === 'rejected')
    ).toHaveLength(1)
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({
      limitMinorUnits: 150,
      reservedMinorUnits: 100,
      settledMinorUnits: 0,
    })
  })

  it('adopts a raised configured quota and keeps a granted quota when the configuration is lowered', async () => {
    const reserveWithQuota = (semesterQuotaMinorUnits: string) =>
      prisma.$transaction((tx) =>
        reserveKBGraphCost(tx, {
          ownerId,
          qualityTier: KBGraphQualityTier.STANDARD,
          env: {
            ...costEnv,
            KB_GRAPH_SEMESTER_QUOTA_MINOR_UNITS: semesterQuotaMinorUnits,
          },
          now: NOW,
        })
      )
    const readQuota = () =>
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })

    await reserveWithQuota('100')
    await expect(readQuota()).resolves.toMatchObject({
      limitMinorUnits: 100,
      reservedMinorUnits: 100,
    })

    // Raise: the next admission adopts the configured limit and fits within it.
    await reserveWithQuota('300')
    await expect(readQuota()).resolves.toMatchObject({
      limitMinorUnits: 300,
      reservedMinorUnits: 200,
    })

    // Lower: the granted limit stays and still admits the remaining headroom.
    await reserveWithQuota('100')
    await expect(readQuota()).resolves.toMatchObject({
      limitMinorUnits: 300,
      reservedMinorUnits: 300,
    })

    // Equal: the limit is unchanged and an exhausted quota still rejects.
    await expect(reserveWithQuota('300')).rejects.toMatchObject({
      extensions: { code: 'KB_GRAPH_QUOTA_EXCEEDED', remainingMinorUnits: 0 },
    })
    await expect(readQuota()).resolves.toMatchObject({
      limitMinorUnits: 300,
      reservedMinorUnits: 300,
    })
  })

  it('settles a valid result once and publishes only the validated build', async () => {
    const reservation = await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build, runId, graphmlBlobName, graphBundleBlobPrefix } =
      await createBuild()
    expect(reservation.estimatedCostMinorUnits).toBe(100)

    const result = {
      ...successfulResult({
        buildId: build.id,
        runId,
        graphmlBlobName,
      }),
      graph_bundle: {
        storage_name: build.id,
        manifest_schema_version: 2 as const,
        bundle_sha256:
          'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        graph_sha256:
          'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        manifest_artifact: {
          container_name: GRAPH_BUNDLE_CONTAINER,
          blob_name: `${graphBundleBlobPrefix}/${'a'.repeat(64)}/manifest.json`,
          sha256:
            'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
        },
      },
    }
    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('SETTLED')
    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('DUPLICATE')

    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({
      reservedMinorUnits: 0,
      settledMinorUnits: 60,
    })
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.SUCCEEDED,
      costStatus: KBGraphCostStatus.SETTLED,
      errorCode: null,
      actualCostMinorUnits: 60,
      actualInputTokens: 11,
      actualOutputTokens: 13,
      actualEmbeddingTokens: 7,
      actualRequestCount: 2,
      graphBundleStorageName: build.id,
      graphManifestSchemaVersion: 2,
      graphBundleSha256:
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      graphSha256:
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      graphManifestArtifact: {
        containerName: GRAPH_BUNDLE_CONTAINER,
        blobName: `${graphBundleBlobPrefix}/${'a'.repeat(64)}/manifest.json`,
        sha256:
          'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      },
    })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({
      activeGraphBuildId: null,
      publishedGraphBuildId: build.id,
    })
  })

  it('holds a graph bundle whose manifest is not pinned to its build and digest', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build, runId, graphmlBlobName } = await createBuild()
    const bundleSha256 = 'a'.repeat(64)
    const result = {
      ...successfulResult({ buildId: build.id, runId, graphmlBlobName }),
      graph_bundle: {
        storage_name: build.id,
        manifest_schema_version: 2 as const,
        bundle_sha256: bundleSha256,
        graph_sha256: 'b'.repeat(64),
        manifest_artifact: {
          container_name: GRAPH_BUNDLE_CONTAINER,
          blob_name: `graph-artifacts/another-build/another-build/${bundleSha256}/manifest.json`,
          sha256: 'c'.repeat(64),
        },
      },
    }

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('NEEDS_HUMAN_REVIEW')
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      costStatus: KBGraphCostStatus.NEEDS_HUMAN_REVIEW,
      errorCode: 'KB_GRAPH_RESULT_IDENTITY_INVALID',
      graphManifestArtifact: null,
    })
  })

  it('accepts and publishes a late success when the pinned digest still matches', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    await prisma.kBResource.create({
      data: {
        id: LATE_RESOURCE_ID,
        kbId,
        type: KBResourceType.URL,
        title: 'Late success resource',
        sourceUrl: 'https://content.example.org/late.pdf',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: LATE_CONTENT_SHA256,
      },
    })
    const { build, runId, graphmlBlobName } = await createBuild({
      active: false,
      status: KBGraphBuildStatus.FAILED,
      errorCode: 'KB_GRAPH_TIMEOUT',
      createdAt: new Date(NOW.getTime() - 5 * 60 * 1000),
      sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
    })

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: successfulResult({
            buildId: build.id,
            runId,
            graphmlBlobName,
            sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
          }),
          finishedAt: NOW,
          allowLateSuccess: true,
        })
      )
    ).resolves.toBe('SETTLED')

    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.SUCCEEDED,
      costStatus: KBGraphCostStatus.SETTLED,
    })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({
      activeGraphBuildId: null,
      publishedGraphBuildId: build.id,
    })
  })

  it('validates late-result metering before claiming the active graph slot', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    await prisma.kBResource.create({
      data: {
        id: LATE_RESOURCE_ID,
        kbId,
        type: KBResourceType.URL,
        title: 'Late currency mismatch resource',
        sourceUrl: 'https://content.example.org/currency.pdf',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: LATE_CONTENT_SHA256,
      },
    })
    const { build, runId, graphmlBlobName } = await createBuild({
      active: false,
      status: KBGraphBuildStatus.FAILED,
      errorCode: 'KB_GRAPH_TIMEOUT',
      createdAt: new Date(NOW.getTime() - 5 * 60 * 1000),
      sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
    })
    const result = successfulResult({
      buildId: build.id,
      runId,
      graphmlBlobName,
      sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
    })
    result.metered_cost!.currency = 'EUR'

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result,
          finishedAt: NOW,
          allowLateSuccess: true,
        })
      )
    ).resolves.toBe('NEEDS_HUMAN_REVIEW')

    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.FAILED,
      costStatus: KBGraphCostStatus.NEEDS_HUMAN_REVIEW,
      errorCode: 'KB_GRAPH_RESULT_CURRENCY_MISMATCH',
    })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({ activeGraphBuildId: null })
  })

  it('releases a late success rejected because the KB digest is stale', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    await prisma.kBResource.create({
      data: {
        id: LATE_RESOURCE_ID,
        kbId,
        type: KBResourceType.URL,
        title: 'Stale late success resource',
        sourceUrl: 'https://content.example.org/stale.pdf',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: `${LATE_CONTENT_SHA256.slice(0, -1)}0`,
      },
    })
    const { build, runId, graphmlBlobName } = await createBuild({
      active: false,
      status: KBGraphBuildStatus.FAILED,
      errorCode: 'KB_GRAPH_TIMEOUT',
      createdAt: new Date(NOW.getTime() - 5 * 60 * 1000),
      sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
    })

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: successfulResult({
            buildId: build.id,
            runId,
            graphmlBlobName,
            sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
          }),
          finishedAt: NOW,
          allowLateSuccess: true,
        })
      )
    ).resolves.toBe('RELEASED')

    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.FAILED,
      costStatus: KBGraphCostStatus.RELEASED,
      actualCostMinorUnits: 0,
      errorCode: 'KB_GRAPH_LATE_SUCCESS_STALE',
    })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({
      activeGraphBuildId: null,
      publishedGraphBuildId: null,
    })
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({ reservedMinorUnits: 0, settledMinorUnits: 0 })
  })

  it('settles a late success without publishing when a newer build exists', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    await prisma.kBResource.create({
      data: {
        id: LATE_RESOURCE_ID,
        kbId,
        type: KBResourceType.URL,
        title: 'Superseded late success resource',
        sourceUrl: 'https://content.example.org/superseded.pdf',
        materialType: KBResourceMaterialType.COURSE_CONTENT,
        status: KBResourceStatus.READY,
        activeResourceVersion: 1,
        activeContentSha256: LATE_CONTENT_SHA256,
      },
    })
    const { build, runId, graphmlBlobName } = await createBuild({
      active: false,
      status: KBGraphBuildStatus.FAILED,
      errorCode: 'KB_GRAPH_TIMEOUT',
      createdAt: new Date(NOW.getTime() - 5 * 60 * 1000),
      sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
    })
    await createBuild({
      active: false,
      status: KBGraphBuildStatus.QUEUED,
      costStatus: KBGraphCostStatus.NEEDS_HUMAN_REVIEW,
      createdAt: NOW,
    })

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: successfulResult({
            buildId: build.id,
            runId,
            graphmlBlobName,
            sourceContentDigest: LATE_SOURCE_CONTENT_DIGEST,
          }),
          finishedAt: NOW,
          allowLateSuccess: true,
        })
      )
    ).resolves.toBe('SETTLED')

    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.SUPERSEDED,
      costStatus: KBGraphCostStatus.SETTLED,
      errorCode: 'KB_GRAPH_LATE_SUCCESS_SUPERSEDED',
    })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({
      activeGraphBuildId: null,
      publishedGraphBuildId: null,
    })
  })

  it('holds the reservation of a run that ended without a terminal result', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build } = await createBuild()

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: null,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('NEEDS_HUMAN_REVIEW')

    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.FAILED,
      costStatus: KBGraphCostStatus.NEEDS_HUMAN_REVIEW,
      errorCode: 'KB_GRAPH_RESULT_MISSING',
    })
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({
      reservedMinorUnits: 100,
      settledMinorUnits: 0,
    })
  })

  it('holds invalid results until a valid late success reconciles the reservation', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build, runId, graphmlBlobName } = await createBuild()
    const invalidResult = {
      ...successfulResult({ buildId: build.id, runId, graphmlBlobName }),
      owner_id: randomUUID(),
    }

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: invalidResult,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('NEEDS_HUMAN_REVIEW')

    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({
      reservedMinorUnits: 100,
      settledMinorUnits: 0,
    })
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.FAILED,
      costStatus: KBGraphCostStatus.NEEDS_HUMAN_REVIEW,
      errorCode: 'KB_GRAPH_RESULT_CONTRACT_INVALID',
    })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({ activeGraphBuildId: null })

    await expect(
      prisma.$transaction((tx) => releaseKBGraphCostReservation(tx, build.id))
    ).resolves.toBe(false)

    const lateFailure = {
      ...successfulResult({ buildId: build.id, runId, graphmlBlobName }),
      status: 'FAILED',
      error_code: 'KB_GRAPH_PROVIDER_FAILED',
      graphml_artifact: null,
      metered_cost: null,
    }
    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: lateFailure,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('NEEDS_HUMAN_REVIEW')
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({ reservedMinorUnits: 100, settledMinorUnits: 0 })
    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: successfulResult({
            buildId: build.id,
            runId,
            graphmlBlobName,
          }),
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('SETTLED')
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({ reservedMinorUnits: 0, settledMinorUnits: 60 })
  })

  it('releases a reservation exactly once when dispatch never starts', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build } = await createBuild()

    await expect(
      prisma.$transaction((tx) => releaseKBGraphCostReservation(tx, build.id))
    ).resolves.toBe(true)
    await expect(
      prisma.$transaction((tx) => releaseKBGraphCostReservation(tx, build.id))
    ).resolves.toBe(false)

    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({ reservedMinorUnits: 0, settledMinorUnits: 0 })
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({ costStatus: KBGraphCostStatus.RELEASED })
  })

  it('releases metered failures without charging or replacing the published graph', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build: published } = await createBuild({
      active: false,
      status: KBGraphBuildStatus.SUCCEEDED,
      costStatus: KBGraphCostStatus.SETTLED,
    })
    await prisma.kBGraphBuild.update({
      where: { id: published.id },
      data: { actualCostMinorUnits: 40 },
    })
    await prisma.kBGraphQuota.update({
      where: { id: published.quotaId! },
      data: { settledMinorUnits: 40 },
    })
    await prisma.kB.update({
      where: { id: kbId },
      data: { publishedGraphBuildId: published.id },
    })
    const { build, runId, graphmlBlobName } = await createBuild()
    const failedResult = {
      ...successfulResult({ buildId: build.id, runId, graphmlBlobName }),
      status: 'FAILED',
      error_code: 'KB_GRAPH_PROVIDER_FAILED',
      graphml_artifact: null,
    }

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: failedResult,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('RELEASED')
    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: failedResult,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('DUPLICATE')
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.FAILED,
      costStatus: KBGraphCostStatus.RELEASED,
      errorCode: 'KB_GRAPH_PROVIDER_FAILED',
      actualCostMinorUnits: 0,
      actualInputTokens: 11,
      actualOutputTokens: 13,
      actualEmbeddingTokens: 7,
      actualRequestCount: 2,
      meteredCost: failedResult.metered_cost,
    })
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({ reservedMinorUnits: 0, settledMinorUnits: 40 })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({
      activeGraphBuildId: null,
      publishedGraphBuildId: published.id,
    })
  })

  it('holds metering whose aggregate counters exceed the database integer range', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build, runId, graphmlBlobName } = await createBuild()
    const result = successfulResult({
      buildId: build.id,
      runId,
      graphmlBlobName,
    })
    result.metered_cost!.components.push({
      ...result.metered_cost!.components[0]!,
      amount_minor_units: 0,
      input_tokens: 2_147_483_647,
    })

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result,
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('NEEDS_HUMAN_REVIEW')
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.FAILED,
      costStatus: KBGraphCostStatus.NEEDS_HUMAN_REVIEW,
      errorCode: 'KB_GRAPH_RESULT_METERING_OVERFLOW',
    })
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({ reservedMinorUnits: 100, settledMinorUnits: 0 })
  })

  it('does not publish a valid result after cleanup has started', async () => {
    await prisma.$transaction((tx) =>
      reserveKBGraphCost(tx, {
        ownerId,
        qualityTier: KBGraphQualityTier.STANDARD,
        env: costEnv,
        now: NOW,
      })
    )
    const { build, runId, graphmlBlobName } = await createBuild({
      cleanupStartedAt: NOW,
    })

    await expect(
      prisma.$transaction((tx) =>
        settleKBGraphBuildCost(tx, {
          buildId: build.id,
          result: successfulResult({
            buildId: build.id,
            runId,
            graphmlBlobName,
          }),
          finishedAt: NOW,
        })
      )
    ).resolves.toBe('NEEDS_HUMAN_REVIEW')
    await expect(
      prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
    ).resolves.toMatchObject({
      status: KBGraphBuildStatus.FAILED,
      costStatus: KBGraphCostStatus.NEEDS_HUMAN_REVIEW,
      errorCode: 'KB_GRAPH_RESULT_AFTER_CLEANUP',
      actualCostMinorUnits: null,
    })
    await expect(
      prisma.kBGraphQuota.findUniqueOrThrow({
        where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
      })
    ).resolves.toMatchObject({ reservedMinorUnits: 100, settledMinorUnits: 0 })
    await expect(
      prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
    ).resolves.toMatchObject({ publishedGraphBuildId: null })
  })

  describe('source freshness and concurrent settlement', () => {
    type SourceFixture = Awaited<ReturnType<typeof createSource>>

    async function reserveSourceBuild() {
      await prisma.$transaction((tx) =>
        reserveKBGraphCost(tx, {
          ownerId,
          qualityTier: KBGraphQualityTier.STANDARD,
          env: costEnv,
          now: NOW,
        })
      )
    }

    async function settleStaleSource(
      mutate: (source: SourceFixture) => Promise<void>
    ) {
      await reserveSourceBuild()
      const source = await createSource()
      const { build, runId, graphmlBlobName } = await createBuild({
        sourceContentDigest: source.sourceContentDigest,
      })
      await mutate(source)

      await expect(
        prisma.$transaction((tx) =>
          settleKBGraphBuildCost(tx, {
            buildId: build.id,
            result: successfulResult({
              buildId: build.id,
              runId,
              graphmlBlobName,
              sourceContentDigest: source.sourceContentDigest,
            }),
            finishedAt: NOW,
          })
        )
      ).resolves.toBe('SETTLED')

      await expect(
        prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
      ).resolves.toMatchObject({
        status: KBGraphBuildStatus.SUPERSEDED,
        costStatus: KBGraphCostStatus.SETTLED,
        errorCode: 'KB_GRAPH_SOURCE_STALE',
        statusMessage: expect.any(String),
        actualCostMinorUnits: 60,
      })
      await expect(
        prisma.kBGraphQuota.findUniqueOrThrow({
          where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
        })
      ).resolves.toMatchObject({
        reservedMinorUnits: 0,
        settledMinorUnits: 60,
      })
      await expect(
        prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
      ).resolves.toMatchObject({
        activeGraphBuildId: null,
        publishedGraphBuildId: null,
      })
    }

    it.each([
      'SUCCEEDED',
      'FAILED',
    ] as const)('settles %s while an overlapping monitor attempts to time out the same build', async (status) => {
      await reserveSourceBuild()
      const source = await createSource()
      const { build, runId, graphmlBlobName } = await createBuild({
        sourceContentDigest: source.sourceContentDigest,
      })
      await prisma.kBGraphBuild.update({
        where: { id: build.id },
        data: { externalStartedAt: new Date(NOW.getTime() - 7200_000) },
      })

      let completionLocked!: () => void
      let timeoutStarted!: () => void
      const completionLock = new Promise<void>((resolve) => {
        completionLocked = resolve
      })
      const timeoutStart = new Promise<void>((resolve) => {
        timeoutStarted = resolve
      })
      // Hold completion's first lock until timeout reaches its first write.
      // This forces the conflicting interleaving without timing-based sleeps.
      let firstLock = true
      async function rendezvous() {
        if (firstLock) {
          firstLock = false
          completionLocked()
          await timeoutStart
        }
      }
      const completion = prisma.$transaction(async (tx) =>
        settleKBGraphBuildCost(
          {
            ...tx,
            $queryRaw: async (...args: Parameters<typeof tx.$queryRaw>) => {
              const value = await tx.$queryRaw(...args)
              if (
                (args[0] as TemplateStringsArray)
                  .join('')
                  .includes('"public"."KB"')
              ) {
                await rendezvous()
              }
              return value
            },
            kBGraphBuild: {
              ...tx.kBGraphBuild,
              updateMany: async (
                args: Parameters<typeof tx.kBGraphBuild.updateMany>[0]
              ) => {
                const updated = await tx.kBGraphBuild.updateMany(args)
                await rendezvous()
                return updated
              },
            },
          } as unknown as typeof tx,
          {
            buildId: build.id,
            result: {
              ...successfulResult({
                buildId: build.id,
                runId,
                graphmlBlobName,
                sourceContentDigest: source.sourceContentDigest,
              }),
              ...(status === 'FAILED'
                ? {
                    status,
                    error_code: 'KB_GRAPH_PROVIDER_FAILED',
                    metered_cost: null,
                    graphml_artifact: null,
                  }
                : {}),
            },
            finishedAt: NOW,
          }
        )
      )
      await completionLock
      const logger = { error: vi.fn() }
      const timeout = monitorActiveKBGraphBuilds({
        prisma: {
          ...prisma,
          $transaction: (callback: (tx: unknown) => Promise<unknown>) =>
            prisma.$transaction((tx) =>
              callback({
                ...tx,
                $queryRaw: (...args: Parameters<typeof tx.$queryRaw>) => {
                  timeoutStarted()
                  return tx.$queryRaw(...args)
                },
                kBGraphBuild: {
                  ...tx.kBGraphBuild,
                  updateMany: async (
                    args: Parameters<typeof tx.kBGraphBuild.updateMany>[0]
                  ) => {
                    const updated = await tx.kBGraphBuild.updateMany(args)
                    timeoutStarted()
                    return updated
                  },
                },
              })
            ),
        } as never,
        client: {
          runs: {
            get_status: vi.fn().mockResolvedValue('RUNNING'),
            get: vi.fn().mockResolvedValue({
              run: {
                output: null,
                startedAt: new Date(NOW.getTime() - 7200_000).toISOString(),
              },
            }),
            cancel: vi.fn().mockResolvedValue(undefined),
          },
        } as never,
        env: { KB_GRAPH_TIMEOUT_SECONDS: '3600' },
        now: () => NOW,
        logger,
      })
      await expect(Promise.all([completion, timeout])).resolves.toEqual([
        status === 'SUCCEEDED' ? 'SETTLED' : 'RELEASED',
        undefined,
      ])
      expect(logger.error).not.toHaveBeenCalled()
      await expect(
        prisma.kBGraphBuild.findUniqueOrThrow({ where: { id: build.id } })
      ).resolves.toMatchObject({
        status,
        costStatus:
          status === 'SUCCEEDED'
            ? KBGraphCostStatus.SETTLED
            : KBGraphCostStatus.RELEASED,
        actualCostMinorUnits: status === 'SUCCEEDED' ? 60 : null,
      })
      await expect(
        prisma.kBGraphQuota.findUniqueOrThrow({
          where: { ownerId_semesterKey: { ownerId, semesterKey: '2026-H2' } },
        })
      ).resolves.toMatchObject({
        reservedMinorUnits: 0,
        settledMinorUnits: status === 'SUCCEEDED' ? 60 : 0,
      })
      await expect(
        prisma.kB.findUniqueOrThrow({ where: { id: kbId } })
      ).resolves.toMatchObject({
        publishedGraphBuildId: status === 'SUCCEEDED' ? build.id : null,
      })
    })

    it.each([
      'SUCCEEDED',
      'FAILED',
    ] as const)('settles a late metered %s while a replacement build fails dispatch', async (status) => {
      await reserveSourceBuild()
      await reserveSourceBuild()
      const { build: published } = await createBuild({
        active: false,
        status: KBGraphBuildStatus.SUCCEEDED,
        costStatus: KBGraphCostStatus.SETTLED,
      })
      await prisma.kB.update({
        where: { id: kbId },
        data: { publishedGraphBuildId: published.id },
      })
      const { build, runId, graphmlBlobName } = await createBuild({
        active: false,
        status: KBGraphBuildStatus.FAILED,
        errorCode: 'KB_GRAPH_TIMEOUT',
        createdAt: new Date(NOW.getTime() - 7200_000),
      })
      const { build: replacement } = await createBuild({
        status: KBGraphBuildStatus.QUEUED,
        createdAt: NOW,
      })
      await prisma.kBGraphBuild.update({
        where: { id: replacement.id },
        data: { externalOperationId: null },
      })

      let completionLocked!: () => void
      let compensationStarted!: () => void
      const completionLock = new Promise<void>((resolve) => {
        completionLocked = resolve
      })
      const compensationStart = new Promise<void>((resolve) => {
        compensationStarted = resolve
      })
      let firstLock = true
      const completion = prisma.$transaction((tx) =>
        settleKBGraphBuildCost(
          {
            ...tx,
            $queryRaw: async (...args: Parameters<typeof tx.$queryRaw>) => {
              const value = await tx.$queryRaw(...args)
              if (firstLock) {
                firstLock = false
                completionLocked()
                await compensationStart
              }
              return value
            },
          } as typeof tx,
          {
            buildId: build.id,
            result: {
              ...successfulResult({
                buildId: build.id,
                runId,
                graphmlBlobName,
              }),
              ...(status === 'FAILED'
                ? {
                    status,
                    error_code: 'KB_GRAPH_PROVIDER_FAILED',
                    graphml_artifact: null,
                  }
                : {}),
            },
            allowLateSuccess: true,
            finishedAt: NOW,
          }
        )
      )
      await completionLock
      const compensation = markKBGraphBuildDispatchFailed(
        { buildId: replacement.id },
        {
          ...prisma,
          $transaction: (callback: (tx: unknown) => Promise<unknown>) =>
            prisma.$transaction((tx) =>
              callback({
                ...tx,
                $queryRaw: async (...args: Parameters<typeof tx.$queryRaw>) => {
                  // Signal before waiting for KB, or after acquiring quota in
                  // the former inverse order, to force the shared-row cycle.
                  const locksKb = (args[0] as TemplateStringsArray)
                    .join('')
                    .includes('"public"."KB"')
                  if (locksKb) compensationStarted()
                  const value = await tx.$queryRaw(...args)
                  if (!locksKb) compensationStarted()
                  return value
                },
              })
            ),
        } as never
      )
      await expect(Promise.all([completion, compensation])).resolves.toEqual([
        status === 'SUCCEEDED' ? 'SETTLED' : 'RELEASED',
        undefined,
      ])
      await expect(
        prisma.kBGraphQuota.findUniqueOrThrow({
          where: { id: build.quotaId! },
        })
      ).resolves.toMatchObject({
        reservedMinorUnits: 0,
        settledMinorUnits: status === 'SUCCEEDED' ? 60 : 0,
      })
      await expect(
        prisma.kBGraphBuild.findUniqueOrThrow({
          where: { id: replacement.id },
        })
      ).resolves.toMatchObject({
        status: KBGraphBuildStatus.FAILED,
        costStatus: KBGraphCostStatus.RELEASED,
      })
      await expect(
        prisma.kB.findUniqueOrThrow({
          where: { id: kbId },
        })
      ).resolves.toMatchObject({
        activeGraphBuildId: null,
        publishedGraphBuildId: published.id,
      })
    })

    it('withholds publication but retains metering after the served version was replaced', async () => {
      await settleStaleSource(async ({ resourceId, resourceVersion }) => {
        const replacedSha256 = '9'.repeat(64)
        await prisma.kBResource.update({
          where: { id: resourceId },
          data: {
            activeResourceVersion: resourceVersion + 1,
            activeContentSha256: replacedSha256,
          },
        })
      })
    })

    it('withholds publication but retains metering when the source is admitted for deletion', async () => {
      await settleStaleSource(async ({ resourceId }) => {
        await prisma.kBResource.update({
          where: { id: resourceId },
          data: { ingestionOperation: KBIngestionOperation.DELETE },
        })
      })
    })
  })
})
