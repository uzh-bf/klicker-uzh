import type { EventEmitter } from 'node:events'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import {
  findAdaptiveLevelGroupIssue,
  getAdaptiveLevelColorSpecs,
  resolveAdaptiveLevelGroups,
  suggestAdaptiveLevelGroupLabels,
} from '@klicker-uzh/adaptive-contract'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from '@klicker-uzh/adaptive-test-host/helpers'
import type { ContextWithUser } from '@klicker-uzh/graphql/adaptive-context-types'
import { ElementType, type PrismaClient } from '@klicker-uzh/prisma/client'
import { describe, expect, it } from 'vitest'
import { serializeLevelBands } from '../src/services/adaptivePracticeQuizLegacyLevelScale.js'
import { prepareTreeInput } from '../src/services/competenceTreeInput.js'
import {
  type CompetenceTreeInput,
  createCompetenceTree,
  duplicateCompetenceTree,
  replaceCompetenceTree,
  updateCompetenceTreeMetadata,
} from '../src/services/competenceTreeManagement.js'

const LABELS = ['A2.1', 'A2.2', 'B1.1', 'B1.2', 'B1.3']

function treeInput(
  elementId: number,
  groups: Array<string | null | undefined> = []
): CompetenceTreeInput {
  return {
    name: 'grouped-tree',
    displayName: 'Grouped tree',
    levels: LABELS.map((label, order) => ({
      key: `level-${order}`,
      label,
      order,
      groupLabel: groups[order],
    })),
    nodes: [
      { key: 'reading', kind: 'COMPETENCE', name: 'Reading', order: 0 },
      {
        key: 'scanning',
        parentKey: 'reading',
        kind: 'SUBCOMPETENCE',
        name: 'Scanning',
        order: 0,
      },
    ],
    coverages: LABELS.map((_, order) => ({
      leafKey: 'scanning',
      levelKey: `level-${order}`,
      targetItemCount: 1,
      enabled: true,
    })),
    assignments: [
      {
        elementId,
        leafKey: 'scanning',
        levelKey: 'level-0',
        enabled: true,
        enablePercentInput: false,
      },
    ],
  }
}

describe('abstract level helpers', () => {
  const level = (order: number, groupLabel?: string | null) => ({
    id: order + 10,
    label: LABELS[order]!,
    order,
    groupLabel,
  })

  it('resolves contiguous groups in level order and ignores blanks', () => {
    expect(
      resolveAdaptiveLevelGroups([
        level(4, 'B1'),
        level(0, ' A2 '),
        level(2, 'B1'),
        level(1, 'A2'),
        level(3, 'B1'),
      ])
    ).toEqual([
      { label: 'A2', levelIds: [10, 11] },
      { label: 'B1', levelIds: [12, 13, 14] },
    ])
    expect(resolveAdaptiveLevelGroups([level(0, ' '), level(1)])).toBeNull()
  })

  it('rejects an abstract level split by another one or by ungrouped levels', () => {
    expect(
      findAdaptiveLevelGroupIssue([level(0, 'A'), level(1, 'B'), level(2, 'A')])
    ).toBe('GROUP_NOT_CONTIGUOUS')
    expect(
      findAdaptiveLevelGroupIssue([level(0, 'A'), level(1), level(2, 'A')])
    ).toBe('GROUP_NOT_CONTIGUOUS')
    expect(
      findAdaptiveLevelGroupIssue([level(0), level(1, 'A'), level(2, 'A')])
    ).toBeNull()
    expect(findAdaptiveLevelGroupIssue([level(0, 'x'.repeat(101))])).toBe(
      'GROUP_LABEL_TOO_LONG'
    )
  })

  it('suggests abstract levels from main-level prefixes only', () => {
    expect(suggestAdaptiveLevelGroupLabels(LABELS)).toEqual([
      'A2',
      'A2',
      'B1',
      'B1',
      'B1',
    ])
    expect(suggestAdaptiveLevelGroupLabels(['Low', 'High'])).toEqual([
      null,
      null,
    ])
  })

  it('lets explicit abstract levels replace the label-prefix grouping', () => {
    const specs = getAdaptiveLevelColorSpecs(
      ['Low', 'Mid', 'High', 'Top'],
      ['Basic', 'Basic', null, 'Expert']
    )
    expect(specs.map(({ group }) => group)).toEqual([
      'Basic',
      'Basic',
      null,
      'Expert',
    ])
    expect(specs.map(({ groupEnd }) => groupEnd)).toEqual([
      false,
      true,
      true,
      false,
    ])
  })

  it('labels result bands with their frozen abstract level', () => {
    const levels = LABELS.map((label, order) => ({
      id: order + 10,
      label,
      order,
    }))
    const bands = serializeLevelBands(
      levels,
      {
        totalQuestionCap: 10,
        perLeafQuestionCap: null,
        minQuestionsPerLeaf: 1,
        classificationZ: 1.28,
        topInformationRatio: 0.8,
        levelMappingRule: 'NEAREST',
        thetaRange: { min: -3, max: 3 },
      },
      new Map(),
      [{ label: 'B1', levelIds: [12, 13, 14] }]
    )
    expect(bands.map(({ groupLabel }) => groupLabel)).toEqual([
      null,
      null,
      'B1',
      'B1',
      'B1',
    ])
  })

  it('normalizes and validates abstract levels in tree input', () => {
    const prepared = prepareTreeInput(treeInput(1, [' A2 ', 'A2', '', 'B1']))
    expect(prepared.levels.map(({ groupLabel }) => groupLabel)).toEqual([
      'A2',
      'A2',
      null,
      'B1',
      null,
    ])
    expect(() => prepareTreeInput(treeInput(1, ['A2', 'B1', 'A2']))).toThrow(
      expect.objectContaining({
        extensions: { code: 'COMPETENCE_TREE_LEVEL_GROUPS_INVALID' },
      })
    )
  })
})

