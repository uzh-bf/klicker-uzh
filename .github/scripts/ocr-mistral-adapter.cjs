#!/usr/bin/env node
'use strict'

// Runner-local loopback adapter that exposes an OpenAI-compatible chat
// completions endpoint backed by a fixed, allowlisted upstream. OpenCodeReview
// talks to this process over loopback with a short-lived capability token; the
// real upstream key never leaves the adapter. Native provider assistant
// messages are retained in bounded process memory and restored when OCR
// replays a conversation, because the flattened OpenAI transcript loses the
// reasoning chunks the reasoning model needs to continue.

const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const https = require('node:https')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { EventEmitter, once } = require('node:events')
const timers = require('node:timers/promises')
const { StringDecoder } = require('node:string_decoder')
const { Readable } = require('node:stream')

const MISTRAL_URL = 'https://api.mistral.ai/v1/chat/completions'
const MISTRAL_MODEL = 'zai-glm-5-3'
const MISTRAL_FLASH_MODEL = 'zai-glm-5-3-flash'
const MISTRAL_DEEPSEEK_MODEL = 'deepseek-v4-1-flash-1017'
const MISTRAL_EFFORT = 'max'

// USD per million tokens, checked 2026-10-16 against the provider's model page.
const MISTRAL_PRICING = {
  date: '2026-10-16',
  source: 'https://docs.mistral.ai/models/zai-glm-5-3',
  input: 1.4,
  cachedInput: 0.14,
  output: 4.4,
}
const MOAT_URL = 'https://api.commandcode.ai/inference/v1/chat/completions'
const MOAT_FLASH_MODEL = 'z-ai/glm-5.3-flash'
const MOAT_ADVISOR_MODEL = 'zai-org/GLM-5.3'
const MOAT_PRICING = {
  date: '2026-11-26',
  source: 'https://commandcode.ai/docs/moat',
}
const PROVIDERS = {
  'moat-flash': {
    name: 'moat-flash',
    label: 'Command Code MOAT',
    url: MOAT_URL,
    model: MOAT_FLASH_MODEL,
    responseModels: [MOAT_FLASH_MODEL],
    secret: 'CMD_API_KEY',
    pricing: {
      ...MOAT_PRICING,
      input: 0.045,
      cachedInput: 0.009,
      output: 0.15,
    },
  },
  'moat-advisor': {
    name: 'moat-advisor',
    label: 'Command Code MOAT',
    url: MOAT_URL,
    model: MOAT_ADVISOR_MODEL,
    responseModels: [MOAT_ADVISOR_MODEL],
    secret: 'CMD_API_KEY',
    pricing: { ...MOAT_PRICING, input: 0.49, cachedInput: 0.091, output: 1.54 },
  },
  mistral: {
    name: 'mistral',
    label: 'Mistral',
    url: MISTRAL_URL,
    model: MISTRAL_MODEL,
    responseModels: [MISTRAL_MODEL],
    secret: 'MISTRAL_API_KEY',
    pricing: MISTRAL_PRICING,
  },
  'mistral-flash': {
    name: 'mistral-flash',
    label: 'Mistral',
    url: MISTRAL_URL,
    model: MISTRAL_FLASH_MODEL,
    responseModels: [MISTRAL_FLASH_MODEL],
    secret: 'MISTRAL_API_KEY',
    pricing: {
      date: '2026-10-23',
      source: 'https://docs.mistral.ai/models/zai-glm-5-3-flash',
      input: 0.15,
      cachedInput: 0.03,
      output: 0.5,
    },
  },
  'mistral-deepseek': {
    name: 'mistral-deepseek',
    label: 'Mistral',
    url: MISTRAL_URL,
    model: MISTRAL_DEEPSEEK_MODEL,
    responseModels: [MISTRAL_DEEPSEEK_MODEL],
    secret: 'MISTRAL_API_KEY',
    pricing: {
      date: '2026-10-28',
      source: 'https://docs.mistral.ai/models/deepseek-v4-flash-1017',
      input: 0.3,
      cachedInput: 0.007,
      output: 1.2,
    },
  },
  openrouter: {
    name: 'openrouter',
    label: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'deepseek/deepseek-v4.1-flash-1017',
    responseModels: [
      'deepseek/deepseek-v4.1-flash-1017',
      'deepseek/deepseek-v4.1-flash-20261017',
    ],
    secret: 'OPENROUTER_API_KEY',
    pricing: {
      date: '2026-10-17',
      source: 'https://openrouter.ai/deepseek/deepseek-v4.1-flash-1017',
      input: 0.15,
      cachedInput: 0.003,
      output: 0.6,
    },
  },
}
const COST_STAGES = ['adapter', 'preflight', 'topology']
const COST_USAGE_FIELDS = [
  'prompt_tokens',
  'completion_tokens',
  'cached_prompt_tokens',
  'uncached_prompt_tokens',
  'responses',
  'upstream_attempts',
  'missing_usage',
  'cache_usage_responses',
  'missing_cache_usage',
  'invalid_cache_usage',
  'unfinished_requests',
]

const MAX_REQUEST_BYTES = 2 * 1024 * 1024
const MAX_RESPONSE_BYTES = 32 * 1024 * 1024
const MAX_UPSTREAM_ERROR_BODY_BYTES = 16 * 1024
const UPSTREAM_ERROR_CODES = new Set([400, 401, 402, 403, 408, 429, 502, 503])
const OPENROUTER_LIMIT_REASONS = {
  openrouter_key_limit: 'key_budget_exhausted',
  openrouter_guardrail_budget: 'guardrail_budget_exhausted',
  openrouter_in_flight_budget: 'in_flight_budget_exhausted',
  openrouter_credits: 'credits_insufficient',
}
const UPSTREAM_ERROR_REASONS = new Set([
  ...Object.values(OPENROUTER_LIMIT_REASONS),
  'unknown',
])
const DEFAULT_TIMEOUT_MS = 45 * 60 * 1000
const DEFAULT_MAX_LIFETIME_MS = 50 * 60 * 1000
const DEFAULT_MAX_HISTORY_ENTRIES = 2000
const DEFAULT_MAX_HISTORY_BYTES = 128 * 1024 * 1024
const STARTUP_TIMEOUT_MS = 5000
const SHUTDOWN_TIMEOUT_MS = 5000
const SHUTDOWN_DRAIN_TIMEOUT_MS = 1000
const MAX_DIAGNOSTIC_CONVERSATIONS = 256

const LOOPBACK_HOST = '127.0.0.1'
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])
const CHAT_PATH = '/v1/chat/completions'
const SHUTDOWN_PATH = '/shutdown'

// Only explicitly supported OpenAI-compatible fields reach the provider. Anything else
// in the incoming body (reasoning, provider, thinking, stream_options, ...) is
// dropped by omission rather than copied and filtered.
const PASSTHROUGH_FIELDS = [
  'temperature',
  'top_p',
  'top_k',
  'n',
  'stop',
  'presence_penalty',
  'frequency_penalty',
  'random_seed',
  'seed',
  'response_format',
  'logprobs',
  'top_logprobs',
  'parallel_tool_calls',
  'prediction',
  'prompt_mode',
  'tools',
  'tool_choice',
]

const CLIENT_ERROR_CODES = new Set([
  'invalid_request',
  'invalid_json',
  'malformed_chunk',
  'malformed_tool_calls',
  'model_mismatch',
  'stream_unsupported',
])

class AdapterError extends Error {
  constructor(code, message) {
    super(message ?? code)
    this.name = 'AdapterError'
    this.code = code
  }
}

const PROVIDER_AVAILABILITY_REASONS = new Set([
  'provider_paused',
  'provider_payment_required',
])

function invalidProviderPause() {
  return new AdapterError(
    'invalid_provider_pause',
    'provider pause must be true or false'
  )
}

function parseProviderPause(value) {
  if (
    value === undefined ||
    value === '' ||
    value === 'false' ||
    value === false
  )
    return false
  if (value === 'true' || value === true) return true
  throw invalidProviderPause()
}

function createProviderAvailability(paused = false) {
  if (typeof paused !== 'boolean') throw invalidProviderPause()
  let reason = paused ? 'provider_paused' : null
  const unavailable = new AbortController()
  return {
    signal: unavailable.signal,
    get reason() {
      return reason
    },
    markPaymentRequired() {
      if (reason === null) reason = 'provider_payment_required'
      unavailable.abort()
    },
    snapshot() {
      return {
        status: reason === null ? 'available' : 'unavailable',
        reason,
      }
    },
  }
}

function providerAvailabilityError(reason) {
  if (!PROVIDER_AVAILABILITY_REASONS.has(reason)) return null
  const error = new AdapterError(reason, 'provider unavailable')
  error.status = reason === 'provider_payment_required' ? 402 : 403
  error.retryable = false
  return error
}

function reportProviderAvailability(availability) {
  let reason
  try {
    reason = availability?.reason
  } catch {
    return
  }
  if (!PROVIDER_AVAILABILITY_REASONS.has(reason)) return
  const line = `OCR provider availability status=unavailable reason=${reason}\n`
  try {
    if (process.env.OCR_ADAPTER_PROGRESS_FD === '3') fs.writeSync(3, line)
    else process.stderr.write(line)
  } catch {
    // Availability reporting must not replace the adapter result.
  }
  for (const [name, contents] of [
    ['GITHUB_STEP_SUMMARY', line],
    ['GITHUB_OUTPUT', `provider_unavailable=${reason}\n`],
  ]) {
    const file = process.env[name]
    if (typeof file !== 'string' || file.length === 0) continue
    try {
      fs.appendFileSync(file, contents)
    } catch {
      // Output sinks are best effort and cannot change the adapter outcome.
    }
  }
}

function providerConfig(name = 'mistral') {
  if (!Object.hasOwn(PROVIDERS, name)) {
    throw new AdapterError('invalid_provider', 'unknown adapter provider')
  }
  return PROVIDERS[name]
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function flattenText(content) {
  if (content === undefined || content === null) return ''
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((chunk) => {
        if (typeof chunk === 'string') return chunk
        if (
          isPlainObject(chunk) &&
          typeof chunk.text === 'string' &&
          (chunk.type === undefined || chunk.type === 'text')
        ) {
          return chunk.text
        }
        throw new AdapterError(
          'malformed_chunk',
          'unrecognized response chunk shape'
        )
      })
      .join('')
  }
  throw new AdapterError('malformed_chunk', 'unrecognized response content')
}

// Thinking may nest: a thinking chunk can carry an array of text parts, or a
// deeper thinking chunk. The extraction is order preserving and deterministic
// so the same value can be reused as part of the conversation identity.
function extractThinkingChunk(chunk) {
  if (typeof chunk === 'string') return chunk
  if (isPlainObject(chunk)) {
    if (typeof chunk.thinking === 'string') return chunk.thinking
    if (chunk.thinking !== undefined) return extractThinking(chunk.thinking)
    if (typeof chunk.text === 'string') return chunk.text
  }
  throw new AdapterError(
    'malformed_chunk',
    'unrecognized reasoning chunk shape'
  )
}

function extractThinking(value) {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    let out = ''
    for (const chunk of value) out += extractThinkingChunk(chunk)
    return out
  }
  throw new AdapterError('malformed_chunk', 'unrecognized reasoning shape')
}

// reasoning_content is either a plain string or a list of nested thinking and
// text parts.
function extractReasoning(value) {
  if (value === undefined || value === null) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return extractThinking(value)
  throw new AdapterError('malformed_chunk', 'unrecognized reasoning shape')
}

// The upstream can return thinking chunks inside message.content alongside the
// answer text. Only text chunks contribute to the OCR-facing answer; thinking
// chunks are concatenated into reasoning_content. The native chunks are never
// mutated, they are retained verbatim in adapter memory.
function splitContent(content) {
  if (content === undefined || content === null) {
    return { text: '', thinking: '' }
  }
  if (typeof content === 'string') return { text: content, thinking: '' }
  if (!Array.isArray(content)) {
    throw new AdapterError('malformed_chunk', 'unrecognized response content')
  }
  let text = ''
  let thinking = ''
  for (const chunk of content) {
    if (typeof chunk === 'string') {
      text += chunk
      continue
    }
    if (isPlainObject(chunk)) {
      if (
        typeof chunk.text === 'string' &&
        (chunk.type === undefined || chunk.type === 'text')
      ) {
        text += chunk.text
        continue
      }
      if (chunk.type === 'thinking' || chunk.thinking !== undefined) {
        if (chunk.thinking !== undefined) {
          thinking += extractThinking(chunk.thinking)
        } else if (typeof chunk.text === 'string') {
          thinking += chunk.text
        } else {
          throw new AdapterError(
            'malformed_chunk',
            'unrecognized response chunk shape'
          )
        }
        continue
      }
    }
    throw new AdapterError(
      'malformed_chunk',
      'unrecognized response chunk shape'
    )
  }
  return { text, thinking }
}

