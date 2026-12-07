import * as DB from '@klicker-uzh/prisma/client'
import { describe, expect, it } from 'vitest'
import { resolvePresetSettings } from '../src/services/adaptivePracticeQuizConfigSettings.js'

const treeDefaults = {
  defaultDiscrimination: 1.2,
  defaultTotalQuestionCap: 50,
  defaultTimeLimitSeconds: null,
}

const resolve = (
  allowRetakes?: boolean | null,
  extra: {
    preset?: DB.AdaptivePracticeQuizPreset
    scaleVersionId?: string
  } = {}
) =>
  resolvePresetSettings(
    {
      competenceTreeId: 'tree',
      preset: extra.preset ?? DB.AdaptivePracticeQuizPreset.DIAGNOSTIC,
      scaleVersionId: extra.scaleVersionId,
      allowRetakes,
    },
    treeDefaults
  ).attemptSelectionPolicy

describe('allow repeats', () => {
  it('allows retakes by default and keeps the latest completed attempt', () => {
    expect(resolve()).toBe(DB.AdaptiveAttemptSelectionPolicy.LATEST_COMPLETED)
    expect(resolve(null)).toBe(
      DB.AdaptiveAttemptSelectionPolicy.LATEST_COMPLETED
    )
    expect(resolve(true)).toBe(
      DB.AdaptiveAttemptSelectionPolicy.LATEST_COMPLETED
    )
  })

  it('stores one attempt only (FIRST_COMPLETED) when repeats are off', () => {
    expect(resolve(false)).toBe(
      DB.AdaptiveAttemptSelectionPolicy.FIRST_COMPLETED
    )
  })

  it('does not change the fixed policy of the placement pilot', () => {
    const pilot = {
      preset: DB.AdaptivePracticeQuizPreset.PLACEMENT,
      scaleVersionId: 'scale',
    }
    expect(resolve(false, pilot)).toBe(resolve(true, pilot))
  })
})
