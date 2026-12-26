import * as DB from '@klicker-uzh/prisma/client'
import { describe, expect, it } from 'vitest'
import {
  assertRandomizedRoutingSupported,
  resolvePresetSettings,
} from '../src/services/adaptivePracticeQuizConfigSettings.js'
import { assertAdaptiveEngineSupportsFixedRouting } from '../src/services/adaptivePracticeQuizEngineCapabilities.js'
import { v1EngineSettings } from '../src/services/adaptivePracticeQuizEstimatorVersions.js'

const treeDefaults = {
  defaultDiscrimination: 1.2,
  defaultTotalQuestionCap: 50,
  defaultTimeLimitSeconds: null,
}

describe('randomized routing settings', () => {
  const resolve = (
    randomizedRouting?: boolean | null,
    extra: {
      scaleVersionId?: string
      preset?: DB.AdaptivePracticeQuizPreset
    } = {}
  ) =>
    resolvePresetSettings(
      {
        competenceTreeId: 'tree',
        preset: extra.preset ?? DB.AdaptivePracticeQuizPreset.DIAGNOSTIC,
        scaleVersionId: extra.scaleVersionId,
        randomizedRouting,
      },
      treeDefaults
    )

  it('is on by default and keeps an explicit choice', () => {
    expect(resolve().randomizedRouting).toBe(true)
    expect(resolve(null).randomizedRouting).toBe(true)
    expect(resolve(false).randomizedRouting).toBe(false)
  })

  it('keeps the placement pilot randomized', () => {
    expect(
      resolve(false, {
        scaleVersionId: 'scale',
        preset: DB.AdaptivePracticeQuizPreset.PLACEMENT,
      }).randomizedRouting
    ).toBe(true)
  })

  it('rejects switching it off for IRT v2 configurations', () => {
    expect(() =>
      assertRandomizedRoutingSupported(DB.AdaptiveMeasurementVersion.IRT_V1, {
        randomizedRouting: false,
      })
    ).not.toThrow()
    expect(() =>
      assertRandomizedRoutingSupported(
        DB.AdaptiveMeasurementVersion.IRT_V2_EAP_GRID_1,
        { randomizedRouting: true }
      )
    ).not.toThrow()
    expect(() =>
      assertRandomizedRoutingSupported(
        DB.AdaptiveMeasurementVersion.IRT_V2_EAP_GRID_1,
        { randomizedRouting: false }
      )
    ).toThrow(
      expect.objectContaining({
        extensions: { code: 'ADAPTIVE_RANDOMIZED_ROUTING_UNSUPPORTED' },
      })
    )
  })

  it('sends the setting to the engine only when switched off', () => {
    const settings = {
      totalQuestionCap: 20,
      perLeafQuestionCap: null,
      minQuestionsPerLeaf: 2,
      classificationZ: 1,
      topInformationRatio: 0.8,
      levelMappingRule: 'NEAREST' as const,
      thetaRange: { min: -3, max: 3 },
    }
    expect('randomizedRouting' in v1EngineSettings(settings)).toBe(false)
    expect(
      v1EngineSettings({ ...settings, randomizedRouting: false })
        .randomizedRouting
    ).toBe(false)
  })
})

describe('engine support guard for fixed routing', () => {
  const engine = (rejectSetting: boolean, unavailable = false) => ({
    calls: [] as unknown[],
    async validate(request: { settings: Record<string, unknown> }) {
      this.calls.push(request.settings.randomizedRouting)
      if (unavailable) throw new Error('down')
      if (rejectSetting && 'randomizedRouting' in request.settings)
        throw new Error('invalid')
      return {
        contractVersion: 1 as const,
        measurementVersion: 'IRT_V1' as const,
        valid: true as const,
      }
    },
  })

  it('does not probe the engine while routing stays randomized', async () => {
    const validator = engine(true)
    await assertAdaptiveEngineSupportsFixedRouting(false, validator)
    expect(validator.calls).toEqual([])
  })

  it('accepts an engine that supports the setting', async () => {
    const validator = engine(false)
    await assertAdaptiveEngineSupportsFixedRouting(true, validator)
    expect(validator.calls).toEqual([undefined, false])
  })

  it('reports an older engine with a clear unsupported error', async () => {
    await expect(
      assertAdaptiveEngineSupportsFixedRouting(true, engine(true))
    ).rejects.toMatchObject({
      extensions: { code: 'ADAPTIVE_RANDOMIZED_ROUTING_ENGINE_UNSUPPORTED' },
    })
    await expect(
      assertAdaptiveEngineSupportsFixedRouting(true, engine(true, true))
    ).rejects.toMatchObject({
      extensions: { code: 'ADAPTIVE_ENGINE_UNAVAILABLE' },
    })
  })
})
