import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test, vi } from 'vitest'

// The chat suite runs in the node environment without jsdom, so the layout
// is rendered to static markup. Child components and stores are stubbed: the
// test only checks which chrome the layout puts around the thread.
const { mocks, stub } = await vi.hoisted(async () => {
  const { createElement } = await import('react')
  return {
    mocks: { assessment: false, headerless: false },
    stub: (testId: string) => () =>
      createElement('div', { 'data-testid': testId }),
  }
})

vi.mock('next/navigation', () => ({
  usePathname: () => '/synthetic-chatbot',
  useParams: () => ({ chatbotId: 'synthetic-chatbot' }),
  useRouter: () => ({ push: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string) => key,
}))
vi.mock('../src/components/chat-ui-context', () => ({
  ChatUiProvider: ({ children }: { children: React.ReactNode }) => children,
  useChatUi: () => ({
    showSidebar: true,
    headerless: mocks.headerless,
    compact: false,
    assessment: mocks.assessment,
  }),
}))
vi.mock('../src/stores/chatStore', () => ({
  useChatStore: (select: (state: Record<string, unknown>) => unknown) =>
    select({
      isLoading: false,
      participationRequired: false,
      createThread: async () => 'thread',
    }),
}))
vi.mock('../src/stores/chatContextStore', () => ({
  useChatContextStore: (select: (state: Record<string, unknown>) => unknown) =>
    select({ context: null, contextUnavailable: false }),
}))
vi.mock('../src/hooks/useEmbeddedChatContext', () => ({
  useEmbeddedChatContext: () => {},
}))
vi.mock('../src/components/app-sidebar', () => ({
  AppSidebar: stub('app-sidebar'),
}))
vi.mock('../src/components/thread', () => ({ Thread: stub('thread') }))
vi.mock('../src/components/mode-switcher', () => ({
  ModeSwitcher: stub('mode-switcher'),
}))
vi.mock('../src/components/credits-footer', () => ({
  MobileCreditsBar: stub('credits'),
}))
vi.mock('../src/components/open-in-new-tab-button', () => ({
  OpenInNewTabButton: stub('open-in-new-tab'),
}))
vi.mock('../src/components/knowledge-graph/ChatGraphModeSwitch', () => ({
  ChatGraphModeSwitch: stub('graph-switch'),
}))
vi.mock('../src/components/knowledge-graph/ChatKnowledgeGraphPanel', () => ({
  ChatKnowledgeGraphPanel: ({ children }: { children: React.ReactNode }) =>
    children,
  useChatGraphPanel: () => ({
    open: false,
    toggle: () => {},
    close: () => {},
    focusRequest: null,
    focusConcept: () => {},
  }),
}))
// v3-ai moved the graph panel into a chat workspace. Both shapes are mocked
// so this test holds before and after that change reaches this branch.
vi.mock('../src/components/workspace/chat-workspace-context', () => ({
  ChatWorkspaceProvider: ({ children }: { children: React.ReactNode }) =>
    children,
  useChatWorkspace: () => ({ graph: { open: false, toggle: () => {} } }),
  useOptionalChatWorkspace: () => null,
}))
vi.mock('../src/components/workspace/chat-workspace-layout', () => ({
  ChatWorkspaceLayout: ({ children }: { children: React.ReactNode }) =>
    children,
}))
vi.mock('../src/app/RuntimeProvider', () => ({
  RuntimeProvider: ({ children }: { children: React.ReactNode }) => children,
}))

import { Assistant, AssistantLayout } from '../src/components/assistant'

function render() {
  return renderToStaticMarkup(
    React.createElement(AssistantLayout, {
      chatbot: { id: 'synthetic-chatbot', name: 'Synthetic chatbot' },
      initialModeOptions: { tutor: { name: 'Tutor', description: 'Tutor' } },
      initialModeOptionsAreFallback: false,
      knowledgeGraphVisible: false,
    })
  )
}

describe('chat layout sidebar', () => {
  test('shows the sidebar and its toggle in the regular chat', () => {
    mocks.assessment = false
    const markup = render()
    expect(markup).toContain('data-testid="app-sidebar"')
    expect(markup).toContain('aria-label="chat.sidebar.openSidebar"')
  })

  test.each([
    false,
    true,
  ])('keeps data-use settings accessible in exam chat (headerless=%s)', (headerless) => {
    vi.stubGlobal('React', React)
    mocks.headerless = headerless
    mocks.assessment = true
    const markup = render()
    expect(markup).not.toContain('data-testid="app-sidebar"')
    expect(markup).not.toContain('aria-label="chat.sidebar.openSidebar"')
    expect(markup).toContain('data-testid="thread"')
    expect(markup).toContain('data-cy="chat-data-use-settings-toggle"')
  })
})

test('an incomplete assessment account gets the data disclosure before the chatbot opens', () => {
  vi.stubGlobal('React', React)
  const markup = renderToStaticMarkup(
    React.createElement(Assistant, {
      chatbot: { id: 'synthetic-chatbot', name: 'Synthetic chatbot' },
      initialModeOptions: {},
      knowledgeGraphVisible: false,
      assessment: true,
      isGuest: false,
      pwaUrl: '/',
      dataUseState: {
        complete: false,
        dataUseRevision: 0,
        researchConsent: true,
        researchChoiceRecorded: false,
        learningAnalyticsConsent: false,
        learningAnalyticsChoiceRecorded: false,
      },
    })
  )
  expect(markup).toContain('data-cy="participant-data-disclosure-data-storage"')
  expect(markup).toContain('data-cy="chat-data-use-submit"')
  expect(markup).not.toContain('data-testid="thread"')
})
