import { isIP } from 'node:net'
import {
  BlobSASPermissions,
  BlobServiceClient,
  generateBlobSASQueryParameters,
  SASProtocol,
  StorageSharedKeyCredential,
} from '@azure/storage-blob'
import { HatchetClient } from '@hatchet-dev/typescript-sdk'
import { getKnowledgeGraphConfig } from '@klicker-uzh/knowledge-graph'
import {
  type KBGraphBuildSource,
  KBGraphQualityTier,
  KBResourceType,
} from '@klicker-uzh/prisma/client'
import { getBlobStorageAccountUrl } from '@klicker-uzh/util'
import { parsePositiveIntegerEnv } from './env.js'

const DEFAULT_KB_GRAPH_TIMEOUT_SECONDS = 6 * 60 * 60
const KB_GRAPH_BLOB_SAS_CLOCK_SKEW_MS = 5 * 60 * 1000
const KB_GRAPH_ARTIFACT_PREFIX = 'knowledge-graphs'
// Only chart-owned (ConfigMap) keys may arm the all-or-nothing startup gate.
// `KB_GRAPH_HATCHET_CLIENT_TOKEN` lives in the out-of-repo general-worker secret,
// so listing it would let a secret rollout on its own halt every unrelated job on
// that worker before the chart values completing the configuration have landed.
// Once one of these keys is set the token is still required.
const KB_GRAPH_CONFIGURATION_ENVIRONMENT_VARIABLES = [
  'KB_GRAPH_HATCHET_CLIENT_HOST_PORT',
  'KB_GRAPH_HATCHET_API_URL',
  'KB_GRAPH_HATCHET_CLIENT_TLS_STRATEGY',
  'KB_GRAPH_HATCHET_WORKFLOW_NAME',
  'KB_GRAPH_TIMEOUT_SECONDS',
  'KB_GRAPH_STANDARD_GENERATION_MODEL',
  'KB_GRAPH_STANDARD_CLEANING_MODEL',
  'KB_GRAPH_HIGH_GENERATION_MODEL',
  'KB_GRAPH_HIGH_CLEANING_MODEL',
  'KB_GRAPH_UPLOAD_GENERATION_ARTIFACTS',
] as const

export const KB_GRAPH_BUILD_METADATA_KEY = 'klickerKBGraphBuildId'
export const KB_GRAPH_KB_METADATA_KEY = 'klickerKBGraphKbId'

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    (isIP(hostname) === 4 && hostname.startsWith('127.')) ||
    hostname === '[::1]'
  )
}

type ExternalHatchetTLSStrategy = 'tls' | 'mtls' | 'none'

export type ExternalKBGraphPayload = {
  course_id: string
  storage_name: string
  sources: Array<{
    source_id: string
    source_url: string
    expected_content_sha256: string
  }>
  upload_markdown: false
  upload_graph_artifacts: boolean
  export_to_falkordb: true
  falkordb_graph_name: string
  speed_mode: 'balanced' | 'quality'
  generation_model: string
  cleaning_model: string
  // Present only for a build with an explicit, validated domain selection. The
  // legacy path omits both keys so its payload stays identical to the manifest
  // the provider already accepts.
  domain_policy?: {
    template_id: string
    template_version: number
  }
  language?: string
  // Present only for a build the lecturer gave a focus. It steers extraction
  // emphasis in the provider prompt; it is not a source. A build without one
  // omits the key so its payload stays identical to the accepted manifest.
  focus_topic?: string
  klicker_graph_build: {
    build_id: string
    kb_id: string
    owner_id: string
    source_content_digest: string
    graphml_container_name: string
    graphml_blob_name: string
  }
}

export type ExternalKBGraphStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'

export type ExternalKBGraphRequestOptions = {
  signal?: AbortSignal
}

