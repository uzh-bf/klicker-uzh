import { type ChatCompletionRequest, LLMock } from '@copilotkit/aimock'

/**
 * The model behind every chat app in the Playwright runtime.
 *
 * The runtime runs this file next to the apps and
 * `util/_with_local_test_origins.sh` points OPENAI_BASE_URL at it, so specs
 * that do not replace the chat request in the browser run the real server
 * route without a provider. aimock speaks the provider protocols (Responses
 * API and Chat Completions); this file only decides what the model answers.
 *
 * A directive in the latest user message selects the behaviour, and every
 * other message is echoed after `MOCK_ANSWER_PREFIX`:
 *   [[mock:stall]]    partial answer, then silence until the caller leaves
 *   [[mock:drop]]     partial answer, then the provider connection breaks
 *   [[mock:slow]]     silence longer than the chat's 15 s keepalive interval
 *   [[mock:error]]    the provider refuses the request
 *   [[mock:feedback]] reasoning and a `show_feedback` card, then a closing text
 */

const MOCK_MODEL_HOST = '127.0.0.1'
const MOCK_MODEL_PORT = Number(process.env.MOCK_MODEL_PORT ?? 4011)
const MOCK_MODEL_URL = `http://${MOCK_MODEL_HOST}:${MOCK_MODEL_PORT}`

export const MOCK_ANSWER_PREFIX = 'Mock answer to:'
// Longer than the 120 characters the chat route holds back while it checks
// for a provider refusal, so the student sees it before the interruption.
export const MOCK_PARTIAL_ANSWER =
  'Partial mock answer before the drop: the cost structure has three parts, ' +
  'fixed headcount costs, variable regional costs and the shared services ' +
  'allocation that the board reviews every quarter.'
export const MOCK_REASONING = 'Comparing the answer with the task.'
export const MOCK_FEEDBACK_TITLE = 'Feedback on your answer'
export const MOCK_FEEDBACK_CLOSING = 'I marked your answer above.'

const SLOW_FIRST_TOKEN_MS = 17_000
const CHUNK_SIZE = 12
// Long enough that both interruptions fall between the partial answer and the
// end of the text.
const INTERRUPTED_ANSWER = MOCK_PARTIAL_ANSWER + ' More detail.'.repeat(60)
const INTERRUPT_AFTER_CHUNKS =
  Math.ceil(MOCK_PARTIAL_ANSWER.length / CHUNK_SIZE) + 10

// Without usage the turn costs no credits, and the chat's refusal check
// mistakes a short answer for a provider refusal.
const usage = { input_tokens: 4200, output_tokens: 800 }

function latestUserText(request: ChatCompletionRequest) {
  const content = request.messages
    .filter(({ role }) => role === 'user')
    .at(-1)?.content
  return typeof content === 'string'
    ? content
    : (content ?? []).map((part) => part.text ?? '').join('')
}

/** Thread titles are generated from the same text without streaming. */
function directive(name: string) {
  return {
    predicate: (request: ChatCompletionRequest) =>
      request.stream === true &&
      latestUserText(request).includes(`[[mock:${name}]]`),
  }
}

function echo(request: ChatCompletionRequest) {
  const question = latestUserText(request)
    .replace(/\[\[mock:[^\]]*\]\]/g, '')
    .trim()
  return { content: `${MOCK_ANSWER_PREFIX} ${question}`, usage }
}

async function startMockModel() {
  const model = new LLMock({
    host: MOCK_MODEL_HOST,
    port: MOCK_MODEL_PORT,
    chunkSize: CHUNK_SIZE,
    logLevel: 'warn',
  })
  model
    .on(
      directive('stall'),
      { content: INTERRUPTED_ANSWER, usage },
      { hold: { afterFrames: INTERRUPT_AFTER_CHUNKS, timeoutMs: 60_000 } }
    )
    .on(
      directive('drop'),
      { content: INTERRUPTED_ANSWER, usage },
      { latency: 20, truncateAfterChunks: INTERRUPT_AFTER_CHUNKS }
    )
    .on(directive('slow'), echo, {
      streamingProfile: { ttft: SLOW_FIRST_TOKEN_MS },
    })
    .on(directive('error'), {
      error: { message: 'mock provider error', type: 'invalid_request_error' },
      status: 400,
    })
    .on(
      { ...directive('feedback'), hasToolResult: true },
      { content: MOCK_FEEDBACK_CLOSING, usage }
    )
    .on(
      { ...directive('feedback'), hasToolResult: false },
      {
        reasoning: MOCK_REASONING,
        toolCalls: [
          {
            name: 'show_feedback',
            arguments: JSON.stringify({
              format: 'feedback/1',
              title: MOCK_FEEDBACK_TITLE,
              summary: 'The main idea is right.',
              strengths: [],
              criteria: [],
              improvements: [
                {
                  label: 'Example',
                  comment: 'Support the claim with one example.',
                  quote: '',
                },
              ],
              nextStep: 'Add an example.',
            }),
          },
        ],
        usage,
      }
    )
    .on({}, echo)
  await model.start()
  console.log(`Mock model listening on ${model.url}`)
}

export interface RecordedModelRequest {
  path: string
  body: ChatCompletionRequest
}

/** Requests the chat apps sent to the model, oldest first. */
export async function getModelRequests() {
  const response = await fetch(`${MOCK_MODEL_URL}/__aimock/journal`)
  if (!response.ok) {
    throw new Error(`mock model journal answered ${response.status}`)
  }
  return (await response.json()) as RecordedModelRequest[]
}

export async function clearModelRequests() {
  await fetch(`${MOCK_MODEL_URL}/__aimock/reset/journal`, { method: 'POST' })
}

/** Text parts of a stored chat message, without reasoning and tool calls. */
export function storedText(content: unknown) {
  return (content as { type: string; text?: string }[])
    .flatMap((part) => (part.type === 'text' ? [part.text ?? ''] : []))
    .join('')
}

// Specs import the constants and the journal client above without a server.
if (import.meta.main) await startMockModel()
