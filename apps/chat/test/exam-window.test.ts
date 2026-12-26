import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  chatbotFindUnique: vi.fn(),
  invitationFindFirst: vi.fn(),
  threadFindMany: vi.fn(),
  messageFindFirst: vi.fn(),
}))

vi.mock('@klicker-uzh/prisma', () => ({
  prisma: {
    chatbot: { findUnique: mocks.chatbotFindUnique },
    participantInvitation: { findFirst: mocks.invitationFindFirst },
    chatThread: { findMany: mocks.threadFindMany },
    chatMessage: { findFirst: mocks.messageFindFirst },
  },
}))

import {
  EXAM_RETRY_GRACE_MS,
  type ExamWindowSettings,
  resolveExamRetryEnd,
  resolveExamWindow,
} from '@klicker-uzh/util/exam-window'
import {
  loadExamWindow,
  requireExamWindowOpen,
  withholdModeDetailsBeforeExam,
} from '@/src/lib/server/examWindowGuard'

const at = (time: string) => new Date(`2027-01-15T${time}:00.000Z`)
const minutes = (n: number) => n * 60_000

const settings: ExamWindowSettings = {
  opensAt: at('08:00'),
  closesAt: at('08:40'),
  durationMinutes: 30,
}

describe('resolveExamWindow', () => {
  test('is not open before the opening time', () => {
    const window = resolveExamWindow({
      settings,
      extraTimeMinutes: null,
      startedAt: null,
      now: at('07:59'),
    })
    expect(window.phase).toBe('NOT_OPEN')
  })

  test('ends at the first message plus the duration when that is earlier', () => {
    const window = resolveExamWindow({
      settings,
      extraTimeMinutes: null,
      startedAt: at('08:03'),
      now: at('08:32'),
    })
    expect(window).toMatchObject({ phase: 'OPEN', endsAt: at('08:33') })
    expect(
      resolveExamWindow({
        settings,
        extraTimeMinutes: null,
        startedAt: at('08:03'),
        now: at('08:33'),
      }).phase
    ).toBe('CLOSED')
  })

  test('ends at the closing time for a student who starts late', () => {
    const window = resolveExamWindow({
      settings,
      extraTimeMinutes: null,
      startedAt: at('08:20'),
      now: at('08:39'),
    })
    expect(window).toMatchObject({ phase: 'OPEN', endsAt: at('08:40') })
  })

  test('extends both bounds by the extra time', () => {
    const window = resolveExamWindow({
      settings,
      extraTimeMinutes: 8,
      startedAt: at('08:03'),
      now: at('08:40'),
    })
    expect(window).toMatchObject({ phase: 'OPEN', endsAt: at('08:41') })
  })

  test('is open without bound when no setting is made', () => {
    const window = resolveExamWindow({
      settings: { opensAt: null, closesAt: null, durationMinutes: null },
      extraTimeMinutes: 10,
      startedAt: at('08:00'),
      now: at('23:00'),
    })
    expect(window).toEqual({ phase: 'OPEN', opensAt: null, endsAt: null })
  })
})

describe('resolveExamRetryEnd', () => {
  test('grants a short time for an answer that failed before the end', () => {
    expect(resolveExamRetryEnd(at('08:33'), at('08:32'))).toEqual(
      new Date(at('08:33').getTime() + EXAM_RETRY_GRACE_MS)
    )
  })

  test('grants nothing for a completed answer, a late failure or no end', () => {
    expect(resolveExamRetryEnd(at('08:33'), null)).toBeNull()
    expect(resolveExamRetryEnd(at('08:33'), at('08:33'))).toBeNull()
    expect(resolveExamRetryEnd(null, at('08:32'))).toBeNull()
  })
})

