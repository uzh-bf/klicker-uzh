import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test, vi } from 'vitest'

// Translations resolve to their keys, so the assertions name which notice is
// shown without pinning its wording.
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'en',
  useNow: () => new Date(),
}))

vi.mock('@assistant-ui/react', () => ({
  ComposerPrimitive: {},
  useAui: () => ({}),
  useAuiState: () => false,
}))

vi.mock('../src/components/chat-ui-context', () => ({
  useChatUi: () => ({ assessment: true }),
}))

import {
  ExamWindowStatus,
  type ExamWindowView,
  resendQuestionText,
} from '../src/components/exam-window-status'
import {
  type ExamWindowPayload,
  parseExamWindowPayload,
  readExamPhase,
} from '../src/lib/examWindow'

const at = (time: string) => new Date(`2027-01-15T${time}:00.000Z`)

const payload: ExamWindowPayload = {
  phase: 'OPEN',
  opensAt: at('08:00').toISOString(),
  endsAt: at('08:33').toISOString(),
  durationMinutes: 30,
  started: true,
  retryUntil: null,
  retryQuestionId: null,
  serverNow: at('08:10').toISOString(),
}

describe('readExamPhase', () => {
  test('switches at the opening and the end on the server clock', () => {
    const skewMs = 60_000
    expect(readExamPhase(payload, skewMs, at('07:58')).phase).toBe('NOT_OPEN')
    expect(readExamPhase(payload, skewMs, at('07:59')).phase).toBe('OPEN')
    expect(readExamPhase(payload, skewMs, at('08:32')).phase).toBe('CLOSED')
  })

  test('keeps a window the server reported closed', () => {
    expect(
      readExamPhase({ ...payload, phase: 'CLOSED' }, 0, at('08:20')).phase
    ).toBe('CLOSED')
  })
})

describe('a failed last answer', () => {
  test('can be resent after the end only until the retry end', () => {
    const failed = { ...payload, retryUntil: at('08:35').toISOString() }
    expect(readExamPhase(failed, 0, at('08:30')).canResend).toBe(false)
    expect(readExamPhase(failed, 0, at('08:34'))).toMatchObject({
      phase: 'CLOSED',
      canResend: true,
    })
    expect(readExamPhase(failed, 0, at('08:35')).canResend).toBe(false)
    expect(readExamPhase(payload, 0, at('08:34')).canResend).toBe(false)
  })
})

describe('resendQuestionText', () => {
  test('picks the failed question, not a later rejected one', () => {
    const message = (id: string, role: string, text: string) => ({
      id,
      role,
      content: [{ type: 'text', text }],
    })
    const messages = [
      message('q1', 'user', 'Failed question'),
      message('a1', 'assistant', ''),
      message('q2', 'user', 'Rejected question'),
    ]
    expect(resendQuestionText(messages, 'q1')).toBe('Failed question')
    expect(resendQuestionText(messages, null)).toBe('Rejected question')
  })
})

describe('parseExamWindowPayload', () => {
  test('accepts the API shape and rejects anything else', () => {
    expect(parseExamWindowPayload(payload)).toEqual(payload)
    expect(parseExamWindowPayload(null)).toBeNull()
    expect(parseExamWindowPayload({ ...payload, phase: 'PAUSED' })).toBeNull()
    expect(parseExamWindowPayload({ ...payload, endsAt: 'soon' })).toBeNull()
  })
})

describe('ExamWindowStatus', () => {
  const render = (view: Omit<ExamWindowView, 'canResend'>) =>
    renderToStaticMarkup(
      React.createElement(ExamWindowStatus, {
        view: { canResend: false, ...view },
      })
    )

  test('shows the opening before the exam', () => {
    const html = render({
      phase: 'NOT_OPEN',
      window: payload,
      serverNow: at('07:50'),
    })
    expect(html).toContain('chat.composer.examOpensIn')
    expect(html).toContain('data-phase="NOT_OPEN"')
  })

  test('names the day when the exam opens on another day', () => {
    const show = (serverNow: Date) =>
      render({ phase: 'NOT_OPEN', window: payload, serverNow })
    expect(show(at('01:00'))).toContain('chat.composer.examOpensAt')
    expect(show(new Date('2027-01-14T07:00:00.000Z'))).toContain(
      'chat.composer.examOpensOn'
    )
  })

  test('shows the remaining time, and a notice near the end', () => {
    expect(
      render({ phase: 'OPEN', window: payload, serverNow: at('08:10') })
    ).toContain('chat.composer.examTimeLeftUntil')
    const ending = render({
      phase: 'OPEN',
      window: payload,
      serverNow: at('08:30'),
    })
    expect(ending).toContain('chat.composer.examEndingSoon')
    expect(ending).toContain('role="alert"')
  })

  test('shows the duration before the first question', () => {
    expect(
      render({
        phase: 'OPEN',
        window: { ...payload, endsAt: null, started: false },
        serverNow: at('08:10'),
      })
    ).toContain('chat.composer.examDuration')
    // A later closing time is not the student's end yet.
    const beforeFirst = { ...payload, started: false }
    expect(
      render({ phase: 'OPEN', window: beforeFirst, serverNow: at('08:01') })
    ).toContain('chat.composer.examDuration')
    // Less than the duration remains until the closing time.
    expect(
      render({ phase: 'OPEN', window: beforeFirst, serverNow: at('08:15') })
    ).toContain('chat.composer.examTimeLeftUntil')
  })

  test('shows the end afterwards', () => {
    expect(
      render({ phase: 'CLOSED', window: payload, serverNow: at('08:40') })
    ).toContain('chat.composer.examEnded')
  })
})
