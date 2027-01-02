'use strict'

const { execFile } = require('node:child_process')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { isDeepStrictEqual } = require('node:util')

const { evaluatePolicy, readTrivyResults } = require('./image-scan-receipt.cjs')
const { compareCodeUnits } = require('./preview-image-plan.cjs')
const {
  PREVIEW_IMAGE_TARGETS,
  PREVIEW_STAGING_IMAGES,
} = require('./staging-image-targets.cjs')

const RECEIPT_SCHEMA_VERSION = 1
const WORKFLOW_PATH = '.github/workflows/v3_images-stg.yml'
const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/
const GIT_SHA_PATTERN = /^[0-9a-f]{40}$/
const PLATFORM_PATTERN = /^linux\/(?:amd64|arm64)$/
const TARGET_PATTERN = /^[a-z0-9][a-z0-9-]*$/
const PREVIEW_ARTIFACT_PATTERN = /^preview-images-[0-9a-f]{64}$/
const MAX_PREVIEW_RECEIPT_BYTES = 1024 * 1024
const GH_TIMEOUT_MS = 20000
const PILOT_EXCEPTION_CUTOFF = '2026-10-30T15:29:31Z'
const PILOT_EXCEPTIONS = [
  {
    target: 'azurite',
    vulnerabilityId: 'CVE-2026-109461',
    packageName: '@azure/msal-node',
    installedVersion: '5.5.0',
    severity: 'HIGH',
    maxOccurrences: 1,
  },
  {
    target: 'litellm',
    vulnerabilityId: 'CVE-2026-112940',
    packageName: 'filelock',
    installedVersion: '3.32.7',
    severity: 'HIGH',
    maxOccurrences: 1,
  },
  // Upstream GHSA-x8rm-f576-gq67 excludes 1.23.0: its PhoneNumber regex
  // is bounded and linear. Keep this disposition within the finite pilot.
  ...['api', 'mcp-student', 'worker-general'].map((target) => ({
    target,
    vulnerabilityId: 'CVE-2026-115887',
    packageName: 'graphql-scalars',
    installedVersion: '1.23.0',
    severity: 'HIGH',
    maxOccurrences: 1,
  })),
]

const EVIDENCE_SCHEMA = 'klicker.preview-scan-evidence/v2'
const DECISION_SCHEMA = 'klicker.preview-admission/v2'
const POLICY_VERSION = 'restricted-preview/v1'
const MAX_EVIDENCE_AGE = 24 * 60 * 60 * 1000
const CLOCK_SKEW = 5 * 60 * 1000
const TRIVY_ACTION =
  'aquasecurity/setup-trivy@3fb12ec12f41e471780db15c232d5dd185dcb514'
const CATALOGUE_URL =
  'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'

// Installation qualification and risk acceptance are reviewed controller source.
// Dispatch inputs can select these entries, but cannot create them.
const ADMISSION_REGISTRY = Object.freeze({
  installations: [],
  approvals: [],
  producers: [],
})

function hashBytes(value) {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])])
    )
  return value
}

function objectHash(value) {
  return hashBytes(JSON.stringify(canonical(value)))
}

function exactFields(value, fields, label) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== fields.length ||
    fields.some((key) => !Object.hasOwn(value, key))
  )
    fail(`${label} has missing or unknown fields`)
}

function timestamp(label, value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT.*Z$/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    fail(`${label} is not a UTC timestamp`)
  return Date.parse(value)
}

function freshUntil(label, value, now) {
  const time = timestamp(label, value)
  if (time > now + CLOCK_SKEW) fail(`${label} is in the future`)
  if (now >= time + MAX_EVIDENCE_AGE) {
    const error = new Error(`${label} is stale`)
    error.code = 'scan_stale'
    throw error
  }
  return time + MAX_EVIDENCE_AGE
}

function previewFindings(report, image) {
  if (
    report?.SchemaVersion !== 2 ||
    !Array.isArray(report.Results) ||
    report.Results.length === 0 ||
    report.ArtifactName !== image ||
    report.ArtifactType !== 'container_image'
  )
    fail('incomplete image findings report')
  const findings = []
  for (const result of report.Results) {
    requiredText('result target', result?.Target)
    requiredText('result type', result?.Type)
    if (
      result.Vulnerabilities !== undefined &&
      !Array.isArray(result.Vulnerabilities)
    )
      fail('malformed vulnerabilities')
    for (const finding of result.Vulnerabilities ?? []) {
      for (const key of [
        'VulnerabilityID',
        'PkgName',
        'InstalledVersion',
        'Severity',
      ])
        requiredText(key, finding?.[key])
      if (
        !['UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(
          finding.Severity
        )
      )
        fail('unsupported finding severity')
      findings.push({
        vulnerabilityId: finding.VulnerabilityID,
        packageName: finding.PkgName,
        installedVersion: finding.InstalledVersion,
        component:
          result.Class === 'os-pkgs'
            ? 'os'
            : (finding.PkgIdentifier?.PURL ?? finding.PkgPath ?? result.Target),
        type: result.Type,
        severity: finding.Severity,
        fixable: Boolean(
          finding.FixedVersion?.trim() || finding.Status === 'fixed'
        ),
      })
    }
  }
  return findings
}

function catalogueEntries(catalogue) {
  if (
    !/^\d{4}\.\d{2}\.\d{2}$/.test(catalogue?.catalogVersion) ||
    !Number.isSafeInteger(catalogue?.count) ||
    !Array.isArray(catalogue.vulnerabilities) ||
    catalogue.count !== catalogue.vulnerabilities.length ||
    catalogue.count === 0
  )
    fail('incomplete known-exploited catalogue')
  timestamp('catalogue release', catalogue.dateReleased)
  const ids = catalogue.vulnerabilities.map((entry) => {
    if (!/^CVE-\d{4}-\d{4,}$/.test(entry?.cveID))
      fail('invalid catalogue advisory')
    return entry.cveID
  })
  if (new Set(ids).size !== ids.length) fail('duplicate catalogue advisory')
  return new Set(ids)
}

function validatePreviewEvidence(evidence, files, now = Date.now()) {
  if (evidence?.schemaVersion !== EVIDENCE_SCHEMA)
    fail('unsupported preview evidence')
  const metadata = buildMetadata({
    ...evidence.metadata,
    imageDigest: evidence.metadata?.digest,
  })
  if (!isDeepStrictEqual(metadata, evidence.metadata))
    fail('invalid evidence build metadata')
  for (const producer of [evidence.build, evidence.scan]) {
    exactFields(
      producer,
      ['runId', 'attempt', 'controlRevision', 'sourceRevision'],
      'producer'
    )
    positiveRunNumber('producer run', producer.runId)
    positiveRunNumber('producer attempt', producer.attempt)
    gitSha('producer control', producer.controlRevision)
    if (producer.sourceRevision !== metadata.sourceRevision)
      fail('producer source mismatch')
  }
  if (evidence.build.controlRevision !== metadata.controlRevision)
    fail('build control mismatch')
  const scanner = evidence.scanner
  if (
    scanner?.engineVersion !== 'v0.74.0' ||
    scanner.actionRef !== TRIVY_ACTION ||
    scanner.scanners !== 'vuln' ||
    scanner.severities !== 'UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL'
  )
    fail('unsupported preview scanner configuration')
  if (
    !Array.isArray(scanner.databases) ||
    scanner.databases.length === 0 ||
    !scanner.databases.some((db) => db.name === 'vulnerability') ||
    new Set(scanner.databases.map((db) => db.name)).size !==
      scanner.databases.length
  )
    fail('missing or duplicate vulnerability databases')
  const expiries = [freshUntil('scan completion', evidence.scannedAt, now)]
  for (const db of scanner.databases) {
    if (!['vulnerability', 'java'].includes(db.name))
      fail('unknown scanner database')
    digest('database hash', db.digest)
    expiries.push(freshUntil('database update', db.updatedAt, now))
    const downloaded = timestamp('database download', db.downloadedAt)
    if (
      downloaded < Date.parse(db.updatedAt) - CLOCK_SKEW ||
      downloaded > Math.min(now, Date.parse(evidence.scannedAt)) + CLOCK_SKEW
    )
      fail('database download is outside the scan window')
  }
  const hashes = {}
  for (const name of ['findings', 'sbom', 'catalogue']) {
    if (typeof files[name] !== 'string' && !Buffer.isBuffer(files[name]))
      fail(`missing ${name}`)
    hashes[name] = hashBytes(files[name])
    if (evidence.reports?.[name]?.digest !== hashes[name])
      fail(`${name} hash mismatch`)
    const filename = evidence.reports[name].file
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) fail('invalid report filename')
  }
  const findings = previewFindings(JSON.parse(files.findings), metadata.image)
  const sbom = JSON.parse(files.sbom)
  if (
    sbom?.bomFormat !== 'CycloneDX' ||
    typeof sbom.specVersion !== 'string' ||
    !Array.isArray(sbom.components) ||
    sbom.components.length === 0
  )
    fail('incomplete CycloneDX inventory')
  for (const component of sbom.components) {
    requiredText('inventory component type', component?.type)
    requiredText('inventory component name', component.name)
    for (const field of ['group', 'version', 'purl'])
      if (
        component[field] !== undefined &&
        typeof component[field] !== 'string'
      )
        fail('invalid inventory component identity')
  }
  const catalogue = JSON.parse(files.catalogue)
  const knownExploited = catalogueEntries(catalogue)
  if (
    evidence.catalogue?.source !== CATALOGUE_URL ||
    evidence.catalogue.version !== catalogue.catalogVersion ||
    evidence.catalogue.releasedAt !== catalogue.dateReleased
  )
    fail('catalogue identity mismatch')
  expiries.push(
    freshUntil('catalogue retrieval', evidence.catalogue.retrievedAt, now)
  )
  if (timestamp('catalogue release', catalogue.dateReleased) > now + CLOCK_SKEW)
    fail('catalogue release is in the future')
  return {
    metadata,
    findings,
    inventory: sbom.components,
    knownExploited,
    expiresAt: Math.min(...expiries),
    hashes,
  }
}

