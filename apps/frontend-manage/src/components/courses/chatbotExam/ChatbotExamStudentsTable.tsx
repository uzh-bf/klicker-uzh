import {
  ChatbotExamStudentState,
  type FChatbotExamStudentFragment,
} from '@klicker-uzh/graphql/dist/ops'
import {
  Badge,
  Button,
  ShadcnTable,
  ShadcnTableBody,
  ShadcnTableCell,
  ShadcnTableHead,
  ShadcnTableHeader,
  ShadcnTableRow,
} from '@uzh-bf/design-system'
import { useFormatter, useTranslations } from 'next-intl'
import { EXAM_TIME_ZONE } from '../../resources/chatbots/examScheduleTime'

const STATE_STYLES: Record<ChatbotExamStudentState, string> = {
  [ChatbotExamStudentState.NeedsHelp]:
    'bg-red-100 text-red-800 hover:bg-red-100',
  [ChatbotExamStudentState.NoAccess]:
    'bg-amber-100 text-amber-900 hover:bg-amber-100',
  [ChatbotExamStudentState.NotOpened]:
    'bg-amber-100 text-amber-900 hover:bg-amber-100',
  [ChatbotExamStudentState.Quiet]:
    'bg-amber-100 text-amber-900 hover:bg-amber-100',
  [ChatbotExamStudentState.Ready]:
    'bg-slate-100 text-slate-800 hover:bg-slate-100',
  [ChatbotExamStudentState.Writing]:
    'bg-green-100 text-green-800 hover:bg-green-100',
  [ChatbotExamStudentState.Finished]:
    'bg-slate-100 text-slate-800 hover:bg-slate-100',
}

function useStateHint() {
  const t = useTranslations()
  return ({ state, problem }: FChatbotExamStudentFragment) => {
    switch (state) {
      case ChatbotExamStudentState.NeedsHelp:
        return [
          problem ? t(`manage.chatbotExam.problems.${problem}`) : null,
          t('manage.chatbotExam.hints.NEEDS_HELP'),
        ]
          .filter(Boolean)
          .join(' ')
      case ChatbotExamStudentState.NoAccess:
      case ChatbotExamStudentState.NotOpened:
      case ChatbotExamStudentState.Quiet:
        return t(`manage.chatbotExam.hints.${state}`)
      default:
        return null
    }
  }
}

/** Every student with their state and times, in the order the server sorted. */
function ChatbotExamStudentsTable({
  students,
  onReset,
}: {
  students: FChatbotExamStudentFragment[]
  onReset: (student: FChatbotExamStudentFragment) => void
}) {
  const t = useTranslations()
  const formatter = useFormatter()
  const hintFor = useStateHint()
  const time = (value: string | null | undefined) =>
    value
      ? formatter.dateTime(new Date(value), {
          timeStyle: 'short',
          timeZone: EXAM_TIME_ZONE,
        })
      : '—'

  return (
    <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
      <ShadcnTable>
        <ShadcnTableHeader className="bg-slate-50">
          <ShadcnTableRow>
            {(
              [
                'columnStudent',
                'columnMatriculationNumber',
                'columnState',
                'columnQuestions',
                'columnStart',
                'columnLastQuestion',
                'columnEnd',
              ] as const
            ).map((column) => (
              <ShadcnTableHead key={column}>
                {t(`manage.chatbotExam.${column}`)}
              </ShadcnTableHead>
            ))}
            <ShadcnTableHead>
              <span className="sr-only">
                {t('manage.chatbotExam.columnActions')}
              </span>
            </ShadcnTableHead>
          </ShadcnTableRow>
        </ShadcnTableHeader>
        <ShadcnTableBody>
          {students.map((student) => {
            const hint = hintFor(student)
            return (
              <ShadcnTableRow
                key={student.key}
                data-cy={`chatbot-exam-student-${student.email}`}
                data-state={student.state}
              >
                <ShadcnTableCell className="font-medium">
                  {student.email}
                </ShadcnTableCell>
                <ShadcnTableCell>
                  {student.matriculationNumber ?? '—'}
                </ShadcnTableCell>
                <ShadcnTableCell>
                  <Badge className={STATE_STYLES[student.state]}>
                    {t(`manage.chatbotExam.states.${student.state}`)}
                  </Badge>
                  {hint ? (
                    <p className="mt-1 max-w-sm whitespace-normal text-xs text-slate-600">
                      {hint}
                    </p>
                  ) : null}
                </ShadcnTableCell>
                <ShadcnTableCell>{student.questionCount}</ShadcnTableCell>
                <ShadcnTableCell>{time(student.startedAt)}</ShadcnTableCell>
                <ShadcnTableCell>
                  {time(student.lastQuestionAt)}
                </ShadcnTableCell>
                <ShadcnTableCell>{time(student.endsAt)}</ShadcnTableCell>
                <ShadcnTableCell>
                  {student.participantId && student.questionCount > 0 ? (
                    <Button
                      onClick={() => onReset(student)}
                      className={{ root: 'h-8 px-2 text-sm' }}
                      data={{ cy: `chatbot-exam-reset-${student.email}` }}
                    >
                      {t('manage.chatbotExam.reset.open')}
                    </Button>
                  ) : null}
                </ShadcnTableCell>
              </ShadcnTableRow>
            )
          })}
        </ShadcnTableBody>
      </ShadcnTable>
    </div>
  )
}

export default ChatbotExamStudentsTable
