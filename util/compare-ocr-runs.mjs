// Compare recorded GitHub Actions evidence without running either review again.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import adapter from '../.github/scripts/ocr-mistral-adapter.cjs'

const isSha = (value) =>
  typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const count = (n) => Number.isSafeInteger(n) && n >= 0
const digits = (s) => (/^\d+$/.test(s) && count(Number(s)) ? Number(s) : null)
const money = (n) => Number(n.toFixed(6))
function requireEvidence(ok, message) {
  if (!ok) throw new Error(message)
}

function command(program, args) {
  try {
    return execFileSync(program, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 48 * 1024 * 1024,
      timeout: 120000,
    })
  } catch {
    throw new Error(
      program === 'gh'
        ? 'GitHub evidence unavailable. Check gh access and log/artifact retention.'
        : 'Cannot read diagnostic archive.'
    )
  }
}
const api = (path, paginate = false) =>
  command('gh', [
    'api',
    '--method',
    'GET',
    '--allow-escape-sequences',
    ...(paginate ? ['--paginate', '--slurp'] : []),
    path,
  ])
const json = (s) => {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}

const logFields = new Set([
  'HEAD_SHA',
  'REVIEW_FROM',
  'PR_NUMBER',
  'REVIEW_RANGES',
  'REVIEW_MODE',
  'STACK_IDENTITY_DIGEST',
  'ADAPTER_RECEIPTS',
  'PREFLIGHT_RECEIPTS',
  'TOPOLOGY_RECEIPTS',
])

function collectField(fields, text) {
  const entry = /^ {2}([A-Z_]+): (.*)$/.exec(text)
  if (!entry || !logFields.has(entry[1])) return
  const [, key, value] = entry
  fields.set(key, fields.has(key) && fields.get(key) !== value ? null : value)
}

function parseLog(log) {
  const fields = new Map()
  const progress = []
  const diagnostics = []
  let inEnv = false
  for (const line of log.split(/\r?\n/)) {
    const m = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) (.*)$/.exec(line)
    if (!m) continue
    const [, time, text] = m
    if (text === 'env:') {
      inEnv = true
      continue
    }
    if (text === '##[endgroup]') inEnv = false
    if (inEnv) collectField(fields, text)
    if (text.startsWith('OCR progress event='))
      progress.push({
        time: Date.parse(time),
        event: text.slice('OCR progress event='.length),
      })
    if (text.startsWith('{"schema":"ocr-result-diagnostic/v1"')) {
      const record = json(text)
      if (record) diagnostics.push(record)
    }
  }
  return { field: (k) => fields.get(k), progress, diagnostics }
}

function reviewedInput(run, scope, identity, field) {
  const repository = run.repository.full_name
  const draft = scope === 'draft'
  const pr = draft ? identity?.number : digits(field('PR_NUMBER'))
  const head = draft ? identity?.head : field('HEAD_SHA')
  const from = draft ? identity?.from : field('REVIEW_FROM')
  requireEvidence(
    count(pr) && pr > 0 && isSha(head),
    'Missing frozen PR identity.'
  )
  if (draft)
    requireEvidence(
      identity.schema === 'ocr-action-context/v1' &&
        identity.repository === repository &&
        run.head_sha === head &&
        (!run.pull_requests?.length ||
          run.pull_requests.some((p) => p.number === pr)),
      'Draft identity disagrees with the producing run.'
    )
  let ranges = [{ from, to: head }]
  let stack = null
  if (scope === 'stack') {
    stack = field('STACK_IDENTITY_DIGEST')
    requireEvidence(
      /^[a-f0-9]{64}$/.test(stack),
      'Missing frozen stack identity.'
    )
    if (field('REVIEW_MODE') === 'incremental') {
      const layers = json(field('REVIEW_RANGES'))
      requireEvidence(
        from === 'per-layer' && Array.isArray(layers) && layers.length > 0,
        'Missing frozen stack ranges.'
      )
      ranges = layers.map((l) => ({
        layer: l?.layer_number,
        from: l?.base_sha,
        to: l?.head_sha,
      }))
      requireEvidence(
        ranges.every((r) => count(r.layer) && r.layer > 0),
        'Invalid stack layer.'
      )
    } else
      requireEvidence(field('REVIEW_MODE') === 'full', 'Unknown stack mode.')
  }
  requireEvidence(
    ranges.every((r) => isSha(r.from) && isSha(r.to)),
    'Missing frozen review range.'
  )
  return { repository, pr, head, ranges, stack }
}