function selectAdmissionPolicy(
  selection,
  registry = ADMISSION_REGISTRY,
  now = Date.now()
) {
  if (selection === undefined || selection === '')
    return { environment: 'strict', approvals: [] }
  const parsed =
    typeof selection === 'string' ? JSON.parse(selection) : selection
  exactFields(parsed, ['installationId', 'approvalIds'], 'admission selection')
  requiredText('installation ID', parsed.installationId)
  if (
    !Array.isArray(parsed.approvalIds) ||
    parsed.approvalIds.some((id) => typeof id !== 'string' || !id) ||
    new Set(parsed.approvalIds).size !== parsed.approvalIds.length
  )
    fail('invalid approval selection')
  const matches = registry.installations.filter(
    (entry) => entry.id === parsed.installationId
  )
  if (matches.length !== 1)
    fail('installation is not qualified by the trusted controller')
  const installation = matches[0]
  if (
    installation.uzhOnly !== true ||
    installation.syntheticOnly !== true ||
    installation.nativeExpiry !== true ||
    installation.extensions !== false ||
    installation.maxSessionMinutes !== 120 ||
    timestamp('qualification expiry', installation.expiresAt) <= now
  )
    fail('installation qualification is absent or expired')
  const approvals = parsed.approvalIds.map((id) => {
    const entries = registry.approvals.filter((entry) => entry.id === id)
    if (entries.length !== 1)
      fail('approval is not in the trusted controller registry')
    const entry = entries[0]
    exactFields(
      entry,
      [
        'id',
        'approvalReference',
        'owner',
        'reason',
        'installationId',
        'scope',
        'finding',
        'maxOccurrences',
        'approvedAt',
        'validFrom',
        'expiresAt',
        'revoked',
      ],
      'approval'
    )
    for (const field of ['approvalReference', 'owner', 'reason'])
      requiredText(field, entry[field])
    const start = timestamp('approval time', entry.approvedAt)
    const validFrom = timestamp('approval start', entry.validFrom)
    const end = timestamp('approval expiry', entry.expiresAt)
    if (
      entry.installationId !== installation.id ||
      entry.revoked !== false ||
      start > validFrom ||
      validFrom > now ||
      end <= now ||
      end <= validFrom ||
      end - start > 7 * MAX_EVIDENCE_AGE ||
      !Number.isSafeInteger(entry.maxOccurrences) ||
      entry.maxOccurrences < 1
    )
      fail('approval is revoked, expired or outside its allowed lifetime')
    exactFields(
      entry.scope,
      ['image', 'platform', 'sourceRevision', 'build', 'evidenceHash'],
      'approval scope'
    )
    exactFields(
      entry.finding,
      [
        'vulnerabilityId',
        'packageName',
        'installedVersion',
        'component',
        'type',
        'severity',
      ],
      'approval finding'
    )
    for (const value of Object.values(entry.finding))
      requiredText('approval finding value', value)
    return entry
  })
  return { environment: 'restricted-preview', installation, approvals }
}

function evaluateAdmission({
  evidence,
  files,
  controlRevision,
  selection,
  registry,
  now = Date.now(),
  decidedAt,
}) {
  gitSha('policy control revision', controlRevision)
  const checked = validatePreviewEvidence(evidence, files, now)
  const policy = selectAdmissionPolicy(selection, registry, now)
  const evidenceHash = objectHash(evidence)
  const accepted = new Map()
  const warnings = []
  const blocked = []
  for (const finding of checked.findings) {
    const knownExploited = checked.knownExploited.has(finding.vulnerabilityId)
    const blocking =
      policy.environment === 'restricted-preview'
        ? finding.severity === 'CRITICAL' || knownExploited
        : ['HIGH', 'CRITICAL'].includes(finding.severity) && finding.fixable
    const rule =
      blocking &&
      policy.approvals.find(
        (approval) =>
          approval.scope.image === checked.metadata.image &&
          approval.scope.platform === checked.metadata.platform &&
          approval.scope.sourceRevision === checked.metadata.sourceRevision &&
          isDeepStrictEqual(approval.scope.build, evidence.build) &&
          approval.scope.evidenceHash === evidenceHash &&
          Object.entries(approval.finding).every(
            ([key, value]) => finding[key] === value
          )
      )
    const item = {
      ...finding,
      knownExploited,
      remediationId: objectHash({
        image: checked.metadata.image.split('@')[0],
        component: finding.component,
        advisory: finding.vulnerabilityId,
      }),
      owner: 'preview-maintainers',
    }
    if (rule) {
      const count = (accepted.get(rule.id) ?? 0) + 1
      if (count > rule.maxOccurrences)
        fail('approved occurrence limit exceeded')
      accepted.set(rule.id, count)
    } else if (blocking) blocked.push(item)
    else if (knownExploited || ['HIGH', 'CRITICAL'].includes(finding.severity))
      warnings.push(item)
  }
  let expiry = checked.expiresAt
  if (policy.installation)
    expiry = Math.min(
      expiry,
      timestamp('qualification expiry', policy.installation.expiresAt)
    )
  for (const approval of policy.approvals) {
    if (approval.scope.image !== checked.metadata.image) continue
    if (!accepted.has(approval.id))
      fail('selected approval does not match an exact blocking finding')
    expiry = Math.min(expiry, timestamp('approval expiry', approval.expiresAt))
  }
  const time = decidedAt ?? new Date(now).toISOString()
  if (
    timestamp('decision time', time) <
      timestamp('scan completion', evidence.scannedAt) - CLOCK_SKEW ||
    timestamp('decision time', time) > now + CLOCK_SKEW ||
    Date.parse(time) > expiry
  )
    fail('invalid decision time')
  return {
    schemaVersion: DECISION_SCHEMA,
    policyVersion: POLICY_VERSION,
    controlRevision,
    environment: policy.environment,
    installationId: policy.installation?.id ?? null,
    evidenceHash,
    reports: checked.hashes,
    decidedAt: time,
    expiresAt: new Date(expiry).toISOString(),
    result: blocked.length
      ? 'block'
      : warnings.length || accepted.size
        ? 'allow-with-warnings'
        : 'allow',
    warnings,
    blocked,
    accepted: [...accepted].map(([id, occurrences]) => ({ id, occurrences })),
  }
}

function verifyAdmission(decision, input) {
  if (
    timestamp('decision expiry', decision?.expiresAt) <=
    (input.now ?? Date.now())
  ) {
    const error = new Error('admission decision is stale')
    error.code = 'scan_stale'
    throw error
  }
  const expected = evaluateAdmission({
    ...input,
    decidedAt: decision.decidedAt,
  })
  if (!isDeepStrictEqual(decision, expected))
    fail('admission decision differs from verified evidence and policy')
  if (expected.result === 'block') fail('image admission is blocked')
  return expected
}

function buildPreviewEvidence({
  metadata,
  build,
  scan,
  databases,
  files,
  retrievedAt,
  scannedAt = new Date().toISOString(),
  now,
}) {
  const catalogue = JSON.parse(files.catalogue)
  const evidence = {
    schemaVersion: EVIDENCE_SCHEMA,
    metadata,
    build,
    scan,
    scannedAt,
    scanner: {
      engineVersion: 'v0.74.0',
      actionRef: TRIVY_ACTION,
      scanners: 'vuln',
      severities: 'UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL',
      databases,
    },
    catalogue: {
      source: CATALOGUE_URL,
      retrievedAt,
      version: catalogue.catalogVersion,
      releasedAt: catalogue.dateReleased,
    },
    reports: Object.fromEntries(
      ['findings', 'sbom', 'catalogue'].map((name) => [
        name,
        { file: `${name}.json`, digest: hashBytes(files[name]) },
      ])
    ),
  }
  validatePreviewEvidence(evidence, files, now)
  return evidence
}

function evidenceFiles(evidence, read) {
  return Object.fromEntries(
    ['findings', 'sbom', 'catalogue'].map((name) => {
      const file = evidence?.reports?.[name]?.file
      if (typeof file !== 'string' || !/^[a-zA-Z0-9._-]+$/.test(file))
        fail('invalid report member')
      return [name, read(file)]
    })
  )
}

function operationCorrelation(request) {
  const { correlation, ...identity } = request
  return objectHash(identity).slice(7)
}

function stagingOrigin(metadata) {
  return PREVIEW_STAGING_IMAGES.find(
    (published) =>
      published.scan &&
      metadata.image ===
        `ghcr.io/uzh-bf/klicker-uzh/${published.image}@${metadata.digest}` &&
      metadata.platform === published.platform &&
      metadata.logicalTargets.includes(published.logicalTarget)
  )
}

