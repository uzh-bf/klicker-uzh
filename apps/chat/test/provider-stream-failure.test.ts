import type { Chatbot } from '@klicker-uzh/prisma/client'
import { streamText } from 'ai'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { getChatModel } from '@/src/lib/server/chatModelProvider'
import type { ChatModelConfig } from '@/src/lib/server/chatModelRegistry'

const TEXT_CHUNK = `data: ${JSON.stringify({
  id: 'chatcmpl-test',
  choices: [
    {
      index: 0,
      delta: { role: 'assistant', content: 'partial answer' },
      finish_reason: null,
    },
  ],
})}\n\n`

/** Streams one text chunk, then fails once `failure` rejects. */
function mockProviderStream(failure: Promise<never>) {
  let sent = false
  vi.stubGlobal('fetch', async () => {
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (!sent) {
          sent = true
          controller.enqueue(new TextEncoder().encode(TEXT_CHUNK))
          return
        }
        await failure
      },
    })
    return new Response(body, {
      headers: { 'content-type': 'text/event-stream' },
    })
  })
}

function startAnswer(abortSignal?: AbortSignal) {
  const onError = vi.fn()
  const onAbort = vi.fn()
  const { model } = getChatModel(
    { id: 'chatbot', openaiApiKey: null, openaiBaseUrl: null } as Chatbot,
    { deploymentId: 'test-model', usesResponsesApi: false } as ChatModelConfig
  )
  const result = streamText({
    model,
    prompt: 'Question',
    abortSignal,
    onError,
    onAbort,
  })
  return { onAbort, onError, result }
}

describe('provider stream failures', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('a dropped connection reaches onError after the partial text', async () => {
    const dropped = new TypeError('terminated')
    mockProviderStream(
      new Promise((_, reject) => setTimeout(() => reject(dropped), 20))
    )
    const { onAbort, onError, result } = startAnswer()

    let text = ''
    for await (const part of result.stream) {
      if (part.type === 'text-delta') text += part.text
    }

    expect(text).toBe('partial answer')
    expect(onError).toHaveBeenCalledExactlyOnceWith({ error: dropped })
    expect(onAbort).not.toHaveBeenCalled()
  })

  test('a cancelled answer still reaches onAbort only', async () => {
    const abort = new AbortController()
    mockProviderStream(
      new Promise((_, reject) =>
        abort.signal.addEventListener('abort', () =>
          reject(abort.signal.reason)
        )
      )
    )
    const { onAbort, onError, result } = startAnswer(abort.signal)

    for await (const part of result.stream) {
      if (part.type === 'text-delta') abort.abort()
    }

    expect(onAbort).toHaveBeenCalledOnce()
    expect(onError).not.toHaveBeenCalled()
  })
})
