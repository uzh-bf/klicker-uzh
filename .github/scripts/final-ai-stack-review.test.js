const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

const { RECOVERABLE_ADVISOR_ERRORS } = require('./ocr-review-tools.cjs')
const { invalidCleanCheckChanges } = require('./final-ai-review-fixtures')
const {
  FINAL_REVIEW_MODEL,
  mergeOCRResumeResults,
} = require('./final-ai-review.js')
const {
  FINAL_STACK_REVIEW_MODEL,
  FINAL_STACK_REVIEW_PROFILE,
  STACK_CLEAN_EVIDENCE_CHECK_NAME,
  STACK_REVIEW_CLEAN_STATUS_PREFIX,
  STACK_REVIEW_SCHEMA,
  authorizeStackReview,
  buildStackCleanReviewEvidenceDigest,
  buildStackCleanEvidenceMetadata,
  buildStackReviewPlan,
  buildStackSnapshot,
  callTopologyModel,
  compareRepositoryPaths,
  combineOCRResults,
  decideStackStatus,
  encodeMetadata,
  finalizeStackReview,
  getVerifiedStackCleanEvidence,
  hasCurrentSuccessfulStackReview,
  initializeStackReview,
  isStackReviewCommand,
  parseStackCleanEvidence,
  parseStackReviewMetadata,
  publishStackReview,
  readSnapshotBundle,
  renderStackReview,
  resolveStackMembership,
  snapshotMatchesMembership,
  stackReviewMetadataMatchesPlan,
  startStackReview,
  validateTopologyResult,
} = require('./final-ai-stack-review.js')

const repository = 'uzh-bf/klicker-uzh'

function context(number = 14) {
  return {
    eventName: 'issue_comment',
    issue: { number },
    payload: {
      comment: { body: '/final-review-stack', user: { login: 'reviewer' } },
      issue: { pull_request: {} },
      repository: { default_branch: 'v3' },
    },
    repo: { owner: 'uzh-bf', repo: 'klicker-uzh' },
    runId: 700,
    serverUrl: 'https://github.com',
    sha: 'f'.repeat(40),
  }
}

function makePull(number, baseRef, baseSha, headRef, headSha, title) {
  return {
    number,
    state: 'open',
    draft: false,
    title,
    body: `Intent for layer ${number}`,
    base: {
      ref: baseRef,
      sha: baseSha,
      repo: { full_name: repository },
    },
    head: {
      ref: headRef,
      sha: headSha,
      repo: { full_name: repository },
    },
  }
}

function stackFixture() {
  const pulls = {
    11: makePull(
      11,
      'v3',
      'b'.repeat(40),
      'rs/layer-1',
      'c'.repeat(40),
      'Layer one'
    ),
    12: makePull(
      12,
      'rs/layer-1',
      'c'.repeat(40),
      'rs/layer-2',
      'd'.repeat(40),
      'Layer two'
    ),
    13: makePull(
      13,
      'rs/layer-2',
      'd'.repeat(40),
      'rs/layer-3',
      'e'.repeat(40),
      'Layer three'
    ),
    14: makePull(
      14,
      'rs/layer-3',
      'e'.repeat(40),
      'rs/layer-4',
      'f'.repeat(40),
      'Layer four'
    ),
  }
  const files = new Map([
    [
      'b'.repeat(40),
      [
        {
          filename: 'src/one.ts',
          additions: 4,
          deletions: 1,
          patch: '@@ -3,1 +4,1 @@\n-old in layer one\n+changed in layer one',
        },
        {
          filename: 'src/shift.ts',
          additions: 1,
          deletions: 1,
          patch: '@@ -2,1 +2,1 @@\n-old source\n+source change',
        },
        {
          filename: 'src/rename-old.ts',
          additions: 1,
          deletions: 0,
          patch: '@@ -0,0 +1,1 @@\n+old content',
        },
        {
          filename: 'src/context.ts',
          additions: 1,
          deletions: 1,
          patch: '@@ -4,1 +4,1 @@\n-old context\n+source context',
        },
      ],
    ],
    ['c'.repeat(40), [{ filename: 'src/two.ts', additions: 3, deletions: 0 }]],
    [
      'd'.repeat(40),
      [
        {
          filename: 'src/one.ts',
          additions: 2,
          deletions: 2,
          patch:
            '@@ -8,1 +9,1 @@\n-old in layer three\n+changed in layer three',
        },
        {
          filename: 'src/shift.ts',
          additions: 1,
          deletions: 0,
          patch: '@@ -2,0 +2,1 @@\n+later insertion',
        },
        {
          filename: 'src/rename-new.ts',
          previous_filename: 'src/rename-old.ts',
          additions: 1,
          deletions: 1,
          patch: '@@ -1,1 +1,1 @@\n-old content\n+new content',
        },
        {
          filename: 'src/context.ts',
          additions: 1,
          deletions: 1,
          patch:
            '@@ -4,3 +4,3 @@\n context line 4\n context line 5\n-old context line 6\n+later context line 6',
        },
      ],
    ],
    [
      'e'.repeat(40),
      [
        {
          filename: 'src/three.ts',
          additions: 5,
          deletions: 0,
          patch: '@@ -3,1 +4,1 @@\n-old line\n+new line',
        },
      ],
    ],
  ])
  const responses = new Map([
    ['b'.repeat(40), 'c'.repeat(40)],
    ['c'.repeat(40), 'd'.repeat(40)],
    ['d'.repeat(40), 'e'.repeat(40)],
    ['e'.repeat(40), 'f'.repeat(40)],
  ])
  const reviewsEndpoint = {}
  const commentsEndpoint = {}
  const checksEndpoint = async () => undefined
  const state = {
    statuses: [],
    createdStatuses: [],
    checkRuns: [],
    createdCheckRuns: [],
    policyFiles: {},
    pulls,
  }
  const github = {
    rest: {
      checks: {
        listForRef: checksEndpoint,
        create: async (check) => {
          state.createdCheckRuns.push(check)
          const created = {
            ...check,
            id: state.checkRuns.length + 1,
            output: check.output,
          }
          state.checkRuns.push(created)
          return { data: created }
        },
      },
      pulls: {
        get: async ({ pull_number }) => ({ data: pulls[pull_number] }),
        createReview: async () => ({ data: { html_url: 'https://review' } }),
        listReviews: reviewsEndpoint,
      },
      issues: { listComments: commentsEndpoint },
      repos: {
        compareCommitsWithBasehead: async ({ basehead }) => {
          const [base, head] = basehead.split('...')
          return {
            data: {
              merge_base_commit: { sha: 'b'.repeat(40) },
              status: responses.get(base) === head ? 'ahead' : 'behind',
              files: files.get(base) ?? [],
            },
          }
        },
        createCommitStatus: async (status) =>
          state.createdStatuses.push(status),
        getCollaboratorPermissionLevel: async () => ({
          data: { user: { permission: 'write' } },
        }),
        listCommitStatusesForRef: async () => ({ data: state.statuses }),
        getContent: async ({ path: filePath }) => ({
          data: {
            type: 'file',
            encoding: 'base64',
            content: Buffer.from(
              state.policyFiles[filePath] ?? '{"rules":[]}'
            ).toString('base64'),
          },
        }),
      },
      git: {
        getCommit: async ({ commit_sha }) => ({
          data: { tree: { sha: commit_sha } },
        }),
      },
    },
    request: async () => ({
      data: [
        {
          id: 99,
          pull_requests: [
            {
              number: 11,
              state: 'open',
              draft: false,
              head: { sha: 'c'.repeat(40) },
            },
            {
              number: 12,
              state: 'open',
              draft: false,
              head: { sha: 'd'.repeat(40) },
            },
            {
              number: 13,
              state: 'open',
              draft: false,
              head: { sha: 'e'.repeat(40) },
            },
            {
              number: 14,
              state: 'open',
              draft: false,
              head: { sha: 'f'.repeat(40) },
            },
          ],
        },
      ],
    }),
    paginate: async (endpoint, params) =>
      endpoint === github.rest.repos.listCommitStatusesForRef
        ? (await endpoint(params)).data
        : endpoint === checksEndpoint
          ? state.checkRuns
          : endpoint === reviewsEndpoint
            ? []
            : [],
  }
  return { files, github, pulls, responses, state }
}

function completeOCRResult(comments = []) {
  const sessionId = '33333333-3333-4333-8333-333333333333'
  const item = {
    item_id: 'a'.repeat(64),
    path: 'src/one.ts',
    fingerprint: 'b'.repeat(64),
  }
  return {
    status: 'complete',
    llm: { provider: 'openrouter', model: FINAL_STACK_REVIEW_MODEL },
    summary: {
      files_reviewed: 3,
      comments: comments.length,
      total_tokens: 100,
      input_tokens: 75,
      output_tokens: 25,
      elapsed: '2s',
    },
    comments,
    session_id: sessionId,
    manifest: {
      schema_version: 'ocr.run-manifest/v1',
      run_id: sessionId,
      operation: 'review',
      terminal_state: 'complete',
      repository: { identity_sha256: 'c'.repeat(64) },
      input: {
        mode: 'range',
        resolved_base: 'd'.repeat(40),
        resolved_head: 'e'.repeat(40),
        source_artifact_sha256: 'f'.repeat(64),
      },
      execution: {
        provider: 'openrouter',
        model: FINAL_STACK_REVIEW_MODEL,
        rule_config_sha256: '1'.repeat(64),
      },
      coverage: {
        selected: [item],
        completed: [item],
        reused: [],
        failed: [],
        waived: [],
      },
      elapsed_ms: 2_000,
    },
  }
}

function codeFinding(quotedLine = '`return value`') {
  return {
    path: 'src/one.ts',
    content: `Confidence: 90/100\nAutofix: manual\nMotivating line: ${quotedLine}\nThe cumulative change can fail after merge.`,
    start_line: 4,
    end_line: 4,
    category: 'bug',
    severity: 'high',
  }
}

function topologyResult(comments = []) {
  return {
    status: 'complete',
    finish_reason: 'stop',
    model: FINAL_STACK_REVIEW_MODEL,
    summary: { coverage: 'complete', comments: comments.length },
    comments,
    usage: { total_tokens: 50, prompt_tokens: 35, completion_tokens: 15 },
  }
}

function advisorTool() {
  return {
    type: 'function',
    function: {
      name: 'ask_review_advisor',
      description: 'Ask one focused review question.',
      parameters: { type: 'object' },
    },
  }
}

function advisorContent(answer = 'Synthetic advice.') {
  return {
    content: [
      {
        text: JSON.stringify({
          answer,
          assessment: 'uncertain',
          evidence: [],
        }),
        type: 'text',
      },
    ],
  }
}

function topologyToolCallResponse(id, finishReason = 'tool_calls') {
  return new Response(
    JSON.stringify({
      model: FINAL_STACK_REVIEW_MODEL,
      choices: [
        {
          finish_reason: finishReason,
          message: {
            content: '',
            reasoning_content: 'synthetic native reasoning',
            role: 'assistant',
            tool_calls: [
              {
                id,
                type: 'function',
                function: {
                  name: 'ask_review_advisor',
                  arguments: JSON.stringify({
                    context: [
                      { path: 'src/one.ts', start_line: 1, end_line: 1 },
                    ],
                    question: 'Does this stack boundary preserve its contract?',
                  }),
                },
              },
            ],
          },
        },
      ],
      usage: { total_tokens: 10, prompt_tokens: 7, completion_tokens: 3 },
    })
  )
}

