'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const {
  findReusablePreviewImage,
  publicReceipt,
  parseExceptionPolicy,
  evaluatePreviewScan,
  verifyScan,
  buildMetadata,
  finalizeReceipts,
} = require('./preview-image-receipt.cjs')
const { buildReceipt } = require('./image-scan-receipt.cjs')

const REPOSITORY = 'uzh-bf/klicker-uzh'
const WORKFLOW = '.github/workflows/v3_images-stg.yml'
const CONTROL_REVISION = 'a'.repeat(40)
const FINGERPRINT = `sha256:${'1'.repeat(64)}`
const CONFIGURATION = `sha256:${'2'.repeat(64)}`
const IMAGE_DIGEST = `sha256:${'3'.repeat(64)}`
const IMAGE = `ghcr.io/${REPOSITORY}/preview-fixtures@${IMAGE_DIGEST}`
const ARTIFACT_NAME = `preview-images-${'4'.repeat(64)}`
const NOW = Date.parse('2026-10-28T12:00:00Z')
const PILOT = {
  sourceRevision: 'b'.repeat(40),
  platform: 'linux/amd64',
  expiresAt: '2026-10-30T15:29:31Z',
  exceptions: [
    {
      target: 'azurite',
      vulnerabilityId: 'CVE-2026-109461',
      packageName: '@azure/msal-node',
      installedVersion: '5.5.0',
      severity: 'HIGH',
      maxOccurrences: 1,
    },
  ],
}
const FINDING = {
  VulnerabilityID: 'CVE-2026-109461',
  PkgName: '@azure/msal-node',
  InstalledVersion: '5.5.0',
  Severity: 'HIGH',
  FixedVersion: '7.1.0',
}

test('finite pilot policy rejects any scope, expiry or tuple expansion', () => {
  const identity = {
    sourceRevision: PILOT.sourceRevision,
    platform: PILOT.platform,
  }
  assert.equal(parseExceptionPolicy(undefined, identity, NOW), undefined)
  assert.deepEqual(
    parseExceptionPolicy(JSON.stringify(PILOT), identity, NOW),
    PILOT
  )
  for (const policy of [
    { ...PILOT, sourceRevision: 'c'.repeat(40) },
    { ...PILOT, platform: 'linux/arm64' },
    { ...PILOT, expiresAt: '2026-10-31T00:00:00Z' },
    { ...PILOT, expiresAt: '2026-10-27T00:00:00Z' },
    { ...PILOT, exceptions: [...PILOT.exceptions, ...PILOT.exceptions] },
    ...[
      'packageName',
      'installedVersion',
      'severity',
      'vulnerabilityId',
      'target',
      'maxOccurrences',
    ].map((key) => ({
      ...PILOT,
      exceptions: [
        {
          ...PILOT.exceptions[0],
          [key]: key === 'maxOccurrences' ? 2 : 'different',
        },
      ],
    })),
  ])
    assert.throws(() => parseExceptionPolicy(policy, identity, NOW))
})

for (const target of ['api', 'mcp-student', 'worker-general']) {
  test(`confirmed scalar false positive is limited to its exact ${target} pilot tuple`, () => {
    const entry = {
      target,
      vulnerabilityId: 'CVE-2026-115887',
      packageName: 'graphql-scalars',
      installedVersion: '1.23.0',
      severity: 'HIGH',
      maxOccurrences: 1,
    }
    const policy = { ...PILOT, exceptions: [entry] }
    const identity = {
      sourceRevision: PILOT.sourceRevision,
      platform: PILOT.platform,
    }
    assert.deepEqual(parseExceptionPolicy(policy, identity, NOW), policy)
    const finding = {
      VulnerabilityID: entry.vulnerabilityId,
      PkgName: entry.packageName,
      InstalledVersion: entry.installedVersion,
      Severity: entry.severity,
      FixedVersion: '2.0.1',
    }
    const raw = [{ Vulnerabilities: [finding] }]
    assert.equal(
      evaluatePreviewScan(raw, entry.target, policy).summary.violation,
      false
    )
    assert.equal(evaluatePreviewScan(raw, entry.target).summary.violation, true)
    assert.equal(
      evaluatePreviewScan(raw, 'auth', policy).summary.violation,
      true
    )
    assert.equal(
      evaluatePreviewScan(
        [{ Vulnerabilities: [{ ...finding, InstalledVersion: '1.24.1' }] }],
        entry.target,
        policy
      ).summary.violation,
      true
    )
    assert.throws(() =>
      evaluatePreviewScan(
        [{ Vulnerabilities: [finding, finding] }],
        entry.target,
        policy
      )
    )
    assert.deepEqual(raw, [{ Vulnerabilities: [finding] }])
    assert.throws(() =>
      parseExceptionPolicy(
        { ...policy, expiresAt: '2026-10-31T00:00:00Z' },
        identity,
        NOW
      )
    )
  })
}

