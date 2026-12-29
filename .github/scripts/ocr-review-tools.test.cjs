const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const test = require('node:test')
const {
  ADVISOR_MAX_ATTEMPTS,
  RECOVERABLE_ADVISOR_ERRORS,
  advisorTool,
  createAdvisorAllowance,
  startFocusedAdvisor,
  startReviewTools,
} = require('./ocr-review-tools.cjs')
const { MOAT_ADVISOR_MODEL } = require('./ocr-mistral-adapter.cjs')

function fixture(t) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-tools-'))
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: repo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  git('init', '-b', 'main')
  git('config', 'user.name', 'Synthetic fixture')
  git('config', 'user.email', 'fixture@example.invalid')
  git('config', 'core.hooksPath', '/dev/null')
  fs.mkdirSync(path.join(repo, 'docs'))
  fs.writeFileSync(path.join(repo, 'docs/contract.md'), 'trusted-contract\n')
  fs.mkdirSync(path.join(repo, 'docs/adr'))
  fs.writeFileSync(
    path.join(repo, 'docs/adr/0001-contract.md'),
    'synthetic decision\n'
  )
  fs.writeFileSync(
    path.join(repo, 'docs/long.md'),
    Array.from({ length: 120 }, (_, i) => `${i} ${'x'.repeat(100)}`).join('\n')
  )
  fs.writeFileSync(path.join(repo, 'source.js'), 'export const value = 1\n')
  fs.mkdirSync(path.join(repo, 'app/[id]'), { recursive: true })
  fs.writeFileSync(
    path.join(repo, 'app/[id]/page.js'),
    'export default function Page() {\n  return null\n}\n'
  )
  git('add', '.')
  git('commit', '-m', 'chore: synthetic base')
  const policy = git('rev-parse', 'HEAD')
  fs.writeFileSync(path.join(repo, 'docs/contract.md'), 'untrusted-candidate\n')
  fs.symlinkSync('/private', path.join(repo, 'escape.js'))
  git('add', '.')
  git('commit', '-m', 'enhance: synthetic candidate')
  const head = git('rev-parse', 'HEAD')
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }))
  return { repo, policy, head }
}

async function client(t, options) {
  const broker = await startReviewTools(options)
  t.after(() => broker.close())
  let id = 0
  const rpc = async (method, params, extra = {}) => {
    const response = await fetch(broker.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${broker.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
      ...extra,
    })
    return response.status === 202 ? undefined : response.json()
  }
  await rpc('initialize', { protocolVersion: '2025-03-26' })
  await rpc('tools/list')
  return {
    broker,
    rpc,
    tool: (name, input, extra) =>
      rpc('tools/call', { name, arguments: input }, extra),
  }
}

function advice(overrides = {}) {
  return new Response(
    JSON.stringify({
      choices: [
        {
          finish_reason: 'tool_calls',
          message: {
            reasoning_content: 'PRIVATE_SENTINEL',
            tool_calls: [
              {
                type: 'function',
                function: {
                  name: 'review_advice',
                  arguments: JSON.stringify({
                    assessment: 'uncertain',
                    answer: 'synthetic answer',
                    evidence: [
                      {
                        path: 'source.js',
                        line: 1,
                        detail: 'synthetic evidence',
                      },
                    ],
                  }),
                },
              },
            ],
          },
        },
      ],
      ...overrides,
    })
  )
}

function providerAdvice(overrides = {}) {
  return new Response(
    JSON.stringify({
      id: 'synthetic-provider-completion',
      model: MOAT_ADVISOR_MODEL,
      choices: [
        {
          index: 0,
          finish_reason: 'tool_calls',
          message: {
            role: 'assistant',
            content: '',
            reasoning_content: 'PRIVATE_PROVIDER_REASONING',
            tool_calls: [
              {
                id: 'synthetic-provider-tool',
                type: 'function',
                function: {
                  name: 'review_advice',
                  arguments: JSON.stringify({
                    assessment: 'uncertain',
                    answer: 'synthetic provider answer',
                    evidence: [
                      {
                        path: 'source.js',
                        line: 1,
                        detail: 'synthetic provider evidence',
                      },
                    ],
                  }),
                },
              },
            ],
          },
        },
      ],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      ...overrides,
    })
  )
}
const syntheticAdvisorKey = 'dummy-advisor-key'
const question = {
  question: 'Check the source invariant.',
  context: [{ path: 'source.js', start_line: 1, end_line: 1 }],
}

function documentation(overrides = {}) {
  return {
    codeSnippets: [
      {
        libraryId: '/vercel/next.js/v16.2.9',
        codeTitle: 'Synthetic API',
        codeId: 'https://example.invalid/docs',
        codeList: [{ language: 'TypeScript', code: 'SYNTHETIC_DOCUMENTATION' }],
      },
    ],
    infoSnippets: [],
    version: {
      requested: '16',
      status: 'verified',
      libraries: [
        {
          libraryId: '/vercel/next.js/v16.2.9',
          requested: '16',
          served: 'v16.2.9',
          status: 'verified',
        },
      ],
    },
    ...overrides,
  }
}

const docsQuestion = {
  libraryId: '/vercel/next.js',
  query: 'cookies async API',
  version: '16',
  language: 'TypeScript',
}

test('trusted root contracts and custom guides stay policy-bound and reject symlinks and oversized blobs', async (t) => {
  const source = fixture(t)
  const git = (...args) =>
    execFileSync('git', args, { cwd: source.repo, encoding: 'utf8' }).trim()
  fs.mkdirSync(path.join(source.repo, 'guidance'))
  fs.writeFileSync(path.join(source.repo, 'AGENTS.md'), 'TRUSTED_ROOT')
  fs.writeFileSync(
    path.join(source.repo, 'guidance/review.md'),
    'TRUSTED_GUIDE'
  )
  fs.symlinkSync('AGENTS.md', path.join(source.repo, 'LINK.md'))
  fs.writeFileSync(path.join(source.repo, 'BIG.md'), 'x'.repeat(262145))
  git('add', '.')
  git('commit', '-m', 'test: synthetic trusted roots')
  const policy = git('rev-parse', 'HEAD')
  fs.writeFileSync(path.join(source.repo, 'AGENTS.md'), 'CANDIDATE_ROOT')
  git('add', '.')
  git('commit', '-m', 'test: synthetic candidate roots')
  const { tool } = await client(t, {
    ...source,
    policy,
    head: git('rev-parse', 'HEAD'),
    contextRoots: ['guidance'],
    rootFiles: ['AGENTS.md', 'LINK.md', 'BIG.md'],
    guides: ['guidance/review.md'],
  })
  const discovered = JSON.parse(
    (await tool('read_review_context', {})).result.content[0].text
  )
  assert.ok(discovered.paths.includes('AGENTS.md'))
  assert.deepEqual(discovered.guides, ['guidance/review.md'])
  const read = await tool('read_review_context', { path: 'AGENTS.md' })
  assert.notEqual(read.result.isError, true)
  assert.match(read.result.content[0].text, /TRUSTED_ROOT/)
  assert.doesNotMatch(read.result.content[0].text, /CANDIDATE_ROOT/)
  assert.notEqual(
    (await tool('read_review_context', { path: 'guidance/review.md' })).result
      .isError,
    true
  )
  for (const path of ['LINK.md', 'BIG.md', 'docs/contract.md', '../AGENTS.md'])
    assert.equal(
      (await tool('read_review_context', { path })).result.isError,
      true
    )
})

