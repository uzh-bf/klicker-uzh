const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const YAML = require('yaml')
const { execFileSync } = require('node:child_process')

const root = path.join(__dirname, '../..')

function readWorkflow(name) {
  return YAML.parse(
    fs.readFileSync(path.join(root, '.github/workflows', name), 'utf8')
  )
}

// Evaluate the actual checked-in predicate against synthetic GitHub contexts.
function evaluateGate(
  expression,
  github,
  needs = {},
  cancelled = false,
  vars = {},
  steps = {}
) {
  const normalized = expression
    .trim()
    .replace(/^\$\{\{([\s\S]*)\}\}$/, '$1')
    .replace(
      /github\.event\.pull_request\.labels\.\*\.name/g,
      'github.event.pull_request.labels.map(label => label.name)'
    )
    .replace(/needs\.([a-z][a-z0-9-]*)/g, 'needs["$1"]')
    .replace(
      /steps\.([a-z][a-z0-9-]*)\.outputs\.([a-z][a-z0-9_-]*)/g,
      'steps["$1"].outputs["$2"]'
    )
    .replace(/\.outputs\.([a-z][a-z0-9_-]*)/g, '.outputs["$1"]')
  // Repository-controlled input only: the expression must originate from a
  // parsed file under .github/workflows/. Do not route external or untrusted
  // text here.
  return new Function(
    'github',
    'needs',
    'always',
    'cancelled',
    'vars',
    'steps',
    'format',
    'startsWith',
    'endsWith',
    'contains',
    'fromJSON',
    `return (${normalized})`
  )(
    github,
    needs,
    () => true,
    () => cancelled,
    vars,
    steps,
    (pattern, ...values) =>
      pattern.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)])),
    (value, prefix) =>
      String(value).toLowerCase().startsWith(String(prefix).toLowerCase()),
    (value, suffix) =>
      String(value).toLowerCase().endsWith(String(suffix).toLowerCase()),
    (values, value) => values.includes(value),
    JSON.parse
  )
}

test('gate evaluation supports hyphenated step identities and output names', () => {
  for (const value of ['true', 'false']) {
    assert.equal(
      evaluateGate(
        "${{ steps.cache-epoch.outputs.cache-hit == 'true' }}",
        {},
        {},
        false,
        {},
        { 'cache-epoch': { outputs: { 'cache-hit': value } } }
      ),
      value === 'true'
    )
  }
})

function assertReporter(job, required) {
  for (const cancelled of [false, true]) {
    assert.equal(
      evaluateGate(job.if, { event: { action: 'synchronize' } }, {}, cancelled),
      true
    )
  }
  for (const admitted of ['false', 'true']) {
    const context = { event: { action: 'labeled' } }
    const needs = {
      'priority-route': { outputs: { run_label_event: admitted } },
    }
    assert.equal(evaluateGate(job.if, context, needs), admitted === 'true')
    assert.equal(
      evaluateGate(job.name, context, needs) === required,
      admitted === 'true'
    )
  }
}

const PRIORITY_CONSUMERS = {
  'check.yml': ['check-suite'],
  'check-gitleaks.yml': ['check-gitleaks'],
  'test-unit.yml': ['test-unit'],
  'test-graphql.yml': ['test-graphql'],
  'test-olat-api.yml': ['test-olat-api'],
  'test-intl-production.yml': ['intl-production-smoke'],
  'v3_images-stg.yml': [
    'build',
    'build-migrator',
    'build-after-migrator',
    'build-amd',
  ],
}

function priorityContext(action = 'labeled') {
  return {
    workflow: 'synthetic workflow',
    run_id: 200,
    run_attempt: 1,
    event_name: 'pull_request',
    event: {
      action,
      label: { name: 'ci:priority' },
      repository: { private: false },
      pull_request: {
        number: 42,
        state: 'open',
        draft: false,
        user: { login: 'synthetic-contributor', type: 'User' },
        labels: [{ name: 'ci:priority' }],
        head: { sha: 'a'.repeat(40), repo: { full_name: 'synthetic/project' } },
        base: { sha: 'b'.repeat(40) },
      },
    },
    repository: 'synthetic/project',
  }
}

test('every label-only event is noncancelling and isolated from ordinary validation', () => {
  for (const file of Object.keys(PRIORITY_CONSUMERS)) {
    const workflow = readWorkflow(file)
    const vars = { PRIORITY_CI_ENABLED: 'true' }
    const context = priorityContext()
    const ordinary = priorityContext('synchronize')
    ordinary.event.pull_request.labels = []
    const ordinaryGroup = evaluateGate(
      workflow.concurrency.group,
      ordinary,
      {},
      false,
      vars
    )
    for (const [change, settings] of [
      [() => {}, vars],
      [() => {}, { PRIORITY_CI_ENABLED: 'false' }],
      [
        (c) => {
          c.event.pull_request.draft = true
        },
        vars,
      ],
      [
        (c) => {
          c.event.pull_request.head.repo.full_name = 'synthetic/fork'
        },
        vars,
      ],
      [
        (c) => {
          c.event.pull_request.user.type = 'Bot'
        },
        vars,
      ],
      [
        (c) => {
          c.event.label.name = 'unrelated'
        },
        vars,
      ],
    ]) {
      const candidate = structuredClone(context)
      change(candidate)
      assert.equal(
        evaluateGate(
          workflow.concurrency['cancel-in-progress'],
          candidate,
          {},
          false,
          settings
        ),
        false,
        file
      )
      assert.notEqual(
        evaluateGate(
          workflow.concurrency.group,
          candidate,
          {},
          false,
          settings
        ),
        ordinaryGroup,
        file
      )
    }
    const labeled = evaluateGate(
      workflow.concurrency.group,
      context,
      {},
      false,
      vars
    )
    assert.equal(
      labeled,
      evaluateGate(
        workflow.concurrency.group,
        priorityContext('synchronize'),
        {},
        false,
        vars
      ),
      file
    )
    assert.equal(
      evaluateGate(
        workflow.concurrency['cancel-in-progress'],
        ordinary,
        {},
        false,
        vars
      ),
      true,
      file
    )
  }
})

test('priority consumers reject stale paid attempts and preserve ordinary hosted routing', () => {
  const { ordinary } = require('../actions/priority-ci-route/route.cjs')
  for (const [file, consumers] of Object.entries(PRIORITY_CONSUMERS)) {
    const workflow = readWorkflow(file)
    for (const id of consumers) {
      const job = readWorkflow(file.replace('.yml', '-execution.yml')).jobs[id]
      const context = priorityContext('synchronize')
      const outputs = {
        admitted: 'true',
        run_attempt: '1',
        run_label_event: 'true',
      }
      const needs = {
        'priority-route': { outputs },
        select: { outputs: { should_run: 'true' } },
        filter: { outputs: { should_run: 'true' } },
        plan: {
          outputs: {
            build: 'true',
            'migrator-build': 'true',
            'after-migrator-build': 'true',
            'amd-build': 'true',
          },
        },
        'build-migrator': { result: 'success' },
      }
      if (id === 'check-gitleaks') {
        outputs.runner_x64 = 'warp-ubuntu-2404-x64-4x'
        context.run_attempt = 2
        assert.equal(
          evaluateGate(job['runs-on'], context, needs),
          'ubuntu-latest'
        )
        assert.equal(evaluateGate(job.steps[0].if, context, needs), true)
      } else {
        assert.equal(
          evaluateGate(job.if, context, needs),
          true,
          `${file}/${id}`
        )
        context.run_attempt = 2
        assert.equal(
          evaluateGate(job.if, context, needs),
          false,
          `${file}/${id} stale attempt`
        )
        outputs.admitted = 'false'
        assert.equal(
          evaluateGate(job.if, context, needs),
          true,
          `${file}/${id} hosted fallback`
        )
      }
      Object.assign(outputs, ordinary())
      context.run_attempt = 1
      const hosted =
        id === 'intl-production-smoke'
          ? 'ubuntu-24.04'
          : file === 'v3_images-stg.yml' && id !== 'build-amd'
            ? 'ubuntu-24.04-arm'
            : 'ubuntu-latest'
      assert.equal(
        evaluateGate(job['runs-on'], context, needs),
        hosted,
        `${file}/${id} preserves its hosted selector after denial`
      )
      assert.equal(job.strategy?.['max-parallel'], undefined)
      assert.ok(
        Array.isArray(job.needs)
          ? job.needs.includes('priority-route')
          : job.needs === 'priority-route'
      )
    }
    const route = workflow.jobs['priority-route']
    assert.equal(
      evaluateGate(route.if, priorityContext(), {}, false, {}),
      false,
      'disabled skips unpublished action'
    )
    assert.equal(route.steps[0].with.ref, 'v3')
    assert.equal(route.steps[0].with['persist-credentials'], false)
    assert.equal(
      route.steps[1].uses,
      './.ci-priority/.github/actions/priority-ci-route'
    )
  }
})