function serializeToolArguments(value) {
  if (typeof value === 'string') return value
  if (value === undefined || value === null) return '{}'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function normalizeToolCalls(toolCalls) {
  if (toolCalls === undefined || toolCalls === null) return undefined
  if (!Array.isArray(toolCalls)) {
    throw new AdapterError(
      'malformed_tool_calls',
      'tool_calls must be an array'
    )
  }
  return toolCalls.map((call, index) => {
    if (!isPlainObject(call)) {
      throw new AdapterError('malformed_tool_calls', 'tool call is malformed')
    }
    const fn = call.function
    if (!isPlainObject(fn) || typeof fn.name !== 'string') {
      throw new AdapterError(
        'malformed_tool_calls',
        'tool call function is malformed'
      )
    }
    return {
      id: typeof call.id === 'string' ? call.id : `call_${index}`,
      type: 'function',
      function: {
        name: fn.name,
        arguments: serializeToolArguments(fn.arguments),
      },
    }
  })
}

function openRouterReasoning(message) {
  if (message.reasoning != null && typeof message.reasoning !== 'string')
    throw new AdapterError('malformed_chunk', 'invalid reasoning')
  if (
    message.reasoning_details != null &&
    !Array.isArray(message.reasoning_details)
  )
    throw new AdapterError('malformed_chunk', 'invalid reasoning details')
  if (message.reasoning) return message.reasoning
  const text = (message.reasoning_details ?? [])
    .map((detail) => {
      if (!isPlainObject(detail))
        throw new AdapterError('malformed_chunk', 'invalid reasoning detail')
      let value = ''
      if (detail.type === 'reasoning.text') value = detail.text
      else if (detail.type === 'reasoning.summary') value = detail.summary
      if (typeof value !== 'string')
        throw new AdapterError(
          'malformed_chunk',
          'invalid reasoning detail text'
        )
      return value
    })
    .join('')
  return text || extractReasoning(message.reasoning_content)
}

function normalizeAssistantMessage(message, provider = 'mistral') {
  if (!isPlainObject(message)) {
    throw new AdapterError('malformed_response', 'response message is missing')
  }
  try {
    const { text, thinking } = splitContent(message.content)
    const reasoning =
      thinking +
      (provider === 'openrouter'
        ? openRouterReasoning(message)
        : extractReasoning(message.reasoning_content))
    const toolCalls = normalizeToolCalls(message.tool_calls)
    // The OCR-facing content is the final text only: strict topology JSON must
    // parse and private thinking must never be mixed into review content. The
    // thinking is retained separately in reasoning_content.
    const normalized = { role: 'assistant', content: text }
    if (reasoning) normalized.reasoning_content = reasoning
    if (toolCalls) normalized.tool_calls = toolCalls
    return normalized
  } catch (error) {
    if (
      error instanceof AdapterError &&
      (error.code === 'malformed_chunk' ||
        error.code === 'malformed_tool_calls')
    ) {
      throw new AdapterError('malformed_response', 'invalid assistant response')
    }
    throw error
  }
}

function normalizeUsage(usage) {
  if (!isPlainObject(usage)) return undefined
  const normalized = {}
  for (const key of ['prompt_tokens', 'completion_tokens', 'total_tokens']) {
    if (Number.isFinite(usage[key])) normalized[key] = usage[key]
  }
  const cached = usage.prompt_tokens_details?.cached_tokens
  if (
    Number.isSafeInteger(cached) &&
    cached >= 0 &&
    Number.isSafeInteger(normalized.prompt_tokens) &&
    cached <= normalized.prompt_tokens
  ) {
    normalized.prompt_tokens_details = { cached_tokens: cached }
  }
  return Object.keys(normalized).length > 0 ? normalized : undefined
}

// OCR budgets, reports and resumes on the usage it receives. Cache reads cost a
// fraction of uncached input, so OCR sees billable usage: uncached prompt plus
// completion tokens. Without a valid cache report or completion count the usage
// passes through unchanged and the full prompt counts.
// Adapter diagnostics keep the raw provider usage.
function billableUsage(usage) {
  const cached = usage?.prompt_tokens_details?.cached_tokens
  if (cached === undefined || !Number.isSafeInteger(usage.completion_tokens)) {
    return usage
  }
  const promptTokens = usage.prompt_tokens - cached
  return {
    prompt_tokens: promptTokens,
    completion_tokens: usage.completion_tokens,
    total_tokens: promptTokens + usage.completion_tokens,
  }
}

// The OCR-facing content is the final text only so strict topology JSON still
// parses and private thinking never reaches review content; the concatenated
// thinking is kept separately in reasoning_content.
function normalizeMistralResponse(payload, provider = 'mistral') {
  const profile = providerConfig(provider)
  if (!isPlainObject(payload)) {
    throw new AdapterError('malformed_response', 'response must be an object')
  }
  // The fixed upstream must answer for the fixed model; a different model in
  // the payload means the request was routed somewhere unexpected.
  if (!profile.responseModels.includes(payload.model)) {
    throw new AdapterError(
      'response_model_mismatch',
      'upstream model does not match the fixed adapter model'
    )
  }
  const choices = payload.choices
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new AdapterError('malformed_response', 'response has no choices')
  }
  const choice = choices[0]
  if (!isPlainObject(choice)) {
    throw new AdapterError('malformed_response', 'response choice is malformed')
  }
  const message = normalizeAssistantMessage(choice.message, provider)
  if (typeof choice.finish_reason !== 'string') {
    throw new AdapterError('malformed_response', 'completion status is missing')
  }
  const finishReason = choice.finish_reason
  const normalized = {
    id:
      typeof payload.id === 'string'
        ? payload.id
        : `chatcmpl-${crypto.randomUUID()}`,
    object: 'chat.completion',
    created: Number.isInteger(payload.created)
      ? payload.created
      : Math.floor(Date.now() / 1000),
    model: profile.model,
    choices: [{ index: 0, message, finish_reason: finishReason }],
  }
  const usage = normalizeUsage(payload.usage)
  if (usage) normalized.usage = usage
  return normalized
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (isPlainObject(value)) {
    const ordered = {}
    for (const key of Object.keys(value).sort()) {
      ordered[key] = canonicalize(value[key])
    }
    return ordered
  }
  return value === undefined ? null : value
}

function hashIdentity(value) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(canonicalize(value)))
    .digest('hex')
}

function contentIdentity(content) {
  if (content === undefined || content === null) return ''
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return flattenText(content)
  throw new AdapterError('invalid_request', 'unsupported message content')
}

// A turn identity is the message fields OCR can echo back, never the tool-call
// id alone: concurrent review groups can reuse ids, so the full turn plus the
// preceding history disambiguates them. reasoning_content is excluded because
// the CLI may accept but not echo that field, so a replay identity must match
// on the actual final text even when the thinking is omitted.
function messageIdentity(message) {
  if (!isPlainObject(message)) {
    throw new AdapterError('invalid_request', 'message must be an object')
  }
  const identity = {
    role: typeof message.role === 'string' ? message.role : null,
    content: contentIdentity(message.content),
  }
  if (message.role === 'assistant') {
    const toolCalls = normalizeToolCalls(message.tool_calls)
    if (toolCalls) identity.tool_calls = toolCalls
  } else {
    if (typeof message.tool_call_id === 'string') {
      identity.tool_call_id = message.tool_call_id
    }
    if (typeof message.name === 'string') identity.name = message.name
  }
  return identity
}

function normalizeMessage(message) {
  if (!isPlainObject(message)) {
    throw new AdapterError('invalid_request', 'message must be an object')
  }
  const normalized = { role: message.role }
  normalized.content = contentIdentity(message.content)
  if (message.role === 'assistant') {
    const reasoning = extractReasoning(message.reasoning_content)
    if (reasoning) normalized.reasoning_content = reasoning
    const toolCalls = normalizeToolCalls(message.tool_calls)
    if (toolCalls) normalized.tool_calls = toolCalls
  } else {
    if (typeof message.tool_call_id === 'string') {
      normalized.tool_call_id = message.tool_call_id
    }
    if (typeof message.name === 'string') normalized.name = message.name
  }
  return normalized
}

// Bounded per-listener memory of native assistant turns. Entries are keyed by
// the normalized assistant turn together with the preceding history. A second
// store of the same turn is fine; a conflicting native for the same identity, a
// bound overflow, or a replay that cannot be matched fails closed instead of
// silently forwarding the flattened transcript.
function createHistoryStore(options = {}) {
  const provider = providerConfig(options.provider).name
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_HISTORY_ENTRIES
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_HISTORY_BYTES
  const native = new Map()
  const reasonedTurns = new Map()
  const scopedTurns = new Map()
  const diagnostics = {
    prefix_hits: 0,
    compressed_hits: 0,
    misses: 0,
    miss_no_reasoning: 0,
    miss_unknown_turn: 0,
    miss_ambiguous_turn: 0,
    replay_bytes: 0,
  }
  let entries = 0
  let bytes = 0

  function keyFor(prefixIdentities, assistantIdentity) {
    return hashIdentity({
      prefix: prefixIdentities,
      assistant: assistantIdentity,
    })
  }

  function reasonedKey(message) {
    const reasoning = extractReasoning(message.reasoning_content)
    if (!reasoning) return undefined
    return hashIdentity({ assistant: messageIdentity(message), reasoning })
  }

  function scopedKey(message, scope) {
    if (
      typeof scope !== 'string' ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(scope) ||
      !message.tool_calls?.length
    )
      return undefined
    const assistant = messageIdentity(message)
    // OCR's VisibleContent removes these tags and trims outer whitespace.
    // The conversation key supplies provenance when compression replaces the
    // prefix and the SDK omits reasoning from an otherwise exact tool turn.
    assistant.content = assistant.content
      .replaceAll('<think>', '')
      .replaceAll('</think>', '')
      .trim()
    return hashIdentity({ scope, assistant })
  }

  function remember(prefixMessages, nativeMessage, scope) {
    const normalized = normalizeAssistantMessage(nativeMessage, provider)
    const prefix = prefixMessages.map(messageIdentity)
    const identity = messageIdentity(normalized)
    const key = keyFor(prefix, identity)
    const serialized = JSON.stringify(nativeMessage)
    const size = Buffer.byteLength(serialized, 'utf8')
    const existing = native.get(key)
    if (existing) {
      if (existing.serialized !== serialized) {
        throw new AdapterError(
          'history_collision',
          'conflicting native reasoning for an identical turn'
        )
      }
      return
    }
    if (entries + 1 > maxEntries || bytes + size > maxBytes) {
      throw new AdapterError(
        'history_exhausted',
        'native reasoning history bound exceeded'
      )
    }
    const restorable = { ...nativeMessage }
    delete restorable.index
    const entry = { serialized, size, digest: hashIdentity(restorable) }
    native.set(key, entry)
    const turnKey = reasonedKey(normalized)
    if (turnKey) {
      // Compression rewrites the prefix. Only an exact reasoned turn with one
      // distinct native payload can be restored independently of that prefix.
      const prior = reasonedTurns.get(turnKey)
      if (!reasonedTurns.has(turnKey)) reasonedTurns.set(turnKey, entry)
      else if (prior?.digest !== entry.digest) reasonedTurns.set(turnKey, null)
    }
    const scoped = scopedKey(normalized, scope)
    if (scoped) {
      const prior = scopedTurns.get(scoped)
      if (!scopedTurns.has(scoped)) scopedTurns.set(scoped, entry)
      else if (prior?.digest !== entry.digest) scopedTurns.set(scoped, null)
    }
    entries += 1
    bytes += size
  }

  function restoreAssistant(prefixMessages, message, scope) {
    const normalized = normalizeMessage(message)
    const prefix = prefixMessages.map(messageIdentity)
    const identity = messageIdentity(normalized)
    const key = keyFor(prefix, identity)
    let existing = native.get(key)
    if (existing) diagnostics.prefix_hits += 1
    else {
      const turnKey = reasonedKey(normalized)
      existing = turnKey
        ? reasonedTurns.get(turnKey)
        : scopedTurns.get(scopedKey(normalized, scope))
      if (existing === null) {
        diagnostics.misses += 1
        diagnostics.miss_ambiguous_turn += 1
        throw new AdapterError('history_collision', 'ambiguous compressed turn')
      }
      if (existing) diagnostics.compressed_hits += 1
    }
    if (!existing) {
      // Every replayed assistant turn must be one this adapter produced and
      // retained. A miss means flattening would silently lose the native
      // reasoning, so it fails closed even when the SDK omitted
      // reasoning_content, rather than falling back to the flattened turn. The
      // binary's first request carries no assistant messages.
      diagnostics.misses += 1
      diagnostics[
        reasonedKey(normalized) ? 'miss_unknown_turn' : 'miss_no_reasoning'
      ] += 1
      throw new AdapterError(
        'history_missing',
        'native assistant state is unavailable for a replayed turn'
      )
    }
    const nativeMessage = JSON.parse(existing.serialized)
    diagnostics.replay_bytes += existing.size
    // Mistral returns a message index but rejects it in request messages.
    delete nativeMessage.index
    return nativeMessage
  }

  function restoreMessages(messages, scope) {
    if (!Array.isArray(messages)) {
      throw new AdapterError('invalid_request', 'request must include messages')
    }
    return messages.map((message, index) => {
      if (message?.role === 'assistant') {
        return restoreAssistant(messages.slice(0, index), message, scope)
      }
      return normalizeMessage(message)
    })
  }

  return {
    remember,
    restoreMessages,
    entryCount: () => entries,
    byteCount: () => bytes,
    diagnostics: () => ({ ...diagnostics }),
  }
}

function translateMistralRequest(
  body,
  history = createHistoryStore(),
  provider = 'mistral'
) {
  const profile = providerConfig(provider)
  if (!isPlainObject(body)) {
    throw new AdapterError('invalid_request', 'request body must be an object')
  }
  if (body.stream === true) {
    throw new AdapterError(
      'stream_unsupported',
      'streaming responses are not supported'
    )
  }
  if (
    body.model !== undefined &&
    body.model !== null &&
    body.model !== profile.model
  ) {
    throw new AdapterError(
      'model_mismatch',
      'requested model is not the fixed adapter model'
    )
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new AdapterError('invalid_request', 'request must include messages')
  }
  const effort = body.reasoning_effort ?? MISTRAL_EFFORT
  if (effort !== 'high' && effort !== 'max') {
    throw new AdapterError(
      'invalid_request',
      'reasoning effort must be high or max'
    )
  }
  if (
    [
      'openrouter',
      'mistral-flash',
      'mistral-deepseek',
      'moat-flash',
      'moat-advisor',
    ].includes(provider) &&
    effort !== 'max'
  ) {
    throw new AdapterError('invalid_request', 'draft reasoning must be max')
  }

  const translated = {
    model: profile.model,
    messages: history.restoreMessages(body.messages, body.prompt_cache_key),
    ...(provider === 'openrouter'
      ? { reasoning: { effort: 'max' } }
      : { reasoning_effort: effort }),
  }
  if (body.prompt_cache_key !== undefined) {
    if (
      typeof body.prompt_cache_key !== 'string' ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(body.prompt_cache_key)
    ) {
      throw new AdapterError('invalid_request', 'invalid prompt cache key')
    }
    translated.prompt_cache_key = body.prompt_cache_key
  }
  for (const field of PASSTHROUGH_FIELDS) {
    if (body[field] !== undefined && body[field] !== null) {
      translated[field] = body[field]
    }
  }
  const maxTokens =
    body.max_completion_tokens !== undefined &&
    body.max_completion_tokens !== null
      ? body.max_completion_tokens
      : body.max_tokens
  if (maxTokens !== undefined && maxTokens !== null) {
    translated.max_tokens = maxTokens
  }
  if (hasCompletionTool(body) && typeof translated.tool_choice !== 'object') {
    // OCR completes through task_done. Optional tool use lets a prose answer
    // enter its zero-tool retry path, which replays the growing history.
    translated.tool_choice =
      provider === 'openrouter' || provider.startsWith('moat-')
        ? 'required'
        : 'any'
  }
  return translated
}

// Only a complete checkpoint can start a fresh draft pass. OCR can return
// an ordinary tool error for a malformed task_done and continue the same pass.
function isDraftCheckpoint(call) {
  if (call.function.name !== 'task_done') return false
  try {
    const args = JSON.parse(call.function.arguments) ?? {}
    return (
      isPlainObject(args) && [undefined, 'DONE', 'FAILED'].includes(args.state)
    )
  } catch {
    return false
  }
}

function hasCompletionTool(body) {
  return (
    Array.isArray(body.tools) &&
    body.tools.some(
      (tool) => tool?.type === 'function' && tool.function?.name === 'task_done'
    )
  )
}

function timingSafeEqual(left, right) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

function isAuthorized(headers, token) {
  const header = headers.authorization
  if (typeof header !== 'string') return false
  const match = /^Bearer (.+)$/.exec(header)
  if (!match) return false
  return timingSafeEqual(match[1], token)
}

function sendJson(res, status, payload) {
  if (res.writableEnded || res.destroyed) return
  const body = JSON.stringify(payload)
  try {
    res.writeHead(status, {
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(body),
    })
    res.end(body)
  } catch {
    // The caller disconnected; there is nothing to report upstream.
  }
}