test('empty review context discovery returns no paths without invoking Git', async (t) => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-tools-no-repo-'))
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }))
  const { tool } = await client(t, {
    repo: path.join(parent, 'missing'),
    policy: 'a'.repeat(40),
    head: 'b'.repeat(40),
    contextRoots: [],
    rootFiles: [],
    guides: [],
  })
  for (const input of [{}, { path: '' }]) {
    const discovered = await tool('read_review_context', input)
    assert.equal(discovered.result.isError, undefined)
    assert.deepEqual(JSON.parse(discovered.result.content[0].text), {
      paths: [],
      truncated: false,
      guides: [],
    })
  }
})

test('docs lookup validates outbound fields, returns bounded evidence and caches complete request identity', async (t) => {
  let calls = 0
  const { broker, tool, rpc } = await client(t, {
    ...fixture(t),
    context7ApiKey: 'synthetic-docs',
    publicLibraries: ['/vercel/next.js'],
    context7FetchImpl: async (value, init) => {
      calls++
      const url = new URL(value)
      assert.equal(
        url.origin + url.pathname,
        'https://context7.com/api/v3/search'
      )
      assert.equal(
        new Headers(init.headers).get('authorization'),
        'Bearer synthetic-docs'
      )
      assert.equal(init.redirect, 'error')
      return new Response(
        JSON.stringify(
          documentation({ rules: { global: ['PRIVATE_SENTINEL'] } })
        )
      )
    },
  })
  const list = await rpc('tools/list')
  assert.ok(
    list.result.tools.some((item) => item.name === 'lookup_library_docs')
  )
  for (const bad of [
    { ...docsQuestion, libraryId: '/private/repository' },
    { ...docsQuestion, query: 'https://private.invalid/path' },
    { ...docsQuestion, query: 'api_key: sk-synthetic-secret' },
    { ...docsQuestion, query: 'const secret = value;' },
    { ...docsQuestion, version: '16\nPRIVATE_SENTINEL' },
    { ...docsQuestion, language: 'PRIVATE_SENTINEL' },
    { ...docsQuestion, context: 'PRIVATE_SENTINEL' },
  ])
    assert.equal((await tool('lookup_library_docs', bad)).result.isError, true)
  assert.equal(calls, 0)
  const first = await tool('lookup_library_docs', docsQuestion)
  assert.notEqual(first.result.isError, true)
  const value = JSON.parse(first.result.content[0].text)
  assert.equal(value.version_status, 'verified')
  assert.equal(value.requested_version, '16')
  assert.equal(value.served_version, 'v16.2.9')
  assert.equal(JSON.stringify(value).includes('PRIVATE_SENTINEL'), false)
  assert.ok(Buffer.byteLength(first.result.content[0].text) <= 8192)
  await tool('lookup_library_docs', docsQuestion)
  assert.equal(calls, 1)
  await tool('lookup_library_docs', { ...docsQuestion, version: '15' })
  await tool('lookup_library_docs', { ...docsQuestion, language: 'JavaScript' })
  assert.equal(calls, 3)
  assert.equal(broker.diagnostics().docs.cache_hits, 1)
  assert.equal(broker.diagnostics().attempted, 0)
  assert.equal(JSON.stringify(broker.diagnostics()).includes('cookies'), false)
})

test('tool result diagnostics count successful serialized payloads by UTF-8 bytes', async (t) => {
  const emitted = []
  const { broker, tool } = await client(t, {
    ...fixture(t),
    context7ApiKey: 'synthetic',
    publicLibraries: ['/vercel/next.js'],
    context7FetchImpl: async () =>
      new Response(
        JSON.stringify(
          documentation({
            codeSnippets: [
              {
                libraryId: '/vercel/next.js/v16.2.9',
                codeTitle: 'Synthetic API',
                codeId: 'https://example.invalid/docs',
                codeList: [
                  {
                    language: 'TypeScript',
                    code: 'RETURNED_CONTENT_π_漢字',
                  },
                ],
              },
            ],
          })
        )
      ),
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async () => advice(),
    onDiagnostic: (value) => emitted.push(value),
  })

  let readBytes = 0
  for (const input of [
    {},
    { path: 'docs/long.md' },
    { path: 'docs/long.md', start_line: 101 },
  ]) {
    const result = await tool('read_review_context', input)
    assert.notEqual(result.result.isError, true)
    readBytes += Buffer.byteLength(result.result.content[0].text)
  }
  assert.equal(
    emitted.at(-1).tool_results.read_review_context.returned_bytes,
    readBytes
  )
  const readCount = broker.diagnostics().tool_results.read_review_context.calls
  assert.equal(
    (await tool('read_review_context', { path: '../.git/config' })).result
      .isError,
    true
  )
  assert.equal(
    broker.diagnostics().tool_results.read_review_context.calls,
    readCount
  )

  let docsBytes = 0
  for (let i = 0; i < 2; i++) {
    const result = await tool('lookup_library_docs', docsQuestion)
    assert.notEqual(result.result.isError, true)
    docsBytes += Buffer.byteLength(result.result.content[0].text)
  }
  assert.equal(
    emitted.at(-1).tool_results.lookup_library_docs.returned_bytes,
    docsBytes
  )
  const docsCount = broker.diagnostics().tool_results.lookup_library_docs.calls
  assert.equal(
    (
      await tool('lookup_library_docs', {
        ...docsQuestion,
        query: 'https://private.invalid/path',
      })
    ).result.isError,
    true
  )
  assert.equal(
    broker.diagnostics().tool_results.lookup_library_docs.calls,
    docsCount
  )

  const advisor = await tool('ask_review_advisor', question)
  assert.notEqual(advisor.result.isError, true)
  const advisorBytes = Buffer.byteLength(advisor.result.content[0].text)
  assert.equal(
    emitted.at(-1).tool_results.ask_review_advisor.returned_bytes,
    advisorBytes
  )
  assert.equal(
    (
      await tool('ask_review_advisor', {
        ...question,
        question: '',
      })
    ).result.isError,
    true
  )

  const expected = {
    read_review_context: { calls: 3, returned_bytes: readBytes },
    ask_review_advisor: { calls: 1, returned_bytes: advisorBytes },
    lookup_library_docs: { calls: 2, returned_bytes: docsBytes },
  }
  assert.deepEqual(broker.diagnostics().tool_results, expected)
  assert.equal(broker.diagnostics().context_reads, 3)

  const snapshot = broker.diagnostics()
  snapshot.tool_results.read_review_context.calls = 99
  snapshot.tool_results.ask_review_advisor.returned_bytes = 99
  snapshot.tool_results.extra = { calls: 99, returned_bytes: 99 }
  assert.deepEqual(broker.diagnostics().tool_results, expected)
})