test('pilot exceptions preserve raw findings and block other or repeated occurrences', () => {
  const results = [{ Vulnerabilities: [FINDING] }]
  assert.equal(evaluatePreviewScan(results, 'azurite').summary.violation, true)
  const result = evaluatePreviewScan(results, 'azurite', PILOT)
  assert.equal(result.summary.violation, false)
  assert.equal(result.admission.accepted[0].occurrences, 1)
  assert.deepEqual(results, [{ Vulnerabilities: [FINDING] }])
  assert.equal(
    evaluatePreviewScan(results, 'litellm', PILOT).summary.violation,
    true
  )
  assert.equal(
    evaluatePreviewScan(
      [
        {
          Vulnerabilities: [
            FINDING,
            { ...FINDING, VulnerabilityID: 'CVE-2026-999999' },
          ],
        },
      ],
      'azurite',
      PILOT
    ).summary.violation,
    true
  )
  assert.throws(() =>
    evaluatePreviewScan([...results, ...results], 'azurite', PILOT)
  )
  for (const key of ['PkgName', 'InstalledVersion', 'Severity']) {
    assert.equal(
      evaluatePreviewScan(
        [
          {
            Vulnerabilities: [
              { ...FINDING, [key]: key === 'Severity' ? 'CRITICAL' : 'other' },
            ],
          },
        ],
        'azurite',
        PILOT
      ).summary.violation,
      true
    )
  }
  const filelockPolicy = {
    ...PILOT,
    exceptions: [
      {
        target: 'litellm',
        vulnerabilityId: 'CVE-2026-112940',
        packageName: 'filelock',
        installedVersion: '3.32.7',
        severity: 'HIGH',
        maxOccurrences: 1,
      },
    ],
  }
  assert.equal(
    evaluatePreviewScan(
      [
        {
          Vulnerabilities: [
            {
              VulnerabilityID: 'CVE-2026-112940',
              PkgName: 'filelock',
              InstalledVersion: '3.32.7',
              Severity: 'HIGH',
              FixedVersion: '4.2.1',
            },
          ],
        },
      ],
      'litellm',
      parseExceptionPolicy(
        filelockPolicy,
        { sourceRevision: PILOT.sourceRevision, platform: PILOT.platform },
        NOW
      )
    ).summary.violation,
    false
  )
})

test('scan annotation is required, recomputed at finalization and expires', (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-exception-'))
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  const scanPath = path.join(directory, 'receipt.json')
  const findings = JSON.stringify({
    SchemaVersion: 2,
    Results: [{ Vulnerabilities: [FINDING] }],
  })
  fs.writeFileSync(path.join(directory, 'findings.json'), findings)
  fs.writeFileSync(path.join(directory, 'sbom.json'), '{}')
  const metadata = {
    id: 'azurite',
    platform: PILOT.platform,
    image: IMAGE,
    digest: IMAGE_DIGEST,
  }
  const identity = {
    sourceRevision: PILOT.sourceRevision,
    runId: '101',
    attempt: '2',
    exceptionPolicy: PILOT,
    now: NOW,
  }
  const scan = buildReceipt({
    image: IMAGE,
    digest: IMAGE_DIGEST,
    architecture: PILOT.platform,
    runId: '101',
    runAttempt: '2',
    gitSha: PILOT.sourceRevision,
    engineVersion: 'v0.74.0',
    actionRef: 'pinned-action',
    findingsReport: 'findings.json',
    sbomReport: 'sbom.json',
  })
  fs.writeFileSync(scanPath, JSON.stringify(scan))
  assert.throws(() => verifyScan(metadata, scanPath, identity))
  verifyScan(metadata, scanPath, { ...identity, recordAdmission: true })
  verifyScan(metadata, scanPath, identity)
  assert.equal(
    fs.readFileSync(path.join(directory, 'findings.json'), 'utf8'),
    findings
  )
  assert.throws(() =>
    verifyScan(metadata, scanPath, { ...identity, exceptionPolicy: undefined })
  )
  assert.throws(() =>
    verifyScan(metadata, scanPath, {
      ...identity,
      now: Date.parse(PILOT.expiresAt),
    })
  )
  assert.throws(() =>
    verifyScan(
      { ...metadata, digest: `sha256:${'f'.repeat(64)}` },
      scanPath,
      identity
    )
  )
  const annotated = JSON.parse(fs.readFileSync(scanPath, 'utf8'))
  annotated.previewAdmission.accepted[0].occurrences = 0
  fs.writeFileSync(scanPath, JSON.stringify(annotated))
  assert.throws(() => verifyScan(metadata, scanPath, identity))
  fs.writeFileSync(
    scanPath,
    JSON.stringify({
      ...scan,
      previewAdmission: evaluatePreviewScan(
        [{ Vulnerabilities: [FINDING] }],
        'azurite',
        PILOT
      ).admission,
    })
  )
  const buildDirectory = path.join(directory, 'builds')
  const scanDirectory = path.join(directory, 'scans')
  fs.mkdirSync(buildDirectory)
  fs.mkdirSync(scanDirectory)
  const build = buildMetadata({
    id: 'azurite',
    logicalTargets: ['azurite'],
    platform: PILOT.platform,
    sourceRevision: PILOT.sourceRevision,
    controlRevision: CONTROL_REVISION,
    image: IMAGE,
    imageDigest: IMAGE_DIGEST,
    inputFingerprint: FINGERPRINT,
    configurationDigest: CONFIGURATION,
  })
  fs.writeFileSync(
    path.join(buildDirectory, 'preview-build.json'),
    JSON.stringify(build)
  )
  for (const [name, source] of [
    ['image-scan-azurite-receipt.json', 'receipt.json'],
    ['findings.json', 'findings.json'],
    ['sbom.json', 'sbom.json'],
  ])
    fs.copyFileSync(
      path.join(directory, source),
      path.join(scanDirectory, name)
    )
  let clock = NOW
  t.mock.method(Date, 'now', () => clock)
  const copy = fs.cpSync
  t.mock.method(fs, 'cpSync', (...args) => {
    copy(...args)
    clock = Date.parse(PILOT.expiresAt)
  })
  const outputRoot = path.join(directory, 'output')
  assert.throws(
    () =>
      finalizeReceipts({
        repository: REPOSITORY,
        workflow: WORKFLOW,
        controlRevision: CONTROL_REVISION,
        sourceRevision: PILOT.sourceRevision,
        runId: '101',
        attempt: '2',
        platform: PILOT.platform,
        ciPassed: true,
        admissionPassed: true,
        targetMap: [
          {
            buildTarget: 'azurite',
            logicalTarget: 'azurite',
            configurationDigest: CONFIGURATION,
          },
        ],
        buildArtifactsRoot: buildDirectory,
        scanArtifactsRoot: scanDirectory,
        outputRoot,
        exceptionPolicy: PILOT,
      }),
    /expired/
  )
  assert.equal(
    fs.existsSync(path.join(outputRoot, 'preview-images.json')),
    false
  )
})

