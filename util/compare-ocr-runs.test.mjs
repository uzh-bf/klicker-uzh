import assert from 'node:assert/strict'
import test from 'node:test'
import { compare, summarize } from './compare-ocr-runs.mjs'

const head = 'a'.repeat(40)
const from = 'b'.repeat(40)
const policy = 'c'.repeat(40)
const repo = 'example/project'
const run = {
  id: 10,
  run_attempt: 1,
  repository: { full_name: repo },
  head_sha: head,
  pull_requests: [{ number: 3 }],
}
const job = {
  conclusion: 'success',
  started_at: '2026-01-01T00:00:00Z',
  completed_at: '2026-01-01T00:01:00Z',
}
const events = [
  '00 OCR progress event=review_started changed_files=2 reviewing_files=1',
  '10 OCR progress event=tool_completed tool=ask_review_advisor',
  '17 OCR progress event=tool_completed tool=code_comment',
  '20 OCR progress event=second_pass_started',
  '58 OCR progress event=second_pass_completed',
  '59 OCR progress event=process_exited exit_code=0 signaled=false spawn_failed=false elapsed_ms=59000',
]
  .map((line) => '2026-01-01T00:00:' + line.replace(' ', 'Z '))
  .join('\n')
function receipt(provider, model, attempts) {
  return {
    provider,
    model,
    schema_version: 1,
    prompt_tokens: 1000,
    cached_prompt_tokens: 100,
    uncached_prompt_tokens: 900,
    completion_tokens: 100,
    responses: 1,
    upstream_attempts: attempts,
    missing_usage: 0,
    missing_cache_usage: 0,
    invalid_cache_usage: 0,
    unfinished_requests: 0,
    cache_usage_responses: 1,
  }
}
function draft({
  base = policy,
  start = from,
  response = 'failed',
  tries = 2,
} = {}) {
  return {
    'ocr-runtime-identity.json': {
      schema: 'ocr-action-context/v1',
      repository: repo,
      number: 3,
      base,
      from: start,
      head,
      policy,
    },
    'draft-ai-review-outcome.json': {
      schema: 'ocr-result-diagnostic/v1',
      command: 'draft',
      head_sha: head,
      policy_sha: policy,
      observed_status: 'complete',
      selected: 1,
      completed: 1,
      reused: 0,
      failed: 0,
      waived: 0,
    },
    'draft-ai-review-tools.json': {
      schema: 'ocr-review-tools/v1',
      attempted: 1,
      failed: Number(response === 'failed'),
      completed: Number(response === 'completed'),
      attempt_outcomes: [
        {
          attempt: 1,
          outcome: response,
          reason: response === 'failed' ? 'length' : null,
          stage: 'advice',
          dispatched: true,
        },
      ],
    },
    'draft-ai-review-advisor-expectations.json': {
      schema: 'ocr-review-advisor-expectations/v1',
      expected_receipts: 1,
    },
    'draft-ai-review-adapter-diagnostics.jsonl': receipt(
      'moat-flash',
      'z-ai/glm-5.3-flash',
      tries
    ),
    'draft-ai-review-advisor-diagnostics.jsonl': receipt(
      'moat-advisor',
      'zai-org/GLM-5.3',
      1
    ),
  }
}
const reader = (docs) => (name) => JSON.stringify(docs[name]) ?? null
const readDraft = (docs) => summarize(run, job, 'draft', events, reader(docs))

test('compares the actual range across base advances and separates tool completion, advice and pricing', () => {
  const first = readDraft(draft())
  const second = readDraft(
    draft({ base: 'd'.repeat(40), response: 'completed', tries: 1 })
  )
  const comparison = compare(first, second)
  assert.equal(comparison.change.usable_advice, 1)
  assert.equal(first.observed_advisor_tool_completions, 1)
  assert.deepEqual(first.advisor, {
    attempted: 1,
    dispatched: 1,
    usable: 0,
    output_truncated: 1,
  })
  assert.equal(first.timing.first_finding_seconds, 17)
  assert.equal(first.timing.second_pass_seconds, 38)
  assert.equal(first.timing.review_process_seconds, 59)
  assert.equal(first.coverage.completed, 1)
  assert.equal(first.cost.unpriced_attempts, 1)
  assert.ok(first.cost.reported_responses_usd > 0)
  assert.equal(first.cost.estimated_total_usd, null)
  assert.equal(comparison.change.estimated_total_usd, null)
  assert.equal(
    second.cost.estimated_total_usd,
    second.cost.reported_responses_usd
  )
})
test('rejects mismatched ranges and unproven or conflicting draft identity', () => {
  const held = readDraft(draft())
  assert.throws(
    () => compare(held, readDraft(draft({ start: policy }))),
    /range/
  )
  const docs = draft()
  docs['ocr-runtime-identity.json'].head = policy
  assert.throws(() => readDraft(docs), /identity/)
  delete docs['ocr-runtime-identity.json']
  assert.throws(() => readDraft(docs), /identity/)
})
test('missing or malformed telemetry remains unknown', () => {
  const docs = draft()
  docs['draft-ai-review-tools.json'].attempt_outcomes = []
  docs['draft-ai-review-outcome.json'].head_sha = policy
  delete docs['draft-ai-review-advisor-expectations.json']
  const row = summarize(run, job, 'draft', '', reader(docs))
  assert.equal(row.coverage, null)
  assert.equal(row.advisor, null)
  assert.equal(row.cost.reported_responses_usd, null)
  assert.equal(row.timing.first_finding_seconds, null)
  assert.equal(row.timing.review_process_seconds, null)
})
const env = (fields) =>
  [
    'env:',
    ...Object.entries(fields).map(([k, v]) => '  ' + k + ': ' + v),
    '##[endgroup]',
  ]
    .map((s) => '2026-01-01T00:00:00Z ' + s)
    .join('\n')