export type ExternalKBGraphClient = {
  runNoWait: (
    workflowName: string,
    input: ExternalKBGraphPayload,
    options: { additionalMetadata: Record<string, string> }
  ) => Promise<{ getWorkflowRunId: () => Promise<string> }>
  runs: {
    get: (
      runId: string,
      options?: ExternalKBGraphRequestOptions
    ) => Promise<{
      run: { output: unknown; startedAt?: string }
      tasks?: Array<{ displayName: string; actionId?: string; output: unknown }>
    }>
    get_status: (
      runId: string,
      options?: ExternalKBGraphRequestOptions
    ) => Promise<ExternalKBGraphStatus>
    list: (
      options: {
        workflowNames: string[]
        additionalMetadata: Record<string, string>
        onlyTasks: boolean
        includePayloads: boolean
        limit: number
        since: Date
      },
      requestOptions?: ExternalKBGraphRequestOptions
    ) => Promise<{
      rows: Array<{
        workflowRunExternalId: string
        createdAt: string
        additionalMetadata?: Record<string, unknown>
      }>
    }>
    cancel: (
      options: { ids: string[] },
      requestOptions?: ExternalKBGraphRequestOptions
    ) => Promise<unknown>
  }
}

export type KBGraphLogger = {
  info?: (
    message: string,
    metadata?: Record<string, string>
  ) => unknown | Promise<unknown>
  error?: (
    message: string,
    metadata?: Record<string, string>
  ) => unknown | Promise<unknown>
}

export type ExternalKBGraphConfig = {
  client: {
    token: string
    host_port: string
    api_url: string
    namespace: ''
    tls_config: { tls_strategy: ExternalHatchetTLSStrategy }
  }
  workflowName: string
}

export type KBGraphQualityConfig = {
  speedMode: 'balanced' | 'quality'
  generationModel: string
  cleaningModel: string
}

export type RecoveredExternalKBGraphRun = {
  runId: string
  startedAt: Date
}

let externalKBGraphClient: ExternalKBGraphClient | undefined

function requireEnvironmentVariable(
  env: NodeJS.ProcessEnv,
  name: string
): string {
  const value = env[name]?.trim()
  if (!value) {
    throw new Error(`${name} must be configured`)
  }
  return value
}

export function getKBGraphArtifactBlobName(buildId: string): string {
  return `${KB_GRAPH_ARTIFACT_PREFIX}/${buildId}.graphml`
}

export function getKBGraphOwnerContainerName(ownerId: string): string {
  return `kb-${ownerId}`
}

export function getKBGraphTimeoutSeconds(
  env: NodeJS.ProcessEnv = process.env
): number {
  return parsePositiveIntegerEnv(
    'KB_GRAPH_TIMEOUT_SECONDS',
    env.KB_GRAPH_TIMEOUT_SECONDS,
    DEFAULT_KB_GRAPH_TIMEOUT_SECONDS
  )
}

export function getExternalKBGraphConfig(
  env: NodeJS.ProcessEnv = process.env
): ExternalKBGraphConfig {
  const tlsStrategy = requireEnvironmentVariable(
    env,
    'KB_GRAPH_HATCHET_CLIENT_TLS_STRATEGY'
  )
  if (
    tlsStrategy !== 'tls' &&
    tlsStrategy !== 'mtls' &&
    tlsStrategy !== 'none'
  ) {
    throw new Error(
      'KB_GRAPH_HATCHET_CLIENT_TLS_STRATEGY must be tls, mtls, or none'
    )
  }

  return {
    client: {
      token: requireEnvironmentVariable(env, 'KB_GRAPH_HATCHET_CLIENT_TOKEN'),
      host_port: requireEnvironmentVariable(
        env,
        'KB_GRAPH_HATCHET_CLIENT_HOST_PORT'
      ),
      api_url: requireEnvironmentVariable(env, 'KB_GRAPH_HATCHET_API_URL'),
      namespace: '',
      tls_config: { tls_strategy: tlsStrategy },
    },
    workflowName: requireEnvironmentVariable(
      env,
      'KB_GRAPH_HATCHET_WORKFLOW_NAME'
    ),
  }
}