function gitRun(repositoryPath, ...args) {
  return execFileSync('git', args, {
    cwd: repositoryPath,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function gitCommit(repositoryPath, message) {
  gitRun(repositoryPath, 'add', '-A')
  gitRun(
    repositoryPath,
    '-c',
    'user.name=Stack Test',
    '-c',
    'user.email=stack-test@example.invalid',
    'commit',
    '--quiet',
    '-m',
    message
  )
  return gitRun(repositoryPath, 'rev-parse', 'HEAD')
}

function githubForGitRepository(repositoryPath) {
  return {
    rest: {
      git: {
        getCommit: async ({ commit_sha }) => ({
          data: {
            tree: {
              sha: gitRun(repositoryPath, 'rev-parse', `${commit_sha}^{tree}`),
            },
          },
        }),
      },
    },
  }
}

function makeGitStackFixture(
  t,
  { binary = false, emptyUpper = false, large = 0 } = {}
) {
  const repositoryPath = fs.mkdtempSync(
    path.join(os.tmpdir(), 'stack-git-evidence-')
  )
  t.after(() => fs.rmSync(repositoryPath, { recursive: true, force: true }))
  gitRun(repositoryPath, 'init', '--quiet')
  gitRun(repositoryPath, 'config', 'diff.external', 'false')
  gitRun(repositoryPath, 'config', 'diff.test.textconv', 'false')
  fs.writeFileSync(
    path.join(repositoryPath, '.gitattributes'),
    '*.txt diff=test\n'
  )
  fs.writeFileSync(path.join(repositoryPath, 'mode.txt'), 'mode source\n')
  fs.writeFileSync(path.join(repositoryPath, 'deleted.txt'), 'deleted source\n')
  fs.writeFileSync(path.join(repositoryPath, 'old-name.txt'), 'rename source\n')
  const ultimateBase = gitCommit(repositoryPath, 'ultimate base')

  fs.writeFileSync(
    path.join(repositoryPath, 'base-advance.txt'),
    'base advance\n'
  )
  const rootBase = gitCommit(repositoryPath, 'root pull-request base')
  gitRun(repositoryPath, 'checkout', '--quiet', '--detach', ultimateBase)

  fs.chmodSync(path.join(repositoryPath, 'mode.txt'), 0o755)
  fs.unlinkSync(path.join(repositoryPath, 'deleted.txt'))
  fs.renameSync(
    path.join(repositoryPath, 'old-name.txt'),
    path.join(repositoryPath, 'renamed.txt')
  )
  fs.writeFileSync(
    path.join(repositoryPath, 'binary-marker.txt'),
    'Binary files a/source and b/source differ\n'
  )
  if (large) {
    fs.writeFileSync(
      path.join(repositoryPath, 'large-one.txt'),
      `${'x'.repeat(large)}\n`
    )
  }
  const rootHead = gitCommit(repositoryPath, 'root layer')

  if (!emptyUpper) {
    fs.writeFileSync(path.join(repositoryPath, 'upper.txt'), 'upper layer\n')
    if (binary) {
      fs.writeFileSync(
        path.join(repositoryPath, 'binary.dat'),
        Buffer.from([0, 1, 2, 3])
      )
    }
    if (large) {
      fs.writeFileSync(
        path.join(repositoryPath, 'large-two.txt'),
        `${'y'.repeat(large)}\n`
      )
    }
  }
  const upperHead = emptyUpper
    ? rootHead
    : gitCommit(repositoryPath, 'upper layer')
  const rootPull = makePull(
    11,
    'v3',
    rootBase,
    'rs/git-layer-1',
    rootHead,
    'Git layer one'
  )
  const upperPull = makePull(
    12,
    'rs/git-layer-1',
    rootHead,
    'rs/git-layer-2',
    upperHead,
    'Git layer two'
  )
  const membership = {
    id: 'git-stack',
    identityDigest: '1'.repeat(64),
    members: [
      { number: 11, pull: rootPull },
      { number: 12, pull: upperPull },
    ],
    numbers: [11, 12],
    orderDigest: '2'.repeat(64),
    ranges: [
      {
        response: {
          data: {
            files: [],
            merge_base_commit: { sha: ultimateBase },
            status: 'behind',
          },
        },
      },
      { response: { data: { files: [], status: 'ahead' } } },
    ],
    top: upperPull,
    valid: true,
  }
  const gitContext = context()
  return {
    gitContext,
    github: githubForGitRepository(repositoryPath),
    membership,
    repositoryPath,
    rootBase,
    rootHead,
    ultimateBase,
    upperHead,
  }
}

function syntheticDiffEvidence(manifest) {
  const result = structuredClone(manifest)
  for (const [index, layer] of result.layers.entries()) {
    layer.diff = ''
    layer.diff_base_sha =
      index === 0 ? manifest.ultimate_base.sha : layer.base_sha
    layer.diff_head_sha = layer.head_sha
  }
  return result
}

function prepareDiagnosticsReceipt(t) {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'final-stack-diagnostics-')
  )
  const diagnosticsPath = path.join(directory, 'diagnostics.jsonl')
  const previousPath = process.env.OCR_ADAPTER_DIAGNOSTICS_PATH
  process.env.OCR_ADAPTER_DIAGNOSTICS_PATH = diagnosticsPath
  t.after(() => {
    if (previousPath === undefined) {
      delete process.env.OCR_ADAPTER_DIAGNOSTICS_PATH
    } else {
      process.env.OCR_ADAPTER_DIAGNOSTICS_PATH = previousPath
    }
    fs.rmSync(directory, { recursive: true, force: true })
  })
  return diagnosticsPath
}

function readDiagnosticsReceipts(diagnosticsPath) {
  return fs
    .readFileSync(diagnosticsPath, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

test('accepts a trusted clean stack status without requiring a review body', async () => {
  const { github, state } = stackFixture()
  const stackContext = context(14)
  const membership = await resolveStackMembership({
    github,
    context: stackContext,
    pullNumber: 14,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: stackContext,
    membership,
  })
  const evidenceDigest = buildStackCleanReviewEvidenceDigest({
    plan,
    membership,
  })
  const cleanEvidence = buildStackCleanEvidenceMetadata({
    context: stackContext,
    membership,
    plan,
    trustedSha: 'a'.repeat(40),
  })
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'success',
      description: `${STACK_REVIEW_CLEAN_STATUS_PREFIX}${evidenceDigest}`,
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    },
  ]
  state.workflowRun = {
    id: 700,
    path: '.github/workflows/check-ocr-final-review.yml',
    event: 'issue_comment',
    head_branch: 'v3',
    head_sha: stackContext.sha,
    conclusion: 'success',
    repository: { full_name: repository },
  }
  state.checkRuns = [
    {
      name: STACK_CLEAN_EVIDENCE_CHECK_NAME,
      head_sha: plan.headSha,
      status: 'completed',
      conclusion: 'success',
      app: { slug: 'github-actions' },
      details_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
      external_id: '700',
      completed_at: '2026-08-25T00:00:00Z',
      output: {
        text: `<!-- final-ai-stack-clean-evidence/v1 ${encodeMetadata(cleanEvidence)} -->`,
      },
    },
  ]
  assert.deepEqual(
    parseStackCleanEvidence(state.checkRuns[0].output.text),
    cleanEvidence
  )
  assert.equal(
    parseStackCleanEvidence(
      `<!-- final-ai-stack-clean-evidence/v1 ${encodeMetadata({
        ...cleanEvidence,
        reviewed_path_aliases: ['src/tampered.ts'],
      })} -->`
    ),
    null
  )
  github.rest.actions = {
    getWorkflowRun: async () => ({ data: state.workflowRun }),
  }

  const originalCheck = { ...state.checkRuns[0], id: 901 }
  for (const details_url of [
    'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    'https://github.com/uzh-bf/klicker-uzh/runs/901',
  ]) {
    state.checkRuns[0] = { ...originalCheck, details_url }
    assert.deepEqual(
      await getVerifiedStackCleanEvidence({
        github,
        context: stackContext,
        headSha: plan.headSha,
        evidenceDigest,
      }),
      cleanEvidence
    )
  }
  const trustedCheck = state.checkRuns[0]
  for (const change of invalidCleanCheckChanges(901, 700)) {
    state.checkRuns[0] = { ...trustedCheck, ...change }
    assert.equal(
      await getVerifiedStackCleanEvidence({
        github,
        context: stackContext,
        headSha: plan.headSha,
        evidenceDigest,
      }),
      null,
      JSON.stringify(change)
    )
  }
  state.checkRuns[0] = trustedCheck
  const trustedWorkflow = state.workflowRun
  for (const change of [
    { id: 901 },
    { event: 'pull_request_target' },
    { path: '.github/workflows/other.yml' },
    { head_branch: 'other' },
    { head_sha: 'e'.repeat(40) },
    { conclusion: 'failure' },
    { repository: { full_name: 'other/repo' } },
  ]) {
    state.workflowRun = { ...trustedWorkflow, ...change }
    assert.equal(
      await getVerifiedStackCleanEvidence({
        github,
        context: stackContext,
        headSha: plan.headSha,
        evidenceDigest,
      }),
      null,
      JSON.stringify(change)
    )
  }
  state.workflowRun = trustedWorkflow
  const trustedStatus = state.statuses[0]
  state.statuses[0] = { ...trustedStatus, target_url: trustedCheck.details_url }
  assert.equal(
    await getVerifiedStackCleanEvidence({
      github,
      context: stackContext,
      headSha: plan.headSha,
      evidenceDigest,
    }),
    null
  )
  state.statuses[0] = trustedStatus
  for (const change of [
    { workflow_url: trustedCheck.details_url },
    { workflow_run_id: 901 },
    { evidence_digest: 'e'.repeat(64) },
    { policy_digest: 'e'.repeat(64) },
    { background_digest: 'e'.repeat(64) },
    { model: 'zai-org/GLM-5.3' },
  ]) {
    state.checkRuns[0] = {
      ...trustedCheck,
      output: {
        text: `<!-- final-ai-stack-clean-evidence/v1 ${encodeMetadata({ ...cleanEvidence, ...change })} -->`,
      },
    }
    assert.equal(
      await getVerifiedStackCleanEvidence({
        github,
        context: stackContext,
        headSha: plan.headSha,
        evidenceDigest,
      }),
      null,
      JSON.stringify(change)
    )
  }
  state.checkRuns[0] = trustedCheck
  state.statuses[0] = {
    ...trustedStatus,
    description: trustedStatus.description.replace(
      STACK_REVIEW_CLEAN_STATUS_PREFIX,
      'zai-org/GLM-5.3 stack review clean; evidence='
    ),
  }
  assert.equal(
    await getVerifiedStackCleanEvidence({
      github,
      context: stackContext,
      headSha: plan.headSha,
      evidenceDigest,
    }),
    null
  )
  state.statuses[0] = trustedStatus

  assert.deepEqual(
    await getVerifiedStackCleanEvidence({
      github,
      context: stackContext,
      headSha: plan.headSha,
      evidenceDigest,
    }),
    cleanEvidence
  )

  const cleanEvidenceText = state.checkRuns[0].output.text
  const tamperedAliases = [
    ...new Set([...cleanEvidence.reviewed_path_aliases, 'src/tampered.ts']),
  ].sort(compareRepositoryPaths)
  const tampered = {
    ...cleanEvidence,
    reviewed_path_aliases: tamperedAliases,
    reviewed_path_aliases_digest: crypto
      .createHash('sha256')
      .update(JSON.stringify(tamperedAliases))
      .digest('hex'),
  }
  state.checkRuns[0].output.text = `<!-- final-ai-stack-clean-evidence/v1 ${encodeMetadata(tampered)} -->`
  assert.ok(parseStackCleanEvidence(state.checkRuns[0].output.text))
  assert.equal(
    await getVerifiedStackCleanEvidence({
      github,
      context: stackContext,
      headSha: plan.headSha,
      evidenceDigest,
    }),
    null
  )
  state.checkRuns[0].output.text = cleanEvidenceText

  assert.equal(
    await hasCurrentSuccessfulStackReview({
      github,
      context: stackContext,
      plan,
      membership,
    }),
    true
  )
  assert.equal(
    decideStackStatus({
      eligible: true,
      currentHead: plan.headSha,
      reviewedHead: plan.headSha,
      codeOutcome: 'success',
      topologyOutcome: 'success',
      cleanupOutcome: 'success',
      publishOutcome: 'success',
      cleanEvidenceDigest: evidenceDigest,
      cleanReview: 'true',
    }).description,
    `${STACK_REVIEW_CLEAN_STATUS_PREFIX}${evidenceDigest}`
  )
})

test('publishes clean stack evidence as a check without a pull-request comment', async () => {
  const { github, state } = stackFixture()
  const stackContext = context(14)
  const membership = await resolveStackMembership({
    github,
    context: stackContext,
    pullNumber: 14,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: stackContext,
    membership,
  })

  const inputs = {
    github,
    context: stackContext,
    prNumber: 14,
    baseSha: plan.baseSha,
    headSha: plan.headSha,
    stackId: plan.stackId,
    stackOrderDigest: plan.stackOrderDigest,
    stackIdentityDigest: plan.stackIdentityDigest,
    memberNumbers: plan.memberNumbers,
    mode: plan.mode,
    rootHead: plan.rootHead,
    rootReviewId: plan.rootReviewId,
    policyDigest: plan.policyDigest,
    dispositionDigest: plan.dispositionDigest,
    reviewRanges: plan.reviewRanges,
    trustedSha: 'a'.repeat(40),
    codeOutcome: 'success',
    topologyOutcome: 'success',
    cleanupOutcome: 'success',
    publishOutcome: 'success',
    cleanReview: 'true',
  }
  for (const providerUnavailable of [
    'provider_paused',
    'provider_payment_required',
  ]) {
    await finalizeStackReview({ ...inputs, providerUnavailable })
    assert.equal(state.createdCheckRuns.length, 0)
    assert.equal(state.createdStatuses.at(-1).state, 'failure')
    assert.equal(
      state.createdStatuses.at(-1).description.includes(providerUnavailable),
      true
    )
  }
  await finalizeStackReview(inputs)

  assert.equal(state.createdCheckRuns.length, 1)
  assert.equal(state.createdCheckRuns[0].name, STACK_CLEAN_EVIDENCE_CHECK_NAME)
  assert.equal(state.createdCheckRuns[0].head_sha, plan.headSha)
  assert.equal(state.createdStatuses.at(-1).state, 'success')
  assert.equal(
    state.createdStatuses
      .at(-1)
      .description.startsWith(
        `${FINAL_STACK_REVIEW_MODEL} stack review clean; evidence=`
      ),
    true
  )
})

test('rejects legacy stack metadata without immutable path aliases', () => {
  const legacy = `<!-- final-ai-stack-review/v3 ${encodeMetadata({
    schema_version: 'final-ai-stack-review/v3',
  })} -->`
  assert.equal(parseStackReviewMetadata(legacy), null)
})

test('canonicalizes clean stack evidence across unrelated default-base advancement', async () => {
  const { github } = stackFixture()
  const stackContext = context(14)
  const membership = await resolveStackMembership({
    github,
    context: stackContext,
    pullNumber: 14,
  })
  const originalPlan = await buildStackReviewPlan({
    github,
    context: stackContext,
    membership,
  })
  const advancedBase = '9'.repeat(40)
  const advancedMembership = {
    ...membership,
    baseAdvancePreserved: true,
    valid: true,
    members: membership.members.map((member, index) =>
      index === 0
        ? {
            ...member,
            pull: {
              ...member.pull,
              base: { ...member.pull.base, sha: advancedBase },
            },
          }
        : member
    ),
    ranges: membership.ranges.map((range, index) =>
      index === 0
        ? {
            ...range,
            response: {
              ...range.response,
              data: {
                ...range.response.data,
                merge_base_commit: { sha: 'b'.repeat(40) },
                status: 'behind',
              },
            },
          }
        : range
    ),
  }
  const advancedPlan = await buildStackReviewPlan({
    github,
    context: stackContext,
    membership: advancedMembership,
  })

  assert.equal(advancedPlan.baseAdvancePreserved, true)
  assert.equal(
    buildStackCleanReviewEvidenceDigest({
      plan: originalPlan,
      membership,
    }),
    buildStackCleanReviewEvidenceDigest({
      plan: advancedPlan,
      membership: advancedMembership,
    })
  )
})

test('resolves a four-layer native stack and exact ancestry', async () => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, true)
  assert.deepEqual(membership.numbers, [11, 12, 13, 14])
  assert.equal(membership.position, 3)
  assert.equal(membership.top.head.sha, 'f'.repeat(40))
  assert.match(membership.orderDigest, /^[0-9a-f]{64}$/)
})

test('resolves a native stack whose root targets a consolidation branch', async () => {
  const { github, pulls } = stackFixture()
  pulls[11].base.ref = 'v3-ai'
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, true)
  assert.deepEqual(membership.numbers, [11, 12, 13, 14])

  pulls[11].base.ref = 'feature/v3-ai'
  const rejected = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(rejected.valid, false)
  assert.match(rejected.reason, /stack root does not target/)
})

test('accepts a verified two-layer stack as a distinct topology', async () => {
  const { github } = stackFixture()
  github.request = async () => ({
    data: [
      {
        id: 98,
        pull_requests: [
          {
            number: 11,
            state: 'open',
            draft: false,
            head: { sha: 'c'.repeat(40) },
          },
          {
            number: 12,
            state: 'open',
            draft: false,
            head: { sha: 'd'.repeat(40) },
          },
        ],
      },
    ],
  })
  const membership = await resolveStackMembership({
    github,
    context: context(12),
    pullNumber: 12,
  })
  assert.equal(membership.valid, true)
  assert.deepEqual(membership.numbers, [11, 12])
  assert.equal(membership.position, 1)
})

test('accepts flat native stack head SHA records', async () => {
  const { github } = stackFixture()
  const heads = {
    11: 'c'.repeat(40),
    12: 'd'.repeat(40),
    13: 'e'.repeat(40),
    14: 'f'.repeat(40),
  }
  github.request = async () => ({
    data: [
      {
        id: 97,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head_sha: heads[number],
        })),
      },
    ],
  })
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, true)
  assert.equal(membership.topHeadSha, 'f'.repeat(40))
})

test('rejects a native top record whose head differs from the fetched PR', async () => {
  const { github } = stackFixture()
  const heads = {
    11: 'c'.repeat(40),
    12: 'd'.repeat(40),
    13: 'e'.repeat(40),
    14: '0'.repeat(40),
  }
  github.request = async () => ({
    data: [
      {
        id: 95,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head: { sha: heads[number] },
        })),
      },
    ],
  })
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, false)
  assert.match(membership.reason, /stack member 14/)
  assert.equal(membership.topHeadSha, '0'.repeat(40))
})

test('invalidates both top identities when native stack data drifts', async () => {
  const { github, pulls, state } = stackFixture()
  const nativeTopSha = '0'.repeat(40)
  github.request = async () => ({
    data: [
      {
        id: 95,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head: { sha: number === 14 ? nativeTopSha : pulls[number].head.sha },
        })),
      },
    ],
  })
  const eventContext = context(12)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[12]

  await initializeStackReview({ github, context: eventContext })

  assert.deepEqual(
    state.createdStatuses.map(({ sha, state: status }) => ({
      sha,
      state: status,
    })),
    [
      { sha: pulls[14].head.sha, state: 'error' },
      { sha: nativeTopSha, state: 'error' },
    ]
  )
})