test('docs responses preserve version uncertainty, filter unrelated sources and bound the entire envelope', async (t) => {
  let payload
  const { tool } = await client(t, {
    ...fixture(t),
    context7ApiKey: 'synthetic',
    publicLibraries: ['/vercel/next.js'],
    context7FetchImpl: async () => new Response(JSON.stringify(payload)),
  })
  const cases = [
    [documentation({ version: undefined }), 'unverified'],
    [documentation({ version: { requested: '16' } }), 'unverified'],
    [
      documentation({
        version: {
          requested: '16',
          status: 'verified',
          libraries: [
            {
              libraryId: '/vercel/next.js',
              requested: '16',
              served: '16',
              status: 'verified',
            },
          ],
        },
      }),
      'unverified',
    ],
    [
      documentation({
        codeSnippets: [
          {
            libraryId: '/vercel/next.js/v15.0.0',
            codeId: 'https://example.invalid/docs',
            codeList: [{ code: 'synthetic' }],
          },
        ],
      }),
      'unverified',
    ],
  ]
  for (const [index, [value, status]] of cases.entries()) {
    payload = value
    const r = await tool('lookup_library_docs', {
      ...docsQuestion,
      query: `public API ${index}`,
    })
    assert.notEqual(r.result.isError, true)
    assert.equal(JSON.parse(r.result.content[0].text).version_status, status)
  }
  const second = await client(t, {
    ...fixture(t),
    context7ApiKey: 'synthetic',
    publicLibraries: ['/vercel/next.js'],
    context7FetchImpl: async () => new Response(JSON.stringify(payload)),
  })
  payload = documentation({
    codeSnippets: [
      {
        libraryId: '/unrelated/library',
        codeId: 'https://example.invalid/other',
        codeList: [{ code: 'PRIVATE_SENTINEL' }],
      },
      {
        libraryId: '/vercel/next.js/v16.2.9',
        codeId: 'http://example.invalid/insecure',
        codeList: [{ code: 'PRIVATE_SENTINEL' }],
      },
      {
        libraryId: '/vercel/next.js/v16.2.9',
        codeId: 'https://example.invalid/large',
        codeList: [{ code: '🔬'.repeat(20000) }],
      },
    ],
  })
  let r = await second.tool('lookup_library_docs', docsQuestion)
  assert.ok(Buffer.byteLength(r.result.content[0].text) <= 8192)
  const bounded = JSON.parse(r.result.content[0].text)
  assert.equal(bounded.truncated, true)
  assert.equal(bounded.evidence.length, 1)
  assert.doesNotMatch(r.result.content[0].text, /PRIVATE_SENTINEL/)
  payload = documentation({ codeSnippets: [] })
  r = await second.tool('lookup_library_docs', {
    ...docsQuestion,
    query: 'other public API',
  })
  assert.equal(JSON.parse(r.result.content[0].text).status, 'no_docs')
  payload = { unexpected: 'PRIVATE_SENTINEL' }
  assert.equal(
    (
      await second.tool('lookup_library_docs', {
        ...docsQuestion,
        query: 'third public API',
      })
    ).result.isError,
    true
  )
})

test('docs quotas are shared across concurrent requests and do not consume advisor slots', async (t) => {
  let calls = 0
  const { tool, broker } = await client(t, {
    ...fixture(t),
    context7ApiKey: 'synthetic',
    publicLibraries: ['/vercel/next.js'],
    advisorUrl: 'http://127.0.0.1:1234/v1/chat/completions',
    advisorToken: 'synthetic',
    fetchImpl: async () => advice(),
    context7FetchImpl: async () => {
      calls++
      await new Promise((resolve) => setTimeout(resolve, 15))
      return new Response('PRIVATE_SENTINEL', { status: 429 })
    },
  })
  const results = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      tool('lookup_library_docs', { ...docsQuestion, query: `public API ${i}` })
    )
  )
  assert.equal(calls, 4)
  assert.ok(results.every((x) => x.result.isError))
  assert.equal(broker.diagnostics().docs.attempted, 4)
  assert.equal(broker.diagnostics().docs.unknown_usage, 4)
  assert.equal(broker.diagnostics().docs.rejected, 2)
  assert.equal(broker.diagnostics().docs.last_failure, 'http_error')
  assert.equal(broker.diagnostics().docs.last_failure_http_status, 429)
  assert.equal(JSON.stringify(results).includes('PRIVATE_SENTINEL'), false)
  assert.notEqual(
    (await tool('ask_review_advisor', question)).result.isError,
    true
  )
  assert.notEqual(
    (await tool('ask_review_advisor', question)).result.isError,
    true
  )
  assert.equal(broker.diagnostics().completed, 2)
  const absent = await client(t, {
    ...fixture(t),
    publicLibraries: ['/vercel/next.js'],
  })
  assert.equal(
    (await absent.tool('lookup_library_docs', docsQuestion)).result.isError,
    true
  )
  assert.equal(absent.broker.diagnostics().docs.upstream_attempts, 0)
  assert.equal(absent.broker.diagnostics().docs.last_failure, 'unavailable')
  assert.equal(absent.broker.diagnostics().docs.last_failure_http_status, null)
  const empty = await client(t, fixture(t))
  assert.equal(
    (await empty.tool('lookup_library_docs', docsQuestion)).result.content[0]
      .text,
    'docs_unavailable'
  )
})

test('docs failures, oversized bodies and caller cancellation remain bounded and content-free', async (t) => {
  for (const [response, kind, status] of [
    [
      () => {
        throw Error('PRIVATE_SENTINEL')
      },
      'transport_error',
      null,
    ],
    [
      () => new Response('PRIVATE_SENTINEL', { status: 401 }),
      'http_error',
      401,
    ],
    [() => new Response('invalid PRIVATE_SENTINEL'), 'invalid_response', 200],
    [() => new Response(null, { status: 204 }), 'invalid_response', 204],
    [() => new Response('x'.repeat(262145)), 'response_too_large', 200],
  ]) {
    const { tool, broker } = await client(t, {
      ...fixture(t),
      context7ApiKey: 'synthetic',
      publicLibraries: ['/vercel/next.js'],
      context7FetchImpl: async () => response(),
    })
    const r = await tool('lookup_library_docs', docsQuestion)
    assert.equal(r.result.isError, true)
    assert.doesNotMatch(JSON.stringify(r), /PRIVATE_SENTINEL/)
    assert.equal(broker.diagnostics().docs.failed, 1)
    assert.equal(broker.diagnostics().docs.cancelled, 0)
    assert.equal(broker.diagnostics().docs.last_failure, kind)
    assert.equal(broker.diagnostics().docs.last_failure_http_status, status)
    assert.doesNotMatch(
      JSON.stringify(broker.diagnostics()),
      /PRIVATE_SENTINEL/
    )
  }
  let started
  const ready = new Promise((resolve) => {
    started = resolve
  })
  const { tool, broker, rpc } = await client(t, {
    ...fixture(t),
    context7ApiKey: 'synthetic',
    publicLibraries: ['/vercel/next.js'],
    context7FetchImpl: async (_url, init) =>
      new Promise((_resolve, reject) => {
        started()
        init.signal.addEventListener(
          'abort',
          () => reject(Error('PRIVATE_SENTINEL')),
          { once: true }
        )
      }),
  })
  const pending = tool('lookup_library_docs', docsQuestion)
  await ready
  await rpc('notifications/cancelled', { requestId: 3 })
  const r = await pending
  assert.equal(r.result.content[0].text, 'cancelled')
  assert.equal(broker.diagnostics().docs.cancelled, 1)
  assert.equal(broker.diagnostics().docs.last_failure, 'cancelled')
  assert.equal(broker.diagnostics().docs.unknown_usage, 1)
})

