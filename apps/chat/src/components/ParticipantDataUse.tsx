'use client'

import DynamicMarkdown from '@klicker-uzh/shared-components/src/evaluation/DynamicMarkdown'
import ParticipantDataDisclosure from '@klicker-uzh/shared-components/src/participant/ParticipantDataDisclosure'
import ParticipantDataUseChoices from '@klicker-uzh/shared-components/src/participant/ParticipantDataUseChoices'
import TutorPersonalizationChoice from '@klicker-uzh/shared-components/src/participant/TutorPersonalizationChoice'
import {
  PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
  TUTOR_PERSONALIZATION_DISCLOSURE_VERSION,
} from '@klicker-uzh/util/participant-account-data-use'
import {
  Button,
  Checkbox,
  H1,
  H3,
  Modal,
  UserNotification,
} from '@uzh-bf/design-system'
import { Settings2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { authedFetch } from '@/src/lib/client/authedFetch'
import type { ChatDataUseState } from '@/src/lib/dataUse'

const choicesDataCy = {
  researchYes: 'chat-data-use-research-true',
  researchNo: 'chat-data-use-research-false',
  researchToggle: 'chat-data-use-research-toggle',
  learningAnalyticsYes: 'chat-data-use-analytics-true',
  learningAnalyticsNo: 'chat-data-use-analytics-false',
  learningAnalyticsToggle: 'chat-data-use-analytics-toggle',
  learningAnalyticsPrivacy: 'chat-data-use-privacy-policy',
}

const personalizationDataCy = {
  toggle: 'chat-data-use-personalization-toggle',
  yes: 'chat-data-use-personalization-true',
  no: 'chat-data-use-personalization-false',
}

interface DataUseResponse {
  state: ChatDataUseState
}

function dataUseEndpoint(chatbotId: string) {
  return `/api/chatbots/${chatbotId}/data-use`
}

/**
 * Reload the persisted state through the same route the completion writes to.
 * A stale revision can only be answered with the current revision and the
 * choices that belong to it, so the caller decides what to do with a failure.
 */
async function fetchDataUseState(
  chatbotId: string
): Promise<ChatDataUseState | null> {
  try {
    const response = await authedFetch(dataUseEndpoint(chatbotId))
    if (!response.ok) return null
    const data = (await response.json()) as DataUseResponse
    return data.state ?? null
  } catch {
    return null
  }
}

interface ParticipantDataUseGateProps {
  chatbotId: string
  isGuest: boolean
  assessment: boolean
  pwaUrl: string
  state: ChatDataUseState
}

/**
 * Blocking onboarding step for a participant account that has not completed the
 * current data-use disclosure. Chat answers on the participant's behalf and
 * stores the exchange on the account, so the acknowledgement and both purpose
 * choices have to exist before the first turn. Guest chat uses a persisted
 * account without requiring contact details, so the same step explains the
 * guest account and its stored messages instead of skipping it.
 */
export function ParticipantDataUseGate({
  chatbotId,
  isGuest,
  assessment,
  pwaUrl,
  state,
}: ParticipantDataUseGateProps) {
  const t = useTranslations()
  const router = useRouter()
  const [currentState, setCurrentState] = useState(state)
  const [researchConsent, setResearchConsent] = useState<boolean | undefined>(
    currentState.researchChoiceRecorded ? currentState.researchConsent : true
  )
  const [learningAnalyticsConsent, setLearningAnalyticsConsent] = useState<
    boolean | undefined
  >(
    currentState.learningAnalyticsChoiceRecorded
      ? currentState.learningAnalyticsConsent
      : undefined
  )
  const [acknowledged, setAcknowledged] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [conflict, setConflict] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!acknowledged || learningAnalyticsConsent === undefined || saving) {
      return
    }

    setSaving(true)
    setFailed(false)
    setConflict(false)
    try {
      const response = await authedFetch(dataUseEndpoint(chatbotId), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          expectedRevision: currentState.dataUseRevision,
          disclosureVersion: PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
          researchConsent,
          learningAnalyticsConsent,
          acknowledged: true,
        }),
      })

      if (!response.ok) {
        const isConflict = response.status === 409
        // A conflicting revision means another session recorded a decision
        // first, so the local choices are dropped and the acknowledgement is
        // cleared: a repeat attempt must never pair old intent with the newer
        // revision the server reports.
        setAcknowledged(false)
        if (isConflict) {
          const reloaded = await fetchDataUseState(chatbotId)
          if (reloaded) {
            setCurrentState(reloaded)
            setResearchConsent(
              reloaded.researchChoiceRecorded ? reloaded.researchConsent : true
            )
            setLearningAnalyticsConsent(
              reloaded.learningAnalyticsChoiceRecorded
                ? reloaded.learningAnalyticsConsent
                : undefined
            )
            // Keep the gate mounted even when the other session completed it.
            // Refreshing now would open chat before the participant sees the change.
            setConflict(true)
            setFailed(false)
            return
          } else {
            // The stored revision is still unknown, so report the stale page
            // instead of a system error. A retry with the old revision is
            // rejected by the server and reloads the persisted state again.
            setConflict(true)
            setFailed(true)
          }
        } else {
          setConflict(false)
          setFailed(true)
        }
        router.refresh()
        return
      }

      router.refresh()
    } catch {
      setFailed(true)
      setAcknowledged(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-2xl space-y-4 p-4 md:p-6"
    >
      <H1>
        {t(
          assessment
            ? 'pwa.createAccount.signup.assessmentTitle'
            : isGuest
              ? 'chat.dataUse.guestTitle'
              : 'chat.dataUse.accountTitle'
        )}
      </H1>
      <DynamicMarkdown
        withProse
        withLinkButtons={false}
        content={t(
          isGuest ? 'chat.dataUse.guestIntro' : 'chat.dataUse.accountIntro'
        )}
      />
      {assessment && <ParticipantDataDisclosure isAssessment />}
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2 rounded md:bg-slate-50 md:p-4">
          <H3 className={{ root: 'mb-0 border-b' }}>
            {t('pwa.createAccount.signup.dataUseTitle')}
          </H3>
          {conflict && !failed && (
            <UserNotification
              type="warning"
              data={{ cy: 'chat-data-use-changed-elsewhere' }}
            >
              {t('chat.dataUse.settingsChangedElsewhere')}
            </UserNotification>
          )}
          <ParticipantDataUseChoices
            isAssessment={assessment}
            disabled={saving}
            researchConsent={researchConsent}
            learningAnalyticsConsent={learningAnalyticsConsent}
            onResearchConsentChange={setResearchConsent}
            onLearningAnalyticsConsentChange={setLearningAnalyticsConsent}
            dataCy={choicesDataCy}
          />
        </div>
        {failed && (
          <UserNotification type="error">
            {t(
              conflict
                ? 'pwa.profile.dataUseConflict'
                : 'shared.generic.systemError'
            )}
          </UserNotification>
        )}
        <div className="flex flex-col items-start justify-between gap-2 rounded bg-slate-100 p-4 md:flex-row md:items-center md:gap-4">
          <Checkbox
            id="chat-data-use-acknowledgement"
            checked={acknowledged}
            onCheck={() => setAcknowledged(!acknowledged)}
            data={{ cy: 'chat-data-use-acknowledged' }}
            label={
              <label htmlFor="chat-data-use-acknowledgement">
                <DynamicMarkdown
                  withProse
                  withLinkButtons={false}
                  content={t(
                    assessment
                      ? 'pwa.createAccount.signup.assessmentAcknowledgement'
                      : isGuest
                        ? 'chat.dataUse.guestAcknowledgement'
                        : 'pwa.createAccount.signup.acknowledgement'
                  )}
                />
              </label>
            }
          />
          <div className="flex w-full flex-none flex-col gap-2 md:w-max md:flex-row">
            <Button
              type="button"
              disabled={saving}
              onClick={() => window.location.assign(pwaUrl)}
              data={{ cy: 'chat-data-use-cancel' }}
            >
              {t('shared.generic.cancel')}
            </Button>
            <Button
              primary
              type="submit"
              loading={saving}
              disabled={
                !acknowledged ||
                learningAnalyticsConsent === undefined ||
                saving
              }
              data={{ cy: 'chat-data-use-submit' }}
            >
              {t(
                isGuest ? 'chat.dataUse.guestStart' : 'shared.generic.continue'
              )}
            </Button>
          </div>
        </div>
      </form>
    </main>
  )
}

