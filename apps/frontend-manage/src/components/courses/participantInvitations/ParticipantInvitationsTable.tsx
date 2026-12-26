import { useMutation } from '@apollo/client'
import { faTrashCan } from '@fortawesome/free-regular-svg-icons'
import {
  AssessmentParticipantInvitationStatus,
  DeletePendingAssessmentParticipantInvitationDocument,
  GetAssessmentParticipantInvitationsDocument,
  type GetAssessmentParticipantInvitationsQuery,
  type GetAssessmentParticipantInvitationsQueryVariables,
  MSetAssessmentParticipantInvitationExtraTimeDocument,
  MSetAssessmentParticipantInvitationTestAccountDocument,
} from '@klicker-uzh/graphql/dist/ops'
import {
  Badge,
  Button,
  Modal,
  ShadcnTable,
  ShadcnTableBody,
  ShadcnTableCell,
  ShadcnTableHead,
  ShadcnTableHeader,
  ShadcnTableRow,
  toast,
} from '@uzh-bf/design-system'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import { MAX_EXTRA_TIME_MINUTES, parseExtraTimeInput } from './extraTime'

type Invitation = NonNullable<
  GetAssessmentParticipantInvitationsQuery['assessmentParticipantInvitations']
>['invitations'][number]

/**
 * Inline editor for a student's extra exam time in minutes. An empty value
 * clears the extra time; the change is saved when the field loses focus.
 */
function ExtraTimeCell({
  courseId,
  invitation,
}: {
  courseId: string
  invitation: Invitation
}) {
  const t = useTranslations()
  const saved =
    invitation.extraTimeMinutes === null ||
    invitation.extraTimeMinutes === undefined
      ? ''
      : String(invitation.extraTimeMinutes)
  const [value, setValue] = useState(saved)
  const [setExtraTime, { loading }] = useMutation(
    MSetAssessmentParticipantInvitationExtraTimeDocument
  )

  async function commit() {
    if (value.trim() === saved) return
    const parsed = parseExtraTimeInput(value)
    if (!parsed.ok) {
      toast({
        type: 'error',
        message: t('manage.assessment.invitationExtraTimeInvalid', {
          max: MAX_EXTRA_TIME_MINUTES,
        }),
      })
      setValue(saved)
      return
    }
    const minutes = parsed.minutes

    try {
      await setExtraTime({
        variables: {
          courseId,
          invitationId: invitation.id,
          extraTimeMinutes: minutes,
        },
      })
      if (minutes === null) setValue('')
    } catch (error) {
      console.error(error)
      toast({
        type: 'error',
        message: t('manage.assessment.invitationExtraTimeFailed'),
      })
      setValue(saved)
    }
  }

  return (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      max={MAX_EXTRA_TIME_MINUTES}
      step={1}
      value={value}
      disabled={loading}
      placeholder="0"
      aria-label={t('manage.assessment.invitationExtraTimeLabel', {
        email: invitation.email,
      })}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      className="h-9 w-20 rounded-md border border-slate-300 px-2 text-sm"
      data-cy={`assessment-invitation-extra-time-${invitation.id}`}
    />
  )
}

/** Marks staff who try out the exam, so the exam page leaves them out. */
function TestAccountCell({
  courseId,
  invitation,
}: {
  courseId: string
  invitation: Invitation
}) {
  const t = useTranslations()
  const [setTestAccount, { loading }] = useMutation(
    MSetAssessmentParticipantInvitationTestAccountDocument
  )

  async function save(isTestAccount: boolean) {
    try {
      const result = await setTestAccount({
        variables: { courseId, invitationId: invitation.id, isTestAccount },
      })
      if (!result.data?.setAssessmentParticipantInvitationTestAccount) {
        throw new Error('Test account update returned no result')
      }
    } catch (error) {
      console.error(error)
      toast({
        type: 'error',
        message: t('manage.assessment.invitationTestAccountFailed'),
      })
    }
  }

  return (
    <input
      type="checkbox"
      checked={invitation.isTestAccount}
      disabled={loading}
      onChange={(event) => void save(event.target.checked)}
      aria-label={t('manage.assessment.invitationTestAccountLabel', {
        email: invitation.email,
      })}
      className="h-5 w-5"
      data-cy={`assessment-invitation-test-account-${invitation.id}`}
    />
  )
}

