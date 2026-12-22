// Deterministic OpenAI-compatible model for E2E runs of the real chat route.
//
// The regular chat specs replace POST /chat in the browser, so the server
// route never reaches a model. The exam chat specs run the real route instead
// and point OPENAI_BASE_URL at this server. It streams the Responses API
// events the AI SDK parses, answers non-streaming calls (thread titles) and
// records every request so a test can assert what reached the model.
//
// A directive in the latest user message selects the behaviour:
//   [[mock:stall]]            stream a partial answer, then hang until the
//                             caller disconnects (a dropped connection)
//   [[mock:first-token:<ms>]] stay silent for <ms> before the first token
//                             (a slow reasoning model)
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http'

type ModelRequestBody = Record<string, unknown>

export interface RecordedModelRequest {
  path: string
  body: ModelRequestBody
}

const host = '127.0.0.1'

export const MOCK_ANSWER_PREFIX = 'Mock exam answer to:'
// Longer than the 120 characters the chat route holds back while it checks
// for a provider refusal, so the student sees it before the drop.
export const MOCK_PARTIAL_ANSWER =
  'Partial mock answer before the drop: the cost structure has three parts, ' +
  'fixed headcount costs, variable regional costs and the shared services ' +
  'allocation that the board reviews every quarter.'

function directive(text: string, name: string) {
  const match = text.match(new RegExp(`\\[\\[mock:${name}(?::(\\d+))?\\]\\]`))
  if (!match) return undefined
  return match[1] === undefined ? true : Number(match[1])
}

function contentText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
}

/** Text of the latest user turn in a Responses or Chat Completions body. */
function latestUserText(body: ModelRequestBody) {
  const items: Array<{ role?: string; content?: unknown }> = Array.isArray(
    body.input
  )
    ? body.input
    : Array.isArray(body.messages)
      ? body.messages
      : []
  const user = items.filter((item) => item?.role === 'user').at(-1)
  return user ? contentText(user.content) : ''
}

function answerFor(text: string) {
  const question = text.replace(/\[\[mock:[^\]]*\]\]/g, '').trim()
  return `${MOCK_ANSWER_PREFIX} ${question}`
}

// Split into small chunks so the client renders a real stream.
function chunks(text: string) {
  return text.match(/.{1,12}/gs) ?? ['']
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function usage(outputText: string) {
  return {
    input_tokens: 42,
    input_tokens_details: { cached_tokens: 0 },
    output_tokens: Math.max(1, Math.ceil(outputText.length / 4)),
    output_tokens_details: { reasoning_tokens: 0 },
  }
}

async function streamResponses(
  response: ServerResponse,
  body: ModelRequestBody,
  requestId: string
) {
  const text = latestUserText(body)
  const stall = directive(text, 'stall') === true
  const firstTokenDelay = directive(text, 'first-token')
  const answer = stall ? MOCK_PARTIAL_ANSWER : answerFor(text)
  const model = String(body.model ?? 'mock-model')
  const created = Math.floor(Date.now() / 1000)
  const responseId = `resp_${requestId}`
  const itemId = `msg_${requestId}`
  let disconnected = false
  response.on('close', () => {
    disconnected = true
  })

  response.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  })
  let sequence = 0
  const send = (event: { type: string } & Record<string, unknown>) => {
    if (disconnected) return
    response.write(
      `event: ${event.type}\ndata: ${JSON.stringify({
        sequence_number: sequence++,
        ...event,
      })}\n\n`
    )
  }

  const meta = { id: responseId, created_at: created, model }
  send({ type: 'response.created', response: meta })
  send({ type: 'response.in_progress', response: meta })
  if (typeof firstTokenDelay === 'number') await sleep(firstTokenDelay)
  send({
    type: 'response.output_item.added',
    output_index: 0,
    item: { type: 'message', id: itemId, role: 'assistant', content: [] },
  })
  for (const delta of chunks(answer)) {
    if (disconnected) return
    send({
      type: 'response.output_text.delta',
      item_id: itemId,
      output_index: 0,
      content_index: 0,
      delta,
    })
    await sleep(20)
  }

  // A dropped connection: the caller sees a partial answer that never ends.
  if (stall) return

  send({
    type: 'response.output_item.done',
    output_index: 0,
    item: {
      type: 'message',
      id: itemId,
      role: 'assistant',
      status: 'completed',
      content: [{ type: 'output_text', text: answer, annotations: [] }],
    },
  })
  send({
    type: 'response.completed',
    response: { ...meta, status: 'completed', usage: usage(answer) },
  })
  response.end()
}