function parseEvidenceRequest(value) {
  const request = typeof value === 'string' ? JSON.parse(value) : value
  exactFields(
    request,
    [
      'parent',
      'operation',
      'controlRevision',
      'sourceRevision',
      'platform',
      'selection',
      'comparison',
      'entries',
      'correlation',
    ],
    'evidence request'
  )
  if (
    !/^[a-f0-9]{64}$/.test(request.parent) ||
    !['scan', 'evaluate'].includes(request.operation) ||
    request.correlation !== operationCorrelation(request)
  )
    fail('invalid operation correlation')
  gitSha('operation control revision', request.controlRevision)
  gitSha('operation source revision', request.sourceRevision)
  platform(request.platform)
  if (
    !Array.isArray(request.entries) ||
    request.entries.length === 0 ||
    request.entries.length > PREVIEW_IMAGE_TARGETS.length * 2
  )
    fail('invalid evidence target set')
  if (request.comparison !== null) {
    exactFields(
      request.comparison,
      ['baseline', 'replacement'],
      'comparison selection'
    )
    const images = request.entries.map((entry) => entry.metadata?.image)
    if (
      request.operation !== 'scan' ||
      images.length !== 2 ||
      request.entries[0].metadata?.id !== request.entries[1].metadata?.id ||
      request.comparison.baseline === request.comparison.replacement ||
      !images.includes(request.comparison.baseline) ||
      !images.includes(request.comparison.replacement)
    )
      fail('comparison requires two explicit scan-only images')
  }
  const keys = new Set()
  for (const entry of request.entries) {
    exactFields(entry, ['metadata', 'build', 'evidence'], 'operation entry')
    const metadata = buildMetadata({
      ...entry.metadata,
      imageDigest: entry.metadata?.digest,
    })
    const target = PREVIEW_IMAGE_TARGETS.find(
      (target) => target.id === metadata.id
    )
    if (
      !target ||
      !isDeepStrictEqual(metadata, entry.metadata) ||
      !metadata.logicalTargets.every((name) =>
        target.logicalTargets.includes(name)
      ) ||
      (metadata.image !==
        `ghcr.io/uzh-bf/klicker-uzh/${target.image}@${metadata.digest}` &&
        (!stagingOrigin(metadata) ||
          metadata.controlRevision !== request.sourceRevision ||
          request.comparison !== null)) ||
      metadata.platform !== request.platform ||
      (metadata.sourceRevision !== request.sourceRevision &&
        metadata.image !== request.comparison?.baseline)
    )
      fail('operation image is outside the target/source/platform inventory')
    // Two selective publications can adopt the same digest for different
    // aliases. Bind each to its own verified build and reject repeated aliases.
    for (const alias of metadata.logicalTargets) {
      const key = `${metadata.image}:${alias}`
      if (keys.has(key)) fail('duplicate operation image alias')
      keys.add(key)
    }
    exactFields(
      entry.build,
      ['runId', 'attempt', 'controlRevision', 'sourceRevision'],
      'build origin'
    )
    positiveRunNumber('build run', entry.build.runId)
    positiveRunNumber('build attempt', entry.build.attempt)
    gitSha('build controller', entry.build.controlRevision)
    if (
      entry.build.controlRevision !== metadata.controlRevision ||
      entry.build.sourceRevision !== metadata.sourceRevision
    )
      fail('build origin mismatch')
    if (request.operation === 'evaluate' && entry.evidence === null)
      fail('evaluation requires retained evidence')
    if (entry.evidence !== null) {
      exactFields(
        entry.evidence,
        [
          'runId',
          'attempt',
          'controlRevision',
          'hash',
          ...(entry.evidence.operation ? ['operation'] : []),
        ],
        'scan origin'
      )
      positiveRunNumber('scan run', entry.evidence.runId)
      positiveRunNumber('scan attempt', entry.evidence.attempt)
      gitSha('scan controller', entry.evidence.controlRevision)
      digest('evidence hash', entry.evidence.hash)
      if (entry.evidence.operation) {
        exactFields(
          entry.evidence.operation,
          ['correlation', 'index'],
          'scan member'
        )
        if (
          !/^[a-f0-9]{64}$/.test(entry.evidence.operation.correlation) ||
          !Number.isSafeInteger(entry.evidence.operation.index) ||
          entry.evidence.operation.index < 0 ||
          entry.evidence.operation.index >= PREVIEW_IMAGE_TARGETS.length * 2
        )
          fail('invalid operation evidence member')
      }
    }
  }
  return request
}

async function githubJson(endpoint) {
  return JSON.parse(await ghCli(['api', endpoint]))
}

async function producerArtifacts(producer, jobName) {
  const repo = 'repos/uzh-bf/klicker-uzh'
  const run = await githubJson(`${repo}/actions/runs/${producer.runId}`)
  if (
    run.repository?.full_name !== 'uzh-bf/klicker-uzh' ||
    run.head_repository?.full_name !== 'uzh-bf/klicker-uzh' ||
    run.path !== WORKFLOW_PATH ||
    run.head_sha !== producer.controlRevision ||
    run.event !== 'workflow_dispatch' ||
    run.status !== 'completed' ||
    String(run.run_attempt) !== producer.attempt
  )
    fail('untrusted evidence-producing run')
  const jobs = await readCollection(
    ghCli,
    `${repo}/actions/runs/${run.id}/attempts/${producer.attempt}/jobs`,
    'jobs'
  )
  const matches = jobs.filter((job) => job.name === jobName)
  if (
    matches.length !== 1 ||
    !success(matches[0]) ||
    matches[0].head_sha !== producer.controlRevision ||
    String(matches[0].run_attempt) !== producer.attempt ||
    String(matches[0].run_id) !== producer.runId
  )
    fail('evidence-producing job did not pass')
  const artifacts = await readCollection(
    ghCli,
    `${repo}/actions/runs/${run.id}/artifacts`,
    'artifacts'
  )
  return { job: matches[0], artifacts }
}

