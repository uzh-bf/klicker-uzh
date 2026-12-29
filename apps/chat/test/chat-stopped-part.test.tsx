import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, test, vi } from 'vitest'

// Rendered to static markup in the node environment (see
// embedded-settings.test.tsx). Translations resolve to their keys, so the
// assertions name which notice is shown without pinning its wording.
const mocks = vi.hoisted(() => ({ assessment: false }))

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}))

vi.mock('@assistant-ui/react', () => ({
  ActionBarPrimitive: {
    Reload: ({ children }: { children: React.ReactNode }) => children,
  },
  MessagePrimitive: {},
  groupPartByType: () => () => [],
  useAuiState: () => undefined,
}))

vi.mock('@klicker-uzh/markdown', () => ({ Markdown: () => null }))

vi.mock('@/src/components/markdown-text', () => ({
  MarkdownText: () => null,
  normalizeCustomMathTags: (text: string) => text,
}))

vi.mock('../src/components/explanation-card', () => ({
  isRejectedExplanation: () => false,
}))

vi.mock('../src/components/feedback-card', () => ({
  isRejectedFeedback: () => false,
}))

vi.mock('../src/components/response-example-capture-action', () => ({
  ResponseExampleCaptureAction: () => null,
}))

vi.mock('../src/components/tool-fallback', () => ({
  ToolFallback: () => null,
}))

vi.mock('../src/components/chat-ui-context', () => ({
  useChatUi: () => ({ assessment: mocks.assessment }),
}))

vi.mock('../src/components/mode-options-context', () => ({
  useHasAvailableChatMode: () => true,
}))

import { ChatStoppedPart } from '../src/components/message-parts'

const render = (data?: { by?: string }) =>
  renderToStaticMarkup(React.createElement(ChatStoppedPart, { data }))

describe('notice on an answer that ended early', () => {
  beforeEach(() => {
    mocks.assessment = false
  })

  test('a stop pressed in this session reads as stopped by the participant', () => {
    const markup = render({ by: 'participant' })

    expect(markup).toContain('data-cy="chat-message-stopped"')
    expect(markup).toContain('chat.message.stoppedNotice')
    expect(markup).not.toContain('role="alert"')
  })

  test('a stored marker reads as interrupted and keeps the retry in the regular chat', () => {
    const markup = render({})

    expect(markup).toContain('data-cy="chat-message-interrupted"')
    expect(markup).toContain('chat.message.interruptedNotice')
    expect(markup).not.toContain('chat.message.stoppedNotice')
    expect(markup).not.toContain('role="alert"')
    expect(markup).toContain('data-cy="chat-retry-stopped-button"')
  })

  test('a stored marker is an alert without retry in the exam chat', () => {
    mocks.assessment = true
    const markup = render({})

    expect(markup).toContain('data-cy="chat-message-interrupted"')
    expect(markup).toContain('role="alert"')
    expect(markup).toContain('chat.message.interruptedNoticeAssessment')
    expect(markup).not.toContain('chat.message.stoppedNotice')
    expect(markup).not.toContain('data-cy="chat-retry-stopped-button"')
  })

  test('a stop pressed in this session stays neutral in the exam chat', () => {
    mocks.assessment = true
    const markup = render({ by: 'participant' })

    expect(markup).toContain('data-cy="chat-message-stopped"')
    expect(markup).not.toContain('role="alert"')
  })
})