function workflowRun(overrides = {}) {
  return {
    id: 101,
    display_title: '4'.repeat(64),
    run_attempt: 2,
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    head_sha: CONTROL_REVISION,
    head_repository: { full_name: REPOSITORY },
    repository: { full_name: REPOSITORY },
    path: `${WORKFLOW}@refs/heads/v3`,
    ...overrides,
  }
}

function jobs(attempt = 2, overrides = {}) {
  return [
    {
      name: 'staging-only-job',
      run_attempt: attempt,
      status: 'completed',
      conclusion: 'skipped',
    },
    {
      name: 'preview-fixtures-amd64',
      run_attempt: attempt,
      status: 'completed',
      conclusion: 'success',
    },
    {
      name: 'preview-scan-fixtures',
      run_attempt: attempt,
      status: 'completed',
      conclusion: 'success',
    },
    {
      name: 'preview-finalize',
      run_attempt: attempt,
      status: 'completed',
      conclusion: 'success',
      started_at: '2026-10-28T10:00:00Z',
      completed_at: '2026-10-28T10:05:00Z',
      ...overrides.finalizer,
    },
  ].map((job) => ({ ...job, ...(overrides[job.name] ?? {}) }))
}

function artifacts(overrides = {}) {
  return [
    {
      id: 501,
      name: ARTIFACT_NAME,
      expired: false,
      created_at: '2026-10-28T10:04:00Z',
      workflow_run: { id: 101, head_sha: CONTROL_REVISION },
      ...overrides,
    },
  ]
}

function receipt(overrides = {}) {
  return {
    ...publicReceipt({
      attempt: '2',
      configurationDigest: CONFIGURATION,
      controlRevision: CONTROL_REVISION,
      metadata: {
        configurationDigest: CONFIGURATION,
        id: 'fixtures',
        image: IMAGE,
        inputFingerprint: FINGERPRINT,
        logicalTargets: ['db-bootstrap', 'fixtures', 'local-mcp'],
        platform: 'linux/amd64',
        sourceRevision: 'b'.repeat(40),
        controlRevision: CONTROL_REVISION,
      },
      repository: REPOSITORY,
      runId: '101',
      sourceRevision: 'b'.repeat(40),
      target: 'fixtures',
      workflow: WORKFLOW,
    }),
    target: 'fixtures',
    ...overrides,
  }
}

function transport({
  run = workflowRun(),
  jobBatch = jobs(),
  artifactBatch = artifacts(),
} = {}) {
  return async ([, endpoint]) => {
    if (endpoint.includes('/runs?')) {
      return { total_count: 1, workflow_runs: [run] }
    }
    if (endpoint.includes('/jobs?')) {
      return { total_count: jobBatch.length, jobs: jobBatch }
    }
    if (endpoint.includes('/artifacts?')) {
      return { total_count: artifactBatch.length, artifacts: artifactBatch }
    }
    throw new Error('unexpected endpoint')
  }
}

async function find(options = {}) {
  return findReusablePreviewImage({
    repository: REPOSITORY,
    workflow: WORKFLOW,
    controlRevision: CONTROL_REVISION,
    target: 'fixtures',
    inputFingerprint: FINGERPRINT,
    configurationDigest: CONFIGURATION,
    platform: 'linux/amd64',
    gh: transport(options),
    extract: async ({ artifact }) => {
      assert.equal(artifact.name, ARTIFACT_NAME)
      return {
        schemaVersion: 1,
        receipts: [receipt(options.receipt)],
      }
    },
    ...options.functionOptions,
  })
}

test('qualified current-attempt receipt returns its immutable image', async () => {
  assert.equal(typeof receipt().attempt, 'number')
  assert.equal(Object.hasOwn(receipt(), 'digest'), false)
  assert.deepEqual(await find(), {
    image: IMAGE,
    digest: IMAGE_DIGEST,
    producerRunId: 101,
    producerAttempt: 2,
  })
})

test('successful evidence operations do not displace reusable builds', async () => {
  const builds = transport()
  const recent = Array.from({ length: 6 }, (_, i) =>
    workflowRun({
      id: 102 + i,
      display_title: `${String(i).repeat(64)}:scan:${'a'.repeat(64)}`,
    })
  )
  const gh = async (args) => {
    if (!args[1].includes('/runs?')) return builds(args)
    const limit = Number(
      new URL('https://example.invalid/' + args[1]).searchParams.get('per_page')
    )
    return { workflow_runs: [...recent, workflowRun()].slice(0, limit) }
  }
  assert.equal((await find({ functionOptions: { gh } }))?.producerRunId, 101)
})

test('fingerprint, configuration, and platform mismatches are not adopted', async () => {
  const cases = [
    {
      functionOptions: { inputFingerprint: `sha256:${'5'.repeat(64)}` },
    },
    {
      functionOptions: { configurationDigest: `sha256:${'6'.repeat(64)}` },
    },
    { receipt: { platform: 'linux/arm64' } },
  ]
  for (const options of cases) {
    assert.equal(await find(options), null)
  }
})

test('failed runs, wrong attempts, and stale artifacts are not admitted', async () => {
  assert.equal(
    await find({ run: workflowRun({ conclusion: 'failure' }) }),
    null
  )
  assert.equal(
    await find({
      jobBatch: jobs(2, {
        'preview-scan-fixtures': { run_attempt: 1 },
      }),
    }),
    null
  )
  assert.equal(
    await find({
      artifactBatch: artifacts({ created_at: '2026-10-28T09:59:59Z' }),
    }),
    null
  )
})