function coverage(record) {
  const keys = ['selected', 'completed', 'failed', 'reused', 'waived']
  if (
    record?.schema !== 'ocr-result-diagnostic/v1' ||
    record.status === 'rejected' ||
    record.rejection != null ||
    !keys.every((k) => count(record[k])) ||
    !['complete', 'partial', 'failed', 'skipped', 'unknown'].includes(
      record.observed_status
    )
  )
    return null
  return {
    status: record.observed_status,
    ...Object.fromEntries(keys.map((k) => [k, record[k]])),
  }
}

// Each stack range emits a resume plan. A successful resume replaces the
// partial result for that range, so its initial counts must not be added again.
function stackCoverage(diagnostics, rangeCount) {
  const ranges = []
  for (const record of diagnostics) {
    if (record.command === 'plan-ocr-resume') ranges.push(record)
    if (record.command === 'merge-ocr-resume') {
      if (ranges.at(-1)?.status !== 'partial') return null
      ranges[ranges.length - 1] = record
    }
  }
  const rows = ranges.map(coverage)
  if (rows.length !== rangeCount || rows.some((row) => !row)) return null
  const total = {
    status: rows.every((row) => row.status === 'complete')
      ? 'complete'
      : 'partial',
  }
  for (const key of ['selected', 'completed', 'failed', 'reused', 'waived'])
    total[key] = rows.reduce((n, row) => n + row[key], 0)
  return total
}

function timing(progress, job) {
  const starts = progress.filter((p) => p.event.startsWith('review_started '))
  const exits = progress.filter((p) => p.event.startsWith('process_exited '))
  const first = starts[0]?.time
  const finding = progress.find(
    (p) => p.event === 'tool_completed tool=code_comment' && p.time >= first
  )
  const passStarts = progress.filter((p) => p.event === 'second_pass_started')
  const passEnds = progress.filter((p) => p.event === 'second_pass_completed')
  const secondPassMs =
    passStarts.length === 1 && passEnds.length === 1
      ? passEnds[0].time - passStarts[0].time
      : null
  const elapsed = exits.map((p) =>
    Number(/ elapsed_ms=(\d+)$/.exec(p.event)?.[1])
  )
  const jobMs = Date.parse(job.completed_at) - Date.parse(job.started_at)
  return {
    job_seconds: count(jobMs) ? jobMs / 1000 : null,
    review_process_seconds:
      exits.length && starts.length === exits.length && elapsed.every(count)
        ? elapsed.reduce((a, b) => a + b, 0) / 1000
        : null,
    first_finding_seconds: finding ? (finding.time - first) / 1000 : null,
    second_pass_seconds: count(secondPassMs) ? secondPassMs / 1000 : null,
    second_pass_started:
      passStarts.length || passEnds.length ? passStarts.length : null,
    second_pass_completed:
      passStarts.length || passEnds.length ? passEnds.length : null,
  }
}