test('attempts both top invalidations when either status write fails', async () => {
  for (const failedIdentity of ['native', 'fetched']) {
    const { github, pulls, state } = stackFixture()
    const nativeTopSha = '0'.repeat(40)
    const fetchedTopSha = pulls[14].head.sha
    github.request = async () => ({
      data: [
        {
          id: 95,
          pull_requests: [11, 12, 13, 14].map((number) => ({
            number,
            state: 'open',
            draft: false,
            head: {
              sha: number === 14 ? nativeTopSha : pulls[number].head.sha,
            },
          })),
        },
      ],
    })
    const failedSha = failedIdentity === 'native' ? nativeTopSha : fetchedTopSha
    const successfulSha =
      failedIdentity === 'native' ? fetchedTopSha : nativeTopSha
    const createCommitStatus = github.rest.repos.createCommitStatus
    github.rest.repos.createCommitStatus = async (status) => {
      if (status.sha === failedSha) {
        throw new Error(`${failedIdentity} status is unavailable`)
      }
      return createCommitStatus(status)
    }
    const eventContext = context(12)
    eventContext.eventName = 'pull_request_target'
    eventContext.payload.pull_request = pulls[12]

    await assert.rejects(
      initializeStackReview({ github, context: eventContext }),
      new RegExp(`${failedIdentity} status is unavailable`)
    )
    assert.deepEqual(
      state.createdStatuses.map(({ sha, state: status }) => ({
        sha,
        state: status,
      })),
      [{ sha: successfulSha, state: 'error' }]
    )
  }
})

test('invalidates the fetched top when native top metadata is malformed', async () => {
  const { github, pulls, state } = stackFixture()
  github.request = async () => ({
    data: [
      {
        id: 96,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head: { sha: number === 14 ? 'not-a-sha' : pulls[number].head.sha },
        })),
      },
    ],
  })
  const eventContext = context(12)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[12]

  await initializeStackReview({ github, context: eventContext })

  assert.deepEqual(
    state.createdStatuses.map(({ sha, state: status }) => ({
      sha,
      state: status,
    })),
    [{ sha: pulls[14].head.sha, state: 'error' }]
  )
})

test('rejects a native lower-layer record whose head differs from the fetched PR', async () => {
  const { github } = stackFixture()
  const heads = {
    11: 'c'.repeat(40),
    12: '0'.repeat(40),
    13: 'e'.repeat(40),
    14: 'f'.repeat(40),
  }
  github.request = async () => ({
    data: [
      {
        id: 94,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head: { sha: heads[number] },
        })),
      },
    ],
  })
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, false)
  assert.match(membership.reason, /stack member 12/)
  assert.equal(membership.topHeadSha, 'f'.repeat(40))
})

test('rejects a native stack record with a malformed head SHA', async () => {
  const { github } = stackFixture()
  github.request = async () => ({
    data: [
      {
        id: 96,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head: { sha: number === 14 ? 'not-a-sha' : 'c'.repeat(40) },
        })),
      },
    ],
  })
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, false)
  assert.match(membership.reason, /malformed head SHA/)
  assert.equal(membership.top?.head.sha, 'f'.repeat(40))
})

test('builds a bounded immutable manifest with exact layer owners', async () => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const bundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  assert.equal(bundle.manifest.layers.length, 4)
  assert.deepEqual(
    ['b/file.ts', 'A/file.ts', '_file.ts', 'a/file.ts'].sort(
      compareRepositoryPaths
    ),
    ['A/file.ts', '_file.ts', 'a/file.ts', 'b/file.ts']
  )
  assert.deepEqual(
    bundle.manifest.path_index.find((entry) => entry.filename === 'src/one.ts')
      .layers,
    [1, 3]
  )
  assert.deepEqual(
    bundle.manifest.path_index.find((entry) => entry.filename === 'src/one.ts')
      .line_layers,
    [
      { end_line: 4, layers: [1], start_line: 4 },
      { end_line: 9, layers: [3], start_line: 9 },
    ]
  )
  assert.deepEqual(
    bundle.manifest.path_index.find(
      (entry) => entry.filename === 'src/shift.ts'
    ).line_layers,
    [
      { end_line: 3, layers: [1], start_line: 3 },
      { end_line: 2, layers: [3], start_line: 2 },
    ]
  )
  assert.equal(
    bundle.manifest.path_index.some(
      (entry) => entry.filename === 'src/rename-old.ts'
    ),
    false
  )
  assert.deepEqual(
    bundle.manifest.path_index.find(
      (entry) => entry.filename === 'src/rename-new.ts'
    ),
    {
      additions: 2,
      deletions: 1,
      filename: 'src/rename-new.ts',
      layers: [1, 3],
      line_layers: [],
    }
  )
  assert.deepEqual(
    bundle.manifest.path_index.find(
      (entry) => entry.filename === 'src/context.ts'
    ).line_layers,
    [
      { end_line: 4, layers: [1], start_line: 4 },
      { end_line: 6, layers: [3], start_line: 6 },
    ]
  )
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const report = renderStackReview({
    codeResult: completeOCRResult([codeFinding()]),
    headSha: membership.top.head.sha,
    manifestBundle: bundle,
    policyDigest: plan.policyDigest,
    topologyResult: topologyResult(),
    workflowHeadSha: 'a'.repeat(40),
    trustedPolicySha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
  })
  assert.deepEqual(
    parseStackReviewMetadata(report).findings[0].layer_numbers,
    [1]
  )
  assert.equal(
    parseStackReviewMetadata(report).reviewed_path_aliases.includes(
      'src/rename-old.ts'
    ),
    true
  )
  assert.equal(snapshotMatchesMembership(bundle.manifest, membership), true)
  assert.match(bundle.manifestDigest, /^[0-9a-f]{64}$/)
})

test('rejects a self-consistent replacement for the frozen stack manifest', async () => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const bundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const replacement = {
    ...bundle.manifest,
    path_index: [
      ...bundle.manifest.path_index,
      { filename: 'src/replaced.ts', layers: [1] },
    ],
  }
  const replacementDigest = crypto
    .createHash('sha256')
    .update(JSON.stringify(replacement))
    .digest('hex')
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'stack-review-'))
  const manifestPath = path.join(directory, 'manifest.json')
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      manifest: replacement,
      manifest_digest: replacementDigest,
    })
  )
  assert.throws(
    () => readSnapshotBundle(manifestPath, bundle.manifestDigest),
    /changed after snapshot freeze/
  )
})

test('does not reuse a successful stack report after lower-layer drift', async () => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const metadata = {
    mode: 'full',
    base_sha: plan.baseSha,
    head_sha: plan.headSha,
    stack_id: plan.stackId,
    stack_order_digest: plan.stackOrderDigest,
    stack_identity_digest: plan.stackIdentityDigest,
    policy_digest: plan.policyDigest,
    layer_head_shas: membership.members.map(({ pull }) => pull.head.sha),
    layer_identities: membership.members.map(({ number, pull }) => ({
      base_ref: pull.base.ref,
      base_sha: pull.base.sha,
      head_ref: pull.head.ref,
      head_sha: pull.head.sha,
      pull_request: number,
    })),
    root_head: plan.rootHead,
    root_review_id: '',
    disposition_digest: '',
    disposition_ids: [],
    review_ranges: [],
  }
  assert.equal(stackReviewMetadataMatchesPlan(metadata, plan, membership), true)
  const incrementalPlan = {
    ...plan,
    mode: 'incremental',
    rootHead: 'e'.repeat(40),
    rootReviewId: `fsr-${'1'.repeat(24)}`,
    dispositionDigest: 'a'.repeat(64),
    dispositionIds: ['sfr-1234567890abcdef'],
    reviewRanges: [
      {
        base_sha: 'e'.repeat(40),
        head_sha: 'f'.repeat(40),
        layer_number: 4,
      },
    ],
  }
  assert.equal(
    stackReviewMetadataMatchesPlan(
      {
        ...metadata,
        mode: 'incremental',
        root_head: incrementalPlan.rootHead,
        root_review_id: incrementalPlan.rootReviewId,
        disposition_digest: incrementalPlan.dispositionDigest,
        disposition_ids: incrementalPlan.dispositionIds,
        review_ranges: incrementalPlan.reviewRanges,
      },
      incrementalPlan,
      membership
    ),
    true
  )
  const driftedMembership = {
    ...membership,
    members: membership.members.map((member, index) =>
      index === 0
        ? {
            ...member,
            pull: {
              ...member.pull,
              head: { ...member.pull.head, sha: '9'.repeat(40) },
            },
          }
        : member
    ),
  }
  assert.equal(
    stackReviewMetadataMatchesPlan(metadata, plan, driftedMembership),
    false
  )
})

test('authorizes only the verified top pull request', async () => {
  const { github } = stackFixture()
  const outputs = new Map()
  const core = {
    notice: () => {},
    setOutput: (name, value) => outputs.set(name, value),
  }
  assert.equal(
    await authorizeStackReview({ github, context: context(14), core }),
    true
  )
  assert.equal(outputs.get('stack_id'), '99')
  assert.match(outputs.get('stack_identity_digest'), /^[0-9a-f]{64}$/)
  assert.match(outputs.get('policy_digest'), /^[0-9a-f]{64}$/)
  assert.equal(outputs.get('member_numbers'), '11,12,13,14')
  assert.equal(
    await authorizeStackReview({ github, context: context(12), core }),
    false
  )
})

test('keeps actions read permission for stack revalidation', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '../workflows/check-ocr-final-review.yml'),
    'utf8'
  )
  for (const jobName of [
    'initialize_stack',
    'start_stack',
    'review_stack',
    'finalize_stack',
  ]) {
    const job =
      workflow.match(
        new RegExp(
          `\\n {2}${jobName}:\\n([\\s\\S]*?)(?=\\n {2}[a-z][\\w-]*:\\n|$)`
        )
      )?.[1] ?? ''
    const permissions =
      job.match(/\n {4}permissions:\n([\s\S]*?)(?=\n {4}steps:\n|$)/)?.[1] ?? ''
    assert.match(permissions, / {6}actions: read\n/)
  }
})

test('uses MOAT Flash for topology and individual and cumulative stack review jobs', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '../workflows/check-ocr-final-review.yml'),
    'utf8'
  )

  assert.equal(FINAL_STACK_REVIEW_MODEL, FINAL_REVIEW_MODEL)
  assert.equal(FINAL_STACK_REVIEW_MODEL, 'z-ai/glm-5.3-flash')
  assert.equal(FINAL_STACK_REVIEW_PROFILE, 'moat-flash')
  const stackJobEnv =
    workflow.match(
      /\n {2}review_stack:\n {4}env:\n([\s\S]*?)(?=\n {4}if:)/
    )?.[1] ?? ''
  const topology =
    workflow.match(
      / {6}- name: Run strict topology review\n([\s\S]*?)(?=\n {6}- name:|\n {2}finalize_stack:)/
    )?.[0] ?? ''
  assert.match(stackJobEnv, /OCR_ADAPTER_PROVIDER: moat-flash/)
  assert.doesNotMatch(topology, /OCR_ADAPTER_PROVIDER:/)
  assert.doesNotMatch(workflow, /OCR_ADAPTER_PROVIDER: moat-advisor/)
  assert.match(workflow, /CMD_API_KEY: \$\{\{ secrets\.CMD_API_KEY \}\}/)
  assert.doesNotMatch(workflow, /anthropic\/claude-opus-4\.6/)
  assert.doesNotMatch(workflow, /OCR_LLM_MODEL/)
})

test('retains only the rejected stack publisher inputs for one day', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '../workflows/check-ocr-final-review.yml'),
    'utf8'
  )
  const stageStep = workflow.match(
    / {6}- name: Stage rejected stack publisher inputs\n[\s\S]*?(?=\n {6}- name:)/
  )?.[0]
  const uploadStep = workflow.match(
    / {6}- name: Upload rejected stack publisher inputs\n[\s\S]*?(?=\n {6}- name:|\n {2}finalize_stack:)/
  )?.[0]

  assert.ok(stageStep)
  assert.ok(uploadStep)
  assert.ok(
    workflow.indexOf('Publish consolidated stack review') <
      workflow.indexOf('Stage rejected stack publisher inputs')
  )
  assert.ok(
    workflow.indexOf('Stage rejected stack publisher inputs') <
      workflow.indexOf('Upload rejected stack publisher inputs')
  )
  assert.match(
    stageStep,
    /failure\(\)[\s\S]*steps\.code_review\.outputs\.validation_failure == 'true'[\s\S]*steps\.topology_review\.outcome == 'failure'[\s\S]*steps\.publish\.outcome == 'failure'/
  )
  assert.match(stageStep, /test -f "\$\{code_result\}"/)
  assert.match(stageStep, /cp -- "\$\{code_result\}" "\$\{staging_dir\}\/"/)
  assert.match(
    stageStep,
    /if \[\[ -f "\$\{topology_result\}" \]\]; then[\s\S]*cp -- "\$\{topology_result\}" "\$\{staging_dir\}\/"/
  )
  assert.match(stageStep, /mv -- "\$\{staging_dir\}" "\$\{artifact_dir\}"/)
  assert.match(
    uploadStep,
    /failure\(\)[\s\S]*steps\.code_review\.outputs\.validation_failure == 'true'[\s\S]*steps\.topology_review\.outcome == 'failure'[\s\S]*steps\.publish\.outcome == 'failure'/
  )
  assert.match(
    uploadStep,
    /uses: actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4/
  )
  assert.match(
    uploadStep,
    /name: final-ai-stack-publisher-failure-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/
  )
  assert.match(
    uploadStep,
    /path: \$\{\{ runner\.temp \}\}\/final-ai-stack-publisher-failure/
  )
  assert.match(uploadStep, /if-no-files-found: error/)
  assert.match(uploadStep, /retention-days: 1/)
  assert.doesNotMatch(
    `${stageStep}\n${uploadStep}`,
    /stderr|config|manifest|ranges|\*/i
  )
})

test('checks trusted review code out from the default branch', () => {
  for (const workflowName of [
    'check-ocr-final-review.yml',
    'check-ocr-final-review.yml',
  ]) {
    const workflow = fs.readFileSync(
      path.join(__dirname, `../workflows/${workflowName}`),
      'utf8'
    )
    assert.match(workflow, /trusted_policy:/u)
    assert.doesNotMatch(
      workflow,
      /ref: \$\{\{ github\.(sha|event\.repository\.default_branch) \}\}/u
    )
    assert.match(
      workflow,
      /ref: \$\{\{ needs\.trusted_policy\.outputs\.trusted_sha \}\}/u
    )
    assert.match(
      workflow,
      /ref: \$\{\{ needs\.authorize\.outputs\.trusted_sha \}\}/u
    )
    assert.match(workflow, /git rev-parse HEAD/u)
  }
})

test('anchors every stack review consumer to the frozen manifest digest', () => {
  const workflow = fs.readFileSync(
    path.join(__dirname, '../workflows/check-ocr-final-review.yml'),
    'utf8'
  )
  assert.equal(
    workflow.match(
      /MANIFEST_DIGEST: \$\{\{ needs\.start_stack\.outputs\.manifest_digest \}\}/g
    )?.length,
    3
  )
  assert.match(
    workflow,
    /expectedManifestDigest: process\.env\.MANIFEST_DIGEST/
  )
  assert.match(
    workflow,
    /"\$\{MANIFEST_PATH\}" "\$\{CODE_RESULT_PATH\}" "\$\{TOPOLOGY_RESULT_PATH\}" \\\n\s+"\$\{MANIFEST_DIGEST\}"/
  )
})

