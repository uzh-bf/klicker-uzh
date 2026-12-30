import type { QAdaptivePracticeQuizAssessmentResultsWithIdentityQuery } from '@klicker-uzh/graphql/dist/ops'
import { formatDuration } from './formatDuration'

type StudentResults = NonNullable<
  QAdaptivePracticeQuizAssessmentResultsWithIdentityQuery['adaptivePracticeQuizAssessmentResults']
>
type StudentResult = StudentResults['students'][number]

export type StudentResultLabels = {
  status: (status: StudentResult['status']) => string
  timeRanOut: string
  confidence: (confidence: string) => string
  roughLevel: (level: string) => string
  notDetermined: string
}

/**
 * One flat row of display text per student. The table and its CSV export both
 * read these values, so the file always matches what is on screen.
 */
export type StudentResultRow = Record<string, string>

export const competenceColumnKey = (competenceId: number) =>
  `competence_${competenceId}`

export function buildStudentResultRows(
  { competences, students }: Pick<StudentResults, 'competences' | 'students'>,
  labels: StudentResultLabels
): StudentResultRow[] {
  return students.map((student) => {
    const completed = Boolean(student.completedAt)
    const level = (label?: string | null, rough?: string | null) =>
      !completed
        ? ''
        : (label ?? (rough ? labels.roughLevel(rough) : labels.notDetermined))
    const levels = new Map(
      student.competenceLevels.map((entry) => [entry.competenceId, entry])
    )
    return {
      participantId: student.participantId,
      attemptId: student.attemptId ?? '',
      publicationId: student.publicationId ?? '',
      rawStatus: student.status,
      rawConfidence: student.confidence ?? '',
      completedAtUtc: student.completedAt
        ? new Date(student.completedAt).toISOString()
        : '',
      durationSeconds: student.durationSeconds?.toString() ?? '',
      rawTimeRanOut: student.timeRanOut ? 'true' : 'false',
      ...Object.fromEntries(
        competences.flatMap(({ id }) => {
          const entry = levels.get(id)
          return [
            [`${competenceColumnKey(id)}_classified`, entry?.levelLabel ?? ''],
            [`${competenceColumnKey(id)}_rough`, entry?.roughLevelLabel ?? ''],
          ]
        })
      ),
      name: [student.surname, student.givenName].filter(Boolean).join(', '),
      surname: student.surname ?? '',
      givenName: student.givenName ?? '',
      email: student.email ?? '',
      matriculationNumber: student.matriculationNumber ?? '',
      status: student.timeRanOut
        ? labels.timeRanOut
        : labels.status(student.status),
      level: level(student.levelLabel),
      confidence:
        completed && student.confidence
          ? labels.confidence(student.confidence)
          : '',
      ...Object.fromEntries(
        competences.map(({ id }) => {
          const entry = levels.get(id)
          return [
            competenceColumnKey(id),
            level(entry?.levelLabel, entry?.roughLevelLabel),
          ]
        })
      ),
      answeredQuestions: student.answeredQuestions?.toString() ?? '',
      duration:
        typeof student.durationSeconds === 'number'
          ? formatDuration(student.durationSeconds)
          : '',
      completedAt: student.completedAt
        ? formatSortableDate(new Date(student.completedAt))
        : '',
    }
  })
}

/** Local time as YYYY-MM-DD HH:mm: sorts as text and opens in any locale. */
function formatSortableDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** CSV quoting preserves delimiters, not spreadsheet formula safety. Escape only the exported value. */
export function escapeSpreadsheetCell(value: string) {
  return /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value
}

export function buildSafeAssessmentCsvRows(rows: StudentResultRow[]) {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        escapeSpreadsheetCell(value),
      ])
    )
  )
}