function advisorOutcomes(brokers, expectedAttempts) {
  const outcomes = brokers.flatMap((b) => b?.attempt_outcomes ?? [])
  if (
    !brokers.every(
      (b) =>
        b?.schema === 'ocr-review-tools/v1' && Array.isArray(b.attempt_outcomes)
    ) ||
    !count(expectedAttempts) ||
    outcomes.length !== expectedAttempts ||
    !outcomes.every(
      (o, i) =>
        o?.attempt === i + 1 &&
        ['completed', 'failed'].includes(o.outcome) &&
        typeof o.dispatched === 'boolean' &&
        (o.outcome !== 'completed' || o.dispatched)
    ) ||
    !brokers.every(
      (b) =>
        b.completed ===
          b.attempt_outcomes.filter((o) => o.outcome === 'completed').length &&
        b.failed ===
          b.attempt_outcomes.filter((o) => o.outcome === 'failed').length
    )
  )
    return null
  return {
    attempted: outcomes.length,
    dispatched: outcomes.filter((o) => o.dispatched).length,
    usable: outcomes.filter((o) => o.outcome === 'completed').length,
    output_truncated: outcomes.filter(
      (o) =>
        o.stage === 'advice' && o.outcome === 'failed' && o.reason === 'length'
    ).length,
  }
}

function reportedCost(text, expected, provider) {
  if (!Object.values(expected).every(count)) return null
  // The producer's estimator validates provider, model, usage and cache counters.
  const report = adapter.buildCostReport(text ?? '', expected, provider)
  const priced = report.estimate ?? report.reportedResponseEstimate
  return (
    priced && {
      usd: priced.withCache,
      unpriced_attempts: priced.unpriced_attempts ?? 0,
    }
  )
}

function frozenFields(field, stackStartLog) {
  // Publication can be skipped after a failed stack pass. Its start job
  // already froze the PR and layer identities before review execution.
  if (stackStartLog === undefined) return field
  const frozen = parseLog(stackStartLog).field
  for (const key of ['HEAD_SHA', 'PR_NUMBER', 'STACK_IDENTITY_DIGEST']) {
    requireEvidence(
      frozen(key) && (field(key) === undefined || field(key) === frozen(key)),
      'Stack start and review jobs disagree on frozen identity.'
    )
  }
  requireEvidence(
    frozen('HEAD_SHA') === field('HEAD_SHA'),
    'Missing producing stack head.'
  )
  return (key) =>
    ['PR_NUMBER', 'STACK_IDENTITY_DIGEST'].includes(key)
      ? frozen(key)
      : field(key)
}

function reviewCoverage(scope, file, input, identity, diagnostics) {
  if (scope === 'stack') return stackCoverage(diagnostics, input.ranges.length)
  if (scope === 'individual') {
    const validation = diagnostics.findLast(
      (record) => record.command === 'validate-ocr-result'
    )
    const outcome =
      validation ??
      diagnostics.findLast(
        (record) => record.command === 'diagnose-ocr-failure'
      )
    return coverage(outcome)
  }
  const outcome = json(file('draft-ai-review-outcome.json'))
  if (
    outcome?.head_sha !== input.head ||
    outcome.command !== 'draft' ||
    outcome.policy_sha !== identity?.policy
  )
    return null
  return coverage(outcome)
}

function readAdvice(draft, file, advisorPath, lifetimes, expectation) {
  if (draft) {
    const broker = json(file('draft-ai-review-tools.json'))
    return advisorOutcomes([broker], broker?.attempted)
  }
  if (!count(lifetimes)) return null
  const latest = new Map()
  const lines = (file(advisorPath + '.tools.jsonl') ?? '')
    .trim()
    .split('\n')
    .filter(Boolean)
  for (const line of lines) {
    const r = json(line)
    if (
      r?.schema !== 'ocr-review-tools-receipt/v1' ||
      !count(r.lifetime_ordinal) ||
      r.lifetime_ordinal < 1 ||
      r.lifetime_ordinal > lifetimes
    ) {
      return null
    }
    latest.set(r.lifetime_ordinal, r.broker)
  }
  if (latest.size !== lifetimes) return null
  return advisorOutcomes(
    [...latest.values()],
    expectation.attempted ?? (lifetimes === 0 ? 0 : null)
  )
}