function respondResponsesJson(
  response: ServerResponse,
  body: ModelRequestBody,
  requestId: string
) {
  const answer = answerFor(latestUserText(body))
  response.writeHead(200, { 'content-type': 'application/json' })
  response.end(
    JSON.stringify({
      id: `resp_${requestId}`,
      object: 'response',
      created_at: Math.floor(Date.now() / 1000),
      model: String(body.model ?? 'mock-model'),
      status: 'completed',
      output: [
        {
          type: 'message',
          id: `msg_${requestId}`,
          role: 'assistant',
          status: 'completed',
          content: [{ type: 'output_text', text: answer, annotations: [] }],
        },
      ],
      usage: usage(answer),
    })
  )
}

function respondChatCompletionsJson(
  response: ServerResponse,
  body: ModelRequestBody,
  requestId: string
) {
  const answer = answerFor(latestUserText(body))
  response.writeHead(200, { 'content-type': 'application/json' })
  response.end(
    JSON.stringify({
      id: `chatcmpl_${requestId}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: String(body.model ?? 'mock-model'),
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: answer },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 42, completion_tokens: 8, total_tokens: 50 },
    })
  )
}

function readBody(request: IncomingMessage) {
  return new Promise<ModelRequestBody>((resolve, reject) => {
    const parts: Buffer[] = []
    request.on('data', (part: Buffer) => parts.push(part))
    request.on('end', () => {
      const raw = Buffer.concat(parts).toString('utf8')
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch (error) {
        reject(error)
      }
    })
    request.on('error', reject)
  })
}

function sendJson(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(value))
}

/**
 * Start the mock on `port` (0 picks a free one). Resolves with the bound
 * port and a `close` function.
 */
export function startMockOpenAIServer({ port = 0 } = {}) {
  const requests: RecordedModelRequest[] = []
  let nextId = 1

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', `http://${host}`)
    try {
      if (request.method === 'GET' && url.pathname === '/healthz') {
        return sendJson(response, 200, { ok: true })
      }
      if (request.method === 'GET' && url.pathname === '/__requests') {
        return sendJson(response, 200, requests)
      }
      if (request.method === 'DELETE' && url.pathname === '/__requests') {
        requests.length = 0
        return sendJson(response, 200, { ok: true })
      }

      const body = await readBody(request)
      const requestId = String(nextId++).padStart(6, '0')
      if (request.method === 'POST' && url.pathname === '/v1/responses') {
        requests.push({ path: url.pathname, body })
        if (body.stream) {
          return await streamResponses(response, body, requestId)
        }
        return respondResponsesJson(response, body, requestId)
      }
      if (
        request.method === 'POST' &&
        url.pathname === '/v1/chat/completions' &&
        !body.stream
      ) {
        requests.push({ path: url.pathname, body })
        return respondChatCompletionsJson(response, body, requestId)
      }
      return sendJson(response, 404, {
        error: { message: `mock has no route ${url.pathname}` },
      })
    } catch (error) {
      if (!response.headersSent) {
        sendJson(response, 500, { error: { message: String(error) } })
      } else {
        response.destroy()
      }
    }
  })

  return new Promise<{ port: number; close: () => Promise<void> }>(
    (resolve, reject) => {
      server.once('error', reject)
      server.listen(port, host, () => {
        const address = server.address()
        resolve({
          port: typeof address === 'object' && address ? address.port : port,
          close: () =>
            new Promise<void>((done) => {
              server.closeAllConnections()
              server.close(() => done())
            }),
        })
      })
    }
  )
}