test('missing producer runs return null', async () => {
  const gh = async () => ({ total_count: 0, workflow_runs: [] })
  assert.equal(
    await findReusablePreviewImage({
      repository: REPOSITORY,
      workflow: WORKFLOW,
      controlRevision: CONTROL_REVISION,
      target: 'fixtures',
      inputFingerprint: FINGERPRINT,
      configurationDigest: CONFIGURATION,
      platform: 'linux/amd64',
      gh,
      extract: async () => {
        throw new Error('extract must not run')
      },
    }),
    null
  )
})

function policyFixture(findings = [FINDING]) {
  const { buildPreviewEvidence } = require('./preview-image-receipt.cjs')
  const time = '2026-10-29T12:00:00Z'
  const now = Date.parse(time)
  const metadata = buildMetadata({
    id: 'fixtures',
    logicalTargets: ['fixtures'],
    image: IMAGE,
    imageDigest: IMAGE_DIGEST,
    platform: 'linux/amd64',
    sourceRevision: 'b'.repeat(40),
    controlRevision: CONTROL_REVISION,
    inputFingerprint: FINGERPRINT,
    configurationDigest: CONFIGURATION,
  })
  const producer = {
    runId: '201',
    attempt: '1',
    controlRevision: CONTROL_REVISION,
    sourceRevision: metadata.sourceRevision,
  }
  const files = {
    findings: JSON.stringify({
      SchemaVersion: 2,
      ArtifactType: 'container_image',
      ArtifactName: IMAGE,
      Results: [
        {
          Target: 'node_modules/tool/package.json',
          Type: 'npm',
          Vulnerabilities: findings,
        },
      ],
    }),
    sbom: JSON.stringify({
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      components: [{ type: 'library', name: 'tool', version: '1.0.0' }],
    }),
    catalogue: JSON.stringify({
      catalogVersion: '2026.10.28',
      dateReleased: '2026-10-28T12:00:00Z',
      count: 1,
      vulnerabilities: [{ cveID: 'CVE-2026-999999' }],
    }),
  }
  const evidence = buildPreviewEvidence({
    metadata,
    build: producer,
    scan: producer,
    databases: [
      {
        name: 'vulnerability',
        digest: FINGERPRINT,
        updatedAt: time,
        downloadedAt: time,
      },
    ],
    files,
    retrievedAt: time,
    scannedAt: time,
    now,
  })
  const selection = { installationId: 'synthetic-preview', approvalIds: [] }
  const registry = {
    installations: [
      {
        id: selection.installationId,
        uzhOnly: true,
        syntheticOnly: true,
        nativeExpiry: true,
        extensions: false,
        maxSessionMinutes: 120,
        expiresAt: '2026-10-30T00:00:00Z',
      },
    ],
    approvals: [],
  }
  return {
    evidence,
    files,
    controlRevision: CONTROL_REVISION,
    selection,
    registry,
    now,
  }
}

