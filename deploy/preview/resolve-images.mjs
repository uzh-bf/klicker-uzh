#!/usr/bin/env node

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const require = createRequire(import.meta.url)
const {
  PREVIEW_LOGICAL_TARGETS,
  PREVIEW_STAGING_IMAGES,
  STAGING_IMAGE_TARGETS,
  buildJobName,
  scanJobName,
} = require('../../.github/scripts/staging-image-targets.cjs')
const {
  compareCodeUnits,
  configurationDigest,
} = require('../../.github/scripts/preview-image-plan.cjs')
const {
  evaluatePreviewScan,
  EVIDENCE_SCHEMA,
  DECISION_SCHEMA,
  ADMISSION_REGISTRY,
  evaluateAdmission,
  evidenceFiles,
  buildMetadata,
  objectHash,
  operationCorrelation,
  parseEvidenceRequest,
  selectAdmissionPolicy,
  verifyAdmission,
  parseExceptionPolicy,
} = require('../../.github/scripts/preview-image-receipt.cjs')
const {
  validateScanReceipt,
} = require('../../.github/scripts/image-scan-admission.cjs')
const {
  receiptFileName,
} = require('../../.github/scripts/image-scan-admission.cjs')
const {
  validateStagingWorkflow,
} = require('../../.github/scripts/staging-image-workflow.cjs')

const REPOSITORY = 'uzh-bf/klicker-uzh'
const WORKFLOW_PATH = '.github/workflows/v3_images-stg.yml'
const WORKFLOW_FILE = basename(WORKFLOW_PATH)
const GIT_SHA = /^[0-9a-f]{40}$/
const CORRELATION = /^[0-9a-f]{64}$/
const CHILD_TITLE = /^[a-f0-9]{64}:(scan|evaluate):[a-f0-9]{64}$/
const DIGEST = /^sha256:[0-9a-f]{64}$/
const TARGET = /^[a-z0-9][a-z0-9-]*$/
const MAX_INPUT_BYTES = 32 * 1024
const MAX_OUTPUT_BYTES = 128 * 1024
const MAX_RECEIPTS = 128
const MAX_PINNED_IMAGES = 64
const MAX_DISCOVERY_PAGES = 5
const MAX_PREVIEW_REUSE_RUNS = 10
const MAX_ARTIFACT_PAGES = 3
const MAX_ARTIFACT_BYTES = 16 * 1024 * 1024
const MAX_RECEIPT_BYTES = 1024 * 1024
const MAX_REPORT_BYTES = 32 * 1024 * 1024
const COMMAND_TIMEOUT_MS = 30_000
const COMMAND_MAX_BUFFER = 32 * 1024 * 1024

// These are the branch-protection contexts documented for v3 and v3-*.
// SonarCloud is additionally required for reusing a staging publication: the
// staging promoter already treats it as release qualification, while CodeQL is
// explicitly a non-required pilot and therefore cannot be invented as a gate.
const REQUIRED_CONTEXTS = Object.freeze([
  'check',
  'check-gitleaks',
  'test-graphql-status',
  'test-playwright-status',
  'test-unit-status',
  'test-olat-api-status',
  'test-intl-production-status',
  'build-images-status',
])
const STAGING_CONTEXTS = Object.freeze([
  ...REQUIRED_CONTEXTS,
  'SonarCloud / SonarCloud',
])
const PREVIEW_RECEIPT_MEMBER = 'preview-images.json'
const TOKEN_NAME = 'DEVROUTER_PREVIEW_GITHUB_TOKEN'
const CONTROL_REF_NAME = 'DEVROUTER_PREVIEW_GITHUB_CONTROL_REF'
const SCAN_POLICY_NAME = 'DEVROUTER_PREVIEW_SCAN_POLICY_JSON'
const ADMISSION_SELECTION_NAME = 'DEVROUTER_PREVIEW_ADMISSION_SELECTION'
const PLATFORMS = Object.freeze({
  'linux/amd64': 'amd64',
  'linux/arm64': 'arm64',
})

function fail(code, message) {
  const error = new Error(message)
  error.code = code
  throw error
}

function text(label, value) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail('invalid_input', `${label} is required`)
  }
  return value.trim()
}

function fullSha(label, value) {
  const normalized = text(label, value)
  if (!GIT_SHA.test(normalized)) {
    fail('invalid_input', `${label} must be a full lowercase commit SHA`)
  }
  return normalized
}

function digest(label, value) {
  const normalized = text(label, value)
  if (!DIGEST.test(normalized)) {
    fail('invalid_input', `${label} must be a sha256 digest`)
  }
  return normalized
}

function plainObject(label, value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    fail('invalid_input', `${label} must be an object`)
  }
  return value
}

function normalizeConfiguration(value, label) {
  const configuration = plainObject(label, value)
  const entries = Object.entries(configuration)
  if (entries.length > 128) {
    fail('invalid_input', `${label} has too many keys`)
  }
  for (const [name, item] of entries) {
    if (!/^[A-Z][A-Z0-9_]*$/.test(name) || typeof item !== 'string') {
      fail('invalid_input', `${label} must be a flat string map`)
    }
    if (item.includes(String.fromCharCode(0))) {
      fail('invalid_input', `${label} contains NUL`)
    }
  }
  return Object.fromEntries(
    entries.sort(([left], [right]) => left.localeCompare(right))
  )
}

function configurationForTargets(targetEntries) {
  const selected = []
  const names = new Set()
  for (const entry of targetEntries) {
    const name = text('target', entry?.target)
    if (!TARGET.test(name) || names.has(name)) {
      fail('invalid_input', `target ${name} is invalid or duplicated`)
    }
    names.add(name)
    selected.push({
      configuration: normalizeConfiguration(
        entry.configuration,
        `${name} configuration`
      ),
      target: name,
    })
  }
  return selected
}

function parseEnvelope(raw) {
  const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw ?? ''))
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_INPUT_BYTES) {
    fail(
      'invalid_input',
      `command input must be between 1 and ${MAX_INPUT_BYTES} bytes`
    )
  }
  let envelope
  try {
    envelope = JSON.parse(bytes.toString('utf8'))
    plainObject('command input', envelope)
  } catch {
    fail('invalid_input', 'command input must contain one JSON object')
  }
  if (!['resolve', 'dispatch'].includes(envelope.action)) {
    fail('invalid_input', 'action must be resolve or dispatch')
  }
  const correlation = text('correlation', envelope.correlation)
  if (!CORRELATION.test(correlation)) {
    fail(
      'invalid_input',
      'correlation must be exactly 64 lowercase hex characters'
    )
  }
  const request = plainObject('request', envelope.request)
  const revision = fullSha('request revision', request.revision)
  const platform = text('request platform', request.platform)
  if (!Object.hasOwn(PLATFORMS, platform)) {
    fail('invalid_input', 'request platform must be linux/amd64 or linux/arm64')
  }
  if (!Array.isArray(request.targets) || request.targets.length === 0) {
    fail('invalid_input', 'request targets are required')
  }
  const targets = configurationForTargets(request.targets)
  const targetNames = new Set(targets.map((entry) => entry.target))
  if (!Array.isArray(envelope.missing)) {
    fail('invalid_input', 'missing targets are required')
  }
  const missing = (
    envelope.action === 'resolve' ? [...targetNames] : envelope.missing
  ).map((target) => text('missing target', target))
  if (new Set(missing).size !== missing.length) {
    fail('invalid_input', 'missing targets must be unique')
  }
  for (const target of missing) {
    if (!TARGET.test(target) || !targetNames.has(target)) {
      fail('invalid_input', `missing target ${target} is not selected`)
    }
  }
  const producer = plainObject('producer', envelope.producer)
  const repository = text('producer repository', producer.repository)
  const workflow = text('producer workflow', producer.workflow)
  const controlRevision = fullSha(
    'producer control revision',
    producer.controlRevision
  )
  if (repository !== REPOSITORY || workflow !== WORKFLOW_PATH) {
    fail(
      'producer_mismatch',
      'producer is outside the reviewed GitHub inventory'
    )
  }
  const pinnedImages = envelope.pinnedImages
  if (!Array.isArray(pinnedImages) || pinnedImages.length > MAX_PINNED_IMAGES) {
    fail(
      'invalid_input',
      `pinnedImages must contain at most ${MAX_PINNED_IMAGES} images`
    )
  }
  const normalizedPinned = pinnedImages.map((reference) => {
    const value = text('pinned image', reference)
    const at = value.lastIndexOf('@')
    if (at <= 0 || !DIGEST.test(value.slice(at + 1))) {
      fail('invalid_input', `pinned image ${value} is not digest-pinned`)
    }
    return value
  })
  if (new Set(normalizedPinned).size !== normalizedPinned.length) {
    fail('invalid_input', 'pinnedImages must be unique')
  }
  return {
    action: envelope.action,
    controlRevision,
    correlation,
    missing,
    pinnedImages: normalizedPinned,
    platform,
    repository,
    revision,
    targets,
    workflow,
  }
}

