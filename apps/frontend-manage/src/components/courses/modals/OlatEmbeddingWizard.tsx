import { useMutation, useQuery } from '@apollo/client'
import {
  faArrowsRotate,
  faCheck,
  faCopy,
  faTrashCan,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  AddCourseLtiContextDocument,
  type CourseLtiContextDataFragment,
  CourseLtiContextStatus,
  GetCourseLtiContextsDocument,
  RemoveCourseLtiContextsDocument,
  SetCourseLtiContextsStatusDocument,
} from '@klicker-uzh/graphql/dist/ops'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import {
  Button,
  Modal,
  Select,
  TextField,
  toast,
  UserNotification,
} from '@uzh-bf/design-system'
import dayjs from 'dayjs'
import { useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'
import { twMerge } from 'tailwind-merge'

type EmbedTarget =
  | 'overview'
  | 'liveQuizzes'
  | 'practiceQuizzes'
  | 'microLearnings'
  | 'docs'
  | 'account'

// pages that sign students in to this course are checked against the
// allowlist; documentation and account management are not course-bound
const COURSE_BOUND_TARGETS: EmbedTarget[] = [
  'overview',
  'liveQuizzes',
  'practiceQuizzes',
  'microLearnings',
]

const STEPS = ['link', 'olat', 'connect'] as const
type Step = (typeof STEPS)[number]

export function buildLtiLaunchLink({
  courseId,
  language,
  target,
}: {
  courseId: string
  language: string
  target: EmbedTarget
}) {
  const pwaUrl = process.env.NEXT_PUBLIC_PWA_URL
  const coursePath = `${pwaUrl}/${language}/course/${courseId}`
  const targetUrl = {
    overview: coursePath,
    liveQuizzes: `${coursePath}/liveQuizzes/overview`,
    practiceQuizzes: `${coursePath}/practiceQuizzes/overview`,
    microLearnings: `${coursePath}/microLearnings/overview`,
    docs: `${coursePath}/docs`,
    account: `${pwaUrl}/${language}/createAccount`,
  }[target]

  // same format as the existing "LTI Links" menu
  return `${process.env.NEXT_PUBLIC_LTI_URL}?redirectTo=${targetUrl}`
}

interface ContextGroup {
  title: string | null
  contexts: CourseLtiContextDataFragment[]
}

function groupByTitle(contexts: CourseLtiContextDataFragment[]) {
  const groups = new Map<string, ContextGroup>()
  for (const context of contexts) {
    const key = context.title ?? ''
    const group = groups.get(key) ?? {
      title: context.title ?? null,
      contexts: [],
    }
    group.contexts.push(context)
    groups.set(key, group)
  }
  return [...groups.values()]
}

function shortContextId(contextId: string) {
  return contextId.length > 12 ? `…${contextId.slice(-8)}` : contextId
}

function formatSeen(value: string | null | undefined) {
  return value ? dayjs(value).format('DD.MM.YYYY HH:mm') : '–'
}

function OlatEmbeddingWizard({
  courseId,
  courseLanguage,
  canEdit,
  onClose,
}: {
  courseId: string
  courseLanguage: string
  canEdit: boolean
  onClose: () => void
}) {
  const t = useTranslations()
  const [step, setStep] = useState<Step>('link')
  const [target, setTarget] = useState<EmbedTarget>('overview')
  const [manualContextId, setManualContextId] = useState('')
  const [showManual, setShowManual] = useState(false)

  const { data, loading, error, refetch } = useQuery(
    GetCourseLtiContextsDocument,
    { variables: { courseId }, fetchPolicy: 'cache-and-network' }
  )
  const [setStatus, { loading: settingStatus }] = useMutation(
    SetCourseLtiContextsStatusDocument
  )
  const [removeContexts, { loading: removing }] = useMutation(
    RemoveCourseLtiContextsDocument
  )
  const [addContext, { loading: adding }] = useMutation(
    AddCourseLtiContextDocument
  )
  const busy = settingStatus || removing || adding

  const contexts = useMemo(
    () => data?.getCourseLtiContexts ?? [],
    [data?.getCourseLtiContexts]
  )
  const allowedGroups = useMemo(
    () =>
      groupByTitle(
        contexts.filter((c) => c.status === CourseLtiContextStatus.Allowed)
      ),
    [contexts]
  )
  const pendingGroups = useMemo(
    () =>
      groupByTitle(
        contexts.filter((c) => c.status === CourseLtiContextStatus.Pending)
      ),
    [contexts]
  )
  const restricted = allowedGroups.length > 0

  const link = buildLtiLaunchLink({
    courseId,
    language: courseLanguage,
    target,
  })
  const stepIndex = STEPS.indexOf(step)

  const updateCache = (
    result: CourseLtiContextDataFragment[] | null | undefined
  ) => {
    if (!result) {
      toast({ type: 'error', message: t('manage.olatEmbed.updateError') })
    }
  }

  const changeStatus = async (
    ids: string[],
    status: CourseLtiContextStatus
  ) => {
    try {
      const result = await setStatus({
        variables: { courseId, ids, status },
        refetchQueries: [
          { query: GetCourseLtiContextsDocument, variables: { courseId } },
        ],
      })
      updateCache(result.data?.setCourseLtiContextsStatus)
    } catch {
      updateCache(null)
    }
  }

  const remove = async (ids: string[]) => {
    try {
      const result = await removeContexts({
        variables: { courseId, ids },
        refetchQueries: [
          { query: GetCourseLtiContextsDocument, variables: { courseId } },
        ],
      })
      updateCache(result.data?.removeCourseLtiContexts)
    } catch {
      updateCache(null)
    }
  }

  const addManual = async () => {
    const contextId = manualContextId.trim()
    if (!contextId) return
    try {
      const result = await addContext({
        variables: { courseId, contextId },
        refetchQueries: [
          { query: GetCourseLtiContextsDocument, variables: { courseId } },
        ],
      })
      updateCache(result.data?.addCourseLtiContext)
      if (result.data?.addCourseLtiContext) setManualContextId('')
    } catch {
      updateCache(null)
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link)
      toast({ type: 'success', message: t('manage.course.linkLTICopied') })
    } catch {
      toast({ type: 'error', message: t('manage.course.linkLTIError') })
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('manage.olatEmbed.title')}
      className={{
        content:
          'min-w-0 max-w-[calc(100%-2rem)] p-4 md:max-w-3xl md:p-6 max-h-[90vh] overflow-y-auto',
      }}
      onSecondaryAction={
        stepIndex > 0 ? () => setStep(STEPS[stepIndex - 1]!) : undefined
      }
      secondaryLabel={stepIndex > 0 ? t('shared.generic.back') : undefined}
      onPrimaryAction={
        stepIndex < STEPS.length - 1
          ? () => setStep(STEPS[stepIndex + 1]!)
          : onClose
      }
      primaryLabel={
        stepIndex < STEPS.length - 1
          ? t('shared.generic.next')
          : t('shared.generic.close')
      }
      primaryButtonStyle="primary"
      data={{ cy: 'olat-embed-wizard' }}
      dataPrimaryAction={{ cy: 'olat-embed-wizard-next' }}
      dataSecondaryAction={{ cy: 'olat-embed-wizard-back' }}
      dataCloseButton={{ cy: 'olat-embed-wizard-close' }}
    >
      <ol className="mb-5 flex flex-row gap-2 text-sm">
        {STEPS.map((s, ix) => (
          <li key={s} className="flex-1">
            <button
              type="button"
              onClick={() => setStep(s)}
              className={twMerge(
                'w-full rounded border-b-4 px-2 py-1 text-left',
                ix === stepIndex
                  ? 'border-primary-100 font-semibold'
                  : ix < stepIndex
                    ? 'border-primary-40 text-gray-700'
                    : 'border-gray-200 text-gray-500'
              )}
              aria-current={ix === stepIndex ? 'step' : undefined}
              data-cy={`olat-embed-step-${s}`}
            >
              {ix + 1}. {t(`manage.olatEmbed.step.${s}`)}
            </button>
          </li>
        ))}
      </ol>

      {step === 'link' && (
        <div className="flex flex-col gap-4">
          <p>{t('manage.olatEmbed.linkIntro')}</p>
          <div>
            <label
              htmlFor="olat-embed-target"
              className="mb-1 block text-sm font-semibold"
            >
              {t('manage.olatEmbed.targetLabel')}
            </label>
            <Select
              id="olat-embed-target"
              value={target}
              onChange={(value) => setTarget(value as EmbedTarget)}
              items={[
                {
                  value: 'overview',
                  label: t('manage.course.linkLTILeaderboardLabel'),
                },
                {
                  value: 'liveQuizzes',
                  label: t('manage.course.linkLTILiveQuizzesLabel'),
                },
                {
                  value: 'practiceQuizzes',
                  label: t('manage.course.linkLTIPracticeQuizzesLabel'),
                },
                {
                  value: 'microLearnings',
                  label: t('manage.course.linkLTIMicroLearningsLabel'),
                },
                { value: 'docs', label: t('manage.course.linkLTIDocsLabel') },
                {
                  value: 'account',
                  label: t('manage.course.linkLTIAccountManagement'),
                },
              ]}
              className={{ trigger: 'h-9 w-full md:w-96' }}
              data={{ cy: 'olat-embed-target' }}
            />
          </div>
          <div>
            <div className="mb-1 text-sm font-semibold">
              {t('manage.olatEmbed.linkLabel')}
            </div>
            <div className="flex flex-row items-stretch gap-2">
              <code
                className="min-w-0 flex-1 break-all rounded border bg-gray-50 px-2 py-1.5 text-xs"
                data-cy="olat-embed-link"
              >
                {link}
              </code>
              <Button onClick={copyLink} data={{ cy: 'olat-embed-copy-link' }}>
                <Button.Icon icon={faCopy} />
                <Button.Label>{t('manage.olatEmbed.copyLink')}</Button.Label>
              </Button>
            </div>
          </div>
          <UserNotification
            type="info"
            message={
              COURSE_BOUND_TARGETS.includes(target)
                ? t('manage.olatEmbed.linkCourseBound')
                : target === 'account'
                  ? t('manage.olatEmbed.linkAccount')
                  : t('manage.olatEmbed.linkNotCourseBound')
            }
          />
        </div>
      )}

      {step === 'olat' && (
        <div className="flex flex-col gap-3">
          <p>{t('manage.olatEmbed.olatIntro')}</p>
          <ol className="ml-5 list-decimal space-y-2">
            <li>{t('manage.olatEmbed.olatStep1')}</li>
            <li>{t('manage.olatEmbed.olatStep2')}</li>
            <li>{t('manage.olatEmbed.olatStep3')}</li>
            <li>{t('manage.olatEmbed.olatStep4')}</li>
            <li>{t('manage.olatEmbed.olatStep5')}</li>
          </ol>
          <UserNotification
            type="info"
            message={t('manage.olatEmbed.olatNewWindow')}
          />
          <a
            href="https://www.klicker.uzh.ch/tutorials/lti_integration"
            target="_blank"
            rel="noreferrer"
            className="text-primary-100 text-sm underline"
          >
            {t('manage.olatEmbed.docsLink')}
          </a>
        </div>
      )}

      {step === 'connect' && (
        <div className="flex flex-col gap-4" data-cy="olat-embed-connect">
          <p>{t('manage.olatEmbed.connectIntro')}</p>
          <UserNotification
            type={restricted ? 'success' : 'warning'}
            message={
              restricted
                ? t('manage.olatEmbed.restricted')
                : t('manage.olatEmbed.notRestricted')
            }
            data={{ cy: 'olat-embed-restriction-status' }}
          />

          <div className="flex flex-row items-center justify-between">
            <h3 className="font-semibold">{t('manage.olatEmbed.seenTitle')}</h3>
            <Button
              basic
              onClick={() => refetch()}
              className={{ root: 'text-primary-100 h-8 text-sm' }}
              data={{ cy: 'olat-embed-refresh' }}
            >
              <Button.Icon icon={faArrowsRotate} />
              <Button.Label>{t('manage.olatEmbed.refresh')}</Button.Label>
            </Button>
          </div>

          {error ? (
            <UserNotification
              type="error"
              message={t('manage.olatEmbed.loadError')}
            />
          ) : loading && !data ? (
            <div className="flex h-16 items-center justify-center">
              <Loader />
            </div>
          ) : contexts.length === 0 ? (
            <div
              className="rounded border border-dashed p-4 text-sm text-gray-600"
              data-cy="olat-embed-empty"
            >
              {t('manage.olatEmbed.empty')}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {[...pendingGroups, ...allowedGroups].map((group) => {
                const allowed =
                  group.contexts[0]?.status === CourseLtiContextStatus.Allowed
                return (
                  <div
                    key={`${allowed ? 'a' : 'p'}-${group.title ?? ''}`}
                    className={twMerge(
                      'rounded border p-3',
                      allowed ? 'border-green-300 bg-green-50' : 'bg-white'
                    )}
                    data-cy={`olat-context-group-${allowed ? 'allowed' : 'pending'}`}
                  >
                    <div className="font-semibold">
                      {group.title ?? t('manage.olatEmbed.untitled')}
                    </div>
                    <div className="text-xs text-gray-600">
                      {t('manage.olatEmbed.groupMeta', {
                        count: group.contexts.length,
                        status: allowed
                          ? t('manage.olatEmbed.statusAllowed')
                          : t('manage.olatEmbed.statusPending'),
                      })}
                    </div>
                    {/* a title says nothing about who launched: another OLAT
                        course can use the same one, so each element is
                        approved on its own */}
                    <ul className="mt-2 flex flex-col divide-y border-t">
                      {group.contexts.map((context) => (
                        <li
                          key={context.id}
                          className="flex flex-row flex-wrap items-center justify-between gap-2 py-2"
                          data-cy="olat-context-element"
                        >
                          <div className="min-w-0 text-xs text-gray-700">
                            <div>
                              {t('manage.olatEmbed.elementLabel', {
                                id: shortContextId(context.contextId),
                              })}
                              {context.autoApproved
                                ? ` · ${t('manage.olatEmbed.autoApproved')}`
                                : ''}
                            </div>
                            <div className="text-gray-500">
                              {t('manage.olatEmbed.elementMeta', {
                                firstSeen: formatSeen(context.firstSeenAt),
                                lastSeen: formatSeen(context.lastSeenAt),
                              })}
                            </div>
                          </div>
                          {canEdit && (
                            <div className="flex flex-row gap-2">
                              {allowed ? (
                                <Button
                                  basic
                                  disabled={busy}
                                  onClick={() =>
                                    changeStatus(
                                      [context.id],
                                      CourseLtiContextStatus.Pending
                                    )
                                  }
                                  className={{ root: 'h-8 text-sm' }}
                                  data={{ cy: 'olat-context-revoke' }}
                                >
                                  <Button.Icon icon={faXmark} />
                                  <Button.Label>
                                    {t('manage.olatEmbed.revoke')}
                                  </Button.Label>
                                </Button>
                              ) : (
                                <Button
                                  primary
                                  disabled={busy}
                                  onClick={() =>
                                    changeStatus(
                                      [context.id],
                                      CourseLtiContextStatus.Allowed
                                    )
                                  }
                                  className={{ root: 'h-8 text-sm' }}
                                  data={{ cy: 'olat-context-allow' }}
                                >
                                  <Button.Icon icon={faCheck} />
                                  <Button.Label>
                                    {t('manage.olatEmbed.allow')}
                                  </Button.Label>
                                </Button>
                              )}
                              <Button
                                basic
                                disabled={busy}
                                onClick={() => remove([context.id])}
                                className={{ root: 'h-8 text-sm text-red-700' }}
                                data={{ cy: 'olat-context-remove' }}
                              >
                                <Button.Icon icon={faTrashCan} />
                                <Button.Label>
                                  {t('manage.olatEmbed.remove')}
                                </Button.Label>
                              </Button>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>
          )}

          <p className="text-sm text-gray-600">
            {t('manage.olatEmbed.titleHint')}
          </p>

          {canEdit && (
            <div>
              <button
                type="button"
                className="text-primary-100 text-sm underline"
                onClick={() => setShowManual((v) => !v)}
                data-cy="olat-embed-manual-toggle"
              >
                {t('manage.olatEmbed.manualToggle')}
              </button>
              {showManual && (
                <div className="mt-2 flex flex-row items-end gap-2">
                  <TextField
                    id="olat-embed-manual-context"
                    label={t('manage.olatEmbed.manualLabel')}
                    value={manualContextId}
                    onChange={(value: string) => setManualContextId(value)}
                    className={{ field: 'flex-1' }}
                    data={{ cy: 'olat-embed-manual-input' }}
                  />
                  <Button
                    disabled={busy || manualContextId.trim().length === 0}
                    onClick={addManual}
                    className={{ root: 'h-9' }}
                    data={{ cy: 'olat-embed-manual-add' }}
                  >
                    <Button.Label>{t('manage.olatEmbed.allow')}</Button.Label>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

export default OlatEmbeddingWizard
