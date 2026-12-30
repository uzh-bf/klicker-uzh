import { ApolloLink, execute, HttpLink } from '@apollo/client/core/index.js'
import { RetryLink } from '@apollo/client/link/retry/index.js'
import { parse } from 'graphql'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate as flush } from 'node:timers/promises'
import { cockpitQueryTimeout } from '../src/lib/cockpitQueryTimeout.ts'

const cockpit = parse('query GetCockpitQuiz { cockpitQuiz { id } }')

test('a stalled cockpit request aborts and the next attempt can complete', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const signals: AbortSignal[] = []
  const http = new HttpLink({
    fetch: async (_, options) => {
      assert.ok(options?.signal)
      signals.push(options.signal)
      if (signals.length === 1) {
        return new Promise<Response>((_, reject) => {
          options.signal?.addEventListener('abort', () =>
            reject(options.signal?.reason)
          )
        })
      }
      return Response.json({ data: { cockpitQuiz: { id: 'quiz' } } })
    },
  })
  const retry = new RetryLink({ delay: () => 1, attempts: { max: 2 } })
  const results: unknown[] = []
  execute(ApolloLink.from([retry, cockpitQueryTimeout, http]), {
    query: cockpit,
  }).subscribe({ next: ({ data }) => results.push(data) })
  t.mock.timers.tick(10_000)
  await flush()
  assert.equal(signals[0]?.aborted, true)
  t.mock.timers.tick(1)
  await flush()
  assert.equal(signals.length, 2)
  assert.deepEqual(results, [{ cockpitQuiz: { id: 'quiz' } }])
  assert.equal(signals[1]?.aborted, false)
})

test('other operations stay pending until unsubscribed', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const query of [
    parse('mutation Submit { submit }'),
    parse('query GetCourse { course { id } }'),
    parse('subscription LiveUpdates { updated }'),
  ]) {
    let signal: AbortSignal | null | undefined
    const http = new HttpLink({
      fetch: async (_, options) => {
        signal = options?.signal
        return new Promise<Response>(() => {})
      },
    })
    const errors: unknown[] = []
    const subscription = execute(cockpitQueryTimeout.concat(http), {
      query,
    }).subscribe({
      error: (error) => errors.push(error),
    })
    t.mock.timers.tick(60_000)
    await flush()
    assert.equal(signal?.aborted, false)
    assert.deepEqual(errors, [])
    subscription.unsubscribe()
    assert.equal(signal?.aborted, true)
  }
})
