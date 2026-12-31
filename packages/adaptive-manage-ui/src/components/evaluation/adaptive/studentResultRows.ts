import type { QAdaptivePracticeQuizAssessmentResultsQuery } from '@klicker-uzh/graphql/dist/ops'
import { formatDuration } from './formatDuration'

type StudentResults = NonNullable<
  QAdaptivePracticeQuizAssessmentResultsQuery['adaptivePracticeQuizAssessmentResults']
>
type StudentResult = StudentResults['students'][number]

export type StudentResultLabels = {
  status: (status: StudentResult['status']) => string
  timeRanOut: string
  confidence: (confidence: string) => string
  roughLevel: (level: string) => string
  notDetermined: string
  abstractLevel: (entry: {
    abstractLevelLabel?: string | null
    abstractMastered?: boolean | null
  }) => string | null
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
    const level = (
      entry?: Partial<StudentResult['competenceLevels'][number]>
    ) => {
      if (!completed) return ''
      if (entry?.levelLabel) {
        const abstractLevel = labels.abstractLevel(entry)
        return abstractLevel
          ? `${entry.levelLabel} (${abstractLevel})`
          : entry.levelLabel
      }
      return entry?.roughLevelLabel
        ? labels.roughLevel(entry.roughLevelLabel)
        : labels.notDetermined
    }
    const levels = new Map(
      student.competenceLevels.map((entry) => [entry.competenceId, entry])
    )
    return {
      participantId: student.participantId,
      name: [student.surname, student.givenName].filter(Boolean).join(', '),
      surname: student.surname ?? '',
      givenName: student.givenName ?? '',
      email: student.email ?? '',
      matriculationNumber: student.matriculationNumber ?? '',
      status: student.timeRanOut
        ? labels.timeRanOut
        : labels.status(student.status),
      level: level({
        levelLabel: student.levelLabel,
        abstractLevelLabel: student.abstractLevelLabel,
        abstractMastered: student.abstractMastered,
      }),
      confidence:
        completed && student.confidence
          ? labels.confidence(student.confidence)
          : '',
      ...Object.fromEntries(
        competences.map(({ id }) => {
          return [competenceColumnKey(id), level(levels.get(id))]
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