test('docs deadline expires as an upstream failure instead of a client cancellation', {
  timeout: 20000,
}, async (t) => {
  const { tool, broker } = await client(t, {
    ...fixture(t),
    context7ApiKey: 'synthetic',
    publicLibraries: ['/vercel/next.js'],
    context7FetchImpl: async (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener(
          'abort',
          () => reject(Error('PRIVATE_SENTINEL')),
          { once: true }
        )
      }),
  })
  const r = await tool('lookup_library_docs', docsQuestion)
  assert.equal(r.result.content[0].text, 'docs_unavailable')
  assert.equal(broker.diagnostics().docs.cancelled, 0)
  assert.equal(broker.diagnostics().docs.failed, 1)
  assert.equal(broker.diagnostics().docs.last_failure, 'timeout')
  assert.equal(broker.diagnostics().docs.unknown_usage, 1)
})

test('MCP context reads trusted Git content and rejects traversal, symlinks and unauthorized requests', async (t) => {
  const { broker, rpc, tool } = await client(t, fixture(t))
  const result = await tool('read_review_context', { path: 'docs/contract.md' })
  const context = JSON.parse(result.result.content[0].text)
  assert.match(context.text, /trusted-contract/)
  assert.doesNotMatch(context.text, /untrusted-candidate/)
  const listing = JSON.parse(
    (await tool('read_review_context', { path: 'docs' })).result.content[0].text
  )
  assert.ok(listing.paths.includes('docs/adr'))
  const decisions = JSON.parse(
    (await tool('read_review_context', { path: 'docs/adr' })).result.content[0]
      .text
  )
  assert.ok(decisions.paths.includes('docs/adr/0001-contract.md'))
  const chunk = JSON.parse(
    (await tool('read_review_context', { path: 'docs/long.md' })).result
      .content[0].text
  )
  assert.ok(Buffer.byteLength(chunk.text) <= 8192)
  assert.ok(chunk.truncated && chunk.next_line === chunk.end_line + 1)
  const next = JSON.parse(
    (
      await tool('read_review_context', {
        path: 'docs/long.md',
        start_line: chunk.next_line,
      })
    ).result.content[0].text
  )
  assert.equal(next.start_line, chunk.next_line)
  assert.equal(broker.diagnostics().status, 'unavailable')
  for (const input of [
    { path: '../.git/config' },
    { path: 'source.js' },
    { path: 'docs/contract.md', start_line: 0 },
    { path: '.env' },
  ]) {
    assert.equal(
      (await tool('read_review_context', input)).result.isError,
      true
    )
  }
  assert.equal((await rpc('unknown')).error.code, -32601)
  const denied = await fetch(broker.url, { method: 'POST', body: '{}' })
  assert.equal(denied.status, 403)
  const browser = await fetch(broker.url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${broker.token}`,
      origin: 'https://untrusted.invalid',
    },
    body: '{}',
  })
  assert.equal(browser.status, 403)
})

test('advisorTool exports the broker function schema without sharing mutable state', () => {
  const first = advisorTool()
  assert.deepEqual(Object.keys(first), ['type', 'function'])
  assert.equal(first.type, 'function')
  assert.equal(first.function.name, 'ask_review_advisor')
  assert.equal(first.function.parameters.type, 'object')
  assert.deepEqual(first.function.parameters.required, ['question', 'context'])
  first.function.parameters.required.push('PRIVATE_SENTINEL')
  assert.deepEqual(advisorTool().function.parameters.required, [
    'question',
    'context',
  ])
})

test('advisor broker publishes recognized errors and sanitizes unknown codes', async (t) => {
  const source = fixture(t)
  let code
  const { tool } = await client(t, {
    ...source,
    allowance: {
      snapshot: () => ({
        schema: 'ocr-advisor-allowance/v1',
        head: source.head,
        policy: source.policy,
        attempted: 0,
        lifetimes: 1,
      }),
      startLifetime() {},
      reserve() {
        throw Object.assign(Error('synthetic failure'), { code })
      },
    },
  })
  for (code of [...RECOVERABLE_ADVISOR_ERRORS, 'invalid_advisor_allowance']) {
    const { result } = await tool('ask_review_advisor', question)
    assert.deepEqual(result, {
      isError: true,
      content: [{ type: 'text', text: code }],
    })
  }
  for (code of [
    'unknown_advisor_error',
    'docs_unavailable',
    'diagnostics_unavailable',
    'invalid_tool_call',
    null,
  ]) {
    const { result } = await tool('ask_review_advisor', question)
    assert.deepEqual(result, {
      isError: true,
      content: [{ type: 'text', text: 'tool_failed' }],
    })
  }
})

test('persistent advisor allowance survives two broker lifecycles and changed files fail closed', async (t) => {
  const source = fixture(t)
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ocr-allowance-file-')
  )
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  const statePath = path.join(directory, 'allowance.json')
  const firstAllowance = createAdvisorAllowance({
    statePath,
    head: source.head,
    policy: source.policy,
    initialize: true,
    temp: directory,
  })
  assert.equal(firstAllowance.startLifetime(), 1)
  const first = await client(t, {
    ...source,
    allowance: firstAllowance,
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async () => advice(),
  })
  assert.notEqual(
    (await first.tool('ask_review_advisor', question)).result.isError,
    true
  )
  await first.broker.close()

  const secondAllowance = createAdvisorAllowance({
    statePath,
    head: source.head,
    policy: source.policy,
    temp: directory,
  })
  assert.deepEqual(secondAllowance.snapshot(), {
    schema: 'ocr-advisor-allowance/v1',
    head: source.head,
    policy: source.policy,
    attempted: 1,
    lifetimes: 1,
  })
  assert.equal(secondAllowance.startLifetime(), 2)
  const second = await client(t, {
    ...source,
    allowance: secondAllowance,
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async () => advice(),
  })
  assert.notEqual(
    (await second.tool('ask_review_advisor', question)).result.isError,
    true
  )
  await second.broker.close()
  assert.deepEqual(secondAllowance.snapshot(), {
    schema: 'ocr-advisor-allowance/v1',
    head: source.head,
    policy: source.policy,
    attempted: 2,
    lifetimes: 2,
  })
  assert.equal(fs.statSync(statePath).mode & 0o777, 0o600)

  assert.throws(
    () =>
      createAdvisorAllowance({
        statePath: path.join(directory, 'missing.json'),
        head: source.head,
        policy: source.policy,
        temp: directory,
      }),
    { code: 'advisor_allowance_unavailable' }
  )
  assert.throws(
    () =>
      createAdvisorAllowance({
        statePath,
        head: source.head,
        policy: source.policy,
        initialize: true,
        temp: directory,
      }),
    { code: 'advisor_allowance_exists' }
  )
  fs.chmodSync(statePath, 0o644)
  assert.throws(
    () =>
      createAdvisorAllowance({
        statePath,
        head: source.head,
        policy: source.policy,
        temp: directory,
      }),
    { code: 'advisor_allowance_unavailable' }
  )
  fs.chmodSync(statePath, 0o600)
  fs.writeFileSync(statePath, '{"schema":', { mode: 0o600 })
  assert.throws(
    () =>
      createAdvisorAllowance({
        statePath,
        head: source.head,
        policy: source.policy,
        temp: directory,
      }),
    { code: 'advisor_allowance_unavailable' }
  )
})

test('review tools expose only the selected final tools', async (t) => {
  const { rpc, tool } = await client(t, {
    ...fixture(t),
    toolNames: ['ask_review_advisor', 'read_review_context'],
  })
  const list = await rpc('tools/list')
  assert.deepEqual(list.result.tools.map((entry) => entry.name).sort(), [
    'ask_review_advisor',
    'read_review_context',
  ])
  assert.equal(
    (
      await tool('lookup_library_docs', {
        libraryId: '/vercel/next.js',
        query: 'private API',
      })
    ).result.isError,
    true
  )
})

test('an already-open allowance revalidates persisted identity before reserving', (t) => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ocr-allowance-change-')
  )
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  const statePath = path.join(directory, 'state.json')
  const identity = {
    statePath,
    temp: directory,
    head: 'a'.repeat(40),
    policy: 'b'.repeat(40),
  }
  const allowance = createAdvisorAllowance({ ...identity, initialize: true })
  assert.equal(allowance.reserve(), 1)
  const sibling = createAdvisorAllowance(identity)
  assert.equal(sibling.reserve(), 2)
  assert.equal(allowance.reserve(), 3)
  const changed = { ...allowance.snapshot(), head: 'c'.repeat(40) }
  fs.writeFileSync(statePath, JSON.stringify(changed), { mode: 0o600 })
  assert.throws(() => allowance.reserve(), /invalid_advisor_allowance/)
  assert.throws(() => allowance.startLifetime(), /invalid_advisor_allowance/)
  assert.equal(JSON.parse(fs.readFileSync(statePath)).head, changed.head)
})

test('focused advisor persists two lifetimes, expects receipts, and sends only selected source', async (t) => {
  const source = fixture(t)
  const git = (...args) =>
    execFileSync('git', args, { cwd: source.repo, encoding: 'utf8' }).trim()
  fs.writeFileSync(
    path.join(source.repo, 'unrelated.js'),
    'PRIVATE_UNRELATED\n'
  )
  git('add', 'unrelated.js')
  git('commit', '-m', 'test: unrelated sentinel')
  const head = git('rev-parse', 'HEAD')
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ocr-focused-'))
  const previousRunnerTemp = process.env.RUNNER_TEMP
  process.env.RUNNER_TEMP = directory
  t.after(() => {
    if (previousRunnerTemp === undefined) delete process.env.RUNNER_TEMP
    else process.env.RUNNER_TEMP = previousRunnerTemp
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const statePath = path.join(directory, 'advisor-allowance.json')
  const diagnosticsPath = path.join(directory, 'advisor.jsonl')
  createAdvisorAllowance({
    statePath,
    head,
    policy: source.policy,
    initialize: true,
  })
  const providerCalls = []
  let availabilityReads = 0
  const availability = {
    get reason() {
      availabilityReads += 1
      return null
    },
    markPaymentRequired() {},
    snapshot() {
      return { status: 'available', reason: null }
    },
  }
  const first = await startFocusedAdvisor({
    repo: source.repo,
    head,
    policy: source.policy,
    statePath,
    diagnosticsPath,
    apiKey: syntheticAdvisorKey,
    availability,
    deadlineMs: Date.now() + 30000,
    fetchImpl: async (_url, init) => {
      providerCalls.push(JSON.parse(init.body))
      return providerAdvice()
    },
  })
  assert.deepEqual(first.mcpConfig, {
    type: 'remote',
    url: first.url,
    headers: { Authorization: 'Bearer ${OCR_REVIEW_TOOLS_TOKEN}' },
    tools: ['ask_review_advisor', 'read_review_context'],
  })
  assert.equal(typeof first.token, 'string')
  const call = (id) => ({
    id,
    type: 'function',
    function: {
      name: 'ask_review_advisor',
      arguments: JSON.stringify(question),
    },
  })
  const firstResult = await first.consult(call('focused-call-1'))
  assert.notEqual(firstResult.isError, true)
  assert.ok(availabilityReads > 0)
  assert.equal(
    JSON.parse(firstResult.content[0].text).answer,
    'synthetic provider answer'
  )
  const duplicate = await first.consult(call('focused-call-1'))
  assert.deepEqual(duplicate, {
    isError: true,
    content: [{ type: 'text', text: 'invalid_tool_call' }],
  })
  const wrongTool = await first.consult({
    ...call('focused-call-2'),
    function: {
      name: 'read_review_context',
      arguments: JSON.stringify({ path: 'docs/contract.md' }),
    },
  })
  assert.equal(wrongTool.isError, true)
  assert.equal(providerCalls.length, 1)
  assert.doesNotMatch(
    JSON.stringify(providerCalls[0]),
    /PRIVATE_UNRELATED|untrusted-candidate/
  )
  await first.close()

  const second = await startFocusedAdvisor({
    repo: source.repo,
    head,
    policy: source.policy,
    statePath,
    diagnosticsPath,
    apiKey: syntheticAdvisorKey,
    deadlineMs: Date.now() + 30000,
    fetchImpl: async (_url, init) => {
      providerCalls.push(JSON.parse(init.body))
      return providerAdvice()
    },
  })
  const secondResult = await second.consult(call('focused-call-3'))
  assert.notEqual(secondResult.isError, true)
  await second.close()

  const persisted = createAdvisorAllowance({
    statePath,
    head,
    policy: source.policy,
  })
  assert.deepEqual(persisted.snapshot(), {
    schema: 'ocr-advisor-allowance/v1',
    head,
    policy: source.policy,
    attempted: 2,
    lifetimes: 2,
  })
  const expectedPath = `${diagnosticsPath}.expected.json`
  assert.deepEqual(JSON.parse(fs.readFileSync(expectedPath, 'utf8')), {
    schema: 'ocr-advisor-expectations/v1',
    expected_receipts: 2,
    attempted: 2,
  })
  assert.equal(fs.statSync(expectedPath).mode & 0o777, 0o600)
  const adapterReceipts = fs
    .readFileSync(diagnosticsPath, 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
  assert.equal(adapterReceipts.length, 2)
  assert.ok(
    adapterReceipts.every((record) => record.provider === 'moat-advisor')
  )
  const toolReceipts = fs
    .readFileSync(`${diagnosticsPath}.tools.jsonl`, 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
  assert.deepEqual(
    [...new Set(toolReceipts.map((record) => record.lifetime_ordinal))].sort(),
    [1, 2]
  )
  assert.ok(
    toolReceipts.every(
      (record) =>
        record.schema === 'ocr-review-tools-receipt/v1' &&
        record.broker &&
        !JSON.stringify(record).includes('PRIVATE_UNRELATED')
    )
  )
  for (const file of [
    diagnosticsPath,
    `${diagnosticsPath}.events.jsonl`,
    `${diagnosticsPath}.tools.jsonl`,
  ])
    assert.equal(fs.statSync(file).mode & 0o777, 0o600)
})

test('focused advisor rejects unrecognized error codes from the broker', async (t) => {
  const source = fixture(t)
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ocr-focused-errors-')
  )
  const statePath = path.join(directory, 'allowance.json')
  const previousTemp = process.env.RUNNER_TEMP
  process.env.RUNNER_TEMP = directory
  t.after(() => {
    if (previousTemp === undefined) delete process.env.RUNNER_TEMP
    else process.env.RUNNER_TEMP = previousTemp
  })
  createAdvisorAllowance({ ...source, statePath, initialize: true })
  const focused = await startFocusedAdvisor({
    ...source,
    statePath,
    diagnosticsPath: path.join(directory, 'diagnostics.jsonl'),
    apiKey: syntheticAdvisorKey,
  })
  t.after(async () => {
    await focused.close()
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const fetchBroker = globalThis.fetch
  let code
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { method, id } = JSON.parse(options.body)
    if (method !== 'tools/call') return fetchBroker(url, options)
    return Response.json({
      jsonrpc: '2.0',
      id,
      result: { isError: true, content: [{ type: 'text', text: code }] },
    })
  })
  const consult = () =>
    focused.consult({
      id: code,
      type: 'function',
      function: {
        name: 'ask_review_advisor',
        arguments: JSON.stringify(question),
      },
    })
  for (code of [...RECOVERABLE_ADVISOR_ERRORS, 'invalid_advisor_allowance']) {
    assert.deepEqual(await consult(), {
      isError: true,
      content: [{ type: 'text', text: code }],
    })
  }
  code = 'unknown_advisor_error'
  await assert.rejects(consult(), { code: 'invalid_advisor_result' })
})

test('focused advisor signal aborts the provider and broker response wait', async (t) => {
  const source = fixture(t)
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ocr-focused-cancel-')
  )
  const previousRunnerTemp = process.env.RUNNER_TEMP
  process.env.RUNNER_TEMP = directory
  t.after(() => {
    if (previousRunnerTemp === undefined) delete process.env.RUNNER_TEMP
    else process.env.RUNNER_TEMP = previousRunnerTemp
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const statePath = path.join(directory, 'allowance.json')
  const diagnosticsPath = path.join(directory, 'advisor.jsonl')
  createAdvisorAllowance({
    statePath,
    head: source.head,
    policy: source.policy,
    initialize: true,
  })
  const entered = Promise.withResolvers()
  let providerSignal
  const controller = new AbortController()
  const focused = await startFocusedAdvisor({
    repo: source.repo,
    head: source.head,
    policy: source.policy,
    statePath,
    diagnosticsPath,
    apiKey: syntheticAdvisorKey,
    signal: controller.signal,
    deadlineMs: Date.now() + 30000,
    fetchImpl: async (_url, init) => {
      providerSignal = init.signal
      entered.resolve()
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener(
          'abort',
          () => reject(Error('PRIVATE_PROVIDER_SENTINEL')),
          { once: true }
        )
      })
    },
  })
  const pending = focused.consult({
    id: 'cancelled-call',
    type: 'function',
    function: {
      name: 'ask_review_advisor',
      arguments: JSON.stringify(question),
    },
  })
  await entered.promise
  controller.abort()
  const result = await pending
  assert.deepEqual(result, {
    isError: true,
    content: [{ type: 'text', text: 'cancelled' }],
  })
  assert.equal(providerSignal.aborted, true)
  await focused.close()
  assert.equal(
    createAdvisorAllowance({
      statePath,
      head: source.head,
      policy: source.policy,
    }).snapshot().attempted,
    1
  )
  assert.deepEqual(
    JSON.parse(fs.readFileSync(`${diagnosticsPath}.expected.json`, 'utf8')),
    {
      schema: 'ocr-advisor-expectations/v1',
      expected_receipts: 1,
      attempted: 1,
    }
  )
})

test('eight concurrent consultations keep reserved ordinals and reject the ninth admission', async (t) => {
  const requests = []
  let releaseFirst
  let startedFirst
  let startedSecond
  const firstStarted = new Promise((resolve) => {
    startedFirst = resolve
  })
  const secondStarted = new Promise((resolve) => {
    startedSecond = resolve
  })
  const firstRelease = new Promise((resolve) => {
    releaseFirst = resolve
  })
  const { broker, tool } = await client(t, {
    ...fixture(t),
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'synthetic-local-capability',
    fetchImpl: async (url, init) => {
      requests.push(JSON.parse(init.body))
      assert.ok(Buffer.byteLength(init.body) <= 16384)
      assert.equal(new URL(url).hostname, '127.0.0.1')
      if (requests.length === 1) {
        startedFirst()
        await firstRelease
        throw new Error('PRIVATE_SENTINEL')
      }
      startedSecond()
      return advice()
    },
  })
  const firstCall = tool('ask_review_advisor', question)
  await firstStarted
  const secondCall = tool('ask_review_advisor', question)
  await secondStarted
  const remaining = Array.from({ length: 7 }, () =>
    tool('ask_review_advisor', question)
  )
  const outcomes = await Promise.all(remaining)
  const second = await secondCall
  releaseFirst()
  const first = await firstCall
  assert.equal(requests.length, ADVISOR_MAX_ATTEMPTS)
  assert.equal(first.result.isError, true)
  assert.notEqual(second.result.isError, true)
  assert.equal(
    outcomes.filter((value) => value.result.isError === true).length,
    1
  )
  for (const body of requests) {
    assert.equal(body.reasoning_effort, 'max')
    assert.equal(body.model, MOAT_ADVISOR_MODEL)
    assert.equal(body.max_tokens, 16384)
    assert.equal(body.tools.length, 1)
    assert.equal(body.tool_choice.function.name, 'review_advice')
  }
  assert.equal(
    JSON.stringify([first, second, outcomes]).includes('PRIVATE_SENTINEL'),
    false
  )
  assert.deepEqual(
    [
      broker.diagnostics().attempted,
      broker.diagnostics().completed,
      broker.diagnostics().failed,
      broker.diagnostics().rejected,
    ],
    [ADVISOR_MAX_ATTEMPTS, ADVISOR_MAX_ATTEMPTS - 1, 1, 1]
  )
  assert.equal(broker.diagnostics().dispatched, ADVISOR_MAX_ATTEMPTS)
  assert.deepEqual(
    broker.diagnostics().attempt_outcomes.map((value) => value.attempt),
    Array.from({ length: ADVISOR_MAX_ATTEMPTS }, (_, index) => index + 1)
  )
  assert.equal(
    broker.diagnostics().attempt_outcomes[0].reason,
    'transport_error'
  )
  assert.ok(
    broker
      .diagnostics()
      .attempt_outcomes.slice(1)
      .every((value) => value.outcome === 'completed' && value.reason === null)
  )
  assert.equal(broker.diagnostics().status, 'consulted')
  const snapshot = broker.diagnostics()
  const expectedOutcomes = broker.diagnostics().attempt_outcomes
  snapshot.dispatched = 99
  snapshot.attempt_outcomes[0].reason = 'PRIVATE_SENTINEL'
  snapshot.attempt_outcomes.push({ attempt: 3 })
  assert.equal(broker.diagnostics().dispatched, ADVISOR_MAX_ATTEMPTS)
  assert.deepEqual(broker.diagnostics().attempt_outcomes, expectedOutcomes)
  assert.doesNotMatch(JSON.stringify(broker.diagnostics()), /PRIVATE_SENTINEL/)
})

test('invalid source and truncated advice consume attempts without retries or accepted output', async (t) => {
  let calls = 0
  const { broker, tool } = await client(t, {
    ...fixture(t),
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async () => {
      calls += 1
      return advice({ choices: [{ finish_reason: 'length', message: {} }] })
    },
  })
  const source = await tool('ask_review_advisor', {
    ...question,
    context: [{ path: 'escape.js' }],
  })
  assert.equal(source.result.isError, true)
  assert.equal(calls, 0)
  const truncated = await tool('ask_review_advisor', question)
  assert.equal(truncated.result.isError, true)
  assert.equal(calls, 1)
  assert.equal(broker.diagnostics().completed, 0)
  assert.equal(broker.diagnostics().failed, 2)
  assert.equal(broker.diagnostics().dispatched, 1)
  assert.deepEqual(broker.diagnostics().attempt_outcomes, [
    {
      attempt: 1,
      stage: 'source',
      outcome: 'failed',
      reason: 'invalid_source',
      dispatched: false,
    },
    {
      attempt: 2,
      stage: 'advice',
      outcome: 'failed',
      reason: 'length',
      dispatched: true,
    },
  ])
})

test('advisor validation diagnostics preserve rejection precedence and exact boundaries', async (t) => {
  const base = fixture(t)
  const response = (payload) => new Response(JSON.stringify(payload))
  const parsedResponse = async (mutate = () => {}) => {
    const payload = await advice().json()
    mutate(payload)
    return response(payload)
  }
  const adviceResponse = async (value) =>
    parsedResponse((payload) => {
      payload.choices[0].message.tool_calls[0].function.arguments =
        JSON.stringify(value)
    })
  const cases = [
    {
      label: 'missing envelope',
      reason: 'invalid_finish_reason',
      response: () => response({ raw: 'PRIVATE_SENTINEL' }),
    },
    {
      label: 'invalid envelope',
      reason: 'invalid_finish_reason',
      response: () =>
        response({
          choices: 'PRIVATE_SENTINEL',
          raw: 'PRIVATE_SENTINEL',
        }),
    },
    {
      label: 'length precedes malformed calls',
      reason: 'length',
      response: () =>
        response({
          choices: [
            {
              finish_reason: 'length',
              message: {
                tool_calls: null,
                reasoning_content: 'PRIVATE_SENTINEL',
              },
            },
          ],
        }),
    },
    {
      label:
        'truncated advice is never usable even with complete-looking arguments',
      reason: 'length',
      response: () =>
        parsedResponse((payload) => {
          payload.choices[0].finish_reason = 'length'
        }),
    },
    {
      label: 'finish reason precedes malformed calls',
      reason: 'invalid_finish_reason',
      response: () =>
        response({
          choices: [{ finish_reason: 'stop', message: { tool_calls: null } }],
        }),
    },
    {
      label: 'tool count precedes call details',
      reason: 'invalid_tool_call_count',
      response: () =>
        parsedResponse((payload) => {
          payload.choices[0].message.tool_calls = []
        }),
    },
    {
      label: 'null tool call has a name diagnostic',
      reason: 'invalid_tool_name',
      response: () =>
        parsedResponse((payload) => {
          payload.choices[0].message.tool_calls = [null]
        }),
    },
    {
      label: 'invalid argument JSON',
      reason: 'invalid_response',
      response: async () => {
        const payload = await advice().json()
        payload.choices[0].message.tool_calls[0].function.arguments =
          '{"PRIVATE_SENTINEL":'
        return response(payload)
      },
    },
    {
      label: 'unknown advice field',
      reason: 'invalid_advice_shape',
      response: () =>
        adviceResponse({
          assessment: 'PRIVATE_SENTINEL',
          answer: 1,
          evidence: null,
          raw: 'PRIVATE_SENTINEL',
        }),
    },
    {
      label: 'invalid assessment',
      reason: 'invalid_assessment',
      response: () =>
        adviceResponse({
          assessment: 'PRIVATE_SENTINEL',
          answer: 1,
          evidence: null,
        }),
    },
    {
      label: 'answer type precedes answer length',
      reason: 'invalid_answer_type',
      response: () =>
        adviceResponse({
          assessment: 'uncertain',
          answer: { raw: 'PRIVATE_SENTINEL' },
          evidence: null,
        }),
    },
    {
      label: 'answer length precedes evidence',
      reason: 'invalid_answer_length',
      response: () =>
        adviceResponse({
          assessment: 'uncertain',
          answer: 'x'.repeat(4001),
          evidence: null,
        }),
    },
    {
      label: 'evidence type precedes evidence count',
      reason: 'invalid_evidence_type',
      response: () =>
        adviceResponse({
          assessment: 'uncertain',
          answer: 'synthetic answer',
          evidence: { raw: 'PRIVATE_SENTINEL' },
        }),
    },
    {
      label: 'evidence count precedes item validation',
      reason: 'invalid_evidence_count',
      response: () =>
        adviceResponse({
          assessment: 'uncertain',
          answer: 'synthetic answer',
          evidence: Array.from({ length: 5 }, () => ({
            path: 'source.js',
            line: 2,
            detail: 'PRIVATE_SENTINEL',
          })),
        }),
    },
    {
      label: 'evidence item range',
      reason: 'invalid_evidence',
      response: () =>
        adviceResponse({
          assessment: 'uncertain',
          answer: 'synthetic answer',
          evidence: [
            {
              path: 'source.js',
              line: 2,
              detail: 'PRIVATE_SENTINEL',
            },
          ],
        }),
    },
    {
      label: 'evidence detail length',
      reason: 'invalid_evidence',
      response: () =>
        adviceResponse({
          assessment: 'uncertain',
          answer: 'synthetic answer',
          evidence: [
            {
              path: 'source.js',
              line: 1,
              detail: 'x'.repeat(501),
            },
          ],
        }),
    },
  ]
  for (const { label, reason, response } of cases) {
    let calls = 0
    const { broker, tool } = await client(t, {
      ...base,
      advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
      advisorToken: 'local',
      fetchImpl: async () => {
        calls += 1
        return response()
      },
    })
    const result = await tool('ask_review_advisor', question)
    assert.equal(result.result.isError, true, label)
    assert.equal(
      result.result.content[0].text,
      reason === 'length' ? 'advisor_output_truncated' : 'invalid_advice',
      label
    )
    assert.equal(calls, 1, label)
    assert.equal(broker.diagnostics().attempted, 1, label)
    assert.equal(broker.diagnostics().dispatched, 1, label)
    assert.equal(broker.diagnostics().completed, 0, label)
    assert.equal(broker.diagnostics().failed, 1, label)
    assert.deepEqual(
      broker.diagnostics().attempt_outcomes,
      [
        {
          attempt: 1,
          stage: 'advice',
          outcome: 'failed',
          reason,
          dispatched: true,
        },
      ],
      label
    )
    assert.doesNotMatch(
      JSON.stringify(broker.diagnostics()),
      /PRIVATE_SENTINEL/,
      label
    )
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_SENTINEL/, label)
  }

  let calls = 0
  const { broker, tool } = await client(t, {
    ...base,
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async () => {
      calls += 1
      return adviceResponse({
        assessment: 'uncertain',
        answer: 'x'.repeat(4000),
        evidence: Array.from({ length: 4 }, () => ({
          path: 'source.js',
          line: 1,
          detail: 'd'.repeat(500),
        })),
      })
    },
  })
  const accepted = await tool('ask_review_advisor', question)
  assert.notEqual(accepted.result.isError, true)
  const acceptedAdvice = JSON.parse(accepted.result.content[0].text)
  assert.equal(acceptedAdvice.answer.length, 4000)
  assert.equal(acceptedAdvice.evidence.length, 4)
  assert.ok(acceptedAdvice.evidence.every((item) => item.detail.length === 500))
  assert.equal(calls, 1)
  assert.equal(broker.diagnostics().attempted, 1)
  assert.equal(broker.diagnostics().dispatched, 1)
  assert.equal(broker.diagnostics().completed, 1)
  assert.equal(broker.diagnostics().failed, 0)
  assert.deepEqual(broker.diagnostics().attempt_outcomes, [
    {
      attempt: 1,
      stage: 'advice',
      outcome: 'completed',
      reason: null,
      dispatched: true,
    },
  ])
})

test('unavailable advisors consume one attempt without dispatch', async (t) => {
  const { broker, tool } = await client(t, fixture(t))
  const result = await tool('ask_review_advisor', question)
  assert.equal(result.result.content[0].text, 'advisor_unavailable')
  assert.equal(broker.diagnostics().dispatched, 0)
  assert.deepEqual(broker.diagnostics().attempt_outcomes, [
    {
      attempt: 1,
      stage: 'availability',
      outcome: 'failed',
      reason: 'advisor_unavailable',
      dispatched: false,
    },
  ])
})

test('advisor source paths accept literal brackets and reject unsafe or absent paths', async (t) => {
  const base = fixture(t)
  const bracketPath = 'app/[id]/page.js'
  const valid = await client(t, {
    ...base,
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async () => {
      const payload = await advice().json()
      const call = payload.choices[0].message.tool_calls[0]
      const value = JSON.parse(call.function.arguments)
      value.evidence[0].path = bracketPath
      call.function.arguments = JSON.stringify(value)
      return new Response(JSON.stringify(payload))
    },
  })
  const accepted = await valid.tool('ask_review_advisor', {
    question: question.question,
    context: [{ path: bracketPath, start_line: 1, end_line: 1 }],
  })
  assert.notEqual(accepted.result.isError, true)
  for (const path of [
    '../.git/config',
    '.env',
    'private.key',
    'escape.js',
    'absent.js',
  ]) {
    const rejected = await client(t, {
      ...base,
      advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
      advisorToken: 'local',
      fetchImpl: async () => advice(),
    })
    const result = await rejected.tool('ask_review_advisor', {
      question: question.question,
      context: [{ path, start_line: 1, end_line: 1 }],
    })
    assert.equal(result.result.content[0].text, 'invalid_source')
    assert.equal(rejected.broker.diagnostics().dispatched, 0)
  }
})

test('individually valid ranges can exceed the aggregate request bound without dispatch', async (t) => {
  let calls = 0
  const { broker, tool } = await client(t, {
    ...fixture(t),
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async () => {
      calls += 1
      return advice()
    },
  })
  const context = [
    { path: 'docs/long.md', start_line: 1, end_line: 70 },
    { path: 'docs/long.md', start_line: 31, end_line: 100 },
    { path: 'docs/long.md', start_line: 51, end_line: 120 },
  ]
  for (const range of context) {
    const read = await tool('read_review_context', range)
    assert.notEqual(read.result.isError, true)
  }
  const result = await tool('ask_review_advisor', {
    question: question.question,
    context,
  })
  assert.equal(result.result.content[0].text, 'context_too_large')
  assert.equal(calls, 0)
  assert.equal(broker.diagnostics().dispatched, 0)
  assert.deepEqual(broker.diagnostics().attempt_outcomes, [
    {
      attempt: 1,
      stage: 'request',
      outcome: 'failed',
      reason: 'context_too_large',
      dispatched: false,
    },
  ])
})

test('disconnect and close cancel the advisor request with bounded cleanup', async (t) => {
  let started
  const entered = new Promise((resolve) => {
    started = resolve
  })
  const { broker, tool } = await client(t, {
    ...fixture(t),
    advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
    advisorToken: 'local',
    fetchImpl: async (_url, init) => {
      started()
      return new Promise((_resolve, reject) =>
        init.signal.addEventListener(
          'abort',
          () => reject(new Error('PRIVATE_SENTINEL')),
          { once: true }
        )
      )
    },
  })
  const abort = new AbortController()
  const call = tool('ask_review_advisor', question, { signal: abort.signal })
  const rejected = assert.rejects(call)
  await entered
  abort.abort()
  await rejected
  await broker.close()
  assert.equal(broker.diagnostics().completed, 0)
  assert.equal(broker.diagnostics().cancelled, 1)
  assert.deepEqual(broker.diagnostics().attempt_outcomes, [
    {
      attempt: 1,
      stage: 'dispatch',
      outcome: 'failed',
      reason: 'cancelled',
      dispatched: true,
    },
  ])
})

test('advisor deadline is diagnosed as timeout without changing cancellation behavior', async (t) => {
  const originalSetTimeout = global.setTimeout
  const originalClearTimeout = global.clearTimeout
  let deadline
  let started
  const entered = new Promise((resolve) => {
    started = resolve
  })
  const dormantTimer = originalSetTimeout(() => {}, 0)
  originalClearTimeout(dormantTimer)
  global.setTimeout = (callback, delay, ...args) => {
    if (delay === 480000) {
      deadline = () => callback(...args)
      return dormantTimer
    }
    return originalSetTimeout(callback, delay, ...args)
  }
  try {
    const { broker, tool } = await client(t, {
      ...fixture(t),
      advisorUrl: 'http://127.0.0.1:12345/v1/chat/completions',
      advisorToken: 'local',
      fetchImpl: async (_url, init) => {
        started()
        return new Promise((_resolve, reject) =>
          init.signal.addEventListener(
            'abort',
            () => reject(new Error('PRIVATE_SENTINEL')),
            { once: true }
          )
        )
      },
    })
    const pending = tool('ask_review_advisor', question)
    await entered
    assert.equal(typeof deadline, 'function')
    deadline()
    const result = await pending
    assert.equal(result.result.content[0].text, 'cancelled')
    assert.equal(broker.diagnostics().cancelled, 1)
    assert.equal(broker.diagnostics().failed, 1)
    assert.deepEqual(broker.diagnostics().attempt_outcomes, [
      {
        attempt: 1,
        stage: 'dispatch',
        outcome: 'failed',
        reason: 'timeout',
        dispatched: true,
      },
    ])
    assert.doesNotMatch(
      JSON.stringify(broker.diagnostics()),
      /PRIVATE_SENTINEL/
    )
  } finally {
    global.setTimeout = originalSetTimeout
    global.clearTimeout = originalClearTimeout
  }
})

test('failed error responses settle request tracking without unhandled rejections', () => {
  const output = execFileSync(
    process.execPath,
    [
      '-e',
      `
      const http = require('node:http')
      const { EventEmitter } = require('node:events')
      let handle
      http.createServer = (callback) => {
        handle = callback
        const server = new EventEmitter()
        server.listen = (_port, _host, ready) => ready()
        server.address = () => ({ port: 12345 })
        server.close = (done) => done()
        return server
      }
      const unhandled = []
      process.on('unhandledRejection', () => unhandled.push('rejected'))
      ;(async () => {
        const { startReviewTools } = require(process.argv[1])
        const broker = await startReviewTools({
          repo: '.',
          head: 'a'.repeat(40),
          policy: 'b'.repeat(40),
        })
        handle({ headers: {} }, {
          destroyed: false,
          writableEnded: false,
          writeHead() { throw new Error('synthetic response write failed') },
        })
        await new Promise((resolve) => setImmediate(resolve))
        let status, ended = false
        handle({ headers: {} }, {
          destroyed: false,
          writableEnded: false,
          writeHead(value) { status = value },
          end() { ended = true },
        })
        await new Promise((resolve) => setImmediate(resolve))
        await broker.close()
        process.stdout.write(JSON.stringify({
          unhandled: unhandled.length, status, ended, closed: true,
        }))
      })().catch(() => { process.exitCode = 1 })
      `,
      path.join(__dirname, 'ocr-review-tools.cjs'),
    ],
    { encoding: 'utf8', timeout: 5000 }
  )
  assert.deepEqual(JSON.parse(output), {
    unhandled: 0,
    status: 403,
    ended: true,
    closed: true,
  })
})