function statusForErrorCode(code) {
  if (code === 'provider_paused') return 403
  if (code === 'provider_payment_required') return 402
  if (
    code === 'required_tool_call_missing' ||
    code === 'truncated_completion'
  ) {
    return 422
  }
  if (code === 'request_too_large') return 413
  if (code === 'upstream_timeout') return 504
  if (code === 'history_missing') return 409
  if (code === 'history_collision' || code === 'history_exhausted') return 502
  if (CLIENT_ERROR_CODES.has(code)) return 400
  return 502
}

function sendAdapterError(res, error) {
  const code = error instanceof AdapterError ? error.code : 'internal_error'
  sendJson(res, statusForErrorCode(code), {
    error: { message: 'adapter request failed', code },
  })
}

function readRequestBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let received = 0
    let tooLarge = false
    req.on('data', (chunk) => {
      received += chunk.length
      if (tooLarge) {
        if (received > limit * 4) {
          reject(
            new AdapterError('request_too_large', 'request body too large')
          )
          req.destroy()
        }
        return
      }
      if (received > limit) {
        tooLarge = true
        chunks.length = 0
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) {
        reject(new AdapterError('request_too_large', 'request body too large'))
        return
      }
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
    req.on('close', () => {
      if (!req.complete) {
        reject(new AdapterError('invalid_request', 'request body incomplete'))
      }
    })
  })
}

async function readBoundedBody(response, limit) {
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader()
    const chunks = []
    let received = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      received += value.length
      if (received > limit) {
        try {
          await reader.cancel()
        } catch {
          // Ignore cancellation errors while failing closed on size.
        }
        throw new AdapterError(
          'response_too_large',
          'upstream response too large'
        )
      }
      chunks.push(Buffer.from(value))
    }
    return Buffer.concat(chunks).toString('utf8')
  }
  throw new AdapterError(
    'upstream_error',
    'upstream returned no streaming body'
  )
}

async function drain(response, limit) {
  try {
    return await readBoundedBody(response, limit)
  } catch {
    // The diagnostic body is discarded on purpose.
    return undefined
  }
}

// Provider messages and metadata remain private; retain only fixed error details
// from a small, already bounded JSON response.
function upstreamErrorDetails(body, provider, status) {
  const details = { code: 'unknown', reason: 'unknown' }
  if (
    typeof body !== 'string' ||
    Buffer.byteLength(body, 'utf8') > MAX_UPSTREAM_ERROR_BODY_BYTES
  )
    return details
  let payload
  try {
    payload = JSON.parse(body)
  } catch {
    return details
  }
  const error = payload?.error
  if (!isPlainObject(error)) return details
  if (UPSTREAM_ERROR_CODES.has(error.code)) details.code = error.code
  if (provider !== 'openrouter' || ![402, 403].includes(status)) return details
  if (Object.hasOwn(error, 'metadata')) {
    if (!isPlainObject(error.metadata)) return details
    if (Object.hasOwn(error.metadata, 'limit_source')) {
      const source = error.metadata.limit_source
      if (
        typeof source === 'string' &&
        Object.hasOwn(OPENROUTER_LIMIT_REASONS, source)
      )
        details.reason = OPENROUTER_LIMIT_REASONS[source]
      return details
    }
  }
  if (
    status === 403 &&
    typeof error.message === 'string' &&
    /^Key limit exceeded(?:$|[\s.:(])/i.test(error.message)
  )
    details.reason = 'key_budget_exhausted'
  return details
}

// Fetch's implicit five-minute header/body deadlines would preempt the
// adapter's AbortController. Native HTTPS leaves that existing deadline in
// charge, makes one request, and never follows a redirect.
function requestMistral(url, options) {
  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: options.method,
        headers: { ...options.headers, 'accept-encoding': 'identity' },
        signal: options.signal,
        timeout: 0,
      },
      (response) => {
        const status = response.statusCode
        if (
          [301, 302, 303, 307, 308].includes(status) &&
          response.headers.location
        ) {
          response.destroy()
          reject(new Error('upstream redirect refused'))
          return
        }
        resolve({
          status,
          ok: status >= 200 && status < 300,
          retryAfter: response.headers['retry-after'],
          body: Readable.toWeb(response),
        })
      }
    )
    request.on('error', reject)
    request.end(options.body)
  })
}

const FAILURE_CATEGORIES = [
  'local_rejection',
  'history_missing',
  'upstream_throttled',
  'upstream_rejected',
  'upstream_server_error',
  'upstream_timeout',
  'transport_error',
  'malformed_response',
  'adapter_error',
  'required_tool_call_missing',
  'length_no_tool',
  'truncated_completion',
  'cancelled',
]

function recordFailure(counters, category) {
  for (const counter of counters) counter.failures[category] += 1
}

function upstreamFailure(status) {
  if (status === 429) return 'upstream_throttled'
  if (status >= 500 && status < 600) return 'upstream_server_error'
  return 'upstream_rejected'
}

function responseFailure(error) {
  if (error instanceof AdapterError) {
    if (
      ['malformed_response', 'response_too_large', 'upstream_error'].includes(
        error.code
      )
    )
      return 'malformed_response'
    if (error.code === 'history_missing') return 'history_missing'
    return 'adapter_error'
  }
  return 'transport_error'
}

function createExecutionCounters() {
  return {
    failures: Object.fromEntries(
      FAILURE_CATEGORIES.map((category) => [category, 0])
    ),
    requests: 0,
    upstream_attempts: 0,
    responses: 0,
    missing_usage: 0,
    main_no_tool_responses: 0,
    length_finishes: 0,
    truncated_completions: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    cached_prompt_tokens: 0,
    uncached_prompt_tokens: 0,
    cache_usage_responses: 0,
    missing_cache_usage: 0,
    invalid_cache_usage: 0,
    max_request_bytes: 0,
    request_bytes: 0,
    response_bytes: 0,
    request_duration_ms: 0,
    max_request_duration_ms: 0,
    accepted_responses: 0,
    max_accepted_response_duration_ms: 0,
    accepted_responses_over_300s: 0,
  }
}

function recordResponseUsage(counter, usage, rawUsage) {
  counter.responses += 1
  let incompleteUsage = false
  for (const field of ['prompt_tokens', 'completion_tokens']) {
    const value = usage?.[field]
    if (Number.isSafeInteger(value) && value >= 0) counter[field] += value
    else incompleteUsage = true
  }
  if (incompleteUsage) counter.missing_usage += 1
  const cached = usage?.prompt_tokens_details?.cached_tokens
  if (cached !== undefined) {
    counter.cache_usage_responses += 1
    counter.cached_prompt_tokens += cached
    counter.uncached_prompt_tokens += usage.prompt_tokens - cached
  } else if (rawUsage?.prompt_tokens_details?.cached_tokens !== undefined) {
    counter.invalid_cache_usage += 1
  } else counter.missing_cache_usage += 1
}

// Independent evidence: these events never feed OCR budgets or aggregate costs.
function createUsageJournal(file, options = {}) {
  const invocation = crypto.randomBytes(16).toString('hex')
  const maxBytes = options.maxBytes ?? 8 * 1024 * 1024
  const maxRecords = options.maxRecords ?? 16384
  let status = file ? 'recording' : 'disabled'
  let written = 0
  let dropped = 0
  function write(value) {
    if (status === 'disabled') return
    if (status !== 'recording') {
      dropped += 1
      return
    }
    let fd
    try {
      fd = fs.openSync(
        file,
        fs.constants.O_WRONLY |
          fs.constants.O_APPEND |
          fs.constants.O_CREAT |
          fs.constants.O_NOFOLLOW |
          fs.constants.O_NONBLOCK,
        0o600
      )
      const stat = fs.fstatSync(fd)
      if (!stat.isFile()) throw new Error('invalid_journal')
      fs.fchmodSync(fd, 0o600)
      const row = {
        schema: 'ocr-usage-events/v1',
        invocation,
        ...Object.fromEntries(
          [
            'event',
            'stage',
            'provider',
            'model',
            'kind',
            'conversation',
            'attempt',
            'prompt_tokens',
            'completion_tokens',
            'cached_prompt_tokens',
            'uncached_prompt_tokens',
            'reasoning_tokens',
            'reasoning_bytes',
            'content_bytes',
            'tool_calls',
            'tool_arguments_bytes',
            'outcome',
            'failure',
            'finish_reason',
            'http_status',
          ]
            .filter((field) => Object.hasOwn(value, field))
            .map((field) => [field, value[field]])
        ),
      }
      let buffer = Buffer.from(`${JSON.stringify(row)}\n`)
      if (
        written >= maxRecords - 1 ||
        stat.size + buffer.length + 256 > maxBytes
      ) {
        status = 'truncated'
        dropped += 1
        buffer = Buffer.from(
          `${JSON.stringify({
            schema: row.schema,
            invocation,
            event: 'truncated',
          })}\n`
        )
        if (stat.size + buffer.length > maxBytes) return
      }
      let offset = 0
      while (offset < buffer.length) {
        const count = fs.writeSync(fd, buffer, offset)
        if (!count) throw new Error('short_journal_write')
        offset += count
      }
      written += 1
    } catch {
      status = 'unavailable'
      dropped += 1
      try {
        fs.writeSync(2, 'OCR usage journal unavailable\n')
      } catch {}
    } finally {
      if (fd !== undefined) {
        try {
          fs.closeSync(fd)
        } catch {}
      }
    }
  }
  return { write, snapshot: () => ({ status, written, dropped }) }
}

function observedUsage(payload) {
  const count = (value) =>
    Number.isSafeInteger(value) && value >= 0 ? value : null
  const prompt = count(payload?.usage?.prompt_tokens)
  const cached = count(payload?.usage?.prompt_tokens_details?.cached_tokens)
  return {
    prompt_tokens: prompt,
    completion_tokens: count(payload?.usage?.completion_tokens),
    cached_prompt_tokens:
      prompt !== null && cached !== null && cached <= prompt ? cached : null,
    uncached_prompt_tokens:
      prompt !== null && cached !== null && cached <= prompt
        ? prompt - cached
        : null,
  }
}

function observedResponseShape(payload, provider) {
  const completion = payload?.usage?.completion_tokens
  const reasoning = payload?.usage?.completion_tokens_details?.reasoning_tokens
  const observed = {
    reasoning_tokens:
      Number.isSafeInteger(completion) &&
      completion >= 0 &&
      Number.isSafeInteger(reasoning) &&
      reasoning >= 0 &&
      reasoning <= completion
        ? reasoning
        : null,
    reasoning_bytes: null,
    content_bytes: null,
    tool_calls: null,
    tool_arguments_bytes: null,
  }
  // Shape evidence is independent of response acceptance and budget accounting.
  try {
    const message = normalizeAssistantMessage(
      payload?.choices?.[0]?.message,
      provider
    )
    observed.reasoning_bytes = Buffer.byteLength(
      message.reasoning_content ?? ''
    )
    observed.content_bytes = Buffer.byteLength(message.content)
    observed.tool_calls = message.tool_calls?.length ?? 0
    observed.tool_arguments_bytes = (message.tool_calls ?? []).reduce(
      (bytes, call) => bytes + Buffer.byteLength(call.function.arguments),
      0
    )
  } catch {}
  return observed
}

const OBSERVED_TOOLS = [
  'read_review_context',
  'ask_review_advisor',
  'lookup_library_docs',
]

// Normalize the two legacy HTTP-date forms before checking the exact UTC
// representation. Native parsing alone assumes local time for asctime and a
// fixed century for two-digit years (RFC 9110 section 5.6.7).
function normalizeHttpDate(value, now) {
  const asctime =
    /^([A-Z][a-z]{2}) ([A-Z][a-z]{2}) ( \d|\d{2}) (\d{2}:\d{2}:\d{2}) (\d{4})$/.exec(
      value
    )
  if (asctime) {
    const [, weekday, month, day, time, year] = asctime
    return `${weekday}, ${day.replace(' ', '0')} ${month} ${year} ${time} GMT`
  }

  const rfc850 =
    /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{2})-([A-Z][a-z]{2})-(\d{2}) (\d{2}:\d{2}:\d{2}) GMT$/.exec(
      value
    )
  if (!rfc850) return value
  const [, weekday, day, month, shortYear, time] = rfc850
  const limit = new Date(now)
  const lastYear = limit.getUTCFullYear() + 50
  limit.setUTCFullYear(lastYear)
  const year = lastYear - ((lastYear - Number(shortYear)) % 100)
  const date = `${weekday.slice(0, 3)}, ${day} ${month} ${year} ${time} GMT`
  // Beyond the 50-year cutoff the prior century applies, so the delay expired.
  return Date.parse(date) > limit.getTime() ? '' : date
}

function retryAfterMs(value) {
  if (typeof value !== 'string') return 0
  if (/^\d+$/.test(value)) return Number(value) * 1000
  const now = Date.now()
  const normalized = normalizeHttpDate(value, now)
  const date = new Date(normalized)
  return date > now && date.toUTCString() === normalized
    ? date.getTime() - now
    : 0
}

// OCR owns retries. One existing worker tests recovery before both can proceed.
function createReviewThrottle(now, maxLifetimeMs, availability) {
  const events = new EventEmitter()
  let pauseUntil = 0
  let backoffMs = 0
  let probe = null

  return {
    async wait(request) {
      if (!pauseUntil || availability.reason) return
      const signal = AbortSignal.any([request, availability.signal])
      try {
        while (pauseUntil) {
          signal.throwIfAborted()
          const remaining = Math.ceil(pauseUntil - now())
          if (remaining > 0) {
            await timers.setTimeout(remaining, undefined, { signal })
          } else if (probe) {
            await once(events, 'release', { signal })
          } else {
            probe = request
            return
          }
        }
      } catch (error) {
        throw providerAvailabilityError(availability.reason) ?? error
      }
    },
    observe(request, response) {
      if (response.status === 429) {
        // Concurrent rejections extend one pause. Only a failed probe doubles it.
        if (!pauseUntil) backoffMs = 30_000
        else if (probe === request) backoffMs = Math.min(120_000, backoffMs * 2)
        const retryMs = retryAfterMs(response.retryAfter)
        const delay = Math.min(maxLifetimeMs, retryMs > 0 ? retryMs : backoffMs)
        pauseUntil = Math.max(pauseUntil, now() + delay)
      } else if (probe === request && pauseUntil <= now()) {
        pauseUntil = 0
      }
    },
    release(request) {
      if (probe !== request) return
      probe = null
      events.emit('release')
    },
  }
}

