import type { FinishReason, UIMessageChunk } from 'ai'

const TERMINAL_OUTCOME_TIMEOUT_MS = 1000
const ERROR_TEXT = 'An error occurred while processing the request.'

export type StreamTerminalOutcome =
  | {
      status: 'success'
      finishReason: FinishReason
      messageMetadata: Record<string, unknown>
    }
  | { status: 'error' }
  | { status: 'aborted' }

/**
 * Holds back the finish chunk until the turn is persisted and its card lease
 * or revision is settled, so the client never shows cards the server dropped.
 */
export function createSettledFinish() {
  let settled: StreamTerminalOutcome | null = null
  let resolveOutcome: (outcome: StreamTerminalOutcome) => void = () => {}
  const outcome = new Promise<StreamTerminalOutcome>((resolve) => {
    resolveOutcome = resolve
  })

  const gate = (stream: ReadableStream<UIMessageChunk>) => {
    let sawError = false
    return stream.pipeThrough(
      new TransformStream<UIMessageChunk, UIMessageChunk>({
        transform(chunk, controller) {
          if (chunk.type === 'error') sawError = true
          controller.enqueue(chunk)
        },
        async flush(controller) {
          const terminal =
            settled ??
            (await Promise.race([
              outcome,
              new Promise<null>((resolve) => {
                setTimeout(() => resolve(null), TERMINAL_OUTCOME_TIMEOUT_MS)
              }),
            ]))

          if (terminal?.status === 'aborted') return
          if (terminal?.status === 'success') {
            controller.enqueue({
              type: 'finish',
              finishReason: terminal.finishReason,
              messageMetadata: terminal.messageMetadata,
            })
          } else if (!sawError) {
            controller.enqueue({ type: 'error', errorText: ERROR_TEXT })
          }
        },
      })
    )
  }

  return {
    settle(terminal: StreamTerminalOutcome) {
      if (settled) return
      settled = terminal
      resolveOutcome(terminal)
    },
    gate,
  }
}