test('paid jobs and legacy required coverage reject stale preparation on rerun', () => {
  const workflow = readWorkflow('public-pr-playwright-shards.yml')
  for (const [provider, admitted, current, expected] of [
    ['warpbuild', '1', 1, true],
    ['warpbuild', '1', 2, false],
    ['warpbuild', '2', 2, true],
    ['warpbuild', '', 1, false],
    ['public-pool', '', 2, true],
  ]) {
    const needs = {
      prepare: {
        outputs: {
          provider,
          admission_attempt: admitted,
          duplicate_run_id: '',
          should_run: 'true',
          route: 'public-pr',
        },
      },
    }
    for (const name of [
      'build-and-compile-public-pr',
      'test-playwright-public-pr',
    ]) {
      assert.equal(
        evaluateGate(workflow.jobs[name].if, { run_attempt: current }, needs),
        expected
      )
    }
    const output = workflow.on.workflow_call.outputs.should_run.value
      .slice(3, -2)
      .trim()
    const jobs = { prepare: needs.prepare }
    const returned = evaluateGate(
      output.replaceAll('jobs.', 'needs.'),
      { run_attempt: current },
      jobs
    )
    assert.equal(returned, String(expected))
  }
})

test('draft OCR skips same-repository sync updates and preserves other admission', () => {
  const gate = readWorkflow('check-ocr-review.yml').jobs['ocr-review'].if
  const repository = 'synthetic/project'
  const context = (action, ref, overrides = {}) => ({
    repository,
    event: {
      action,
      pull_request: {
        draft: true,
        user: { login: 'synthetic-bot' },
        head: { ref, repo: { full_name: repository } },
        ...overrides,
      },
    },
  })

  for (const ref of [
    'sync/v3-into-v3-ai-0123456789',
    'sync/v3-ai-into-v3-audit-0123456789',
    'sync/v3-ai-into-v3-adaptive-learning-0123456789',
  ]) {
    assert.equal(evaluateGate(gate, context('synchronize', ref)), false)
    for (const action of ['opened', 'reopened', 'converted_to_draft']) {
      assert.equal(evaluateGate(gate, context(action, ref)), true)
    }
    assert.equal(
      evaluateGate(
        gate,
        context('synchronize', ref, {
          head: { ref, repo: { full_name: 'synthetic/fork' } },
        })
      ),
      true
    )
  }
  const ordinary = 'rs/synthetic-change'
  assert.equal(evaluateGate(gate, context('synchronize', ordinary)), true)
  assert.equal(
    evaluateGate(gate, context('opened', ordinary, { draft: false })),
    false
  )
  assert.equal(
    evaluateGate(
      gate,
      context('opened', ordinary, { user: { login: 'dependabot[bot]' } })
    ),
    false
  )
})

test('trusted review policy admits only lifecycle events and exact PR commands', () => {
  const workflow = readWorkflow('check-ocr-final-review.yml')
  const gate = workflow.jobs.trusted_policy.if

  const allowed = [
    { name: 'pull_request_target' },
    {
      name: 'issue_comment',
      issuePullRequest: true,
      comment: '/final-review',
    },
    {
      name: 'issue_comment',
      issuePullRequest: true,
      comment: '/final-review-stack',
    },
  ]
  const denied = [
    {
      name: 'issue_comment',
      issuePullRequest: false,
      comment: '/final-review',
    },
    {
      name: 'issue_comment',
      issuePullRequest: true,
      comment: '/final-review ',
    },
    { name: 'issue_comment', issuePullRequest: true, comment: 'final-review' },
    { name: 'workflow_dispatch' },
    { name: 'push' },
  ]

  for (const [events, expected] of [
    [allowed, true],
    [denied, false],
  ]) {
    for (const event of events) {
      assert.equal(
        evaluateGate(gate, {
          event_name: event.name,
          event: {
            issue: { pull_request: event.issuePullRequest ? {} : null },
            comment: { body: event.comment },
          },
        }),
        expected
      )
    }
  }
})

test('staging promotion admits selected-source pushes before allocating a runner', () => {
  const workflow = readWorkflow('deploy-stg-promote.yml')
  const gate = workflow.jobs.promote.if

  for (const selectedSource of ['v3', 'v3-ai', 'v3-audit']) {
    for (const [event, conclusion, headBranch, expected] of [
      ['push', 'success', selectedSource, true],
      ['push', 'success', 'v3-unselected', false],
      ['pull_request', 'success', selectedSource, false],
      ['push', 'failure', selectedSource, false],
      ['push', 'cancelled', selectedSource, false],
      ['push', 'skipped', selectedSource, false],
    ]) {
      assert.equal(
        evaluateGate(
          gate,
          {
            event_name: 'workflow_run',
            event: {
              workflow_run: { event, conclusion, head_branch: headBranch },
            },
          },
          {},
          false,
          { STG_SOURCE_BRANCH: selectedSource }
        ),
        expected
      )
    }
  }

  assert.equal(
    evaluateGate(gate, {
      event_name: 'workflow_run',
      event: {
        workflow_run: {
          event: 'push',
          conclusion: 'success',
          head_branch: 'v3',
        },
      },
    }),
    false
  )
  assert.equal(evaluateGate(gate, { event_name: 'workflow_dispatch' }), true)
  assert.deepEqual(workflow.on.workflow_run.branches, ['v3', 'v3*'])
})

test('terminal reporters run unconditionally so a skip cannot read as acceptable', () => {
  const graphql = readWorkflow('test-graphql.yml')
  const playwright = readWorkflow('test-playwright.yml')

  // GitHub can count a skipped required check as acceptable, so these jobs must
  // run even when a dependency failed or was cancelled and let the reporter body
  // decide: the shared helper fails on a cancelled dependency.
  assertReporter(graphql.jobs['test-graphql-status'], 'test-graphql-status')
  assert.doesNotMatch(graphql.jobs['test-graphql-status'].if, /!cancelled\(\)/)
  assert.doesNotMatch(
    graphql.jobs['test-graphql-status'].if,
    /needs\.[a-z-]+\.result/
  )
  assert.match(playwright.jobs['test-playwright-status'].if, /always\(\)/)
  assert.doesNotMatch(
    playwright.jobs['test-playwright-status'].if,
    /!cancelled\(\)/
  )
  assert.doesNotMatch(
    playwright.jobs['test-playwright-status'].if,
    /needs\.test-playwright-execution\.result/
  )
  assert.ok(
    graphql.jobs['test-graphql-status'].steps.some(
      (step) =>
        step.run === 'node .github/scripts/required-ci-status.cjs report'
    )
  )
})

