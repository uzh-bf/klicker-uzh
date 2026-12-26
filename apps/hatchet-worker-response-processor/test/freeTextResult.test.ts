import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import type { ChainableCommander } from 'ioredis'
import { addFreeTextResult } from '../src/processors/helpers.js'

function createHashStore() {
  const hashes = new Map<string, Map<string, string>>()
  const getHash = (key: string) => {
    const hash = hashes.get(key) ?? new Map<string, string>()
    hashes.set(key, hash)
    return hash
  }

  const redisMulti = {
    hincrby(key: string, field: string, increment: number) {
      const hash = getHash(key)
      hash.set(field, String(Number(hash.get(field) ?? 0) + increment))
    },
    hsetnx(key: string, field: string, value: string) {
      const hash = getHash(key)
      if (!hash.has(field)) hash.set(field, value)
    },
  } as unknown as Pick<ChainableCommander, 'hincrby' | 'hsetnx'>

  return { redisMulti, getHash }
}

test('free-text answers that differ only in case share one result', () => {
  const { redisMulti, getHash } = createHashStore()

  for (const value of ['Zürich', 'zürich', 'ZÜRICH', 'Bern']) {
    addFreeTextResult({ redisMulti, instanceKey: 'lq:1:i:1', value })
  }

  const results = getHash('lq:1:i:1:results')
  const spellings = getHash('lq:1:i:1:responseHashes')
  const counts = Object.fromEntries(
    [...results].map(([hash, count]) => [spellings.get(hash), count])
  )

  assert.deepEqual(counts, { Zürich: '3', Bern: '1' })
})
