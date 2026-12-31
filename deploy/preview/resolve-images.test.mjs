import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  CONTROL_REF_NAME,
  createAdapter,
  REQUIRED_CONTEXTS,
  STAGING_CONTEXTS,
  TOKEN_NAME,
  WORKFLOW_PATH,
} from './resolve-images.mjs'

const { configurationDigest } = await import(
  '../../.github/scripts/preview-image-plan.cjs'
)
const { parseExceptionPolicy, evaluatePreviewScan } = await import(
  '../../.github/scripts/preview-image-receipt.cjs'
)

const revision = 'a'.repeat(40)
const controlRevision = 'b'.repeat(40)
const correlation = 'c'.repeat(64)
const digest = `sha256:${'d'.repeat(64)}`
const token = 'synthetic-token-value'

const workflow = `name: Build staging images
run-name: \${{ inputs.correlationId }}
on:
  workflow_dispatch:
    inputs:
      buildConfigurationJson:
        required: true
      correlationId:
        required: true
      platform:
        required: true
      sourceSha:
        required: true
      targets:
        required: true
concurrency:
  group: preview
`

function request(overrides = {}) {
  return {
    action: 'resolve',
    correlation,
    request: {
      revision,
      platform: 'linux/arm64',
      targets: [{ target: 'api', configuration: {} }],
    },
    producer: {
      repository: 'uzh-bf/klicker-uzh',
      workflow: WORKFLOW_PATH,
      controlRevision,
    },
    missing: ['api'],
    pinnedImages: [],
    ...overrides,
  }
}

function run({
  event = 'workflow_dispatch',
  sha = controlRevision,
  status = 'completed',
} = {}) {
  return {
    id: 101,
    run_attempt: 2,
    repository: { full_name: 'uzh-bf/klicker-uzh' },
    path: WORKFLOW_PATH,
    event,
    head_sha: sha,
    head_branch: 'v3-ai',
    display_title: correlation,
    status,
    conclusion: status === 'completed' ? 'success' : null,
  }
}

function checks(contexts, sha = revision) {
  return contexts.map((name, index) => ({
    id: index + 1,
    name,
    head_sha: sha,
    app: { slug: 'github-actions' },
    status: 'completed',
    conclusion: 'success',
    started_at: `2026-10-28T10:00:${String(index).padStart(2, '0')}Z`,
  }))
}

function job(name, sha, startedAt) {
  return {
    id: name.length * 100,
    run_id: 101,
    run_attempt: 2,
    name,
    head_sha: sha,
    status: 'completed',
    conclusion: 'success',
    started_at: startedAt,
  }
}

function artifact(name, id, createdAt) {
  return {
    id,
    name,
    expired: false,
    size_in_bytes: 100,
    created_at: createdAt,
  }
}

function scanReceipt({
  image,
  architecture = 'linux/arm64',
  sha = revision,
  imageDigest = digest,
} = {}) {
  return {
    schemaVersion: 'klicker.image-scan-receipt/v1',
    artifact: { image, digest: imageDigest, architecture },
    run: { id: '101', attempt: '2', gitSha: sha },
    scanner: { name: 'trivy' },
    policy: { failOn: ['HIGH', 'CRITICAL'], failOnUnfixed: false },
    reports: { findings: 'findings.json' },
  }
}

function previewReceipt(overrides = {}) {
  return {
    revision,
    repository: 'uzh-bf/klicker-uzh',
    workflow: WORKFLOW_PATH,
    controlRevision,
    runId: '101',
    attempt: 2,
    target: 'api',
    platform: 'linux/arm64',
    configurationDigest: configurationDigest({}),
    inputFingerprint: `sha256:${'e'.repeat(64)}`,
    image: `ghcr.io/uzh-bf/klicker-uzh/preview-api@${digest}`,
    ciPassed: true,
    admissionPassed: true,
    ...overrides,
  }
}