// Lifecycle events on a merged or closed pull request must not launch new
// Playwright execution or reporting: the gate no longer exists, and the audit
// observed a full post-merge run started by such an event. The open-state guard
// subsumes the closed action, so the cancel job stays its only handler.
test('playwright execution and reporting run only for open pull requests', () => {
  const playwright = readWorkflow('test-playwright.yml')
  const executionGate = playwright.jobs['test-playwright-execution'].if
  const statusGate = playwright.jobs['test-playwright-status'].if

  assert.equal(
    readWorkflow('test-playwright.yml').jobs['cancel-closed-pr'].if,
    "github.event_name == 'pull_request' && github.event.action == 'closed'"
  )

  const open = (action) => ({
    event_name: 'pull_request',
    event: {
      action,
      pull_request: { state: 'open', number: 1 },
    },
  })
  const closedState = (action) => ({
    event_name: 'pull_request',
    event: {
      action,
      pull_request: { state: 'closed', number: 1 },
    },
  })

  for (const action of [
    'opened',
    'synchronize',
    'reopened',
    'ready_for_review',
    'edited',
    'converted_to_draft',
  ]) {
    assert.equal(evaluateGate(executionGate, open(action)), true, action)
    assert.equal(evaluateGate(statusGate, open(action)), true, action)
    assert.equal(
      evaluateGate(executionGate, closedState(action)),
      false,
      action
    )
    assert.equal(evaluateGate(statusGate, closedState(action)), false, action)
  }
  assert.equal(evaluateGate(executionGate, { event_name: 'push' }), true)
  assert.equal(evaluateGate(statusGate, { event_name: 'push' }), true)
})

// The envelope emits a duplicate run id only for a fully validated equivalent
// pull-request run. A v3-* integration push other than the staging source may
// reuse the run that validated the merged pull request; v3 and the staging
// source must always validate their pushes independently. The reporter
// therefore has to tie reuse acceptance to the event family and push ref
// instead of rejecting every duplicate.
test('the playwright reporter requires rollout opt-in for verified push reuse', () => {
  const playwright = readWorkflow('test-playwright.yml')
  const report = playwright.jobs['test-playwright-status'].steps.find(
    (step) => step.name === 'Check result'
  ).run

  assert.match(
    report,
    /\[ -n "\$\{DUPLICATE_RUN_ID:-\}" \] && \[ "\$IS_PULL_REQUEST" != 'true' \]/
  )
  assert.match(report, /Verified push reuse is disabled/)
  assert.doesNotMatch(report, /Playwright validation cannot be reused/)
})

// Marking a draft PR ready fires ready_for_review on the unchanged head SHA and
// re-runs every workflow that lists it. Validation suites run identically for
// drafts and ready PRs; the staging image builds are the documented exception:
// drafts defer them and the boundary restores them. A listed workflow must own
// a documented PR lifecycle role that still needs the transition, otherwise
// marking a PR ready duplicates validation that already passed.
const READY_FOR_REVIEW_LIFECYCLE_WORKFLOWS = new Map([
  [
    'test-playwright.yml',
    'the ready boundary runs the envelope so it can validate the existing full proof of an unchanged head instead of rebuilding and retesting it',
  ],
  [
    'check-ocr-final-review.yml',
    'final review ownership transfers from the draft review at the ready boundary',
  ],
  ['check-ocr-review.yml', 'owned code review re-runs at the ready boundary'],
  ['codeql-analysis.yml', 'owned code scanning re-runs at the ready boundary'],
  [
    'v3_sonarcloud.yml',
    'owned stable quality gate re-runs at the ready boundary',
  ],
  [
    'v3_images-stg.yml',
    'draft pull requests defer the selected staging image builds to relieve the constrained ARM64 build pool; ready_for_review restores the deferred builds on the unchanged head, and the same run owns the required build-images-status context',
  ],
])

test('ready_for_review lists only workflows with a documented lifecycle role', () => {
  const directory = path.join(root, '.github/workflows')
  const unaccounted = []

  for (const entry of fs.readdirSync(directory).sort()) {
    if (!entry.endsWith('.yml')) continue
    const workflow = YAML.parse(
      fs.readFileSync(path.join(directory, entry), 'utf8')
    )
    const triggers = [
      workflow.on?.pull_request,
      workflow.on?.pull_request_target,
    ]
    const listsReadyForReview = triggers.some(
      (trigger) =>
        Array.isArray(trigger?.types) &&
        trigger.types.includes('ready_for_review')
    )
    if (!listsReadyForReview) continue

    if (READY_FOR_REVIEW_LIFECYCLE_WORKFLOWS.has(entry)) continue
    unaccounted.push(entry)
  }

  assert.deepEqual(
    unaccounted,
    [],
    'Workflows trigger on ready_for_review without a documented lifecycle role, so marking a PR ready re-runs identical validation on an unchanged head. Remove ready_for_review from the trigger or document the lifecycle role.'
  )
})

// GitHub evaluates every pull request in a stack against the stack base's
// required checks, but an upper layer targets the branch below it. A branch
// filter on the pull_request trigger skips the suite whenever that layer is
// pushed before it joins the stack, so the required context never appears and
// the stack cannot merge.
test('required check workflows run for pull requests into any branch', () => {
  for (const name of [
    'check.yml',
    'check-gitleaks.yml',
    'test-unit.yml',
    'test-graphql.yml',
    'test-olat-api.yml',
    'test-intl-production.yml',
    'test-playwright.yml',
    'v3_images-stg.yml',
  ]) {
    assert.equal(readWorkflow(name).on.pull_request.branches, undefined, name)
  }
})

test('graphql validation re-runs neither on edits nor at the ready boundary', () => {
  const workflow = readWorkflow('test-graphql.yml')
  // The suite runs identically for drafts and ready PRs, so the ready
  // transition re-runs nothing, and a title or body edit never changes the
  // tested tree.
  assert.deepEqual(workflow.on.pull_request.types, [
    'opened',
    'synchronize',
    'reopened',
    'labeled',
  ])
})

test('no pull-request workflow re-runs on a title or body edit', () => {
  // GitHub cannot filter "edited" to base retargets at the trigger, so every
  // description edit would start (and cancel in-progress) validation of an
  // unchanged tree. A retarget is revalidated by the restack push or by
  // closing and reopening the pull request.
  const offenders = fs
    .readdirSync(path.join(root, '.github/workflows'))
    .filter((file) => /\.ya?ml$/.test(file))
    .filter((file) => {
      const on = readWorkflow(file).on ?? {}
      return ['pull_request', 'pull_request_target'].some((event) =>
        (on[event]?.types ?? []).includes('edited')
      )
    })
  assert.deepEqual(offenders, [])
})

// The two static-analysis lanes carry no required status context, so they may
// skip a class that cannot change analyzed source. Each still has to analyze a
// push, a scheduled run, and every class it cannot prove.
const STATIC_ANALYSIS_LANES = new Map([
  ['codeql-analysis.yml', 'analyze'],
  ['v3_sonarcloud.yml', 'sonarcloud'],
])