test('qualified previews warn for HIGH and block CRITICAL or known-exploited at every severity', () => {
  const {
    evaluateAdmission,
    verifyAdmission,
    evaluatePreviewScan,
  } = require('./preview-image-receipt.cjs')
  const high = policyFixture()
  const original = structuredClone(high.evidence)
  const decision = evaluateAdmission(high)
  assert.equal(decision.result, 'allow-with-warnings')
  assert.equal(decision.warnings[0].vulnerabilityId, FINDING.VulnerabilityID)
  assert.deepEqual(high.evidence, original)
  assert.deepEqual(verifyAdmission(decision, high), decision)
  assert.equal(
    evaluateAdmission({ ...high, selection: undefined }).result,
    'block'
  )
  assert.equal(
    evaluatePreviewScan([{ Vulnerabilities: [FINDING] }], 'fixtures').summary
      .violation,
    true
  )
  for (const Severity of ['UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) {
    const input = policyFixture([
      {
        ...FINDING,
        Severity,
        VulnerabilityID: 'CVE-2026-999999',
        FixedVersion: '',
      },
    ])
    assert.equal(evaluateAdmission(input).result, 'block')
  }
  assert.equal(
    evaluateAdmission(
      policyFixture([{ ...FINDING, Severity: 'CRITICAL', FixedVersion: '' }])
    ).result,
    'block'
  )
  const strict = policyFixture([
    { ...FINDING, Severity: 'CRITICAL', FixedVersion: '' },
    { ...FINDING, Severity: 'LOW', VulnerabilityID: 'CVE-2026-999999' },
  ])
  const reported = evaluateAdmission({ ...strict, selection: undefined })
  assert.equal(reported.result, 'allow-with-warnings')
  assert.deepEqual(
    reported.warnings.map(({ severity, knownExploited }) => [
      severity,
      knownExploited,
    ]),
    [
      ['CRITICAL', false],
      ['LOW', true],
    ]
  )
})

test('evidence rejects altered reports, malformed findings, stale clocks and unsupported scanners', () => {
  const {
    evaluateAdmission,
    hashBytes,
  } = require('./preview-image-receipt.cjs')
  for (const name of ['findings', 'sbom', 'catalogue']) {
    const input = policyFixture()
    input.files[name] += ' '
    assert.throws(() => evaluateAdmission(input), /hash mismatch/)
  }
  for (const patch of [
    (i) => {
      i.now += 24 * 60 * 60 * 1000
    },
    (i) => {
      i.evidence.scannedAt = '2026-10-29T13:00:00Z'
    },
    (i) => {
      i.evidence.scanner.databases = []
    },
    (i) => {
      i.evidence.scanner.databases[0].updatedAt = '2026-10-28T11:59:59Z'
    },
    (i) => {
      i.evidence.scanner.databases[0].downloadedAt = '2026-10-29T13:00:00Z'
    },
    (i) => {
      i.evidence.scanner.engineVersion = 'latest'
    },
    (i) => {
      i.evidence.build.sourceRevision = 'd'.repeat(40)
    },
  ]) {
    const input = policyFixture()
    patch(input)
    assert.throws(() => evaluateAdmission(input))
  }
  for (const malformed of [
    null,
    {},
    { ...FINDING, Severity: 'new' },
    { ...FINDING, InstalledVersion: '' },
  ]) {
    const input = policyFixture()
    const report = JSON.parse(input.files.findings)
    report.Results[0].Vulnerabilities = malformed === null ? {} : [malformed]
    input.files.findings = JSON.stringify(report)
    input.evidence.reports.findings.digest = hashBytes(input.files.findings)
    assert.throws(() => evaluateAdmission(input))
  }
})

test('only exact trusted approvals admit blocking findings and reevaluation preserves evidence', () => {
  const {
    evaluateAdmission,
    selectAdmissionPolicy,
    objectHash,
  } = require('./preview-image-receipt.cjs')
  const input = policyFixture([{ ...FINDING, Severity: 'CRITICAL' }])
  const blocked = evaluateAdmission(input)
  assert.equal(blocked.result, 'block')
  const raw = structuredClone(input.evidence)
  const { fixable, ...finding } = blocked.blocked[0]
  delete finding.knownExploited
  delete finding.remediationId
  delete finding.owner
  const approval = {
    id: 'reviewed-risk',
    approvalReference: 'synthetic-approval',
    owner: 'security-owner',
    reason: 'synthetic bounded risk',
    installationId: input.selection.installationId,
    scope: {
      image: IMAGE,
      platform: input.evidence.metadata.platform,
      sourceRevision: input.evidence.metadata.sourceRevision,
      build: input.evidence.build,
      evidenceHash: objectHash(input.evidence),
    },
    finding,
    maxOccurrences: 1,
    approvedAt: '2026-10-29T11:00:00Z',
    validFrom: '2026-10-29T11:00:00Z',
    expiresAt: '2026-10-30T00:00:00Z',
    revoked: false,
  }
  input.registry.approvals.push(approval)
  input.selection.approvalIds.push(approval.id)
  assert.equal(evaluateAdmission(input).result, 'allow-with-warnings')
  assert.deepEqual(input.evidence, raw)
  for (const patch of [
    (a) => {
      a.revoked = true
    },
    (a) => {
      a.scope.evidenceHash = CONFIGURATION
    },
    (a) => {
      a.finding.installedVersion = 'other'
    },
    (a) => {
      a.expiresAt = '2026-11-10T00:00:00Z'
    },
    (a) => {
      a.validFrom = '2026-10-30T00:00:00Z'
    },
    (a) => {
      a.owner = ''
    },
  ]) {
    const candidate = structuredClone(input)
    patch(candidate.registry.approvals[0])
    assert.throws(() => evaluateAdmission(candidate))
  }
  assert.throws(() =>
    selectAdmissionPolicy(
      { ...input.selection, approvals: [approval] },
      input.registry,
      input.now
    )
  )
  assert.throws(() =>
    selectAdmissionPolicy(input.selection, undefined, input.now)
  )
})

test('decisions cannot be altered, reused under another policy revision or past expiry', () => {
  const {
    evaluateAdmission,
    verifyAdmission,
  } = require('./preview-image-receipt.cjs')
  const input = policyFixture()
  const decision = evaluateAdmission(input)
  assert.throws(() => verifyAdmission({ ...decision, warnings: [] }, input))
  assert.throws(() =>
    verifyAdmission(decision, { ...input, controlRevision: 'c'.repeat(40) })
  )
  assert.throws(() =>
    verifyAdmission(decision, { ...input, now: Date.parse(decision.expiresAt) })
  )
  assert.throws(() =>
    verifyAdmission(decision, {
      ...input,
      registry: { installations: [], approvals: [] },
    })
  )
})

test('evidence operations bind their parent, exact images and operation kind', () => {
  const {
    parseEvidenceRequest,
    operationCorrelation,
  } = require('./preview-image-receipt.cjs')
  const fixture = policyFixture([])
  const request = {
    parent: 'a'.repeat(64),
    operation: 'scan',
    controlRevision: CONTROL_REVISION,
    sourceRevision: fixture.evidence.metadata.sourceRevision,
    platform: 'linux/amd64',
    selection: '',
    comparison: null,
    entries: [
      {
        metadata: fixture.evidence.metadata,
        build: fixture.evidence.build,
        evidence: null,
      },
    ],
  }
  const signed = { ...request, correlation: operationCorrelation(request) }
  assert.deepEqual(parseEvidenceRequest(signed), signed)
  for (const patch of [
    (r) => {
      r.parent = 'b'.repeat(64)
    },
    (r) => {
      r.operation = 'build'
    },
    (r) => {
      r.entries[0].metadata.image = 'ghcr.io/other/project@' + IMAGE_DIGEST
    },
    (r) => {
      r.entries[0].build.attempt = '0'
    },
    (r) => {
      r.entries.push(r.entries[0])
    },
    (r) => {
      r.operation = 'evaluate'
    },
  ]) {
    const candidate = structuredClone(signed)
    patch(candidate)
    candidate.correlation = operationCorrelation(candidate)
    if (candidate.parent !== signed.parent)
      assert.notEqual(candidate.correlation, signed.correlation)
    else assert.throws(() => parseEvidenceRequest(candidate))
  }
})

test('paired comparison separates fixed, shared and introduced advisories across package versions', () => {
  const {
    comparePreviewEvidence,
    buildPreviewEvidence,
    hashBytes,
  } = require('./preview-image-receipt.cjs')
  const a = {
    ...FINDING,
    VulnerabilityID: 'CVE-2026-10001',
    PkgIdentifier: { PURL: 'pkg:npm/tool@1' },
  }
  const b = { ...a, VulnerabilityID: 'CVE-2026-10002' }
  const c = { ...a, VulnerabilityID: 'CVE-2026-10003' }
  const baseline = policyFixture([a, b])
  const replacement = policyFixture([
    { ...b, InstalledVersion: '2', PkgIdentifier: { PURL: 'pkg:npm/tool@2' } },
    c,
  ])
  replacement.evidence.metadata.digest = CONFIGURATION
  replacement.evidence.metadata.image =
    IMAGE.split('@')[0] + '@' + CONFIGURATION
  const replacementReport = JSON.parse(replacement.files.findings)
  replacementReport.ArtifactName = replacement.evidence.metadata.image
  replacement.files.findings = JSON.stringify(replacementReport)
  replacement.evidence.reports.findings.digest = hashBytes(
    replacement.files.findings
  )
  const sbom = JSON.parse(replacement.files.sbom)
  sbom.components[0].version = '2.0.0'
  replacement.files.sbom = JSON.stringify(sbom)
  replacement.evidence.reports.sbom.digest = hashBytes(replacement.files.sbom)
  const result = comparePreviewEvidence(
    baseline,
    replacement,
    undefined,
    baseline.now
  )
  assert.deepEqual(
    result.fixed.map((finding) => finding.vulnerabilityId),
    [a.VulnerabilityID]
  )
  assert.deepEqual(
    result.shared.map((finding) => finding.advisory),
    [b.VulnerabilityID]
  )
  assert.deepEqual(
    result.introduced.map((finding) => finding.vulnerabilityId),
    [c.VulnerabilityID]
  )
  assert.equal(result.disclosureTiming, 'unknown')
  assert.deepEqual(result.inventories.removed, [
    { type: 'library', name: 'tool', version: '1.0.0' },
  ])
  assert.deepEqual(result.inventories.added, sbom.components)
  const old = policyFixture([a])
  const oldTime = '2026-10-28T12:00:00Z'
  for (const packet of [old])
    packet.evidence = buildPreviewEvidence({
      metadata: packet.evidence.metadata,
      build: packet.evidence.build,
      scan: packet.evidence.scan,
      files: packet.files,
      databases: [
        {
          name: 'vulnerability',
          digest: CONFIGURATION,
          updatedAt: oldTime,
          downloadedAt: oldTime,
        },
      ],
      scannedAt: oldTime,
      retrievedAt: oldTime,
      now: Date.parse(oldTime),
    })
  const oldReplacement = structuredClone(old)
  oldReplacement.evidence.metadata = structuredClone(
    replacement.evidence.metadata
  )
  const oldReport = JSON.parse(oldReplacement.files.findings)
  oldReport.ArtifactName = oldReplacement.evidence.metadata.image
  oldReplacement.files.findings = JSON.stringify(oldReport)
  oldReplacement.evidence.reports.findings.digest =
    require('./preview-image-receipt.cjs').hashBytes(
      oldReplacement.files.findings
    )
  const enriched = comparePreviewEvidence(
    baseline,
    replacement,
    { baseline: old, replacement: oldReplacement },
    baseline.now
  )
  assert.deepEqual(
    enriched.newlyObservedInBoth.map((finding) => finding.advisory),
    [b.VulnerabilityID]
  )
  oldReplacement.evidence.scanner.databases[0].digest = FINGERPRINT
  assert.throws(
    () =>
      comparePreviewEvidence(
        baseline,
        replacement,
        { baseline: old, replacement: oldReplacement },
        baseline.now
      ),
    /incomparable/
  )
  const different = structuredClone(replacement)
  different.evidence.scanner.databases[0].digest = CONFIGURATION
  assert.throws(
    () => comparePreviewEvidence(baseline, different, undefined, baseline.now),
    /incomparable/
  )
  different.evidence.scanner = replacement.evidence.scanner
  different.evidence.metadata.id = 'api'
  assert.throws(
    () => comparePreviewEvidence(baseline, different, undefined, baseline.now),
    /incomparable/
  )
  const malformed = structuredClone(replacement)
  malformed.files.sbom = JSON.stringify({ ...sbom, components: [{}] })
  malformed.evidence.reports.sbom.digest = hashBytes(malformed.files.sbom)
  assert.throws(() =>
    comparePreviewEvidence(baseline, malformed, undefined, baseline.now)
  )
})

test('the scan command produces full evidence with one frozen database set and no build or push', async (t) => {
  const { validatePreviewEvidence } = require('./preview-image-receipt.cjs')
  const childProcess = require('node:child_process')
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-producer-'))
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  const input = policyFixture([])
  input.evidence.metadata.platform = 'linux/arm64'
  const time = new Date().toISOString()
  const commands = []
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    text: async () => input.files.catalogue,
  }))
  t.mock.method(
    childProcess,
    'execFile',
    (command, args, options, callback) => {
      commands.push({ command, args, options })
      try {
        if (args.includes('--version')) {
          callback(null, JSON.stringify({ Version: '0.74.0' }))
          return
        }
        const cache = args[args.indexOf('--cache-dir') + 1]
        if (
          args.includes('--download-db-only') ||
          args.includes('--download-java-db-only')
        ) {
          const java = args.includes('--download-java-db-only')
          const target = path.join(cache, java ? 'java-db' : 'db')
          fs.mkdirSync(target, { recursive: true })
          fs.writeFileSync(
            path.join(target, java ? 'trivy-java.db' : 'trivy.db'),
            'synthetic-database'
          )
          fs.writeFileSync(
            path.join(target, 'metadata.json'),
            JSON.stringify({ UpdatedAt: time, DownloadedAt: time })
          )
        } else {
          const format = args[args.indexOf('--format') + 1]
          fs.writeFileSync(
            args[args.indexOf('--output') + 1],
            input.files[format === 'json' ? 'findings' : 'sbom']
          )
        }
        callback(null, '')
      } catch (error) {
        callback(error)
      }
    }
  )
  // Load this existing module again only to bind Node's real process boundary
  // to the test-owned fake, leaving production orchestration unchanged.
  const modulePath = require.resolve('./preview-image-receipt.cjs')
  const loaded = require.cache[modulePath]
  delete require.cache[modulePath]
  t.after(() => {
    require.cache[modulePath] = loaded
  })
  const producer = require('./preview-image-receipt.cjs')
  await producer.scanEvidenceEntries(
    [
      { metadata: input.evidence.metadata, build: input.evidence.build },
      {
        metadata: { ...input.evidence.metadata, logicalTargets: ['local-mcp'] },
        build: { ...input.evidence.build, runId: '202' },
      },
    ],
    path.join(directory, 'new-evidence'),
    input.evidence.scan
  )
  const evidence = JSON.parse(
    fs.readFileSync(
      path.join(
        directory,
        'new-evidence',
        '0',
        'image-scan-fixtures-receipt.json'
      )
    )
  )
  const files = Object.fromEntries(
    ['findings', 'sbom', 'catalogue'].map((name) => [
      name,
      fs.readFileSync(
        path.join(directory, 'new-evidence', '0', `${name}.json`)
      ),
    ])
  )
  assert.equal(validatePreviewEvidence(evidence, files).metadata.image, IMAGE)
  const alias = JSON.parse(
    fs.readFileSync(
      path.join(
        directory,
        'new-evidence',
        '1',
        'image-scan-fixtures-receipt.json'
      )
    )
  )
  assert.equal(alias.build.runId, '202')
  assert.equal(alias.scannedAt, evidence.scannedAt)
  assert.deepEqual(alias.reports, evidence.reports)
  assert.ok(commands.every(({ command }) => command === 'trivy'))
  const scans = commands.filter(({ args }) => args.includes('--output'))
  assert.equal(scans.length, 2)
  for (const { args } of scans) {
    assert.ok(args.includes('--platform'))
    assert.equal(args[args.indexOf('--platform') + 1], 'linux/arm64')
    assert.equal(args.at(-1), IMAGE)
  }
  assert.ok(
    scans.every(
      ({ args }) =>
        args.includes('--skip-db-update') &&
        args.includes('--skip-java-db-update') &&
        args.includes('vuln')
    )
  )
})