export function getKBGraphQualityConfig(
  qualityTier: KBGraphQualityTier,
  env: NodeJS.ProcessEnv = process.env
): KBGraphQualityConfig {
  switch (qualityTier) {
    case KBGraphQualityTier.STANDARD:
      return {
        speedMode: 'balanced',
        generationModel: requireEnvironmentVariable(
          env,
          'KB_GRAPH_STANDARD_GENERATION_MODEL'
        ),
        cleaningModel: requireEnvironmentVariable(
          env,
          'KB_GRAPH_STANDARD_CLEANING_MODEL'
        ),
      }
    case KBGraphQualityTier.HIGH:
      return {
        speedMode: 'quality',
        generationModel: requireEnvironmentVariable(
          env,
          'KB_GRAPH_HIGH_GENERATION_MODEL'
        ),
        cleaningModel: requireEnvironmentVariable(
          env,
          'KB_GRAPH_HIGH_CLEANING_MODEL'
        ),
      }
  }
}

/**
 * Keep the existing worker usable before graph integration is configured, but
 * fail its startup on an incomplete graph configuration instead of consuming
 * lecturer-triggered build retries with a predictable environment error.
 */
export function validateKBGraphWorkerConfig(
  env: NodeJS.ProcessEnv = process.env
): void {
  const graphIntegrationConfigured =
    KB_GRAPH_CONFIGURATION_ENVIRONMENT_VARIABLES.some((name) =>
      env[name]?.trim()
    )
  if (!graphIntegrationConfigured) {
    return
  }

  getExternalKBGraphConfig(env)
  getKnowledgeGraphConfig(env)
  getKBGraphTimeoutSeconds(env)
  getKBGraphQualityConfig(KBGraphQualityTier.STANDARD, env)
  getKBGraphQualityConfig(KBGraphQualityTier.HIGH, env)
}

export function getExternalKBGraphClient(
  env: NodeJS.ProcessEnv = process.env
): ExternalKBGraphClient {
  if (!externalKBGraphClient) {
    const hatchetClient = HatchetClient.init(
      getExternalKBGraphConfig(env).client
    )
    externalKBGraphClient = {
      runNoWait: (workflowName, input, options) =>
        hatchetClient.runNoWait(workflowName, input, options),
      runs: {
        get: async (runId, requestOptions) => {
          const response = await hatchetClient.api.v1WorkflowRunGet(
            runId,
            requestOptions
          )
          return response.data
        },
        get_status: async (runId, requestOptions) => {
          const response = await hatchetClient.api.v1WorkflowRunGetStatus(
            runId,
            requestOptions
          )
          return response.data
        },
        list: async (options, requestOptions) => {
          const workflowIds = await Promise.all(
            options.workflowNames.map(async (workflowName) => {
              const response = await hatchetClient.api.workflowList(
                hatchetClient.tenantId,
                { name: workflowName },
                requestOptions
              )
              const workflowId = response.data.rows?.[0]?.metadata.id
              if (!workflowId) {
                throw new Error(
                  `Hatchet workflow was not found: ${workflowName}`
                )
              }
              return workflowId
            })
          )
          const response = await hatchetClient.api.v1WorkflowRunList(
            hatchetClient.tenantId,
            {
              limit: options.limit,
              since: options.since.toISOString(),
              additional_metadata: Object.entries(
                options.additionalMetadata
              ).map(([key, value]) => `${key}:${value}`),
              workflow_ids: workflowIds,
              only_tasks: options.onlyTasks,
              include_payloads: options.includePayloads,
            },
            requestOptions
          )
          return {
            rows: response.data.rows.map((row) => ({
              workflowRunExternalId: row.workflowRunExternalId,
              createdAt: row.createdAt,
              additionalMetadata: row.additionalMetadata as
                | Record<string, unknown>
                | undefined,
            })),
          }
        },
        cancel: (options, requestOptions) =>
          hatchetClient.api.v1TaskCancel(
            hatchetClient.tenantId,
            { externalIds: options.ids },
            requestOptions
          ),
      },
    }
  }
  return externalKBGraphClient!
}