test('static analysis narrows only for a proven pull-request class', () => {
  for (const [name, jobName] of STATIC_ANALYSIS_LANES) {
    const workflow = readWorkflow(name)
    const classify = workflow.jobs.classify
    assert.ok(
      classify,
      name + ' must classify the change before deciding to analyze it'
    )
    assert.equal(
      classify.steps.find((step) => step.id === 'classify').uses,
      './.github/actions/change-envelope',
      name
    )

    const gate = workflow.jobs[jobName].if
    assert.match(
      String(gate),
      /needs\.classify\.outputs\.static_analysis/,
      name
    )

    const draftPr = {
      event_name: 'pull_request',
      event: { pull_request: { draft: false } },
    }
    const push = { event_name: 'push', ref_name: 'v3' }
    const schedule = { event_name: 'schedule' }
    const output = (value) => ({
      classify: { outputs: { static_analysis: value } },
    })
    // A job that failed or produced nothing reports empty outputs, which must
    // read as "analyze" rather than as a proven skip.
    const unproven = { classify: { outputs: {} } }

    for (const [context, needs, expected, label] of [
      [draftPr, output('skip'), false, 'a skipped pull-request class'],
      [draftPr, output('run'), true, 'a run class'],
      [draftPr, output(''), true, 'an empty class'],
      [draftPr, unproven, true, 'an unproven classification'],
      [push, output('skip'), true, 'a push'],
      [schedule, output('skip'), true, 'the scheduled run'],
    ]) {
      assert.equal(
        evaluateGate(gate, context, needs),
        expected,
        name + ' with ' + label
      )
    }
  }
})

// The pull-request analysis used to be one runner-held job that polled the
// coverage producers, so an analysis runner waited while a queued test run
// finished. The producer run that observes every producer terminal now owns the
// analysis, so the workflow that runs too early releases its runner instead.
const PRODUCER_HOSTED_ANALYSIS = new Map([
  ['test-unit.yml', 'test-unit'],
  ['test-graphql.yml', 'test-graphql'],
])

function sameRepositoryPullRequest(overrides) {
  return {
    event_name: 'pull_request',
    actor: 'rschlaefli',
    repository: 'uzh-bf/klicker-uzh',
    event: {
      pull_request: {
        draft: true,
        head: { repo: { full_name: 'uzh-bf/klicker-uzh' } },
      },
    },
    ...overrides,
  }
}

test('the producer-hosted analysis runs for a same-repository pull request only', () => {
  for (const [name, suite] of PRODUCER_HOSTED_ANALYSIS) {
    const workflow = readWorkflow(name)
    const job = workflow.jobs.sonarcloud
    assert.ok(job, name + ' must analyze the coverage it just produced')
    assert.equal(job.uses, './.github/workflows/sonar-analysis.yml', name)
    const reporter = suite + '-status'
    assert.deepEqual(
      job.needs,
      ['filter', suite, reporter, 'priority-route'],
      name
    )
    assert.ok(!workflow.jobs[reporter].needs.includes('sonarcloud'))

    // A draft is admitted here and deferred inside the analysis, because the
    // job is evaluated minutes after its event, when the pull request may
    // already be ready for review.
    const gate = String(job.if)
    assert.equal(
      evaluateGate(gate, sameRepositoryPullRequest()),
      true,
      name + ' for a same-repository draft pull request'
    )
    assert.equal(
      evaluateGate(
        gate,
        sameRepositoryPullRequest({
          event: {
            pull_request: {
              draft: false,
              head: { repo: { full_name: 'fork/x' } },
            },
          },
        })
      ),
      false,
      name + ' for a fork pull request, which receives no secrets'
    )
    assert.equal(
      evaluateGate(
        gate,
        sameRepositoryPullRequest({ actor: 'dependabot[bot]' })
      ),
      false,
      name + ' for a Dependabot pull request'
    )
    assert.equal(
      evaluateGate(gate, sameRepositoryPullRequest({ event_name: 'push' })),
      false,
      name + ' for a push, which the branch boundary analyzes'
    )
  }
})

test('one reusable workflow owns the analysis decision', () => {
  const analysis = readWorkflow('sonar-analysis.yml')
  assert.ok(
    analysis.on && analysis.on.workflow_call !== undefined,
    'sonar-analysis.yml must stay reusable so every host shares one definition'
  )

  const steps = analysis.jobs.sonarcloud.steps
  const decide = steps.find((step) => step.id === 'coverage')
  assert.ok(decide, 'the analysis must decide before it scans')
  assert.deepEqual(
    String(decide.env.COVERAGE_PRODUCER_WORKFLOWS)
      .split(',')
      .map((entry) => entry.trim())
      .sort(),
    ['.github/workflows/test-graphql.yml', '.github/workflows/test-unit.yml'],
    'the decision must know every coverage producer'
  )
  assert.deepEqual(
    String(decide.env.ANALYSIS_WORKFLOW_FILES)
      .split(',')
      .map((entry) => entry.trim())
      .sort(),
    [
      '.github/workflows/test-graphql.yml',
      '.github/workflows/test-unit.yml',
      '.github/workflows/v3_sonarcloud.yml',
    ],
    'every host of the analysis must be listed, or a receipt stays invisible to the others'
  )

  const scan = steps.find((step) => step.id === 'scan')
  assert.equal(scan.if, "steps.coverage.outputs.decision == 'scan'")
  assert.match(String(scan.with.args), /steps\.coverage\.outputs\.scanner_args/)

  // The receipt is published only after a scan that succeeded, because only a
  // published analysis may suppress the analysis of another producer.
  const receipt = steps.find(
    (step) => step.uses === 'actions/upload-artifact@v4'
  )
  assert.match(
    String(receipt.if),
    /steps\.coverage\.outputs\.decision == 'scan'/
  )
  assert.match(String(receipt.if), /steps\.scan\.outcome == 'success'/)
  assert.match(
    String(receipt.with.name),
    /steps\.coverage\.outputs\.receipt_name/
  )
})

test('the branch and ready boundary keeps the analysis without a producer', () => {
  const workflow = readWorkflow('v3_sonarcloud.yml')
  assert.deepEqual(workflow.on.push.branches, ['v3', 'v3*'])
  assert.deepEqual(
    workflow.on.pull_request.types,
    ['ready_for_review'],
    'a synchronize and a reopen re-run both producers, so the boundary must not duplicate them'
  )
  const job = workflow.jobs.sonarcloud
  assert.equal(job.needs, 'classify')
  assert.equal(job.uses, './.github/workflows/sonar-analysis.yml')
})

test('no workflow holds a runner while it waits for a coverage producer', () => {
  const directory = path.join(root, '.github')
  const offenders = []
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const candidate = path.join(current, entry.name)
      if (entry.isDirectory()) {
        walk(candidate)
        continue
      }
      if (!entry.name.endsWith('.yml') && !entry.name.endsWith('.cjs')) return
      if (
        /COVERAGE_(WAIT|POLL)_SECONDS/.test(fs.readFileSync(candidate, 'utf8'))
      ) {
        offenders.push(path.relative(directory, candidate))
      }
    }
  }
  walk(directory)
  assert.deepEqual(
    offenders,
    [],
    'a coverage wait window holds a runner while a queued test run finishes'
  )
})

// A filtered build restores the artifacts another workflow already published for
// the same commit, which is what turns a dependency rebuild into a download. The
// public Playwright route is deliberately absent from this inventory: its pull
// requests are untrusted, so it restores a read-only Actions cache instead and
// no public run may hold a credential that can write the shared cache.
const TURBO_REMOTE_CACHE_CONSUMERS = [
  'check-execution.yml',
  'check.yml',
  'test-graphql-execution.yml',
  'test-graphql.yml',
  'test-unit-execution.yml',
  'test-unit.yml',
]

