'use client'

import { useAuiState } from '@assistant-ui/react'
import type { ExamWindowPhase } from '@klicker-uzh/util/exam-window'
import { TimerIcon } from 'lucide-react'
import { useLocale, useNow, useTranslations } from 'next-intl'
import { type FC, useEffect, useRef } from 'react'
import { twMerge } from 'tailwind-merge'
import {
  EXAM_ENDING_SOON_MINUTES,
  type ExamWindowPayload,
  minutesUntil,
  readExamPhase,
} from '@/src/lib/examWindow'
import { meetingDate, meetingTimeOfDay } from '@/src/lib/meetingClock'
import { useSettingsStore } from '@/src/stores/settingsStore'
import { useChatUi } from './chat-ui-context'

export type ExamWindowView = {
  phase: ExamWindowPhase
  window: ExamWindowPayload
  serverNow: Date
}

/**
 * The exam window as the participant sees it now, re-read every second so
 * the opening and the end switch on time. Null outside the exam chat and for
 * a chatbot without a window.
 */
export function useExamWindow(): ExamWindowView | null {
  const { assessment } = useChatUi()
  const window = useSettingsStore((state) => state.examWindow)
  const skewMs = useSettingsStore((state) => state.examWindowSkewMs)
  const now = useNow({ updateInterval: 1_000 })
  if (!assessment || !window) return null
  const { phase, serverNow } = readExamPhase(window, skewMs, now)
  return { phase, window, serverNow }
}

/**
 * Refreshes the window once an answer finishes. The first answer fixes a
 * duration-based end, and a later refresh picks up an extension.
 */
export function useExamWindowRefresh() {
  const { assessment } = useChatUi()
  const chatbotId = useSettingsStore((state) => state.modeOptionsChatbotId)
  const isRunning = useAuiState((s) => s.thread.isRunning)
  const wasRunning = useRef(false)
  const loadExamWindow = useSettingsStore((state) => state.loadExamWindow)

  useEffect(() => {
    if (!assessment || !chatbotId) return
    if (wasRunning.current && !isRunning) void loadExamWindow(chatbotId)
    wasRunning.current = isRunning
  }, [assessment, chatbotId, isRunning, loadExamWindow])
}

/**
 * The exam status line: the opening time before the exam, the remaining time
 * during it, and the end afterwards. `prominent` renders it in place of the
 * composer while no question can be sent.
 */
export const ExamWindowStatus: FC<{
  view: ExamWindowView
  prominent?: boolean
}> = ({ view, prominent = false }) => {
  const t = useTranslations()
  const locale = useLocale()
  const { phase, window, serverNow } = view

  // Until the first question the duration has not started, so a countdown to
  // a later closing time would promise more time than the student gets.
  const durationPending =
    !window.started &&
    window.durationMinutes !== null &&
    (!window.endsAt ||
      minutesUntil(window.endsAt, serverNow) > window.durationMinutes)

  let text: string
  let urgent = false
  if (phase === 'NOT_OPEN' && window.opensAt) {
    const minutes = minutesUntil(window.opensAt, serverNow)
    const opensAt = new Date(window.opensAt)
    const time = meetingTimeOfDay(opensAt)
    const date = meetingDate(opensAt, locale)
    if (minutes <= 60) {
      text = t('chat.composer.examOpensIn', { time, minutes })
    } else if (date === meetingDate(serverNow, locale)) {
      text = t('chat.composer.examOpensAt', { time })
    } else {
      text = t('chat.composer.examOpensOn', { date, time })
    }
  } else if (phase === 'CLOSED') {
    const end = window.endsAt ? new Date(window.endsAt) : serverNow
    text = t('chat.composer.examEnded', { time: meetingTimeOfDay(end) })
  } else if (durationPending) {
    text = t('chat.composer.examDuration', {
      minutes: window.durationMinutes ?? 0,
    })
  } else if (window.endsAt) {
    const minutes = minutesUntil(window.endsAt, serverNow)
    urgent = minutes <= EXAM_ENDING_SOON_MINUTES
    text = urgent
      ? t('chat.composer.examEndingSoon', { minutes })
      : t('chat.composer.examTimeLeftUntil', {
          minutes,
          time: meetingTimeOfDay(new Date(window.endsAt)),
        })
  } else {
    return null
  }

  return (
    <p
      role={urgent ? 'alert' : 'status'}
      data-cy="chat-exam-window"
      data-phase={phase}
      className={twMerge(
        'flex w-full max-w-3xl items-center justify-center gap-1.5 text-center',
        prominent
          ? 'border-border bg-muted text-foreground rounded-xl border px-4 py-3 text-sm'
          : 'text-muted-foreground pt-2 text-xs',
        urgent && 'font-semibold text-amber-700 dark:text-amber-400'
      )}
    >
      <TimerIcon className="size-3.5 shrink-0" aria-hidden />
      <span>{text}</span>
    </p>
  )
}