// Tasks of the external course-kg-ingestion workflow that return the Klicker
// terminal result: the final summary on success, the failure handler otherwise.
// Hatchet registers the workflow's on-failure task under its name plus an
// "-on-failure" suffix.
const KB_GRAPH_TERMINAL_RESULT_TASKS = [
  'summarize-kg-run',
  'emit-klicker-terminal-result',
  'emit-klicker-terminal-result-on-failure',
]

function hasResultOutput(output: unknown): boolean {
  return (
    typeof output === 'object' &&
    output !== null &&
    !Array.isArray(output) &&
    Object.keys(output).length > 0
  )
}

export async function getKBGraphTerminalResult(
  runId: string,
  clientOrOptions?: ExternalKBGraphClient | ExternalKBGraphRequestOptions
): Promise<unknown> {
  const client =
    clientOrOptions && 'runs' in clientOrOptions
      ? clientOrOptions
      : getExternalKBGraphClient()
  const requestOptions =
    clientOrOptions && 'runs' in clientOrOptions ? undefined : clientOrOptions
  const details = requestOptions
    ? await client.runs.get(runId, requestOptions)
    : await client.runs.get(runId)
  // For a multi-task workflow, Hatchet's run-level output can hold any task's
  // output, so read the task that emits the versioned terminal result. A failed
  // run also lists the cancelled summary task with an empty output, so skip
  // terminal tasks that produced nothing.
  const terminalTask = details.tasks?.find(
    (task) =>
      hasResultOutput(task.output) &&
      KB_GRAPH_TERMINAL_RESULT_TASKS.some(
        (name) =>
          task.displayName === name ||
          task.actionId === name ||
          task.actionId?.endsWith(`:${name}`)
      )
  )
  if (terminalTask) {
    return terminalTask.output
  }
  // Hatchet can end a run without running its failure handler, for example when
  // a step times out waiting for a worker. No task emitted a terminal result
  // then, and the run-level output is some other task's payload. Report that as
  // a missing result instead of handing unrelated output to contract validation.
  const runOutput = details.run.output
  return hasResultOutput(runOutput) &&
    'contract_version' in (runOutput as object)
    ? runOutput
    : null
}

export function getKBGraphSourceUrl(
  source: Pick<KBGraphBuildSource, 'type' | 'sourceUrl' | 'blobName'>,
  {
    ownerId,
    env = process.env,
    now = () => new Date(),
  }: {
    ownerId: string
    env?: NodeJS.ProcessEnv
    now?: () => Date
  }
): string {
  if (source.type === KBResourceType.URL) {
    if (!source.sourceUrl) {
      throw new Error('KB graph URL source is invalid')
    }
    return source.sourceUrl
  }
  if (source.type !== KBResourceType.BLOB || !source.blobName) {
    throw new Error('KB graph blob source is invalid')
  }

  const accountName = requireEnvironmentVariable(
    env,
    'BLOB_STORAGE_ACCOUNT_NAME'
  )
  const accessKey = requireEnvironmentVariable(env, 'BLOB_STORAGE_ACCESS_KEY')
  const credential = new StorageSharedKeyCredential(accountName, accessKey)
  // The external LightRAG worker needs a host-reachable account URL. Production
  // uses the public HTTPS endpoint; local development can override this with a
  // loopback or .localhost Azurite endpoint without changing browser uploads.
  const graphAccountUrl = getBlobStorageAccountUrl(
    accountName,
    env.KB_GRAPH_BLOB_ACCOUNT_URL ?? env.BLOB_STORAGE_ACCOUNT_URL
  )
  const graphAccount = new URL(graphAccountUrl)
  const graphAccountHost = graphAccount.hostname
  const isLocalDevEndpoint = isLoopbackHost(graphAccountHost)
  if (graphAccount.protocol === 'http:' && !isLocalDevEndpoint) {
    throw new Error(
      'KB graph Blob account URL must use HTTPS outside local development'
    )
  }
  const serviceClient = new BlobServiceClient(graphAccountUrl, credential)
  const containerName = getKBGraphOwnerContainerName(ownerId)
  const blobClient = serviceClient
    .getContainerClient(containerName)
    .getBlobClient(source.blobName)
  const currentTime = now()
  const expiresOn = new Date(
    currentTime.getTime() +
      (getKBGraphTimeoutSeconds(env) * 1000 + KB_GRAPH_BLOB_SAS_CLOCK_SKEW_MS)
  )
  const sas = generateBlobSASQueryParameters(
    {
      containerName,
      blobName: source.blobName,
      permissions: BlobSASPermissions.parse('r'),
      ...(isLocalDevEndpoint ? {} : { protocol: SASProtocol.Https }),
      startsOn: new Date(
        currentTime.getTime() - KB_GRAPH_BLOB_SAS_CLOCK_SKEW_MS
      ),
      expiresOn,
    },
    credential
  ).toString()

  return `${blobClient.url}?${sas}`
}

