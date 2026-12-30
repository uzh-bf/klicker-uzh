import { describe, expect, test } from 'vitest'
import {
  buildStudentResultRows,
  competenceColumnKey,
} from '../src/components/evaluation/adaptive/studentResultRows'

const labels = {
  status: (status: string) => `status:${status}`,
  timeRanOut: 'Completed (time ran out)',
  certainty: (certainty: string) => `certainty:${certainty}`,
  roughLevel: (level: string) => `${level} (rough)`,
  estimatedLevel: (level: string) => `${level} (estimate)`,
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
  certainty: 'HIGH',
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
      certainty: 'certainty:HIGH',
      [competenceColumnKey(1)]: 'A2',
      [competenceColumnKey(2)]: 'B2 (rough)',
      [competenceColumnKey(3)]: 'Not determined',
      answeredQuestions: '12',
      completedAt: '2026-01-02 03:04',
    })
  })

  test('shows an estimate that is not certain enough, like the student', () => {
    const row = build([
      student({
        levelLabel: null,
        estimatedLevelLabel: 'B1',
        certainty: 'LOW',
        competenceLevels: [{ competenceId: 1, estimatedLevelLabel: 'A2' }],
      }),
    ])[0]
    expect(row).toMatchObject({
      level: 'B1 (estimate)',
      certainty: 'certainty:LOW',
      [competenceColumnKey(1)]: 'A2 (estimate)',
    })
    expect(
      build([student({ levelLabel: null, certainty: null })])[0]
    ).toMatchObject({ level: 'Not determined', certainty: '-' })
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
        certainty: null,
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
      certainty: '',
      [competenceColumnKey(1)]: '',
      answeredQuestions: '',
      duration: '',
      completedAt: '',
    })
  })
})
