import {
  levelMasteryOf,
  mapLevelsToTheta,
} from '@klicker-uzh/adaptive-contract'
import * as DB from '@klicker-uzh/prisma/client'
import { describe, expect, it } from 'vitest'
import { resolvePresetSettings } from '../src/services/adaptivePracticeQuizConfigSettings.js'
import { v1EngineSettings } from '../src/services/adaptivePracticeQuizEstimatorVersions.js'
import { serializeMasteryView } from '../src/services/adaptivePracticeQuizV1EstimateView.js'

// Four NEAREST levels on [-3, 3]: points -3, -1, 1, 3; bands at midpoints.
const levels = [0, 1, 2, 3].map((order) => ({
  id: order + 1,
  label: `L${order}`,
  order,
}))
const range = { min: -3, max: 3 }

describe('level reached from', () => {
  it('moves level starts up within each band and keeps the top reachable', () => {
    expect(
      mapLevelsToTheta(levels, range, 'NEAREST', 0.7).map(
        ({ lowerBound }) => lowerBound
      )
    ).toEqual([
      Number.NEGATIVE_INFINITY,
      expect.closeTo(-0.6),
      expect.closeTo(1.4),
      expect.closeTo(2.7),
    ])
    // the clamped maximum (3) still reaches the top level
    expect(
      mapLevelsToTheta(levels, range, 'NEAREST', 0.95).at(-1)!.lowerBound
    ).toBeLessThan(3)
    expect(mapLevelsToTheta(levels, range, 'NEAREST', 0)).toEqual(
      mapLevelsToTheta(levels, range, 'NEAREST')
    )
  })
})

describe('mastery mark settings', () => {
  const treeDefaults = {
    defaultDiscrimination: 1.2,
    defaultTotalQuestionCap: 50,
    defaultTimeLimitSeconds: null,
  }
  const resolve = (levelReachedFrom?: number) =>
    resolvePresetSettings(
      {
        competenceTreeId: 'tree',
        preset: DB.AdaptivePracticeQuizPreset.DIAGNOSTIC,
        levelReachedFrom,
      },
      treeDefaults
    )

  it('defaults to 70% for new configurations and accepts 0-95%', () => {
    expect(resolve().levelReachedFrom).toBe(0.7)
    expect(resolve(0).levelReachedFrom).toBe(0)
    expect(resolve(0.95).levelReachedFrom).toBe(0.95)
    for (const invalid of [-0.1, 0.96, Number.NaN])
      expect(() => resolve(invalid)).toThrow(
        expect.objectContaining({
          extensions: { code: 'ADAPTIVE_LEVEL_REACHED_FROM_INVALID' },
        })
      )
  })

  it('never sends the mastery mark to the engine', () => {
    const settings = {
      totalQuestionCap: 20,
      perLeafQuestionCap: null,
      minQuestionsPerLeaf: 2,
      classificationZ: 1,
      topInformationRatio: 0.8,
      levelMappingRule: 'NEAREST' as const,
      thetaRange: range,
    }
    expect(
      'levelReachedFrom' in
        v1EngineSettings({ ...settings, levelReachedFrom: 0 })
    ).toBe(false)
    expect(
      'levelReachedFrom' in
        v1EngineSettings({ ...settings, levelReachedFrom: 0.7 })
    ).toBe(false)
  })
})

describe('level mastery', () => {
  // Plain NEAREST bands: L1 -2..0, L2 0..2; L0 and L3 closed at -3 and 3.
  const mastery = (theta: number, masteryFrom = 0.7) =>
    levelMasteryOf({
      theta,
      levels,
      range,
      mappingRule: 'NEAREST',
      masteryFrom,
    })

  it('reports the plain band and whether 70% of it is reached', () => {
    expect(mastery(-1)).toEqual({
      order: 1,
      share: 0.5,
      mastered: false,
      group: null,
    })
    expect(mastery(-0.6)).toMatchObject({ order: 1, mastered: true })
    expect(mastery(-0.61)).toMatchObject({ order: 1, mastered: false })
    expect(mastery(1.5)).toMatchObject({ order: 2, mastered: true })
  })

  it('closes the outer bands at the ends of the range', () => {
    expect(mastery(-2.5)).toMatchObject({
      order: 0,
      share: 0.5,
      mastered: false,
    })
    expect(mastery(3)).toMatchObject({ order: 3, share: 1, mastered: true })
  })

  it('is off at 0', () => {
    expect(mastery(-0.5, 0)!.mastered).toBeNull()
  })
})

