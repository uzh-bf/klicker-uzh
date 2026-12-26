import { useMutation } from '@apollo/client'
import {
  EscapeRoomProgressStatus,
  EscapeRoomProgress as EscapeRoomProgressType,
  RemoveActivityTeamDocument,
  RenameActivityTeamDocument,
  ResetEscapeRoomAttemptDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { Markdown } from '@klicker-uzh/markdown'
import {
  Button,
  Switch,
  TextField,
  UserNotification,
} from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { twMerge } from 'tailwind-merge'

interface EscapeRoomProgressProps {
  activityType: 'practiceQuiz' | 'microLearning' | 'groupActivity' | 'liveQuiz'
  activityId: string
  progress: EscapeRoomProgressType
  onReset: () => Promise<unknown>
  canReset?: boolean
  // the teams are anonymous activity teams instead of course groups
  isActivityTeams?: boolean
}

function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.round(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

// Spreadsheet applications evaluate cells starting with these characters as
// formulas, so such cells are prefixed with a quote before CSV escaping.
export function toCsvCell(value: string | number | boolean | null | undefined) {
  const text = value == null ? '' : String(value)
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

type EscapeRoomAttempt = EscapeRoomProgressType['attempts'][number]

// Ranked attempts by rank, then attempts in progress (most stages cleared
// first), then participants or groups that have not started. Ties keep the
// incoming order.
function sortEscapeRoomAttempts<
  T extends Pick<EscapeRoomAttempt, 'rank' | 'status' | 'clearedStacks'>,
>(attempts: T[]): T[] {
  function bucket(attempt: T) {
    if (attempt.rank != null) return 0
    return attempt.status === EscapeRoomProgressStatus.NotStarted ? 2 : 1
  }

  return attempts
    .map((attempt, index) => ({ attempt, index }))
    .sort((a, b) => {
      const bucketDiff = bucket(a.attempt) - bucket(b.attempt)
      if (bucketDiff !== 0) return bucketDiff
      if (bucket(a.attempt) === 0) {
        const rankDiff = (a.attempt.rank as number) - (b.attempt.rank as number)
        if (rankDiff !== 0) return rankDiff
      } else if (bucket(a.attempt) === 1) {
        const clearedDiff = b.attempt.clearedStacks - a.attempt.clearedStacks
        if (clearedDiff !== 0) return clearedDiff
      }
      return a.index - b.index
    })
    .map(({ attempt }) => attempt)
}

function StatusPill({ status }: { status: EscapeRoomProgressStatus }) {
  const t = useTranslations()
  const map: Record<
    EscapeRoomProgressStatus,
    { label: string; className: string }
  > = {
    [EscapeRoomProgressStatus.NotStarted]: {
      label: t('manage.evaluation.escapeRoomStatusNotStarted'),
      className: 'bg-gray-100 text-gray-700',
    },
    [EscapeRoomProgressStatus.InProgress]: {
      label: t('manage.evaluation.escapeRoomStatusInProgress'),
      className: 'bg-blue-100 text-blue-800',
    },
    [EscapeRoomProgressStatus.Completed]: {
      label: t('manage.evaluation.escapeRoomStatusCompleted'),
      className: 'bg-green-100 text-green-800',
    },
    [EscapeRoomProgressStatus.Expired]: {
      label: t('manage.evaluation.escapeRoomStatusExpired'),
      className: 'bg-red-100 text-red-800',
    },
  }
  const entry = map[status]
  return (
    <span
      className={twMerge(
        'inline-block rounded-full px-2 py-0.5 text-xs font-bold',
        entry.className
      )}
    >
      {entry.label}
    </span>
  )
}

// Rename or remove one anonymous team. Removing it also deletes its members
// and its result.
function ActivityTeamActions({
  groupActivityId,
  teamId,
  name,
  onChanged,
}: {
  groupActivityId: string
  teamId: string
  name: string
  onChanged: () => Promise<unknown>
}) {
  const t = useTranslations()
  const [mode, setMode] = useState<'rename' | 'remove' | null>(null)
  const [newName, setNewName] = useState(name)
  const [failed, setFailed] = useState(false)
  const [renameTeam, { loading: renaming }] = useMutation(
    RenameActivityTeamDocument
  )
  const [removeTeam, { loading: removing }] = useMutation(
    RemoveActivityTeamDocument
  )

  async function apply(action: () => Promise<boolean | null | undefined>) {
    setFailed(false)
    try {
      if (!(await action())) {
        setFailed(true)
        return
      }
      setMode(null)
      await onChanged()
    } catch {
      setFailed(true)
    }
  }

  const buttonClass = { root: 'px-2 py-1 text-xs' }

  if (!mode) {
    return (
      <div className="flex justify-end gap-1">
        <Button
          className={buttonClass}
          onClick={() => {
            setNewName(name)
            setMode('rename')
          }}
          data={{ cy: `escape-team-rename-${name}` }}
        >
          <Button.Label>{t('manage.evaluation.escapeTeamRename')}</Button.Label>
        </Button>
        <Button
          className={buttonClass}
          onClick={() => setMode('remove')}
          data={{ cy: `escape-team-remove-${name}` }}
        >
          <Button.Label>{t('manage.evaluation.escapeTeamRemove')}</Button.Label>
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {mode === 'rename' ? (
        <TextField
          label={t('manage.evaluation.escapeTeamName')}
          value={newName}
          onChange={setNewName}
          data={{ cy: 'escape-team-name' }}
        />
      ) : (
        <div className="text-xs">
          {t('manage.evaluation.escapeTeamRemoveNote')}
        </div>
      )}
      {failed && (
        <div className="text-xs text-red-600" role="alert">
          {t('manage.evaluation.escapeTeamActionError')}
        </div>
      )}
      <div className="flex gap-1">
        {mode === 'rename' ? (
          <Button
            primary
            className={buttonClass}
            loading={renaming}
            disabled={newName.trim().length < 2 || newName.trim().length > 30}
            onClick={() =>
              apply(async () => {
                const { data } = await renameTeam({
                  variables: { groupActivityId, teamId, name: newName },
                })
                return data?.renameActivityTeam
              })
            }
            data={{ cy: 'escape-team-rename-confirm' }}
          >
            <Button.Label>{t('shared.generic.save')}</Button.Label>
          </Button>
        ) : (
          <Button
            destructive
            className={buttonClass}
            loading={removing}
            onClick={() =>
              apply(async () => {
                const { data } = await removeTeam({
                  variables: { groupActivityId, teamId },
                })
                return data?.removeActivityTeam
              })
            }
            data={{ cy: 'escape-team-remove-confirm' }}
          >
            <Button.Label>
              {t('manage.evaluation.escapeTeamRemoveConfirm')}
            </Button.Label>
          </Button>
        )}
        <Button
          basic
          className={buttonClass}
          onClick={() => {
            setFailed(false)
            setMode(null)
          }}
          data={{ cy: 'escape-team-action-cancel' }}
        >
          <Button.Label>{t('shared.generic.cancel')}</Button.Label>
        </Button>
      </div>
    </div>
  )
}

function EscapeRoomProgress({
  activityType,
  activityId,
  progress,
  onReset,
  canReset = false,
  isActivityTeams = false,
}: EscapeRoomProgressProps) {
  const t = useTranslations()
  const [resetEscapeRoomAttempt] = useMutation(ResetEscapeRoomAttemptDocument)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [resettingId, setResettingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState<number | null>(null)
  const [hideNotStarted, setHideNotStarted] = useState(false)

  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(Date.now())
    updateCurrentTime()
    const interval = window.setInterval(updateCurrentTime, 1000)

    return () => {
      window.clearInterval(interval)
    }
  }, [])

  const { totalStacks } = progress
  const attempts = sortEscapeRoomAttempts(progress.attempts)
  // Finished covers completed and expired attempts, i.e. attempts that ended
  const counts = {
    total: attempts.length,
    finished: attempts.filter(
      (attempt) =>
        attempt.status === EscapeRoomProgressStatus.Completed ||
        attempt.status === EscapeRoomProgressStatus.Expired
    ).length,
    inProgress: attempts.filter(
      (attempt) => attempt.status === EscapeRoomProgressStatus.InProgress
    ).length,
    notStarted: attempts.filter(
      (attempt) => attempt.status === EscapeRoomProgressStatus.NotStarted
    ).length,
  }
  const visibleAttempts = hideNotStarted
    ? attempts.filter(
        (attempt) => attempt.status !== EscapeRoomProgressStatus.NotStarted
      )
    : attempts

  async function handleReset(attempt: (typeof attempts)[number]) {
    if (!attempt.id) return
    setResettingId(attempt.id)
    setError(null)
    try {
      await resetEscapeRoomAttempt({
        variables: {
          ...(activityType === 'microLearning'
            ? { microLearningId: activityId }
            : activityType === 'groupActivity'
              ? { groupActivityId: activityId }
              : activityType === 'liveQuiz'
                ? { elementBlockId: Number(activityId) }
                : { practiceQuizId: activityId }),
          participantId: attempt.participantId ?? undefined,
          groupId: attempt.groupId ?? undefined,
        },
      })
      await onReset()
    } catch {
      setError(t('manage.evaluation.escapeRoomResetError'))
    } finally {
      setResettingId(null)
      setConfirmingId(null)
    }
  }

  function handleExportCsv() {
    const statusLabels: Record<EscapeRoomProgressStatus, string> = {
      [EscapeRoomProgressStatus.NotStarted]: t(
        'manage.evaluation.escapeRoomStatusNotStarted'
      ),
      [EscapeRoomProgressStatus.InProgress]: t(
        'manage.evaluation.escapeRoomStatusInProgress'
      ),
      [EscapeRoomProgressStatus.Completed]: t(
        'manage.evaluation.escapeRoomStatusCompleted'
      ),
      [EscapeRoomProgressStatus.Expired]: t(
        'manage.evaluation.escapeRoomStatusExpired'
      ),
    }
    const header = [
      t('manage.evaluation.escapeRoomColRank'),
      t('manage.evaluation.escapeRoomColParticipant'),
      t('manage.evaluation.escapeRoomColStatus'),
      t('manage.evaluation.escapeRoomColCleared'),
      t('manage.evaluation.escapeRoomColSolved'),
      t('manage.evaluation.escapeRoomColRevealed'),
      t('manage.evaluation.escapeRoomColSkipped'),
      t('manage.evaluation.escapeRoomColBonus'),
      t('manage.evaluation.escapeRoomColHints'),
      t('manage.evaluation.escapeRoomCsvPenaltySeconds'),
      t('manage.evaluation.escapeRoomCsvTimeSeconds'),
      t('manage.evaluation.escapeRoomCsvRankedSeconds'),
    ].map(toCsvCell)
    const rows = attempts.map((attempt) =>
      [
        attempt.rank,
        attempt.displayName,
        statusLabels[attempt.status],
        attempt.clearedStacks,
        attempt.solvedStages,
        attempt.revealedStages,
        attempt.skippedStages,
        attempt.bonusCorrect == null
          ? ''
          : t(
              attempt.bonusCorrect ? 'shared.generic.yes' : 'shared.generic.no'
            ),
        attempt.hintsUsedCount,
        attempt.penaltySeconds,
        attempt.timeSpentSeconds,
        attempt.rankedSeconds,
      ]
        .map(toCsvCell)
        .join(',')
    )
    const blob = new Blob(
      ['\uFEFF' + [header.join(','), ...rows].join('\r\n')],
      {
        type: 'text/csv;charset=utf-8',
      }
    )
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `escape-room-${activityType}-${activityId}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mx-auto max-w-5xl">
        <div className="mb-2 text-sm text-gray-600">
          {t('manage.evaluation.escapeRoomProgressDescription')}
        </div>

        {error && (
          <UserNotification
            type="error"
            message={error}
            className={{ root: 'mb-2' }}
          />
        )}

        {attempts.length > 0 && (
          <div className="mb-2 flex flex-row flex-wrap items-center justify-between gap-2">
            <div
              className="text-sm font-bold"
              data-cy="escape-room-progress-summary"
              data-total={counts.total}
              data-finished={counts.finished}
              data-in-progress={counts.inProgress}
              data-not-started={counts.notStarted}
            >
              {t(
                isActivityTeams
                  ? 'manage.evaluation.escapeRoomSummaryTeams'
                  : activityType === 'groupActivity'
                    ? 'manage.evaluation.escapeRoomSummaryGroups'
                    : 'manage.evaluation.escapeRoomSummaryParticipants',
                counts
              )}
            </div>
            <div className="flex flex-row items-center gap-4">
              <Switch
                checked={hideNotStarted}
                onCheckedChange={setHideNotStarted}
                label={t('manage.evaluation.escapeRoomHideNotStarted')}
                labelLeft
                data={{ cy: 'escape-room-hide-not-started' }}
              />
              <Button
                className={{ root: 'px-2 py-1 text-sm' }}
                onClick={handleExportCsv}
                data={{ cy: 'escape-room-export-csv' }}
              >
                <Button.Label>
                  {t('manage.evaluation.escapeRoomExportCsv')}
                </Button.Label>
              </Button>
            </div>
          </div>
        )}

        {attempts.length === 0 ? (
          <UserNotification
            type="info"
            message={t('manage.evaluation.escapeRoomNoAttempts')}
          />
        ) : (
          <div className="overflow-x-auto rounded border">
            <table
              className="w-full text-sm"
              data-cy="escape-room-progress-table"
            >
              <thead>
                <tr className="border-b bg-gray-50 text-left">
                  <th className="p-2 text-right font-bold">
                    {t('manage.evaluation.escapeRoomColRank')}
                  </th>
                  <th className="p-2 font-bold">
                    {t('manage.evaluation.escapeRoomColParticipant')}
                  </th>
                  <th className="p-2 font-bold">
                    {t('manage.evaluation.escapeRoomColStatus')}
                  </th>
                  <th className="p-2 font-bold">
                    {t('manage.evaluation.escapeRoomColProgress')}
                  </th>
                  <th className="p-2 text-right font-bold">
                    {t('manage.evaluation.escapeRoomColHints')}
                  </th>
                  <th className="p-2 text-right font-bold">
                    {t('manage.evaluation.escapeRoomColPenalty')}
                  </th>
                  <th className="p-2 text-right font-bold">
                    {t('manage.evaluation.escapeRoomColTime')}
                  </th>
                  <th className="p-2 text-right font-bold">
                    {t('manage.evaluation.escapeRoomColActions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleAttempts.map((attempt) => {
                  const pct =
                    totalStacks > 0
                      ? Math.round((attempt.clearedStacks / totalStacks) * 100)
                      : 0
                  const lockedOut =
                    currentTime !== null &&
                    attempt.lockoutUntil != null &&
                    new Date(attempt.lockoutUntil).getTime() > currentTime
                  return (
                    <tr
                      key={
                        attempt.id ??
                        `participant-${attempt.participantId ?? attempt.groupId ?? attempt.activityTeamId}`
                      }
                      className="border-b last:border-b-0"
                      data-cy={`escape-room-attempt-${attempt.displayName}`}
                    >
                      <td
                        className="p-2 text-right font-bold"
                        data-cy={`escape-room-rank-${attempt.displayName}`}
                      >
                        {attempt.rank ?? '–'}
                      </td>
                      <td className="p-2">
                        <div className="font-bold">{attempt.displayName}</div>
                        {attempt.teamMemberCount != null && (
                          <div className="text-xs text-gray-600">
                            {t('manage.evaluation.escapeTeamMembers', {
                              count: attempt.teamMemberCount,
                            })}
                          </div>
                        )}
                        {lockedOut && (
                          <div className="text-xs text-red-600">
                            {t('manage.evaluation.escapeRoomLockedOut')}
                          </div>
                        )}
                      </td>
                      <td className="p-2">
                        <StatusPill status={attempt.status} />
                      </td>
                      <td className="p-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-gray-200">
                            <div
                              className="bg-primary-60 h-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="whitespace-nowrap text-xs text-gray-600">
                            {attempt.clearedStacks} / {totalStacks}
                          </span>
                        </div>
                        {(attempt.revealedStages > 0 ||
                          attempt.skippedStages > 0) && (
                          <div className="text-xs text-gray-600">
                            {t('manage.evaluation.escapeRoomOutcomeSummary', {
                              revealed: attempt.revealedStages,
                              skipped: attempt.skippedStages,
                            })}
                          </div>
                        )}
                        {attempt.bonusCorrect && (
                          <div className="text-xs text-green-700">
                            {t('manage.evaluation.escapeRoomBonusSolved')}
                          </div>
                        )}
                      </td>
                      <td className="p-2 text-right">
                        {attempt.hintsUsedCount}
                      </td>
                      <td className="p-2 text-right">
                        {attempt.penaltySeconds > 0
                          ? `+${formatDuration(attempt.penaltySeconds)}`
                          : '–'}
                      </td>
                      <td className="p-2 text-right">
                        {attempt.timeSpentSeconds != null
                          ? formatDuration(attempt.timeSpentSeconds)
                          : '–'}
                        {attempt.rankedSeconds != null && (
                          <div className="text-xs text-gray-600">
                            {t('manage.evaluation.escapeRoomRankedTime', {
                              time: formatDuration(attempt.rankedSeconds),
                            })}
                          </div>
                        )}
                      </td>
                      <td className="p-2 text-right">
                        {attempt.activityTeamId ? (
                          canReset ? (
                            <ActivityTeamActions
                              groupActivityId={activityId}
                              teamId={attempt.activityTeamId}
                              name={attempt.displayName}
                              onChanged={onReset}
                            />
                          ) : (
                            '–'
                          )
                        ) : attempt.id != null &&
                          confirmingId === attempt.id ? (
                          <div className="flex justify-end gap-1">
                            <Button
                              destructive
                              className={{ root: 'px-2 py-1 text-xs' }}
                              loading={resettingId === attempt.id}
                              onClick={() => handleReset(attempt)}
                              data={{
                                cy: `escape-room-reset-confirm-${attempt.displayName}`,
                              }}
                            >
                              <Button.Label>
                                {t('manage.evaluation.escapeRoomResetConfirm')}
                              </Button.Label>
                            </Button>
                            <Button
                              basic
                              className={{ root: 'px-2 py-1 text-xs' }}
                              onClick={() => setConfirmingId(null)}
                              data={{
                                cy: `escape-room-reset-cancel-${attempt.displayName}`,
                              }}
                            >
                              <Button.Label>
                                {t('shared.generic.cancel')}
                              </Button.Label>
                            </Button>
                          </div>
                        ) : attempt.id && canReset ? (
                          <Button
                            className={{ root: 'px-2 py-1 text-xs' }}
                            disabled={resettingId !== null}
                            onClick={() => setConfirmingId(attempt.id ?? null)}
                            data={{
                              cy: `escape-room-reset-${attempt.displayName}`,
                            }}
                          >
                            <Button.Label>
                              {t('manage.evaluation.escapeRoomReset')}
                            </Button.Label>
                          </Button>
                        ) : (
                          '–'
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {progress.stages.length > 0 && (
          <div className="mt-4">
            <div className="mb-2 text-sm font-bold">
              {t('manage.evaluation.escapeRoomStagesHeading')}
            </div>
            <div className="overflow-x-auto rounded border">
              <table
                className="w-full text-sm"
                data-cy="escape-room-stage-table"
              >
                <thead>
                  <tr className="border-b bg-gray-50 text-left">
                    <th className="p-2 font-bold">
                      {t('manage.evaluation.escapeRoomColStage')}
                    </th>
                    <th className="p-2 text-right font-bold">
                      {t('manage.evaluation.escapeRoomColSolved')}
                    </th>
                    <th className="p-2 text-right font-bold">
                      {t('manage.evaluation.escapeRoomColRevealed')}
                    </th>
                    <th className="p-2 text-right font-bold">
                      {t('manage.evaluation.escapeRoomColSkipped')}
                    </th>
                    <th className="p-2 text-right font-bold">
                      {t('manage.evaluation.escapeRoomColAttemptedNotCleared')}
                    </th>
                    <th className="p-2 text-right font-bold">
                      {t('manage.evaluation.escapeRoomColNotReached')}
                    </th>
                    <th className="p-2 text-right font-bold">
                      {t('manage.evaluation.escapeRoomColWrongAttempts')}
                    </th>
                    <th className="p-2 text-right font-bold">
                      {t('manage.evaluation.escapeRoomColHints')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {progress.stages.map((stage, index) => (
                    <tr
                      key={stage.stageKey}
                      className="border-b align-top last:border-b-0"
                      data-cy={`escape-room-stage-${index + 1}`}
                    >
                      <td className="p-2">
                        <div className="font-bold">
                          {stage.isBonus
                            ? t('manage.evaluation.escapeRoomStageBonus')
                            : t('manage.evaluation.escapeRoomStageNumber', {
                                number: index + 1,
                              })}
                          {stage.title ? `: ${stage.title}` : ''}
                        </div>
                        {stage.debrief && (
                          <details className="mt-1 text-xs text-gray-700">
                            <summary className="cursor-pointer">
                              {t('manage.evaluation.escapeRoomStageDebrief')}
                            </summary>
                            <Markdown content={stage.debrief} />
                          </details>
                        )}
                        {stage.mistakes.length > 0 && (
                          <div
                            className="mt-1 text-xs text-gray-700"
                            data-cy={`escape-room-stage-mistakes-${index + 1}`}
                          >
                            <div className="font-bold">
                              {t('manage.evaluation.escapeRoomStageMistakes')}
                            </div>
                            <ul className="list-inside list-disc">
                              {stage.mistakes.map((mistake) => (
                                <li key={mistake.key}>
                                  {mistake.label}: {mistake.count}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </td>
                      {stage.isBonus ? (
                        <td className="p-2 text-right" colSpan={3}>
                          {t('manage.evaluation.escapeRoomStageBonusResult', {
                            correct: stage.bonusCorrect,
                            wrong: stage.bonusWrong,
                          })}
                        </td>
                      ) : (
                        <>
                          <td className="p-2 text-right">{stage.solved}</td>
                          <td className="p-2 text-right">{stage.revealed}</td>
                          <td className="p-2 text-right">{stage.skipped}</td>
                        </>
                      )}
                      <td className="p-2 text-right">
                        {stage.attemptedNotCleared}
                      </td>
                      <td className="p-2 text-right">{stage.notReached}</td>
                      <td className="p-2 text-right">{stage.wrongAttempts}</td>
                      <td className="p-2 text-right">{stage.hintsUsed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default EscapeRoomProgress
