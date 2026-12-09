import {
  mapLevelsToTheta,
  normalizeThetaForChart,
} from '@klicker-uzh/adaptive-contract'
import type {
  AdaptiveRuntimeLevel,
  AdaptiveRuntimeSettings,
} from './adaptivePracticeQuizRuntime.js'

// Legacy (IRT_V1) level scale helpers shared by the result and testing views.

export function serializeLevelBands(
  levels: AdaptiveRuntimeLevel[],
  settings: AdaptiveRuntimeSettings,
  colorsByLevelId: ReadonlyMap<number, string> = new Map(),
  levelGroups: ReadonlyArray<{
    label: string
    levelIds: number[]
  }> | null = null
) {
  const groupByLevelId = new Map(
    (levelGroups ?? []).flatMap(({ label, levelIds }) =>
      levelIds.map((id) => [id, label] as const)
    )
  )
  return mapLevelsToTheta(
    levels,
    settings.thetaRange,
    settings.levelMappingRule,
    settings.levelReachedFrom ?? 0
  ).map((level) => ({
    label: level.label,
    order: level.order,
    // Legacy runtime level ids are the source competence tree level ids.
    color:
      colorsByLevelId.get(
        levels.find((candidate) => candidate.order === level.order)?.id ?? -1
      ) ?? null,
    groupLabel:
      groupByLevelId.get(
        levels.find((candidate) => candidate.order === level.order)?.id ?? -1
      ) ?? null,
    startPosition: normalizeThetaForChart(
      Number.isFinite(level.lowerBound)
        ? level.lowerBound
        : settings.thetaRange.min,
      settings.thetaRange
    ),
    endPosition: normalizeThetaForChart(
      Number.isFinite(level.upperBound)
        ? level.upperBound
        : settings.thetaRange.max,
      settings.thetaRange
    ),
  }))
}

export function mapLevelForTheta(
  theta: number,
  levels: AdaptiveRuntimeLevel[],
  settings: AdaptiveRuntimeSettings
) {
  const mapped = mapLevelsToTheta(
    levels,
    settings.thetaRange,
    settings.levelMappingRule,
    settings.levelReachedFrom ?? 0
  ).find((level) => theta >= level.lowerBound && theta < level.upperBound)
  return mapped
    ? levels.find(
        (level) => level.label === mapped.label && level.order === mapped.order
      )
    : levels.at(-1)
}