async function startAdapter(options = {}) {
  const profile = providerConfig(options.provider)
  const apiKey = options.apiKey
  const fetchImpl = options.fetchImpl ?? requestMistral
  const availability =
    options.availability ??
    createProviderAvailability(
      parseProviderPause(options.paused ?? process.env.OCR_PROVIDER_PAUSED)
    )
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxLifetimeMs = options.maxLifetimeMs ?? DEFAULT_MAX_LIFETIME_MS
  const now = options.now ?? (() => performance.now())
  const throttle = options.onReviewDeadline
    ? createReviewThrottle(now, maxLifetimeMs, availability)
    : null
  const maxRequestBytes = options.maxRequestBytes ?? MAX_REQUEST_BYTES
  const maxResponseBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES
  const journal = createUsageJournal(
    options.usageJournalPath ??
      (process.env.OCR_ADAPTER_DIAGNOSTICS_PATH
        ? `${process.env.OCR_ADAPTER_DIAGNOSTICS_PATH}.events.jsonl`
        : undefined)
  )

  if (typeof apiKey !== 'string' || apiKey.length === 0) {
    throw new AdapterError('missing_api_key', 'an upstream API key is required')
  }
  if (typeof fetchImpl !== 'function') {
    throw new AdapterError(
      'missing_fetch',
      'a fetch implementation is required'
    )
  }

  const token = crypto.randomBytes(32).toString('hex')
  const history = createHistoryStore({
    provider: profile.name,
    maxEntries: options.maxHistoryEntries,
    maxBytes: options.maxHistoryBytes,
  })
  const diagnostics = {
    ...createExecutionCounters(),
    main_requests: 0,
    auxiliary_requests: 0,
    unattributed_requests: 0,
    omitted_conversation_requests: 0,
    unfinished_requests: 0,
    last_upstream_error: null,
  }
  const requestTypes = {
    main: createExecutionCounters(),
    auxiliary: createExecutionCounters(),
  }
  const conversationSalt = crypto.randomBytes(32)
  const conversations = new Map()
  const observedToolIds = new Map()
  const planGuidance =
    options.finalPlanGuidance === true
      ? { responses: 0, usable: 0, length: 0, empty: 0, invalid_finish: 0 }
      : null
  let firstWrapUpDispatch = null
  const draftCompression = options.guardDraftCompression
    ? { usable: 0, skipped: 0, repeat_skips: 0 }
    : null
  // A main-task key spans both review passes and survives history compression.
  const continuations = new Map()
  const maxContinuationTasks =
    options.maxHistoryEntries ?? DEFAULT_MAX_HISTORY_ENTRIES
  const skippedSnapshots = new Set()
  const pendingRequests = new Set()
  const active = new Map()
  const sockets = new Set()
  let closing = null
  let draining = false
  let resolveClosed
  const closed = new Promise((resolve) => {
    resolveClosed = resolve
  })

  function close() {
    if (closing) return closing
    closing = (async () => {
      clearTimeout(lifetime)
      for (const controller of active.keys()) {
        try {
          controller.abort()
        } catch {
          // Best effort: the request is already failing.
        }
      }
      active.clear()
      for (const socket of sockets) {
        socket.destroy()
      }
      let drainTimer
      try {
        await Promise.race([
          Promise.allSettled([...pendingRequests]),
          new Promise((resolve) => {
            drainTimer = setTimeout(resolve, SHUTDOWN_DRAIN_TIMEOUT_MS)
          }),
        ])
      } finally {
        clearTimeout(drainTimer)
      }
      diagnostics.unfinished_requests = pendingRequests.size
      try {
        options.onClose?.(snapshot())
      } catch {
        process.stderr.write('OCR adapter execution counters unavailable\n')
      }
      // Listener closure is the stop command's receipt. Persist diagnostics
      // first, while new work is refused, so artifact upload cannot race it.
      await new Promise((resolve) => {
        server.close(resolve)
        for (const socket of sockets) socket.destroy()
      })
      resolveClosed()
    })()
    return closing
  }

  function handleShutdown(res) {
    // The acknowledgement is written first so the caller observes a receipt;
    // the listener closes only after that response is flushed.
    sendJson(res, 200, { ok: true, closed: true })
    res.on('finish', () => {
      close()
    })
  }

  function rejectExpired(res) {
    // A closed socket or a 5xx makes the pinned SDK retry each queued group.
    // A terminal response lets OCR record the unfinished items immediately.
    sendJson(res, 410, {
      error: { message: 'review window ended', code: 'review_window_ended' },
    })
  }

  async function handleChat(req, res) {
    let raw
    try {
      raw = await readRequestBody(req, maxRequestBytes)
    } catch (error) {
      recordFailure([diagnostics], 'local_rejection')
      sendAdapterError(res, error)
      return
    }
    // Check after reading the bounded body, including a request spanning expiry.
    if (draining) return rejectExpired(res)
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      recordFailure([diagnostics], 'local_rejection')
      sendJson(res, 400, {
        error: { message: 'adapter request failed', code: 'invalid_json' },
      })
      return
    }

    let mistralBody
    try {
      mistralBody = translateMistralRequest(body, history, profile.name)
    } catch (error) {
      // The authenticated startup probe checks validation without OCR traffic.
      const readinessProbe =
        req.headers['x-ocr-adapter-readiness'] === '1' &&
        raw === '{}' &&
        error.code === 'invalid_request'
      if (!readinessProbe) {
        recordFailure(
          [diagnostics],
          error.code === 'history_missing'
            ? 'history_missing'
            : 'local_rejection'
        )
      }
      sendAdapterError(res, error)
      return
    }

    const toolFree =
      !body.tools || (Array.isArray(body.tools) && body.tools.length === 0)
    const planScope =
      planGuidance && toolFree
        ? /^[0-9a-f]{8}-plan_task-([0-9a-f]{16})$/.exec(
            body.prompt_cache_key
          )?.[1]
        : null
    if (planScope && options.singleFileOutline && !availability.reason) {
      const outline = options.singleFileOutline(body.messages, planScope)
      if (outline) {
        planGuidance.local_outlines = (planGuidance.local_outlines ?? 0) + 1
        sendJson(res, 200, {
          model: profile.model,
          choices: [
            {
              index: 0,
              finish_reason: 'stop',
              message: { role: 'assistant', content: outline },
            },
          ],
        })
        return
      }
    }

    const requestBody = JSON.stringify(mistralBody)
    const compressionSnapshot =
      draftCompression &&
      !availability.reason &&
      toolFree &&
      /^[0-9a-f]{8}-memory_compression_task-[0-9a-f]{16}$/.test(
        body.prompt_cache_key
      )
        ? crypto.createHash('sha256').update(requestBody).digest('hex')
        : null
    if (compressionSnapshot && skippedSnapshots.has(compressionSnapshot)) {
      draftCompression.repeat_skips++
      sendJson(res, 200, {
        model: profile.model,
        choices: [
          {
            index: 0,
            finish_reason: 'stop',
            message: { role: 'assistant', content: '' },
          },
        ],
      })
      return
    }

    const main = hasCompletionTool(body)
    const kind = main ? 'main' : 'auxiliary'
    const counters = [diagnostics, requestTypes[kind]]
    let conversation = null
    if (mistralBody.prompt_cache_key) {
      const id = crypto
        .createHmac('sha256', conversationSalt)
        .update(`${kind}:${mistralBody.prompt_cache_key}`)
        .digest('hex')
        .slice(0, 32)
      if (
        !conversations.has(id) &&
        conversations.size < MAX_DIAGNOSTIC_CONVERSATIONS
      ) {
        conversations.set(id, {
          id,
          kind,
          ...createExecutionCounters(),
          observed_tool_results: Object.fromEntries(
            OBSERVED_TOOLS.map((tool) => [
              tool,
              { calls: 0, returned_bytes: 0 },
            ])
          ),
          omitted_tool_results: 0,
        })
        observedToolIds.set(id, new Set())
      }
      if (conversations.has(id)) {
        conversation = id
        const counter = conversations.get(id)
        counters.push(counter)
        const calls = new Map()
        for (const message of mistralBody.messages) {
          if (message.role === 'assistant') {
            for (const call of message.tool_calls ?? []) {
              const name = call.function?.name
              const tool = OBSERVED_TOOLS.find(
                (tool) =>
                  name === tool ||
                  name?.endsWith(`_${tool}`) ||
                  name?.endsWith(`.${tool}`)
              )
              if (tool && typeof call.id === 'string') calls.set(call.id, tool)
            }
          } else if (
            message.role === 'tool' &&
            typeof message.content === 'string'
          ) {
            const tool = calls.get(message.tool_call_id)
            if (!tool) continue
            const key = crypto
              .createHash('sha256')
              .update(`${tool}:${message.tool_call_id}`)
              .digest('hex')
            const seen = observedToolIds.get(id)
            if (seen.has(key)) continue
            if (seen.size >= 2048) {
              counter.omitted_tool_results += 1
              continue
            }
            seen.add(key)
            counter.observed_tool_results[tool].calls += 1
            counter.observed_tool_results[tool].returned_bytes +=
              Buffer.byteLength(message.content)
          }
        }
      } else diagnostics.omitted_conversation_requests += 1
    } else diagnostics.unattributed_requests += 1
    diagnostics[main ? 'main_requests' : 'auxiliary_requests'] += 1
    let startedAt
    const requestBytes = Buffer.byteLength(requestBody)
    for (const counter of counters) {
      counter.requests += 1
      counter.request_bytes += requestBytes
      counter.max_request_bytes = Math.max(
        counter.max_request_bytes,
        requestBytes
      )
    }

    let failureRecorded = false
    let failureCategory = null
    let httpStatus = null
    let finishReason = 'unknown'
    const attempt = diagnostics.requests
    const receipt = {
      stage: 'adapter',
      provider: profile.name,
      model: profile.model,
      kind,
      conversation,
      attempt,
    }
    const mainTaskScope =
      main && /^[0-9a-f]{8}-main_task-[0-9a-f]{16}$/.test(body.prompt_cache_key)
    const tail = mistralBody.messages.at(-1)
    const wrapUpTurn =
      options.draftToolContinuation &&
      mainTaskScope &&
      tail?.role === 'user' &&
      typeof tail.content === 'string' &&
      tail.content.startsWith('[ocr:second-pass-wrap-up] ')
    let accepted = false
    const fail = (category) => {
      if (failureRecorded) return
      failureRecorded = true
      failureCategory = category
      recordFailure(counters, category)
    }
    const controller = new AbortController()
    active.set(controller, res)
    const abort = () => {
      try {
        controller.abort()
      } catch {
        // Already aborted.
      }
    }
    req.on('aborted', () => {
      fail('cancelled')
      abort()
    })
    res.on('close', () => {
      if (!res.writableEnded) {
        fail('cancelled')
        abort()
      }
    })
    const timer = setTimeout(() => {
      fail('upstream_timeout')
      abort()
      sendAdapterError(res, new AdapterError('upstream_timeout', 'timeout'))
    }, timeoutMs)

    try {
      if (throttle) await throttle.wait(controller.signal)
      controller.signal.throwIfAborted()
      const unavailable = providerAvailabilityError(availability.reason)
      if (unavailable) throw unavailable
      startedAt = now()
      for (const counter of counters) counter.upstream_attempts += 1
      if (wrapUpTurn) firstWrapUpDispatch ??= attempt
      journal.write({ ...receipt, event: 'dispatch' })
      const upstream = await fetchImpl(profile.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${apiKey}`,
        },
        body: requestBody,
        signal: controller.signal,
        redirect: 'error',
      })
      if (!upstream || typeof upstream.status !== 'number') {
        throw new AdapterError('upstream_error', 'invalid upstream response')
      }
      if (upstream.status === 402) availability.markPaymentRequired()
      throttle?.observe(controller.signal, upstream)
      // The probe decision is final at headers, even if the body stalls.
      throttle?.release(controller.signal)
      httpStatus =
        Number.isInteger(upstream.status) &&
        upstream.status >= 100 &&
        upstream.status <= 599
          ? upstream.status
          : null
      if (!upstream.ok) {
        fail(upstreamFailure(upstream.status))
        const rejection = {
          http_status:
            Number.isInteger(upstream.status) &&
            upstream.status >= 100 &&
            upstream.status <= 599
              ? upstream.status
              : null,
          code: 'unknown',
          reason: 'unknown',
        }
        diagnostics.last_upstream_error = rejection
        const details = upstreamErrorDetails(
          await drain(upstream, maxResponseBytes),
          profile.name,
          upstream.status
        )
        rejection.code = details.code
        rejection.reason = details.reason
        sendAdapterError(
          res,
          upstream.status === 402
            ? providerAvailabilityError('provider_payment_required')
            : new AdapterError('upstream_error', 'status')
        )
        return
      }
      const text = await readBoundedBody(upstream, maxResponseBytes)
      let payload
      try {
        payload = JSON.parse(text)
      } catch {
        throw new AdapterError('malformed_response', 'invalid upstream JSON')
      }
      const rawFinish = payload?.choices?.[0]?.finish_reason
      if (
        [
          'stop',
          'length',
          'tool_calls',
          'function_call',
          'content_filter',
        ].includes(rawFinish)
      )
        finishReason = rawFinish
      journal.write({
        ...receipt,
        event: 'response',
        ...observedUsage(payload),
        ...observedResponseShape(payload, profile.name),
        finish_reason: finishReason,
        http_status: httpStatus,
      })
      const normalized = normalizeMistralResponse(payload, profile.name)
      const choice = normalized.choices[0]
      const responseBytes = Buffer.byteLength(text)
      for (const counter of counters) {
        recordResponseUsage(counter, normalized.usage, payload.usage)
        counter.response_bytes += responseBytes
        if (choice.finish_reason === 'length') counter.length_finishes += 1
      }
      if (
        main &&
        choice.finish_reason === 'length' &&
        choice.message.tool_calls?.some(
          (call) => call.function.name === 'task_done'
        )
      ) {
        for (const counter of counters) counter.truncated_completions += 1
        fail('truncated_completion')
        throw new AdapterError(
          'truncated_completion',
          'completion was truncated'
        )
      }
      const taskKey = mainTaskScope ? body.prompt_cache_key : null
      const draftScope = options.draftToolContinuation && taskKey
      const finalScope = options.finalReviewContinuation && taskKey
      const continuation = taskKey && continuations.get(taskKey)
      const canTrackTask =
        continuation || continuations.size < maxContinuationTasks
      let extraContinuation = false
      if (main && !choice.message.tool_calls?.length) {
        for (const counter of counters) counter.main_no_tool_responses += 1
        // OCR prompts for a real tool call on its next budgeted loop iteration.
        // A final-review scope survives transcript compression, so a missing
        // echoed assistant message cannot renew the stop continuation.
        const firstFinalStop =
          finalScope &&
          choice.finish_reason === 'stop' &&
          !continuation?.finalNoTool
        if (finalScope && canTrackTask) {
          continuations.set(taskKey, { ...continuation, finalNoTool: true })
        }
        if (
          continuation?.toolTurn &&
          !continuation.extraUsed &&
          choice.finish_reason === 'length' &&
          !choice.message.content.trim()
        ) {
          // restoreMessages has already authenticated the replayed assistant.
          // Require a tool receipt from its latest issued turn in this pass.
          // The pinned draft CLI may append its deadline notice after genuine
          // receipts. It neither supplies a result nor invalidates those receipts.
          const messages = wrapUpTurn
            ? mistralBody.messages.slice(0, -1)
            : mistralBody.messages
          const last = messages.findLastIndex((entry) => entry.role !== 'tool')
          const calls = messages[last]?.tool_calls
          extraContinuation =
            messages[last]?.role === 'assistant' &&
            calls?.length > 0 &&
            continuation.toolTurn === hashIdentity(calls) &&
            messages
              .slice(last + 1)
              .some(
                (result) =>
                  typeof result.tool_call_id === 'string' &&
                  result.tool_call_id.length > 0 &&
                  calls.some((call) => call.id === result.tool_call_id)
              )
        }
        const firstContinuation =
          (!(draftScope || finalScope) || canTrackTask) &&
          !continuation?.inPass &&
          (choice.finish_reason === 'length' || firstFinalStop) &&
          !body.messages.some(
            (message) =>
              message.role === 'assistant' && !message.tool_calls?.length
          )
        if (!firstContinuation && !extraContinuation) {
          fail(
            choice.finish_reason === 'length'
              ? 'length_no_tool'
              : 'required_tool_call_missing'
          )
          throw new AdapterError(
            'required_tool_call_missing',
            'review requires a tool call'
          )
        }
      }
      const message = payload.choices[0].message
      history.remember(body.messages, message, body.prompt_cache_key)
      if (draftScope) {
        if (!choice.message.tool_calls?.length) {
          continuations.set(taskKey, {
            ...continuations.get(taskKey),
            extraUsed: extraContinuation || Boolean(continuation?.extraUsed),
            inPass: true,
            toolTurn: null,
          })
        } else if (continuation?.inPass) {
          const calls = choice.message.tool_calls
          continuation.toolTurn = null
          if (choice.finish_reason === 'tool_calls') {
            if (calls.some(isDraftCheckpoint)) continuation.inPass = false
            else if (calls.every((call) => call.function.name !== 'task_done'))
              continuation.toolTurn = hashIdentity(message.tool_calls)
          }
        }
      }
      if (planScope) {
        const outcome =
          choice.finish_reason === 'length'
            ? 'length'
            : choice.finish_reason !== 'stop'
              ? 'invalid_finish'
              : choice.message.content.trim()
                ? 'usable'
                : 'empty'
        planGuidance.responses += 1
        planGuidance[outcome] += 1
        // Stock planning uses Content(), which falls back to reasoning when
        // final text is empty. An empty projection keeps its no-plan path
        // without turning this response into a retried HTTP error.
        if (outcome !== 'usable')
          choice.message = { role: 'assistant', content: '' }
      }
      if (compressionSnapshot) {
        // Stock OCR retains working history on an empty summary. Strip private
        // reasoning as well: its Content() accessor otherwise falls back to it.
        const text = choice.message.content.trim()
        const usable =
          choice.finish_reason === 'stop' &&
          !choice.message.tool_calls?.length &&
          text.length > 0 &&
          !/<\/?think>/i.test(text)
        choice.message = { role: 'assistant', content: usable ? text : '' }
        if (usable) {
          draftCompression.usable++
        } else {
          draftCompression.skipped++
          if (skippedSnapshots.size >= 256)
            skippedSnapshots.delete(skippedSnapshots.values().next().value)
          skippedSnapshots.add(compressionSnapshot)
        }
      }
      if (normalized.usage) normalized.usage = billableUsage(normalized.usage)
      sendJson(res, 200, normalized)
      accepted = true
    } catch (error) {
      fail(controller.signal.aborted ? 'cancelled' : responseFailure(error))
      sendAdapterError(res, error)
    } finally {
      throttle?.release(controller.signal)
      journal.write({
        ...receipt,
        event: 'finished',
        outcome:
          accepted &&
          !failureRecorded &&
          !controller.signal.aborted &&
          !res.destroyed
            ? 'accepted'
            : 'rejected',
        failure: failureCategory,
        finish_reason: finishReason,
        http_status: httpStatus,
      })
      const duration =
        startedAt === undefined ? 0 : Math.max(0, Math.round(now() - startedAt))
      for (const counter of counters) {
        counter.request_duration_ms += duration
        counter.max_request_duration_ms = Math.max(
          counter.max_request_duration_ms,
          duration
        )
        if (
          accepted &&
          !failureRecorded &&
          !controller.signal.aborted &&
          !res.destroyed
        ) {
          counter.accepted_responses += 1
          counter.max_accepted_response_duration_ms = Math.max(
            counter.max_accepted_response_duration_ms,
            duration
          )
          if (duration > 300000) counter.accepted_responses_over_300s += 1
        }
      }
      clearTimeout(timer)
      active.delete(controller)
    }
  }

  async function handleRequest(req, res) {
    if (!isAuthorized(req.headers, token)) {
      sendJson(res, 401, {
        error: { message: 'adapter request failed', code: 'unauthorized' },
      })
      return
    }
    if (req.method !== 'POST') {
      sendJson(res, 404, {
        error: { message: 'adapter request failed', code: 'not_found' },
      })
      return
    }
    const pathname = new URL(req.url ?? '/', baseUrl).pathname
    if (pathname === SHUTDOWN_PATH) {
      handleShutdown(res)
      return
    }
    if (pathname === CHAT_PATH) {
      await handleChat(req, res)
      return
    }
    sendJson(res, 404, {
      error: { message: 'adapter request failed', code: 'not_found' },
    })
  }

  const server = http.createServer((req, res) => {
    if (closing) {
      sendJson(res, 503, {
        error: { message: 'adapter request failed', code: 'adapter_closing' },
      })
      return
    }
    const request = handleRequest(req, res).catch(() => {
      sendAdapterError(res, new AdapterError('internal_error', 'internal'))
    })
    pendingRequests.add(request)
    request.then(() => pendingRequests.delete(request))
  })
  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  server.requestTimeout = timeoutMs + 5000

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, LOOPBACK_HOST, resolve)
  })

  const baseUrl = `http://${LOOPBACK_HOST}:${server.address().port}`
  let lifetime = setTimeout(() => {
    if (!options.onReviewDeadline) return close()
    draining = true
    for (const [controller, res] of active) {
      rejectExpired(res)
      controller.abort()
    }
    // Only the manual wrapper drains. Bound the listener even without its
    // outer process timeout, and close earlier when the CLI returns.
    lifetime = setTimeout(close, 40_000)
    lifetime.unref?.()
    options.onReviewDeadline()
  }, maxLifetimeMs)
  if (typeof lifetime.unref === 'function') lifetime.unref()

  function snapshot() {
    return {
      schema_version: 1,
      provider: profile.name,
      model: profile.model,
      provider_availability: availability.snapshot(),
      ...diagnostics,
      last_upstream_error: diagnostics.last_upstream_error
        ? { ...diagnostics.last_upstream_error }
        : null,
      failures: { ...diagnostics.failures },
      request_types: {
        main: {
          ...requestTypes.main,
          failures: { ...requestTypes.main.failures },
        },
        auxiliary: {
          ...requestTypes.auxiliary,
          failures: { ...requestTypes.auxiliary.failures },
        },
      },
      conversations: [...conversations.values()].map((counter) => ({
        ...counter,
        failures: { ...counter.failures },
        observed_tool_results: Object.fromEntries(
          Object.entries(counter.observed_tool_results).map(([tool, value]) => [
            tool,
            { ...value },
          ])
        ),
      })),
      history: history.diagnostics(),
      usage_events: journal.snapshot(),
      ...(options.draftToolContinuation
        ? { first_wrap_up_dispatch: firstWrapUpDispatch }
        : {}),
      ...(draftCompression
        ? { draft_compression: { ...draftCompression } }
        : {}),
      plan_guidance: planGuidance ? { ...planGuidance } : null,
    }
  }

  return {
    url: baseUrl,
    token,
    close,
    closed,
    diagnostics: snapshot,
  }
}

function summarizePlanGuidance(record) {
  const counters = record?.plan_guidance
  const fields = ['responses', 'usable', 'length', 'empty', 'invalid_finish']
  if (
    record?.unfinished_requests !== 0 ||
    !fields.every(
      (field) => Number.isSafeInteger(counters?.[field]) && counters[field] >= 0
    ) ||
    counters.responses !==
      counters.usable +
        counters.length +
        counters.empty +
        counters.invalid_finish
  )
    return 'OCR planning status=unavailable'
  if (Number.isSafeInteger(counters.local_outlines))
    fields.push('local_outlines')
  return `OCR planning status=complete ${fields.map((field) => `${field}=${counters[field]}`).join(' ')}`
}

async function callMistral(options = {}) {
  const profile = providerConfig(options.provider)
  const apiKey = options.apiKey
  const fetchImpl = options.fetchImpl ?? requestMistral
  const availability =
    options.availability ??
    createProviderAvailability(
      parseProviderPause(options.paused ?? process.env.OCR_PROVIDER_PAUSED)
    )
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxResponseBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES

  const unavailable = providerAvailabilityError(availability.reason)
  if (unavailable) {
    reportProviderAvailability(availability)
    throw unavailable
  }

  if (typeof apiKey !== 'string' || apiKey.length === 0) {
    throw new AdapterError('missing_api_key', 'an upstream API key is required')
  }
  if (typeof fetchImpl !== 'function') {
    throw new AdapterError(
      'missing_fetch',
      'a fetch implementation is required'
    )
  }

  const mistralBody = translateMistralRequest(
    options.body,
    options.history ?? createHistoryStore({ provider: profile.name }),
    profile.name
  )
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const abort = () => controller.abort()
  options.signal?.addEventListener('abort', abort, { once: true })
  if (options.signal?.aborted) controller.abort()
  const diagnostics = {
    schema_version: 1,
    stage: options.diagnosticsStage,
    ...createExecutionCounters(),
    unfinished_requests: 0,
  }
  const journal = createUsageJournal(
    options.usageJournalPath ??
      (process.env.OCR_ADAPTER_DIAGNOSTICS_PATH
        ? `${process.env.OCR_ADAPTER_DIAGNOSTICS_PATH}.events.jsonl`
        : undefined)
  )
  const receipt = {
    stage: ['preflight', 'topology'].includes(options.diagnosticsStage)
      ? options.diagnosticsStage
      : 'adapter',
    provider: profile.name,
    model: profile.model,
    kind: 'auxiliary',
    conversation: null,
    attempt: 1,
  }
  let accepted = false
  let failureCategory = null
  let httpStatus = null
  try {
    diagnostics.requests += 1
    diagnostics.upstream_attempts += 1
    journal.write({ ...receipt, event: 'dispatch' })
    const response = await fetchImpl(profile.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(mistralBody),
      signal: controller.signal,
      redirect: 'error',
    })
    if (!response || typeof response.status !== 'number') {
      throw new AdapterError('upstream_error', 'invalid upstream response')
    }
    httpStatus =
      Number.isInteger(response.status) &&
      response.status >= 100 &&
      response.status <= 599
        ? response.status
        : null
    if (!response.ok) {
      failureCategory = upstreamFailure(response.status)
      if (response.status === 402) availability.markPaymentRequired()
      await drain(response, maxResponseBytes)
      if (response.status === 402) {
        throw providerAvailabilityError('provider_payment_required')
      }
      // Only the numeric status is surfaced; the upstream body is discarded.
      const failure = new AdapterError(
        'upstream_error',
        `upstream status ${response.status}`
      )
      failure.status = response.status
      throw failure
    }
    const text = await readBoundedBody(response, maxResponseBytes)
    let payload
    try {
      payload = JSON.parse(text)
    } catch {
      throw new AdapterError('malformed_response', 'invalid upstream JSON')
    }
    const finish = payload?.choices?.[0]?.finish_reason
    journal.write({
      ...receipt,
      event: 'response',
      ...observedUsage(payload),
      ...observedResponseShape(payload, profile.name),
      finish_reason: [
        'stop',
        'length',
        'tool_calls',
        'function_call',
        'content_filter',
      ].includes(finish)
        ? finish
        : 'unknown',
      http_status: httpStatus,
    })
    const normalized = normalizeMistralResponse(payload, profile.name)
    recordResponseUsage(diagnostics, normalized.usage, payload.usage)
    options.history?.remember(
      mistralBody.messages,
      payload.choices[0].message,
      options.body.prompt_cache_key
    )
    accepted = true
    return normalized
  } catch (error) {
    failureCategory ??= controller.signal.aborted
      ? 'upstream_timeout'
      : responseFailure(error)
    if (error instanceof AdapterError) throw error
    // A raw fetch error is never surfaced; a bounded status error is enough.
    throw new AdapterError('upstream_error', 'upstream request failed')
  } finally {
    reportProviderAvailability(availability)
    journal.write({
      ...receipt,
      event: 'finished',
      outcome: accepted ? 'accepted' : 'rejected',
      failure: failureCategory,
      http_status: httpStatus,
    })
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', abort)
    if (['preflight', 'topology'].includes(options.diagnosticsStage)) {
      const snapshot = {
        schema_version: 1,
        stage: options.diagnosticsStage,
        provider: profile.name,
        model: profile.model,
        provider_availability: availability.snapshot(),
        requests: diagnostics.requests,
        ...Object.fromEntries(
          COST_USAGE_FIELDS.map((field) => [field, diagnostics[field]])
        ),
      }
      if (options.diagnosticsSink) options.diagnosticsSink(snapshot)
      else writeDiagnostics(snapshot)
    }
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function requireEnv(name) {
  const value = process.env[name]
  if (typeof value !== 'string' || value.length === 0) {
    throw new AdapterError('missing_env', `${name} is not set`)
  }
  return value
}

// State lives only under the runner temporary directory; any other path is
// refused so the adapter cannot write outside its scratch space.
function resolveStatePath(statePath) {
  if (typeof statePath !== 'string' || statePath.length === 0) {
    throw new AdapterError('invalid_state_path', 'a state path is required')
  }
  const runnerTemp = process.env.RUNNER_TEMP
  if (typeof runnerTemp !== 'string' || runnerTemp.length === 0) {
    throw new AdapterError('invalid_state_path', 'RUNNER_TEMP is not set')
  }
  const root = path.resolve(runnerTemp)
  const target = path.resolve(statePath)
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new AdapterError(
      'invalid_state_path',
      'state path must be inside RUNNER_TEMP'
    )
  }
  return target
}

function isLoopbackUrl(value) {
  let parsed
  try {
    parsed = new URL(value)
  } catch {
    return false
  }
  return LOOPBACK_HOSTS.has(parsed.hostname)
}

function writeState(statePath, state) {
  const temporary = `${statePath}.${process.pid}.tmp`
  fs.writeFileSync(
    temporary,
    JSON.stringify({ url: state.url, token: state.token }),
    {
      mode: 0o600,
    }
  )
  fs.renameSync(temporary, statePath)
  fs.chmodSync(statePath, 0o600)
}

function removeState(statePath) {
  try {
    fs.rmSync(statePath, { force: true })
  } catch {
    // The state file is already gone.
  }
}

async function waitForState(statePath, deadlineMs) {
  const deadline = Date.now() + deadlineMs
  for (;;) {
    try {
      const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'))
      if (
        typeof parsed?.url === 'string' &&
        typeof parsed?.token === 'string'
      ) {
        return parsed
      }
    } catch {
      // Not written yet.
    }
    if (Date.now() > deadline) {
      throw new AdapterError('startup_timeout', 'adapter did not become ready')
    }
    await delay(50)
  }
}

// The state file is only written after the listener is bound; one authenticated
// probe then confirms the capability wiring without touching upstream.
async function probeReadiness(state, deadlineMs) {
  const deadline = Date.now() + deadlineMs
  for (;;) {
    try {
      const response = await fetch(`${state.url}${CHAT_PATH}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${state.token}`,
          'x-ocr-adapter-readiness': '1',
        },
        body: '{}',
      })
      await response.arrayBuffer().catch(() => undefined)
      if (response.status === 400) return
    } catch {
      // Still starting.
    }
    if (Date.now() > deadline) {
      throw new AdapterError(
        'startup_timeout',
        'adapter readiness probe failed'
      )
    }
    await delay(50)
  }
}