test('comment reviews use frozen range inputs rather than the workflow commit', () => {
  const fields = { HEAD_SHA: head, REVIEW_FROM: from, PR_NUMBER: '3' }
  const read = (fields, scope) =>
    summarize(
      { ...run, head_sha: policy },
      job,
      scope,
      env(fields) + '\n' + events,
      reader({})
    )
  assert.deepEqual(read(fields, 'individual').input, readDraft(draft()).input)
  const stack = {
    ...fields,
    REVIEW_FROM: 'per-layer',
    REVIEW_MODE: 'incremental',
    STACK_IDENTITY_DIGEST: 'e'.repeat(64),
    REVIEW_RANGES: JSON.stringify([
      { layer_number: 1, base_sha: from, head_sha: head },
    ]),
  }
  const row = read(stack, 'stack')
  assert.equal(row.input.ranges[0].layer, 1)
  assert.throws(
    () =>
      compare(
        row,
        read({ ...stack, STACK_IDENTITY_DIGEST: 'f'.repeat(64) }, 'stack')
      ),
    /snapshot/
  )
  assert.throws(
    () => read({ ...stack, REVIEW_RANGES: '[]' }, 'stack'),
    /ranges/
  )
})

test('resumed stack coverage counts each range once', () => {
  const fields = {
    HEAD_SHA: head,
    PR_NUMBER: '3',
    REVIEW_MODE: 'full',
    REVIEW_FROM: from,
    STACK_IDENTITY_DIGEST: 'e'.repeat(64),
  }
  const initial = {
    schema: 'ocr-result-diagnostic/v1',
    command: 'plan-ocr-resume',
    status: 'partial',
    observed_status: 'partial',
    selected: 3,
    completed: 1,
    failed: 2,
    reused: 0,
    waived: 0,
  }
  const merged = {
    ...initial,
    command: 'merge-ocr-resume',
    status: 'complete',
    observed_status: 'complete',
    completed: 3,
    failed: 0,
  }
  const read = (records) =>
    summarize(
      run,
      job,
      'stack',
      [
        env(fields),
        ...records.map((r) => '2026-01-01T00:01:00Z ' + JSON.stringify(r)),
      ].join('\n'),
      reader({})
    )
  assert.equal(read([initial, merged]).coverage.completed, 3)
  assert.equal(
    read([initial, { ...merged, status: 'rejected' }]).coverage,
    null
  )
  assert.equal(read([initial, initial]).coverage, null)
})

test('a failed stack review gets its frozen identity from the start job even when publication was skipped', () => {
  const start = {
    HEAD_SHA: head,
    PR_NUMBER: '3',
    STACK_IDENTITY_DIGEST: 'e'.repeat(64),
  }
  const review = env({ HEAD_SHA: head, REVIEW_MODE: 'full', REVIEW_FROM: from })
  const read = (fields) =>
    summarize(
      run,
      { ...job, conclusion: 'failure' },
      'stack',
      review,
      reader({}),
      env(fields)
    )
  assert.equal(read(start).input.pr, 3)
  assert.equal(read(start).input.stack, start.STACK_IDENTITY_DIGEST)
  assert.equal(read(start).coverage, null)
  assert.throws(() => read({ ...start, HEAD_SHA: policy }), /disagree/)
})

test('failed individual reviews retain observed partial coverage unless validation rejected it', () => {
  const diagnostic = {
    schema: 'ocr-result-diagnostic/v1',
    command: 'diagnose-ocr-failure',
    status: 'failed',
    observed_status: 'partial',
    selected: 3,
    completed: 1,
    failed: 2,
    reused: 0,
    waived: 0,
  }
  const read = (...records) =>
    summarize(
      run,
      { ...job, conclusion: 'failure' },
      'individual',
      [
        env({ HEAD_SHA: head, REVIEW_FROM: from, PR_NUMBER: '3' }),
        ...records.map((r) => '2026-01-01T00:01:00Z ' + JSON.stringify(r)),
      ].join('\n'),
      reader({})
    ).coverage
  assert.equal(read(diagnostic).completed, 1)
  assert.equal(read({ ...diagnostic, selected: null }), null)
  assert.equal(
    read(diagnostic, {
      ...diagnostic,
      command: 'validate-ocr-result',
      status: 'rejected',
    }),
    null
  )
})
