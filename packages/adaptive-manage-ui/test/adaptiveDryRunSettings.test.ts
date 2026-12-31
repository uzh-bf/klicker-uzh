import { describe, expect, it } from 'vitest'
import { dryRunSettingDifferences } from '../src/components/evaluation/adaptive/dryRuns/adaptiveDryRunTypes'

const quiz = {
  totalQuestionCap: 90,
  classificationToleranceBands: 0,
  levelReachedFrom: 0.7,
  minQuestionsPerLeaf: 2,
}

describe('dryRunSettingDifferences', () => {
  it('finds none when the run uses the quiz settings', () => {
    expect(dryRunSettingDifferences({ ...quiz }, quiz)).toEqual([])
  })

  it.each([
    ['totalQuestionCap', 60],
    ['classificationToleranceBands', 1],
    ['levelReachedFrom', 0.5],
    ['minQuestionsPerLeaf', 0],
  ] as const)('finds a changed %s', (setting, value) => {
    expect(
      dryRunSettingDifferences({ ...quiz, [setting]: value }, quiz)
    ).toEqual([setting])
  })

  it('lists several differences in form order', () => {
    expect(
      dryRunSettingDifferences(
        { ...quiz, minQuestionsPerLeaf: 0, classificationToleranceBands: 1 },
        quiz
      )
    ).toEqual(['classificationToleranceBands', 'minQuestionsPerLeaf'])
  })

  it('reads a missing mastery mark as 0', () => {
    const { levelReachedFrom: _absent, ...without } = quiz
    expect(
      dryRunSettingDifferences(without, { ...quiz, levelReachedFrom: 0 })
    ).toEqual([])
    expect(dryRunSettingDifferences(without, quiz)).toEqual([
      'levelReachedFrom',
    ])
  })

  it('counts an invalid form value as different, also from 0', () => {
    expect(
      dryRunSettingDifferences(
        { ...quiz, levelReachedFrom: null },
        { ...quiz, levelReachedFrom: 0 }
      )
    ).toEqual(['levelReachedFrom'])
  })
})