async function downloadEvidenceArtifact(producer, jobName, name, members) {
  const { job, artifacts } = await producerArtifacts(producer, jobName)
  const matches = artifacts.filter(
    (artifact) =>
      artifact.name === name &&
      artifact.expired === false &&
      Number.isFinite(Date.parse(artifact.created_at)) &&
      Date.parse(artifact.created_at) >= Date.parse(job.started_at)
  )
  if (matches.length !== 1 || !Number.isSafeInteger(matches[0].id))
    fail('missing or ambiguous evidence artifact')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-evidence-'))
  try {
    const archive = path.join(dir, 'artifact.zip')
    const bytes = await execFileResult(
      'gh',
      [
        'api',
        `repos/uzh-bf/klicker-uzh/actions/artifacts/${matches[0].id}/zip`,
      ],
      { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 }
    )
    fs.writeFileSync(archive, bytes)
    const names = (
      await execFileResult('unzip', ['-Z1', archive], { encoding: 'utf8' })
    )
      .trim()
      .split(/\r?\n/)
    const result = {}
    for (const member of members) {
      if (
        !/^(?:[0-9]+\/)?[a-zA-Z0-9._-]+$/.test(member) ||
        names.filter((name) => name === member).length !== 1
      )
        fail('missing or duplicate artifact member')
      result[member] = await execFileResult('unzip', ['-p', archive, member], {
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      })
    }
    return result
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

async function verifyBuildOrigin(entry) {
  const suffix = entry.metadata.platform.split('/')[1]
  const members = await downloadEvidenceArtifact(
    entry.build,
    `preview-${entry.metadata.id}-${suffix}`,
    `preview-build-${entry.metadata.id}`,
    ['preview-build.json']
  )
  if (
    !isDeepStrictEqual(
      JSON.parse(members['preview-build.json']),
      entry.metadata
    )
  )
    fail('operation metadata differs from the successful original build')
}

async function assertCurrentControl(controlRevision, controlRef) {
  gitSha('control revision', controlRevision)
  if (
    typeof controlRef !== 'string' ||
    !/^[A-Za-z0-9_./-]{1,240}$/.test(controlRef)
  )
    fail('invalid trusted controller ref')
  const ref = await githubJson(
    `repos/uzh-bf/klicker-uzh/commits/${encodeURIComponent(controlRef)}`
  )
  if (ref.sha !== controlRevision) fail('trusted controller ref moved')
}

function assertTrustedProducer(producer, controlRevision) {
  if (
    producer.controlRevision !== controlRevision &&
    !ADMISSION_REGISTRY.producers.includes(producer.controlRevision)
  )
    fail('original controller revision is not approved')
}

async function prepareEvidenceOperation(request, root) {
  parseEvidenceRequest(request)
  fs.mkdirSync(root, { recursive: true })
  const { REQUIRED_CONTEXTS, STAGING_CONTEXTS, createAdapter, TOKEN_NAME } =
    await import('../../deploy/preview/resolve-images.mjs')
  const checks = await readCollection(
    ghCli,
    `repos/uzh-bf/klicker-uzh/commits/${request.sourceRevision}/check-runs?filter=all`,
    'check_runs'
  )
  const staging = request.entries.filter((entry) =>
    stagingOrigin(entry.metadata)
  )
  for (const context of staging.length ? STAGING_CONTEXTS : REQUIRED_CONTEXTS) {
    const latest = checks
      .filter(
        (check) =>
          check.name === context &&
          check.head_sha === request.sourceRevision &&
          check.app?.slug === 'github-actions'
      )
      .sort((a, b) => b.id - a.id)[0]
    if (!success(latest)) fail('original source CI is incomplete')
  }
  if (staging.length)
    await createAdapter({
      environment: {
        PATH: process.env.PATH,
        [TOKEN_NAME]: process.env.GH_TOKEN,
      },
    }).verifyStagingOrigins(staging, request.sourceRevision, request.platform)
  for (let index = 0; index < request.entries.length; index++) {
    const entry = request.entries[index]
    if (!staging.includes(entry)) {
      assertTrustedProducer(entry.build, request.controlRevision)
      await verifyBuildOrigin(entry)
    }
    if (entry.evidence)
      assertTrustedProducer(entry.evidence, request.controlRevision)
    const directory = path.join(root, String(index))
    fs.mkdirSync(directory, { recursive: true })
    writeJson(path.join(directory, 'preview-build.json'), entry.metadata)
    if (entry.evidence !== null) {
      const ref = entry.evidence
      const producer = { ...ref, sourceRevision: request.sourceRevision }
      const name = `image-scan-${entry.metadata.id}-receipt.json`
      const prefix = ref.operation ? `${ref.operation.index}/` : ''
      const names = [name, 'findings.json', 'sbom.json', 'catalogue.json']
      const downloaded = await downloadEvidenceArtifact(
        producer,
        ref.operation
          ? 'preview-evidence-operation'
          : `preview-scan-${entry.metadata.id}`,
        ref.operation
          ? `preview-operation-${ref.operation.correlation}`
          : `preview-scan-${entry.metadata.id}`,
        [
          ...names.map((member) => `${prefix}${member}`),
          ...(ref.operation ? ['request.json'] : []),
        ]
      )
      if (ref.operation) {
        const original = parseEvidenceRequest(
          JSON.parse(downloaded['request.json'])
        )
        const selected = original.entries[ref.operation.index]
        if (
          original.correlation !== ref.operation.correlation ||
          original.operation !== 'scan' ||
          original.controlRevision !== ref.controlRevision ||
          !isDeepStrictEqual(selected?.metadata, entry.metadata) ||
          !isDeepStrictEqual(selected?.build, entry.build)
        )
          fail('retained operation origin mismatch')
      }
      const members = Object.fromEntries(
        names.map((member) => [member, downloaded[`${prefix}${member}`]])
      )
      const evidence = JSON.parse(members[name])
      if (
        objectHash(evidence) !== ref.hash ||
        !isDeepStrictEqual(evidence.metadata, entry.metadata) ||
        !isDeepStrictEqual(evidence.build, entry.build) ||
        evidence.scan.runId !== ref.runId ||
        evidence.scan.attempt !== ref.attempt ||
        evidence.scan.controlRevision !== ref.controlRevision
      )
        fail('retained evidence provenance mismatch')
      for (const [member, bytes] of Object.entries(members))
        fs.writeFileSync(path.join(directory, member), bytes)
    }
  }
  writeJson(path.join(root, 'request.json'), request)
}

function databaseSnapshots(cacheDirectory) {
  return [
    ['vulnerability', 'db', 'trivy.db'],
    ['java', 'java-db', 'trivy-java.db'],
  ].flatMap(([name, dir, filename]) => {
    const directory = path.join(cacheDirectory, dir)
    if (!fs.existsSync(path.join(directory, filename))) {
      if (name === 'vulnerability')
        fail('scanner vulnerability database is missing')
      return []
    }
    const metadata = readJson(
      path.join(directory, 'metadata.json'),
      'database metadata'
    )
    return [
      {
        name,
        digest: hashBytes(fs.readFileSync(path.join(directory, filename))),
        updatedAt: metadata.UpdatedAt,
        downloadedAt: metadata.DownloadedAt,
      },
    ]
  })
}

async function acquireCatalogue(directory) {
  const fetchedAt = new Date().toISOString()
  const response = await fetch(CATALOGUE_URL, {
    signal: AbortSignal.timeout(30000),
    redirect: 'error',
  })
  if (!response.ok) fail('known-exploited catalogue download failed')
  const bytes = await response.text()
  if (Buffer.byteLength(bytes) > 8 * 1024 * 1024)
    fail('catalogue exceeds read limit')
  const document = JSON.parse(bytes)
  catalogueEntries(document)
  fs.mkdirSync(directory, { recursive: true })
  fs.writeFileSync(path.join(directory, 'catalogue.json'), bytes)
  return fetchedAt
}

async function collectPreviewEvidence({
  metadata,
  build,
  directory,
  databases,
  scan,
  catalogueRetrievedAt,
  scannedAt,
}) {
  const files = Object.fromEntries(
    ['findings', 'sbom', 'catalogue'].map((name) => [
      name,
      fs.readFileSync(path.join(directory, `${name}.json`)),
    ])
  )
  const evidence = buildPreviewEvidence({
    metadata,
    build,
    scan,
    files,
    databases,
    retrievedAt: catalogueRetrievedAt,
    scannedAt,
  })
  writeJson(
    path.join(directory, `image-scan-${metadata.id}-receipt.json`),
    evidence
  )
  return evidence
}

function decideEvidenceDirectory(directory, identity) {
  const files = fs
    .readdirSync(directory)
    .filter((name) => /^image-scan-.*-receipt.json$/.test(name))
  if (files.length !== 1) fail('exactly one scan evidence record is required')
  const evidence = readJson(path.join(directory, files[0]), 'preview evidence')
  const reports = evidenceFiles(evidence, (name) =>
    fs.readFileSync(path.join(directory, name))
  )
  const decision = evaluateAdmission({ evidence, files: reports, ...identity })
  writeJson(path.join(directory, 'admission.json'), decision)
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `\n### Image admission: ${evidence.metadata.id}\n\n${decision.result} (${decision.warnings.length} warnings, ${decision.blocked.length} blocking findings).\n\n` +
        decision.warnings
          .map(
            (finding) =>
              `- ${finding.severity}${finding.knownExploited ? ' (known exploited)' : ''} ${finding.vulnerabilityId} in ${finding.packageName} ${finding.installedVersion} (${finding.owner}, ${finding.remediationId})\n`
          )
          .join('')
    )
  return { evidence, decision }
}

async function scanEvidenceEntries(entries, root, producer) {
  fs.mkdirSync(root, { recursive: true })
  const cache = path.join(root, 'trivy-cache')
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) =>
        !name.startsWith('TRIVY_') &&
        !['GH_TOKEN', 'GITHUB_TOKEN'].includes(name)
    )
  )
  const trivy = (args) =>
    execFileResult('trivy', args, {
      env,
      cwd: root,
      timeout: 12 * 60 * 1000,
      maxBuffer: 4 * 1024 * 1024,
    })
  const version = JSON.parse(await trivy(['--version', '--format', 'json']))
  if (String(version.Version).replace(/^v/, '') !== '0.74.0')
    fail('installed scanner version differs')
  for (const db of ['--download-db-only', '--download-java-db-only'])
    await trivy(['image', '--cache-dir', cache, db])
  const snapshot = databaseSnapshots(cache)
  const retrievedAt = await acquireCatalogue(root)
  const scanned = new Map()
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]
    const directory = path.join(root, String(index))
    fs.mkdirSync(directory, { recursive: true })
    const priorName = path.join(
      directory,
      `image-scan-${entry.metadata.id}-receipt.json`
    )
    if (fs.existsSync(priorName)) {
      const prior = readJson(priorName, 'prior catalogue evidence')
      const catalogue = readJson(
        path.join(root, 'catalogue.json'),
        'current catalogue'
      )
      if (
        catalogue.catalogVersion < prior.catalogue.version ||
        (catalogue.catalogVersion === prior.catalogue.version &&
          hashBytes(fs.readFileSync(path.join(root, 'catalogue.json'))) !==
            prior.reports.catalogue.digest)
      )
        fail(
          'known-exploited catalogue rolled back or changed without a version update'
        )
    }
    fs.copyFileSync(
      path.join(root, 'catalogue.json'),
      path.join(directory, 'catalogue.json')
    )
    const common = [
      'image',
      '--cache-dir',
      cache,
      '--skip-db-update',
      '--skip-java-db-update',
      '--config',
      '/dev/null',
      '--ignorefile',
      '/dev/null',
      '--scanners',
      'vuln',
      '--severity',
      'UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL',
      '--ignore-unfixed=false',
      '--list-all-pkgs',
      '--timeout',
      '10m',
      '--image-src',
      'remote',
      '--platform',
      platform(entry.metadata.platform),
      '--exit-code',
      '0',
    ]
    const image = entry.metadata.image
    const existing = scanned.get(image)
    if (existing) {
      for (const file of ['findings.json', 'sbom.json'])
        fs.copyFileSync(
          path.join(existing.directory, file),
          path.join(directory, file)
        )
    } else {
      for (const [format, name] of [
        ['json', 'findings'],
        ['cyclonedx', 'sbom'],
      ])
        await trivy([
          ...common,
          '--format',
          format,
          '--output',
          path.join(directory, `${name}.json`),
          image,
        ])
      if (!isDeepStrictEqual(databaseSnapshots(cache), snapshot))
        fail('scanner database changed during the scan set')
      scanned.set(image, { directory, scannedAt: new Date().toISOString() })
    }
    await collectPreviewEvidence({
      metadata: entry.metadata,
      build: entry.build,
      scan: { ...producer, sourceRevision: entry.metadata.sourceRevision },
      directory,
      databases: snapshot,
      scannedAt: scanned.get(image).scannedAt,
      catalogueRetrievedAt: retrievedAt,
    })
  }
}

async function executeEvidenceOperation(directory) {
  const request = parseEvidenceRequest(
    readJson(path.join(directory, 'request.json'), 'operation request')
  )
  const producer = {
    runId: process.env.GITHUB_RUN_ID,
    attempt: process.env.GITHUB_RUN_ATTEMPT,
    controlRevision: request.controlRevision,
    sourceRevision: request.sourceRevision,
  }
  if (request.operation === 'scan')
    await scanEvidenceEntries(request.entries, directory, producer)
}

async function finalizeEvidenceOperation(directory, output) {
  const request = parseEvidenceRequest(
    readJson(path.join(directory, 'request.json'), 'operation request')
  )
  await assertCurrentControl(request.controlRevision, process.env.CONTROL_REF)
  const receipts = []
  let blocked = false
  for (let index = 0; index < request.entries.length; index++) {
    const entry = request.entries[index]
    const { evidence, decision } = decideEvidenceDirectory(
      path.join(directory, String(index)),
      {
        controlRevision: request.controlRevision,
        selection: request.selection,
      }
    )
    if (entry.metadata.image !== request.comparison?.baseline)
      blocked ||= decision.result === 'block'
    for (const target of entry.metadata.image === request.comparison?.baseline
      ? []
      : entry.metadata.logicalTargets)
      receipts.push(
        publicReceipt({
          attempt: process.env.GITHUB_RUN_ATTEMPT,
          runId: process.env.GITHUB_RUN_ID,
          controlRevision: request.controlRevision,
          sourceRevision: request.sourceRevision,
          metadata: entry.metadata,
          repository: 'uzh-bf/klicker-uzh',
          workflow: WORKFLOW_PATH,
          configurationDigest: entry.metadata.configurationDigest,
          target,
        })
      )
    if (
      !isDeepStrictEqual(evidence.metadata, entry.metadata) ||
      !isDeepStrictEqual(evidence.build, entry.build)
    )
      fail('operation evidence differs from requested origin')
  }
  // The operation result is an audit artifact even on refusal. Only the
  // successful admission job can authorize its image receipts.
  writeJson(output, {
    schemaVersion: 1,
    comparison: request.comparison
      ? compareEvidenceDirectories(directory, request)
      : null,
    request,
    receipts: blocked ? [] : receipts,
  })
  await assertCurrentControl(request.controlRevision, process.env.CONTROL_REF)
  return blocked ? 1 : 0
}

function componentKey(finding) {
  let component = finding.component
  if (component.startsWith('pkg:')) {
    const version = component.lastIndexOf('@')
    if (version > component.indexOf('/')) {
      const qualifiers = component.indexOf('?', version)
      component =
        component.slice(0, version) +
        (qualifiers < 0 ? '' : component.slice(qualifiers))
    }
  }
  return JSON.stringify([
    finding.type,
    finding.packageName,
    component,
    finding.vulnerabilityId,
  ])
}