async function waitForClosed(url, deadlineMs) {
  const deadline = Date.now() + deadlineMs
  for (;;) {
    try {
      const response = await fetch(`${url}${CHAT_PATH}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
      await response.arrayBuffer().catch(() => undefined)
    } catch {
      return
    }
    if (Date.now() > deadline) {
      throw new AdapterError('shutdown_timeout', 'listener did not close')
    }
    await delay(50)
  }
}

function writeDiagnostics(snapshot) {
  const diagnosticsPath = process.env.OCR_ADAPTER_DIAGNOSTICS_PATH
  if (!diagnosticsPath) return
  try {
    fs.appendFileSync(diagnosticsPath, `${JSON.stringify(snapshot)}\n`, {
      mode: 0o600,
    })
  } catch {
    try {
      fs.writeSync(2, 'OCR adapter execution counters unavailable\n')
    } catch {
      // Diagnostics must not change the provider call or cleanup outcome.
    }
  }
}

function costFromTotals(totals, provider = 'mistral') {
  const pricing = providerConfig(provider).pricing
  const output = (totals.completion_tokens * pricing.output) / 1e6
  const withoutCache = (totals.prompt_tokens * pricing.input) / 1e6 + output
  const savings =
    (totals.cached_prompt_tokens * (pricing.input - pricing.cachedInput)) / 1e6
  return {
    ...totals,
    withCache: withoutCache - savings,
    withoutCache,
    savings,
    savingsPercent: withoutCache === 0 ? 0 : (savings / withoutCache) * 100,
  }
}

function assessCostRows(rows, provider = 'mistral') {
  const totals = Object.fromEntries(
    COST_USAGE_FIELDS.map((field) => [field, 0])
  )
  const reasons = new Set()
  for (const row of rows) {
    const legacyMistral =
      provider === 'mistral' &&
      row?.provider === undefined &&
      row?.model === undefined
    if (
      !legacyMistral &&
      (row?.provider !== provider ||
        row?.model !== providerConfig(provider).model)
    ) {
      reasons.add('provider_mismatch')
      continue
    }
    if (row?.schema_version !== 1) {
      reasons.add('unsupported_schema')
      continue
    }
    if (
      Object.keys(totals).some(
        (field) => !Number.isSafeInteger(row[field]) || row[field] < 0
      )
    ) {
      reasons.add('invalid_counters')
      continue
    }
    for (const field of [
      'missing_usage',
      'missing_cache_usage',
      'invalid_cache_usage',
      'unfinished_requests',
    ]) {
      if (row[field]) reasons.add(field)
    }
    if (row.responses !== row.upstream_attempts)
      reasons.add('unaccounted_attempts')
    if (row.cache_usage_responses !== row.responses)
      reasons.add('incomplete_cache_coverage')
    if (
      row.cached_prompt_tokens + row.uncached_prompt_tokens !==
      row.prompt_tokens
    )
      reasons.add('inconsistent_counters')
    // Each row is one invocation. Nested counters repeat the same usage.
    for (const field of Object.keys(totals)) {
      const sum = totals[field] + row[field]
      if (Number.isSafeInteger(sum)) totals[field] = sum
      else reasons.add('counter_overflow')
    }
  }
  return {
    totals,
    reasons: [...reasons],
    estimate: reasons.size ? null : costFromTotals(totals, provider),
  }
}

function estimateCost(diagnosticsText, provider = 'mistral') {
  const rows = diagnosticsText
    .trim()
    .split('\n')
    .filter(Boolean)
    .map(JSON.parse)
  if (!rows.length) return null
  return assessCostRows(rows, provider).estimate
}

function buildCostReport(
  diagnosticsText,
  expected = { adapter: 1 },
  provider = 'mistral'
) {
  if (
    !expected ||
    !Object.keys(expected).length ||
    Object.entries(expected).some(
      ([stage, count]) =>
        !COST_STAGES.includes(stage) ||
        !Number.isSafeInteger(count) ||
        count < 0
    )
  )
    return {
      estimate: null,
      reportedResponseEstimate: null,
      stages: [],
      reasons: ['invalid_expectations'],
    }
  const groups = Object.fromEntries(COST_STAGES.map((stage) => [stage, []]))
  const reasons = new Set()
  const lines = diagnosticsText.trim().split('\n').filter(Boolean)
  if (!lines.length && Object.values(expected).some((count) => count > 0))
    reasons.add('empty_receipt')
  for (const line of lines) {
    let row
    try {
      row = JSON.parse(line)
    } catch {
      reasons.add('malformed_receipt')
      continue
    }
    const stage = row?.stage === undefined ? 'adapter' : row.stage
    if (!COST_STAGES.includes(stage)) {
      reasons.add('invalid_stage')
      continue
    }
    groups[stage].push(row)
    if (!Object.hasOwn(expected, stage)) reasons.add('unexpected_stage')
  }
  const stages = COST_STAGES.filter(
    (stage) => Object.hasOwn(expected, stage) || groups[stage].length
  ).map((stage) => {
    const rows = groups[stage]
    const report = assessCostRows(rows, provider)
    if (rows.length !== expected[stage]) {
      report.reasons.push('receipt_count_mismatch')
      report.estimate = null
    }
    for (const reason of report.reasons) reasons.add(reason)
    return {
      stage,
      expected: expected[stage] ?? 0,
      observed: rows.length,
      ...report,
    }
  })
  const combined = assessCostRows(Object.values(groups).flat(), provider)
  for (const reason of combined.reasons) reasons.add(reason)
  const reportedResponseEstimate =
    reasons.size === 1 &&
    reasons.has('unaccounted_attempts') &&
    Object.values(groups)
      .flat()
      .every((row) => row.upstream_attempts >= row.responses)
      ? {
          ...costFromTotals(combined.totals, provider),
          unpriced_attempts:
            combined.totals.upstream_attempts - combined.totals.responses,
        }
      : null
  return {
    stages,
    reasons: [...reasons],
    estimate: reasons.size ? null : combined.estimate,
    reportedResponseEstimate,
  }
}

function executionSummary(rows, complete) {
  if (!complete || !rows.length) {
    return ['OCR timing status=unavailable', 'OCR history status=unavailable']
  }
  const timing = {
    request_duration_ms: 0,
    max_request_duration_ms: 0,
    accepted_responses: 0,
    max_accepted_response_duration_ms: 0,
    accepted_responses_over_300s: 0,
  }
  const history = {
    misses: 0,
    miss_no_reasoning: 0,
    miss_unknown_turn: 0,
    miss_ambiguous_turn: 0,
  }
  const bounded = (value) => Number.isSafeInteger(value) && value >= 0
  let timingComplete = true
  let historyComplete = true
  for (const row of rows) {
    if (
      Object.keys(timing).every((field) => bounded(row[field])) &&
      bounded(row.requests) &&
      bounded(row.responses) &&
      row.unfinished_requests === 0 &&
      row.accepted_responses <= row.responses &&
      row.responses <= row.requests &&
      (row.requests > 0 || row.request_duration_ms === 0) &&
      row.max_request_duration_ms <= row.request_duration_ms &&
      row.max_accepted_response_duration_ms <= row.max_request_duration_ms &&
      row.accepted_responses_over_300s <= row.accepted_responses &&
      (row.accepted_responses > 0 ||
        row.max_accepted_response_duration_ms === 0) &&
      row.max_accepted_response_duration_ms > 300000 ===
        row.accepted_responses_over_300s > 0
    ) {
      for (const field of Object.keys(timing)) {
        timing[field] = field.startsWith('max_')
          ? Math.max(timing[field], row[field])
          : timing[field] + row[field]
      }
    } else timingComplete = false
    const reasons = row.history
    if (
      Object.keys(history).every((field) => bounded(reasons?.[field])) &&
      reasons.misses ===
        reasons.miss_no_reasoning +
          reasons.miss_unknown_turn +
          reasons.miss_ambiguous_turn
    ) {
      for (const field of Object.keys(history)) history[field] += reasons[field]
    } else historyComplete = false
  }
  timingComplete &&= Object.values(timing).every(bounded)
  historyComplete &&= Object.values(history).every(bounded)
  return [
    timingComplete
      ? `OCR timing status=complete stage=adapter ${Object.entries(timing)
          .map(([field, value]) => `${field}=${value}`)
          .join(' ')}`
      : 'OCR timing status=unavailable',
    historyComplete
      ? `OCR history status=complete stage=adapter ${Object.entries(history)
          .map(([field, value]) => `${field}=${value}`)
          .join(' ')}`
      : 'OCR history status=unavailable',
  ]
}

function upstreamErrorSummary(rows) {
  let rejection = null
  for (const row of rows) {
    if (row?.schema_version !== 1 || !Object.hasOwn(row, 'last_upstream_error'))
      return 'OCR upstream_error status=unavailable stage=adapter'
    const value = row.last_upstream_error
    if (value === null) continue
    if (
      !isPlainObject(value) ||
      !(
        value.http_status === null ||
        (Number.isInteger(value.http_status) &&
          value.http_status >= 100 &&
          value.http_status <= 599)
      ) ||
      !(UPSTREAM_ERROR_CODES.has(value.code) || value.code === 'unknown') ||
      (Object.hasOwn(value, 'reason') &&
        !UPSTREAM_ERROR_REASONS.has(value.reason))
    )
      return 'OCR upstream_error status=unknown stage=adapter'
    rejection = value
  }
  if (!rows.length) return 'OCR upstream_error status=unavailable stage=adapter'
  if (!rejection) return 'OCR upstream_error status=none stage=adapter'
  return `OCR upstream_error status=complete stage=adapter http_status=${rejection.http_status ?? 'unknown'} code=${rejection.code} reason=${rejection.reason ?? 'unknown'}`
}

function commandSummary(args) {
  const profile = providerConfig(process.env.OCR_ADAPTER_PROVIDER)
  let expected = { adapter: 1 }
  if (args.length > 1) {
    expected = {}
    for (const arg of args.slice(1)) {
      const match = /^(adapter|preflight|topology)=(\d{1,16})$/.exec(arg)
      if (!match || Object.hasOwn(expected, match[1])) {
        expected = null
        break
      }
      expected[match[1]] = Number(match[2])
    }
  }
  let report
  let diagnosticsText = ''
  try {
    diagnosticsText = fs.readFileSync(args[0], 'utf8')
    report = buildCostReport(diagnosticsText, expected, profile.name)
  } catch (error) {
    // Missing or malformed receipts cannot establish zero spend.
    report = {
      estimate: null,
      stages: [],
      reasons: [
        error.code === 'ENOENT' ? 'missing_receipt' : 'unreadable_receipt',
      ],
    }
  }
  const estimate = report.estimate
  const pricing = profile.pricing
  const priceDigits = [
    'openrouter',
    'mistral-deepseek',
    'moat-flash',
    'moat-advisor',
  ].includes(profile.name)
    ? 3
    : 2
  const failures = Object.fromEntries(
    FAILURE_CATEGORIES.map((category) => [category, 0])
  )
  let failureStatus =
    report.stages.some((stage) => stage.stage === 'adapter') &&
    report.stages
      .filter((stage) => stage.stage === 'adapter')
      .every((stage) => stage.expected === stage.observed) &&
    !report.reasons.some((reason) =>
      ['malformed_receipt', 'invalid_stage', 'unexpected_stage'].includes(
        reason
      )
    )
      ? 'complete'
      : 'unavailable'
  const adapterRows = []
  try {
    for (const row of diagnosticsText
      .trim()
      .split('\n')
      .filter(Boolean)
      .map(JSON.parse)) {
      if (row?.stage !== undefined && row.stage !== 'adapter') continue
      adapterRows.push(row)
      if (row?.schema_version !== 1 || !row?.failures) {
        failureStatus = 'unavailable'
        continue
      }
      for (const category of FAILURE_CATEGORIES) {
        const value = row.failures[category]
        if (
          !Number.isSafeInteger(value) ||
          value < 0 ||
          !Number.isSafeInteger(failures[category] + value)
        )
          failureStatus = 'unavailable'
        else failures[category] += value
      }
    }
  } catch {
    failureStatus = 'unavailable'
  }
  const summary = [
    '### OCR estimated cost and caching savings',
    '',
    `${profile.label} \`${profile.model}\`; [reference pricing](${pricing.source}) checked ${pricing.date}: ` +
      `$${pricing.input.toFixed(priceDigits)} input / $${pricing.cachedInput.toFixed(priceDigits)} cached input / $${pricing.output.toFixed(priceDigits)} output per million tokens (USD).`,
    '',
  ]
  if (profile.name === 'openrouter')
    summary.push(
      'Reference-price estimates only: routed endpoint prices and time-based rates may differ from these catalog rates; this is not an invoice.',
      ''
    )
  if (estimate) {
    summary.push(
      '| Estimate | USD |',
      '| --- | ---: |',
      `| With reported caching | $${estimate.withCache.toFixed(4)} |`,
      `| Same tokens without caching | $${estimate.withoutCache.toFixed(4)} |`,
      `| Caching savings (${estimate.savingsPercent.toFixed(1)}%) | $${estimate.savings.toFixed(4)} |`,
      '',
      `${estimate.prompt_tokens} input tokens (${estimate.cached_prompt_tokens} cached), ${estimate.completion_tokens} output tokens; ${estimate.responses} provider responses.`
    )
  } else {
    summary.push(
      'Estimate unavailable: diagnostics are missing, invalid, or have incomplete usage/cache coverage. Unknown usage is not treated as zero.'
    )
    const partial = report.reportedResponseEstimate
    if (partial) {
      summary.push(
        '',
        '#### Estimated cost for reported responses only',
        '',
        '| Reported-response estimate | USD |',
        '| --- | ---: |',
        `| With reported caching | $${partial.withCache.toFixed(4)} |`,
        `| Same reported tokens without caching | $${partial.withoutCache.toFixed(4)} |`,
        `| Caching savings for reported responses (${partial.savingsPercent.toFixed(1)}%) | $${partial.savings.toFixed(4)} |`,
        '',
        `${partial.responses} responses priced; ${partial.unpriced_attempts} upstream attempts have no usage receipt. The full invocation estimate remains unavailable; this subtotal does not price those attempts or establish a complete bill or guaranteed lower bound.`,
        '',
        `OCR cost scope=reported_responses status=partial responses=${partial.responses} unpriced_attempts=${partial.unpriced_attempts} estimated_with_cache_usd=${partial.withCache.toFixed(4)} estimated_without_cache_usd=${partial.withoutCache.toFixed(4)} estimated_savings_usd=${partial.savings.toFixed(4)} savings_percent=${partial.savingsPercent.toFixed(1)}`
      )
    }
  }
  summary.push(
    '',
    '| Stage | With caching (USD) | Without caching (USD) |',
    '| --- | ---: | ---: |'
  )
  for (const stage of report.stages) {
    const cost = stage.estimate
    summary.push(
      cost
        ? `| ${stage.stage} | $${cost.withCache.toFixed(4)} | $${cost.withoutCache.toFixed(4)} |`
        : `| ${stage.stage} | unavailable | unavailable |`
    )
  }
  for (const stage of report.stages) {
    const cost = stage.estimate
    const coverage = Object.entries(stage.totals)
      .map(([field, count]) => `${field}=${count}`)
      .join(' ')
    summary.push(
      '',
      `OCR cost stage=${stage.stage} status=${cost ? (stage.expected ? 'complete' : 'not_run') : 'unavailable'} reasons=${stage.reasons.join(',') || 'none'} expected_receipts=${stage.expected} observed_receipts=${stage.observed} ${coverage}`,
      ''
    )
    if (cost) {
      const uncachedInput =
        (stage.totals.uncached_prompt_tokens * pricing.input) / 1e6
      const cachedInput =
        (stage.totals.cached_prompt_tokens * pricing.cachedInput) / 1e6
      const output = (stage.totals.completion_tokens * pricing.output) / 1e6
      summary.push(
        `OCR cost_components stage=${stage.stage} status=complete uncached_input_usd=${uncachedInput.toFixed(4)} cached_input_usd=${cachedInput.toFixed(4)} output_usd=${output.toFixed(4)} cached_share_percent=${(cost.withCache ? (100 * cachedInput) / cost.withCache : 0).toFixed(1)}`,
        ''
      )
    } else
      summary.push(
        `OCR cost_components stage=${stage.stage} status=unavailable`,
        ''
      )
  }
  summary.push(
    `OCR cost status=${estimate ? 'complete' : 'unavailable'} reasons=${report.reasons.join(',') || 'none'}`
  )
  summary.push(
    '',
    failureStatus === 'complete'
      ? `OCR failures status=complete stage=adapter ${Object.entries(failures)
          .map(([category, value]) => `${category}=${value}`)
          .join(' ')}`
      : 'OCR failures status=unavailable',
    '',
    upstreamErrorSummary(adapterRows),
    '',
    ...executionSummary(adapterRows, failureStatus === 'complete'),
    compressionSummary(adapterRows, failureStatus === 'complete'),
    'Compression estimates describe rebuilt snapshots, including background results that may not be applied; they are not usage or monetary savings.',
    '',
    'OCR budget counters use uncached input plus output as reported to OCR. Provider usage includes cached input; estimated USD charges it at the pinned cached-input rate. Failed calls can have provider usage without appearing in the OCR result counters.',
    '',
    'Estimate covers recorded invocations in the expected stages only. Missing receipts prevent a complete total. Excludes subscription fees, taxes, additional discounts and runner costs. Prices are pinned to the date above.',
    ''
  )
  const output = summary.join('\n')
  try {
    const buffer = Buffer.from(output)
    let offset = 0
    while (offset < buffer.length) {
      const written = fs.writeSync(1, buffer, offset)
      if (written === 0) break
      offset += written
    }
  } catch {
    // A closed log stream must not prevent the job summary or fail the review.
  }
  try {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, output)
  } catch {
    process.stderr.write('OCR cost summary unavailable\n')
  }
  return 0
}

function commandFinalSummary(args) {
  commandSummary(args)
  const advisorPath = process.env.OCR_ADVISOR_DIAGNOSTICS_PATH
  const readReport = (file, expected, provider) => {
    try {
      return buildCostReport(fs.readFileSync(file, 'utf8'), expected, provider)
        .estimate
    } catch {
      return null
    }
  }
  const expected = {}
  for (const arg of args.slice(1)) {
    const match = /^(adapter|preflight|topology)=(\d{1,16})$/.exec(arg)
    if (match && !Object.hasOwn(expected, match[1]))
      expected[match[1]] = Number(match[2])
  }
  const main = readReport(args[0], expected, 'moat-flash')
  let advisor
  try {
    const receipt = JSON.parse(
      fs.readFileSync(`${advisorPath}.expected.json`, 'utf8')
    )
    if (
      receipt.schema === 'ocr-advisor-expectations/v1' &&
      Number.isSafeInteger(receipt.expected_receipts) &&
      receipt.expected_receipts >= 0
    ) {
      advisor =
        receipt.expected_receipts === 0
          ? buildCostReport(
              fs.existsSync(advisorPath)
                ? fs.readFileSync(advisorPath, 'utf8')
                : '',
              { adapter: 0 },
              'moat-advisor'
            ).estimate
          : readReport(
              advisorPath,
              { adapter: receipt.expected_receipts },
              'moat-advisor'
            )
    }
  } catch {
    /* Missing expectations remain unknown. */
  }
  const line = (scope, value) =>
    value
      ? `OCR cost scope=${scope} status=complete estimated_with_cache_usd=${value.withCache.toFixed(4)} estimated_without_cache_usd=${value.withoutCache.toFixed(4)} estimated_savings_usd=${value.savings.toFixed(4)} savings_percent=${(value.withoutCache ? (100 * value.savings) / value.withoutCache : 0).toFixed(1)}`
      : `OCR cost scope=${scope} status=unavailable`
  const sum =
    main && advisor
      ? {
          withCache: main.withCache + advisor.withCache,
          withoutCache: main.withoutCache + advisor.withoutCache,
          savings: main.savings + advisor.savings,
        }
      : null
  const text = `\n${line('glm_flash_main', main)}\n${line('glm_advisor', advisor)}\n${line('final_and_advisor', sum)}\nAdvisor usage has a separate allowance and is excluded from OCR's main review budget counters.\n`
  process.stdout.write(text)
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text)
  return 0
}

