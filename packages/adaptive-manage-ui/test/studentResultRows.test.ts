import { describe, expect, test } from 'vitest'
import {
  buildSafeAssessmentCsvRows,
  buildStudentResultRows,
  competenceColumnKey,
} from '../src/components/evaluation/adaptive/studentResultRows'

const labels = {
  status: (status: string) => `status:${status}`,
  timeRanOut: 'Completed (time ran out)',
  confidence: (confidence: string) => `confidence:${confidence}`,
  roughLevel: (level: string) => `${level} (rough)`,
  notDetermined: 'Not determined',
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
  test('CSV retains raw status and stable IDs, and neutralizes spreadsheet formula values', () => {
    const [row] = build([
      student({
        surname: '=1+1',
        attemptId: 'attempt-1',
        publicationId: 'publication-1',
      }),
    ])
    expect(row.surname).toBe('=1+1')
    expect(buildSafeAssessmentCsvRows([row])[0]).toMatchObject({
      surname: "'=1+1",
      rawStatus: 'COMPLETED',
      rawConfidence: 'HIGH',
      attemptId: 'attempt-1',
      publicationId: 'publication-1',
      completedAtUtc: new Date(2026, 0, 2, 3, 4).toISOString(),
      competence_1_classified: 'A2',
      competence_2_rough: 'B2',
    })
  })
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