function inventoryDifference(before, after) {
  const components = (inventory) =>
    inventory.map(({ type, group, name, version, purl }) =>
      JSON.stringify({ type, group, name, version, purl })
    )
  const changes = new Map()
  for (const key of components(before))
    changes.set(key, (changes.get(key) ?? 0) - 1)
  for (const key of components(after))
    changes.set(key, (changes.get(key) ?? 0) + 1)
  const removed = []
  const added = []
  for (const [key, count] of changes) {
    const output = count < 0 ? removed : added
    for (let i = 0; i < Math.abs(count); i++) output.push(JSON.parse(key))
  }
  return {
    baseline: objectHash(before),
    replacement: objectHash(after),
    removed,
    added,
  }
}

function comparePreviewEvidence(
  baseline,
  replacement,
  previous,
  now = Date.now()
) {
  const left = validatePreviewEvidence(baseline.evidence, baseline.files, now)
  const right = validatePreviewEvidence(
    replacement.evidence,
    replacement.files,
    now
  )
  if (
    left.metadata.image === right.metadata.image ||
    left.metadata.id !== right.metadata.id ||
    left.metadata.image.split('@')[0] !== right.metadata.image.split('@')[0] ||
    left.metadata.platform !== right.metadata.platform ||
    !isDeepStrictEqual(
      baseline.evidence.scanner,
      replacement.evidence.scanner
    ) ||
    baseline.evidence.reports.catalogue.digest !==
      replacement.evidence.reports.catalogue.digest
  )
    fail(
      'images are incomparable: target, scanner, databases, catalogue or platform differ'
    )
  const before = new Map(
    left.findings.map((finding) => [componentKey(finding), finding])
  )
  const after = new Map(
    right.findings.map((finding) => [componentKey(finding), finding])
  )
  const shared = [...after]
    .filter(([key]) => before.has(key))
    .map(([key, finding]) => ({
      advisory: finding.vulnerabilityId,
      before: before.get(key),
      after: finding,
    }))
  const fixed = [...before]
    .filter(([key]) => !after.has(key))
    .map(([, finding]) => finding)
  const introduced = [...after]
    .filter(([key]) => !before.has(key))
    .map(([, finding]) => finding)
  let newlyObservedInBoth = []
  if (previous) {
    if (
      !isDeepStrictEqual(
        previous.baseline.evidence.scanner,
        previous.replacement.evidence.scanner
      ) ||
      previous.baseline.evidence.reports.catalogue.digest !==
        previous.replacement.evidence.reports.catalogue.digest
    )
      fail('previous scans are incomparable')
    const older = [previous.baseline, previous.replacement].map(
      (packet, index) => {
        const checked = validatePreviewEvidence(
          packet.evidence,
          packet.files,
          Date.parse(packet.evidence.scannedAt)
        )
        if (
          !isDeepStrictEqual(checked.metadata, [left, right][index].metadata) ||
          Date.parse(packet.evidence.scannedAt) >=
            Date.parse([baseline, replacement][index].evidence.scannedAt)
        )
          fail('previous evidence is not an earlier scan of the same image')
        return new Set(checked.findings.map(componentKey))
      }
    )
    newlyObservedInBoth = shared.filter((entry) =>
      older.every((findings) => !findings.has(componentKey(entry.after)))
    )
  }
  return {
    baseline: left.metadata.image,
    replacement: right.metadata.image,
    fixed,
    shared,
    introduced,
    newlyObservedInBoth,
    disclosureTiming: previous ? 'observed-against-prior-evidence' : 'unknown',
    inventories: inventoryDifference(left.inventory, right.inventory),
  }
}

function compareEvidenceDirectories(directory, request) {
  const packet = (image) => {
    const index = request.entries.findIndex(
      (entry) => entry.metadata.image === image
    )
    const entry = request.entries[index]
    const folder = path.join(directory, String(index))
    const evidence = readJson(
      path.join(folder, `image-scan-${entry.metadata.id}-receipt.json`),
      'comparison evidence'
    )
    return {
      evidence,
      files: evidenceFiles(evidence, (file) =>
        fs.readFileSync(path.join(folder, file))
      ),
    }
  }
  return comparePreviewEvidence(
    packet(request.comparison.baseline),
    packet(request.comparison.replacement)
  )
}

function fail(message) {
  throw new Error(`preview-image-receipt: ${message}`)
}