function compareCost(scope, prefix, field, file, advisorPath, lifetimes) {
  const expected =
    scope === 'draft'
      ? { adapter: 1 }
      : {
          adapter: digits(field('ADAPTER_RECEIPTS')),
          preflight: digits(field('PREFLIGHT_RECEIPTS')),
        }
  if (scope === 'stack') expected.topology = digits(field('TOPOLOGY_RECEIPTS'))
  const main = reportedCost(
    file(prefix + '-adapter-diagnostics.jsonl'),
    expected,
    'moat-flash'
  )
  const advisor = reportedCost(
    file(advisorPath),
    { adapter: lifetimes },
    'moat-advisor'
  )
  const subtotal = main && advisor ? money(main.usd + advisor.usd) : null
  const unpriced =
    main && advisor ? main.unpriced_attempts + advisor.unpriced_attempts : null
  return {
    reviewer_reported_usd: main ? money(main.usd) : null,
    advisor_reported_usd: advisor ? money(advisor.usd) : null,
    reported_responses_usd: subtotal,
    unpriced_attempts: unpriced,
    estimated_total_usd: unpriced === 0 ? subtotal : null,
  }
}

export function summarize(run, job, scope, log, file, stackStartLog) {
  const { field, progress, diagnostics } = parseLog(log)
  const draft = scope === 'draft'
  const identity = draft ? json(file('ocr-runtime-identity.json')) : null
  const input = reviewedInput(
    run,
    scope,
    identity,
    frozenFields(field, stackStartLog)
  )
  const prefix = {
    draft: 'draft-ai-review',
    stack: 'final-ai-stack',
    individual: 'final-ai-review',
  }[scope]
  const advisorPath = prefix + '-advisor-diagnostics.jsonl'
  const expectation = json(
    file(
      draft
        ? prefix + '-advisor-expectations.json'
        : advisorPath + '.expected.json'
    )
  )
  const expectationSchema = draft
    ? 'ocr-review-advisor-expectations/v1'
    : 'ocr-advisor-expectations/v1'
  const lifetimes =
    expectation?.schema === expectationSchema
      ? expectation.expected_receipts
      : null
  return {
    input,
    run: run.id,
    attempt: run.run_attempt,
    scope,
    conclusion: job.conclusion,
    runtime_revision: isSha(identity?.runtime_revision)
      ? identity.runtime_revision
      : null,
    coverage: reviewCoverage(scope, file, input, identity, diagnostics),
    timing: timing(progress, job),
    advisor: readAdvice(draft, file, advisorPath, lifetimes, expectation),
    observed_advisor_tool_completions: progress.length
      ? progress.filter(
          (p) => p.event === 'tool_completed tool=ask_review_advisor'
        ).length
      : null,
    cost: compareCost(scope, prefix, field, file, advisorPath, lifetimes),
  }
}

export function compare(first, second) {
  requireEvidence(
    JSON.stringify(first.input) === JSON.stringify(second.input),
    'Comparison refused: repository, PR, head, reviewed range or stack snapshot differs.'
  )
  const delta = (a, b) =>
    Number.isFinite(a) && Number.isFinite(b) ? money(b - a) : null
  return {
    reviewed: first.input,
    runs: [first, second].map(({ input, ...metrics }) => metrics),
    change: {
      completed_items: delta(
        first.coverage?.completed,
        second.coverage?.completed
      ),
      first_finding_seconds: delta(
        first.timing.first_finding_seconds,
        second.timing.first_finding_seconds
      ),
      review_process_seconds: delta(
        first.timing.review_process_seconds,
        second.timing.review_process_seconds
      ),
      usable_advice: delta(first.advisor?.usable, second.advisor?.usable),
      reported_responses_usd: delta(
        first.cost.reported_responses_usd,
        second.cost.reported_responses_usd
      ),
      estimated_total_usd: delta(
        first.cost.estimated_total_usd,
        second.cost.estimated_total_usd
      ),
    },
  }
}