function createCompressionCounters() {
  return {
    started: 0,
    rebuilt: 0,
    unchanged: 0,
    failed: 0,
    cancelled: 0,
    rebuilt_before_estimated_tokens: 0,
    rebuilt_after_estimated_tokens: 0,
  }
}

function compressionSummary(rows, complete) {
  const counters = createCompressionCounters()
  if (!complete || !rows.length) return 'OCR compression status=unavailable'
  for (const row of rows) {
    const receipt = row.compression
    if (
      receipt?.schema_version !== 1 ||
      receipt.complete !== true ||
      Object.keys(counters).some(
        (field) => !Number.isSafeInteger(receipt[field]) || receipt[field] < 0
      ) ||
      receipt.started !==
        receipt.rebuilt +
          receipt.unchanged +
          receipt.failed +
          receipt.cancelled ||
      (receipt.rebuilt === 0 &&
        (receipt.rebuilt_before_estimated_tokens !== 0 ||
          receipt.rebuilt_after_estimated_tokens !== 0))
    )
      return 'OCR compression status=unavailable'
    for (const field of Object.keys(counters)) {
      const sum = counters[field] + receipt[field]
      if (!Number.isSafeInteger(sum))
        return 'OCR compression status=unavailable'
      counters[field] = sum
    }
  }
  return `OCR compression status=complete stage=adapter ${Object.entries(
    counters
  )
    .map(([field, value]) => `${field}=${value}`)
    .join(' ')}`
}