test('does not publish stack status for ordinary PRs without stale stack evidence', async () => {
  const { github, pulls, state } = stackFixture()
  github.request = async () => ({ data: [] })
  const eventContext = context(14)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[14]
  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    false
  )
  assert.equal(state.createdStatuses.length, 0)

  state.statuses.push({
    context: 'final-ai-stack-review',
    state: 'success',
    target_url: 'https://github.com/old-review',
  })
  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    true
  )
  assert.equal(state.createdStatuses.at(-1).sha, pulls[14].head.sha)
  assert.equal(state.createdStatuses.at(-1).state, 'error')
})

test('invalidates the former top when stack history contains a removed lower layer', async () => {
  const { github, pulls, state } = stackFixture()
  const currentStack = {
    id: 99,
    open: true,
    pull_requests: [12, 13, 14].map((number) => ({
      number,
      state: 'open',
      draft: false,
      head: { sha: pulls[number].head.sha },
    })),
  }
  const historicalStack = {
    id: 99,
    open: false,
    pull_requests: [11, 12, 13, 14].map((number) => ({
      number,
      state: 'open',
      draft: false,
      head: { sha: pulls[number].head.sha },
    })),
  }
  github.request = async (_route, params) => ({
    data:
      params.pull_request === 11
        ? []
        : params.pull_request == null
          ? [historicalStack]
          : [currentStack],
  })
  const eventContext = context(11)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[11]
  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    true
  )
  assert.equal(state.createdStatuses.at(-1).sha, pulls[14].head.sha)
  assert.equal(state.createdStatuses.at(-1).state, 'error')
})

test('retains the former top when bounded stack history is capped', async () => {
  const { github, pulls, state } = stackFixture()
  const historicalStack = {
    id: 99,
    open: false,
    pull_requests: [11, 12, 13, 14].map((number) => ({
      number,
      state: 'open',
      draft: false,
      head: { sha: pulls[number].head.sha },
    })),
  }
  const history = [
    historicalStack,
    ...Array.from({ length: 999 }, (_, index) => ({
      id: `history-${index}`,
      open: false,
      pull_requests: [
        {
          number: 1_000 + index,
          state: 'closed',
          draft: false,
          head: { sha: '0'.repeat(40) },
        },
      ],
    })),
  ]
  github.request = async (_route, params) => {
    if (params.pull_request != null) return { data: [] }
    const page = params.page ?? 1
    return {
      data: history.slice((page - 1) * 100, page * 100),
    }
  }
  const eventContext = context(11)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[11]

  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    true
  )
  assert.equal(state.createdStatuses.at(-1).sha, pulls[14].head.sha)
  assert.equal(state.createdStatuses.at(-1).state, 'error')
})

test('does not invalidate an unrelated head when bounded stack history has no match', async () => {
  const { github, pulls, state } = stackFixture()
  const history = Array.from({ length: 1_000 }, (_, index) => ({
    id: `history-${index}`,
    open: false,
    pull_requests: [
      {
        number: 1_000 + index,
        state: 'closed',
        draft: false,
        head: { sha: '0'.repeat(40) },
      },
    ],
  }))
  github.request = async () => ({ data: history.slice(0, 100) })
  const eventContext = context(11)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[11]

  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    false
  )
  assert.equal(state.createdStatuses.length, 0)
})

test('preserves comment-free clean evidence across unrelated default-base advancement', async () => {
  const { files, github, pulls, responses, state } = stackFixture()
  const originalContext = context(14)
  const originalMembership = await resolveStackMembership({
    github,
    context: originalContext,
    pullNumber: 14,
  })
  const originalPlan = await buildStackReviewPlan({
    github,
    context: originalContext,
    membership: originalMembership,
  })
  const cleanEvidence = buildStackCleanEvidenceMetadata({
    context: originalContext,
    membership: originalMembership,
    plan: originalPlan,
    trustedSha: 'a'.repeat(40),
  })
  const evidenceDigest = cleanEvidence.evidence_digest
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'success',
      description: `${STACK_REVIEW_CLEAN_STATUS_PREFIX}${evidenceDigest}`,
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    },
  ]
  state.workflowRun = {
    id: 700,
    path: '.github/workflows/check-ocr-final-review.yml',
    event: 'issue_comment',
    head_branch: 'v3',
    head_sha: originalContext.sha,
    conclusion: 'success',
    repository: { full_name: repository },
  }
  state.checkRuns = [
    {
      name: STACK_CLEAN_EVIDENCE_CHECK_NAME,
      head_sha: originalPlan.headSha,
      status: 'completed',
      conclusion: 'success',
      app: { slug: 'github-actions' },
      details_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
      external_id: '700',
      completed_at: '2026-08-25T00:00:00Z',
      output: {
        text: `<!-- final-ai-stack-clean-evidence/v1 ${encodeMetadata(cleanEvidence)} -->`,
      },
    },
  ]
  github.rest.actions = {
    getWorkflowRun: async () => ({ data: state.workflowRun }),
  }

  const advancedBase = '9'.repeat(40)
  pulls[11].base.sha = advancedBase
  responses.set('b'.repeat(40), advancedBase)
  files.set('b'.repeat(40), [
    { filename: 'docs/base.md', additions: 1, deletions: 0 },
  ])
  files.set(advancedBase, [])
  const eventContext = context(11)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[11]

  assert.equal(
    await initializeStackReview({
      github,
      context: eventContext,
    }),
    false
  )
  assert.equal(state.createdStatuses.length, 0)
})

test('preserves stack evidence across base advancement of a consolidation root', async () => {
  const { files, github, pulls, responses, state } = stackFixture()
  pulls[11].base.ref = 'v3-ai'
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, true)
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  state.reviews = [
    {
      body: renderStackReview({
        codeResult: completeOCRResult([codeFinding()]),
        headSha: pulls[14].head.sha,
        manifestBundle,
        topologyResult: topologyResult(),
        policyDigest: plan.policyDigest,
        workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
        workflowHeadSha: 'a'.repeat(40),
        trustedPolicySha: 'a'.repeat(40),
        workflowSha: 'a'.repeat(40),
        workflowRunId: 700,
      }),
      commit_id: pulls[14].head.sha,
      state: 'COMMENTED',
      submitted_at: '2026-08-25T00:00:00Z',
      user: { login: 'github-actions[bot]' },
    },
  ]
  state.comments = []
  state.workflowRun = {
    id: 700,
    path: '.github/workflows/check-ocr-final-review.yml',
    event: 'issue_comment',
    head_branch: 'v3',
    head_sha: 'a'.repeat(40),
    conclusion: 'success',
    repository: { full_name: repository },
  }
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'success',
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    },
  ]
  github.rest.actions = {
    getWorkflowRun: async () => ({ data: state.workflowRun }),
  }
  github.paginate = async (endpoint, params) =>
    endpoint === github.rest.repos.listCommitStatusesForRef
      ? (await endpoint(params)).data
      : endpoint === github.rest.pulls.listReviews
        ? state.reviews
        : state.comments

  const advancedBase = '9'.repeat(40)
  pulls[11].base.sha = advancedBase
  responses.set('b'.repeat(40), advancedBase)
  files.set('b'.repeat(40), [
    { filename: 'docs/base.md', additions: 1, deletions: 0 },
  ])
  files.set(advancedBase, [])
  const eventContext = context(11)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[11]

  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    false
  )
  assert.equal(state.createdStatuses.length, 0)

  const reviewContext = context(14)
  reviewContext.payload.comment.user = { login: 'reviewer' }
  const notices = []
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => notices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.equal(
    notices.at(-1),
    'Stack review already succeeded for the current top head'
  )

  pulls[11].base.ref = 'feature/v3-ai'
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => notices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.match(notices.at(-1), /stack root does not target/)
})

test('preserves current stack evidence across unrelated default-base advancement', async () => {
  const { files, github, pulls, responses, state } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const rootReport = renderStackReview({
    codeResult: completeOCRResult([codeFinding()]),
    headSha: pulls[14].head.sha,
    manifestBundle,
    topologyResult: topologyResult(),
    policyDigest: plan.policyDigest,
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    trustedPolicySha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
  })
  state.reviews = [
    {
      body: rootReport,
      commit_id: pulls[14].head.sha,
      state: 'COMMENTED',
      submitted_at: '2026-08-25T00:00:00Z',
      user: { login: 'github-actions[bot]' },
    },
  ]
  state.comments = []
  state.workflowRun = {
    id: 700,
    path: '.github/workflows/check-ocr-final-review.yml',
    event: 'issue_comment',
    head_branch: 'v3',
    head_sha: 'a'.repeat(40),
    conclusion: 'success',
    repository: { full_name: repository },
  }
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'success',
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    },
  ]
  github.rest.actions = {
    getWorkflowRun: async () => ({ data: state.workflowRun }),
  }
  github.paginate = async (endpoint, params) =>
    endpoint === github.rest.repos.listCommitStatusesForRef
      ? (await endpoint(params)).data
      : endpoint === github.rest.pulls.listReviews
        ? state.reviews
        : state.comments

  const advancedBase = '9'.repeat(40)
  pulls[11].base.sha = advancedBase
  responses.set('b'.repeat(40), advancedBase)
  files.set('b'.repeat(40), [
    { filename: 'docs/base.md', additions: 1, deletions: 0 },
  ])
  files.set(advancedBase, [])
  const eventContext = context(11)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[11]

  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    false
  )
  assert.equal(state.createdStatuses.length, 0)

  const reviewContext = context(14)
  reviewContext.payload.comment.user = { login: 'reviewer' }
  const baseAdvanceNotices = []
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => baseAdvanceNotices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.equal(
    baseAdvanceNotices.at(-1),
    'Stack review already succeeded for the current top head'
  )

  files.set('b'.repeat(40), [
    { filename: 'src/one.ts', additions: 1, deletions: 0 },
  ])
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => baseAdvanceNotices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.match(baseAdvanceNotices.at(-1), /strict descendant range/)

  files.set('b'.repeat(40), [
    { filename: '.github/workflows/changed.yml', additions: 1, deletions: 0 },
  ])
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => baseAdvanceNotices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.match(baseAdvanceNotices.at(-1), /strict descendant range/)

  files.set('b'.repeat(40), [
    {
      filename: 'src/base-rename.ts',
      previous_filename: 'src/old-repair.ts',
      additions: 1,
      deletions: 1,
    },
  ])
  files.set('e'.repeat(40), [
    {
      filename: 'src/new-repair.ts',
      previous_filename: 'src/old-repair.ts',
      additions: 1,
      deletions: 1,
    },
  ])
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => baseAdvanceNotices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.match(baseAdvanceNotices.at(-1), /strict descendant range/)

  files.set('b'.repeat(40), [
    { filename: 'docs/base.md', additions: 1, deletions: 0 },
  ])

  state.comments = [
    {
      body: `<!-- final-ai-disposition/v1 ${JSON.stringify({
        schema_version: 'final-ai-disposition/v1',
        review_id: parseStackReviewMetadata(rootReport).review_id,
        root_head: pulls[14].head.sha,
        workflow_run_id: 700,
        entries: [
          {
            finding_id: parseStackReviewMetadata(rootReport).finding_ids[0],
            state: 'fixed',
            reference: 'commit:8'.padEnd(46, '0'),
            paths: ['src/one.ts', 'src/new-repair.ts'],
          },
        ],
      })} -->`,
      user: { login: 'reviewer' },
    },
  ]
  const repairedHead = '8'.repeat(40)
  pulls[14].head.sha = repairedHead
  github.request = async () => ({
    data: [
      {
        id: 99,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: pulls[number].state,
          draft: pulls[number].draft,
          head: { sha: pulls[number].head.sha },
        })),
      },
    ],
  })
  responses.set('e'.repeat(40), repairedHead)
  responses.set('f'.repeat(40), repairedHead)
  files.set('f'.repeat(40), [
    {
      filename: 'src/new-repair.ts',
      additions: 1,
      deletions: 1,
      patch: '@@ -4,1 +4,1 @@\n-old line\n+new line',
    },
  ])

  files.set('b'.repeat(40), [
    { filename: 'src/new-repair.ts', additions: 1, deletions: 0 },
  ])
  files.set('e'.repeat(40), [
    { filename: 'src/new-repair.ts', additions: 1, deletions: 0 },
  ])
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => baseAdvanceNotices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.match(baseAdvanceNotices.at(-1), /strict descendant range/)

  files.set('b'.repeat(40), [
    {
      filename: 'src/base-only.ts',
      previous_filename: 'src/rename-old.ts',
      additions: 1,
      deletions: 1,
    },
  ])
  files.set('d'.repeat(40), [
    { filename: 'src/current-layer-three.ts', additions: 1, deletions: 0 },
  ])
  files.set('e'.repeat(40), [
    { filename: 'src/three.ts', additions: 1, deletions: 0 },
  ])
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: (message) => baseAdvanceNotices.push(message),
        setOutput: () => {},
      },
    }),
    false
  )
  assert.match(baseAdvanceNotices.at(-1), /strict descendant range/)

  files.set('b'.repeat(40), [
    { filename: 'docs/base.md', additions: 1, deletions: 0 },
  ])
  files.set('e'.repeat(40), [
    { filename: 'src/three.ts', additions: 1, deletions: 0 },
  ])

  const repairOutputs = new Map()
  assert.equal(
    await authorizeStackReview({
      github,
      context: reviewContext,
      core: {
        notice: () => {},
        setOutput: (name, value) => repairOutputs.set(name, value),
      },
    }),
    true
  )
  assert.equal(repairOutputs.get('mode'), 'incremental')
})

test('invalidates the top status when a lower layer changes', async () => {
  const { github, pulls, state } = stackFixture()
  state.statuses.push({
    context: 'final-ai-stack-review',
    state: 'success',
    target_url: 'https://github.com/old-review',
  })
  const eventContext = context(12)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = {
    ...pulls[12],
    head: { ...pulls[12].head, sha: '0'.repeat(40) },
  }
  await initializeStackReview({ github, context: eventContext })
  assert.equal(state.createdStatuses.at(-1).sha, pulls[14].head.sha)
  assert.equal(state.createdStatuses.at(-1).state, 'pending')
  assert.equal(state.createdStatuses.at(-1).context, 'final-ai-stack-review')
})

test('supersedes the top status when the top member cannot be fetched', async () => {
  const { github, pulls, state } = stackFixture()
  const originalGet = github.rest.pulls.get
  github.rest.pulls.get = async ({ pull_number }) => {
    if (pull_number === 14) throw new Error('top member unavailable')
    return { data: pulls[pull_number] }
  }
  const eventContext = context(12)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[12]
  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    true
  )
  assert.equal(state.createdStatuses.at(-1).sha, pulls[14].head.sha)
  assert.equal(state.createdStatuses.at(-1).state, 'error')
  assert.equal(state.createdStatuses.at(-1).context, 'final-ai-stack-review')
  github.rest.pulls.get = originalGet
})