test('finalization requires current versioned evidence and rechecks it after copying artifacts', (t) => {
  const { evaluateAdmission } = require('./preview-image-receipt.cjs')
  const fixture = policyFixture([])
  t.mock.method(Date, 'now', () => fixture.now)
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-finalize-v2-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const builds = path.join(root, 'builds')
  const scans = path.join(root, 'scans')
  fs.mkdirSync(builds)
  fs.mkdirSync(scans)
  fs.writeFileSync(
    path.join(builds, 'preview-build.json'),
    JSON.stringify(fixture.evidence.metadata)
  )
  fs.writeFileSync(
    path.join(scans, 'image-scan-fixtures-receipt.json'),
    JSON.stringify(fixture.evidence)
  )
  for (const [name, bytes] of Object.entries(fixture.files))
    fs.writeFileSync(path.join(scans, `${name}.json`), bytes)
  const decision = evaluateAdmission({ ...fixture, selection: undefined })
  fs.writeFileSync(path.join(scans, 'admission.json'), JSON.stringify(decision))
  const input = {
    repository: REPOSITORY,
    workflow: WORKFLOW,
    controlRevision: CONTROL_REVISION,
    sourceRevision: fixture.evidence.metadata.sourceRevision,
    runId: '201',
    attempt: '1',
    platform: 'linux/amd64',
    ciPassed: true,
    admissionPassed: true,
    targetMap: [
      {
        buildTarget: 'fixtures',
        logicalTarget: 'fixtures',
        configurationDigest: CONFIGURATION,
      },
    ],
    buildArtifactsRoot: builds,
    scanArtifactsRoot: scans,
    outputRoot: path.join(root, 'output'),
  }
  const result = finalizeReceipts(input)
  assert.equal(result.receipts[0].image, IMAGE)
  const other = structuredClone(fixture)
  other.evidence.build = { ...other.evidence.build, runId: '202' }
  const evidencePath = path.join(scans, 'image-scan-fixtures-receipt.json')
  fs.writeFileSync(evidencePath, JSON.stringify(other.evidence))
  fs.writeFileSync(
    path.join(scans, 'admission.json'),
    JSON.stringify(evaluateAdmission({ ...other, selection: undefined }))
  )
  assert.throws(() => finalizeReceipts(input), /build origin/)
  fs.writeFileSync(evidencePath, JSON.stringify(fixture.evidence))
  fs.writeFileSync(path.join(scans, 'admission.json'), JSON.stringify(decision))
  const copy = fs.cpSync
  t.mock.method(fs, 'cpSync', (...args) => {
    copy(...args)
    fs.appendFileSync(path.join(scans, 'findings.json'), ' ')
  })
  assert.throws(() => finalizeReceipts(input), /hash mismatch/)
})