function createProgressFilter(write, onCompression = () => {}) {
  const decoder = new StringDecoder('utf8')
  let pending = ''
  let dropping = false
  let fatalEmitted = false
  function flush() {
    const line = pending.replace(/\r$/, '')
    if (!dropping) {
      let event
      const tool =
        /^\[ocr\] {3}([▶✔✘]) (task_done|code_comment|file_read_diff|file_read|file_find|code_search|ask_review_advisor|read_review_context|lookup_library_docs)(?: |$)/u.exec(
          line
        )
      const started =
        /^\[ocr\] (\d{1,12}) file\(s\) changed, reviewing (\d{1,12}) in /.exec(
          line
        )
      const finished =
        /^\[ocr\] Summary: (\d{1,12}) file\(s\) reviewed, (\d{1,12}) comment\(s\), ~(\d{1,12}) token\(s\) used(?:[ ,]|$)/.exec(
          line
        )
      const compressionStarted =
        /^\[ocr\] compression_started before_estimated_tokens=(\d{1,12})$/.exec(
          line
        )
      const compressionFinished =
        /^\[ocr\] compression_finished outcome=(rebuilt|unchanged|failed|cancelled) before_estimated_tokens=(\d{1,12}) after_estimated_tokens=(\d{1,12})$/.exec(
          line
        )
      if (line === '[ocr] second_pass_started') {
        event = 'event=second_pass_started'
      } else if (line === '[ocr] second_pass_completed') {
        event = 'event=second_pass_completed'
      } else if (line.startsWith('[ocr] compression_')) {
        let record = null
        if (line === '[ocr] compression_telemetry version=1') {
          record = { kind: 'ready' }
          event = 'event=compression_ready version=1'
        } else if (compressionStarted) {
          record = { kind: 'started', before: Number(compressionStarted[1]) }
          event = `event=compression_started before_estimated_tokens=${record.before}`
        } else if (compressionFinished) {
          record = {
            kind: 'finished',
            outcome: compressionFinished[1],
            before: Number(compressionFinished[2]),
            after: Number(compressionFinished[3]),
          }
          event = `event=compression_finished outcome=${record.outcome} before_estimated_tokens=${record.before} after_estimated_tokens=${record.after}`
          if (record.outcome !== 'rebuilt' && record.before !== record.after) {
            record = null
            event = undefined
          }
        }
        try {
          onCompression(record)
        } catch {
          // Diagnostic consumers cannot change process output or completion.
        }
      } else if (tool) {
        const state = { '▶': 'started', '✔': 'completed', '✘': 'failed' }[
          tool[1]
        ]
        event = `event=tool_${state} tool=${tool[2]}`
      } else if (started) {
        event = `event=review_started changed_files=${Number(started[1])} reviewing_files=${Number(started[2])}`
      } else if (finished) {
        event = `event=review_finished files=${Number(finished[1])} findings=${Number(finished[2])} tokens=${Number(finished[3])}`
      } else if (line.startsWith('[ocr] Plan completed for group ')) {
        event = 'event=phase_completed phase=planning'
      } else if (
        /^\[ocr\] Review filter removed \d{1,12} comment\(s\) for group /.test(
          line
        )
      ) {
        event = 'event=phase_completed phase=filtering'
      } else if (
        /^\[ocr\] (?:token budget reached|Token budget exceeded) \(/.test(line)
      ) {
        event = 'event=budget_reached'
      } else if (!fatalEmitted && /^Error: /.test(line)) {
        // A root fatal line carries untrusted CLI text; reduce it to fixed
        // tokens and keep the diagnostic informational for every consumer.
        const reviewFailed = /^Error: review failed(?::| \()/.test(line)
        const marker =
          /^Error: review failed \((budget|provider|timeout)\)(?::|$)/.exec(
            line
          )
        const code = reviewFailed ? 'review_failed' : 'cli_failed'
        let classification = marker ? marker[1] : 'unknown'
        if (
          line.startsWith(
            'Error: review failed: load diffs: get diffs: git diff failed:'
          )
        )
          classification = 'git_diff'
        else if (
          line.startsWith(
            'Error: review failed: load diffs: get diffs: cannot find merge-base between '
          )
        )
          classification = 'merge_base'
        fatalEmitted = true
        event = `event=cli_error code=${code} classification=${classification}`
      }
      if (event) {
        try {
          write(`OCR progress ${event}\n`)
        } catch {
          // A live-log failure must not change the review result or its streams.
        }
      }
    }
    pending = ''
    dropping = false
  }
  function consume(text) {
    for (const part of text.split(/(\n)/)) {
      if (part === '\n') flush()
      else if (!dropping && pending.length + part.length <= 4096)
        pending += part
      else {
        if ((pending + part.slice(0, 30)).startsWith('[ocr] compression_')) {
          try {
            onCompression(null)
          } catch {
            // Diagnostic consumers cannot change stream handling.
          }
        }
        pending = ''
        dropping = true
      }
    }
  }
  return {
    write(chunk) {
      consume(
        decoder.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      )
    },
    end() {
      consume(decoder.end())
      if (pending.startsWith('[ocr] compression_')) {
        try {
          onCompression(null)
        } catch {
          // A truncated telemetry record remains informational.
        }
        pending = ''
      }
      flush()
    },
  }
}

function createProgressReporter(write, options = {}) {
  const now = options.now ?? (() => performance.now())
  const schedule = options.setInterval ?? setInterval
  const cancel = options.clearInterval ?? clearInterval
  const started = now()
  let lastProgress = started
  let lastOutput = started
  let finished = false
  let compressionReady = false
  let compressionValid = true
  let streamComplete = false
  const compression = createCompressionCounters()
  function emit(line, time = now()) {
    lastOutput = time
    try {
      write(line)
    } catch {
      // Progress reporting must not change process results or private streams.
    }
  }
  const filter = createProgressFilter(
    (line) => {
      lastProgress = now()
      emit(line, lastProgress)
    },
    (record) => {
      if (!record) {
        compressionValid = false
        return
      }
      if (record.kind === 'ready') compressionReady = true
      else {
        if (!compressionReady) compressionValid = false
        const additions =
          record.kind === 'started'
            ? { started: 1 }
            : {
                [record.outcome]: 1,
                ...(record.outcome === 'rebuilt'
                  ? {
                      rebuilt_before_estimated_tokens: record.before,
                      rebuilt_after_estimated_tokens: record.after,
                    }
                  : {}),
              }
        for (const [field, value] of Object.entries(additions)) {
          const sum = compression[field] + value
          if (Number.isSafeInteger(sum)) compression[field] = sum
          else compressionValid = false
        }
        if (
          compression.rebuilt +
            compression.unchanged +
            compression.failed +
            compression.cancelled >
          compression.started
        )
          compressionValid = false
      }
    }
  )
  const timer = schedule(() => {
    const time = now()
    if (!finished && time - lastOutput >= 60000) {
      emit(
        `OCR progress event=heartbeat elapsed_ms=${Math.floor(time - started)} idle_ms=${Math.floor(time - lastProgress)}\n`,
        time
      )
    }
  }, 60000)
  timer.unref?.()
  return {
    write(chunk) {
      if (!finished) filter.write(chunk)
    },
    end() {
      if (!finished) filter.end()
    },
    finish(result) {
      if (finished) return
      finished = true
      cancel(timer)
      filter.end()
      streamComplete = result.stderrComplete !== false
      const code =
        Number.isInteger(result.code) && result.code >= 0 && result.code <= 255
          ? result.code
          : 1
      emit(
        `OCR progress event=process_exited exit_code=${code} signaled=${Boolean(result.signal)} spawn_failed=${Boolean(result.failed)} elapsed_ms=${Math.floor(now() - started)}\n`
      )
    },
    compression() {
      return {
        schema_version: 1,
        complete:
          finished &&
          streamComplete &&
          compressionReady &&
          compressionValid &&
          compression.started ===
            compression.rebuilt +
              compression.unchanged +
              compression.failed +
              compression.cancelled,
        ...compression,
      }
    },
  }
}

function configureAttempt(configPath, url, mcpConfig) {
  let original
  let config
  try {
    const info = fs.lstatSync(configPath)
    if (
      !info.isFile() ||
      (info.mode & 0o777) !== 0o600 ||
      info.size > 1024 * 1024
    ) {
      throw new Error('invalid file')
    }
    original = fs.readFileSync(configPath)
    config = JSON.parse(original.toString('utf8'))
    if (!isPlainObject(config) || !isPlainObject(config.llm)) {
      throw new Error('invalid config')
    }
  } catch {
    throw new AdapterError(
      'invalid_ocr_config',
      'OCR configuration is unavailable or unsafe'
    )
  }
  function replace(contents) {
    const temporary = `${configPath}.${crypto.randomUUID()}.tmp`
    try {
      fs.writeFileSync(temporary, contents, { mode: 0o600, flag: 'wx' })
      fs.renameSync(temporary, configPath)
    } finally {
      fs.rmSync(temporary, { force: true })
    }
  }
  config.llm.url = url
  if (mcpConfig) config.mcp_servers = { klicker_review: mcpConfig }
  try {
    replace(JSON.stringify(config))
  } catch {
    throw new AdapterError(
      'ocr_config_write_failed',
      'OCR configuration update failed'
    )
  }
  return () => {
    try {
      replace(original)
    } catch {
      throw new AdapterError(
        'ocr_config_restore_failed',
        'OCR configuration restoration failed'
      )
    }
  }
}

async function commandRun(args, options = {}) {
  let maxLifetimeMs
  if (args[0] === '--final-lifetime-seconds') {
    const seconds = args[1]
    if (!/^[1-9][0-9]{0,3}$/.test(seconds) || Number(seconds) > 80 * 60)
      throw new AdapterError('invalid_final_lifetime', 'invalid review window')
    maxLifetimeMs = Number(seconds) * 1000
    args = args.slice(2)
  }
  let configPath
  if (args[0] === '--ocr-config') {
    if (!args[1] || args[2] !== '--') {
      throw new AdapterError(
        'invalid_ocr_config',
        'OCR configuration option is invalid'
      )
    }
    configPath = args[1]
    args = args.slice(2)
  }
  const argv = args[0] === '--' ? args.slice(1) : args
  if (argv.length === 0) {
    throw new AdapterError('missing_command', 'run requires an executable')
  }
  const profile = providerConfig(process.env.OCR_ADAPTER_PROVIDER)
  const finalReview =
    Boolean(configPath) && argv[1] === 'review' && profile.name === 'moat-flash'
  if (maxLifetimeMs && (!finalReview || argv[0] !== 'ocr'))
    throw new AdapterError('invalid_final_lifetime', 'expected manual review')
  const availability = createProviderAvailability(
    parseProviderPause(process.env.OCR_PROVIDER_PAUSED)
  )
  const unavailable = providerAvailabilityError(availability.reason)
  if (unavailable) {
    reportProviderAvailability(availability)
    throw unavailable
  }
  const apiKey = requireEnv(profile.secret)
  let executionReceipt
  let progress
  const review = maxLifetimeMs ? new AbortController() : null
  function endReview() {
    review.abort()
    if (process.env.OCR_ADAPTER_PROGRESS_FD === '3') {
      try {
        fs.writeSync(3, 'OCR progress event=adapter_lifetime_expired\n')
      } catch {
        // Reporting cannot prevent the CLI from saving its checkpoint.
      }
    }
  }
  const adapter = await startAdapter({
    apiKey,
    provider: profile.name,
    availability,
    maxLifetimeMs,
    finalReviewContinuation: finalReview,
    onReviewDeadline: review ? endReview : undefined,
    onClose: (snapshot) => {
      executionReceipt = snapshot
    },
  })
  const childEnv = { ...process.env }
  delete childEnv.CMD_API_KEY
  delete childEnv.MISTRAL_API_KEY
  delete childEnv.OPENROUTER_API_KEY
  delete childEnv.OCR_ADVISOR_STATE_PATH
  delete childEnv.OCR_ADVISOR_DIAGNOSTICS_PATH
  const liveProgress = childEnv.OCR_ADAPTER_PROGRESS_FD === '3'
  delete childEnv.OCR_ADAPTER_PROGRESS_FD
  childEnv.OCR_LLM_URL = `${adapter.url}${CHAT_PATH}`
  childEnv.OCR_LLM_TOKEN = adapter.token
  childEnv.OCR_LLM_MODEL = profile.model
  childEnv.OCR_LLM_PROTOCOL = 'openai'
  childEnv.OCR_USE_ANTHROPIC = 'false'

  let restoreConfig, focusedAdvisor, rulesPath
  try {
    if (process.env.OCR_ADVISOR_STATE_PATH) {
      if (!configPath || !process.env.OCR_ADVISOR_DIAGNOSTICS_PATH)
        throw new AdapterError(
          'invalid_advisor',
          'advisor configuration is unavailable'
        )
      const { startFocusedAdvisor } = require('./ocr-review-tools.cjs')
      const { readPolicyBlob } = require('./ocr-runtime-config.cjs')
      const toIndex = argv.indexOf('--to')
      if (toIndex < 0 || !/^[a-f0-9]{40}$/.test(argv[toIndex + 1] ?? ''))
        throw new AdapterError('invalid_advisor', 'review head unavailable')
      const reviewedHead = argv[toIndex + 1]
      focusedAdvisor = await (
        options.startFocusedAdvisor ?? startFocusedAdvisor
      )({
        repo: process.cwd(),
        head: reviewedHead,
        policy: process.env.TRUSTED_SHA,
        identityHead: process.env.HEAD_SHA,
        signal: review?.signal,
        maxLifetimeMs,
        statePath: process.env.OCR_ADVISOR_STATE_PATH,
        diagnosticsPath: process.env.OCR_ADVISOR_DIAGNOSTICS_PATH,
        apiKey,
        availability,
      })
      childEnv.OCR_REVIEW_TOOLS_TOKEN = focusedAdvisor.token
      delete childEnv.OCR_ADVISOR_STATE_PATH
      delete childEnv.OCR_ADVISOR_DIAGNOSTICS_PATH
      const ruleIndex = argv.indexOf('--rule')
      if (ruleIndex < 0)
        throw new AdapterError('invalid_advisor', 'review rules unavailable')
      const rules = JSON.parse(
        readPolicyBlob(
          process.cwd(),
          process.env.TRUSTED_SHA,
          argv[ruleIndex + 1],
          262144
        )
      )
      const skill = readPolicyBlob(
        process.cwd(),
        process.env.TRUSTED_SHA,
        '.agents/skills/ocr-reviewer/SKILL.md',
        32768
      )
      rules.rules = rules.rules.map((rule) => ({
        ...rule,
        rule: `${rule.rule}\n\n${skill}`,
      }))
      rules.rules.push({ path: '**/*', rule: skill, merge_system_rule: true })
      rulesPath = path.join(
        process.env.RUNNER_TEMP,
        `final-ocr-rules-${crypto.randomUUID()}.json`
      )
      fs.writeFileSync(rulesPath, JSON.stringify(rules), {
        mode: 0o600,
        flag: 'wx',
      })
      argv[ruleIndex + 1] = rulesPath
    }
    if (configPath)
      restoreConfig = configureAttempt(
        configPath,
        childEnv.OCR_LLM_URL,
        focusedAdvisor?.mcpConfig
      )
    const child = spawn(argv[0], argv.slice(1), {
      stdio: liveProgress ? ['inherit', 'inherit', 'pipe'] : 'inherit',
      env: childEnv,
    })
    let stderrClosed
    let stderrComplete = false
    if (liveProgress) {
      // The workflow binds fd 3 to its console before redirecting fd 2 privately.
      // OCR receives neither this descriptor nor the option selecting it.
      progress = createProgressReporter((line) => fs.writeSync(3, line))
      stderrClosed = new Promise((resolve) =>
        child.stderr.once('close', () => {
          stderrComplete = true
          resolve()
        })
      )
      child.stderr.on('data', (chunk) => {
        process.stderr.write(chunk)
        progress.write(chunk)
      })
      child.stderr.on('end', progress.end)
    }
    const forward = (signal) => {
      try {
        child.kill(signal)
      } catch {
        // The child already exited.
      }
      const escalate = setTimeout(() => {
        try {
          child.kill('SIGKILL')
        } catch {
          // The child already exited.
        }
      }, 10000)
      if (typeof escalate.unref === 'function') escalate.unref()
    }
    process.on('SIGTERM', () => forward('SIGTERM'))
    process.on('SIGINT', () => forward('SIGINT'))

    const result = await new Promise((resolve) => {
      child.on('error', () => resolve({ failed: true }))
      child.on('exit', (code, signal) => resolve({ code, signal }))
    })
    try {
      await focusedAdvisor?.close()
      await adapter.close()
      if (liveProgress) {
        // A descendant can retain stderr after the review process exits. Bound
        // the drain so that writer cannot hold the wrapper open indefinitely.
        let drainTimer
        try {
          await Promise.race([
            stderrClosed,
            new Promise((resolve) => {
              drainTimer = setTimeout(resolve, SHUTDOWN_DRAIN_TIMEOUT_MS)
            }),
          ])
        } finally {
          clearTimeout(drainTimer)
          child.stderr.destroy()
        }
      }
    } finally {
      progress?.finish({ ...result, stderrComplete })
    }
    if (result.failed) {
      throw new AdapterError(
        'child_spawn_failed',
        'child process failed to start'
      )
    }
    if (result.signal) return 1
    if (availability.reason === 'provider_payment_required') {
      return typeof result.code === 'number' && result.code !== 0
        ? result.code
        : 1
    }
    return typeof result.code === 'number' ? result.code : 1
  } finally {
    try {
      await focusedAdvisor?.close()
      await adapter.close()
    } finally {
      try {
        reportProviderAvailability(availability)
        if (executionReceipt) {
          writeDiagnostics({
            ...executionReceipt,
            ...(progress ? { compression: progress.compression() } : {}),
          })
        }
      } finally {
        restoreConfig?.()
        if (rulesPath) fs.rmSync(rulesPath, { force: true })
      }
    }
  }
}

async function commandStart(args) {
  const statePath = resolveStatePath(args[0])
  requireEnv(providerConfig(process.env.OCR_ADAPTER_PROVIDER).secret)
  const child = spawn(process.execPath, [__filename, 'serve', statePath], {
    detached: true,
    stdio: 'ignore',
    env: process.env,
  })
  child.unref()
  try {
    const state = await waitForState(statePath, STARTUP_TIMEOUT_MS)
    await probeReadiness(state, STARTUP_TIMEOUT_MS)
    process.stdout.write(`::add-mask::${state.token}\n`)
    const outputs = `url=${state.url}\ntoken=${state.token}\n`
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, outputs)
    } else {
      process.stdout.write(outputs)
    }
  } catch (error) {
    try {
      child.kill('SIGTERM')
    } catch {
      // The child already exited.
    }
    throw error
  }
  return 0
}