export async function recoverExternalKBGraphRun({
  client,
  workflowName,
  additionalMetadata,
  recoveryAnchor,
  requestOptions,
}: {
  client: ExternalKBGraphClient
  workflowName: string
  additionalMetadata: Record<string, string>
  recoveryAnchor: Date
  requestOptions?: ExternalKBGraphRequestOptions
}): Promise<RecoveredExternalKBGraphRun | undefined> {
  const buildId = additionalMetadata[KB_GRAPH_BUILD_METADATA_KEY]
  if (!buildId) {
    throw new Error('KB graph build recovery metadata is missing')
  }

  const existingRuns = await client.runs.list(
    {
      workflowNames: [workflowName],
      // Hatchet treats metadata filters as OR. Query on the unique build id and
      // verify the rest locally before recovering a run.
      additionalMetadata: { [KB_GRAPH_BUILD_METADATA_KEY]: buildId },
      onlyTasks: false,
      includePayloads: false,
      // An empty answer is taken as proof that the provider never accepted a run
      // for this build (it releases the cost reservation), so the page must be
      // large enough that a matching row can never be truncated away.
      limit: 10,
      since: new Date(
        recoveryAnchor.getTime() - KB_GRAPH_BLOB_SAS_CLOCK_SKEW_MS
      ),
    },
    requestOptions
  )
  const recoveredRun = existingRuns.rows.find((run) =>
    Object.entries(additionalMetadata).every(
      ([key, value]) => run.additionalMetadata?.[key] === value
    )
  )
  if (!recoveredRun) {
    return undefined
  }

  return {
    runId: recoveredRun.workflowRunExternalId,
    startedAt: new Date(recoveredRun.createdAt),
  }
}

async function logErrorBestEffort(
  logger: KBGraphLogger | undefined,
  message: string,
  identifiers: Record<string, string>
): Promise<void> {
  try {
    await logger?.error?.(message, identifiers)
  } catch {
    // State reconciliation must not fail merely because logging is unavailable.
  }
}

export async function cancelExternalKBGraphRunBestEffort({
  client,
  runId,
  identifiers,
  logger,
  requestOptions,
}: {
  client: ExternalKBGraphClient
  runId: string
  identifiers: Record<string, string>
  logger?: KBGraphLogger
  requestOptions?: ExternalKBGraphRequestOptions
}): Promise<void> {
  try {
    if (requestOptions) {
      await client.runs.cancel({ ids: [runId] }, requestOptions)
    } else {
      await client.runs.cancel({ ids: [runId] })
    }
  } catch {
    await logErrorBestEffort(
      logger,
      'External KB graph workflow cancellation failed',
      identifiers
    )
  }
}
