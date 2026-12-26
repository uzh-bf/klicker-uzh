'use client'

import { ComposerPrimitive, useAui, useAuiState } from '@assistant-ui/react'
import type { ExamWindowPhase } from '@klicker-uzh/util/exam-window'
import { Button } from '@uzh-bf/design-system'
import { TimerIcon } from 'lucide-react'
import { useLocale, useNow, useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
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

const EXAM_WINDOW_REFRESH_MS = 30_000

export type ExamWindowView = {
  phase: ExamWindowPhase
  /** After the end: a failed last answer may still be sent again. */
  canResend: boolean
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
  return { window, ...readExamPhase(window, skewMs, now) }
}

/**
 * Keeps the window current: when an answer finishes (the first one fixes a
 * duration-based end), when the phase switches, when the tab becomes visible
 * again, and at an interval. A student outside the window cannot send a
 * question, so only this brings them a changed opening or an extension.
 */
export function useExamWindowRefresh(phase: ExamWindowPhase | null) {
  const { assessment } = useChatUi()
  const chatbotId = useSettingsStore((state) => state.modeOptionsChatbotId)
  const isRunning = useAuiState((s) => s.thread.isRunning)
  const previous = useRef({ isRunning: false, phase })
  const loadExamWindow = useSettingsStore((state) => state.loadExamWindow)

  useEffect(() => {
    if (!assessment || !chatbotId) return
    const answerFinished = previous.current.isRunning && !isRunning
    const phaseSwitched =
      previous.current.phase !== null && previous.current.phase !== phase
    if (answerFinished || phaseSwitched) void loadExamWindow(chatbotId)
    previous.current = { isRunning, phase }
  }, [assessment, chatbotId, isRunning, loadExamWindow, phase])

  useEffect(() => {
    if (!assessment || !chatbotId) return
    const refresh = () => {
      if (document.visibilityState === 'visible') void loadExamWindow(chatbotId)
    }
    const interval = setInterval(refresh, EXAM_WINDOW_REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [assessment, chatbotId, loadExamWindow])
}

/**
 * Whether the mode's welcome, description and starters stay hidden: until the
 * window is known, and until the server reports the exam open and sends them.
 */
export function useExamDetailsHidden(): boolean {
  const { assessment } = useChatUi()
  return useSettingsStore(
    (state) =>
      assessment &&
      (state.modeOptionsChatbotId === null ||
        state.examWindow?.phase === 'NOT_OPEN')
  )
}

/**
 * The exam status line: the opening time before the exam, the remaining time
 * during it, and the end afterwards. `prominent` renders it in place of the
 * composer while no question can be sent.
 */
export function ExamWindowStatus({
  view,
  prominent = false,
}: {
  view: ExamWindowView
  prominent?: boolean
}) {
  const t = useTranslations()
  const locale = useLocale()
  const { phase, canResend, window, serverNow } = view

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
  } else if (canResend && window.retryUntil) {
    urgent = true
    text = t('chat.composer.examResend', {
      time: meetingTimeOfDay(new Date(window.retryUntil)),
    })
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

type ThreadMessage = {
  id: string
  role: string
  content: readonly { type: string; text?: string }[]
}

/**
 * The text of the question the server accepts again. A later question that was
 * rejected after the end can follow it in the local thread.
 */
export function resendQuestionText(
  messages: readonly ThreadMessage[],
  questionId: string | null
): string {
  const question =
    messages.find((message) => message.id === questionId) ??
    messages.findLast((message) => message.role === 'user')
  return (question?.content ?? [])
    .map((part) => (part.type === 'text' ? (part.text ?? '') : ''))
    .join('')
}

/** Stops an answer that is still running when the exam ends. */
export function ExamStopButton() {
  const t = useTranslations()
  return (
    <ComposerPrimitive.Cancel asChild>
      <button
        type="button"
        data-cy="chat-exam-stop"
        className="border-border text-foreground hover:bg-accent mt-2 rounded-md border px-4 py-2 text-sm"
      >
        {t('chat.composer.stop')}
      </button>
    </ComposerPrimitive.Cancel>
  )
}

/**
 * Sends the question of the failed last answer again. After the end the server
 * accepts only that question, so the button takes the place of the composer.
 */
export function ExamResendButton({
  questionId,
}: {
  questionId: string | null
}) {
  const t = useTranslations()
  const aui = useAui()
  const question = useAuiState((s) =>
    resendQuestionText(s.thread.messages, questionId)
  )
  if (!question) return null

  return (
    <Button
      primary
      type="button"
      data-cy="chat-exam-resend"
      // Same explicit colours as the disclaimer's accept button: Chat's theme
      // has no token for the design-system primary variant.
      className={{
        root: 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground disabled:hover:bg-primary mt-2 border-transparent font-semibold',
      }}
      onClick={() => aui.thread.append(question)}
    >
      {t('chat.composer.examResendAction')}
    </Button>
  )
}