interface ParticipantDataUseSettingsProps {
  chatbotId: string
  assessment?: boolean
  compact?: boolean
}

/**
 * Later changes to the recorded purpose choices. Available to registered
 * participants and to persisted guest accounts, which have the same choices and
 * the same storage.
 */
export function ParticipantDataUseSettings({
  chatbotId,
  assessment = false,
  compact = false,
}: ParticipantDataUseSettingsProps) {
  const t = useTranslations()
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<ChatDataUseState | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [conflict, setConflict] = useState(false)
  // Set when a change was not saved because another window changed the
  // choices first; the dialog then shows the saved choices instead.
  const [changedElsewhere, setChangedElsewhere] = useState(false)
  // The dialog is rendered into the document body. Inside the sidebar it would
  // share the sidebar's stacking context and sit behind the message composer.
  const [portalReady, setPortalReady] = useState(false)
  useEffect(() => setPortalReady(true), [])

  useEffect(() => {
    if (!open) return

    let active = true
    setLoading(true)
    setFailed(false)
    authedFetch(dataUseEndpoint(chatbotId))
      .then(async (response) => {
        if (!active) return
        if (!response.ok) {
          setFailed(true)
          return
        }
        const data = (await response.json()) as DataUseResponse
        if (active) setState(data.state)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [open, chatbotId])

  async function updateChoice(
    purpose: 'research' | 'analytics' | 'personalization',
    consent: boolean
  ) {
    if (!state) return

    setSaving(true)
    setFailed(false)
    setConflict(false)
    setChangedElsewhere(false)
    try {
      const response = await authedFetch(dataUseEndpoint(chatbotId), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose,
          consent,
          expectedRevision: state.dataUseRevision,
          disclosureVersion:
            purpose === 'personalization'
              ? TUTOR_PERSONALIZATION_DISCLOSURE_VERSION
              : PARTICIPANT_DATA_USE_DISCLOSURE_VERSION,
        }),
      })
      if (!response.ok) {
        if (response.status === 409) {
          // Retrying with the stale revision can only fail again, so show the
          // saved choices and tell the participant that this change was not
          // saved, so they can choose again.
          const reloaded = await fetchDataUseState(chatbotId)
          if (reloaded) {
            setState(reloaded)
            setConflict(false)
            setFailed(false)
            setChangedElsewhere(true)
            return
          }
          setConflict(true)
          setFailed(true)
          return
        }
        setConflict(false)
        setFailed(true)
        return
      }
      const data = (await response.json()) as DataUseResponse
      setState(data.state)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        data={{ cy: 'chat-data-use-settings-toggle' }}
        title={t('chat.dataUse.settingsTitle')}
        className={{
          root: compact
            ? 'size-11 shrink-0 justify-center px-0'
            : 'w-full justify-start gap-2 border-t px-3 py-2 text-start',
        }}
        onClick={() => setOpen(true)}
      >
        <Settings2 className="h-4 w-4" aria-hidden />
        <span className={compact ? 'sr-only' : 'text-base font-medium'}>
          {t('chat.dataUse.settingsTitle')}
        </span>
      </Button>
      {portalReady &&
        createPortal(
          <Modal
            open={open}
            onClose={() => setOpen(false)}
            title={t('chat.dataUse.settingsTitle')}
            className={{ content: 'max-w-2xl' }}
          >
            {loading ? (
              <div className="p-4 text-sm">
                {t('chat.dataUse.settingsLoading')}
              </div>
            ) : !state ? (
              <UserNotification type="error">
                {t('shared.generic.systemError')}
              </UserNotification>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  {t('chat.dataUse.settingsIntro')}
                </p>
                <ParticipantDataUseChoices
                  isAssessment={assessment}
                  disabled={saving}
                  researchConsent={state.researchConsent}
                  learningAnalyticsConsent={
                    state.learningAnalyticsChoiceRecorded
                      ? state.learningAnalyticsConsent
                      : undefined
                  }
                  onResearchConsentChange={(consent) =>
                    updateChoice('research', consent)
                  }
                  onLearningAnalyticsConsentChange={(consent) =>
                    updateChoice('analytics', consent)
                  }
                  dataCy={choicesDataCy}
                />
                <TutorPersonalizationChoice
                  disabled={saving}
                  consent={state.tutorPersonalizationConsent}
                  onChange={(consent) =>
                    updateChoice('personalization', consent)
                  }
                  dataCy={personalizationDataCy}
                />
                {changedElsewhere && (
                  <UserNotification
                    type="warning"
                    data={{ cy: 'chat-data-use-changed-elsewhere' }}
                  >
                    {t('chat.dataUse.settingsChangedElsewhere')}
                  </UserNotification>
                )}
                {failed && (
                  <UserNotification type="error">
                    {t(
                      conflict
                        ? 'pwa.profile.dataUseConflict'
                        : 'shared.generic.systemError'
                    )}
                  </UserNotification>
                )}
              </div>
            )}
          </Modal>,
          document.body
        )}
    </>
  )
}