test('every Turbo consumer uses the shared remote cache', () => {
  const directory = path.join(root, '.github/workflows')
  const runsTurbo = []
  const holdsCredential = []
  for (const entry of fs.readdirSync(directory).sort()) {
    if (!entry.endsWith('.yml')) continue
    const content = fs.readFileSync(path.join(directory, entry), 'utf8')
    if (/turbo run /.test(content)) runsTurbo.push(entry)
    if (/TURBO_TOKEN:/.test(content)) holdsCredential.push(entry)
  }

  assert.deepEqual(
    holdsCredential,
    TURBO_REMOTE_CACHE_CONSUMERS,
    'the remote cache credential must belong to exactly the trusted build consumers'
  )
  for (const entry of runsTurbo) {
    assert.ok(
      TURBO_REMOTE_CACHE_CONSUMERS.includes(entry),
      entry + ' runs Turbo without the shared remote cache'
    )
    const content = fs.readFileSync(path.join(directory, entry), 'utf8')
    assert.match(content, /TURBO_TEAM:/, entry)
    assert.match(content, /TURBO_REMOTE_ONLY: true/, entry)
  }
})

// Closing a pull request must reclaim every per-PR workflow concurrency group,
// not only Playwright. The sweeper substitutes each target's group prefix
// literally because github.workflow inside the sweeper names the sweeper, so a
// renamed workflow or a new per-PR group needs a matching matrix entry.
const CLOSED_PR_SWEEPER_EXCLUSIONS = new Map([
  [
    'check-ocr-final-review.yml',
    'triggers on closed itself and owns the final-review supersession lifecycle',
  ],
])

// Entries for workflows that exist only on the v3-ai/v3-audit integration
// branches. They stay in the single v3-owned matrix; on v3 the legs join a
// group no run ever occupies, and requiring the standard name-derived prefix
// keeps the allowlist honest while the workflows are absent there.
const CLOSED_PR_SWEEPER_INTEGRATION_ONLY = new Map([
  ['Test lecturer MCP server', 'v3-ai integration-branch validation suite'],
  [
    'Build Docker image for mcp-lecturer (stg)',
    'v3-ai integration-branch image build',
  ],
  [
    'Build Docker image for mcp-student (stg)',
    'v3-ai integration-branch image build',
  ],
])

test('closed-pr sweeper covers every per-PR workflow concurrency group', () => {
  const sweeper = readWorkflow('cancel-closed-pr-checks.yml')
  const job = sweeper.jobs['cancel-closed-pr-checks']

  assert.deepEqual(sweeper.on.pull_request.types, ['closed'])
  assert.equal(sweeper.on.push, undefined)
  assert.equal(
    job.concurrency.group,
    '${{ matrix.group }}-${{ github.event.pull_request.number }}'
  )
  assert.equal(job.concurrency['cancel-in-progress'], true)
  assert.deepEqual(job.permissions, {})
  assert.equal(job['timeout-minutes'], 5)
  assert.equal(job.steps.length, 1)
  assert.equal(job.steps[0].run, ':')

  const entries = job.strategy.matrix.include
  const directory = path.join(root, '.github/workflows')
  const targets = new Map()

  for (const entry of fs.readdirSync(directory).sort()) {
    if (entry === 'cancel-closed-pr-checks.yml' || !entry.endsWith('.yml')) {
      continue
    }
    const workflow = YAML.parse(
      fs.readFileSync(path.join(directory, entry), 'utf8')
    )
    const prTrigger =
      workflow.on?.pull_request ?? workflow.on?.pull_request_target
    const group = workflow.concurrency?.group
    if (
      !prTrigger ||
      typeof group !== 'string' ||
      !group.includes('github.event.pull_request.number')
    ) {
      continue
    }

    const name = workflow.name ?? entry
    const context = {
      workflow: name,
      run_id: 101,
      event_name: 'pull_request',
      event: { action: 'synchronize', pull_request: { number: 42 } },
    }
    const resolved = group.replace(/\$\{\{([\s\S]*?)\}\}/g, (_, expression) =>
      evaluateGate(expression, context, {}, false, {})
    )
    if (!resolved.endsWith('-42')) continue
    const prefix = resolved.replace(/-42$/, '')
    targets.set(entry, { name, prefix })
  }

  for (const [entry, target] of targets) {
    if (CLOSED_PR_SWEEPER_EXCLUSIONS.has(entry)) continue
    assert.ok(
      entries.some(
        (e) => e.workflow === target.name && e.group === target.prefix
      ),
      entry +
        ' owns the per-PR concurrency group ' +
        target.prefix +
        '-<number> but the closed-PR sweeper has no matching entry'
    )
  }

  for (const e of entries) {
    const matchesLive = [...targets.values()].some(
      (t) => t.name === e.workflow && t.prefix === e.group
    )
    const integrationOnly =
      CLOSED_PR_SWEEPER_INTEGRATION_ONLY.has(e.workflow) &&
      e.group === e.workflow
    assert.ok(
      matchesLive || integrationOnly,
      'sweeper entry matches no live per-PR workflow: ' + e.workflow
    )
  }
})

// The unit, OLAT, graphql and translation summaries share one always-reporting
// contract: a filter job selects, a suite job tests, and the terminal job
// reports even when the selector chooses nothing, so it can be required.
const REQUIRED_STATUS_REPORTERS = new Map([
  ['test-unit.yml', ['test-unit-status', 'filter', 'test-unit']],
  ['test-olat-api.yml', ['test-olat-api-status', 'filter', 'test-olat-api']],
  ['test-graphql.yml', ['test-graphql-status', 'filter', 'test-graphql']],
  [
    'test-intl-production.yml',
    ['test-intl-production-status', 'filter', 'intl-production-smoke'],
  ],
])

test('summary reporters always report and never suppress a required check', () => {
  for (const [name, [status, filter, suite]] of REQUIRED_STATUS_REPORTERS) {
    const workflow = readWorkflow(name)
    const job = readWorkflow(name.replace('.yml', '-execution.yml')).jobs[
      status
    ]
    assert.ok(job, name + ' must define ' + status)
    // Unconditional: a skipped required context can count as acceptable, so the
    // job must run and let the reporter fail cancellation itself.
    assertReporter(job, status)
    assert.doesNotMatch(job.if, /cancelled/, name)
    assert.ok(job.needs.includes(filter), name)
    assert.ok(job.needs.includes(suite), name)
    // A workflow-level path filter would suppress the required context, so the
    // selector must live in a job instead.
    assert.equal(workflow.on?.pull_request?.paths, undefined, name)
    assert.equal(workflow.on?.push?.paths, undefined, name)
    // A title or body edit never changes the tested tree.
    assert.ok(!workflow.on.pull_request.types.includes('edited'), name)
    // Drafts run the same suite as ready PRs, so the workflow must not gate on
    // the draft state or re-run the suite at the ready transition.
    assert.ok(
      !workflow.on.pull_request.types.includes('ready_for_review'),
      name + ' must not re-run on the ready transition'
    )
    assert.doesNotMatch(
      String(
        readWorkflow(name.replace('.yml', '-execution.yml')).jobs[suite].if ??
          ''
      ),
      /pull_request\.draft/,
      name + ' suite must not gate on the draft state'
    )
    // The shared helper writes the machine-readable promotion evidence.
    assert.ok(
      job.steps.some(
        (step) =>
          step.run === 'node .github/scripts/required-ci-status.cjs report'
      ),
      name
    )
    const upload = job.steps.find(
      (step) => step.uses === 'actions/upload-artifact@v4'
    )
    assert.equal(upload.with.name, 'required-ci-evidence', name)
    assert.equal(upload.with['if-no-files-found'], 'error', name)
  }
})