test('supersedes the top status when a lower member cannot be fetched', async () => {
  const { github, pulls, state } = stackFixture()
  const originalGet = github.rest.pulls.get
  github.rest.pulls.get = async ({ pull_number }) => {
    if (pull_number === 13) throw new Error('lower member unavailable')
    return { data: pulls[pull_number] }
  }
  const eventContext = context(12)
  eventContext.eventName = 'pull_request_target'
  eventContext.payload.pull_request = pulls[12]
  assert.equal(
    await initializeStackReview({ github, context: eventContext }),
    true
  )
  assert.equal(state.createdStatuses.at(-1).sha, pulls[14].head.sha)
  assert.equal(state.createdStatuses.at(-1).state, 'error')
  assert.equal(state.createdStatuses.at(-1).context, 'final-ai-stack-review')
  github.rest.pulls.get = originalGet
})

test('rejects a forked member and a one-layer stack', async () => {
  const { github, pulls } = stackFixture()
  const originalGet = github.rest.pulls.get
  github.rest.pulls.get = async ({ pull_number }) => ({
    data:
      pull_number === 13
        ? {
            ...pulls[pull_number],
            head: {
              ...pulls[pull_number].head,
              repo: { full_name: 'attacker/example' },
            },
          }
        : pulls[pull_number],
  })
  const forked = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(forked.valid, false)

  github.rest.pulls.get = originalGet
  github.request = async () => ({
    data: [
      { id: 100, pull_requests: [{ number: 14, state: 'open', draft: false }] },
    ],
  })
  const oneLayer = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(oneLayer.valid, false)
})

test('reviews a verified stack with a draft layer from the top PR', async () => {
  const { github, pulls } = stackFixture()
  pulls[13].draft = true
  const response = await github.request()
  response.data[0].pull_requests.find((layer) => layer.number === 13).draft =
    true
  github.request = async () => response
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, true, membership.reason)
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  assert.equal(plan.eligible, true)
})

test('fails closed on a member with missing identity fields', async () => {
  const { github, pulls } = stackFixture()
  const originalGet = github.rest.pulls.get
  github.rest.pulls.get = async ({ pull_number }) => ({
    data:
      pull_number === 13
        ? { ...pulls[pull_number], base: undefined }
        : pulls[pull_number],
  })
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, false)
  assert.equal(membership.identityDigest, '')
  assert.ok(membership.reason)
  github.rest.pulls.get = originalGet
})

test('fails closed on a null or mismatched member response', async () => {
  const { github, pulls } = stackFixture()
  const originalGet = github.rest.pulls.get
  github.rest.pulls.get = async ({ pull_number }) => ({
    data:
      pull_number === 13
        ? undefined
        : pull_number === 14
          ? { ...pulls[pull_number], number: 999 }
          : pulls[pull_number],
  })
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, false)
  assert.equal(membership.top, undefined)
  assert.match(membership.reason, /returned no PR data/)
  github.rest.pulls.get = originalGet
})

test('fails closed when a comparison reaches the GitHub file-list cap', async () => {
  const { files, github } = stackFixture()
  files.set(
    'b'.repeat(40),
    Array.from({ length: 300 }, (_, index) => ({
      filename: `src/file-${index}.ts`,
      additions: 1,
      deletions: 0,
    }))
  )
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, false)
  assert.match(membership.reason, /complete bounded file list/)
})

test('fails closed when native stack discovery reaches the page cap', async () => {
  const { github } = stackFixture()
  github.request = async () => ({
    data: Array.from({ length: 100 }, () => ({
      id: 'stack-duplicate-page',
      pull_requests: [{ number: 14, state: 'open', draft: false }],
    })),
  })
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  assert.equal(membership.valid, false)
  assert.match(membership.reason, /capped list/)
})

test('starts a review only when the stack snapshot remains identical', async () => {
  const { github, state } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'stack-review-'))
  const manifestPath = path.join(directory, 'manifest.json')
  const outputs = new Map()
  const initialPlan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const started = await startStackReview({
    github,
    context: context(),
    prNumber: 14,
    baseSha: membership.members[0].pull.base.sha,
    headSha: membership.top.head.sha,
    stackId: membership.id,
    stackOrderDigest: membership.orderDigest,
    stackIdentityDigest: membership.identityDigest,
    memberNumbers: membership.numbers,
    policyDigest: initialPlan.policyDigest,
    manifestPath,
    core: { setOutput: (name, value) => outputs.set(name, value) },
  })
  assert.equal(started, true)
  assert.equal(fs.existsSync(manifestPath), true)
  assert.match(outputs.get('manifest_digest'), /^[0-9a-f]{64}$/)
  assert.equal(state.createdStatuses.at(-1).state, 'pending')
})

test('does not overwrite a newer status when stack start revalidation fails', async () => {
  const { github, state } = stackFixture()
  github.request = async () => {
    throw new Error('native stack unavailable')
  }
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'pending',
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/701',
    },
  ]

  await startStackReview({
    github,
    context: context(),
    prNumber: 14,
    headSha: 'f'.repeat(40),
  })
  assert.equal(state.createdStatuses.length, 0)

  await startStackReview({
    github,
    context: context(),
    prNumber: 14,
    headSha: 'f'.repeat(40),
    statusLockHeld: true,
  })
  assert.equal(state.createdStatuses.at(-1).state, 'error')
})

test('attests a bounded repaired top layer from a trusted stack disposition', async () => {
  const { files, github, pulls, responses, state } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const initialPlan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const rootReport = renderStackReview({
    codeResult: completeOCRResult([codeFinding()]),
    headSha: 'f'.repeat(40),
    manifestBundle,
    topologyResult: topologyResult(),
    policyDigest: initialPlan.policyDigest,
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    trustedPolicySha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
  })
  const rootMetadata = parseStackReviewMetadata(rootReport)
  assert.ok(
    rootMetadata,
    rootReport.match(/<!-- final-ai-stack-review\/v2 ([^\n]+) -->/)?.[1]
  )
  const incrementalReport = renderStackReview({
    codeResult: combineOCRResults(
      [completeOCRResult([{ ...codeFinding(), path: 'src/three.ts' }])],
      [4]
    ),
    headSha: 'f'.repeat(40),
    manifestBundle,
    mode: 'incremental',
    rootHead: 'e'.repeat(40),
    rootReviewId: rootMetadata.review_id,
    dispositionIds: rootMetadata.finding_ids,
    dispositionDigest: 'a'.repeat(64),
    reviewRanges: [
      {
        base_sha: 'e'.repeat(40),
        head_sha: 'f'.repeat(40),
        layer_number: 4,
        files: [
          {
            filename: 'src/three.ts',
            changed_line_ranges: [{ start_line: 4, end_line: 4 }],
          },
        ],
      },
    ],
    policyDigest: initialPlan.policyDigest,
    topologyResult: topologyResult(),
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    trustedPolicySha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
  })
  assert.match(
    incrementalReport,
    /Reviewed verified stack 99 from `eeeeeeeeeeee` to `ffffffffffff`\./
  )
  assert.match(incrementalReport, /Bounded cumulative code attestation/)
  const nextHead = '9'.repeat(40)
  pulls[14].head.sha = nextHead
  responses.set('e'.repeat(40), nextHead)
  responses.set('f'.repeat(40), nextHead)
  files.set('e'.repeat(40), [
    {
      filename: 'src/one.ts',
      additions: 2,
      deletions: 1,
      patch: '@@ -3,1 +4,1 @@\n-old line\n+new line',
    },
  ])
  files.set('f'.repeat(40), [
    {
      filename: 'src/one.ts',
      additions: 2,
      deletions: 1,
      patch: '@@ -3,1 +4,1 @@\n-old line\n+new line',
    },
  ])
  github.request = async () => ({
    data: [
      {
        id: 99,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head: { sha: number === 14 ? nextHead : pulls[number].head.sha },
        })),
      },
    ],
  })
  state.reviews = [
    {
      id: 701,
      body: rootReport,
      commit_id: 'f'.repeat(40),
      state: 'COMMENTED',
      submitted_at: '2026-08-25T00:00:00Z',
      user: { login: 'github-actions[bot]' },
    },
  ]
  const secondReviewMetadata = {
    ...rootMetadata,
    head_sha: nextHead,
    layer_head_shas: rootMetadata.layer_head_shas.map((sha, index) =>
      index === 3 ? nextHead : sha
    ),
    layer_identities: rootMetadata.layer_identities.map((identity, index) =>
      index === 3 ? { ...identity, head_sha: nextHead } : identity
    ),
    mode: 'incremental',
    review_id: `fsr-${'1'.repeat(24)}`,
    root_head: 'f'.repeat(40),
    root_review_id: rootMetadata.review_id,
    disposition_digest: 'a'.repeat(64),
    disposition_ids: rootMetadata.finding_ids,
    review_ranges: [
      {
        base_sha: 'e'.repeat(40),
        head_sha: nextHead,
        layer_number: 4,
        files: [
          {
            filename: 'src/one.ts',
            changed_line_ranges: [{ start_line: 4, end_line: 4 }],
          },
        ],
      },
    ],
  }
  state.reviews.push({
    id: 702,
    body: `<!-- ${STACK_REVIEW_SCHEMA} ${encodeMetadata(secondReviewMetadata)} -->`,
    commit_id: nextHead,
    state: 'COMMENTED',
    submitted_at: '2026-08-25T02:00:00Z',
    user: { login: 'github-actions[bot]' },
  })
  github.paginate = async (endpoint, params) =>
    endpoint === github.rest.repos.listCommitStatusesForRef
      ? (await endpoint(params)).data
      : endpoint === github.rest.pulls.listReviews
        ? state.reviews
        : state.comments
  state.comments = [
    {
      body: `<!-- final-ai-disposition/v1 ${JSON.stringify({
        schema_version: 'final-ai-disposition/v1',
        review_id: rootMetadata.review_id,
        root_head: 'f'.repeat(40),
        workflow_run_id: 700,
        entries: [
          {
            finding_id: rootMetadata.finding_ids[0],
            state: 'fixed',
            reference: 'commit:9'.padEnd(46, '0'),
            paths: ['src/one.ts'],
          },
        ],
      })} -->`,
      created_at: '2026-08-25T01:00:00Z',
      user: { login: 'reviewer' },
    },
  ]
  state.workflowRun = {
    id: 700,
    path: '.github/workflows/check-ocr-final-review.yml',
    event: 'issue_comment',
    head_branch: 'v3',
    head_sha: 'a'.repeat(40),
    conclusion: 'success',
    repository: { full_name: repository },
  }
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'success',
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    },
  ]
  github.rest.actions = {
    getWorkflowRun: async () => ({ data: state.workflowRun }),
  }

  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership: await resolveStackMembership({
      github,
      context: context(),
      pullNumber: 14,
    }),
  })
  assert.equal(plan.mode, 'incremental')
  assert.equal(plan.rootHead, 'f'.repeat(40))
  assert.equal(plan.rootReviewId, rootMetadata.review_id)
  assert.match(plan.dispositionDigest, /^[0-9a-f]{64}$/)
  assert.match(plan.policyDigest, /^[0-9a-f]{64}$/)
  assert.match(plan.background, /incremental attestation/)

  state.comments = state.comments.map((comment) => ({
    ...comment,
    body: comment.body.replace('"state":"fixed"', '"state":"rejected"'),
  }))
  const deferredPlan = await buildStackReviewPlan({
    github,
    context: context(),
    membership: await resolveStackMembership({
      github,
      context: context(),
      pullNumber: 14,
    }),
  })
  assert.equal(deferredPlan.mode, 'incremental')

  state.policyFiles[
    '.github/open-code-review/final-stack-topology-rules.json'
  ] = 'changed trusted topology policy'
  const changedPolicyPlan = await buildStackReviewPlan({
    github,
    context: context(),
    membership: await resolveStackMembership({
      github,
      context: context(),
      pullNumber: 14,
    }),
  })
  assert.equal(changedPolicyPlan.mode, 'full')
  delete state.policyFiles[
    '.github/open-code-review/final-stack-topology-rules.json'
  ]

  pulls[14].head.ref = 'rs/layer-4-renamed'
  const driftPlan = await buildStackReviewPlan({
    github,
    context: context(),
    membership: await resolveStackMembership({
      github,
      context: context(),
      pullNumber: 14,
    }),
  })
  assert.equal(driftPlan.mode, 'full')
})

test('attests bounded repairs across changed lower stack layers', async () => {
  const { files, github, pulls, responses, state } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const initialPlan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const rootReport = renderStackReview({
    codeResult: completeOCRResult([codeFinding()]),
    headSha: 'f'.repeat(40),
    manifestBundle,
    topologyResult: topologyResult(),
    policyDigest: initialPlan.policyDigest,
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    trustedPolicySha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
  })
  const rootMetadata = parseStackReviewMetadata(rootReport)
  assert.ok(rootMetadata)

  const currentHeads = [
    'a'.repeat(40),
    '1'.repeat(40),
    '2'.repeat(40),
    '3'.repeat(40),
  ]
  const currentBases = ['b'.repeat(40), ...currentHeads.slice(0, -1)]
  currentHeads.forEach((head, index) => {
    pulls[11 + index].head.sha = head
    pulls[11 + index].base.sha = currentBases[index]
    responses.set(currentBases[index], head)
    files.set(currentBases[index], [
      {
        filename: 'src/one.ts',
        additions: 1,
        deletions: 1,
        patch: '@@ -3,1 +4,1 @@\n-old line\n+new line',
      },
    ])
    responses.set(rootMetadata.layer_head_shas[index], head)
    files.set(rootMetadata.layer_head_shas[index], [
      {
        filename: 'src/one.ts',
        additions: 1,
        deletions: 1,
        patch: '@@ -3,1 +4,1 @@\n-old line\n+new line',
      },
    ])
  })
  github.request = async () => ({
    data: [
      {
        id: 99,
        pull_requests: [11, 12, 13, 14].map((number) => ({
          number,
          state: 'open',
          draft: false,
          head: { sha: pulls[number].head.sha },
        })),
      },
    ],
  })
  state.reviews = [
    {
      id: 701,
      body: rootReport,
      commit_id: 'f'.repeat(40),
      state: 'COMMENTED',
      submitted_at: '2026-08-25T00:00:00Z',
      user: { login: 'github-actions[bot]' },
    },
  ]
  state.comments = [
    {
      body: `<!-- final-ai-disposition/v1 ${JSON.stringify({
        schema_version: 'final-ai-disposition/v1',
        review_id: rootMetadata.review_id,
        root_head: 'f'.repeat(40),
        workflow_run_id: 700,
        entries: [
          {
            finding_id: rootMetadata.finding_ids[0],
            state: 'fixed',
            reference: 'commit:9'.padEnd(46, '0'),
            paths: ['src/one.ts'],
          },
        ],
      })} -->`,
      created_at: '2026-08-25T01:00:00Z',
      user: { login: 'reviewer' },
    },
  ]
  github.paginate = async (endpoint, params) =>
    endpoint === github.rest.repos.listCommitStatusesForRef
      ? (await endpoint(params)).data
      : endpoint === github.rest.pulls.listReviews
        ? state.reviews
        : state.comments
  state.workflowRun = {
    id: 700,
    path: '.github/workflows/check-ocr-final-review.yml',
    event: 'issue_comment',
    head_branch: 'v3',
    head_sha: 'a'.repeat(40),
    conclusion: 'success',
    repository: { full_name: repository },
  }
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'success',
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    },
  ]
  github.rest.actions = {
    getWorkflowRun: async () => ({ data: state.workflowRun }),
  }

  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership: await resolveStackMembership({
      github,
      context: context(),
      pullNumber: 14,
    }),
  })
  assert.equal(plan.mode, 'incremental')
  assert.deepEqual(
    plan.reviewRanges.map(({ layer_number }) => layer_number),
    [1, 2, 3, 4]
  )
  assert.match(plan.background, /layer 1 .*layer 4/)
})