function createProcessTransport(spawnSyncImpl = spawnSync) {
  return {
    run(command, args, options = {}) {
      const result = spawnSyncImpl(command, args, {
        cwd: options.cwd,
        encoding: null,
        env: options.env ?? process.env,
        maxBuffer: options.maxBuffer ?? COMMAND_MAX_BUFFER,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: options.timeoutMs ?? COMMAND_TIMEOUT_MS,
      })
      if (result.error) {
        fail('command_failed', `${command} could not run`)
      }
      if (result.status !== 0) {
        fail('command_failed', `${command} exited with status ${result.status}`)
      }
      return {
        stdout: Buffer.isBuffer(result.stdout)
          ? result.stdout
          : Buffer.from(String(result.stdout ?? '')),
      }
    },
  }
}

function ghEnvironment(baseEnvironment, token) {
  const environment = { ...baseEnvironment, GH_TOKEN: token }
  delete environment.GITHUB_TOKEN
  return environment
}

function workflowTarget(logicalTarget) {
  return PREVIEW_LOGICAL_TARGETS.find(
    (entry) => entry.logicalTarget === logicalTarget
  )?.target
}

function stagingTargetForPreview(target) {
  return STAGING_IMAGE_TARGETS.find((entry) => entry.id === target?.stagingId)
}

function expectedPhysicalTargets(selected) {
  const physical = new Map()
  for (const logical of selected) {
    const target = workflowTarget(logical.target)
    if (!target)
      fail('unknown_target', `unknown logical target ${logical.target}`)
    const digest = configurationDigest(logical.configuration)
    const current = physical.get(target.id)
    if (current && current.configurationDigest !== digest) {
      fail(
        'configuration_mismatch',
        `logical targets sharing ${target.id} require one configuration`
      )
    }
    physical.set(target.id, {
      ...(current ?? {}),
      configuration: logical.configuration,
      configurationDigest: digest,
      logicalTargets: [...(current?.logicalTargets ?? []), logical.target],
      target,
    })
  }
  return physical
}

function publicReceipt(input) {
  const receipt = {
    revision: input.revision,
    repository: input.repository,
    workflow: input.workflow,
    controlRevision: input.controlRevision,
    runId: String(input.runId),
    attempt: Number(input.attempt),
    target: input.target,
    platform: input.platform,
    configurationDigest: input.configurationDigest,
    inputFingerprint: input.inputFingerprint,
    image: input.image,
    ciPassed: true,
    admissionPassed: true,
  }
  return receipt
}

function validatePublicReceipt(receipt, expected) {
  plainObject('preview receipt', receipt)
  for (const field of [
    'revision',
    'repository',
    'workflow',
    'controlRevision',
    'target',
    'platform',
    'configurationDigest',
  ]) {
    const wanted =
      field === 'repository'
        ? REPOSITORY
        : field === 'workflow'
          ? WORKFLOW_PATH
          : expected[field]
    if (receipt[field] !== wanted) {
      fail('receipt_mismatch', `${expected.target}: receipt ${field} differs`)
    }
  }
  if (String(receipt.runId) !== String(expected.runId)) {
    fail('receipt_mismatch', `${expected.target}: receipt run differs`)
  }
  if (Number(receipt.attempt) !== Number(expected.attempt)) {
    fail('receipt_mismatch', `${expected.target}: receipt attempt differs`)
  }
  digest('receipt input fingerprint', receipt.inputFingerprint)
  const image = text('receipt image', receipt.image)
  const at = image.lastIndexOf('@')
  if (
    at <= 0 ||
    image.slice(0, at) !== expected.imageRepository ||
    !DIGEST.test(image.slice(at + 1))
  ) {
    fail(
      'receipt_mismatch',
      `${expected.target}: receipt image is outside preview inventory`
    )
  }
  if (receipt.ciPassed !== true || receipt.admissionPassed !== true) {
    fail(
      'receipt_mismatch',
      `${expected.target}: receipt success flags are absent`
    )
  }
  return publicReceipt(receipt)
}

function parseJson(body, label) {
  try {
    return JSON.parse(Buffer.isBuffer(body) ? body.toString('utf8') : body)
  } catch {
    fail('invalid_evidence', `${label} returned malformed JSON`)
  }
}

function isPendingRun(run) {
  return run?.status === 'queued' || run?.status === 'in_progress'
}

function validateRunIdentity(run, expected) {
  if (!run || typeof run !== 'object' || Array.isArray(run)) {
    fail('run_mismatch', `${expected.label} is unavailable`)
  }
  if (run.repository?.full_name !== REPOSITORY) {
    fail('run_mismatch', `${expected.label} repository differs`)
  }
  if (run.path !== WORKFLOW_PATH) {
    fail('run_mismatch', `${expected.label} workflow path differs`)
  }
  if (run.event !== expected.event) {
    fail('run_mismatch', `${expected.label} event differs`)
  }
  if (run.head_sha !== expected.sha) {
    fail('run_mismatch', `${expected.label} source revision differs`)
  }
  if (!Number.isSafeInteger(Number(run.id)) || Number(run.id) < 1) {
    fail('run_mismatch', `${expected.label} has no stable id`)
  }
  if (
    !Number.isSafeInteger(Number(run.run_attempt)) ||
    Number(run.run_attempt) < 1
  ) {
    fail('run_mismatch', `${expected.label} has no current attempt`)
  }
}

function validateCompletedRun(run, label) {
  if (run.status !== 'completed') {
    fail('run_pending', `${label} is ${String(run.status)}`)
  }
  if (run.conclusion !== 'success') {
    fail('run_failed', `${label} concluded ${String(run.conclusion)}`)
  }
}