// The codebase check reuses its own completed validation only for a
// metadata-only edit on an unchanged tree, and reports the required context
// from a job that always runs. The suite job must never carry that context,
// because GitHub can treat a skipped required check as acceptable.
test('the codebase check reuses prior validation without suppressing its context', () => {
  const workflow = readWorkflow('check.yml')
  const terminal = workflow.jobs.check
  assert.ok(terminal, 'check.yml must define the required check job')
  assertReporter(terminal, 'check')
  assert.deepEqual(terminal.needs, ['select', 'check-suite', 'priority-route'])
  assert.ok(
    terminal.steps.some(
      (step) =>
        step.run === 'node .github/scripts/required-ci-status.cjs report'
    )
  )
  const upload = terminal.steps.find(
    (step) => step.uses === 'actions/upload-artifact@v4'
  )
  assert.equal(upload.with.name, 'required-ci-evidence')
  assert.equal(upload.with['if-no-files-found'], 'error')

  const selector = workflow.jobs.select.steps.find(
    (step) => step.uses === './.github/actions/changed-paths'
  )
  // The lookup names the stable terminal context, never a suite job.
  assert.equal(selector.with['prior-check-name'], 'check')
  assert.match(
    String(workflow.jobs['check-suite'].if),
    /needs\.select\.outputs\.should_run == 'true'/
  )
  assert.equal(workflow.permissions.checks, 'read')
  // Readiness cannot invalidate identical codebase inputs.
  assert.ok(!workflow.on.pull_request.types.includes('ready_for_review'))
})

// The application-wide steps of the codebase check run in full unless the
// classifier proved a bounded class for a pull request. The gate is written so
// that an absent, unknown, or failed classification leaves the full suite: the
// envelope is an efficiency input, and its failure mode must be the validation
// that ran before the envelope existed.
const BOUNDED_CODEBASE_STEPS = [
  'Build packages for typecheck (turbo)',
  'Check Prisma schema sync drift',
  'Check linting',
  'Check linting (Biome, advisory)',
  'Check typescript types',
  'Check unused code and dependencies (knip, advisory)',
]

// GitHub resolves a missing step or output to an empty string. Modelling that
// lets the test prove the gate fails open even when the classification step no
// longer exists.
const MISSING_STEP_OUTPUTS = new Proxy(
  {},
  { get: () => ({ outputs: new Proxy({}, { get: () => '' }) }) }
)

test('the bounded codebase check narrows only for a proven pull-request class', () => {
  const workflow = readWorkflow('check.yml')
  const suite = workflow.jobs['check-suite']
  // The narrowing gates run unless the class is the bounded decision; the
  // announcement step names the same decision from the other side.
  const gated = suite.steps.filter((step) =>
    /steps\.classify\.outputs\.codebase_check != 'bounded'/.test(
      String(step.if ?? '')
    )
  )

  assert.deepEqual(
    gated.map((step) => step.name).sort(),
    [...BOUNDED_CODEBASE_STEPS].sort(),
    'every application-wide step of the codebase check must carry the class gate'
  )

  const pullRequest = { event_name: 'pull_request' }
  const push = { event_name: 'push' }
  const classOutput = (value) => ({
    classify: { outputs: { codebase_check: value } },
  })

  for (const step of gated) {
    for (const [context, steps, expected] of [
      ['a missing classification step', MISSING_STEP_OUTPUTS, true],
      ['an empty class output', classOutput(''), true],
      ['the full decision', classOutput('full'), true],
      ['the bounded decision', classOutput('bounded'), false],
    ]) {
      assert.equal(
        evaluateGate(step.if, pullRequest, {}, false, {}, steps),
        expected,
        step.name + ' with ' + context
      )
    }
    // A push validates a deployment candidate, so the class never narrows it.
    assert.equal(
      evaluateGate(step.if, push, {}, false, {}, classOutput('bounded')),
      true,
      step.name + ' on a push'
    )
  }

  const classify = suite.steps.find((step) => step.id === 'classify')
  assert.ok(classify, 'the suite must classify the changed paths')
  assert.equal(classify.uses, './.github/actions/change-envelope')
  assert.equal(
    classify.with['receipt-path'],
    'minimum-validation-classification.json'
  )

  // The envelope adapter owns the records and the fail-open policy, so a lane
  // cannot classify a different diff or turn a helper error into a blocked
  // required context.
  const envelope = YAML.parse(
    fs.readFileSync(
      path.join(root, '.github/actions/change-envelope/action.yml'),
      'utf8'
    )
  )
  const records = envelope.runs.steps.find((step) => step.id === 'records')
  assert.equal(records.uses, './.github/actions/changed-paths')
  assert.equal(records.with.pattern, '.')
  const classifyScript = envelope.runs.steps.find(
    (step) => step.id === 'classify'
  ).run
  assert.match(classifyScript, /minimum-validation-class\.cjs/)
  assert.match(classifyScript, /name-status-z/)
  assert.match(classifyScript, /::warning::/)
  assert.doesNotMatch(classifyScript, /exit 1/)
  // Every decision a lane reads has to be declared as an action output.
  assert.deepEqual(Object.keys(envelope.outputs).sort(), [
    'change_class',
    'change_class_reason',
    'changed_path_count',
    'codebase_check',
    'playwright',
    'static_analysis',
  ])

  const receipt = suite.steps.find(
    (step) => step.uses === 'actions/upload-artifact@v4'
  )
  assert.equal(receipt.with.name, 'minimum-validation-classification')

  const announcement = suite.steps.find(
    (step) => step.name === 'Report the bounded codebase check'
  )
  assert.equal(
    evaluateGate(
      announcement.if,
      pullRequest,
      {},
      false,
      {},
      classOutput('bounded')
    ),
    true
  )
  assert.equal(
    evaluateGate(
      announcement.if,
      pullRequest,
      {},
      false,
      {},
      MISSING_STEP_OUTPUTS
    ),
    false,
    'the bounded announcement must never claim a class that was not proven'
  )
})

test('shared OCR qualification covers callers and its orchestrator, and runs for an unproven diff', () => {
  const steps = readWorkflow('check.yml').jobs['check-suite'].steps
  const selector = steps.find((step) => step.id === 'ocr_shared')
  assert.equal(selector.uses, './.github/actions/changed-paths')
  const pattern = new RegExp(selector.with.pattern)
  for (const file of [
    '.github/actions/ocr-review/action.yml',
    '.github/scripts/ocr-controller.test.cjs',
    '.github/open-code-review/runtime-manifest.json',
    '.agents/skills/ocr-reviewer/SKILL.md',
    '.github/workflows/check-ocr-review.yml',
    '.github/workflows/check.yml',
  ])
    assert.equal(pattern.test(file), true, file)
  for (const file of [
    '.github/workflows/check-ocr-final-review.yml',
    'apps/chat/src/proxy.ts',
    'docs/ocr-runtime.md',
  ])
    assert.equal(pattern.test(file), false, file)
  const qualification = steps.find((step) =>
    step.run?.includes('export OCR_REQUIRE_STOCK_BINARY=1')
  )
  for (const should_run of ['false', 'true', undefined]) {
    assert.equal(
      evaluateGate(
        qualification.if,
        {},
        {},
        false,
        {},
        { ocr_shared: { outputs: { should_run } } }
      ),
      should_run !== 'false'
    )
  }
})

