import { describe, expect, it } from 'vitest'
import { readServedModelId } from '../src/lib/server/servedModel'

describe('readServedModelId', () => {
  it('returns the response model id of a step', () => {
    expect(
      readServedModelId({ response: { modelId: 'gpt-6.2-sol-2026-11-01' } })
    ).toBe('gpt-6.2-sol-2026-11-01')
  })

  it('returns null when the provider reported no model', () => {
    expect(readServedModelId(undefined)).toBeNull()
    expect(readServedModelId({})).toBeNull()
    expect(readServedModelId({ response: {} })).toBeNull()
    expect(readServedModelId({ response: { modelId: '  ' } })).toBeNull()
    expect(readServedModelId({ response: { modelId: 42 } } as never)).toBeNull()
  })

  it('bounds an unexpectedly long id', () => {
    const id = 'x'.repeat(500)
    expect(readServedModelId({ response: { modelId: id } })).toHaveLength(200)
  })
})