test('retained scan evidence needs the same approved controller provenance as its build', () => {
  const { assertTrustedProducer } = require('./preview-image-receipt.cjs')
  const input = policyFixture([])
  assert.doesNotThrow(() =>
    assertTrustedProducer(input.evidence.build, CONTROL_REVISION)
  )
  assert.doesNotThrow(() =>
    assertTrustedProducer(input.evidence.scan, CONTROL_REVISION)
  )
  assert.throws(() =>
    assertTrustedProducer(
      { ...input.evidence.scan, controlRevision: 'f'.repeat(40) },
      CONTROL_REVISION
    )
  )
})

test('evaluation preparation retains indexed evidence from a successful scan-only job after admission refusal', async (t) => {
  const input = policyFixture([])
  const childProcess = require('node:child_process')
  const { REQUIRED_CONTEXTS } = await import(
    '../../deploy/preview/resolve-images.mjs'
  )
  const root = fs.mkdtempSync(
    path.join(os.tmpdir(), 'preview-retain-operation-')
  )
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const {
    operationCorrelation,
    objectHash,
  } = require('./preview-image-receipt.cjs')
  const original = {
    parent: 'c'.repeat(64),
    operation: 'scan',
    controlRevision: CONTROL_REVISION,
    sourceRevision: input.evidence.metadata.sourceRevision,
    platform: 'linux/amd64',
    selection: '',
    comparison: null,
    entries: [
      {
        metadata: input.evidence.metadata,
        build: input.evidence.build,
        evidence: null,
      },
    ],
  }
  original.correlation = operationCorrelation(original)
  input.evidence.scan = { ...input.evidence.build, runId: '202' }
  const request = {
    ...original,
    parent: 'd'.repeat(64),
    operation: 'evaluate',
    entries: [
      {
        ...original.entries[0],
        evidence: {
          runId: '202',
          attempt: '1',
          controlRevision: CONTROL_REVISION,
          hash: objectHash(input.evidence),
          operation: { correlation: original.correlation, index: 0 },
        },
      },
    ],
  }
  request.correlation = operationCorrelation(request)
  const archives = {
    build: { 'preview-build.json': JSON.stringify(input.evidence.metadata) },
    scan: {
      'request.json': JSON.stringify(original),
      '0/image-scan-fixtures-receipt.json': JSON.stringify(input.evidence),
      ...Object.fromEntries(
        Object.entries(input.files).map(([name, bytes]) => [
          `0/${name}.json`,
          bytes,
        ])
      ),
    },
  }
  let latestConclusion = 'success'
  const commands = []
  t.mock.method(
    childProcess,
    'execFile',
    (command, args, options, callback) => {
      commands.push({ command, args })
      try {
        if (command === 'unzip') {
          const archive = archives[fs.readFileSync(args[1], 'utf8')]
          callback(
            null,
            args[0] === '-Z1'
              ? Object.keys(archive).join('\n')
              : archive[args[2]]
          )
          return
        }
        assert.equal(command, 'gh')
        const endpoint = args[1]
        if (endpoint.includes('check-runs')) {
          const checks = REQUIRED_CONTEXTS.map((name, id) => ({
            id,
            name,
            head_sha: original.sourceRevision,
            app: { slug: 'github-actions' },
            status: 'completed',
            conclusion: 'success',
          }))
          const check_runs = endpoint.includes('&page=2')
            ? [{ ...checks[0], id: 101, conclusion: latestConclusion }]
            : [
                ...checks,
                ...Array.from({ length: 100 - checks.length }, (_, i) => ({
                  name: 'unrelated',
                  id: i + checks.length,
                })),
              ]
          callback(null, JSON.stringify({ check_runs, total_count: 101 }))
          return
        }
        const id = endpoint.match(/\/runs\/(\d+)/)?.[1]
        if (endpoint.includes('/attempts/')) {
          const jobs = [
            {
              name:
                id === '201'
                  ? 'preview-fixtures-amd64'
                  : 'preview-evidence-operation',
              status: 'completed',
              conclusion: 'success',
              head_sha: CONTROL_REVISION,
              run_attempt: 1,
              run_id: Number(id),
              started_at: '2026-10-29T11:00:00Z',
            },
          ]
          callback(null, JSON.stringify({ jobs, total_count: 1 }))
          return
        }
        if (endpoint.endsWith('/zip')) {
          callback(
            null,
            Buffer.from(endpoint.includes('/801/') ? 'build' : 'scan')
          )
          return
        }
        if (endpoint.includes('/artifacts')) {
          const artifacts = [
            {
              id: id === '201' ? 801 : 802,
              name:
                id === '201'
                  ? 'preview-build-fixtures'
                  : `preview-operation-${original.correlation}`,
              expired: false,
              created_at: '2026-10-29T12:00:00Z',
            },
          ]
          callback(null, JSON.stringify({ artifacts, total_count: 1 }))
          return
        }
        callback(
          null,
          JSON.stringify({
            id: Number(id),
            repository: { full_name: 'uzh-bf/klicker-uzh' },
            head_repository: { full_name: 'uzh-bf/klicker-uzh' },
            path: '.github/workflows/v3_images-stg.yml',
            head_sha: CONTROL_REVISION,
            event: 'workflow_dispatch',
            status: 'completed',
            conclusion: id === '201' ? 'success' : 'failure',
            run_attempt: 1,
          })
        )
      } catch (error) {
        callback(error)
      }
    }
  )
  const modulePath = require.resolve('./preview-image-receipt.cjs')
  const loaded = require.cache[modulePath]
  delete require.cache[modulePath]
  t.after(() => {
    require.cache[modulePath] = loaded
  })
  const producer = require('./preview-image-receipt.cjs')
  await producer.prepareEvidenceOperation(request, root)
  assert.deepEqual(
    JSON.parse(
      fs.readFileSync(path.join(root, '0', 'image-scan-fixtures-receipt.json'))
    ),
    input.evidence
  )
  assert.equal(
    fs.readFileSync(path.join(root, '0', 'findings.json'), 'utf8'),
    input.files.findings
  )
  latestConclusion = 'failure'
  await assert.rejects(
    producer.prepareEvidenceOperation(request, root),
    /original source CI/
  )
  latestConclusion = 'success'
  archives.scan['request.json'] = JSON.stringify({
    ...original,
    operation: 'evaluate',
  })
  await assert.rejects(
    producer.prepareEvidenceOperation(request, root),
    /operation correlation|requires retained evidence|origin mismatch/
  )
  assert.ok(commands.every(({ command }) => ['gh', 'unzip'].includes(command)))
})