function createAdapter(options = {}) {
  const environment = options.environment ?? process.env
  const transport = options.transport ?? createProcessTransport()
  const token = environment[TOKEN_NAME]
  const controlRef = environment[CONTROL_REF_NAME]
  const now = options.now ?? Date.now
  let expectedControlRevision
  const ghEnv = token ? ghEnvironment(environment, token) : null
  const tempRoot = mkdtempSync(join(tmpdir(), 'klicker-preview-images-'))
  const registryCache = new Map()
  const workflowCache = new Map()
  const artifactCache = new Map()
  const registryEnvironment = {
    PATH: environment.PATH,
    ...(environment.DEVROUTER_PREVIEW_DOCKER_CONFIG
      ? { DOCKER_CONFIG: environment.DEVROUTER_PREVIEW_DOCKER_CONFIG }
      : {}),
  }
  const extractArtifact =
    options.extractArtifact ??
    ((bytes, member) => {
      const archive = join(
        tempRoot,
        `artifact-${createHash('sha256').update(bytes).digest('hex')}.zip`
      )
      writeFileSync(archive, bytes)
      try {
        return transport
          .run('unzip', ['-p', archive, member], {
            maxBuffer: memberLimit(member),
            timeoutMs: COMMAND_TIMEOUT_MS,
          })
          .stdout.toString('utf8')
      } finally {
        rmSync(archive, { force: true })
      }
    })

  function gh(args, optionsForCommand = {}) {
    if (!ghEnv) {
      fail('credentials_unavailable', `${TOKEN_NAME} is unavailable`)
    }
    return transport.run('gh', args, {
      ...optionsForCommand,
      env: ghEnv,
    }).stdout
  }

  function ghJson(endpoint, extra = []) {
    return parseJson(
      gh(['api', '--method', 'GET', endpoint, ...extra]),
      'GitHub API'
    )
  }

  async function pages(endpoint, collection, maximum, label) {
    const items = []
    for (let page = 1; page <= maximum; page += 1) {
      const separator = endpoint.includes('?') ? '&' : '?'
      const data = ghJson(`${endpoint}${separator}page=${page}&per_page=100`)
      const batch = data?.[collection]
      if (!Array.isArray(batch)) {
        fail('invalid_evidence', `${label} response has no ${collection}`)
      }
      items.push(...batch)
      if (batch.length < 100) return items
    }
    fail('evidence_limit', `${label} exceeded ${maximum * 100} records`)
  }

  async function sourceCi(revision, contexts = REQUIRED_CONTEXTS) {
    const checks = await pages(
      `repos/${REPOSITORY}/commits/${revision}/check-runs?filter=all`,
      'check_runs',
      MAX_DISCOVERY_PAGES,
      'source checks'
    )
    for (const name of contexts) {
      const matches = checks
        .filter(
          (check) =>
            check?.name === name &&
            check?.head_sha === revision &&
            check?.app?.slug === 'github-actions'
        )
        .sort((left, right) => Number(right.id ?? 0) - Number(left.id ?? 0))
      const current = matches[0]
      if (!current) {
        fail(
          'source_ci_missing',
          `source check ${name} is absent for ${revision}`
        )
      }
      if (current.status !== 'completed' || current.conclusion !== 'success') {
        fail(
          'source_ci_blocked',
          `source check ${name} is ${String(current.status)}/${String(current.conclusion)}`
        )
      }
    }
  }

  async function workflowAt(ref, sourceBranch) {
    const content = workflowContent(ref)
    try {
      ;(options.validateWorkflow ?? validateStagingWorkflow)({
        content,
        path: WORKFLOW_PATH,
        sourceBranch,
      })
    } catch {
      fail(
        'workflow_mismatch',
        'producer workflow blob is outside the trusted inventory'
      )
    }
  }

  function workflowContent(ref) {
    if (!workflowCache.has(ref)) {
      const body = gh([
        'api',
        '--method',
        'GET',
        `repos/${REPOSITORY}/contents/${WORKFLOW_PATH}?ref=${ref}`,
        '--header',
        'Accept: application/vnd.github.raw+json',
      ])
      const content = body.toString('utf8')
      if (content.length === 0 || content.length > MAX_RECEIPT_BYTES) {
        fail(
          'workflow_mismatch',
          'producer workflow blob is outside the read budget'
        )
      }
      workflowCache.set(ref, content)
    }
    return workflowCache.get(ref)
  }

  function validatePreviewDispatcher() {
    const content = workflowContent(expectedControlRevision)
    if (
      !/^run-name:[ ]*[$][{][{][ ]*inputs[.]correlationId[ ]*[}][}][ ]*$/m.test(
        content
      ) &&
      !/^run-name:[ ]*>-\n[ ]*[$][{][{][ ]*github[.]event_name == 'workflow_dispatch' && (?:inputs[.]correlationId|[(]inputs[.]evidenceRequestJson) /m.test(
        content
      )
    ) {
      fail(
        'producer_unavailable',
        'the reviewed workflow does not expose correlationId as its run-name'
      )
    }
    const marker = '\n  workflow_dispatch:\n'
    const offset = content.indexOf(marker)
    if (offset < 0) {
      fail(
        'producer_unavailable',
        'the reviewed workflow has no dispatch trigger'
      )
    }
    const block = content.slice(offset + marker.length)
    for (const input of [
      'buildConfigurationJson',
      'correlationId',
      'platform',
      'sourceSha',
      'targets',
    ]) {
      if (!new RegExp(`^      ${input}:$`, 'm').test(block)) {
        fail('producer_unavailable', `the reviewed workflow lacks ${input}`)
      }
    }
  }

  async function listDispatchedRuns() {
    return pages(
      `repos/${REPOSITORY}/actions/runs?event=workflow_dispatch`,
      'workflow_runs',
      MAX_DISCOVERY_PAGES,
      'correlated runs'
    )
  }

  async function listPushRuns(revision) {
    const runs = await pages(
      `repos/${REPOSITORY}/actions/workflows/${WORKFLOW_FILE}/runs?event=push&head_sha=${revision}`,
      'workflow_runs',
      MAX_DISCOVERY_PAGES,
      'staging publisher runs'
    )
    return runs
      .filter(
        (run) =>
          run?.repository?.full_name === REPOSITORY &&
          run?.path === WORKFLOW_PATH &&
          run?.event === 'push' &&
          run?.head_sha === revision &&
          String(run?.head_branch ?? '').startsWith('v3')
      )
      .sort(
        (left, right) =>
          Number(right.id ?? 0) - Number(left.id ?? 0) ||
          Number(right.run_attempt ?? 0) - Number(left.run_attempt ?? 0)
      )
  }

  async function listJobs(run) {
    return pages(
      `repos/${REPOSITORY}/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`,
      'jobs',
      MAX_DISCOVERY_PAGES,
      'workflow jobs'
    )
  }

  function requireJob(jobs, run, name, startedAfter) {
    const matches = jobs.filter((job) => job?.name === name)
    if (matches.length !== 1) {
      fail('job_mismatch', `${name} has ${matches.length} current-attempt jobs`)
    }
    const job = matches[0]
    if (
      Number(job.id) < 1 ||
      String(job.run_id) !== String(run.id) ||
      Number(job.run_attempt) !== Number(run.run_attempt) ||
      job.head_sha !== (startedAfter?.headSha ?? job.head_sha) ||
      job.status !== 'completed' ||
      job.conclusion !== 'success'
    ) {
      fail('job_mismatch', `${name} is not a successful current-attempt job`)
    }
    if (startedAfter?.headSha && job.head_sha !== startedAfter.headSha) {
      fail('job_mismatch', `${name} belongs to another source revision`)
    }
    if (startedAfter?.requireStarted && typeof job.started_at !== 'string') {
      fail('job_mismatch', `${name} has no start time`)
    }
    return job
  }

  async function listArtifacts(run) {
    return pages(
      `repos/${REPOSITORY}/actions/runs/${run.id}/artifacts`,
      'artifacts',
      MAX_ARTIFACT_PAGES,
      'workflow artifacts'
    )
  }

  function selectArtifact(artifacts, name, job) {
    const matches = artifacts.filter(
      (artifact) => artifact?.name === name && artifact?.expired === false
    )
    if (matches.length !== 1) {
      fail(
        'artifact_mismatch',
        `${name} has ${matches.length} unexpired artifacts`
      )
    }
    const artifact = matches[0]
    if (
      Number(artifact.id) < 1 ||
      !Number.isSafeInteger(Number(artifact.size_in_bytes)) ||
      Number(artifact.size_in_bytes) < 1 ||
      Number(artifact.size_in_bytes) > MAX_ARTIFACT_BYTES ||
      typeof artifact.created_at !== 'string' ||
      typeof job.started_at !== 'string' ||
      artifact.created_at < job.started_at
    ) {
      fail(
        'artifact_mismatch',
        `${name} is not bound to the current run attempt`
      )
    }
    return artifact
  }

  // Full Trivy inventories and the KEV catalogue can exceed the receipt limit.
  function memberLimit(member) {
    return /^(?:[0-9]+\/)?(?:findings|sbom|catalogue)[.]json$/.test(member)
      ? MAX_REPORT_BYTES
      : MAX_RECEIPT_BYTES
  }

  function artifactContent(artifact, member) {
    const bytes =
      artifactCache.get(artifact.id) ??
      gh([
        'api',
        '--method',
        'GET',
        `repos/${REPOSITORY}/actions/artifacts/${artifact.id}/zip`,
      ])
    if (bytes.byteLength < 1 || bytes.byteLength > MAX_ARTIFACT_BYTES) {
      fail(
        'artifact_mismatch',
        `${artifact.name} is outside the download budget`
      )
    }
    artifactCache.set(artifact.id, bytes)
    let content
    try {
      content = extractArtifact(bytes, member)
    } catch {
      fail('artifact_mismatch', `${artifact.name} does not contain ${member}`)
    }
    if (Buffer.byteLength(content) > memberLimit(member)) {
      fail(
        'artifact_mismatch',
        `${artifact.name}/${member} exceeds the receipt budget`
      )
    }
    return content
  }

  function artifactMember(artifact, member) {
    try {
      return JSON.parse(artifactContent(artifact, member))
    } catch (error) {
      if (error?.code === 'artifact_mismatch') throw error
      fail('artifact_mismatch', `${artifact.name}/${member} is not JSON`)
    }
  }

  function inspectRegistryImage(reference, platform) {
    const key = `${reference}\u0000${platform}`
    if (registryCache.has(key)) return registryCache.get(key)
    const inspection = Promise.resolve().then(() => {
      const raw = inspectRaw(reference)
      let manifest
      try {
        manifest = JSON.parse(raw)
      } catch {
        fail(
          'registry_platform_unknown',
          `${reference}: registry manifest is malformed`
        )
      }
      if (Array.isArray(manifest?.manifests)) {
        const wanted = platform.slice('linux/'.length)
        const matches = manifest.manifests.filter((entry) => {
          const candidate = entry?.platform
          if (
            !candidate ||
            candidate.os === 'unknown' ||
            candidate.architecture === 'unknown'
          ) {
            return false
          }
          return candidate.os === 'linux' && candidate.architecture === wanted
        })
        if (matches.length !== 1) {
          fail(
            'registry_platform_mismatch',
            `${reference} does not contain exactly one ${platform} manifest`
          )
        }
      } else if (manifest?.config) {
        const metadata = parseJson(
          transport.run(
            'docker',
            [
              'buildx',
              'imagetools',
              'inspect',
              reference,
              '--format',
              '{{json .Image}}',
            ],
            { timeoutMs: COMMAND_TIMEOUT_MS, env: registryEnvironment }
          ).stdout,
          'registry image metadata'
        )
        const candidate = metadata?.platform ??
          metadata?.Platform ??
          metadata?.image?.platform ??
          metadata?.Image?.Platform ?? {
            os: metadata?.os,
            architecture: metadata?.architecture,
          }
        if (
          candidate?.os !== 'linux' ||
          candidate.architecture !== platform.slice('linux/'.length)
        ) {
          fail(
            'registry_platform_mismatch',
            `${reference} cannot prove ${platform}`
          )
        }
      } else {
        fail(
          'registry_platform_unknown',
          `${reference} has no readable OCI manifest`
        )
      }
      return true
    })
    registryCache.set(key, inspection)
    return inspection
  }

  function inspectRaw(reference) {
    return transport
      .run('docker', ['buildx', 'imagetools', 'inspect', reference, '--raw'], {
        env: registryEnvironment,
        timeoutMs: COMMAND_TIMEOUT_MS,
      })
      .stdout.toString('utf8')
  }

  async function validatePinnedImages(request) {
    for (const reference of request.pinnedImages) {
      await inspectRegistryImage(reference, request.platform)
    }
  }

  function correlatedRun(request, runs) {
    const matches = runs.filter(
      (run) =>
        (run?.display_title === request.correlation ||
          (CHILD_TITLE.test(run?.display_title) &&
            run.display_title.startsWith(`${request.correlation}:`))) &&
        run?.repository?.full_name === REPOSITORY &&
        run?.path === WORKFLOW_PATH &&
        run?.event === 'workflow_dispatch'
    )
    if (matches.length > 1) {
      fail(
        'correlation_ambiguous',
        'more than one producing run carries the correlation'
      )
    }
    const run = matches[0]
    if (!run) return null
    validateRunIdentity(run, {
      event: 'workflow_dispatch',
      label: 'correlated preview run',
      sha: request.controlRevision,
    })
    return run
  }

  async function previewReceipts(request, run, physical, discovery = false) {
    validateCompletedRun(run, 'correlated preview run')
    const jobs = await listJobs(run)
    // Only the build/operation path can validate versioned evidence. Never
    // interpret a report reference from a newer producer as a legacy filename.
    if (jobs.some((job) => job.name.startsWith('preview-admission-'))) return []
    const finalize = requireJob(jobs, run, 'preview-finalize', {
      headSha: run.head_sha,
      requireStarted: true,
    })

    const artifacts = await listArtifacts(run)
    const receiptArtifact = selectArtifact(
      artifacts,
      `preview-images-${run.display_title}`,
      finalize
    )
    const envelope = artifactMember(receiptArtifact, PREVIEW_RECEIPT_MEMBER)
    if (!Array.isArray(envelope?.receipts)) {
      fail(
        'artifact_mismatch',
        'preview receipt envelope has no receipts array'
      )
    }
    if (envelope.receipts.length === 0)
      fail('receipt_missing', 'completed preview run carries no image receipts')
    const byTarget = new Map()
    for (const receipt of envelope.receipts) {
      if (typeof receipt?.target === 'string') {
        const values = byTarget.get(receipt.target) ?? []
        values.push(receipt)
        byTarget.set(receipt.target, values)
      }
    }
    const result = []
    for (const entry of physical.values()) {
      if (!entry.logicalTargets.some((target) => byTarget.has(target))) continue
      if (
        discovery &&
        !entry.logicalTargets.some((target) =>
          (byTarget.get(target) ?? []).some(
            (receipt) =>
              receipt.revision === request.revision &&
              receipt.controlRevision === request.controlRevision &&
              receipt.platform === request.platform &&
              receipt.configurationDigest === entry.configurationDigest
          )
        )
      )
        continue
      const suffix = PLATFORMS[request.platform]
      requireJob(jobs, run, `preview-${entry.target.id}-${suffix}`, {
        headSha: run.head_sha,
        requireStarted: true,
      })
      const scanJob = requireJob(jobs, run, `preview-scan-${entry.target.id}`, {
        headSha: run.head_sha,
        requireStarted: true,
      })
      for (const target of entry.logicalTargets) {
        const matches = byTarget.get(target) ?? []
        // A selective publication may cover only some aliases of this image.
        // Leave the rest for another verified run or the missing-target build.
        if (matches.length === 0) continue
        if (matches.length !== 1) {
          fail(
            'receipt_missing',
            `${target} has ${matches.length} preview receipts`
          )
        }
        const receipt = validatePublicReceipt(matches[0], {
          attempt: run.run_attempt,
          controlRevision: request.controlRevision,
          configurationDigest: entry.configurationDigest,
          imageRepository: `ghcr.io/${REPOSITORY}/${entry.target.image}`,
          platform: request.platform,
          revision: request.revision,
          runId: run.id,
          target,
        })
        await inspectRegistryImage(receipt.image, request.platform)
        await admitScan({
          artifacts,
          imageDigest: receipt.image.slice(receipt.image.lastIndexOf('@') + 1),
          repository: receipt.image.slice(0, receipt.image.lastIndexOf('@')),
          platform: request.platform,
          revision: request.revision,
          run,
          scanArtifact: `preview-scan-${entry.target.id}`,
          scanJob,
          targetId: entry.target.id,
          receiptMember: `image-scan-${entry.target.id}-receipt.json`,
          preview: true,
        })
        result.push(receipt)
      }
    }
    return result
  }

  async function existingPreviewReceipts(request, runs, available) {
    const candidates = runs
      .filter(
        (run) =>
          run?.display_title !== request.correlation &&
          CORRELATION.test(run?.display_title) &&
          run?.repository?.full_name === REPOSITORY &&
          run?.path === WORKFLOW_PATH &&
          run?.event === 'workflow_dispatch' &&
          run?.head_sha === request.controlRevision &&
          run?.status === 'completed' &&
          run?.conclusion === 'success'
      )
      .sort((left, right) => Number(right.id) - Number(left.id))
      .slice(0, MAX_PREVIEW_REUSE_RUNS)
    const receipts = []
    for (const run of candidates) {
      const missing = expectedPhysicalTargets(
        request.targets.filter((entry) => !available.has(entry.target))
      )
      if (missing.size === 0) break
      validateRunIdentity(run, {
        event: 'workflow_dispatch',
        label: 'existing preview run',
        sha: request.controlRevision,
      })
      for (const receipt of await previewReceipts(
        request,
        run,
        missing,
        true
      )) {
        available.add(receipt.target)
        receipts.push(receipt)
      }
    }
    return receipts
  }

  async function stagingOrigins(request, missing, physical) {
    const attempts = []
    for (const target of missing) {
      const entry = physical.get(workflowTarget(target).id)
      if (entry.logicalTargets[0] !== target) continue
      const published = PREVIEW_STAGING_IMAGES.find(
        (candidate) => candidate.logicalTarget === target
      )
      if (!published) continue
      const staging = stagingTargetForPreview(entry.target)
      if (
        request.platform !== published.platform ||
        staging?.reuse !== true ||
        published.scan !== true ||
        Object.keys(entry.configuration).length !== 0
      ) {
        continue
      }
      attempts.push({ entry, published, staging })
    }
    if (attempts.length === 0) return new Map()

    const runs = await listPushRuns(request.revision)
    if (runs.length === 0) return new Map()
    const run = runs[0]
    if (isPendingRun(run)) {
      fail(
        'existing_reuse_unprovable',
        'the exact staging publisher run is still pending'
      )
    }
    validateRunIdentity(run, {
      event: 'push',
      label: 'staging publisher run',
      sha: request.revision,
    })
    validateCompletedRun(run, 'staging publisher run')
    // Staging runs build from the source SHA. The separate preview scan runs
    // on the installed controller revision.
    await workflowAt(run.head_sha, run.head_branch)

    const jobs = await listJobs(run)
    const artifacts = await listArtifacts(run)
    requireJob(jobs, run, 'build-images-status', {
      headSha: request.revision,
      requireStarted: true,
    })
    const origins = new Map()
    for (const { entry, published, staging } of attempts) {
      const buildJob = requireJob(jobs, run, buildJobName(staging), {
        headSha: request.revision,
        requireStarted: true,
      })
      const scanJob = requireJob(jobs, run, scanJobName(staging), {
        headSha: request.revision,
        requireStarted: true,
      })
      const digestArtifact = selectArtifact(
        artifacts,
        published.buildArtifact,
        buildJob
      )
      const digestText = artifactContent(digestArtifact, 'digest.txt')
      const imageDigest = digestText.trim()
      if (!DIGEST.test(imageDigest)) {
        fail('artifact_mismatch', `${staging.id} published no image digest`)
      }
      const fingerprint = artifactMember(
        digestArtifact,
        `image-input-fingerprint-${staging.id}.json`
      )
      if (fingerprint?.target !== staging.id) {
        fail(
          'artifact_mismatch',
          `${staging.id} published another target fingerprint`
        )
      }
      digest('staging input fingerprint', fingerprint.fingerprint)
      const reuse = artifactMember(
        digestArtifact,
        `image-reuse-${staging.id}.json`
      )
      if (
        reuse?.schemaVersion !== 1 ||
        typeof reuse?.adopted !== 'boolean' ||
        reuse?.digest !== imageDigest ||
        reuse?.tag !== fingerprint.tag
      ) {
        fail(
          'existing_reuse_unprovable',
          `${staging.id} did not admit this exact digest and fingerprint in the requested run`
        )
      }
      const repository = `ghcr.io/${REPOSITORY}/${published.image}`
      const image = `${repository}@${imageDigest}`

      await admitScan({
        artifacts,
        imageDigest,
        platform: published.platform,
        repository,
        revision: request.revision,
        run,
        scanArtifact: published.scanArtifact,
        receiptMember: receiptFileName(published.scanArtifact),
        scanJob,
        targetId: staging.id,
      })
      // A successful staging scan establishes provenance only. Its policy may
      // warn on a finding that blocks the requested preview.
      origins.set(entry.target.id, {
        entry,
        metadata: buildMetadata({
          id: entry.target.id,
          logicalTargets: entry.logicalTargets,
          image,
          imageDigest,
          inputFingerprint: fingerprint.fingerprint,
          configurationDigest: entry.configurationDigest,
          platform: request.platform,
          sourceRevision: request.revision,
          controlRevision: run.head_sha,
        }),
        build: {
          runId: String(run.id),
          attempt: String(run.run_attempt),
          sourceRevision: request.revision,
          controlRevision: run.head_sha,
        },
        evidence: null,
      })
    }
    return origins
  }

  async function verifyStagingOrigins(entries, revision, platform) {
    try {
      const targets = entries.flatMap(({ metadata }) =>
        metadata.logicalTargets.map((target) => ({ target, configuration: {} }))
      )
      const origins = await stagingOrigins(
        { revision, platform },
        targets.map((item) => item.target),
        expectedPhysicalTargets(targets)
      )
      for (const { metadata, build } of entries) {
        const origin = origins.get(metadata.id)
        if (
          !isDeepStrictEqual(origin?.metadata, metadata) ||
          !isDeepStrictEqual(origin?.build, build)
        )
          fail(
            'artifact_mismatch',
            'staging operation differs from the original publication'
          )
      }
    } finally {
      rmSync(tempRoot, { force: true, recursive: true })
    }
  }

  async function admitScan({
    artifacts,
    imageDigest,
    platform,
    repository,
    revision,
    run,
    scanArtifact,
    scanJob,
    targetId,
    receiptMember,
    preview = false,
  }) {
    const artifact = selectArtifact(artifacts, scanArtifact, scanJob)
    const scanReceipt = artifactMember(artifact, receiptMember)
    if (preview && environment[ADMISSION_SELECTION_NAME])
      fail(
        'scan_admission_missing',
        'restricted previews require versioned current evidence'
      )
    if (preview) {
      const reportName = scanReceipt.reports?.findings
      if (
        typeof reportName !== 'string' ||
        /[\\/]/.test(reportName) ||
        !reportName.endsWith('.json')
      ) {
        fail('scan_admission_missing', `${targetId}: invalid findings member`)
      }
      const report = artifactMember(artifact, reportName)
      if (
        !report ||
        typeof report.SchemaVersion !== 'number' ||
        !Object.hasOwn(report, 'Results') ||
        (report.Results !== null && !Array.isArray(report.Results))
      ) {
        fail('scan_admission_missing', `${targetId}: malformed findings report`)
      }
      const policy = parseExceptionPolicy(
        environment[SCAN_POLICY_NAME],
        { sourceRevision: revision, platform },
        now()
      )
      const { summary, admission } = evaluatePreviewScan(
        report.Results ?? [],
        targetId,
        policy
      )
      if (
        summary.violation ||
        !isDeepStrictEqual(scanReceipt.previewAdmission, admission)
      ) {
        fail(
          'scan_admission_missing',
          `${targetId}: findings or exception annotation differ from operator policy`
        )
      }
    }
    if (
      !preview &&
      Object.hasOwn(scanReceipt?.policy ?? {}, 'fixableFindings') &&
      scanReceipt.policy.fixableFindings !== 'warned-not-gating'
    )
      fail('scan_admission_missing', 'unknown staging scan policy')
    const decision = validateScanReceipt(scanReceipt, {
      allowPreviewExceptions: preview,
      candidateSha: revision,
      digest: imageDigest,
      image: repository,
      runAttempt: run.run_attempt,
      runId: run.id,
    })
    if (!decision.ok || scanReceipt.artifact?.architecture !== platform) {
      fail(
        'scan_admission_missing',
        `${targetId}: ${decision.ok ? 'wrong platform' : decision.reason}`
      )
    }
  }

  function currentControl() {
    if (
      ghJson(`repos/${REPOSITORY}/commits/${encodeURIComponent(controlRef)}`)
        .sha !== expectedControlRevision
    )
      fail('control_mismatch', 'trusted controller ref moved during admission')
  }

  function verifiedEvidence(evidence, artifact, expected, prefix = '') {
    if (
      evidence.schemaVersion !== EVIDENCE_SCHEMA ||
      !isDeepStrictEqual(evidence.metadata, expected.metadata) ||
      !isDeepStrictEqual(evidence.build, expected.build)
    )
      fail('artifact_mismatch', 'scan evidence differs from its original build')
    return evidenceFiles(evidence, (member) =>
      artifactContent(artifact, `${prefix}${member}`)
    )
  }

  function buildKey({ metadata, build }) {
    return `${metadata.id}:${build.runId}:${build.attempt}`
  }

  async function buildEvidenceCandidates(request, runs, physical) {
    const candidates = new Map()
    const completed = runs
      .filter(
        (run) =>
          run.event === 'workflow_dispatch' &&
          run.path === WORKFLOW_PATH &&
          run.repository?.full_name === REPOSITORY &&
          (run.head_sha === request.controlRevision ||
            ADMISSION_REGISTRY.producers.includes(run.head_sha)) &&
          run.status === 'completed'
      )
      .sort((a, b) => b.id - a.id)
    // Keep successful builds, recoverable failed builds and rescans in
    // separate bounded windows. Always include the exact parent if present.
    const builds = completed.filter((run) =>
      CORRELATION.test(run.display_title)
    )
    const successful = builds
      .filter((run) => run.conclusion === 'success')
      .slice(0, MAX_PREVIEW_REUSE_RUNS)
    const recoverable = builds
      .filter((run) => run.conclusion !== 'success')
      .slice(0, MAX_PREVIEW_REUSE_RUNS)
    const buildRuns = builds.filter(
      (run) =>
        run.display_title === request.correlation ||
        successful.includes(run) ||
        recoverable.includes(run)
    )
    const operationRuns = completed
      .filter((run) => CHILD_TITLE.exec(run.display_title)?.[1] === 'scan')
      .slice(0, MAX_PREVIEW_REUSE_RUNS)
    const covered = new Set()
    for (const run of buildRuns) {
      if (covered.size === request.missing.length) break
      validateRunIdentity(run, {
        event: 'workflow_dispatch',
        label: 'build evidence',
        sha: run.head_sha,
      })
      const jobs = await listJobs(run)
      const artifacts = await listArtifacts(run)
      for (const entry of physical.values()) {
        if (entry.logicalTargets.every((target) => covered.has(target)))
          continue
        const jobName = `preview-${entry.target.id}-${PLATFORMS[request.platform]}`
        if (
          !jobs.some(
            (job) => job.name === jobName && job.conclusion === 'success'
          )
        )
          continue
        const buildJob = requireJob(jobs, run, jobName, {
          headSha: run.head_sha,
          requireStarted: true,
        })
        if (
          !artifacts.some(
            (artifact) => artifact.name === `preview-build-${entry.target.id}`
          )
        )
          continue
        const artifact = selectArtifact(
          artifacts,
          `preview-build-${entry.target.id}`,
          buildJob
        )
        const metadata = artifactMember(artifact, 'preview-build.json')
        if (
          metadata.sourceRevision !== request.revision ||
          metadata.platform !== request.platform ||
          metadata.configurationDigest !== entry.configurationDigest
        )
          continue
        const normalized = buildMetadata({
          ...metadata,
          imageDigest: metadata.digest,
        })
        if (
          !isDeepStrictEqual(normalized, metadata) ||
          metadata.controlRevision !== run.head_sha ||
          metadata.id !== entry.target.id ||
          metadata.image !==
            `ghcr.io/${REPOSITORY}/${entry.target.image}@${metadata.digest}` ||
          !metadata.logicalTargets.every((target) =>
            entry.target.logicalTargets.includes(target)
          )
        )
          fail('artifact_mismatch', 'invalid build evidence metadata')
        const logicalTargets = entry.logicalTargets.filter(
          (target) =>
            !covered.has(target) && metadata.logicalTargets.includes(target)
        )
        if (!logicalTargets.length) continue
        const candidate = {
          metadata,
          build: {
            runId: String(run.id),
            attempt: String(run.run_attempt),
            controlRevision: run.head_sha,
            sourceRevision: request.revision,
          },
          evidence: null,
          run,
          jobs,
          artifacts,
          entry: { ...entry, logicalTargets },
        }
        const scanName = `preview-scan-${entry.target.id}`
        if (
          jobs.some(
            (job) => job.name === scanName && job.conclusion === 'success'
          ) &&
          artifacts.some((artifact) => artifact.name === scanName)
        ) {
          const scanJob = requireJob(jobs, run, scanName, {
            headSha: run.head_sha,
            requireStarted: true,
          })
          const scanArtifact = selectArtifact(artifacts, scanName, scanJob)
          const evidence = artifactMember(
            scanArtifact,
            `image-scan-${entry.target.id}-receipt.json`
          )
          if (evidence.schemaVersion === EVIDENCE_SCHEMA) {
            if (
              evidence.scan.runId !== String(run.id) ||
              evidence.scan.attempt !== String(run.run_attempt) ||
              evidence.scan.controlRevision !== run.head_sha
            )
              fail('artifact_mismatch', 'scan producing run differs')
            candidate.files = verifiedEvidence(
              evidence,
              scanArtifact,
              candidate
            )
            candidate.raw = evidence
            candidate.evidence = {
              runId: String(run.id),
              attempt: String(run.run_attempt),
              controlRevision: run.head_sha,
              hash: objectHash(evidence),
            }
          }
        }
        candidates.set(buildKey(candidate), candidate)
        for (const target of logicalTargets) covered.add(target)
      }
    }
    return { candidates, operationRuns }
  }

  async function attachOperationEvidence(request, candidates, operationRuns) {
    for (const run of operationRuns) {
      validateRunIdentity(run, {
        event: 'workflow_dispatch',
        label: 'scan evidence',
        sha: run.head_sha,
      })
      const jobs = await listJobs(run)
      if (
        !jobs.some(
          (job) =>
            job.name === 'preview-evidence-operation' &&
            job.conclusion === 'success'
        )
      )
        continue
      const scanJob = requireJob(jobs, run, 'preview-evidence-operation', {
        headSha: run.head_sha,
        requireStarted: true,
      })
      const artifacts = await listArtifacts(run)
      const names = artifacts.filter((artifact) =>
        /^preview-operation-[a-f0-9]{64}$/.test(artifact.name)
      )
      if (names.length !== 1)
        fail(
          'artifact_mismatch',
          'operation evidence artifact is missing or ambiguous'
        )
      const artifact = selectArtifact(artifacts, names[0].name, scanJob)
      const manifest = parseEvidenceRequest(
        artifactMember(artifact, 'request.json')
      )
      if (
        manifest.controlRevision !== run.head_sha ||
        ![
          manifest.correlation,
          `${manifest.correlation}:${manifest.operation}:${manifest.parent}`,
        ].includes(run.display_title) ||
        artifact.name !== `preview-operation-${manifest.correlation}`
      )
        fail('artifact_mismatch', 'operation evidence correlation differs')
      if (
        manifest.operation !== 'scan' ||
        manifest.sourceRevision !== request.revision ||
        manifest.platform !== request.platform
      )
        continue
      for (let index = 0; index < manifest.entries.length; index++) {
        const entry = manifest.entries[index]
        if (entry.metadata.image === manifest.comparison?.baseline) continue
        const candidate = candidates.get(buildKey(entry))
        if (
          !candidate ||
          !isDeepStrictEqual(candidate.metadata, entry.metadata) ||
          !isDeepStrictEqual(candidate.build, entry.build) ||
          Number(candidate.evidence?.runId ?? 0) >= Number(run.id)
        )
          continue
        const evidence = artifactMember(
          artifact,
          `${index}/image-scan-${entry.metadata.id}-receipt.json`
        )
        if (
          !isDeepStrictEqual(evidence.scan, {
            runId: String(run.id),
            attempt: String(run.run_attempt),
            controlRevision: run.head_sha,
            sourceRevision: request.revision,
          })
        )
          fail('artifact_mismatch', 'operation scan producing run differs')
        candidate.files = verifiedEvidence(
          evidence,
          artifact,
          candidate,
          `${index}/`
        )
        candidate.raw = evidence
        candidate.evidence = {
          runId: String(run.id),
          attempt: String(run.run_attempt),
          controlRevision: run.head_sha,
          hash: objectHash(evidence),
          operation: { correlation: manifest.correlation, index },
        }
        candidate.run = run
        candidate.jobs = jobs
        candidate.artifacts = artifacts
        candidate.operation = { manifest, index }
      }
    }
  }

  function evidenceOperation(request, operation, candidates) {
    const selected = environment[ADMISSION_SELECTION_NAME] || ''
    const manifest = {
      parent: request.correlation,
      operation,
      controlRevision: request.controlRevision,
      sourceRevision: request.revision,
      platform: request.platform,
      selection: selected ? JSON.parse(selected) : '',
      comparison: null,
      entries: [...candidates.values()]
        .sort((a, b) => compareCodeUnits(buildKey(a), buildKey(b)))
        .map(({ metadata, build, evidence }) => ({
          metadata,
          build,
          evidence,
        })),
    }
    return parseEvidenceRequest({
      ...manifest,
      correlation: operationCorrelation(manifest),
    })
  }

  function checkedOperationReceipts(run, manifest, envelope) {
    if (
      !isDeepStrictEqual(envelope.request, manifest) ||
      !Array.isArray(envelope.receipts)
    )
      fail('artifact_mismatch', 'operation result linkage differs')
    const checked = new Map()
    let count = 0
    for (const entry of manifest.entries) {
      const { metadata } = entry
      if (metadata.image === manifest.comparison?.baseline) continue
      const receipts = metadata.logicalTargets.map((target) => {
        const matches = envelope.receipts.filter(
          (receipt) =>
            receipt.target === target && receipt.image === metadata.image
        )
        if (
          matches.length !== 1 ||
          matches[0].inputFingerprint !== metadata.inputFingerprint
        )
          fail(
            'receipt_mismatch',
            'operation receipt does not match the admitted image'
          )
        return validatePublicReceipt(matches[0], {
          attempt: run.run_attempt,
          runId: run.id,
          controlRevision: run.head_sha,
          revision: manifest.sourceRevision,
          target,
          platform: manifest.platform,
          configurationDigest: metadata.configurationDigest,
          imageRepository: metadata.image.split('@')[0],
        })
      })
      count += receipts.length
      checked.set(buildKey(entry), receipts)
    }
    if (count !== envelope.receipts.length)
      fail('receipt_mismatch', 'operation carries extra receipts')
    return checked
  }

  async function resolveEvidenceOperation(request, candidates, runs) {
    const receipts = []
    const admitted = []
    function finish(result, additional = []) {
      const images = new Set(result.receipts.map((receipt) => receipt.image))
      // One digest may have more than one original build. Revalidate all
      // contributing decisions, including a different expiry for each one.
      const proofs = [...admitted, ...additional]
      currentControl()
      for (const { evidence, files, decision } of proofs) {
        if (!images.has(evidence.metadata.image)) continue
        verifyAdmission(decision, {
          evidence,
          files,
          controlRevision: request.controlRevision,
          selection: environment[ADMISSION_SELECTION_NAME],
          now: now(),
        })
      }
      for (const { evidence, decision } of proofs) {
        if (
          !images.has(evidence.metadata.image) ||
          (!decision.warnings.length && !decision.accepted.length)
        )
          continue
        const diagnostic = {
          event: 'image-admission-warning',
          image: evidence.metadata.image,
          warnings: decision.warnings,
          accepted: decision.accepted,
        }
        if (options.diagnostic) options.diagnostic(diagnostic)
        else
          process.stderr.write(
            `preview-images: ${JSON.stringify(diagnostic)}\n`
          )
      }
      return result
    }
    const scan = new Map()
    const evaluate = new Map()
    for (const [key, candidate] of candidates) {
      if (!candidate.raw) {
        scan.set(key, candidate)
        continue
      }
      let decision
      try {
        decision = evaluateAdmission({
          evidence: candidate.raw,
          files: candidate.files,
          controlRevision: request.controlRevision,
          selection: environment[ADMISSION_SELECTION_NAME],
          now: now(),
        })
      } catch (error) {
        if (error.code !== 'scan_stale') throw error
        scan.set(key, candidate)
        continue
      }
      if (decision.result === 'block')
        fail('scan_admission_blocked', 'current image findings block admission')
      const name = candidate.operation
        ? 'preview-operation-admission'
        : `preview-admission-${candidate.metadata.id}`
      const admissionJobs = candidate.jobs.filter(
        (job) => job.name === name && job.conclusion === 'success'
      )
      if (
        admissionJobs.length !== 1 ||
        candidate.run.conclusion !== 'success'
      ) {
        evaluate.set(key, candidate)
        continue
      }
      const artifact = selectArtifact(
        candidate.artifacts,
        candidate.operation
          ? `preview-operation-result-${candidate.operation.manifest.correlation}`
          : name,
        requireJob(candidate.jobs, candidate.run, name)
      )
      const recorded = artifactMember(
        artifact,
        candidate.operation
          ? `${candidate.operation.index}/admission.json`
          : 'admission.json'
      )
      if (
        recorded.schemaVersion !== DECISION_SCHEMA ||
        recorded.controlRevision !== candidate.run.head_sha ||
        recorded.evidenceHash !== objectHash(candidate.raw) ||
        !isDeepStrictEqual(recorded.reports, decision.reports)
      )
        fail('artifact_mismatch', 'admission decision origin differs')
      if (candidate.operation) {
        checkedOperationReceipts(
          candidate.run,
          candidate.operation.manifest,
          artifactMember(artifact, 'result.json')
        )
      }
      if (recorded.controlRevision !== request.controlRevision) {
        evaluate.set(key, candidate)
        continue
      }
      if (
        recorded.installationId !== decision.installationId ||
        !isDeepStrictEqual(
          recorded.accepted.map((entry) => entry.id).sort(),
          decision.accepted.map((entry) => entry.id).sort()
        )
      ) {
        verifyAdmission(recorded, {
          evidence: candidate.raw,
          files: candidate.files,
          controlRevision: request.controlRevision,
          selection:
            recorded.installationId === null
              ? ''
              : {
                  installationId: recorded.installationId,
                  approvalIds: recorded.accepted.map((entry) => entry.id),
                },
          now: Math.min(now(), Date.parse(recorded.decidedAt)),
        })
        evaluate.set(key, candidate)
        continue
      }
      verifyAdmission(recorded, {
        evidence: candidate.raw,
        files: candidate.files,
        controlRevision: request.controlRevision,
        selection: environment[ADMISSION_SELECTION_NAME],
        now: now(),
      })
      requireJob(
        candidate.jobs,
        candidate.run,
        candidate.operation ? 'preview-operation-admission' : 'preview-finalize'
      )
      await inspectRegistryImage(candidate.metadata.image, request.platform)
      admitted.push({
        evidence: candidate.raw,
        files: candidate.files,
        decision: recorded,
      })
      for (const target of candidate.entry.logicalTargets)
        receipts.push(
          publicReceipt({
            ...candidate.metadata,
            revision: request.revision,
            repository: REPOSITORY,
            workflow: WORKFLOW_PATH,
            controlRevision: request.controlRevision,
            runId: candidate.run.id,
            attempt: candidate.run.run_attempt,
            target,
          })
        )
    }
    // A rescan would change the evidence hash of a separate exact approval.
    const operations = []
    const additional = []
    let pending = false
    for (const [kind, group] of [
      ['scan', scan],
      ['evaluate', evaluate],
    ]) {
      if (!group.size) continue
      const manifest = evidenceOperation(request, kind, group)
      const result = await resolveChild(request, group, runs, manifest)
      if (result.operation) operations.push(result.operation)
      if (result.pending) pending = true
      receipts.push(...result.receipts)
      additional.push(...result.proofs)
    }
    return finish({ receipts, pending, operations }, additional)
  }

  async function resolveChild(request, candidates, runs, manifest) {
    const linked = runs.filter(
      (run) =>
        run.repository?.full_name === REPOSITORY &&
        run.path === WORKFLOW_PATH &&
        run.event === 'workflow_dispatch' &&
        CHILD_TITLE.test(run.display_title) &&
        run.display_title.endsWith(
          `:${manifest.operation}:${request.correlation}`
        )
    )
    if (linked.length > 1)
      fail(
        'correlation_ambiguous',
        'more than one operation carries the parent and kind'
      )
    const run = linked.length
      ? correlatedRun(
          { ...request, correlation: linked[0].display_title.split(':')[0] },
          runs
        )
      : correlatedRun({ ...request, correlation: manifest.correlation }, runs)
    if (!run) return { receipts: [], proofs: [], operation: manifest }
    if (isPendingRun(run)) return { receipts: [], proofs: [], pending: true }
    validateCompletedRun(run, 'evidence operation')
    const jobs = await listJobs(run)
    const artifacts = await listArtifacts(run)
    const scanJob = requireJob(jobs, run, 'preview-evidence-operation', {
      headSha: run.head_sha,
      requireStarted: true,
    })
    const admissionJob = requireJob(jobs, run, 'preview-operation-admission', {
      headSha: run.head_sha,
      requireStarted: true,
    })
    const evidenceArtifact = selectArtifact(
      artifacts,
      `preview-operation-${run.display_title.split(':')[0]}`,
      scanJob
    )
    const recordedManifest = parseEvidenceRequest(
      artifactMember(evidenceArtifact, 'request.json')
    )
    if (
      recordedManifest.parent !== request.correlation ||
      recordedManifest.operation !== manifest.operation ||
      recordedManifest.controlRevision !== request.controlRevision ||
      recordedManifest.sourceRevision !== request.revision ||
      recordedManifest.platform !== request.platform ||
      !isDeepStrictEqual(recordedManifest.selection, manifest.selection) ||
      recordedManifest.comparison !== null ||
      recordedManifest.correlation !== run.display_title.split(':')[0] ||
      recordedManifest.entries.some((entry) => {
        const candidate = candidates.get(buildKey(entry))
        return (
          !candidate ||
          !isDeepStrictEqual(entry.metadata, candidate.metadata) ||
          !isDeepStrictEqual(entry.build, candidate.build) ||
          (recordedManifest.operation === 'evaluate' &&
            !isDeepStrictEqual(entry.evidence, candidate.evidence))
        )
      })
    )
      fail('artifact_mismatch', 'operation input scope differs from the parent')
    manifest = recordedManifest
    const decisionArtifact = selectArtifact(
      artifacts,
      `preview-operation-result-${manifest.correlation}`,
      admissionJob
    )
    if (
      !isDeepStrictEqual(
        artifactMember(evidenceArtifact, 'request.json'),
        manifest
      )
    )
      fail('artifact_mismatch', 'operation request linkage differs')
    const checked = checkedOperationReceipts(
      run,
      manifest,
      artifactMember(decisionArtifact, 'result.json')
    )
    const resolved = []
    const proofs = []
    for (let index = 0; index < manifest.entries.length; index++) {
      const entry = manifest.entries[index]
      const evidence = artifactMember(
        evidenceArtifact,
        `${index}/image-scan-${entry.metadata.id}-receipt.json`
      )
      const files = evidenceFiles(evidence, (member) =>
        artifactContent(evidenceArtifact, `${index}/${member}`)
      )
      if (
        !isDeepStrictEqual(evidence.metadata, entry.metadata) ||
        !isDeepStrictEqual(evidence.build, entry.build)
      )
        fail('artifact_mismatch', 'operation evidence changed original build')
      const origin =
        manifest.operation === 'scan'
          ? {
              runId: String(run.id),
              attempt: String(run.run_attempt),
              controlRevision: run.head_sha,
              sourceRevision: request.revision,
            }
          : {
              runId: entry.evidence.runId,
              attempt: entry.evidence.attempt,
              controlRevision: entry.evidence.controlRevision,
              sourceRevision: request.revision,
            }
      if (
        !isDeepStrictEqual(evidence.scan, origin) ||
        (manifest.operation === 'evaluate' &&
          objectHash(evidence) !== entry.evidence.hash)
      )
        fail('artifact_mismatch', 'operation scan provenance differs')
      const decision = artifactMember(
        decisionArtifact,
        `${index}/admission.json`
      )
      verifyAdmission(decision, {
        evidence,
        files,
        controlRevision: request.controlRevision,
        selection: environment[ADMISSION_SELECTION_NAME],
        now: now(),
      })
      proofs.push({ evidence, files, decision })
      await inspectRegistryImage(entry.metadata.image, request.platform)
      const key = buildKey(entry)
      const selected = candidates.get(key).entry.logicalTargets
      resolved.push(
        ...checked
          .get(key)
          .filter((receipt) => selected.includes(receipt.target))
      )
    }
    return { receipts: resolved, proofs }
  }

  async function dispatchEvidenceOperation(manifest, request, runs) {
    const existing = correlatedRun(
      { ...request, correlation: manifest.correlation },
      runs
    )
    if (existing) {
      if (!isPendingRun(existing))
        validateCompletedRun(existing, 'previous evidence operation')
      return {}
    }
    currentControl()
    gh([
      'workflow',
      'run',
      WORKFLOW_FILE,
      '--repo',
      REPOSITORY,
      '--ref',
      controlRef,
      '--field',
      `correlationId=${manifest.correlation}`,
      '--field',
      `platform=${request.platform}`,
      '--field',
      `sourceSha=${request.revision}`,
      '--field',
      'buildConfigurationJson={}',
      '--field',
      `targets=${request.missing.join(',')}`,
      '--field',
      `evidenceRequestJson=${JSON.stringify(manifest)}`,
    ])
    return {}
  }

  async function dispatch(request) {
    if (request.missing.length === 0) {
      fail('invalid_input', 'dispatch requires at least one missing target')
    }
    const buildConfiguration = {}
    for (const target of request.missing) {
      const selected = request.targets.find((entry) => entry.target === target)
      buildConfiguration[target] = selected.configuration
    }
    parseExceptionPolicy(
      environment[SCAN_POLICY_NAME],
      { sourceRevision: request.revision, platform: request.platform },
      now()
    )
    gh([
      'workflow',
      'run',
      WORKFLOW_FILE,
      '--repo',
      REPOSITORY,
      '--ref',
      controlRef,
      '--field',
      `buildConfigurationJson=${JSON.stringify(buildConfiguration)}`,
      '--field',
      `correlationId=${request.correlation}`,
      '--field',
      `platform=${request.platform}`,
      '--field',
      `sourceSha=${request.revision}`,
      '--field',
      `targets=${request.missing.join(',')}`,
      ...(environment[ADMISSION_SELECTION_NAME]
        ? [
            '--field',
            `admissionSelectionJson=${environment[ADMISSION_SELECTION_NAME]}`,
          ]
        : []),
      ...(environment[SCAN_POLICY_NAME]
        ? [
            '--field',
            `scanExceptionPolicyJson=${environment[SCAN_POLICY_NAME]}`,
          ]
        : []),
    ])
    return {}
  }

  return {
    verifyStagingOrigins,
    async execute(raw) {
      try {
        const request = parseEnvelope(raw)
        selectAdmissionPolicy(
          environment[ADMISSION_SELECTION_NAME],
          undefined,
          now()
        )
        parseExceptionPolicy(
          environment[SCAN_POLICY_NAME],
          { sourceRevision: request.revision, platform: request.platform },
          now()
        )
        if (
          typeof controlRef !== 'string' ||
          !/^[A-Za-z0-9_./-]{1,240}$/.test(controlRef)
        )
          fail(
            'control_mismatch',
            `${CONTROL_REF_NAME} must identify the installed branch or tag`
          )
        expectedControlRevision = request.controlRevision
        const observedControl = ghJson(
          `repos/${REPOSITORY}/commits/${encodeURIComponent(controlRef)}`
        )
        if (observedControl?.sha !== expectedControlRevision)
          fail(
            'control_mismatch',
            'the installed producer ref moved; review its new revision before dispatch'
          )
        const physical = expectedPhysicalTargets(
          request.targets.filter((entry) =>
            request.missing.includes(entry.target)
          )
        )
        validatePreviewDispatcher()
        const dispatchedRuns = await listDispatchedRuns()
        const { candidates, operationRuns } = await buildEvidenceCandidates(
          request,
          dispatchedRuns,
          physical
        )
        const resolving = request.action === 'resolve'
        const parent = resolving ? correlatedRun(request, dispatchedRuns) : null
        if (resolving) await validatePinnedImages(request)
        const receipts = []
        const available = new Set()
        if (resolving && !candidates.size) {
          if (parent && isPendingRun(parent)) return { receipts, pending: true }
          if (parent)
            receipts.push(...(await previewReceipts(request, parent, physical)))
          for (const receipt of receipts) available.add(receipt.target)
          receipts.push(
            ...(await existingPreviewReceipts(
              request,
              dispatchedRuns,
              available
            ))
          )
        }
        for (const candidate of candidates.values())
          for (const target of candidate.entry.logicalTargets)
            available.add(target)
        const uncovered = request.missing.filter(
          (target) => !available.has(target)
        )
        const staging = await stagingOrigins(
          request,
          uncovered,
          expectedPhysicalTargets(
            request.targets.filter(({ target }) => uncovered.includes(target))
          )
        )
        await sourceCi(
          request.revision,
          staging.size ? STAGING_CONTEXTS : REQUIRED_CONTEXTS
        )
        for (const origin of staging.values()) {
          candidates.set(buildKey(origin), origin)
          for (const target of origin.entry.logicalTargets)
            available.add(target)
        }
        if (candidates.size) {
          await attachOperationEvidence(request, candidates, operationRuns)
          const result = await resolveEvidenceOperation(
            request,
            candidates,
            dispatchedRuns
          )
          if (resolving)
            return {
              receipts: sortReceipts([...receipts, ...result.receipts]),
              pending:
                result.pending || Boolean(parent && isPendingRun(parent)),
            }
          for (const operation of result.operations)
            await dispatchEvidenceOperation(operation, request, dispatchedRuns)
          const missing = request.missing.filter(
            (target) => !available.has(target)
          )
          if (missing.length) {
            const original = correlatedRun(request, dispatchedRuns)
            if (!original) await dispatch({ ...request, missing })
            else if (!isPendingRun(original))
              validateCompletedRun(original, 'partial build publication')
          }
          return {}
        }
        if (!resolving) return await dispatch(request)
        parseExceptionPolicy(
          environment[SCAN_POLICY_NAME],
          { sourceRevision: request.revision, platform: request.platform },
          now()
        )
        return { receipts: sortReceipts(receipts), pending: false }
      } finally {
        rmSync(tempRoot, { force: true, recursive: true })
      }
    },
  }
}

function sortReceipts(receipts) {
  if (receipts.length > MAX_RECEIPTS) {
    fail('output_limit', `receipt output exceeds ${MAX_RECEIPTS} entries`)
  }
  return receipts
    .map((receipt) => publicReceipt(receipt))
    .sort((left, right) => left.target.localeCompare(right.target))
}

function serializeOutput(value) {
  const output = `${JSON.stringify(value)}\n`
  if (Buffer.byteLength(output) > MAX_OUTPUT_BYTES) {
    fail('output_limit', `command output exceeds ${MAX_OUTPUT_BYTES} bytes`)
  }
  return output
}

async function main() {
  try {
    const input = readFileSync(0)
    const adapter = createAdapter()
    const result = await adapter.execute(input)
    process.stdout.write(serializeOutput(result))
  } catch (error) {
    process.stderr.write(`preview-images: ${String(error?.message ?? error)}\n`)
    process.exitCode = error?.code === 'invalid_input' ? 2 : 1
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main()
}

export {
  ADMISSION_SELECTION_NAME,
  CONTROL_REF_NAME,
  configurationForTargets,
  createAdapter,
  createProcessTransport,
  expectedPhysicalTargets,
  MAX_INPUT_BYTES,
  MAX_OUTPUT_BYTES,
  MAX_RECEIPTS,
  parseEnvelope,
  publicReceipt,
  REPOSITORY,
  REQUIRED_CONTEXTS,
  STAGING_CONTEXTS,
  serializeOutput,
  validatePublicReceipt,
  TOKEN_NAME,
  WORKFLOW_PATH,
}