function requiredText(label, value) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${label} is required`)
  }
  return value.trim()
}

function digest(label, value) {
  const normalized = requiredText(label, value)
  if (!DIGEST_PATTERN.test(normalized)) {
    fail(`${label} must be a sha256 digest`)
  }
  return normalized
}

function gitSha(label, value) {
  const normalized = requiredText(label, value)
  if (!GIT_SHA_PATTERN.test(normalized)) {
    fail(`${label} must be a full commit SHA`)
  }
  return normalized
}

function positiveRunNumber(label, value) {
  const normalized = requiredText(label, value)
  if (!/^[1-9][0-9]*$/.test(normalized)) {
    fail(`${label} must be a positive integer string`)
  }
  return normalized
}

function targetId(value) {
  const normalized = requiredText('target', value)
  if (!TARGET_PATTERN.test(normalized)) {
    fail('target must be a logical target identifier')
  }
  return normalized
}

function platform(value) {
  const normalized = requiredText('platform', value)
  if (!PLATFORM_PATTERN.test(normalized)) {
    fail('platform must be linux/amd64 or linux/arm64')
  }
  return normalized
}

function repository(value) {
  const normalized = requiredText('repository', value)
  if (!/^[^/\s]+\/[^/\s]+$/.test(normalized)) {
    fail('repository must use owner/name form')
  }
  return normalized
}

function workflowPath(value) {
  const normalized = requiredText('workflow path', value)
  if (normalized !== WORKFLOW_PATH) {
    fail(`workflow path must be ${WORKFLOW_PATH}`)
  }
  return normalized
}

function requiredTrue(label, value) {
  if (value !== true && value !== 'true') {
    fail(`${label} must be true before a receipt is published`)
  }
  return true
}

function immutableImage(image, imageDigest) {
  const normalized = requiredText('image', image)
  if (!normalized.endsWith(`@${imageDigest}`)) {
    fail(`image must be pinned to ${imageDigest}`)
  }
  return normalized
}

function writeJson(outputPath, value) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, `${JSON.stringify(value, null, 2)}\n`)
}

function buildMetadata(input) {
  const imageDigest = digest('image digest', input.imageDigest)
  const logicalTargets = input.logicalTargets
  if (!Array.isArray(logicalTargets) || logicalTargets.length === 0) {
    fail('logical targets are required')
  }
  const normalizedTargets = logicalTargets.map(targetId)
  if (new Set(normalizedTargets).size !== normalizedTargets.length) {
    fail('logical targets must be unique')
  }
  return {
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    id: targetId(input.id),
    image: immutableImage(input.image, imageDigest),
    digest: imageDigest,
    logicalTargets: normalizedTargets,
    configurationDigest: digest(
      'configuration digest',
      input.configurationDigest
    ),
    inputFingerprint: digest('input fingerprint', input.inputFingerprint),
    platform: platform(input.platform),
    sourceRevision: gitSha('source revision', input.sourceRevision),
    controlRevision: gitSha('control revision', input.controlRevision),
  }
}

function readJson(filePath, label) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (error) {
    fail(`${label} at ${filePath} is unavailable: ${error.message}`)
  }
}

function filesNamed(root, fileName) {
  if (!fs.existsSync(root)) return []
  const files = []
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name)
      if (entry.isDirectory()) visit(entryPath)
      else if (entry.isFile() && entry.name === fileName) files.push(entryPath)
    }
  }
  visit(root)
  return files.sort(compareCodeUnits)
}

function reportPath(scanPath, reportName, label) {
  const name = requiredText(label, reportName)
  if (path.basename(name) !== name) {
    fail(`${label} must name a file beside the scan receipt`)
  }
  const report = path.join(path.dirname(scanPath), name)
  if (!fs.existsSync(report) || !fs.statSync(report).isFile()) {
    fail(`${label} ${name} is absent from the scan artifact`)
  }
  return report
}

function parseExceptionPolicy(value, identity, now = Date.now()) {
  if (value === undefined || value === '') return undefined
  let policy
  try {
    policy = typeof value === 'string' ? JSON.parse(value) : value
  } catch {
    fail('scan exception policy must contain JSON')
  }
  const fields = ['sourceRevision', 'platform', 'expiresAt', 'exceptions']
  if (
    !policy ||
    Array.isArray(policy) ||
    Object.keys(policy).length !== fields.length ||
    fields.some((field) => !Object.hasOwn(policy, field)) ||
    policy.sourceRevision !==
      gitSha('policy source revision', identity.sourceRevision) ||
    policy.platform !== platform(identity.platform) ||
    policy.platform !== 'linux/amd64' ||
    typeof policy.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(policy.expiresAt)) ||
    Date.parse(policy.expiresAt) <= now ||
    Date.parse(policy.expiresAt) > Date.parse(PILOT_EXCEPTION_CUTOFF) ||
    !Array.isArray(policy.exceptions) ||
    policy.exceptions.length === 0 ||
    policy.exceptions.length > PILOT_EXCEPTIONS.length
  ) {
    fail(
      'scan exception policy is malformed, expired or outside this source/platform'
    )
  }
  const seen = new Set()
  const exceptions = policy.exceptions
    .map((entry) => {
      const keys = [
        'target',
        'vulnerabilityId',
        'packageName',
        'installedVersion',
        'severity',
        'maxOccurrences',
      ]
      if (
        !entry ||
        Array.isArray(entry) ||
        Object.keys(entry).length !== keys.length ||
        keys.some((key) => !Object.hasOwn(entry, key))
      )
        fail(
          'scan exception must name one exact target, vulnerability, package, version and severity with a bounded occurrence count'
        )
      const normalized = Object.fromEntries(
        keys.map((key) => [key, entry[key]])
      )
      if (
        !PILOT_EXCEPTIONS.some((approved) =>
          isDeepStrictEqual(approved, normalized)
        )
      ) {
        fail('scan exception is outside the approved finite pilot')
      }
      const key = JSON.stringify({ ...normalized, maxOccurrences: undefined })
      if (seen.has(key)) fail('scan exception policy repeats a finding')
      seen.add(key)
      return normalized
    })
    .sort((left, right) =>
      JSON.stringify(left).localeCompare(JSON.stringify(right))
    )
  return {
    sourceRevision: policy.sourceRevision,
    platform: policy.platform,
    expiresAt: policy.expiresAt,
    exceptions,
  }
}

function evaluatePreviewScan(results, target, policy) {
  const accepted = new Map()
  const remaining = results.map((result) => ({
    ...result,
    Vulnerabilities: (Array.isArray(result?.Vulnerabilities)
      ? result.Vulnerabilities
      : []
    ).filter((finding) => {
      const rule = policy?.exceptions.find(
        (entry) =>
          entry.target === target &&
          entry.vulnerabilityId === finding.VulnerabilityID &&
          entry.packageName === finding.PkgName &&
          entry.installedVersion === finding.InstalledVersion &&
          entry.severity === finding.Severity
      )
      if (
        !rule ||
        evaluatePolicy([{ Vulnerabilities: [finding] }]).fixable !== 1
      )
        return true
      const occurrences = (accepted.get(rule) ?? 0) + 1
      if (occurrences > rule.maxOccurrences)
        fail(`${target} exceeds its approved scan exception occurrence limit`)
      accepted.set(rule, occurrences)
      return false
    }),
  }))
  return {
    summary: evaluatePolicy(remaining),
    admission: accepted.size
      ? {
          policy,
          accepted: [...accepted].map(([rule, occurrences]) => ({
            ...rule,
            occurrences,
          })),
        }
      : undefined,
  }
}

function verifyScan(metadata, scanPath, identity) {
  const scan = readJson(scanPath, 'scan receipt')
  if (scan.schemaVersion === EVIDENCE_SCHEMA) {
    if (scan.scan?.controlRevision !== identity.controlRevision)
      fail('scan controller differs')
    if (
      !isDeepStrictEqual(scan.metadata, metadata) ||
      !isDeepStrictEqual(scan.build, scan.scan)
    )
      fail('preview evidence build origin differs from the current build')
    if (
      scan.scan?.runId !== identity.runId ||
      scan.scan?.attempt !== identity.attempt ||
      scan.scan?.sourceRevision !== identity.sourceRevision
    )
      fail('preview evidence scan identity differs')
    const files = evidenceFiles(scan, (name) =>
      fs.readFileSync(reportPath(scanPath, name, 'evidence report'))
    )
    verifyAdmission(
      readJson(
        path.join(path.dirname(scanPath), 'admission.json'),
        'admission decision'
      ),
      {
        evidence: scan,
        files,
        controlRevision: identity.controlRevision,
        selection: identity.admissionSelection,
        now: identity.now,
      }
    )
    return scan
  }
  if (scan.schemaVersion !== 'klicker.image-scan-receipt/v1') {
    fail(`${metadata.id} has an unsupported scan receipt schema`)
  }
  if (scan.artifact?.digest !== metadata.digest) {
    fail(`${metadata.id} scan digest does not match the built digest`)
  }
  if (scan.artifact?.image !== metadata.image) {
    fail(`${metadata.id} scan image does not match the immutable build image`)
  }
  if (scan.artifact?.architecture !== metadata.platform) {
    fail(
      `${metadata.id} scan platform does not match the native build platform`
    )
  }
  if (scan.scanner?.name !== 'trivy') {
    fail(`${metadata.id} scan was not produced by Trivy`)
  }
  if (
    !Array.isArray(scan.policy?.failOn) ||
    scan.policy.failOn.join(',') !== 'HIGH,CRITICAL' ||
    scan.policy?.failOnUnfixed !== false
  ) {
    fail(`${metadata.id} scan receipt does not carry the required policy`)
  }
  if (
    scan.run?.id !== identity.runId ||
    scan.run?.attempt !== identity.attempt
  ) {
    fail(`${metadata.id} scan receipt is from another workflow run`)
  }
  if (scan.run?.gitSha !== identity.sourceRevision) {
    fail(`${metadata.id} scan receipt is from another source revision`)
  }
  const findings = reportPath(
    scanPath,
    scan.reports?.findings,
    'findings report'
  )
  const sbom = reportPath(scanPath, scan.reports?.sbom, 'SBOM report')
  const policy = parseExceptionPolicy(
    identity.exceptionPolicy,
    {
      sourceRevision: identity.sourceRevision,
      platform: metadata.platform,
    },
    identity.now
  )
  const { summary, admission } = evaluatePreviewScan(
    readTrivyResults(findings),
    metadata.id,
    policy
  )
  if (identity.recordAdmission) {
    if (admission) scan.previewAdmission = admission
    else delete scan.previewAdmission
    writeJson(scanPath, scan)
  } else if (!isDeepStrictEqual(scan.previewAdmission, admission)) {
    fail(
      `${metadata.id} scan exceptions do not match the operator policy and findings`
    )
  }
  if (summary.violation) {
    fail(
      `${metadata.id} still has ${summary.fixable} fixable HIGH/CRITICAL findings`
    )
  }
  if (fs.statSync(sbom).size === 0) {
    fail(`${metadata.id} SBOM report is empty`)
  }
  return scan
}

function parseTargetMap(value) {
  let parsed
  try {
    parsed = typeof value === 'string' ? JSON.parse(value) : value
  } catch {
    fail('target map must contain valid JSON')
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    fail('target map must list at least one logical target')
  }
  const entries = parsed.map((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      fail('target map entries must be objects')
    }
    return {
      buildTarget: targetId(entry.buildTarget),
      configurationDigest: digest(
        'target configuration digest',
        entry.configurationDigest
      ),
      logicalTarget: targetId(entry.logicalTarget),
    }
  })
  const logicalTargets = new Set()
  for (const entry of entries) {
    if (logicalTargets.has(entry.logicalTarget)) {
      fail(`target map repeats ${entry.logicalTarget}`)
    }
    logicalTargets.add(entry.logicalTarget)
  }
  return entries
}

function publicReceipt({
  attempt,
  configurationDigest,
  controlRevision,
  metadata,
  repository: repositoryName,
  runId,
  sourceRevision,
  target,
  workflow,
}) {
  return {
    repository: repositoryName,
    workflow,
    controlRevision,
    revision: sourceRevision,
    runId,
    attempt: Number(positiveRunNumber('run attempt', attempt)),
    target,
    platform: metadata.platform,
    configurationDigest,
    inputFingerprint: metadata.inputFingerprint,
    image: metadata.image,
    ciPassed: true,
    admissionPassed: true,
  }
}

function finalizeReceipts(input) {
  const repositoryName = repository(input.repository)
  const workflow = workflowPath(input.workflow)
  const controlRevision = gitSha('control revision', input.controlRevision)
  const sourceRevision = gitSha('source revision', input.sourceRevision)
  const runId = positiveRunNumber('run ID', input.runId)
  const attempt = positiveRunNumber('run attempt', input.attempt)
  const expectedPlatform = platform(input.platform)
  requiredTrue('CI result', input.ciPassed)
  requiredTrue('scan admission', input.admissionPassed)
  const targetMap = parseTargetMap(input.targetMap)
  const expectedTargets = [
    ...new Set(targetMap.map((entry) => entry.buildTarget)),
  ].sort(compareCodeUnits)
  const expectedDigests = new Map()
  for (const entry of targetMap) {
    const previous = expectedDigests.get(entry.buildTarget)
    if (previous && previous !== entry.configurationDigest) {
      fail(`${entry.buildTarget} has conflicting target configurations`)
    }
    expectedDigests.set(entry.buildTarget, entry.configurationDigest)
  }

  const buildFiles = filesNamed(input.buildArtifactsRoot, 'preview-build.json')
  const metadata = buildFiles.map((file) => readJson(file, 'build metadata'))
  if (metadata.length !== expectedTargets.length) {
    fail(
      `expected ${expectedTargets.length} build metadata records, received ${metadata.length}`
    )
  }
  const expected = new Set(expectedTargets)
  const metadataById = new Map()
  for (const entry of metadata) {
    if (!expected.has(entry.id)) fail(`unexpected physical build ${entry.id}`)
    if (metadataById.has(entry.id)) fail(`duplicate physical build ${entry.id}`)
    if (entry.platform !== expectedPlatform) {
      fail(`${entry.id} was not built for ${expectedPlatform}`)
    }
    if (entry.configurationDigest !== expectedDigests.get(entry.id)) {
      fail(`${entry.id} configuration digest does not match the plan`)
    }
    if (entry.sourceRevision !== sourceRevision) {
      fail(`${entry.id} source revision does not match the run`)
    }
    if (entry.controlRevision !== controlRevision) {
      fail(`${entry.id} control revision does not match the run`)
    }
    metadataById.set(entry.id, entry)
  }

  const scanFiles = expectedTargets.flatMap((target) =>
    filesNamed(input.scanArtifactsRoot, `image-scan-${target}-receipt.json`)
  )
  const scanReceipts = scanFiles.map((file) => ({
    file,
    receipt: readJson(file, 'scan receipt'),
  }))
  fs.rmSync(input.outputRoot, { force: true, recursive: true })
  fs.mkdirSync(input.outputRoot, { recursive: true })

  const identity = {
    attempt,
    runId,
    sourceRevision,
    exceptionPolicy: input.exceptionPolicy,
    controlRevision,
    admissionSelection: input.admissionSelection,
  }
  const verifiedScans = new Map()
  for (const entry of metadataById.values()) {
    const matching = scanReceipts.filter(({ receipt }) => {
      const artifact =
        receipt.schemaVersion === EVIDENCE_SCHEMA
          ? receipt.metadata
          : receipt.artifact
      return (
        artifact?.digest === entry.digest && artifact?.image === entry.image
      )
    })
    if (matching.length !== 1) {
      fail(
        `${entry.id} requires exactly one digest-bound scan receipt, found ${matching.length}`
      )
    }
    verifyScan(entry, matching[0].file, identity)
    const scanDirectory = path.join(input.outputRoot, 'scans', entry.id)
    fs.mkdirSync(scanDirectory, { recursive: true })
    fs.cpSync(path.dirname(matching[0].file), scanDirectory, {
      recursive: true,
    })
    verifiedScans.set(entry.id, entry)
  }

  const receipts = targetMap.map((entry) => {
    const entryMetadata = verifiedScans.get(entry.buildTarget)
    if (!entryMetadata) {
      fail(`${entry.buildTarget} has no verified physical build`)
    }
    if (!entryMetadata.logicalTargets.includes(entry.logicalTarget)) {
      fail(`${entry.buildTarget} does not build ${entry.logicalTarget}`)
    }
    return publicReceipt({
      attempt,
      configurationDigest: entry.configurationDigest,
      controlRevision,
      metadata: entryMetadata,
      repository: repositoryName,
      runId,
      sourceRevision,
      target: entry.logicalTarget,
      workflow,
    })
  })

  const envelope = {
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    receipts: receipts.sort((left, right) =>
      left.target.localeCompare(right.target)
    ),
  }
  for (const { file, receipt } of scanReceipts) {
    if (receipt.schemaVersion === EVIDENCE_SCHEMA)
      verifyScan(metadataById.get(receipt.metadata.id), file, identity)
  }
  parseExceptionPolicy(input.exceptionPolicy, {
    sourceRevision,
    platform: expectedPlatform,
  })
  writeJson(path.join(input.outputRoot, 'preview-images.json'), envelope)
  return envelope
}

function execFileResult(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      { timeout: GH_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024, ...options },
      (error, stdout) => {
        if (error) reject(new Error('external-command-failed'))
        else resolve(stdout)
      }
    )
  })
}

async function ghCli(args) {
  return execFileResult('gh', args, { encoding: 'utf8' })
}

async function extractPreviewArtifact({ artifact, repository }) {
  if (!Number.isSafeInteger(artifact?.id) || artifact.id <= 0) {
    throw new Error('invalid artifact')
  }
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-receipt-'))
  const archive = path.join(directory, 'artifact.zip')
  try {
    const archiveBytes = await execFileResult(
      'gh',
      ['api', `repos/${repository}/actions/artifacts/${artifact.id}/zip`],
      { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024 }
    )
    fs.writeFileSync(archive, archiveBytes)
    const entries = await execFileResult('unzip', ['-Z1', archive], {
      encoding: 'utf8',
    })
    if (
      entries.split(/\r?\n/).filter((name) => name === 'preview-images.json')
        .length !== 1
    ) {
      throw new Error('preview receipt is missing or ambiguous')
    }
    const payload = await execFileResult(
      'unzip',
      ['-p', archive, 'preview-images.json'],
      { encoding: 'buffer', maxBuffer: MAX_PREVIEW_RECEIPT_BYTES }
    )
    if (
      !Buffer.isBuffer(payload) ||
      payload.length > MAX_PREVIEW_RECEIPT_BYTES
    ) {
      throw new Error('preview receipt is too large')
    }
    return JSON.parse(payload.toString('utf8'))
  } finally {
    fs.rmSync(directory, { force: true, recursive: true })
  }
}

async function requestJson(transport, args) {
  const value = await transport(args)
  return typeof value === 'string' ? JSON.parse(value) : value
}

async function readCollection(transport, basePath, key) {
  const separator = basePath.includes('?') ? '&' : '?'
  const items = []
  let total
  for (let page = 1; page <= 5; page++) {
    const response = await requestJson(transport, [
      'api',
      `${basePath}${separator}per_page=100&page=${page}`,
    ])
    total ??= response?.total_count
    const batch = response?.[key]
    if (
      !Number.isSafeInteger(total) ||
      total !== response?.total_count ||
      !Array.isArray(batch) ||
      batch.length !== Math.min(100, total - items.length)
    )
      break
    items.push(...batch)
    if (items.length === total) return items
  }
  throw new Error(`incomplete ${key} response`)
}

function success(job) {
  return job?.status === 'completed' && job.conclusion === 'success'
}

async function findReusablePreviewImage({
  repository: repositoryName,
  workflow,
  controlRevision,
  target,
  inputFingerprint,
  configurationDigest,
  platform: targetPlatform,
  gh = ghCli,
  extract = extractPreviewArtifact,
}) {
  const repositoryValue = repository(repositoryName)
  const workflowValue = workflowPath(workflow)
  const control = gitSha('control revision', controlRevision)
  const physicalTarget = targetId(target)
  const fingerprint = digest('input fingerprint', inputFingerprint)
  const configuration = digest('configuration digest', configurationDigest)
  const platformValue = platform(targetPlatform)
  const inventory = PREVIEW_IMAGE_TARGETS.find(
    (entry) => entry.id === physicalTarget
  )
  if (!inventory) return null

  try {
    const runsPath =
      `repos/${repositoryValue}/actions/workflows/` +
      `${encodeURIComponent(path.basename(workflowValue))}/runs` +
      `?event=workflow_dispatch&head_sha=${control}` +
      '&status=success&per_page=100'
    const listed = await requestJson(gh, ['api', runsPath])
    if (!Array.isArray(listed?.workflow_runs)) return null
    const runs = listed.workflow_runs
      .filter(
        (run) =>
          run.event === 'workflow_dispatch' &&
          /^[a-f0-9]{64}$/.test(run.display_title) &&
          run.status === 'completed' &&
          run.conclusion === 'success' &&
          run.head_sha === control &&
          run.repository?.full_name === repositoryValue &&
          run.head_repository?.full_name === repositoryValue &&
          run.path?.split('@')[0] === workflowValue &&
          Number.isSafeInteger(run.id) &&
          Number.isSafeInteger(run.run_attempt) &&
          run.run_attempt > 0
      )
      .sort((left, right) => right.id - left.id)
      .slice(0, 5)

    for (const run of runs) {
      const jobs = await readCollection(
        gh,
        `repos/${repositoryValue}/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`,
        'jobs'
      )
      if (
        !jobs.every(
          (job) =>
            job.run_attempt === run.run_attempt &&
            job.status === 'completed' &&
            ['success', 'skipped'].includes(job.conclusion)
        )
      ) {
        continue
      }
      const finalizers = jobs.filter((job) => job.name === 'preview-finalize')
      const builds = jobs.filter(
        (job) =>
          job.name ===
          `preview-${physicalTarget}-${platformValue.split('/')[1]}`
      )
      const scans = jobs.filter(
        (job) => job.name === `preview-scan-${physicalTarget}`
      )
      if (
        finalizers.length !== 1 ||
        builds.length !== 1 ||
        scans.length !== 1 ||
        ![finalizers[0], builds[0], scans[0]].every(
          (job) => job.run_attempt === run.run_attempt && success(job)
        )
      ) {
        continue
      }
      const finalizerStarted = Date.parse(finalizers[0].started_at)
      if (!Number.isFinite(finalizerStarted)) continue

      const artifacts = await readCollection(
        gh,
        `repos/${repositoryValue}/actions/runs/${run.id}/artifacts`,
        'artifacts'
      )
      const receipts = artifacts.filter((artifact) => {
        const created = Date.parse(artifact.created_at)
        return (
          PREVIEW_ARTIFACT_PATTERN.test(artifact.name) &&
          artifact.expired === false &&
          artifact.workflow_run?.id === run.id &&
          artifact.workflow_run?.head_sha === control &&
          Number.isFinite(created) &&
          created >= finalizerStarted
        )
      })
      if (receipts.length !== 1) continue

      const envelope = await extract({
        artifact: receipts[0],
        repository: repositoryValue,
      })
      if (
        envelope?.schemaVersion !== RECEIPT_SCHEMA_VERSION ||
        !Array.isArray(envelope.receipts)
      ) {
        continue
      }
      const expectedTargets = new Set(inventory.logicalTargets)
      const imagePrefix = `ghcr.io/${repositoryValue}/${inventory.image}@`
      const qualified = envelope.receipts.flatMap((receipt) => {
        const imageDigest = receipt?.image?.startsWith(imagePrefix)
          ? receipt.image.slice(imagePrefix.length)
          : ''
        const matches =
          expectedTargets.has(receipt?.target) &&
          receipt.repository === repositoryValue &&
          receipt.workflow === workflowValue &&
          receipt.controlRevision === control &&
          receipt.runId === String(run.id) &&
          receipt.attempt === run.run_attempt &&
          receipt.inputFingerprint === fingerprint &&
          receipt.configurationDigest === configuration &&
          receipt.platform === platformValue &&
          receipt.ciPassed === true &&
          receipt.admissionPassed === true &&
          DIGEST_PATTERN.test(imageDigest)
        return matches ? [{ ...receipt, digest: imageDigest }] : []
      })
      if (qualified.length === 0) continue
      const digests = new Set(qualified.map((receipt) => receipt.digest))
      const images = new Set(qualified.map((receipt) => receipt.image))
      if (digests.size !== 1 || images.size !== 1) continue
      return {
        image: qualified[0].image,
        digest: qualified[0].digest,
        producerRunId: run.id,
        producerAttempt: run.run_attempt,
      }
    }
    return null
  } catch {
    return null
  }
}

function writeGithubOutputs(outputs) {
  const outputPath = requiredText('GITHUB_OUTPUT', process.env.GITHUB_OUTPUT)
  const lines = Object.entries(outputs).map(([name, value]) => {
    if (/[\r\n]/.test(value)) fail(`GitHub output ${name} must be single-line`)
    return `${name}=${value}`
  })
  fs.appendFileSync(outputPath, `${lines.join('\n')}\n`)
}

async function reuseForRun(args) {
  const fingerprintFile = requiredText('--fingerprint', args.fingerprint)
  const fingerprint = readJson(fingerprintFile, 'input fingerprint')
  const result = await findReusablePreviewImage({
    repository: args.repository ?? process.env.REPOSITORY,
    workflow: WORKFLOW_PATH,
    controlRevision: args['control-revision'] ?? process.env.CONTROL_REVISION,
    target: args.target ?? process.env.TARGET_ID,
    inputFingerprint: fingerprint?.fingerprint,
    configurationDigest:
      args['configuration-digest'] ?? process.env.CONFIGURATION_DIGEST,
    platform: args.platform ?? process.env.PLATFORM,
  })
  writeGithubOutputs({
    adopt: result ? 'true' : 'false',
    digest: result?.digest ?? '',
    image: result?.image ?? '',
  })
  return result
}

function parseArguments(argv) {
  const [command, ...rest] = argv
  const args = {}
  for (let index = 0; index < rest.length; index += 2) {
    const flag = rest[index]
    const value = rest[index + 1]
    if (!flag?.startsWith('--') || value === undefined) {
      fail(`unexpected argument ${flag ?? ''}`)
    }
    args[flag.slice(2)] = value
  }
  return { args, command }
}

function writeMetadataForRun(args) {
  const rawTargets = args['logical-targets'] ?? process.env.LOGICAL_TARGETS
  let logicalTargets
  try {
    logicalTargets = JSON.parse(requiredText('logical targets', rawTargets))
  } catch {
    fail('logical targets must contain JSON')
  }
  const metadata = buildMetadata({
    controlRevision: args['control-revision'] ?? process.env.CONTROL_REVISION,
    configurationDigest:
      args['configuration-digest'] ?? process.env.CONFIGURATION_DIGEST,
    id: args.id ?? process.env.TARGET_ID,
    image: args.image ?? process.env.IMAGE_NAME,
    imageDigest: args['image-digest'] ?? process.env.IMAGE_DIGEST,
    inputFingerprint:
      args['input-fingerprint'] ?? process.env.INPUT_FINGERPRINT,
    logicalTargets,
    platform: args.platform ?? process.env.PLATFORM,
    sourceRevision: args['source-revision'] ?? process.env.SOURCE_REVISION,
  })
  writeJson(requiredText('--output', args.output), metadata)
  return metadata
}

function finalizeForRun(args) {
  return finalizeReceipts({
    exceptionPolicy: process.env.PREVIEW_IMAGE_SCAN_POLICY_JSON,
    admissionSelection: process.env.PREVIEW_ADMISSION_SELECTION,
    admissionPassed: args['admission-passed'] ?? process.env.ADMISSION_PASSED,
    attempt: args.attempt ?? process.env.RUN_ATTEMPT,
    buildArtifactsRoot: requiredText(
      '--build-artifacts',
      args['build-artifacts'] ?? process.env.BUILD_ARTIFACTS
    ),
    ciPassed: args['ci-passed'] ?? process.env.CI_PASSED,
    controlRevision: args['control-revision'] ?? process.env.CONTROL_REVISION,
    outputRoot: requiredText('--output', args.output),
    platform: args.platform ?? process.env.PLATFORM,
    repository: args.repository ?? process.env.REPOSITORY,
    runId: args['run-id'] ?? process.env.RUN_ID,
    scanArtifactsRoot: requiredText(
      '--scan-artifacts',
      args['scan-artifacts'] ?? process.env.SCAN_ARTIFACTS
    ),
    sourceRevision: args['source-revision'] ?? process.env.SOURCE_REVISION,
    targetMap: args['target-map'] ?? process.env.TARGET_MAP,
    workflow: args.workflow ?? process.env.WORKFLOW_PATH,
  })
}

async function main(argv = process.argv.slice(2)) {
  const { args, command } = parseArguments(argv)
  if (command === 'compare') {
    const packet = (directory) => {
      const names = fs
        .readdirSync(directory)
        .filter((name) => /^image-scan-.*-receipt.json$/.test(name))
      if (names.length !== 1)
        fail('comparison requires one evidence record per directory')
      const evidence = readJson(
        path.join(directory, names[0]),
        'comparison evidence'
      )
      return {
        evidence,
        files: evidenceFiles(evidence, (name) =>
          fs.readFileSync(path.join(directory, name))
        ),
      }
    }
    const previous =
      args['previous-baseline'] && args['previous-replacement']
        ? {
            baseline: packet(args['previous-baseline']),
            replacement: packet(args['previous-replacement']),
          }
        : undefined
    if (
      Boolean(args['previous-baseline']) !==
      Boolean(args['previous-replacement'])
    )
      fail('both previous image scans are required')
    writeJson(
      requiredText('comparison output', args.output),
      comparePreviewEvidence(
        packet(args.baseline),
        packet(args.replacement),
        previous
      )
    )
    return 0
  }
  if (command === 'produce') {
    if (process.env.PREVIEW_IMAGE_SCAN_POLICY_JSON)
      fail('legacy pilot exceptions require their original reviewed controller')
    const metadata = readJson(args.metadata, 'build metadata')
    const target = PREVIEW_IMAGE_TARGETS.find((item) => item.id === metadata.id)
    if (
      !target ||
      metadata.image !==
        `ghcr.io/uzh-bf/klicker-uzh/${target.image}@${digest('image digest', metadata.digest)}` ||
      metadata.platform !== platform(process.env.PLATFORM) ||
      metadata.controlRevision !== process.env.CONTROL_REVISION ||
      metadata.sourceRevision !== process.env.SOURCE_REVISION
    )
      fail('build metadata differs from the requested preview image')
    const producer = {
      runId: process.env.GITHUB_RUN_ID,
      attempt: process.env.GITHUB_RUN_ATTEMPT,
      sourceRevision: process.env.SOURCE_REVISION,
      controlRevision: process.env.CONTROL_REVISION,
    }
    await scanEvidenceEntries(
      [{ metadata, build: producer }],
      args.directory,
      producer
    )
    for (const entry of fs.readdirSync(path.join(args.directory, '0')))
      fs.copyFileSync(
        path.join(args.directory, '0', entry),
        path.join(args.directory, entry)
      )
    return 0
  }
  if (command === 'operation-run') {
    await executeEvidenceOperation(args.directory)
    return 0
  }
  if (command === 'operation-finalize')
    return finalizeEvidenceOperation(args.directory, args.output)
  if (command === 'decide') {
    await assertCurrentControl(
      process.env.CONTROL_REVISION,
      process.env.CONTROL_REF
    )
    const result = decideEvidenceDirectory(args.directory, {
      controlRevision: process.env.CONTROL_REVISION,
      selection: process.env.PREVIEW_ADMISSION_SELECTION,
    })
    await assertCurrentControl(
      process.env.CONTROL_REVISION,
      process.env.CONTROL_REF
    )
    return result.decision.result === 'block' ? 1 : 0
  }
  if (command === 'operation-prepare') {
    const request = parseEvidenceRequest(process.env.EVIDENCE_REQUEST_JSON)
    if (
      request.controlRevision !== process.env.GITHUB_SHA ||
      request.correlation !== process.env.CORRELATION_ID
    )
      fail('operation dispatch identity differs')
    await assertCurrentControl(request.controlRevision, process.env.CONTROL_REF)
    selectAdmissionPolicy(request.selection)
    await prepareEvidenceOperation(request, args.directory)
    return 0
  }
  if (command === 'policy') {
    selectAdmissionPolicy(process.env.PREVIEW_ADMISSION_SELECTION)
    if (process.env.PREVIEW_IMAGE_SCAN_POLICY_JSON)
      fail('legacy pilot exceptions require their original reviewed controller')
    return 0
  }
  if (command === 'scan') {
    const metadata = readJson(
      requiredText('--metadata', args.metadata),
      'build metadata'
    )
    verifyScan(metadata, requiredText('--scan-receipt', args['scan-receipt']), {
      sourceRevision: process.env.SOURCE_REVISION,
      runId: process.env.GITHUB_RUN_ID,
      attempt: process.env.GITHUB_RUN_ATTEMPT,
      exceptionPolicy: process.env.PREVIEW_IMAGE_SCAN_POLICY_JSON,
      recordAdmission: true,
    })
    return 0
  }
  if (command === 'metadata') {
    const metadata = writeMetadataForRun(args)
    process.stdout.write(`${JSON.stringify(metadata)}\n`)
    return 0
  }
  if (command === 'finalize') {
    await assertCurrentControl(
      process.env.CONTROL_REVISION,
      process.env.CONTROL_REF
    )
    const envelope = finalizeForRun(args)
    await assertCurrentControl(
      process.env.CONTROL_REVISION,
      process.env.CONTROL_REF
    )
    process.stdout.write(
      `${JSON.stringify({ receipts: envelope.receipts.length })}\n`
    )
    return 0
  }
  if (command === 'reuse') {
    await reuseForRun(args)
    return 0
  }
  fail(`unknown command ${command ?? ''}`)
}

if (require.main === module) {
  main().then(
    (status) => {
      process.exitCode = status
    },
    (error) => {
      console.error(`::error::${error.message}`)
      process.exitCode = 1
    }
  )
}

module.exports = {
  ADMISSION_REGISTRY,
  assertTrustedProducer,
  operationCorrelation,
  comparePreviewEvidence,
  parseEvidenceRequest,
  databaseSnapshots,
  collectPreviewEvidence,
  scanEvidenceEntries,
  prepareEvidenceOperation,
  decideEvidenceDirectory,
  CATALOGUE_URL,
  DECISION_SCHEMA,
  EVIDENCE_SCHEMA,
  MAX_EVIDENCE_AGE,
  buildPreviewEvidence,
  catalogueEntries,
  evaluateAdmission,
  evidenceFiles,
  hashBytes,
  objectHash,
  previewFindings,
  selectAdmissionPolicy,
  validatePreviewEvidence,
  verifyAdmission,
  RECEIPT_SCHEMA_VERSION,
  WORKFLOW_PATH,
  buildMetadata,
  finalizeReceipts,
  findReusablePreviewImage,
  evaluatePreviewScan,
  parseExceptionPolicy,
  parseTargetMap,
  publicReceipt,
  verifyScan,
}
