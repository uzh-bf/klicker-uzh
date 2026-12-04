import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  withSseKeepalive,
  withSseKeepaliveResponse,
} from '../src/lib/server/sseKeepalive'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function controlledSource() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
  })
  return {
    stream,
    push: (text: string) => controller.enqueue(encoder.encode(text)),
    close: () => controller.close(),
    fail: (error: unknown) => controller.error(error),
  }
}

async function readAll(stream: ReadableStream<Uint8Array>) {
  let text = ''
  const reader = stream.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) return text
    text += decoder.decode(value)
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('withSseKeepalive', () => {
  test('writes a comment after each quiet interval and passes events through', async () => {
    vi.useFakeTimers()
    const source = controlledSource()
    const output = readAll(withSseKeepalive(source.stream, 1_000))

    await vi.advanceTimersByTimeAsync(2_500)
    source.push('data: {"type":"start"}\n\n')
    await vi.advanceTimersByTimeAsync(500)
    source.push('data: {"type":"finish"}\n\n')
    source.close()

    expect(await output).toBe(
      ': keepalive\n\n: keepalive\n\ndata: {"type":"start"}\n\ndata: {"type":"finish"}\n\n'
    )
  })

  test('stops writing comments once the source ends', async () => {
    vi.useFakeTimers()
    const source = controlledSource()
    const output = readAll(withSseKeepalive(source.stream, 1_000))

    source.push('data: x\n\n')
    source.close()
    await vi.advanceTimersByTimeAsync(5_000)

    expect(await output).toBe('data: x\n\n')
    expect(vi.getTimerCount()).toBe(0)
  })

  test('propagates source errors and cancellation', async () => {
    const failing = controlledSource()
    const failed = readAll(withSseKeepalive(failing.stream, 1_000))
    failing.fail(new Error('upstream'))
    await expect(failed).rejects.toThrow('upstream')

    const cancelSpy = vi.fn()
    const source = new ReadableStream<Uint8Array>({ cancel: cancelSpy })
    await withSseKeepalive(source, 1_000).cancel('client gone')
    expect(cancelSpy).toHaveBeenCalledWith('client gone')
  })
})

describe('withSseKeepaliveResponse', () => {
  test('keeps status and headers', async () => {
    const response = new Response('data: x\n\n', {
      status: 200,
      headers: { 'content-type': 'text/event-stream', 'x-request-id': 'r1' },
    })

    const wrapped = withSseKeepaliveResponse(response, 1_000)

    expect(wrapped.status).toBe(200)
    expect(wrapped.headers.get('content-type')).toBe('text/event-stream')
    expect(wrapped.headers.get('x-request-id')).toBe('r1')
    expect(await wrapped.text()).toBe('data: x\n\n')
  })
})