function transportFor({
  runs = [],
  sourceChecks = checks(REQUIRED_CONTEXTS),
  jobs = [],
  artifacts = [],
  members = {},
  registry = {},
  metadata = {},
  runData = {},
  workflowText = workflow,
} = {}) {
  const calls = []
  const artifactBytes = new Map()
  let nextArtifactId = 900

  function response(value) {
    return {
      stdout: Buffer.isBuffer(value)
        ? value
        : Buffer.from(JSON.stringify(value)),
    }
  }

  function memberBytes(value) {
    const bytes = Buffer.from(`artifact-${nextArtifactId++}`)
    artifactBytes.set(bytes.toString(), value)
    return bytes
  }

  const transport = {
    run(command, args, options = {}) {
      calls.push({ command, args, options })
      if (command === 'docker') {
        if (args.at(-1) === '--raw') {
          const reference = args[3]
          return response(
            registry[reference] ?? {
              manifests: [{ platform: { os: 'linux', architecture: 'arm64' } }],
            }
          )
        }
        if (args.includes('--format')) {
          const reference = args[3]
          return response(metadata[reference] ?? {})
        }
        throw new Error('unexpected docker command')
      }
      if (command !== 'gh') throw new Error(`unexpected command ${command}`)
      if (args[0] === 'workflow' && args[1] === 'run') return response({})

      const endpoint = args[3]
      if (endpoint === undefined) throw new Error('missing gh endpoint')
      const queryStart = endpoint.indexOf('?page=')
      const path = queryStart < 0 ? endpoint : endpoint.slice(0, queryStart)

      if (path.endsWith('/commits/v3-ai'))
        return response({ sha: controlRevision })
      if (path.includes('/contents/')) {
        return { stdout: Buffer.from(workflowText) }
      }
      if (path.includes('/check-runs'))
        return response({ check_runs: sourceChecks })
      if (path.includes('/attempts/') && path.endsWith('/jobs')) {
        const id = path.match(/\/actions\/runs\/(\d+)\//)?.[1]
        return response({ jobs: runData[id]?.jobs ?? jobs })
      }
      if (path.endsWith('/artifacts')) {
        const id = path.match(/\/actions\/runs\/(\d+)\//)?.[1]
        return response({ artifacts: runData[id]?.artifacts ?? artifacts })
      }
      if (path.includes('/actions/artifacts/') && path.endsWith('/zip')) {
        const id = Number(path.split('/').at(-2))
        const bytes = memberBytes(members[id] ?? {})
        return response(bytes)
      }
      if (path.endsWith('/actions/runs'))
        return response({ workflow_runs: runs })
      if (path.endsWith('/runs') || path.includes('/runs?')) {
        return response({ workflow_runs: runs })
      }
      throw new Error(`unexpected gh endpoint ${endpoint}`)
    },
  }

  return {
    calls,
    extractArtifact(bytes, member) {
      const value = artifactBytes.get(bytes.toString())
      if (value === undefined) throw new Error('unknown artifact')
      if (!(member in value)) throw new Error('unknown artifact member')
      return typeof value[member] === 'string'
        ? value[member]
        : JSON.stringify(value[member])
    },
    transport,
  }
}

function adapterFor(fixture, options = {}) {
  return createAdapter({
    environment: {
      [TOKEN_NAME]: token,
      [CONTROL_REF_NAME]: 'v3-ai',
    },
    transport: fixture.transport,
    extractArtifact: fixture.extractArtifact,
    validateWorkflow: () => {},
    ...options,
  })
}

function stagingScenario() {
  const stagingDigest = `sha256:${'f'.repeat(64)}`
  const stagingImage = `ghcr.io/uzh-bf/klicker-uzh/backend-docker-arm@${stagingDigest}`
  const buildJob = job(
    'build-arm-backend-docker',
    revision,
    '2026-10-28T10:00:00Z'
  )
  const scanJob = job(
    'scan-arm-backend-docker',
    revision,
    '2026-10-28T10:01:00Z'
  )
  const statusJob = job('build-images-status', revision, '2026-10-28T10:03:00Z')
  const options = {
    runs: [run({ event: 'push', sha: revision })],
    sourceChecks: checks(STAGING_CONTEXTS),
    jobs: [buildJob, scanJob, statusJob],
    artifacts: [
      artifact('build-digest-backend-docker-arm', 201, '2026-10-28T10:00:30Z'),
      artifact('image-scan-backend-docker-arm', 202, '2026-10-28T10:01:30Z'),
    ],
    members: {
      201: {
        'digest.txt': stagingDigest,
        'image-input-fingerprint-backend-docker-arm.json': {
          target: 'backend-docker-arm',
          fingerprint: `sha256:${'1'.repeat(64)}`,
          tag: `fp-${'1'.repeat(64)}`,
        },
        'image-reuse-backend-docker-arm.json': {
          adopted: true,
          digest: stagingDigest,
          schemaVersion: 1,
          tag: `fp-${'1'.repeat(64)}`,
        },
      },
      202: {
        'image-scan-backend-docker-arm-receipt.json': scanReceipt({
          image: stagingImage,
          imageDigest: stagingDigest,
        }),
      },
    },
    registry: {
      [stagingImage]: {
        manifests: [{ platform: { os: 'linux', architecture: 'arm64' } }],
      },
    },
  }
  return options
}

test('staging provenance alone never admits a digest or triggers a build', async () => {
  const options = stagingScenario()
  const fixture = transportFor(options)
  const result = await adapterFor(fixture).execute(JSON.stringify(request()))
  assert.deepEqual(result, { pending: false, receipts: [] })
  assert.equal(
    fixture.calls.filter(
      ({ command, args }) => command === 'gh' && args[0] === 'workflow'
    ).length,
    0
  )
  assert.ok(
    fixture.calls
      .filter(({ command }) => command === 'gh')
      .every(
        ({ args, options }) =>
          options.env?.GH_TOKEN === token &&
          !args.some((arg) => arg.includes(token))
      )
  )

  const previous = { ...run(), id: 102, display_title: '7'.repeat(64) }
  const receipt = previewReceipt({
    target: 'fixtures',
    runId: '102',
    image: `ghcr.io/uzh-bf/klicker-uzh/preview-fixtures@${digest}`,
  })
  const scan = scanReceipt({ image: receipt.image })
  scan.run.id = '102'
  const mixedOptions = {
    ...options,
    runs: [...options.runs, previous],
    runData: {
      102: {
        jobs: [
          job(
            'preview-fixtures-arm64',
            controlRevision,
            '2026-10-28T10:00:00Z'
          ),
          job('preview-scan-fixtures', controlRevision, '2026-10-28T10:01:00Z'),
          job('preview-finalize', controlRevision, '2026-10-28T10:02:00Z'),
        ].map((value) => ({ ...value, run_id: 102 })),
        artifacts: [
          artifact('preview-scan-fixtures', 501, '2026-10-28T10:01:30Z'),
          artifact(
            `preview-images-${previous.display_title}`,
            502,
            '2026-10-28T10:02:30Z'
          ),
        ],
      },
    },
    members: {
      ...options.members,
      501: {
        'image-scan-fixtures-receipt.json': scan,
        'findings.json': { SchemaVersion: 2, Results: [] },
      },
      502: { 'preview-images.json': { receipts: [receipt] } },
    },
  }
  const mixedRequest = request()
  mixedRequest.request.targets.push({ target: 'fixtures', configuration: {} })
  for (const sourceChecks of [
    checks(REQUIRED_CONTEXTS),
    checks(STAGING_CONTEXTS).map((check) =>
      check.name.startsWith('SonarCloud')
        ? { ...check, conclusion: 'failure' }
        : check
    ),
  ]) {
    await assert.rejects(
      adapterFor(transportFor({ ...mixedOptions, sourceChecks })).execute(
        JSON.stringify(mixedRequest)
      ),
      (error) => ['source_ci_missing', 'source_ci_blocked'].includes(error.code)
    )
  }
  const mixed = await adapterFor(transportFor(mixedOptions)).execute(
    JSON.stringify(mixedRequest)
  )
  assert.deepEqual(
    mixed.receipts.map((item) => item.target),
    ['fixtures']
  )
})

test('pending correlated run returns pending without dispatching', async () => {
  const fixture = transportFor({ runs: [run({ status: 'in_progress' })] })
  const result = await adapterFor(fixture).execute(JSON.stringify(request()))

  assert.deepEqual(result, { receipts: [], pending: true })
  assert.equal(
    fixture.calls.filter(
      ({ args }) => args[0] === 'workflow' && args[1] === 'run'
    ).length,
    0
  )
})

test('no existing image returns an empty result for the backend to dispatch', async () => {
  const fixture = transportFor({ runs: [] })
  const result = await adapterFor(fixture).execute(
    JSON.stringify(
      request({
        request: {
          revision,
          platform: 'linux/arm64',
          targets: [{ target: 'fixtures', configuration: {} }],
        },
        missing: ['fixtures'],
      })
    )
  )

  assert.deepEqual(result, { receipts: [], pending: false })
})

test('dispatch uses the reviewed workflow with exact selective inputs', async () => {
  const fixture = transportFor()
  const result = await adapterFor(fixture).execute(
    JSON.stringify(
      request({
        action: 'dispatch',
        request: {
          revision,
          platform: 'linux/amd64',
          targets: [{ target: 'api', configuration: { FEATURE_FLAG: 'true' } }],
        },
      })
    )
  )

  assert.deepEqual(result, {})
  const dispatch = fixture.calls.find(
    ({ args }) => args[0] === 'workflow' && args[1] === 'run'
  )
  assert.ok(dispatch)
  assert.deepEqual(dispatch.args.slice(2), [
    'v3_images-stg.yml',
    '--repo',
    'uzh-bf/klicker-uzh',
    '--ref',
    'v3-ai',
    '--field',
    'buildConfigurationJson={"api":{"FEATURE_FLAG":"true"}}',
    '--field',
    `correlationId=${correlation}`,
    '--field',
    'platform=linux/amd64',
    '--field',
    `sourceSha=${revision}`,
    '--field',
    'targets=api',
  ])
})

test('source admission requires every trusted context on the requested SHA', async () => {
  const sourceChecks = checks(REQUIRED_CONTEXTS).map((check, index) =>
    index === 0 ? { ...check, conclusion: 'failure' } : check
  )
  const fixture = transportFor({ runs: [], sourceChecks })

  await assert.rejects(
    adapterFor(fixture).execute(
      JSON.stringify(
        request({
          request: {
            revision,
            platform: 'linux/arm64',
            targets: [{ target: 'fixtures', configuration: {} }],
          },
          missing: ['fixtures'],
        })
      )
    ),
    /source check check is completed\/failure/
  )
})

test('preview receipts must bind source, configuration and architecture', async () => {
  async function resolveWith(
    receipt,
    scan = undefined,
    scanCreatedAt = '2026-10-28T10:01:30Z'
  ) {
    const build = job(
      'preview-api-arm64',
      controlRevision,
      '2026-10-28T10:00:00Z'
    )
    const scanJob = job(
      'preview-scan-api',
      controlRevision,
      '2026-10-28T10:01:00Z'
    )
    const finalize = job(
      'preview-finalize',
      controlRevision,
      '2026-10-28T10:02:00Z'
    )
    const image = receipt.image
    const fixture = transportFor({
      runs: [run()],
      jobs: [build, scanJob, finalize],
      artifacts: [
        artifact('preview-scan-api', 301, scanCreatedAt),
        artifact(`preview-images-${correlation}`, 302, '2026-10-28T10:02:30Z'),
      ],
      members: {
        301: {
          'image-scan-api-receipt.json': scan ?? scanReceipt({ image }),
          'findings.json': { SchemaVersion: 2, Results: [] },
        },
        302: { 'preview-images.json': { receipts: [receipt] } },
      },
      registry: {
        [image]: {
          manifests: [{ platform: { os: 'linux', architecture: 'arm64' } }],
        },
      },
    })
    return adapterFor(fixture).execute(
      JSON.stringify(request({ pinnedImages: [image] }))
    )
  }

  const accepted = await resolveWith(previewReceipt())
  assert.equal(accepted.receipts.length, 1)
  assert.equal(accepted.receipts[0].revision, revision)
  await assert.rejects(
    resolveWith(previewReceipt({ revision: '9'.repeat(40) })),
    /receipt revision differs/
  )
  await assert.rejects(
    resolveWith(
      previewReceipt({ configurationDigest: `sha256:${'8'.repeat(64)}` })
    ),
    /receipt configurationDigest differs/
  )
  await assert.rejects(
    resolveWith(previewReceipt({ attempt: 1 })),
    /receipt attempt differs/
  )
  const staleScan = scanReceipt({ image: previewReceipt().image })
  staleScan.run.attempt = '1'
  await assert.rejects(
    resolveWith(previewReceipt(), staleScan),
    (error) => error.code === 'scan_admission_missing'
  )
  await assert.rejects(
    resolveWith(previewReceipt(), undefined, '2026-10-28T10:00:30Z'),
    (error) => error.code === 'artifact_mismatch'
  )
  await assert.rejects(
    resolveWith(
      previewReceipt(),
      scanReceipt({
        image: previewReceipt().image,
        architecture: 'linux/amd64',
      })
    ),
    /wrong platform/
  )
})

test('pinned and admitted images must prove the requested OCI platform', async () => {
  const image = `ghcr.io/example/runtime@${digest}`
  const fixture = transportFor({
    registry: {
      [image]: {
        manifests: [
          { platform: { os: 'linux', architecture: 'amd64' } },
          { platform: { os: 'unknown', architecture: 'unknown' } },
        ],
      },
    },
  })

  await assert.rejects(
    adapterFor(fixture).execute(
      JSON.stringify(request({ pinnedImages: [image] }))
    ),
    /does not contain exactly one linux\/arm64 manifest/
  )
})

test('consumption recomputes finite exceptions from raw findings and requires operator opt-in', async () => {
  const now = Date.parse('2026-10-28T12:00:00Z')
  const policy = {
    sourceRevision: revision,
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
  const findings = [
    {
      Vulnerabilities: [
        {
          VulnerabilityID: 'CVE-2026-109461',
          PkgName: '@azure/msal-node',
          InstalledVersion: '5.5.0',
          Severity: 'HIGH',
          FixedVersion: '7.1.0',
        },
      ],
    },
  ]
  const image = `ghcr.io/uzh-bf/klicker-uzh/preview-azurite@${digest}`
  const receipt = previewReceipt({
    image,
    target: 'azurite',
    platform: 'linux/amd64',
  })
  const scan = scanReceipt({ image, architecture: 'linux/amd64' })
  scan.previewAdmission = evaluatePreviewScan(
    findings,
    'azurite',
    parseExceptionPolicy(
      policy,
      { sourceRevision: revision, platform: 'linux/amd64' },
      now
    )
  ).admission
  async function resolve({
    configured = policy,
    annotation = scan,
    report = findings,
    clock = now,
  } = {}) {
    const fixture = transportFor({
      runs: [run()],
      jobs: [
        job('preview-azurite-amd64', controlRevision, '2026-10-28T10:00:00Z'),
        job('preview-scan-azurite', controlRevision, '2026-10-28T10:01:00Z'),
        job('preview-finalize', controlRevision, '2026-10-28T10:02:00Z'),
      ],
      artifacts: [
        artifact('preview-scan-azurite', 301, '2026-10-28T10:01:30Z'),
        artifact(`preview-images-${correlation}`, 302, '2026-10-28T10:02:30Z'),
      ],
      members: {
        301: {
          'image-scan-azurite-receipt.json': annotation,
          'findings.json': { SchemaVersion: 2, Results: report },
        },
        302: { 'preview-images.json': { receipts: [receipt] } },
      },
      registry: {
        [image]: {
          manifests: [{ platform: { os: 'linux', architecture: 'amd64' } }],
        },
      },
    })
    return adapterFor(fixture, {
      now: typeof clock === 'function' ? clock : () => clock,
      environment: {
        [TOKEN_NAME]: token,
        [CONTROL_REF_NAME]: 'v3-ai',
        ...(configured
          ? { DEVROUTER_PREVIEW_SCAN_POLICY_JSON: JSON.stringify(configured) }
          : {}),
      },
    }).execute(
      JSON.stringify(
        request({
          request: {
            revision,
            platform: 'linux/amd64',
            targets: [{ target: 'azurite', configuration: {} }],
          },
          missing: ['azurite'],
        })
      )
    )
  }
  assert.equal((await resolve()).receipts.length, 1)
  await assert.rejects(resolve({ configured: null }), /operator policy/)
  const missing = { ...scan }
  delete missing.previewAdmission
  await assert.rejects(resolve({ annotation: missing }), /operator policy/)
  await assert.rejects(
    resolve({
      report: [
        ...findings,
        {
          Vulnerabilities: [
            {
              VulnerabilityID: 'CVE-2026-999999',
              Severity: 'HIGH',
              FixedVersion: '1',
            },
          ],
        },
      ],
    }),
    /operator policy/
  )
  await assert.rejects(
    resolve({ clock: Date.parse(policy.expiresAt) }),
    /expired/
  )
  let reads = 0
  await assert.rejects(
    resolve({
      clock: () => (++reads < 3 ? now : Date.parse(policy.expiresAt)),
    }),
    /expired/
  )
  const dispatchFixture = transportFor()
  reads = 0
  await assert.rejects(
    adapterFor(dispatchFixture, {
      now: () => (++reads === 1 ? now : Date.parse(policy.expiresAt)),
      environment: {
        [TOKEN_NAME]: token,
        [CONTROL_REF_NAME]: 'v3-ai',
        DEVROUTER_PREVIEW_SCAN_POLICY_JSON: JSON.stringify(policy),
      },
    }).execute(
      JSON.stringify(
        request({
          action: 'dispatch',
          request: {
            revision,
            platform: 'linux/amd64',
            targets: [{ target: 'azurite', configuration: {} }],
          },
          missing: ['azurite'],
        })
      )
    ),
    /expired/
  )
  assert.equal(
    dispatchFixture.calls.some(({ args }) => args[0] === 'workflow'),
    false
  )
})

test('another preview command reuses only matching qualified image receipts', async () => {
  const previousCorrelation = '7'.repeat(64)
  async function resolve(
    receipt = previewReceipt(),
    scanAttempt = '2',
    sourceChecks = checks(REQUIRED_CONTEXTS)
  ) {
    const image = receipt.image
    const scan = scanReceipt({ image })
    scan.run.attempt = scanAttempt
    const fixture = transportFor({
      runs: [{ ...run(), display_title: previousCorrelation }],
      sourceChecks,
      jobs: [
        job('preview-api-arm64', controlRevision, '2026-10-28T10:00:00Z'),
        job('preview-scan-api', controlRevision, '2026-10-28T10:01:00Z'),
        job('preview-finalize', controlRevision, '2026-10-28T10:02:00Z'),
      ],
      artifacts: [
        artifact('preview-scan-api', 301, '2026-10-28T10:01:30Z'),
        artifact(
          `preview-images-${previousCorrelation}`,
          302,
          '2026-10-28T10:02:30Z'
        ),
      ],
      members: {
        301: {
          'image-scan-api-receipt.json': scan,
          'findings.json': { SchemaVersion: 2, Results: [] },
        },
        302: { 'preview-images.json': { receipts: [receipt] } },
      },
    })
    const result = await adapterFor(fixture).execute(JSON.stringify(request()))
    assert.equal(
      fixture.calls.some(({ args }) => args[0] === 'workflow'),
      false
    )
    return result
  }

  const reused = await resolve()
  assert.equal(reused.receipts.length, 1)
  assert.equal(reused.receipts[0].image, previewReceipt().image)
  assert.equal(reused.receipts[0].runId, '101')
  for (const different of [
    { revision: '8'.repeat(40) },
    { controlRevision: '8'.repeat(40) },
    { configurationDigest: `sha256:${'8'.repeat(64)}` },
    { platform: 'linux/amd64' },
  ]) {
    assert.equal((await resolve(previewReceipt(different))).receipts.length, 0)
  }
  await assert.rejects(
    resolve(previewReceipt({ attempt: 1 })),
    /receipt attempt differs/
  )
  await assert.rejects(
    resolve(previewReceipt(), '1'),
    (error) => error.code === 'scan_admission_missing'
  )
  await assert.rejects(
    resolve(
      previewReceipt(),
      '2',
      checks(REQUIRED_CONTEXTS).map((check) => ({
        ...check,
        conclusion: 'failure',
      }))
    ),
    (error) => error.code === 'source_ci_blocked'
  )
})

test('completed partial publication retains images from an earlier preview command', async () => {
  const previous = { ...run(), display_title: '7'.repeat(64) }
  const current = { ...run(), id: 102 }
  const runData = {},
    members = {}
  for (const [producing, target, base] of [
    [previous, 'api', 500],
    [current, 'fixtures', 600],
  ]) {
    const receipt = previewReceipt({
      target,
      runId: String(producing.id),
      image: `ghcr.io/uzh-bf/klicker-uzh/preview-${target}@${digest}`,
    })
    const scan = scanReceipt({ image: receipt.image })
    scan.run.id = String(producing.id)
    runData[producing.id] = {
      jobs: [
        job(`preview-${target}-arm64`, controlRevision, '2026-10-28T10:00:00Z'),
        job(`preview-scan-${target}`, controlRevision, '2026-10-28T10:01:00Z'),
        job('preview-finalize', controlRevision, '2026-10-28T10:02:00Z'),
      ].map((value) => ({ ...value, run_id: producing.id })),
      artifacts: [
        artifact(`preview-scan-${target}`, base + 1, '2026-10-28T10:01:30Z'),
        artifact(
          `preview-images-${producing.display_title}`,
          base + 2,
          '2026-10-28T10:02:30Z'
        ),
      ],
    }
    members[base + 1] = {
      [`image-scan-${target}-receipt.json`]: scan,
      'findings.json': { SchemaVersion: 2, Results: [] },
    }
    members[base + 2] = { 'preview-images.json': { receipts: [receipt] } }
  }
  const fixture = transportFor({ runs: [current, previous], runData, members })
  const input = request()
  input.request.targets.push({ target: 'fixtures', configuration: {} })
  const result = await adapterFor(fixture).execute(JSON.stringify(input))
  assert.deepEqual(
    result.receipts.map((receipt) => [receipt.target, receipt.runId]),
    [
      ['api', '101'],
      ['fixtures', '102'],
    ]
  )
  assert.equal(
    fixture.calls.some(({ args }) => args[0] === 'workflow'),
    false
  )

  // One physical image can be published for just a subset of its aliases.
  input.request.targets.push({ target: 'local-mcp', configuration: {} })
  const resolvePartial = (correlationId) =>
    adapterFor(
      transportFor({ runs: [current, previous], runData, members })
    ).execute(JSON.stringify({ ...input, correlation: correlationId }))
  for (const id of [correlation, '6'.repeat(64)]) {
    const partial = await resolvePartial(id)
    assert.deepEqual(partial.receipts, result.receipts)
  }

  const stored = members[602]['preview-images.json'].receipts
  stored.push(stored[0])
  await assert.rejects(
    resolvePartial(correlation),
    (error) => error.code === 'receipt_missing'
  )
})

test('single-manifest architecture fails closed when metadata cannot prove it', async () => {
  const image = `ghcr.io/example/runtime@${digest}`
  const fixture = transportFor({
    registry: { [image]: { config: {} } },
    metadata: {
      [image]: { Platform: { os: 'linux', architecture: 'unknown' } },
    },
  })

  await assert.rejects(
    adapterFor(fixture).execute(
      JSON.stringify(request({ pinnedImages: [image] }))
    ),
    /cannot prove linux\/arm64/
  )
})

test('a completed preview with empty evidence is rejected', async () => {
  const build = job(
    'preview-api-arm64',
    controlRevision,
    '2026-10-28T10:00:00Z'
  )
  const scan = job('preview-scan-api', controlRevision, '2026-10-28T10:01:00Z')
  const finalize = job(
    'preview-finalize',
    controlRevision,
    '2026-10-28T10:02:00Z'
  )
  const fixture = transportFor({
    runs: [run()],
    jobs: [build, scan, finalize],
    artifacts: [
      artifact(`preview-images-${correlation}`, 401, '2026-10-28T10:02:30Z'),
    ],
    members: { 401: { 'preview-images.json': { receipts: [] } } },
  })

  await assert.rejects(
    adapterFor(fixture).execute(JSON.stringify(request())),
    /carries no image receipts/
  )
})

test('a newer skipped preview status does not shadow the required build status', async () => {
  const sourceChecks = [
    ...checks(REQUIRED_CONTEXTS),
    {
      id: 9999,
      name: 'preview-build-images-status',
      head_sha: revision,
      app: { slug: 'github-actions' },
      status: 'completed',
      conclusion: 'skipped',
      started_at: '2026-10-28T10:01:00Z',
    },
  ]
  const fixture = transportFor({ runs: [], sourceChecks })
  const result = await adapterFor(fixture).execute(
    JSON.stringify(
      request({
        request: {
          revision,
          platform: 'linux/amd64',
          targets: [{ target: 'fixtures', configuration: {} }],
        },
        missing: [],
      })
    )
  )

  assert.deepEqual(result, { receipts: [], pending: false })
})

test('a newer queued source check blocks an older completed success', async () => {
  const sourceChecks = [
    ...checks(REQUIRED_CONTEXTS),
    {
      id: 9999,
      name: 'check',
      head_sha: revision,
      app: { slug: 'github-actions' },
      status: 'queued',
      conclusion: null,
      started_at: null,
    },
  ]
  const fixture = transportFor({ runs: [], sourceChecks })
  await assert.rejects(
    adapterFor(fixture).execute(
      JSON.stringify(
        request({
          request: {
            revision,
            platform: 'linux/amd64',
            targets: [{ target: 'fixtures', configuration: {} }],
          },
          missing: [],
        })
      )
    ),
    (error) => error.code === 'source_ci_blocked'
  )
})

test('single-manifest pinned images use their actual top-level OCI architecture', async () => {
  const image = `registry.example/mail@sha256:${'8'.repeat(64)}`
  const fixture = transportFor({
    runs: [],
    registry: { [image]: { config: { digest: `sha256:${'7'.repeat(64)}` } } },
    metadata: { [image]: { os: 'linux', architecture: 'amd64' } },
  })
  const result = await adapterFor(fixture).execute(
    JSON.stringify(
      request({
        request: {
          revision,
          platform: 'linux/amd64',
          targets: [{ target: 'fixtures', configuration: {} }],
        },
        missing: [],
        pinnedImages: [image],
      })
    )
  )
  assert.deepEqual(result, { receipts: [], pending: false })
})

function evidenceScenario({
  stale = false,
  admission = true,
  blocked = false,
  id = 'api',
  logicalTargets = [id],
} = {}) {
  const {
    buildMetadata,
    buildPreviewEvidence,
    evaluateAdmission,
    operationCorrelation,
  } = requirePolicy()
  const now = Date.parse('2026-10-29T12:00:00Z')
  const time = stale ? '2026-10-27T12:00:00Z' : '2026-10-29T11:00:00Z'
  const image = `ghcr.io/uzh-bf/klicker-uzh/preview-${id}@${digest}`
  const metadata = buildMetadata({
    id,
    logicalTargets,
    image,
    imageDigest: digest,
    platform: 'linux/arm64',
    sourceRevision: revision,
    controlRevision,
    inputFingerprint: `sha256:${'1'.repeat(64)}`,
    configurationDigest: configurationDigest({}),
  })
  const producer = {
    runId: '101',
    attempt: '2',
    controlRevision,
    sourceRevision: revision,
  }
  const files = {
    findings: JSON.stringify({
      SchemaVersion: 2,
      ArtifactName: image,
      ArtifactType: 'container_image',
      Results: [
        {
          Target: 'package.json',
          Type: 'npm',
          Vulnerabilities: blocked
            ? [
                {
                  VulnerabilityID: 'CVE-2026-12345',
                  PkgName: 'tool',
                  InstalledVersion: '1',
                  Severity: 'HIGH',
                  FixedVersion: '2',
                },
              ]
            : [],
        },
      ],
    }),
    sbom: JSON.stringify({
      bomFormat: 'CycloneDX',
      specVersion: '1.6',
      components: [{ name: 'tool', version: '1', type: 'library' }],
    }),
    catalogue: JSON.stringify({
      catalogVersion: '2026.10.27',
      dateReleased: '2026-10-27T00:00:00Z',
      count: 1,
      vulnerabilities: [{ cveID: 'CVE-2026-54321' }],
    }),
  }
  const evidence = buildPreviewEvidence({
    metadata,
    build: producer,
    scan: producer,
    files,
    databases: [
      { name: 'vulnerability', digest, updatedAt: time, downloadedAt: time },
    ],
    retrievedAt: time,
    scannedAt: time,
    now: Date.parse(time),
  })
  const decision = evaluateAdmission({
    evidence,
    files,
    controlRevision,
    now: Date.parse(time),
  })
  const artifactMembers = {
    [`image-scan-${id}-receipt.json`]: evidence,
    ...Object.fromEntries(
      Object.entries(files).map(([name, bytes]) => [`${name}.json`, bytes])
    ),
  }
  const args = {
    runs: [run()],
    jobs: [
      job(`preview-${id}-arm64`, controlRevision, '2026-10-27T10:00:00Z'),
      job(`preview-scan-${id}`, controlRevision, '2026-10-27T10:01:00Z'),
      ...(admission
        ? [
            job(
              `preview-admission-${id}`,
              controlRevision,
              '2026-10-27T10:02:00Z'
            ),
            job('preview-finalize', controlRevision, '2026-10-27T10:03:00Z'),
          ]
        : []),
    ],
    artifacts: [
      artifact(`preview-build-${id}`, 501, '2026-10-27T10:00:30Z'),
      artifact(`preview-scan-${id}`, 502, '2026-10-27T10:01:30Z'),
      ...(admission
        ? [artifact(`preview-admission-${id}`, 503, '2026-10-27T10:02:30Z')]
        : []),
    ],
    members: {
      501: { 'preview-build.json': metadata },
      502: artifactMembers,
      503: { 'admission.json': decision },
    },
  }
  return {
    args,
    now,
    metadata,
    producer,
    evidence,
    decision,
    files,
    operationCorrelation,
  }
}

// The pure module owns policy; the transport fixture exercises real adapter orchestration.
import { createRequire } from 'node:module'

const policyRequire = createRequire(import.meta.url)
function requirePolicy() {
  return policyRequire('../../.github/scripts/preview-image-receipt.cjs')
}

test('fresh evidence is verified through separate build, scan and admission jobs', async () => {
  const scenario = evidenceScenario()
  scenario.args.workflowText = readFileSync(
    new URL('../../.github/workflows/v3_images-stg.yml', import.meta.url),
    'utf8'
  )
  const fixture = transportFor(scenario.args)
  const result = await adapterFor(fixture, { now: () => scenario.now }).execute(
    JSON.stringify(request())
  )
  assert.equal(result.receipts[0].image, scenario.metadata.image)
  assert.equal(
    fixture.calls.some(({ args }) => args[0] === 'workflow'),
    false
  )
  scenario.args.members[502]['findings.json'] += ' '
  await assert.rejects(
    adapterFor(transportFor(scenario.args), {
      now: () => scenario.now,
    }).execute(JSON.stringify(request())),
    /hash mismatch/
  )
})

test('recent operations and unrelated failures cannot hide a reusable build', async () => {
  const scenario = evidenceScenario()
  const options = { now: () => scenario.now }
  scenario.args.runData = {}
  for (let id = 102; id < 122; id++) {
    const key = String(id).padStart(64, '0')
    const operation = id % 2 === 0
    scenario.args.runs.push({
      ...run(),
      id,
      display_title: operation ? `${key}:evaluate:${'a'.repeat(64)}` : key,
      conclusion: operation ? 'success' : 'failure',
    })
    scenario.args.runData[id] = { jobs: [], artifacts: [] }
  }
  for (const id of [correlation, '7'.repeat(64)]) {
    const response = await adapterFor(
      transportFor(scenario.args),
      options
    ).execute(JSON.stringify(request({ correlation: id })))
    assert.equal(response.receipts[0].image, scenario.metadata.image)
  }
})

test('a selective build leaves only the uncovered image aliases for publication', async () => {
  const scenario = evidenceScenario({ id: 'fixtures' })
  scenario.args.runs[0].display_title = '8'.repeat(64)
  const selected = ['fixtures', 'local-mcp']
  const input = request({
    request: {
      revision,
      platform: 'linux/arm64',
      targets: selected.map((target) => ({ target, configuration: {} })),
    },
    missing: selected,
  })
  const fixture = transportFor(scenario.args)
  const adapter = () => adapterFor(fixture, { now: () => scenario.now })
  const response = await adapter().execute(JSON.stringify(input))
  assert.deepEqual(
    response.receipts.map((item) => item.target),
    ['fixtures']
  )
  await adapter().execute(JSON.stringify({ ...input, action: 'dispatch' }))
  assert.ok(
    fixture.calls
      .find(({ args }) => args[0] === 'workflow')
      .args.includes('targets=local-mcp')
  )

  // A second publication may have adopted the same digest. Keep both build
  // origins when evidence expires and each run proved only one alias.
  const second = evidenceScenario({
    id: 'fixtures',
    logicalTargets: ['local-mcp'],
  })
  second.producer.runId = '102'
  second.args.members[503]['admission.json'] =
    requirePolicy().evaluateAdmission({
      evidence: second.evidence,
      files: second.files,
      controlRevision,
      now: second.now,
    })
  scenario.args.runs.push({ ...run(), id: 102 })
  scenario.args.runData = {
    102: {
      jobs: second.args.jobs.map((job) => ({ ...job, run_id: 102 })),
      artifacts: second.args.artifacts.map((artifact) => ({
        ...artifact,
        id: artifact.id + 10,
      })),
    },
  }
  for (const [id, members] of Object.entries(second.args.members))
    scenario.args.members[Number(id) + 10] = members
  const combined = await adapterFor(transportFor(scenario.args), {
    now: () => scenario.now,
  }).execute(JSON.stringify(input))
  assert.deepEqual(
    combined.receipts.map(({ target, runId }) => [target, runId]),
    [
      ['fixtures', '101'],
      ['local-mcp', '102'],
    ]
  )
  scenario.now += 24 * 60 * 60 * 1000
  const refresh = await dispatchedManifest(scenario, {
    ...input,
    action: 'dispatch',
  })
  assert.equal(refresh.operation, 'scan')
  assert.deepEqual(refresh.entries.map(({ build }) => build.runId).sort(), [
    '101',
    '102',
  ])
})

test('reevaluation validates every produced alias and returns only the requested ones', async () => {
  const scenario = evidenceScenario({
    id: 'fixtures',
    logicalTargets: ['fixtures', 'local-mcp'],
    admission: false,
  })
  const input = request({
    request: {
      revision,
      platform: 'linux/arm64',
      targets: [{ target: 'local-mcp', configuration: {} }],
    },
    missing: ['local-mcp'],
  })
  const manifest = await dispatchedManifest(scenario, {
    ...input,
    action: 'dispatch',
  })
  assert.equal(manifest.operation, 'evaluate')
  completedEvidenceOperation(scenario, manifest)
  const resolve = () =>
    adapterFor(transportFor(scenario.args), {
      now: () => scenario.now,
    }).execute(JSON.stringify(input))
  assert.deepEqual(
    (await resolve()).receipts.map((item) => item.target),
    ['local-mcp']
  )
  const receipts = scenario.args.members[1021]['result.json'].receipts
  receipts[0].image = 'other'
  await assert.rejects(resolve(), (error) => error.code === 'receipt_mismatch')
})

test('stale evidence dispatches the same bounded scan-only child and never rebuilds', async () => {
  const scenario = evidenceScenario({ stale: true })
  const fixture = transportFor(scenario.args)
  const adapter = adapterFor(fixture, { now: () => scenario.now })
  const result = await adapter.execute(JSON.stringify(request()))
  assert.deepEqual(result, { receipts: [], pending: false })
  await adapterFor(fixture, { now: () => scenario.now }).execute(
    JSON.stringify(request({ action: 'dispatch' }))
  )
  const command = fixture.calls.find(({ args }) => args[0] === 'workflow').args
  const manifest = JSON.parse(
    command
      .find((arg) => arg.startsWith('evidenceRequestJson='))
      .split('=')
      .slice(1)
      .join('=')
  )
  assert.equal(manifest.operation, 'scan')
  assert.equal(manifest.entries[0].metadata.image, scenario.metadata.image)
  assert.equal(manifest.entries[0].build.runId, '101')
  assert.equal(manifest.parent, correlation)
  assert.notEqual(manifest.correlation, correlation)
  scenario.args.runs.push({
    ...run({ status: 'in_progress' }),
    id: 102,
    display_title: manifest.correlation,
  })
  const pending = transportFor(scenario.args)
  await adapterFor(pending, { now: () => scenario.now }).execute(
    JSON.stringify(request({ action: 'dispatch' }))
  )
  assert.equal(
    pending.calls.some(({ args }) => args[0] === 'workflow'),
    false
  )
  assert.equal(
    (
      await adapterFor(pending, { now: () => scenario.now }).execute(
        JSON.stringify(request())
      )
    ).pending,
    true
  )
  scenario.args.runs.push({
    ...run({ status: 'in_progress' }),
    id: 103,
    display_title: manifest.correlation,
  })
  await assert.rejects(
    adapterFor(transportFor(scenario.args), {
      now: () => scenario.now,
    }).execute(JSON.stringify(request())),
    /more than one/
  )
})

test('fresh retained evidence without admission selects evaluation-only and blockers do not become success', async () => {
  const scenario = evidenceScenario({ admission: false })
  const fixture = transportFor(scenario.args)
  await adapterFor(fixture, { now: () => scenario.now }).execute(
    JSON.stringify(request({ action: 'dispatch' }))
  )
  const command = fixture.calls.find(({ args }) => args[0] === 'workflow').args
  const manifest = JSON.parse(
    command
      .find((arg) => arg.startsWith('evidenceRequestJson='))
      .slice('evidenceRequestJson='.length)
  )
  assert.equal(manifest.operation, 'evaluate')
  const blocked = evidenceScenario({ blocked: true })
  await assert.rejects(
    adapterFor(transportFor(blocked.args), { now: () => blocked.now }).execute(
      JSON.stringify(request())
    ),
    /findings block/
  )
})

test('completed scan-only operation proves original build and new scan runs without a same-run build', async () => {
  const scenario = evidenceScenario({ stale: true })
  const dispatch = transportFor(scenario.args)
  await adapterFor(dispatch, { now: () => scenario.now }).execute(
    JSON.stringify(request({ action: 'dispatch' }))
  )
  const command = dispatch.calls.find(({ args }) => args[0] === 'workflow').args
  const manifest = JSON.parse(
    command
      .find((arg) => arg.startsWith('evidenceRequestJson='))
      .slice('evidenceRequestJson='.length)
  )
  const evidence = completedEvidenceOperation(scenario, manifest)
  const resolved = await adapterFor(transportFor(scenario.args), {
    now: () => scenario.now,
  }).execute(JSON.stringify(request()))
  assert.equal(resolved.receipts[0].image, scenario.metadata.image)
  assert.equal(resolved.receipts[0].runId, '102')
  scenario.args.members[1020]['0/image-scan-api-receipt.json'] = {
    ...evidence,
    build: { ...scenario.producer, runId: '102' },
  }
  await assert.rejects(
    adapterFor(transportFor(scenario.args), {
      now: () => scenario.now,
    }).execute(JSON.stringify(request())),
    /original build/
  )
})

test('failed rescan refuses its parent and a new explicit request may retry with a distinct correlation', async () => {
  const scenario = evidenceScenario({ stale: true })
  const dispatch = transportFor(scenario.args)
  await adapterFor(dispatch, { now: () => scenario.now }).execute(
    JSON.stringify(request({ action: 'dispatch' }))
  )
  const original = dispatch.calls.find(
    ({ args }) => args[0] === 'workflow'
  ).args
  const manifest = JSON.parse(
    original
      .find((arg) => arg.startsWith('evidenceRequestJson='))
      .slice('evidenceRequestJson='.length)
  )
  scenario.args.runs.push({
    ...run(),
    id: 102,
    display_title: manifest.correlation,
    conclusion: 'failure',
  })
  scenario.args.runData = { 102: { jobs: [], artifacts: [] } }
  await assert.rejects(
    adapterFor(transportFor(scenario.args), {
      now: () => scenario.now,
    }).execute(JSON.stringify(request())),
    (error) => error.code === 'run_failed'
  )
  const retry = transportFor(scenario.args)
  await adapterFor(retry, { now: () => scenario.now }).execute(
    JSON.stringify(request({ action: 'dispatch', correlation: 'e'.repeat(64) }))
  )
  const next = retry.calls.find(({ args }) => args[0] === 'workflow').args
  assert.notEqual(
    next.find((arg) => arg.startsWith('correlationId=')),
    original.find((arg) => arg.startsWith('correlationId='))
  )
})

test('partial current evidence remains reusable while only the other target is built', async () => {
  const scenario = evidenceScenario()
  scenario.args.runs[0].display_title = '9'.repeat(64)
  const input = request({
    missing: ['api', 'response-api'],
    request: {
      revision,
      platform: 'linux/arm64',
      targets: [
        { target: 'api', configuration: {} },
        { target: 'response-api', configuration: {} },
      ],
    },
  })
  const fixture = transportFor(scenario.args)
  const resolved = await adapterFor(fixture, {
    now: () => scenario.now,
  }).execute(JSON.stringify(input))
  assert.deepEqual(
    resolved.receipts.map((receipt) => receipt.target),
    ['api']
  )
  await adapterFor(fixture, { now: () => scenario.now }).execute(
    JSON.stringify({ ...input, action: 'dispatch' })
  )
  const command = fixture.calls.find(({ args }) => args[0] === 'workflow').args
  assert.ok(command.includes('targets=response-api'))
  assert.equal(
    command.some((arg) => arg.startsWith('evidenceRequestJson=')),
    false
  )
})

test('current evidence never bypasses platform validation of pinned images', async () => {
  const scenario = evidenceScenario()
  const image = `ghcr.io/example/pinned@${digest}`
  scenario.args.registry = {
    [image]: {
      manifests: [{ platform: { os: 'linux', architecture: 'amd64' } }],
    },
  }
  await assert.rejects(
    adapterFor(transportFor(scenario.args), {
      now: () => scenario.now,
    }).execute(JSON.stringify(request({ pinnedImages: [image] }))),
    (error) => error.code === 'registry_platform_mismatch'
  )
})

function completedEvidenceOperation(
  scenario,
  manifest,
  { id = 102, refused = false } = {}
) {
  const policy = requirePolicy()
  const time = '2026-10-29T12:00:00Z'
  const evidence =
    manifest.operation === 'scan'
      ? policy.buildPreviewEvidence({
          metadata: scenario.metadata,
          build: scenario.producer,
          scan: { ...scenario.producer, controlRevision, runId: String(id) },
          files: scenario.files,
          databases: [
            {
              name: 'vulnerability',
              digest,
              updatedAt: time,
              downloadedAt: time,
            },
          ],
          scannedAt: time,
          retrievedAt: time,
          now: scenario.now,
        })
      : scenario.evidence
  const decision = policy.evaluateAdmission({
    evidence,
    files: scenario.files,
    controlRevision,
    selection: manifest.selection,
    now: scenario.now,
  })
  scenario.args.runs.push({
    ...run(),
    id,
    display_title: `${manifest.correlation}:${manifest.operation}:${manifest.parent}`,
    conclusion: refused ? 'failure' : 'success',
  })
  scenario.args.runData ??= {}
  scenario.args.runData[id] = {
    jobs: ['preview-evidence-operation', 'preview-operation-admission'].map(
      (name) => ({
        ...job(name, controlRevision, time),
        run_id: id,
        conclusion:
          name === 'preview-operation-admission' && refused
            ? 'failure'
            : 'success',
      })
    ),
    artifacts: [
      artifact(`preview-operation-${manifest.correlation}`, id * 10, time),
      artifact(
        `preview-operation-result-${manifest.correlation}`,
        id * 10 + 1,
        time
      ),
    ],
  }
  scenario.args.members[id * 10] = {
    'request.json': manifest,
    [`0/image-scan-${scenario.metadata.id}-receipt.json`]: evidence,
    ...Object.fromEntries(
      Object.entries(scenario.files).map(([name, bytes]) => [
        `0/${name}.json`,
        bytes,
      ])
    ),
  }
  scenario.args.members[id * 10 + 1] = {
    '0/admission.json': decision,
    'result.json': {
      schemaVersion: 1,
      request: manifest,
      receipts: refused
        ? []
        : scenario.metadata.logicalTargets.map((target) =>
            previewReceipt({
              target,
              runId: String(id),
              image: scenario.metadata.image,
              inputFingerprint: scenario.metadata.inputFingerprint,
            })
          ),
    },
  }
  return evidence
}

async function dispatchedManifest(
  scenario,
  input = request({ action: 'dispatch' }),
  options = {}
) {
  const fixture = transportFor(scenario.args)
  await adapterFor(fixture, { now: () => scenario.now, ...options }).execute(
    JSON.stringify(input)
  )
  const command = fixture.calls.find(
    ({ args }) =>
      args[0] === 'workflow' &&
      args.some((arg) => arg.startsWith('evidenceRequestJson='))
  )
  return (
    command &&
    JSON.parse(
      command.args
        .find((arg) => arg.startsWith('evidenceRequestJson='))
        .slice('evidenceRequestJson='.length)
    )
  )
}

function qualifiedSelection(t) {
  const { ADMISSION_REGISTRY } = requirePolicy()
  const installation = {
    id: 'test-preview',
    uzhOnly: true,
    syntheticOnly: true,
    nativeExpiry: true,
    extensions: false,
    maxSessionMinutes: 120,
    expiresAt: '2026-10-30T00:00:00Z',
  }
  ADMISSION_REGISTRY.installations.push(installation)
  t.after(() =>
    ADMISSION_REGISTRY.installations.splice(
      ADMISSION_REGISTRY.installations.indexOf(installation),
      1
    )
  )
  const selection = { installationId: installation.id, approvalIds: [] }
  return {
    selection,
    environment: {
      [TOKEN_NAME]: token,
      [CONTROL_REF_NAME]: 'v3-ai',
      DEVROUTER_PREVIEW_ADMISSION_SELECTION: JSON.stringify(selection),
    },
  }
}

test('admission-failed scan-only evidence can be retained for exact-approval reevaluation', async (t) => {
  const scenario = evidenceScenario({
    stale: true,
    blocked: true,
    admission: false,
  })
  const manifest = await dispatchedManifest(scenario)
  const retained = completedEvidenceOperation(scenario, manifest, {
    refused: true,
  })
  const { selection, environment } = qualifiedSelection(t)
  const policy = requirePolicy()
  // A synthetic CRITICAL finding needs an exact approval under restricted admission.
  const report = JSON.parse(scenario.files.findings)
  report.Results[0].Vulnerabilities[0].Severity = 'CRITICAL'
  scenario.files.findings = JSON.stringify(report)
  retained.reports.findings.digest = policy.hashBytes(scenario.files.findings)
  scenario.args.members[1020]['0/findings.json'] = scenario.files.findings
  const finding = policy.previewFindings(report, scenario.metadata.image)[0]
  const approval = {
    id: 'synthetic-approval',
    approvalReference: 'test-only',
    owner: 'test-role',
    reason: 'synthetic scope',
    installationId: selection.installationId,
    scope: {
      image: scenario.metadata.image,
      platform: scenario.metadata.platform,
      sourceRevision: revision,
      build: scenario.producer,
      evidenceHash: policy.objectHash(retained),
    },
    finding: Object.fromEntries(
      [
        'vulnerabilityId',
        'packageName',
        'installedVersion',
        'component',
        'type',
        'severity',
      ].map((key) => [key, finding[key]])
    ),
    maxOccurrences: 1,
    approvedAt: '2026-10-29T11:00:00Z',
    validFrom: '2026-10-29T11:00:00Z',
    expiresAt: '2026-10-29T20:00:00Z',
    revoked: false,
  }
  policy.ADMISSION_REGISTRY.approvals.push(approval)
  t.after(() =>
    policy.ADMISSION_REGISTRY.approvals.splice(
      policy.ADMISSION_REGISTRY.approvals.indexOf(approval),
      1
    )
  )
  selection.approvalIds.push(approval.id)
  environment.DEVROUTER_PREVIEW_ADMISSION_SELECTION = JSON.stringify(selection)
  const input = request({ action: 'dispatch', correlation: 'e'.repeat(64) })
  const evaluation = await dispatchedManifest(scenario, input, { environment })
  assert.equal(evaluation.operation, 'evaluate')
  assert.equal(evaluation.entries[0].evidence.hash, policy.objectHash(retained))
  assert.deepEqual(evaluation.entries[0].evidence.operation, {
    correlation: manifest.correlation,
    index: 0,
  })
  scenario.evidence = retained
  completedEvidenceOperation(scenario, evaluation, { id: 103 })
  const diagnostics = []
  const accepted = await adapterFor(transportFor(scenario.args), {
    now: () => scenario.now,
    environment,
    diagnostic: (value) => diagnostics.push(value),
  }).execute(JSON.stringify({ ...input, action: 'resolve' }))
  assert.equal(accepted.receipts[0].runId, '103')
  assert.equal(diagnostics[0].accepted[0].id, approval.id)
  approval.revoked = true
  await assert.rejects(
    adapterFor(transportFor(scenario.args), {
      now: () => scenario.now,
      environment,
    }).execute(JSON.stringify({ ...input, action: 'resolve' })),
    /revoked/
  )
})

test('an approved historical controller requires reevaluation while altered decision evidence is refused', async (t) => {
  const scenario = evidenceScenario()
  const policy = requirePolicy()
  const historical = '8'.repeat(40)
  scenario.metadata.controlRevision = historical
  scenario.producer.controlRevision = historical
  scenario.args.runs[0].head_sha = historical
  scenario.args.jobs.forEach((job) => {
    job.head_sha = historical
  })
  scenario.args.members[503]['admission.json'] = policy.evaluateAdmission({
    evidence: scenario.evidence,
    files: scenario.files,
    controlRevision: historical,
    now: scenario.now,
  })
  policy.ADMISSION_REGISTRY.producers.push(historical)
  t.after(() =>
    policy.ADMISSION_REGISTRY.producers.splice(
      policy.ADMISSION_REGISTRY.producers.indexOf(historical),
      1
    )
  )
  assert.equal((await dispatchedManifest(scenario)).operation, 'evaluate')
  scenario.args.members[503]['admission.json'].evidenceHash =
    `sha256:${'9'.repeat(64)}`
  await assert.rejects(dispatchedManifest(scenario), /origin differs/)
})

test('one pending scan child survives discovery of an independently completed missing target', async () => {
  const scenario = evidenceScenario({ stale: true })
  scenario.args.runs[0].display_title = '9'.repeat(64)
  const input = request({
    action: 'dispatch',
    missing: ['api', 'response-api'],
    request: {
      revision,
      platform: 'linux/arm64',
      targets: [
        { target: 'api', configuration: {} },
        { target: 'response-api', configuration: {} },
      ],
    },
  })
  const manifest = await dispatchedManifest(scenario, input)
  const other = evidenceScenario()
  other.metadata.id = 'response-api'
  other.metadata.logicalTargets = ['response-api']
  other.metadata.image = `ghcr.io/uzh-bf/klicker-uzh/preview-response-api@${digest}`
  const report = JSON.parse(other.files.findings)
  report.ArtifactName = other.metadata.image
  other.files.findings = JSON.stringify(report)
  other.evidence.reports.findings.digest = requirePolicy().hashBytes(
    other.files.findings
  )
  other.producer.runId = '104'
  scenario.args.runs.push(
    { ...run(), id: 104 },
    {
      ...run({ status: 'in_progress' }),
      id: 102,
      display_title: `${manifest.correlation}:scan:${correlation}`,
    }
  )
  scenario.args.runData = {
    104: {
      jobs: other.args.jobs.map((value) => ({
        ...value,
        run_id: 104,
        name: value.name.replace('api', 'response-api'),
      })),
      artifacts: other.args.artifacts.map((value) => ({
        ...value,
        name: value.name.replace('api', 'response-api'),
        id: value.id + 200,
      })),
    },
  }
  scenario.args.members[701] = { 'preview-build.json': other.metadata }
  scenario.args.members[702] = {
    'image-scan-response-api-receipt.json': other.evidence,
    ...Object.fromEntries(
      Object.entries(other.files).map(([name, bytes]) => [
        `${name}.json`,
        bytes,
      ])
    ),
  }
  scenario.args.members[703] = {
    'admission.json': requirePolicy().evaluateAdmission({
      evidence: other.evidence,
      files: other.files,
      controlRevision,
      now: scenario.now,
    }),
  }
  assert.equal(await dispatchedManifest(scenario, input), undefined)
  const pending = await adapterFor(transportFor(scenario.args), {
    now: () => scenario.now,
  }).execute(JSON.stringify({ ...input, action: 'resolve' }))
  assert.equal(pending.pending, true)
  assert.deepEqual(
    pending.receipts.map((receipt) => receipt.target),
    ['response-api']
  )
  scenario.args.runs = scenario.args.runs.filter((run) => run.id !== 102)
  completedEvidenceOperation(scenario, manifest)
  const resolved = await adapterFor(transportFor(scenario.args), {
    now: () => scenario.now,
  }).execute(JSON.stringify({ ...input, action: 'resolve' }))
  assert.deepEqual(
    resolved.receipts.map((receipt) => receipt.target),
    ['api', 'response-api']
  )
})

test('mixed preview and staging reuse avoids publication of the staging target', async () => {
  const scenario = evidenceScenario()
  scenario.args.runs[0].display_title = '9'.repeat(64)
  const image = `ghcr.io/uzh-bf/klicker-uzh/backend-docker-migrator-arm@${digest}`
  scenario.args.runs.push({ ...run({ event: 'push', sha: revision }), id: 201 })
  scenario.args.sourceChecks = checks(STAGING_CONTEXTS)
  scenario.args.runData = {
    201: {
      jobs: [
        'build-arm-backend-docker-migrator',
        'scan-arm-backend-docker-migrator',
        'build-images-status',
      ].map((name) => ({
        ...job(name, revision, '2026-10-28T10:00:00Z'),
        run_id: 201,
      })),
      artifacts: [
        artifact(
          'build-digest-backend-docker-migrator-arm',
          801,
          '2026-10-28T10:01:00Z'
        ),
        artifact(
          'image-scan-backend-docker-migrator-arm',
          802,
          '2026-10-28T10:01:00Z'
        ),
      ],
    },
  }
  scenario.args.members[801] = {
    'digest.txt': digest,
    'image-input-fingerprint-backend-docker-migrator-arm.json': {
      target: 'backend-docker-migrator-arm',
      fingerprint: `sha256:${'1'.repeat(64)}`,
      tag: `fp-${'1'.repeat(64)}`,
    },
    'image-reuse-backend-docker-migrator-arm.json': {
      adopted: true,
      digest,
      schemaVersion: 1,
      tag: `fp-${'1'.repeat(64)}`,
    },
  }
  const scan = scanReceipt({ image })
  scan.run.id = '201'
  scenario.args.members[802] = {
    'image-scan-backend-docker-migrator-arm-receipt.json': scan,
  }
  const input = request({
    missing: ['api', 'migrator'],
    request: {
      revision,
      platform: 'linux/arm64',
      targets: [
        { target: 'api', configuration: {} },
        { target: 'migrator', configuration: {} },
      ],
    },
  })
  const fixture = transportFor(scenario.args)
  const result = await adapterFor(fixture, { now: () => scenario.now }).execute(
    JSON.stringify(input)
  )
  assert.deepEqual(
    result.receipts.map((receipt) => receipt.target),
    ['api']
  )
  await adapterFor(fixture, { now: () => scenario.now }).execute(
    JSON.stringify({ ...input, action: 'dispatch' })
  )
  const calls = fixture.calls.filter(({ args }) => args[0] === 'workflow')
  assert.equal(calls.length, 1)
  const manifest = JSON.parse(
    calls[0].args
      .find((arg) => arg.startsWith('evidenceRequestJson='))
      .slice('evidenceRequestJson='.length)
  )
  assert.equal(manifest.operation, 'scan')
  assert.deepEqual(
    manifest.entries.map((entry) => entry.metadata.image),
    [image]
  )
  // The same request can require a new decision for a still-fresh preview scan.
  scenario.args.jobs = scenario.args.jobs.filter(
    (job) => job.name !== 'preview-admission-api'
  )
  const mixed = transportFor(scenario.args)
  await adapterFor(mixed, { now: () => scenario.now }).execute(
    JSON.stringify({ ...input, action: 'dispatch' })
  )
  const operations = mixed.calls
    .filter(({ args }) => args[0] === 'workflow')
    .map(({ args }) =>
      JSON.parse(
        args
          .find((arg) => arg.startsWith('evidenceRequestJson='))
          .slice('evidenceRequestJson='.length)
      )
    )
  assert.equal(operations.length, 2)
  const scanOnly = operations.find((op) => op.operation === 'scan')
  const evaluate = operations.find((op) => op.operation === 'evaluate')
  assert.deepEqual(scanOnly, manifest)
  assert.deepEqual(
    evaluate.entries.map((entry) => entry.evidence.hash),
    [requirePolicy().objectHash(scenario.evidence)]
  )
  completedEvidenceOperation(scenario, evaluate, { id: 103 })
  scenario.args.runs.push({
    ...run({ status: 'in_progress' }),
    id: 102,
    display_title: `${scanOnly.correlation}:scan:${correlation}`,
  })
  const pending = await adapterFor(transportFor(scenario.args), {
    now: () => scenario.now,
  }).execute(JSON.stringify(input))
  assert.equal(pending.pending, true)
  assert.deepEqual(
    pending.receipts.map((receipt) => receipt.runId),
    ['103']
  )
})

test('staging digests require verified preview evidence even with a warning-only receipt', async (t) => {
  const scenario = evidenceScenario({ blocked: true })
  scenario.args = stagingScenario()
  const policy = requirePolicy()
  const receipt =
    scenario.args.members[202]['image-scan-backend-docker-arm-receipt.json']
  const strict = await dispatchedManifest(scenario)
  assert.equal(strict.operation, 'scan')
  receipt.policy.fixableFindings = 'unknown'
  await assert.rejects(
    dispatchedManifest(scenario),
    /unknown staging scan policy/
  )
  receipt.policy.fixableFindings = 'warned-not-gating'
  const { environment } = qualifiedSelection(t)
  const options = { environment, now: () => scenario.now, diagnostic: () => {} }
  const manifest = await dispatchedManifest(
    scenario,
    request({ action: 'dispatch' }),
    options
  )
  const entry = manifest.entries[0]
  assert.deepEqual(entry.build, {
    ...scenario.producer,
    controlRevision: revision,
  })
  assert.equal(entry.metadata.image, receipt.artifact.image)
  await adapterFor(transportFor(scenario.args)).verifyStagingOrigins(
    manifest.entries,
    revision,
    manifest.platform
  )
  const changed = structuredClone(manifest.entries)
  changed[0].build.attempt = '1'
  await assert.rejects(
    adapterFor(transportFor(scenario.args)).verifyStagingOrigins(
      changed,
      revision,
      manifest.platform
    ),
    /original publication/
  )
  scenario.metadata = entry.metadata
  scenario.producer = entry.build
  const report = JSON.parse(scenario.files.findings)
  report.ArtifactName = entry.metadata.image
  scenario.files.findings = JSON.stringify(report)
  const evidence = completedEvidenceOperation(scenario, manifest)
  const resolve = () =>
    adapterFor(transportFor(scenario.args), options).execute(
      JSON.stringify(request())
    )
  const accepted = await resolve()
  assert.equal(accepted.receipts[0].image, entry.metadata.image)
  assert.equal(accepted.receipts[0].runId, '102')
  assert.equal(
    await dispatchedManifest(
      scenario,
      request({ action: 'dispatch' }),
      options
    ),
    undefined
  )
  for (const [severity, id] of [
    ['CRITICAL', 'CVE-2026-12345'],
    ['LOW', 'CVE-2026-54321'],
  ]) {
    report.Results[0].Vulnerabilities[0] = {
      ...report.Results[0].Vulnerabilities[0],
      Severity: severity,
      VulnerabilityID: id,
      FixedVersion: '',
    }
    const raw = JSON.stringify(report)
    scenario.args.members[1020]['0/findings.json'] = raw
    evidence.reports.findings.digest = policy.hashBytes(raw)
    await assert.rejects(
      resolve(),
      (error) => error.code === 'scan_admission_blocked'
    )
  }
})

test('verified ordinary and scan-only warning decisions reach adapter diagnostics', async (t) => {
  const scenario = evidenceScenario({ blocked: true })
  const { selection, environment } = qualifiedSelection(t)
  scenario.args.members[503]['admission.json'] =
    requirePolicy().evaluateAdmission({
      evidence: scenario.evidence,
      files: scenario.files,
      controlRevision,
      selection,
      now: scenario.now,
    })
  const diagnostics = []
  const options = {
    now: () => scenario.now,
    environment,
    diagnostic: (value) => diagnostics.push(value),
  }
  await adapterFor(transportFor(scenario.args), options).execute(
    JSON.stringify(request())
  )
  assert.equal(diagnostics[0].warnings[0].owner, 'preview-maintainers')
  assert.match(diagnostics[0].warnings[0].remediationId, /^sha256:/)
  const stale = evidenceScenario({ blocked: true, stale: true })
  const manifest = await dispatchedManifest(
    stale,
    request({ action: 'dispatch' }),
    options
  )
  completedEvidenceOperation(stale, manifest)
  const result = await adapterFor(transportFor(stale.args), options).execute(
    JSON.stringify(request())
  )
  assert.equal(result.receipts[0].runId, '102')
  assert.equal(diagnostics.length, 2)
  assert.equal(diagnostics[1].image, stale.metadata.image)
  assert.deepEqual(
    diagnostics[1].warnings[0].remediationId,
    diagnostics[0].warnings[0].remediationId
  )
})