describe('requireExamWindowOpen', () => {
  beforeEach(() => {
    vi.stubEnv('CHAT_ASSESSMENT_MODE', 'true')
    mocks.chatbotFindUnique.mockResolvedValue({
      courseId: 'course-1',
      examOpensAt: settings.opensAt,
      examClosesAt: settings.closesAt,
      examDurationMinutes: settings.durationMinutes,
    })
    mocks.invitationFindFirst.mockResolvedValue({ extraTimeMinutes: null })
    mocks.threadFindMany.mockResolvedValue([{ id: 'thread-1' }])
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.clearAllMocks()
  })

  test('rejects a turn before the opening with the window', async () => {
    mocks.threadFindMany.mockResolvedValue([])
    const result = await requireExamWindowOpen('chatbot-1', 'participant-1', {
      now: at('07:55'),
    })
    expect('response' in result).toBe(true)
    if (!('response' in result)) return
    expect(result.response.status).toBe(403)
    expect(await result.response.json()).toMatchObject({
      code: 'EXAM_NOT_OPEN',
      examWindow: {
        phase: 'NOT_OPEN',
        opensAt: at('08:00').toISOString(),
        durationMinutes: 30,
      },
    })
  })

  test('rejects a new question after the personal end', async () => {
    mocks.messageFindFirst
      .mockResolvedValueOnce({ createdAt: at('08:03') })
      .mockResolvedValueOnce({
        lifecycleStatus: 'COMPLETED',
        createdAt: at('08:31'),
      })
    const result = await requireExamWindowOpen('chatbot-1', 'participant-1', {
      retryQuestion: 'Which discount?',
      now: at('08:34'),
    })
    expect('response' in result).toBe(true)
    if (!('response' in result)) return
    expect(await result.response.json()).toMatchObject({
      code: 'EXAM_CLOSED',
      examWindow: { endsAt: at('08:33').toISOString() },
    })
  })

  test('admits only the question of a failed last answer in the grace', async () => {
    const send = (retryQuestion: string) => {
      mocks.messageFindFirst
        .mockResolvedValueOnce({ createdAt: at('08:03') })
        .mockResolvedValueOnce({
          lifecycleStatus: 'FAILED',
          createdAt: at('08:32'),
          parentId: 'question-9',
        })
        .mockResolvedValueOnce({
          content: [{ type: 'text', text: 'Which discount?' }],
        })
      return requireExamWindowOpen('chatbot-1', 'participant-1', {
        retryQuestion,
        now: new Date(at('08:33').getTime() + minutes(1)),
      })
    }
    expect(await send(' Which discount?\n')).toEqual({ ok: true })
    expect('response' in (await send('And the delivery date?'))).toBe(true)
  })

  test('rejects the resend once the grace has passed', async () => {
    mocks.messageFindFirst
      .mockResolvedValueOnce({ createdAt: at('08:03') })
      .mockResolvedValueOnce({
        lifecycleStatus: 'FAILED',
        createdAt: at('08:32'),
      })
    const result = await requireExamWindowOpen('chatbot-1', 'participant-1', {
      retryQuestion: 'Which discount?',
      now: new Date(at('08:33').getTime() + EXAM_RETRY_GRACE_MS),
    })
    expect('response' in result).toBe(true)
  })

  test('withholds the mode details only before the opening', async () => {
    const modes = {
      cm_1: {
        name: 'Meeting',
        description: 'scenario',
        welcomeMessage: 'scenario',
        starterPrompts: ['scenario'],
      },
    }
    const load = (time: string) =>
      loadExamWindow('chatbot-1', 'participant-1', at(time))
    expect(withholdModeDetailsBeforeExam(modes, await load('07:55'))).toEqual({
      cm_1: { name: 'Meeting', description: '' },
    })
    expect(withholdModeDetailsBeforeExam(modes, await load('08:05'))).toEqual(
      modes
    )
    expect(withholdModeDetailsBeforeExam(modes, null)).toEqual(modes)
  })

  test('applies the extra time from the participant invitation', async () => {
    mocks.invitationFindFirst.mockResolvedValue({ extraTimeMinutes: 8 })
    mocks.messageFindFirst.mockResolvedValueOnce({ createdAt: at('08:03') })
    const result = await requireExamWindowOpen('chatbot-1', 'participant-1', {
      now: at('08:40'),
    })
    expect(result).toEqual({ ok: true })
  })

  test('does nothing outside the exam chat', async () => {
    vi.stubEnv('CHAT_ASSESSMENT_MODE', 'false')
    const result = await requireExamWindowOpen('chatbot-1', 'participant-1', {
      now: at('07:00'),
    })
    expect(result).toEqual({ ok: true })
    expect(mocks.chatbotFindUnique).not.toHaveBeenCalled()
  })
})