test('combines complete OCR results for per-layer attestation ranges', () => {
  const first = completeOCRResult([codeFinding()])
  const second = completeOCRResult([])
  const combined = combineOCRResults([first, second], [1, 3])
  assert.equal(combined.status, 'complete')
  assert.equal(combined.summary.comments, 1)
  assert.equal(combined.summary.files_reviewed, 6)
  assert.equal(combined.summary.total_tokens, 200)
  assert.deepEqual(combined.comments[0].stack_layer_numbers, [1])
  assert.deepEqual(combined.warnings, [])
  assert.throws(
    () =>
      combineOCRResults(
        [{ ...completeOCRResult([]), finish_reason: 'length' }],
        [1]
      ),
    /incomplete finish reason/
  )
})

test('rejects forged combined schemas as raw range inputs', () => {
  const forgedCombined = {
    schema_version: 'final-ai-stack-combined-ocr/v1',
    comments: [],
    finish_reason: 'stop',
    llm: { model: FINAL_STACK_REVIEW_MODEL },
    manifest: {
      schema_version: 'ocr.run-manifest/v1',
      terminal_state: 'complete',
    },
    status: 'complete',
    summary: {
      comments: 0,
      coverage: 'complete',
      elapsed: 'forged',
      files_reviewed: 1,
      input_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
    },
    warnings: [],
  }

  assert.throws(
    () => combineOCRResults([forgedCombined], [1]),
    /safe session ID/
  )

  const generated = combineOCRResults([completeOCRResult()], [1])
  assert.equal(generated.schema_version, 'final-ai-stack-combined-ocr/v1')
  assert.equal(generated.summary.coverage, 'complete')
  assert.equal(generated.comments.length, 0)
})

test('combines a strictly resumed OCR layer with ordinary stack ranges', () => {
  const parentId = '11111111-1111-4111-8111-111111111111'
  const resumedId = '22222222-2222-4222-8222-222222222222'
  const completed = {
    item_id: 'a'.repeat(64),
    path: 'src/one.ts',
    fingerprint: 'a'.repeat(64),
  }
  const failed = {
    item_id: 'b'.repeat(64),
    path: 'src/two.ts',
    fingerprint: 'b'.repeat(64),
    classification: 'timeout',
  }
  const identity = {
    repository: { identity_sha256: 'c'.repeat(64) },
    input: {
      mode: 'range',
      resolved_base: 'd'.repeat(40),
      resolved_head: 'e'.repeat(40),
      source_artifact_sha256: 'f'.repeat(64),
    },
    execution: {
      provider: 'openrouter',
      model: FINAL_STACK_REVIEW_MODEL,
      rule_config_sha256: '1'.repeat(64),
    },
  }
  const parent = {
    status: 'partial',
    llm: { provider: 'openrouter', model: FINAL_STACK_REVIEW_MODEL },
    summary: {
      files_reviewed: 2,
      comments: 0,
      total_tokens: 60,
      input_tokens: 45,
      output_tokens: 15,
      elapsed: '30m0s',
    },
    comments: [],
    warnings: [],
    session_id: parentId,
    manifest: {
      schema_version: 'ocr.run-manifest/v1',
      run_id: parentId,
      operation: 'review',
      terminal_state: 'partial',
      ...identity,
      coverage: {
        selected: [completed, failed],
        completed: [completed],
        reused: [],
        failed: [failed],
        waived: [],
      },
      elapsed_ms: 1_800_000,
    },
  }
  const resumed = {
    status: 'complete',
    llm: { ...parent.llm },
    summary: {
      files_reviewed: 2,
      comments: 0,
      total_tokens: 40,
      input_tokens: 30,
      output_tokens: 10,
      elapsed: '4m0s',
    },
    comments: [],
    warnings: [],
    session_id: resumedId,
    resume: { resumed_from: parentId, reused_files: 1, rerun_files: 1 },
    manifest: {
      schema_version: 'ocr.run-manifest/v1',
      run_id: resumedId,
      parent_run_id: parentId,
      operation: 'review',
      terminal_state: 'complete',
      ...identity,
      coverage: {
        selected: [completed, failed],
        completed: [failed],
        reused: [completed],
        failed: [],
        waived: [],
      },
      elapsed_ms: 240_000,
    },
  }

  const merged = mergeOCRResumeResults(parent, resumed, 750_000)
  const combined = combineOCRResults([completeOCRResult([]), merged], [1, 2])
  assert.equal(combined.status, 'complete')
  assert.equal(combined.summary.files_reviewed, 5)
  assert.equal(combined.summary.total_tokens, 200)
  assert.deepEqual(combined.warnings, [])
})

test('publishes incremental code findings with their exact owning repair layer', async () => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const report = renderStackReview({
    codeResult: combineOCRResults([completeOCRResult([codeFinding()])], [1]),
    headSha: membership.top.head.sha,
    manifestBundle,
    mode: 'incremental',
    rootHead: membership.members[0].pull.base.sha,
    rootReviewId: `fsr-${'1'.repeat(24)}`,
    dispositionIds: ['fr-1234567890abcdef'],
    dispositionDigest: 'a'.repeat(64),
    reviewRanges: [
      {
        base_sha: membership.members[0].pull.base.sha,
        head_sha: membership.members[0].pull.head.sha,
        layer_number: 1,
        files: [
          {
            filename: 'src/one.ts',
            changed_line_ranges: [{ start_line: 4, end_line: 4 }],
          },
        ],
      },
    ],
    topologyResult: topologyResult(),
    policyDigest: plan.policyDigest,
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    trustedPolicySha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
  })
  const metadata = parseStackReviewMetadata(report)
  assert.deepEqual(metadata.findings[0].layer_numbers, [1])

  assert.throws(
    () =>
      renderStackReview({
        codeResult: combineOCRResults(
          [completeOCRResult([codeFinding()])],
          [3]
        ),
        headSha: membership.top.head.sha,
        manifestBundle,
        mode: 'incremental',
        rootHead: membership.members[0].pull.base.sha,
        rootReviewId: `fsr-${'1'.repeat(24)}`,
        reviewRanges: [
          {
            base_sha: membership.members[0].pull.base.sha,
            head_sha: membership.members[0].pull.head.sha,
            layer_number: 1,
            files: [
              {
                filename: 'src/one.ts',
                changed_line_ranges: [{ start_line: 4, end_line: 4 }],
              },
            ],
          },
        ],
        topologyResult: topologyResult(),
        policyDigest: plan.policyDigest,
        workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
        workflowHeadSha: 'a'.repeat(40),
        trustedPolicySha: 'a'.repeat(40),
        workflowSha: 'a'.repeat(40),
        workflowRunId: 700,
      }),
    /invalid layer provenance/
  )
})

test('rejects a successful finish after lower-layer identity drift', async () => {
  const { github, pulls, responses, state } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const initialPlan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  await finalizeStackReview({
    github,
    context: context(),
    prNumber: 14,
    baseSha: membership.members[0].pull.base.sha,
    headSha: membership.top.head.sha,
    stackId: membership.id,
    stackOrderDigest: membership.orderDigest,
    stackIdentityDigest: membership.identityDigest,
    memberNumbers: membership.numbers,
    mode: initialPlan.mode,
    rootHead: initialPlan.rootHead,
    rootReviewId: initialPlan.rootReviewId,
    policyDigest: initialPlan.policyDigest,
    dispositionDigest: initialPlan.dispositionDigest,
    codeOutcome: 'success',
    topologyOutcome: 'success',
    cleanupOutcome: 'success',
    publishOutcome: 'success',
  })
  assert.equal(state.createdStatuses.at(-1).state, 'success')

  pulls[13].head.sha = 'a'.repeat(40)
  pulls[14].base.sha = 'a'.repeat(40)
  pulls[14].head.sha = '9'.repeat(40)
  responses.set('d'.repeat(40), 'a'.repeat(40))
  responses.set('a'.repeat(40), 'f'.repeat(40))
  await finalizeStackReview({
    github,
    context: context(),
    prNumber: 14,
    baseSha: membership.members[0].pull.base.sha,
    headSha: membership.top.head.sha,
    stackId: membership.id,
    stackOrderDigest: membership.orderDigest,
    stackIdentityDigest: membership.identityDigest,
    memberNumbers: membership.numbers,
    mode: initialPlan.mode,
    rootHead: initialPlan.rootHead,
    rootReviewId: initialPlan.rootReviewId,
    policyDigest: initialPlan.policyDigest,
    dispositionDigest: initialPlan.dispositionDigest,
    codeOutcome: 'success',
    topologyOutcome: 'success',
    cleanupOutcome: 'success',
    publishOutcome: 'success',
  })
  assert.equal(state.createdStatuses.at(-1).sha, membership.top.head.sha)
  assert.equal(state.createdStatuses.at(-1).state, 'error')
})

test('does not overwrite a newer invalidation status during finalization', async () => {
  const { github, state } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'pending',
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/701',
    },
  ]

  await finalizeStackReview({
    github,
    context: context(),
    prNumber: 14,
    baseSha: membership.members[0].pull.base.sha,
    headSha: membership.top.head.sha,
    stackId: membership.id,
    stackOrderDigest: membership.orderDigest,
    stackIdentityDigest: membership.identityDigest,
    memberNumbers: membership.numbers,
    mode: plan.mode,
    rootHead: plan.rootHead,
    rootReviewId: plan.rootReviewId,
    policyDigest: plan.policyDigest,
    dispositionDigest: plan.dispositionDigest,
    codeOutcome: 'success',
    topologyOutcome: 'success',
    cleanupOutcome: 'success',
    publishOutcome: 'success',
  })

  assert.equal(state.createdStatuses.length, 0)
})

test('does not overwrite a newer status after stack revalidation failure', async () => {
  const { github, state } = stackFixture()
  github.request = async () => {
    throw new Error('native stack unavailable')
  }
  state.statuses = [
    {
      context: 'final-ai-stack-review',
      state: 'pending',
      target_url: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/701',
    },
  ]

  await finalizeStackReview({
    github,
    context: context(),
    prNumber: 14,
    baseSha: 'b'.repeat(40),
    headSha: 'f'.repeat(40),
  })

  assert.equal(state.createdStatuses.length, 0)
})

async function stackReportFixture() {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  return {
    headSha: membership.top.head.sha,
    manifestBundle,
    policyDigest: plan.policyDigest,
    topologyResult: topologyResult(),
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    trustedPolicySha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
  }
}

test('stack code and topology render the same finding IDs after repairing a source delimiter', async () => {
  const common = await stackReportFixture()
  const raw = codeFinding('`const marker = "`"`')
  const canonical = codeFinding('``const marker = "`"``')
  const combined = combineOCRResults([completeOCRResult([raw])], [1])
  assert.equal(combined.comments[0].content, canonical.content)
  assert.deepEqual(combined.comments[0].stack_layer_numbers, [1])

  for (const topology of [false, true]) {
    const render = (finding) =>
      renderStackReview({
        ...common,
        codeResult: completeOCRResult(topology ? [] : [finding]),
        topologyResult: topologyResult(
          topology ? [{ ...finding, layer_numbers: [1] }] : []
        ),
      })
    const report = render(raw)
    assert.ok(report.includes(canonical.content))
    assert.equal(report, render(canonical))
    assert.equal(parseStackReviewMetadata(report).findings.length, 1)
    assert.throws(() => render(codeFinding('`one` `two`')), /motivating line/)
  }
})

test('rejects duplicate code and topology finding IDs before publication', async () => {
  const common = await stackReportFixture()

  assert.throws(
    () =>
      renderStackReview({
        ...common,
        codeResult: completeOCRResult([codeFinding(), codeFinding()]),
      }),
    /duplicate finding IDs/
  )

  const topologyFinding = {
    category: 'bug',
    content:
      'Confidence: 90/100\nAutofix: manual\nMotivating line: `stack contract`\nThe stack topology can fail after merge.',
    end_line: 4,
    layer_numbers: [1],
    path: 'src/one.ts',
    severity: 'high',
    start_line: 4,
  }
  assert.throws(
    () =>
      renderStackReview({
        ...common,
        codeResult: completeOCRResult(),
        topologyResult: topologyResult([topologyFinding, topologyFinding]),
      }),
    /duplicate finding IDs/
  )
})

test('suppresses topology findings that restate an overlapping code finding', async () => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const duplicateContent =
    'Confidence: 90/100\nAutofix: manual\nMotivating line: ``return `value` + suffix``\nThe topology pass repeated the same failure on the same changed line.'
  const finding = codeFinding('``return `value` + suffix``')
  const report = renderStackReview({
    codeResult: completeOCRResult([finding]),
    headSha: membership.top.head.sha,
    manifestBundle,
    topologyResult: topologyResult([
      {
        category: 'bug',
        content: duplicateContent,
        end_line: 4,
        layer_numbers: [1],
        path: 'src/one.ts',
        severity: 'high',
        start_line: 4,
      },
    ]),
    policyDigest: plan.policyDigest,
    trustedPolicySha: 'a'.repeat(40),
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    workflowRunId: 700,
  })

  assert.match(report, /The cumulative change can fail after merge\./)
  assert.ok(report.includes(finding.content))
  assert.ok(!report.includes(duplicateContent))
  const metadata = parseStackReviewMetadata(report)
  assert.equal(metadata.findings.length, 1)
  assert.equal(metadata.findings[0].kind, 'code')
  assert.equal(metadata.topology_pass.comments, 0)
  assert.equal(metadata.topology_pass.generated_comments, 1)
})

test('renders consolidated code and topology findings with one stack marker', async () => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: context(),
    membership,
  })
  const report = renderStackReview({
    codeResult: completeOCRResult([codeFinding()]),
    headSha: 'f'.repeat(40),
    manifestBundle,
    topologyResult: topologyResult(
      [
        {
          path: 'src/one.ts',
          layer_numbers: [1, 3],
          start_line: 1,
          end_line: 1,
          category: 'architecture',
          severity: 'medium',
          content:
            'Confidence: 90/100\nAutofix: manual\nMotivating line: `shared boundary`\nThe shared file changes in non-adjacent layers without a compatible boundary.',
        },
      ].map((finding) => ({ ...finding, category: 'maintainability' }))
    ),
    policyDigest: plan.policyDigest,
    trustedPolicySha: 'c'.repeat(40),
    workflowUrl: 'https://github.com/uzh-bf/klicker-uzh/actions/runs/700',
    workflowHeadSha: 'a'.repeat(40),
    workflowSha: 'c'.repeat(40),
    workflowRunId: 700,
  })
  assert.match(report, new RegExp(STACK_REVIEW_SCHEMA.replace('/', '\\/')))
  assert.match(
    report,
    /Reviewed verified stack 99 from `bbbbbbbbbbbb` to `ffffffffffff`\./
  )
  assert.match(report, /Cumulative code review/)
  assert.match(report, /Cross-layer topology review/)
  assert.match(report, /src\/one\.ts/)
  const metadata = parseStackReviewMetadata(report)
  assert.equal(metadata.trusted_policy_sha, 'c'.repeat(40))
  assert.equal(metadata.workflow_head_sha, 'a'.repeat(40))
  assert.equal(
    (report.match(new RegExp(`<!-- ${STACK_REVIEW_SCHEMA}`, 'g')) ?? []).length,
    1
  )
})