function ParticipantInvitationsTable({
  courseId,
  invitations,
  queryVariables,
  onInvitationDeleted,
}: {
  courseId: string
  invitations: Invitation[]
  queryVariables: GetAssessmentParticipantInvitationsQueryVariables
  onInvitationDeleted: () => void
}) {
  const t = useTranslations()
  const formatter = useFormatter()
  const [selectedInvitation, setSelectedInvitation] = useState<Invitation>()
  const [deleteInvitation, { loading: deleting }] = useMutation(
    DeletePendingAssessmentParticipantInvitationDocument,
    {
      refetchQueries: [
        {
          query: GetAssessmentParticipantInvitationsDocument,
          variables: queryVariables,
        },
      ],
      awaitRefetchQueries: true,
    }
  )

  async function handleDelete() {
    if (!selectedInvitation) return

    try {
      const result = await deleteInvitation({
        variables: {
          courseId,
          invitationId: selectedInvitation.id,
        },
      })
      if (!result.data?.deletePendingAssessmentParticipantInvitation) {
        throw new Error('Invitation deletion returned no result')
      }

      toast({
        type: 'success',
        message: t('manage.assessment.invitationDeleteSuccess'),
      })
      setSelectedInvitation(undefined)
      onInvitationDeleted()
    } catch (error) {
      console.error(error)
      toast({
        type: 'error',
        message: t('manage.assessment.invitationDeleteFailed'),
      })
    }
  }

  return (
    <>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
        <ShadcnTable>
          <ShadcnTableHeader className="bg-slate-50">
            <ShadcnTableRow>
              <ShadcnTableHead>
                {t('manage.assessment.invitationEmail')}
              </ShadcnTableHead>
              <ShadcnTableHead>
                {t('manage.assessment.invitationMatriculationNumber')}
              </ShadcnTableHead>
              <ShadcnTableHead>
                {t('manage.assessment.invitationStatus')}
              </ShadcnTableHead>
              <ShadcnTableHead>
                {t('manage.assessment.invitationInvitedAt')}
              </ShadcnTableHead>
              <ShadcnTableHead>
                {t('manage.assessment.invitationExtraTime')}
              </ShadcnTableHead>
              <ShadcnTableHead>
                {t('manage.assessment.invitationTestAccount')}
              </ShadcnTableHead>
              <ShadcnTableHead className="w-20 text-right">
                <span className="sr-only">
                  {t('manage.assessment.invitationActions')}
                </span>
              </ShadcnTableHead>
            </ShadcnTableRow>
          </ShadcnTableHeader>
          <ShadcnTableBody>
            {invitations.length > 0 ? (
              invitations.map((invitation) => (
                <ShadcnTableRow
                  key={invitation.id}
                  data-cy={`assessment-invitation-${invitation.id}`}
                >
                  <ShadcnTableCell className="font-medium">
                    {invitation.email}
                  </ShadcnTableCell>
                  <ShadcnTableCell>
                    {invitation.matriculationNumber ?? '—'}
                  </ShadcnTableCell>
                  <ShadcnTableCell>
                    <Badge
                      className={
                        invitation.status ===
                        AssessmentParticipantInvitationStatus.Accepted
                          ? 'bg-green-100 text-green-800 hover:bg-green-100'
                          : 'bg-amber-100 text-amber-900 hover:bg-amber-100'
                      }
                    >
                      {invitation.status ===
                      AssessmentParticipantInvitationStatus.Accepted
                        ? t('manage.assessment.invitationStatusAccepted')
                        : t('manage.assessment.invitationStatusPending')}
                    </Badge>
                  </ShadcnTableCell>
                  <ShadcnTableCell>
                    {formatter.dateTime(new Date(invitation.invitedAt), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </ShadcnTableCell>
                  <ShadcnTableCell>
                    {/* remounts when an import changes the stored value */}
                    <ExtraTimeCell
                      key={invitation.extraTimeMinutes ?? 'none'}
                      courseId={courseId}
                      invitation={invitation}
                    />
                  </ShadcnTableCell>
                  <ShadcnTableCell>
                    <TestAccountCell
                      courseId={courseId}
                      invitation={invitation}
                    />
                  </ShadcnTableCell>
                  <ShadcnTableCell className="text-right">
                    {invitation.status ===
                    AssessmentParticipantInvitationStatus.Pending ? (
                      <Button
                        basic
                        aria-label={t(
                          'manage.assessment.invitationDeleteLabel',
                          { email: invitation.email }
                        )}
                        onClick={() => setSelectedInvitation(invitation)}
                        className={{
                          root: 'h-11 w-11 border-red-200 p-0 text-red-700 hover:bg-red-50 hover:text-red-700',
                        }}
                        data={{
                          cy: `assessment-invitation-delete-${invitation.id}`,
                        }}
                      >
                        <Button.Icon withoutLabel icon={faTrashCan} />
                      </Button>
                    ) : null}
                  </ShadcnTableCell>
                </ShadcnTableRow>
              ))
            ) : (
              <ShadcnTableRow>
                <ShadcnTableCell
                  colSpan={7}
                  className="h-28 text-center text-slate-600"
                  data-cy="assessment-invitations-empty"
                >
                  {t('manage.assessment.invitationEmpty')}
                </ShadcnTableCell>
              </ShadcnTableRow>
            )}
          </ShadcnTableBody>
        </ShadcnTable>
      </div>

      {selectedInvitation ? (
        <Modal
          open
          hideCloseButton
          onClose={() => setSelectedInvitation(undefined)}
          title={t('manage.assessment.invitationDeleteTitle')}
          secondaryLabel={t('shared.generic.cancel')}
          onSecondaryAction={() => setSelectedInvitation(undefined)}
          primaryLabel={t('shared.generic.delete')}
          primaryButtonStyle="destructive"
          primaryLoading={deleting}
          onPrimaryAction={handleDelete}
          dataPrimaryAction={{ cy: 'assessment-invitation-confirm-delete' }}
          dataSecondaryAction={{ cy: 'assessment-invitation-cancel-delete' }}
          className={{ content: 'max-w-lg' }}
        >
          <p className="mt-2 text-sm">
            {t('manage.assessment.invitationDeleteDescription', {
              email: selectedInvitation.email,
            })}
          </p>
        </Modal>
      ) : null}
    </>
  )
}

export default ParticipantInvitationsTable