test('OCR engine qualification only runs for related paths or an unproven diff', () => {
  const steps = readWorkflow('check.yml').jobs['check-suite'].steps
  const selector = steps.find((step) => step.id === 'ocr_engine')
  assert.equal(selector.uses, './.github/actions/changed-paths')
  const pattern = new RegExp(selector.with.pattern)
  for (const file of [
    '.github/scripts/install-patched-ocr.cjs',
    '.github/scripts/ocr-draft-review.cjs',
    '.github/scripts/ocr-draft-review.test.cjs',
    '.github/scripts/ocr-mistral-adapter.cjs',
    '.github/scripts/ocr-runtime-config.cjs',
    '.github/scripts/ocr-review-shared.cjs',
    '.github/scripts/ocr-review-tools.cjs',
    '.github/actions/ocr-review/action.yml',
    '.github/workflows/check-execution.yml',
    '.github/open-code-review/ocr-compression.patch',
    '.github/open-code-review/ocr-second-pass.patch',
    '.github/workflows/check.yml',
    '.github/workflows/check-ocr-final-review.yml',
  ])
    assert.equal(pattern.test(file), true, file)
  for (const file of ['apps/chat/src/proxy.ts', 'docs/ci-and-deployment.md']) {
    assert.equal(pattern.test(file), false, file)
  }
  for (const name of [
    'Set up pinned OCR build toolchain',
    'Qualify the pinned OCR compression engine',
    'Qualify the pinned draft review engine',
  ]) {
    const gate = steps.find((step) => step.name === name).if
    assert.equal(
      evaluateGate(
        gate,
        {},
        {},
        false,
        {},
        { ocr_engine: { outputs: { should_run: 'false' } } }
      ),
      false
    )
    for (const should_run of ['true', undefined]) {
      assert.equal(
        evaluateGate(
          gate,
          {},
          {},
          false,
          {},
          { ocr_engine: { outputs: { should_run } } }
        ),
        true
      )
    }
  }
})

test('draft qualification runs the whole draft suite with the binary it just built', (t) => {
  const steps = readWorkflow('check.yml').jobs['check-suite'].steps
  const qualify = steps.find((step) => step.run?.includes('qualify-draft'))
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-qualification-'))
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }))

  const scripts = path.join(temp, '.github/scripts')
  fs.mkdirSync(scripts, { recursive: true })
  // Only the installed executable and suite are synthetic. Run the CI shell verbatim.
  fs.writeFileSync(
    path.join(scripts, 'install-patched-ocr.cjs'),
    `
    const fs = require('node:fs')
    const path = require('node:path')
    require('node:assert/strict').equal(process.argv[2], 'qualify-draft')
    fs.mkdirSync(process.argv[3], { recursive: true })
    fs.writeFileSync(path.join(process.argv[3], 'ocr'), 'built draft binary')
  `
  )
  const suite = path.join(scripts, 'ocr-draft-review.test.cjs')
  fs.writeFileSync(
    suite,
    `
    require('node:test')('qualification witness', () => {
      const fs = require('node:fs')
      const assert = require('node:assert/strict')
      assert.ok(!process.execArgv.some((arg) => /^--test-(name-pattern|skip-pattern|only|shard)(=|$)/.test(arg)))
      assert.equal(process.env.OCR_REQUIRE_DRAFT_BINARY, '1')
      assert.equal(fs.readFileSync(process.env.OCR_TEST_DRAFT_BINARY, 'utf8'), 'built draft binary')
      fs.writeFileSync('suite-ran', '1')
    })
  `
  )
  execFileSync('bash', ['-eu', '-c', qualify.run], {
    cwd: temp,
    env: { PATH: process.env.PATH, RUNNER_TEMP: temp },
  })
  assert.ok(fs.existsSync(path.join(temp, 'suite-ran')))
})

test('trusted priority envelopes are exact acyclic derivatives and required wrappers reject missing results', () => {
  const { generate, TERMINALS } = require('./priority-ci-workflows.cjs')
  generate(root)
  for (const [file, terminal] of Object.entries(TERMINALS)) {
    const caller = readWorkflow(file)
    const child = readWorkflow(file.replace('.yml', '-execution.yml'))
    assert.deepEqual(Object.keys(child.on), ['workflow_call'])
    assert.equal(child.concurrency, undefined)
    assert.equal(child.jobs['priority-execution'], undefined)
    assert.equal(child.jobs['priority-status'], undefined)
    assert.match(
      caller.jobs['priority-execution'].uses,
      new RegExp(
        `^uzh-bf/klicker-uzh/\\.github/workflows/${file.replace('.yml', '-execution\\.yml')}@[a-f0-9]{40}$`
      )
    )
    const report = caller.jobs['priority-status']
    assert.match(report.if, /always\(\)/)
    const step = report.steps[0]
    assert.equal(
      evaluateGate(
        step.if,
        { event: { action: 'labeled' } },
        { 'priority-execution': { outputs: { run_label_event: 'false' } } }
      ),
      false
    )
    assert.equal(
      evaluateGate(step.if, { event: { action: 'synchronize' } }, {}),
      true
    )
    assert.equal(
      step.env.EXECUTION_RESULT,
      '${{ needs.priority-execution.result }}'
    )
    assert.equal(
      step.env.REQUIRED_RESULT,
      '${{ needs.priority-execution.outputs.required_result }}'
    )
    assert.equal(
      step.run,
      'test "$EXECUTION_RESULT" = success && test "$REQUIRED_RESULT" = success'
    )
    const producer = child.jobs[terminal]
    assert.equal(producer.steps.at(-1).if, 'always()')
    assert.equal(producer.steps.at(-1).env.TERMINAL_RESULT, '${{ job.status }}')
    assert.equal(
      child.on.workflow_call.outputs.required_result.value,
      '${{ jobs.' + terminal + '.outputs.required_result }}'
    )
  }
})

test('executor generation rejects missing or remapped admission outputs', () => {
  const { execution } = require('./priority-ci-workflows.cjs')
  const source = readWorkflow('check.yml')
  assert.doesNotThrow(() => execution(YAML.stringify(source), 'check'))
  for (const output of [
    'admitted',
    'run_label_event',
    'run_attempt',
    'job_timeout',
    'runner_x64',
    'runner_build',
    'runner_arm',
  ]) {
    for (const value of [undefined, '${{ steps.other.outputs.result }}']) {
      const changed = structuredClone(source)
      if (value === undefined)
        delete changed.jobs['priority-route'].outputs[output]
      else changed.jobs['priority-route'].outputs[output] = value
      assert.throws(
        () => execution(YAML.stringify(changed), 'check'),
        /canonical priority-route must map its .* output/
      )
    }
  }
})