test('skips the stack pull-request comment when code and topology have no findings', async () => {
  const { github } = stackFixture()
  const reviewContext = context()
  const membership = await resolveStackMembership({
    github,
    context: reviewContext,
    pullNumber: 14,
  })
  const plan = await buildStackReviewPlan({
    github,
    context: reviewContext,
    membership,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: reviewContext,
    membership,
  })
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'stack-review-'))
  const manifestPath = path.join(directory, 'manifest.json')
  const resultPath = path.join(directory, 'code-result.json')
  const topologyResultPath = path.join(directory, 'topology-result.json')
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      manifest: manifestBundle.manifest,
      manifest_digest: manifestBundle.manifestDigest,
    })
  )
  fs.writeFileSync(resultPath, JSON.stringify(completeOCRResult()))
  fs.writeFileSync(topologyResultPath, JSON.stringify(topologyResult()))
  const createdReviews = []
  github.rest.pulls.createReview = async (review) => {
    createdReviews.push(review)
    return { data: { html_url: 'https://github.com/stack-review' } }
  }

  const result = await publishStackReview({
    github,
    context: reviewContext,
    prNumber: 14,
    baseSha: plan.baseSha,
    headSha: plan.headSha,
    stackId: plan.stackId,
    stackOrderDigest: plan.stackOrderDigest,
    stackIdentityDigest: plan.stackIdentityDigest,
    memberNumbers: plan.memberNumbers,
    mode: plan.mode,
    rootHead: plan.rootHead,
    rootReviewId: plan.rootReviewId,
    policyDigest: plan.policyDigest,
    dispositionDigest: plan.dispositionDigest,
    reviewRanges: plan.reviewRanges,
    trustedSha: 'a'.repeat(40),
    workflowSha: 'a'.repeat(40),
    expectedManifestDigest: manifestBundle.manifestDigest,
    manifestPath,
    resultPath,
    topologyResultPath,
  })

  assert.equal(result, null)
  assert.equal(createdReviews.length, 0)
})

test('sends frozen layer source from the merge base in full and incremental review', async (t) => {
  for (const emptyUpper of [false, true]) {
    const fixture = makeGitStackFixture(t, { emptyUpper })
    const manifestBundle = await buildStackSnapshot({
      github: fixture.github,
      context: fixture.gitContext,
      membership: fixture.membership,
    })
    const requests = []
    const fetchImpl = async (_url, options) => {
      requests.push(JSON.parse(options.body))
      return new Response(
        JSON.stringify({
          model: FINAL_STACK_REVIEW_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  summary: { coverage: 'complete', comments: 0 },
                  comments: [],
                }),
              },
            },
          ],
          usage: { total_tokens: 50, prompt_tokens: 35, completion_tokens: 15 },
        })
      )
    }
    const ranges = [
      {
        layer_number: 2,
        base_sha: fixture.rootHead,
        head_sha: fixture.upperHead,
        files: [],
      },
    ]
    fs.writeFileSync(
      path.join(fixture.repositoryPath, 'upper.txt'),
      'UNCOMMITTED_SENTINEL'
    )
    for (const mode of ['full', 'incremental']) {
      await callTopologyModel({
        apiKey: 'dummy-token',
        repositoryPath: fixture.repositoryPath,
        codeResult:
          mode === 'full'
            ? completeOCRResult()
            : combineOCRResults([completeOCRResult()], [2]),
        manifestBundle,
        fetchImpl,
        mode,
        reviewRanges: mode === 'full' ? [] : ranges,
        rulesText: 'test rules',
      })
    }
    for (const [index, request] of requests.entries()) {
      const evidence = JSON.parse(
        request.messages[1].content.slice(
          request.messages[1].content.lastIndexOf(
            'Stack manifest and code coverage: '
          ) + 'Stack manifest and code coverage: '.length
        )
      )
      assert.deepEqual(evidence.evidence_scope, {
        mode: index === 0 ? 'full' : 'incremental',
        review_ranges: index === 0 ? [] : ranges,
      })
      const [root, upper] = evidence.manifest.layers
      assert.equal(root.diff_base_sha, fixture.ultimateBase)
      assert.equal(root.base_sha, fixture.rootBase)
      assert.equal(root.diff_head_sha, fixture.rootHead)
      assert.doesNotMatch(root.diff, /base-advance\.txt/)
      assert.match(root.diff, /rename from old-name\.txt/)
      assert.match(root.diff, /deleted file mode/)
      assert.match(root.diff, /old mode 100644/)
      assert.match(root.diff, /Binary files a\/source and b\/source differ/)
      assert.doesNotMatch(upper.diff, /UNCOMMITTED_SENTINEL/)
      if (emptyUpper) assert.equal(upper.diff, '')
      else assert.match(upper.diff, /upper layer/)
    }
    assert.equal(
      Object.hasOwn(manifestBundle.manifest.layers[0], 'diff'),
      false
    )
  }
})

test('rejects unavailable, mismatched, binary and oversized evidence before dispatch', async (t) => {
  for (const kind of [
    'tree',
    'missing',
    'binary',
    'git-size',
    'request-size',
  ]) {
    await t.test(kind, async (t) => {
      const fixture = makeGitStackFixture(t, {
        binary: kind === 'binary',
        large:
          kind === 'git-size'
            ? 1_100_000
            : kind === 'request-size'
              ? 550_000
              : 0,
      })
      const bundle = await buildStackSnapshot({
        github: fixture.github,
        context: fixture.gitContext,
        membership: fixture.membership,
      })
      if (kind === 'tree') bundle.manifest.root_base.tree_sha = '0'.repeat(40)
      if (kind === 'missing')
        bundle.manifest.layers[0].head_sha = '9'.repeat(40)
      let calls = 0
      await assert.rejects(
        callTopologyModel({
          apiKey: 'dummy-token',
          repositoryPath: fixture.repositoryPath,
          codeResult: completeOCRResult(),
          manifestBundle: bundle,
          fetchImpl: async () => {
            calls += 1
            throw new Error('must not dispatch')
          },
        }),
        /tree identity|Git evidence|binary source|bounded payload limit/
      )
      assert.equal(calls, 0)
    })
  }
})

test('sends strict max-reasoning topology requests and rejects invalid owners', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const codeResult = completeOCRResult([codeFinding()])
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  let request
  let fetchCalls = 0
  const response = await callTopologyModel({
    apiKey: 'dummy-token',
    readDiffEvidence: syntheticDiffEvidence,
    codeResult,
    manifestBundle,
    rulesText: 'test rules',
    fetchImpl: async (_url, options) => {
      assert.equal(
        _url,
        'https://api.commandcode.ai/inference/v1/chat/completions'
      )
      assert.equal(options.redirect, 'error')
      fetchCalls += 1
      request = JSON.parse(options.body)
      return new Response(
        JSON.stringify({
          model: FINAL_STACK_REVIEW_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  summary: { coverage: 'complete', comments: 0 },
                  comments: [],
                }),
              },
            },
          ],
          usage: { total_tokens: 50, prompt_tokens: 35, completion_tokens: 15 },
        })
      )
    },
  })
  assert.equal(response.status, 'complete')
  assert.equal(Object.hasOwn(request, 'provider'), false)
  assert.equal(request.reasoning_effort, 'max')
  assert.equal(request.max_tokens, 65536)
  assert.equal(request.response_format.json_schema.strict, true)
  assert.equal(
    Object.hasOwn(
      request.response_format.json_schema.schema.properties.comments.items
        .properties.layer_numbers,
      'uniqueItems'
    ),
    false
  )
  assert.equal(request.messages[0].content.includes('dummy-token'), false)
  assert.doesNotMatch(request.messages[1].content, /patch_hunks|operations/)
  assert.match(
    request.messages[1].content,
    /The cumulative change can fail after merge\./
  )
  assert.match(request.messages[1].content, /"start_line":4/)
  const finding = {
    path: 'src/one.ts',
    layer_numbers: [1, 3],
    start_line: 1,
    end_line: 1,
    category: 'bug',
    severity: 'high',
    content:
      'Confidence: 90/100\nAutofix: manual\nMotivating line: `stack contract`\nSynthetic cross-layer contract failure.',
  }
  assert.equal(
    validateTopologyResult(topologyResult([finding]), manifestBundle.manifest)
      .comments.length,
    1
  )
  assert.equal(
    validateTopologyResult(
      topologyResult([
        {
          ...finding,
          severity: 'critical',
          content:
            'Confidence: 50/100\nAutofix: manual\nMotivating line: `stack contract`\nCritical threshold is accepted.',
        },
      ]),
      manifestBundle.manifest
    ).comments.length,
    1
  )
  assert.throws(
    () =>
      validateTopologyResult(
        topologyResult([
          { ...finding, content: 'Missing the required evidence prefix.' },
        ]),
        manifestBundle.manifest
      ),
    /invalid confidence score/
  )
  assert.throws(
    () =>
      validateTopologyResult(
        topologyResult([
          {
            ...finding,
            content: finding.content.replace('90/100', '74/100'),
          },
        ]),
        manifestBundle.manifest
      ),
    /invalid confidence score/
  )
  assert.throws(
    () =>
      validateTopologyResult(
        topologyResult([
          {
            ...finding,
            content: finding.content.replace('90/100', '101/100'),
          },
        ]),
        manifestBundle.manifest
      ),
    /invalid confidence score/
  )
  const incrementalRanges = [
    {
      base_sha: 'b'.repeat(40),
      files: [
        {
          changed_line_ranges: [{ end_line: 1, start_line: 1 }],
          filename: 'src/one.ts',
        },
      ],
      head_sha: 'c'.repeat(40),
      layer_number: 1,
    },
  ]
  assert.equal(
    validateTopologyResult(
      topologyResult([finding]),
      manifestBundle.manifest,
      'incremental',
      incrementalRanges
    ).comments.length,
    1
  )
  assert.throws(
    () =>
      validateTopologyResult(
        topologyResult([{ ...finding, start_line: 2, end_line: 2 }]),
        manifestBundle.manifest,
        'incremental',
        incrementalRanges
      ),
    /invalid/
  )
  assert.throws(
    () =>
      validateTopologyResult(
        topologyResult([{ ...finding, layer_numbers: [1, 3, 1] }]),
        manifestBundle.manifest
      ),
    /invalid/
  )
  assert.throws(
    () =>
      validateTopologyResult(
        topologyResult([
          {
            path: 'src/not-in-stack.ts',
            layer_numbers: [1],
            start_line: 1,
            end_line: 1,
            category: 'bug',
            severity: 'high',
            content:
              'Confidence: 90/100\nAutofix: manual\nMotivating line: `stack contract`\nInvalid owner',
          },
        ]),
        manifestBundle.manifest
      ),
    /invalid/
  )
  assert.throws(
    () =>
      validateTopologyResult(
        { ...topologyResult(), summary: { coverage: 'partial', comments: 0 } },
        manifestBundle.manifest
      ),
    /incomplete/
  )
  assert.throws(
    () =>
      validateTopologyResult(
        {
          ...topologyResult(),
          usage: { total_tokens: 99, prompt_tokens: 35, completion_tokens: 15 },
        },
        manifestBundle.manifest
      ),
    /usage/
  )

  assert.equal(fetchCalls, 1)
  const receipts = readDiagnosticsReceipts(diagnosticsPath)
  assert.equal(receipts.length, 1)
  assert.equal(JSON.stringify(receipts[0]).includes('dummy-token'), false)
  assert.deepEqual(receipts[0], {
    schema_version: 1,
    stage: 'topology',
    provider: FINAL_STACK_REVIEW_PROFILE,
    model: FINAL_STACK_REVIEW_MODEL,
    requests: 1,
    upstream_attempts: 1,
    responses: 1,
    missing_usage: 0,
    prompt_tokens: 35,
    completion_tokens: 15,
    cached_prompt_tokens: 0,
    uncached_prompt_tokens: 0,
    cache_usage_responses: 0,
    missing_cache_usage: 1,
    invalid_cache_usage: 0,
    unfinished_requests: 0,
    provider_availability: { status: 'available', reason: null },
  })
})

test('continues topology review through the advisor and returns aggregate Flash usage', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  const requests = []
  const consultations = []
  let fetchCalls = 0
  const result = await callTopologyModel({
    advisor: {
      consult: async (toolCall) => {
        consultations.push(toolCall)
        return advisorContent(
          'The boundary is consistent with the supplied excerpts.'
        )
      },
      tool: advisorTool(),
    },
    apiKey: 'dummy-token',
    codeResult: completeOCRResult([codeFinding()]),
    fetchImpl: async (_url, options) => {
      requests.push(JSON.parse(options.body))
      fetchCalls += 1
      if (fetchCalls === 1) {
        return new Response(
          JSON.stringify({
            model: FINAL_STACK_REVIEW_MODEL,
            choices: [
              {
                finish_reason: 'tool_calls',
                message: {
                  content: '',
                  reasoning_content: 'synthetic native reasoning',
                  role: 'assistant',
                  tool_calls: [
                    {
                      id: 'call_topology_1',
                      type: 'function',
                      function: {
                        name: 'ask_review_advisor',
                        arguments: JSON.stringify({
                          context: [
                            {
                              end_line: 1,
                              path: 'src/one.ts',
                              start_line: 1,
                            },
                          ],
                          question:
                            'Does the stack boundary preserve its contract?',
                        }),
                      },
                    },
                  ],
                },
              },
            ],
            usage: {
              total_tokens: 100,
              prompt_tokens: 60,
              completion_tokens: 40,
            },
          })
        )
      }
      return new Response(
        JSON.stringify({
          model: FINAL_STACK_REVIEW_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  comments: [],
                  summary: { comments: 0, coverage: 'complete' },
                }),
              },
            },
          ],
          usage: {
            total_tokens: 80,
            prompt_tokens: 50,
            completion_tokens: 30,
          },
        })
      )
    },
    manifestBundle,
    readDiffEvidence: syntheticDiffEvidence,
    rulesText: 'test rules',
  })

  assert.deepEqual(result.usage, {
    completion_tokens: 70,
    prompt_tokens: 110,
    total_tokens: 180,
  })
  assert.equal(fetchCalls, 2)
  assert.equal(consultations.length, 1)
  assert.equal(consultations[0].id, 'call_topology_1')
  assert.equal(requests[0].model, FINAL_STACK_REVIEW_MODEL)
  assert.equal(requests[0].tools[0].function.name, 'ask_review_advisor')
  assert.equal(requests[0].max_tokens, 65_536)
  assert.equal(requests[1].max_tokens, 65_496)
  assert.equal(Object.hasOwn(requests[1], 'provider'), false)
  const assistant = requests[1].messages.find(
    (message) => message.role === 'assistant'
  )
  const toolResult = requests[1].messages.find(
    (message) => message.role === 'tool'
  )
  assert.equal(assistant.reasoning_content, 'synthetic native reasoning')
  assert.equal(assistant.tool_calls[0].id, 'call_topology_1')
  assert.equal(toolResult.tool_call_id, 'call_topology_1')
  assert.deepEqual(readDiagnosticsReceipts(diagnosticsPath), [
    {
      schema_version: 1,
      stage: 'topology',
      provider: FINAL_STACK_REVIEW_PROFILE,
      model: FINAL_STACK_REVIEW_MODEL,
      provider_availability: { reason: null, status: 'available' },
      requests: 2,
      upstream_attempts: 2,
      responses: 2,
      missing_usage: 0,
      prompt_tokens: 110,
      completion_tokens: 70,
      cached_prompt_tokens: 0,
      uncached_prompt_tokens: 0,
      cache_usage_responses: 0,
      missing_cache_usage: 2,
      invalid_cache_usage: 0,
      unfinished_requests: 0,
    },
  ])
})