async function commandServe(args) {
  const statePath = resolveStatePath(args[0])
  const profile = providerConfig(process.env.OCR_ADAPTER_PROVIDER)
  const apiKey = requireEnv(profile.secret)
  const adapter = await startAdapter({
    apiKey,
    provider: profile.name,
    onClose: writeDiagnostics,
  })
  writeState(statePath, { url: adapter.url, token: adapter.token })
  const shutdown = () => {
    adapter.close()
  }
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
  // The listener is closed by /shutdown or the bounded lifetime timer; wait for
  // that closure instead of closing it here.
  await adapter.closed
  removeState(statePath)
  return 0
}

async function commandStop(args) {
  const statePath = resolveStatePath(args[0])
  if (!fs.existsSync(statePath)) return 0
  let state
  try {
    state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
  } catch {
    throw new AdapterError('invalid_state', 'state file is unreadable')
  }
  if (typeof state?.url !== 'string' || typeof state?.token !== 'string') {
    throw new AdapterError('invalid_state', 'state file is malformed')
  }
  if (!isLoopbackUrl(state.url)) {
    throw new AdapterError('invalid_state', 'state URL is not loopback')
  }
  try {
    const response = await fetch(`${state.url}${SHUTDOWN_PATH}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${state.token}` },
    })
    await response.text().catch(() => undefined)
  } catch {
    // The listener is already gone; treat that as a completed shutdown.
  }
  await waitForClosed(state.url, SHUTDOWN_TIMEOUT_MS)
  removeState(statePath)
  return 0
}

async function main(argv) {
  const [command, ...rest] = argv
  if (command === 'run') return commandRun(rest)
  if (command === 'start') return commandStart(rest)
  if (command === 'serve') return commandServe(rest)
  if (command === 'stop') return commandStop(rest)
  if (command === 'summary') return commandSummary(rest)
  if (command === 'final-summary') return commandFinalSummary(rest)
  process.stderr.write(
    'usage: ocr-mistral-adapter.cjs <run|start|serve|stop|summary> [args]\n'
  )
  return 2
}

module.exports = {
  MOAT_URL,
  MOAT_FLASH_MODEL,
  MOAT_ADVISOR_MODEL,
  MISTRAL_URL,
  MISTRAL_MODEL,
  MISTRAL_FLASH_MODEL,
  MISTRAL_DEEPSEEK_MODEL,
  MISTRAL_EFFORT,
  normalizeMistralResponse,
  translateMistralRequest,
  createHistoryStore,
  createUsageJournal,
  createProviderAvailability,
  parseProviderPause,
  reportProviderAvailability,
  startAdapter,
  callMistral,
  writeDiagnostics,
  estimateCost,
  buildCostReport,
  createProgressFilter,
  createProgressReporter,
  summarizePlanGuidance,
  commandFinalSummary,
}

if (require.main === module) {
  main(process.argv.slice(2))
    .then((code) => {
      if (typeof code === 'number') process.exitCode = code
    })
    .catch((error) => {
      // Only the fixed adapter code is ever printed; payloads and keys are not.
      const code =
        error instanceof AdapterError ? error.code : 'unexpected_error'
      process.stderr.write(`ocr-mistral-adapter: ${code}\n`)
      process.exitCode = 1
    })
}