test('regenerated executors cannot hide stale or mutable published execution refs', (t) => {
  const { generate, TERMINALS } = require('./priority-ci-workflows.cjs')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'priority-parity-'))
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }))
  const directory = path.join(fixture, '.github/workflows')
  fs.mkdirSync(directory, { recursive: true })
  const pinned = new Map()
  for (const file of Object.keys(TERMINALS)) {
    for (const name of [file, file.replace('.yml', '-execution.yml')]) {
      const source = fs.readFileSync(
        path.join(root, '.github/workflows', name),
        'utf8'
      )
      fs.writeFileSync(path.join(directory, name), source)
      if (name.endsWith('-execution.yml')) pinned.set(name, source)
    }
  }
  const readPinned = (_ref, file) => pinned.get(file)
  assert.doesNotThrow(() => generate(fixture, false, readPinned))

  const file = path.join(directory, 'test-unit.yml')
  const workflow = YAML.parse(fs.readFileSync(file, 'utf8'))
  workflow.jobs['test-unit-status'].steps.push({ run: 'exit 1' })
  fs.writeFileSync(file, YAML.stringify(workflow))
  generate(fixture, true)
  assert.throws(
    () => generate(fixture, false, readPinned),
    /pinned priority workflow differs: test-unit.yml/
  )

  workflow.jobs['priority-execution'].uses =
    'uzh-bf/klicker-uzh/.github/workflows/test-unit-execution.yml@v3'
  fs.writeFileSync(file, YAML.stringify(workflow))
  generate(fixture, true)
  assert.throws(
    () => generate(fixture, false, readPinned),
    /priority workflow requires an exact executor SHA: test-unit.yml/
  )
})

test('an executor pin survives a squash merge and deletion with remote retention', (t) => {
  const { generate, TERMINALS } = require('./priority-ci-workflows.cjs')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'priority-pin-'))
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }))
  const origin = path.join(fixture, 'origin.git')
  const checkout = path.join(fixture, 'checkout')
  fs.mkdirSync(checkout)
  const git = (...args) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.invalid',
        ...args,
      ],
      { cwd: checkout, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trimEnd()

  git('init', '--bare', origin)
  git('init', '--initial-branch=v3')
  git('remote', 'add', 'origin', origin)
  git('commit', '--allow-empty', '-m', 'base')
  git('push', 'origin', 'v3')
  git('switch', '-c', 'task')
  const directory = path.join(checkout, '.github/workflows')
  fs.mkdirSync(directory, { recursive: true })
  for (const file of Object.keys(TERMINALS)) {
    const executor = file.replace('.yml', '-execution.yml')
    fs.copyFileSync(
      path.join(root, '.github/workflows', executor),
      path.join(directory, executor)
    )
  }
  git('add', '.github/workflows')
  git('commit', '-m', 'executor')
  const sha = git('rev-parse', 'HEAD')
  const tag = `priority-ci-executor-${sha}`
  const writeCallers = (ref) => {
    for (const file of Object.keys(TERMINALS)) {
      const workflow = readWorkflow(file)
      workflow.jobs['priority-execution'].uses =
        `uzh-bf/klicker-uzh/.github/workflows/${file.replace('.yml', '-execution.yml')}@${ref}`
      fs.writeFileSync(path.join(directory, file), YAML.stringify(workflow))
    }
  }
  git('push', 'origin', 'task')
  writeCallers(sha)
  assert.throws(
    () => generate(checkout),
    /pinned priority workflow is not retained/
  )

  git('tag', '-a', '-m', 'retain executor', tag, sha)
  git('push', 'origin', `refs/tags/${tag}`)
  assert.doesNotThrow(() => generate(checkout))
  git('add', '.github/workflows')
  git('commit', '-m', 'pin executor')
  git('switch', 'v3')
  git('merge', '--squash', 'task')
  git('commit', '-m', 'squash task')
  git('push', 'origin', 'v3', ':refs/heads/task')
  const fresh = path.join(fixture, 'fresh')
  git(
    'clone',
    '--no-local',
    '--single-branch',
    '--no-tags',
    '-b',
    'v3',
    origin,
    fresh
  )
  assert.throws(() => git('-C', fresh, 'cat-file', '-e', sha))
  assert.doesNotThrow(() => generate(fresh))

  const squash = git('rev-parse', 'HEAD')
  git('push', 'origin', `+${squash}:refs/tags/${tag}`)
  assert.throws(
    () => generate(checkout),
    /pinned priority workflow is not retained/
  )
  writeCallers(squash)
  assert.doesNotThrow(() => generate(checkout))
  git('add', '.github/workflows')
  git('commit', '-m', 'pin protected history')
  git('push', 'origin', 'v3')
  const shallow = path.join(fixture, 'shallow')
  git(
    'clone',
    '--no-local',
    '--depth=1',
    '--no-tags',
    '-b',
    'v3',
    origin,
    shallow
  )
  git('-C', shallow, 'fetch', '--no-tags', 'origin', squash)
  assert.throws(
    () => generate(shallow),
    /cannot verify retention .* shallow checkout/
  )

  git('push', 'origin', `${sha}:refs/heads/v3-ai`)
  writeCallers(sha)
  assert.doesNotThrow(() => generate(checkout))
})

test('local pin validation finds Git in a nonstandard absolute PATH entry', {
  skip: process.platform === 'win32',
}, (t) => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'priority-git-'))
  t.after(() => fs.rmSync(bin, { recursive: true, force: true }))
  fs.writeFileSync(path.join(bin, 'git'), '#!/bin/sh\nexit 79\n', {
    mode: 0o755,
  })
  const command = `
      try {
        require(process.argv[1]).generate(process.cwd())
      } catch (error) {
        process.exitCode = error.cause?.status ?? 1
      }
    `
  assert.throws(
    () =>
      execFileSync(
        process.execPath,
        ['-e', command, require.resolve('./priority-ci-workflows.cjs')],
        {
          cwd: root,
          env: { ...process.env, PATH: bin, GITHUB_ACTIONS: '' },
          stdio: ['ignore', 'pipe', 'pipe'],
          timeout: 10_000,
        }
      ),
    (error) => error.status === 79
  )
})

test('every discovered priority compute consumer honors the canary duration and existing defaults', () => {
  const files = Object.keys(PRIORITY_CONSUMERS)
  for (const file of files) {
    for (const name of [file, file.replace('.yml', '-execution.yml')]) {
      const workflow = readWorkflow(name)
      const consumers = Object.entries(workflow.jobs).filter(([, job]) =>
        JSON.stringify(job['runs-on'] ?? '').includes(
          'priority-route.outputs.runner'
        )
      )
      assert.ok(consumers.length > 0, name)
      for (const [id, job] of consumers) {
        const paidDefault =
          file === 'check-gitleaks.yml'
            ? 15
            : file === 'test-intl-production.yml'
              ? 30
              : 60
        const hostedDefault = file === 'test-intl-production.yml' ? 30 : 360
        for (const job_timeout of ['', '1', '7', '15']) {
          for (const admitted of ['true', 'false']) {
            const actual = evaluateGate(
              job['timeout-minutes'],
              priorityContext(),
              {
                'priority-route': { outputs: { admitted, job_timeout } },
              }
            )
            const expected =
              admitted === 'true'
                ? job_timeout
                  ? Number(job_timeout)
                  : paidDefault
                : hostedDefault
            assert.equal(actual, expected, name + '/' + id)
            assert.ok(
              actual <= (admitted === 'true' ? paidDefault : hostedDefault)
            )
          }
        }
      }
      assert.equal(
        workflow.jobs['priority-route'].outputs.job_timeout,
        '${{ steps.route.outputs.job_timeout }}'
      )
    }
  }
  const action = YAML.parse(
    fs.readFileSync(
      path.join(root, '.github/actions/priority-ci-route/action.yml'),
      'utf8'
    )
  )
  assert.equal(
    action.runs.steps[0].env.PRIORITY_CANARY_JOB_TIMEOUT_MINUTES,
    '${{ vars.PRIORITY_CI_CANARY_JOB_TIMEOUT_MINUTES }}'
  )
  assert.equal(
    action.outputs.job_timeout.value,
    '${{ steps.route.outputs.job_timeout }}'
  )
})
