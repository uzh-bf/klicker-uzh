// Keeps an SSE response alive through idle proxy timeouts.
//
// While the model reasons without streaming visible parts, the response can
// stay silent for longer than an ingress proxy's inactivity timeout (HAProxy
// defaults to 50s), which cuts the stream and leaves an empty answer. SSE
// comment lines are ignored by event-stream parsers, so writing one after a
// quiet interval keeps the connection active without changing the message.

export const SSE_KEEPALIVE_INTERVAL_MS = 15_000

const KEEPALIVE_COMMENT = new TextEncoder().encode(': keepalive\n\n')

/**
 * Returns a stream that passes `source` through unchanged and writes an SSE
 * comment whenever no chunk has been sent for `intervalMs`. Comments are only
 * written between upstream chunks, which the AI SDK emits as whole events.
 */
export function withSseKeepalive(
  source: ReadableStream<Uint8Array>,
  intervalMs = SSE_KEEPALIVE_INTERVAL_MS
): ReadableStream<Uint8Array> {
  const reader = source.getReader()
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false

  const stopTimer = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const schedule = () => {
        stopTimer()
        if (closed) return
        timer = setTimeout(() => {
          if (closed) return
          try {
            controller.enqueue(KEEPALIVE_COMMENT)
          } catch {
            closed = true
            return
          }
          schedule()
        }, intervalMs)
      }

      const pump = async () => {
        schedule()
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done || closed) break
            controller.enqueue(value)
            schedule()
          }
          const wasCancelled = closed
          closed = true
          stopTimer()
          if (!wasCancelled) controller.close()
        } catch (error) {
          const wasCancelled = closed
          closed = true
          stopTimer()
          if (!wasCancelled) controller.error(error)
        }
      }

      void pump()
    },
    cancel(reason) {
      closed = true
      stopTimer()
      return reader.cancel(reason)
    },
  })
}

/** Wraps a streaming Response body with {@link withSseKeepalive}. */
export function withSseKeepaliveResponse(
  response: Response,
  intervalMs = SSE_KEEPALIVE_INTERVAL_MS
): Response {
  if (!response.body) return response
  return new Response(withSseKeepalive(response.body, intervalMs), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  })
}