describe('competence tree abstract level persistence', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let ownerCtx: ContextWithUser

  beforeAll(async () => {
    const initialized = await initializePrisma()
    prisma = initialized.prisma
    hatchet = initialized.hatchet
    emitter = initialized.emitter
  })

  beforeEach(async () => {
    await testCleanup(prisma)
    const initialized = await testInitialization(prisma, hatchet, emitter)
    ownerCtx = initialized.userOneCtx
  })

  afterEach(async () => await testCleanup(prisma))

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
  })

  async function createElement(ctx: ContextWithUser) {
    return await prisma.element.create({
      data: {
        type: ElementType.SC,
        name: 'Grouped SC',
        content: 'Question',
        options: {
          choices: [
            { ix: 0, value: 'A', correct: true },
            { ix: 1, value: 'B', correct: false },
          ],
        },
        ownerId: ctx.user.sub,
      },
    })
  }

  it('saves, replaces and duplicates abstract levels with the tree', async () => {
    const element = await createElement(ownerCtx)
    const tree = await createCompetenceTree(
      { input: treeInput(element.id, ['A2', 'A2', 'B1', 'B1', 'B1']) },
      ownerCtx
    )
    expect(tree.levels.map(({ groupLabel }) => groupLabel)).toEqual([
      'A2',
      'A2',
      'B1',
      'B1',
      'B1',
    ])

    const replaced = await replaceCompetenceTree(
      { id: tree.id, input: treeInput(element.id, [null, null, 'B1', 'B1']) },
      ownerCtx
    )
    expect(replaced.levels.map(({ groupLabel }) => groupLabel)).toEqual([
      null,
      null,
      'B1',
      'B1',
      null,
    ])

    const copy = await duplicateCompetenceTree(
      { id: tree.id, input: null },
      ownerCtx
    )
    expect(copy.levels.map(({ groupLabel }) => groupLabel)).toEqual([
      null,
      null,
      'B1',
      'B1',
      null,
    ])
  })

  it('edits abstract levels of a structurally locked tree', async () => {
    const element = await createElement(ownerCtx)
    const tree = await createCompetenceTree(
      { input: treeInput(element.id) },
      ownerCtx
    )
    const course = await seedCourse({}, ownerCtx)
    const quiz = await prisma.practiceQuiz.create({
      data: {
        name: 'adaptive-practice',
        displayName: 'Adaptive practice',
        ownerId: ownerCtx.user.sub,
        courseId: course.id,
      },
    })
    await prisma.practiceQuizAdaptiveConfig.create({
      data: { practiceQuizId: quiz.id, competenceTreeId: tree.id },
    })
    const metadata = (
      levelGroups: Array<{ levelId: number; groupLabel: string | null }>
    ) => ({
      id: tree.id,
      input: { name: tree.name, displayName: tree.displayName, levelGroups },
    })
    const all = (groups: Array<string | null>) =>
      tree.levels.map((level, index) => ({
        levelId: level.id,
        groupLabel: groups[index] ?? null,
      }))

    const updated = await updateCompetenceTreeMetadata(
      metadata(all(['A2', 'A2', 'B1', 'B1', 'B1'])),
      ownerCtx
    )
    expect(updated.isStructurallyLocked).toBe(true)
    expect(updated.levels.map(({ groupLabel }) => groupLabel)).toEqual([
      'A2',
      'A2',
      'B1',
      'B1',
      'B1',
    ])

    // An omitted list keeps the stored grouping.
    const kept = await updateCompetenceTreeMetadata(
      { id: tree.id, input: { name: 'renamed', displayName: 'Renamed' } },
      ownerCtx
    )
    expect(kept.levels.map(({ groupLabel }) => groupLabel)).toEqual([
      'A2',
      'A2',
      'B1',
      'B1',
      'B1',
    ])

    for (const levelGroups of [
      all(['A2', 'B1', 'A2']),
      all(['A2', 'A2']).slice(0, 2),
    ]) {
      await expect(
        updateCompetenceTreeMetadata(metadata(levelGroups), ownerCtx)
      ).rejects.toMatchObject({
        extensions: { code: 'COMPETENCE_TREE_LEVEL_GROUPS_INVALID' },
      })
    }
  })
})