describe('abstract level mastery', () => {
  // Abstract levels: Low = L0 + L1 (-3..0), High = L2 + L3 (0..3).
  const groupLabelByOrder = new Map([
    [0, 'Low'],
    [1, 'Low'],
    [2, 'High'],
    [3, 'High'],
  ])
  const mastery = (theta: number, masteryFrom = 0.7) =>
    levelMasteryOf({
      theta,
      levels,
      range,
      mappingRule: 'NEAREST',
      masteryFrom,
      groupLabelByOrder,
    })

  it('measures the combined band of the abstract level', () => {
    // L1 is only 55% reached, but 70% of Low (-3..0) is.
    expect(mastery(-0.9)).toMatchObject({
      order: 1,
      mastered: false,
      group: { label: 'Low', share: expect.closeTo(0.7), mastered: true },
    })
    expect(mastery(-1.5)!.group).toMatchObject({
      label: 'Low',
      share: expect.closeTo(0.5),
      mastered: false,
    })
    expect(mastery(2.5)!.group).toMatchObject({
      label: 'High',
      mastered: true,
    })
  })

  it('has no abstract level for ungrouped bands and no indication at 0', () => {
    expect(
      levelMasteryOf({
        theta: -1,
        levels,
        range,
        masteryFrom: 0.7,
        groupLabelByOrder: new Map([[3, 'Top']]),
      })!.group
    ).toBeNull()
    expect(mastery(-0.9, 0)!.group).toMatchObject({ mastered: null })
  })

  describe('reported tier', () => {
    const levelsById = new Map(levels.map((level) => [level.id, level]))
    const settings = {
      totalQuestionCap: 10,
      perLeafQuestionCap: null,
      minQuestionsPerLeaf: 1,
      classificationZ: 1.28,
      topInformationRatio: 0.8,
      levelMappingRule: 'NEAREST' as const,
      thetaRange: range,
    }
    const levelGroups = [
      { label: 'Low', levelIds: [1, 2] },
      { label: 'High', levelIds: [3, 4] },
    ]
    const view = (
      theta: number,
      levelId: number,
      masteryTier?: 'LEVEL' | 'ABSTRACT_LEVEL',
      groups: typeof levelGroups | null = levelGroups
    ) =>
      serializeMasteryView({
        estimate: { theta, levelId },
        levelsById,
        settings,
        masteryFrom: 0.7,
        levelGroups: groups,
        masteryTier,
      })

    it('reports each level by default and only that tier', () => {
      expect(view(-0.9, 2)).toEqual({
        mastered: false,
        nextLevelLabel: 'L2',
        abstractLevelLabel: null,
        abstractMastered: null,
        nextAbstractLevelLabel: null,
      })
    })

    it('reports only the abstract level when the lecturer chose it', () => {
      expect(view(-0.9, 2, 'ABSTRACT_LEVEL')).toEqual({
        mastered: null,
        nextLevelLabel: null,
        abstractLevelLabel: 'Low',
        abstractMastered: true,
        nextAbstractLevelLabel: 'High',
      })
      // Under a tolerance the reported level can sit in another abstract
      // level than the estimate: no indication then.
      expect(view(0.2, 2, 'ABSTRACT_LEVEL')).toMatchObject({
        abstractLevelLabel: 'Low',
        abstractMastered: null,
      })
    })

    it('falls back to the level for levels without an abstract level', () => {
      expect(
        view(-0.9, 2, 'ABSTRACT_LEVEL', [{ label: 'High', levelIds: [3, 4] }])
      ).toMatchObject({
        mastered: false,
        nextLevelLabel: 'L2',
        abstractLevelLabel: null,
        abstractMastered: null,
      })
      expect(view(-0.9, 2, 'ABSTRACT_LEVEL', null)).toMatchObject({
        mastered: false,
        abstractLevelLabel: null,
      })
    })
  })
})

describe('mastery tier setting', () => {
  const treeDefaults = {
    defaultDiscrimination: 1.2,
    defaultTotalQuestionCap: 50,
    defaultTimeLimitSeconds: null,
  }
  const resolve = (
    masteryTier?: DB.AdaptiveMasteryTier | null,
    preset: DB.AdaptivePracticeQuizPreset = DB.AdaptivePracticeQuizPreset
      .DIAGNOSTIC,
    scaleVersionId?: string
  ) =>
    resolvePresetSettings(
      { competenceTreeId: 'tree', preset, scaleVersionId, masteryTier },
      treeDefaults
    ).masteryTier

  it('defaults to each level and keeps the chosen tier', () => {
    expect(resolve()).toBe(DB.AdaptiveMasteryTier.LEVEL)
    expect(resolve(DB.AdaptiveMasteryTier.ABSTRACT_LEVEL)).toBe(
      DB.AdaptiveMasteryTier.ABSTRACT_LEVEL
    )
  })

  it('keeps the placement pilot on each level', () => {
    expect(
      resolve(
        DB.AdaptiveMasteryTier.ABSTRACT_LEVEL,
        DB.AdaptivePracticeQuizPreset.PLACEMENT,
        'scale'
      )
    ).toBe(DB.AdaptiveMasteryTier.LEVEL)
  })
})
