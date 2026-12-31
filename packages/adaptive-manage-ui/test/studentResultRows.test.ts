import { describe, expect, test } from 'vitest'
import { formatAdaptiveAbstractLevel } from '../src/components/evaluation/adaptive/formatAdaptiveAbstractLevel'
import {
  buildStudentResultRows,
  competenceColumnKey,
} from '../src/components/evaluation/adaptive/studentResultRows'

const labels = {
  status: (status: string) => `status:${status}`,
  timeRanOut: 'Completed (time ran out)',
  confidence: (confidence: string) => `confidence:${confidence}`,
  roughLevel: (level: string) => `${level} (rough)`,
  notDetermined: 'Not determined',
  abstractLevel: (entry: Parameters<typeof formatAdaptiveAbstractLevel>[0]) =>
    formatAdaptiveAbstractLevel(entry, {
      mastered: (level) => `${level} mastered`,
      notYetMastered: (level) => `${level} not yet`,
    }),
}

const student = (overrides: Record<string, unknown> = {}) => ({
  participantId: 'synthetic-participant',
  email: 'student@example.com',
  givenName: 'Synthetic',
  surname: 'Student',
  matriculationNumber: '00-000-000',
  status: 'COMPLETED',
  levelLabel: 'B1',
  confidence: 'HIGH',
  answeredQuestions: 12,
  durationSeconds: 90,
  completedAt: new Date(2026, 0, 2, 3, 4).toISOString(),
  competenceLevels: [
    { competenceId: 1, levelLabel: 'A2', roughLevelLabel: null },
    { competenceId: 2, levelLabel: null, roughLevelLabel: 'B2' },
  ],
  ...overrides,
})

const build = (students: unknown[]) =>
  buildStudentResultRows(
    {
      competences: [
        { id: 1, name: 'Reading' },
        { id: 2, name: 'Writing' },
        { id: 3, name: 'Listening' },
      ],
      students,
    } as unknown as Parameters<typeof buildStudentResultRows>[0],
    labels
  )

describe('adaptive student result rows', () => {
  test('shows each competence level and marks rough and missing ones', () => {
    expect(build([student()])[0]).toMatchObject({
      name: 'Student, Synthetic',
      status: 'status:COMPLETED',
      level: 'B1',
      confidence: 'confidence:HIGH',
      [competenceColumnKey(1)]: 'A2',
      [competenceColumnKey(2)]: 'B2 (rough)',
      [competenceColumnKey(3)]: 'Not determined',
      answeredQuestions: '12',
      completedAt: '2026-01-02 03:04',
    })
  })

  test('adds the abstract level to determined levels only', () => {
    const [row] = build([
      student({
        levelLabel: 'B1.2',
        abstractLevelLabel: 'B1',
        abstractMastered: true,
        competenceLevels: [
          {
            competenceId: 1,
            levelLabel: 'A2.3',
            roughLevelLabel: null,
            abstractLevelLabel: 'A2',
            abstractMastered: false,
          },
          {
            competenceId: 2,
            levelLabel: null,
            roughLevelLabel: 'B2.1',
            abstractLevelLabel: 'B2',
            abstractMastered: true,
          },
          {
            competenceId: 3,
            levelLabel: 'B1.3',
            roughLevelLabel: null,
            abstractLevelLabel: 'B1',
            abstractMastered: null,
          },
        ],
      }),
    ])
    expect(row).toMatchObject({
      level: 'B1.2 (B1 mastered)',
      [competenceColumnKey(1)]: 'A2.3 (A2 not yet)',
      [competenceColumnKey(2)]: 'B2.1 (rough)',
      [competenceColumnKey(3)]: 'B1.3 (B1)',
    })
  })

  test('tells when the time ran out', () => {
    expect(build([student({ timeRanOut: true })])[0]).toMatchObject({
      status: 'Completed (time ran out)',
      level: 'B1',
    })
  })

  test('shows no result before the attempt is completed', () => {
    const row = build([
      student({
        status: 'NOT_STARTED',
        givenName: null,
        surname: null,
        levelLabel: null,
        confidence: null,
        answeredQuestions: null,
        durationSeconds: null,
        completedAt: null,
        competenceLevels: [],
      }),
    ])[0]
    expect(row).toMatchObject({
      name: '',
      status: 'status:NOT_STARTED',
      level: '',
      confidence: '',
      [competenceColumnKey(1)]: '',
      answeredQuestions: '',
      duration: '',
      completedAt: '',
    })
  })
})