test('rejects malformed, duplicate and disallowed topology tool calls', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  const cases = [
    [
      [
        {
          id: 'call_one',
          type: 'function',
          function: { name: 'ask_review_advisor', arguments: '{}' },
        },
        {
          id: 'call_two',
          type: 'function',
          function: { name: 'ask_review_advisor', arguments: '{}' },
        },
      ],
      /invalid advisor tool call/,
    ],
    [
      [
        {
          id: 'call_one',
          type: 'function',
          function: { name: 'read_review_context', arguments: '{}' },
        },
      ],
      /invalid advisor tool call/,
    ],
    [
      [
        {
          id: 'call_one',
          type: 'function',
          function: { name: 'ask_review_advisor', arguments: '{not json' },
        },
      ],
      /invalid advisor tool arguments/,
    ],
    [
      [
        {
          id: 'x'.repeat(129),
          type: 'function',
          function: { name: 'ask_review_advisor', arguments: '{}' },
        },
      ],
      /invalid advisor tool call/,
    ],
  ]
  let consultations = 0
  for (const [toolCalls, pattern] of cases) {
    await assert.rejects(
      callTopologyModel({
        advisor: {
          consult: async () => {
            consultations += 1
            return advisorContent()
          },
          tool: advisorTool(),
        },
        apiKey: 'dummy-token',
        codeResult: completeOCRResult(),
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              model: FINAL_STACK_REVIEW_MODEL,
              choices: [
                {
                  finish_reason: 'tool_calls',
                  message: {
                    content: '',
                    role: 'assistant',
                    tool_calls: toolCalls,
                  },
                },
              ],
              usage: {
                total_tokens: 10,
                prompt_tokens: 7,
                completion_tokens: 3,
              },
            })
          ),
        manifestBundle,
        readDiffEvidence: syntheticDiffEvidence,
        rulesText: 'test rules',
      }),
      pattern
    )
  }
  assert.equal(consultations, 0)
  assert.equal(readDiagnosticsReceipts(diagnosticsPath).length, cases.length)

  let turn = 0
  await assert.rejects(
    callTopologyModel({
      advisor: {
        consult: async () => advisorContent(),
        tool: advisorTool(),
      },
      apiKey: 'dummy-token',
      codeResult: completeOCRResult(),
      fetchImpl: async () => {
        turn += 1
        return new Response(
          JSON.stringify({
            model: FINAL_STACK_REVIEW_MODEL,
            choices: [
              {
                finish_reason: 'tool_calls',
                message: {
                  content: '',
                  role: 'assistant',
                  tool_calls: [
                    {
                      id: 'call_duplicate',
                      type: 'function',
                      function: {
                        name: 'ask_review_advisor',
                        arguments: JSON.stringify({
                          context: [],
                          question: 'Synthetic question',
                        }),
                      },
                    },
                  ],
                },
              },
            ],
            usage: {
              total_tokens: 10,
              prompt_tokens: 7,
              completion_tokens: 3,
            },
          })
        )
      },
      manifestBundle,
      readDiffEvidence: syntheticDiffEvidence,
      rulesText: 'test rules',
    }),
    /reused an advisor tool-call ID/
  )
  assert.equal(turn, 2)
})

test('applies the topology deadline while the focused advisor is pending', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let consulted = false
  const pending = callTopologyModel({
    advisor: {
      consult: () => {
        consulted = true
        return new Promise(() => {})
      },
      tool: advisorTool(),
    },
    apiKey: 'dummy-token',
    codeResult: completeOCRResult(),
    fetchImpl: async () => topologyToolCallResponse('call_pending'),
    manifestBundle,
    readDiffEvidence: syntheticDiffEvidence,
    rulesText: 'test rules',
  })
  await new Promise(setImmediate)
  assert.equal(consulted, true)
  t.mock.timers.tick(600_000)
  await assert.rejects(pending, /Topology review deadline exceeded/)
  assert.equal(readDiagnosticsReceipts(diagnosticsPath).length, 1)
})

test('fails closed on missing topology usage and enforces the turn and token bounds', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  await assert.rejects(
    callTopologyModel({
      apiKey: 'dummy-token',
      codeResult: completeOCRResult(),
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            model: FINAL_STACK_REVIEW_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify({
                    comments: [],
                    summary: { comments: 0, coverage: 'complete' },
                  }),
                },
              },
            ],
          })
        ),
      manifestBundle,
      readDiffEvidence: syntheticDiffEvidence,
      rulesText: 'test rules',
    }),
    /incomplete usage counters/
  )
  const missingUsage = readDiagnosticsReceipts(diagnosticsPath)
  assert.equal(missingUsage.length, 1)
  assert.equal(missingUsage[0].missing_usage, 1)

  let advisorCalls = 0
  await assert.rejects(
    callTopologyModel({
      advisor: {
        consult: async () => {
          advisorCalls += 1
          return advisorContent()
        },
        tool: advisorTool(),
      },
      apiKey: 'dummy-token',
      codeResult: completeOCRResult(),
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            model: FINAL_STACK_REVIEW_MODEL,
            choices: [
              {
                finish_reason: 'tool_calls',
                message: {
                  content: '',
                  role: 'assistant',
                  tool_calls: [
                    {
                      id: 'call_exhausted',
                      type: 'function',
                      function: {
                        name: 'ask_review_advisor',
                        arguments: JSON.stringify({
                          context: [],
                          question: 'Synthetic question',
                        }),
                      },
                    },
                  ],
                },
              },
            ],
            usage: {
              total_tokens: 65_537,
              prompt_tokens: 1,
              completion_tokens: 65_536,
            },
          })
        ),
      manifestBundle,
      readDiffEvidence: syntheticDiffEvidence,
      rulesText: 'test rules',
    }),
    /exhausted its completion token limit/
  )
  assert.equal(advisorCalls, 1)
})

test('topology continues past bounded advisor errors and honors the remaining shared allowance', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const rejected = [
    'invalid_advisor_allowance',
    'diagnostics_unavailable',
    'invalid_tool_call',
    'docs_unavailable',
    'unknown_advisor_error',
    'UNTRUSTED_ERROR',
  ]
  for (const error of [...RECOVERABLE_ADVISOR_ERRORS, ...rejected, null]) {
    await t.test(error ?? 'already exhausted', async (t) => {
      prepareDiagnosticsReceipt(t)
      const requests = []
      let consultations = 0
      const pending = callTopologyModel({
        advisor: {
          consult: async () => {
            consultations += 1
            return { isError: true, content: [{ type: 'text', text: error }] }
          },
          remainingAttempts: () =>
            error === null || consultations > 0 ? 0 : 1,
          tool: advisorTool(),
        },
        apiKey: 'dummy-token',
        codeResult: completeOCRResult(),
        fetchImpl: async (_url, options) => {
          const request = JSON.parse(options.body)
          requests.push(request)
          if (requests.length === 1 && error !== null)
            return topologyToolCallResponse('error_call')
          return new Response(
            JSON.stringify({
              model: FINAL_STACK_REVIEW_MODEL,
              choices: [
                {
                  finish_reason: 'stop',
                  message: {
                    content: JSON.stringify({
                      comments: [],
                      summary: { comments: 0, coverage: 'complete' },
                    }),
                  },
                },
              ],
              usage: {
                total_tokens: 10,
                prompt_tokens: 7,
                completion_tokens: 3,
              },
            })
          )
        },
        manifestBundle,
        readDiffEvidence: syntheticDiffEvidence,
        rulesText: 'test rules',
      })
      if (rejected.includes(error)) {
        await assert.rejects(pending, /invalid advice/)
        assert.equal(requests.length, 1)
        return
      }
      const result = await pending
      assert.equal(result.status, 'complete')
      assert.equal(result.summary.coverage, 'complete')
      assert.equal(consultations, error === null ? 0 : 1)
      assert.equal(Object.hasOwn(requests.at(-1), 'tools'), false)
      if (error !== null) {
        const toolResult = requests[1].messages.find(
          (message) => message.role === 'tool'
        )
        assert.equal(toolResult.content, error)
        assert.equal(toolResult.tool_call_id, 'error_call')
        assert.equal(result.usage.total_tokens, 20)
      }
    })
  }
})

test('forces a tool-free ninth topology turn and aggregates all Flash turns', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  const requests = []
  let consultations = 0
  const result = await callTopologyModel({
    advisor: {
      consult: async () => {
        consultations += 1
        return advisorContent()
      },
      tool: advisorTool(),
    },
    apiKey: 'dummy-token',
    codeResult: completeOCRResult(),
    fetchImpl: async (_url, options) => {
      requests.push(JSON.parse(options.body))
      if (requests.length < 9) {
        return topologyToolCallResponse(`call_turn_${requests.length}`)
      }
      return new Response(
        JSON.stringify({
          model: FINAL_STACK_REVIEW_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  comments: [],
                  summary: { comments: 0, coverage: 'complete' },
                }),
              },
            },
          ],
          usage: { total_tokens: 10, prompt_tokens: 7, completion_tokens: 3 },
        })
      )
    },
    manifestBundle,
    readDiffEvidence: syntheticDiffEvidence,
    rulesText: 'test rules',
  })

  assert.equal(requests.length, 9)
  assert.equal(consultations, 8)
  assert.equal(Object.hasOwn(requests[8], 'tools'), false)
  assert.equal(Object.hasOwn(requests[8], 'tool_choice'), false)
  assert.equal(requests[8].max_tokens, 65_512)
  assert.deepEqual(result.usage, {
    completion_tokens: 27,
    prompt_tokens: 63,
    total_tokens: 90,
  })
  assert.deepEqual(readDiagnosticsReceipts(diagnosticsPath), [
    {
      schema_version: 1,
      stage: 'topology',
      provider: FINAL_STACK_REVIEW_PROFILE,
      model: FINAL_STACK_REVIEW_MODEL,
      provider_availability: { reason: null, status: 'available' },
      requests: 9,
      upstream_attempts: 9,
      responses: 9,
      missing_usage: 0,
      prompt_tokens: 63,
      completion_tokens: 27,
      cached_prompt_tokens: 0,
      uncached_prompt_tokens: 0,
      cache_usage_responses: 0,
      missing_cache_usage: 9,
      invalid_cache_usage: 0,
      unfinished_requests: 0,
    },
  ])
})

test('retains topology usage when caller validation rejects the answer', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const codeResult = completeOCRResult([codeFinding()])
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  const cases = [
    ['{not valid json', /Topology model returned invalid structured output/],
    [
      JSON.stringify({
        summary: { coverage: 'complete', comments: 0 },
        comments: [],
      }),
      /Topology model exhausted its completion token limit/,
      'length',
    ],
    [
      JSON.stringify({
        summary: { coverage: 'complete', comments: 1 },
        comments: [
          {
            path: 'src/not-in-stack.ts',
            layer_numbers: [1],
            start_line: 1,
            end_line: 1,
            category: 'bug',
            severity: 'high',
            content:
              'Confidence: 90/100\nAutofix: manual\nMotivating line: `stack contract`\nInvalid owner',
          },
        ],
      }),
      /Topology finding 1 is invalid/,
    ],
  ]
  let fetchCalls = 0
  for (const [content, errorPattern, finishReason = 'stop'] of cases) {
    await assert.rejects(
      callTopologyModel({
        apiKey: 'dummy-token',
        readDiffEvidence: syntheticDiffEvidence,
        codeResult,
        manifestBundle,
        rulesText: 'test rules',
        schema: { type: 'object' },
        fetchImpl: async () => {
          fetchCalls += 1
          return new Response(
            JSON.stringify({
              model: FINAL_STACK_REVIEW_MODEL,
              choices: [{ finish_reason: finishReason, message: { content } }],
              usage: {
                total_tokens: 50,
                prompt_tokens: 35,
                completion_tokens: 15,
              },
            })
          )
        },
      }),
      errorPattern
    )
  }
  assert.equal(fetchCalls, cases.length)
  const receipts = readDiagnosticsReceipts(diagnosticsPath)
  assert.equal(receipts.length, cases.length)
  for (const receipt of receipts) {
    assert.deepEqual(receipt, {
      schema_version: 1,
      stage: 'topology',
      provider: FINAL_STACK_REVIEW_PROFILE,
      model: FINAL_STACK_REVIEW_MODEL,
      requests: 1,
      upstream_attempts: 1,
      responses: 1,
      missing_usage: 0,
      prompt_tokens: 35,
      completion_tokens: 15,
      cached_prompt_tokens: 0,
      uncached_prompt_tokens: 0,
      cache_usage_responses: 0,
      missing_cache_usage: 1,
      invalid_cache_usage: 0,
      unfinished_requests: 0,
      provider_availability: { status: 'available', reason: null },
    })
  }
})

test('keeps the topology deadline and records the aborted request', async (t) => {
  const { github } = stackFixture()
  const membership = await resolveStackMembership({
    github,
    context: context(),
    pullNumber: 14,
  })
  const manifestBundle = await buildStackSnapshot({
    github,
    context: context(),
    membership,
  })
  const codeResult = completeOCRResult([codeFinding()])
  const diagnosticsPath = prepareDiagnosticsReceipt(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let fetchCalls = 0
  const pending = callTopologyModel({
    apiKey: 'dummy-token',
    readDiffEvidence: syntheticDiffEvidence,
    codeResult,
    manifestBundle,
    rulesText: 'test rules',
    schema: { type: 'object' },
    fetchImpl: (_url, options) => {
      fetchCalls += 1
      return new Promise((_resolve, reject) => {
        options.signal.addEventListener('abort', () =>
          reject(new Error('synthetic abort'))
        )
      })
    },
  })
  assert.equal(fetchCalls, 1)
  t.mock.timers.tick(600_000)
  await assert.rejects(pending, /upstream request failed/)
  const receipts = readDiagnosticsReceipts(diagnosticsPath)
  assert.equal(receipts.length, 1)
  assert.equal(receipts[0].stage, 'topology')
  assert.equal(receipts[0].upstream_attempts, 1)
  assert.equal(receipts[0].responses, 0)
})

test('latest stack drift becomes an error even when the top SHA is unchanged', () => {
  const status = decideStackStatus({
    eligible: false,
    currentHead: 'f'.repeat(40),
    reviewedHead: 'f'.repeat(40),
    codeOutcome: 'success',
    topologyOutcome: 'success',
    cleanupOutcome: 'success',
    publishOutcome: 'success',
  })
  assert.equal(status.state, 'error')
  assert.equal(isStackReviewCommand('/review-stack'), true)
  assert.equal(isStackReviewCommand('/final-review-stack'), true)
  assert.equal(isStackReviewCommand('/final-review-stack now'), false)
})

test('provider unavailability blocks stack clean status after either model stage', () => {
  for (const providerUnavailable of [
    'provider_paused',
    'provider_payment_required',
  ]) {
    const status = decideStackStatus({
      reviewedHead: 'a',
      currentHead: 'a',
      eligible: true,
      codeOutcome: 'success',
      topologyOutcome: 'success',
      cleanupOutcome: 'success',
      publishOutcome: 'success',
      cleanReview: 'true',
      cleanEvidenceDigest: 'a'.repeat(64),
      providerUnavailable,
    })
    assert.equal(status.state, 'failure')
    assert.equal(status.description.includes(providerUnavailable), true)
    assert.equal(status.description.includes('evidence='), false)
  }
})