function load(repo, id, dir) {
  const root = 'repos/' + repo + '/actions'
  const run = json(api(root + '/runs/' + id))
  requireEvidence(
    run?.id === id &&
      run.repository?.full_name?.toLowerCase() === repo.toLowerCase() &&
      run.status === 'completed' &&
      count(run.run_attempt) &&
      run.run_attempt > 0,
    'Expected a completed run in the requested repository.'
  )
  const draft =
    run.path === '.github/workflows/check-ocr-review.yml' &&
    run.event === 'pull_request_target'
  requireEvidence(
    draft ||
      (run.path === '.github/workflows/check-ocr-final-review.yml' &&
        run.event === 'issue_comment'),
    'Unsupported OCR workflow or event.'
  )
  const attemptJobs = json(
    api(
      root +
        '/runs/' +
        id +
        '/attempts/' +
        run.run_attempt +
        '/jobs?per_page=100',
      true
    )
  ).flatMap((page) => page.jobs)
  const jobs = attemptJobs.filter(
    (j) =>
      (draft
        ? j.name === 'ocr-review'
        : ['review', 'review_stack'].includes(j.name)) &&
      j.conclusion !== 'skipped'
  )
  requireEvidence(
    jobs.length === 1,
    'Expected one producing OCR job for this attempt.'
  )
  const [job] = jobs
  const scope = {
    'ocr-review': 'draft',
    review: 'individual',
    review_stack: 'stack',
  }[job.name]
  const name =
    (draft
      ? 'draft-ai-review-adapter-diagnostics'
      : 'final-ai-' + scope + '-execution') +
    '-' +
    id +
    '-' +
    run.run_attempt
  const artifacts = json(
    api(root + '/runs/' + id + '/artifacts?per_page=100', true)
  )
    .flatMap((p) => p.artifacts)
    .filter((a) => a.name === name && !a.expired)
  requireEvidence(artifacts.length <= 1, 'Ambiguous diagnostics artifact.')
  const zip = join(dir, String(id) + '.zip')
  let names = []
  if (artifacts.length) {
    requireEvidence(
      artifacts[0].size_in_bytes <= 48 * 1024 * 1024,
      'Diagnostics archive exceeds size limit.'
    )
    writeFileSync(zip, api(root + '/artifacts/' + artifacts[0].id + '/zip'), {
      mode: 0o600,
    })
    names = command('unzip', ['-Z1', zip]).toString().trimEnd().split('\n')
  } else if (draft)
    throw new Error(
      'Frozen draft identity artifact missing or expired for run ' + id + '.'
    )
  const read = (name) => {
    if (!names.includes(name)) return null
    requireEvidence(
      names.indexOf(name) === names.lastIndexOf(name),
      'Duplicate diagnostic file.'
    )
    return command('unzip', ['-p', zip, name]).toString()
  }
  const logs = (job) => api(root + '/jobs/' + job.id + '/logs').toString()
  let stackStartLog
  if (scope === 'stack') {
    const starts = attemptJobs.filter(
      (j) => j.name === 'start_stack' && j.conclusion === 'success'
    )
    requireEvidence(
      starts.length === 1,
      'Missing frozen stack start job for this attempt.'
    )
    stackStartLog = logs(starts[0])
  }
  return summarize(run, job, scope, logs(job), read, stackStartLog)
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [a, b, repo = 'uzh-bf/klicker-uzh', ...extra] = process.argv.slice(2)
  let dir
  try {
    requireEvidence(
      !extra.length &&
        /^[\w.-]+\/[\w.-]+$/.test(repo) &&
        !repo.split('/').some((part) => part === '.' || part === '..') &&
        [a, b].every((v) => digits(v) > 0) &&
        Number(a) !== Number(b),
      'Usage: node util/compare-ocr-runs.mjs FIRST_RUN_ID SECOND_RUN_ID [OWNER/REPO]'
    )
    dir = mkdtempSync(join(tmpdir(), 'ocr-comparison-'))
    console.log(
      JSON.stringify(
        compare(load(repo, Number(a), dir), load(repo, Number(b), dir)),
        null,
        2
      )
    )
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  } finally {
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
}
