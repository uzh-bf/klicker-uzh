import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useChatResponse } from '../src/hooks/useChatResponse'
import {
  setPendingDocumentPages,
  takePendingDocumentPages,
} from '../src/lib/attachments/attachmentState'
import {
  buildDocumentBlock,
  parseMessageDocuments,
} from '../src/lib/attachments/documentText'

const { mockUseChatContextStore, mockUseChatStore, modelCapability } =
  vi.hoisted(() => ({
    // The real store is a zustand store, so the stand-in carries the same
    // subscribe/getState surface the context hook reads at import time.
    mockUseChatContextStore: Object.assign(vi.fn(), {
      subscribe: vi.fn(),
      getState: vi.fn(() => ({ context: null, parentOrigin: null })),
    }),
    modelCapability: { readsPages: false },
    mockUseChatStore: Object.assign(vi.fn(), {
      getState: vi.fn(),
      setState: vi.fn(),
    }),
  }))

const loadCreditsMock = vi.fn().mockResolvedValue(undefined)

vi.mock('next/navigation', () => ({
  useParams: () => ({ chatbotId: 'chatbot-1' }),
}))

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}))

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react')

  return {
    ...actual,
    useCallback: <T extends (...args: any[]) => any>(fn: T) => fn,
    useRef: <T>(initialValue: T) => ({ current: initialValue }),
  }
})

vi.mock('../src/lib/utils/chatUtils', () => ({
  generateId: () => 'assistant-message-id',
}))

vi.mock('../src/stores/settingsStore', () => ({
  selectModelReadsDocumentPages: () => modelCapability.readsPages,
  useSettingsStore: (selector?: (state: any) => unknown) => {
    const state = { loadCredits: loadCreditsMock, modelOptions: [] }
    return selector ? selector(state) : state
  },
}))

vi.mock('../src/stores/chatStore', () => ({
  useChatStore: mockUseChatStore,
}))

vi.mock('../src/stores/chatContextStore', () => ({
  useChatContextStore: mockUseChatContextStore,
}))

type MockThread = {
  id: string
  messages: any[]
  allMessages?: any[]
  isRunning?: boolean
  replyContextLimited?: boolean
}

type MockState = {
  threads: MockThread[]
  ensureFullImageAttachments: ReturnType<typeof vi.fn>
}

let storeState: MockState

function createStreamingResponse(lines: string[]) {
  const encoder = new TextEncoder()

  return {
    ok: true,
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(`${lines.join('\n')}\n`))
        controller.close()
      },
    }),
  }
}

describe('useChatResponse attachment hydration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    modelCapability.readsPages = false

    storeState = {
      threads: [
        {
          id: 'thread-1',
          messages: [],
          allMessages: [],
          isRunning: false,
        },
      ],
      ensureFullImageAttachments: vi.fn(),
    }

    mockUseChatContextStore.mockReset()
    mockUseChatContextStore.mockImplementation((selector: any) =>
      selector({ context: null })
    )

    mockUseChatStore.mockReset()
    mockUseChatStore.mockReturnValue(undefined)
    mockUseChatStore.getState.mockImplementation(() => storeState)
    mockUseChatStore.setState.mockImplementation((updater: any) => {
      const partial =
        typeof updater === 'function' ? updater(storeState) : updater

      storeState = {
        ...storeState,
        ...partial,
      }
    })

    loadCreditsMock.mockClear()
  })

  test.each([
    99, 100, 101,
  ])('bounds %i reply messages without changing saved history', async (count) => {
    const messages = Array.from({ length: count }, (_, index) => ({
      id: `history-${index}`,
      role:
        index % 2 === 0 || index === count - 1
          ? ('user' as const)
          : ('assistant' as const),
      content: [{ type: 'text' as const, text: `synthetic-${index}` }],
      parentId: index === 0 ? null : `history-${index - 1}`,
    }))
    storeState.threads[0]!.messages = messages
    storeState.threads[0]!.allMessages = messages
    const saved = structuredClone(messages)
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse(['data: {"type":"finish"}', 'data: [DONE]'])
      )
    vi.stubGlobal('fetch', fetchSpy)
    await useChatResponse('model-1', 'chat', 'none').generateChatResponse(
      messages,
      'thread-1'
    )
    const request = JSON.parse(fetchSpy.mock.calls[0]![1].body)
    expect(request.messages.length).toBeLessThanOrEqual(100)
    expect(request.messages[0].role).toBe('user')
    expect(request.messages.at(-1).id).toBe(messages.at(-1)!.id)
    expect(request.parentId).toBe(messages.at(-1)!.parentId)
    expect(storeState.threads[0]!.allMessages?.slice(0, -1)).toEqual(saved)
    expect(storeState.threads[0]!.allMessages?.at(-1)).toMatchObject({
      id: request.assistantMessageId,
      role: 'assistant',
      parentId: messages.at(-1)!.id,
    })
    expect(storeState.threads[0]!.replyContextLimited).toBe(count > 100)
  })

  test('limits serialized history by bytes while preserving the current question and complete exchanges', async () => {
    const messages = Array.from({ length: 25 }, (_, index) => ({
      id: `large-${index}`,
      role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: [{ type: 'text' as const, text: '界'.repeat(300000) }],
    }))
    storeState.threads[0]!.allMessages = messages
    const saved = structuredClone(messages)
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(createStreamingResponse(['data: {"type":"finish"}']))
    vi.stubGlobal('fetch', fetchSpy)
    await useChatResponse('model-1', 'chat', 'none').generateChatResponse(
      messages,
      'thread-1'
    )
    const request = JSON.parse(fetchSpy.mock.calls[0]![1].body)
    expect(
      new TextEncoder().encode(JSON.stringify(request.messages)).byteLength
    ).toBeLessThanOrEqual(16 * 1024 * 1024)
    expect(request.messages[0].role).toBe('user')
    expect(request.messages.at(-1).content).toBe(
      messages.at(-1)!.content[0]!.text
    )
    expect(storeState.threads[0]!.allMessages?.slice(0, -1)).toEqual(saved)
    expect(storeState.threads[0]!.allMessages?.at(-1)).toMatchObject({
      id: request.assistantMessageId,
      role: 'assistant',
      parentId: messages.at(-1)!.id,
    })
    expect(storeState.threads[0]!.replyContextLimited).toBe(true)
  })

  test.each([
    '',
    'https://chat-api.example.test',
  ])('preserves tool-only replay for the selected origin %s', async (chatApiUrl) => {
    vi.stubGlobal('document', {
      documentElement: { dataset: { chatApiUrl } },
    })
    const messages = [
      {
        id: 'question',
        role: 'user' as const,
        content: [{ type: 'text' as const, text: 'synthetic' }],
      },
      {
        id: 'tool',
        role: 'assistant' as const,
        content: [
          {
            type: 'tool-call' as const,
            toolCallId: 'call',
            toolName: 'retrieve',
            result: { content: [] },
          },
        ],
      },
      {
        id: 'follow-up',
        role: 'user' as const,
        content: [{ type: 'text' as const, text: 'synthetic follow-up' }],
      },
    ]
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"start","messageMetadata":{"contextOmittedMessages":2}}',
          'data: {"type":"finish","messageMetadata":{"contextOmittedMessages":2}}',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)
    await useChatResponse('model-1', 'chat', 'none').generateChatResponse(
      messages,
      'thread-1'
    )
    const request = JSON.parse(fetchSpy.mock.calls[0]![1].body)
    expect(fetchSpy.mock.calls[0]![0]).toBe(
      `${chatApiUrl}/api/chatbots/chatbot-1/chat`
    )
    expect(request.messages).toEqual([
      { id: 'question', role: 'user', content: 'synthetic' },
      ...(chatApiUrl ? [{ id: 'tool', role: 'assistant', content: '' }] : []),
      { id: 'follow-up', role: 'user', content: 'synthetic follow-up' },
    ])
    expect(storeState.threads[0]!.replyContextLimited).toBe(true)
  })

  test.each([
    'absent',
    'evicted',
    'present',
  ])('keeps page-review claims accurate after image hydration with an %s page cache', async (cache) => {
    modelCapability.readsPages = true
    const id = 'document-retry'
    const pages = ['data:image/jpeg;base64,synthetic-page']
    const otherIds = [
      'newer-document-1',
      'newer-document-2',
      'newer-document-3',
    ]
    if (cache !== 'absent') setPendingDocumentPages(id, pages)
    if (cache === 'evicted')
      otherIds.forEach((otherId) => setPendingDocumentPages(otherId, pages))
    const message = {
      id,
      role: 'user',
      parentId: null,
      content: [
        {
          type: 'text',
          text: buildDocumentBlock({
            name: 'synthetic.pdf',
            text: 'Synthetic document body',
            pages: 1,
            shortened: false,
            visualReview: 'reviewed',
          }),
        },
      ],
      imageAttachments: [
        {
          id: 'image-1',
          type: 'image',
          position: 0,
          imagePreviewBase64: 'preview-image',
          hasFullImage: false,
        },
      ],
    }
    storeState.threads = [
      { id: 'thread-1', messages: [message], allMessages: [message] },
    ]
    storeState.ensureFullImageAttachments.mockResolvedValue({
      ...message,
      imageAttachments: [
        {
          ...message.imageAttachments[0],
          imageBase64: 'full-image',
          hasFullImage: true,
        },
      ],
    })
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"synthetic answer"}',
          'data: {"type":"finish"}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)
    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )
    try {
      await generateChatResponse([message] as any, 'thread-1')
      const body = JSON.parse(fetchSpy.mock.calls[0][1].body)
      expect(body.images).toEqual(['full-image'])
      expect(body.documentPages).toEqual(
        cache === 'present' ? pages : undefined
      )
      const expected = {
        text: 'Synthetic document body',
        visualReview: cache === 'present' ? 'reviewed' : 'skipped',
      }
      expect(
        parseMessageDocuments(body.messages[0].content).documents[0]
      ).toMatchObject(expected)
      for (const messages of [
        storeState.threads[0]!.messages,
        storeState.threads[0]!.allMessages!,
      ]) {
        const stored = messages.find((item: any) => item.id === id)
        expect(
          parseMessageDocuments(stored.content[0].text).documents[0]
        ).toMatchObject(expected)
        expect(stored.imageAttachments[0]).toMatchObject({
          imageBase64: 'full-image',
          hasFullImage: true,
        })
      }
    } finally {
      ;[id, ...otherIds].forEach(takePendingDocumentPages)
    }
  })

  test('ignores SSE keepalive comments without warnings', async () => {
    const message = {
      id: 'message-1',
      role: 'user',
      parentId: null,
      content: [{ type: 'text', text: 'hello' }],
    }
    storeState.threads = [
      { id: 'thread-1', messages: [message], allMessages: [message] },
    ]
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          createStreamingResponse([
            ': keepalive',
            '',
            'data: {"type":"text-delta","delta":"synthetic answer"}',
            ': keepalive',
            'data: {"type":"finish"}',
            'data: [DONE]',
          ])
        )
    )
    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse([message] as any, 'thread-1')

    expect(warnSpy).not.toHaveBeenCalledWith(
      'Failed to parse stream line:',
      expect.anything(),
      expect.anything()
    )
    const answer = storeState.threads[0]!.messages.find(
      (item: any) => item.role === 'assistant'
    )
    expect(JSON.stringify(answer?.content)).toContain('synthetic answer')
  })

  test('hydrates a historical preview-only trigger message before submit', async () => {
    storeState.threads = [
      {
        id: 'thread-1',
        messages: [
          {
            id: 'message-1',
            role: 'user',
            content: [{ type: 'text', text: 'retry this' }],
            parentId: null,
            imageAttachments: [
              {
                id: 'att-1',
                type: 'image' as const,
                position: 0,
                imagePreviewBase64: 'preview-1',
                imageDescription: 'attachment',
                hasFullImage: false,
              },
            ],
          },
        ],
        allMessages: [
          {
            id: 'message-1',
            role: 'user',
            content: [{ type: 'text', text: 'retry this' }],
            parentId: null,
            imageAttachments: [
              {
                id: 'att-1',
                type: 'image' as const,
                position: 0,
                imagePreviewBase64: 'preview-1',
                imageDescription: 'attachment',
                hasFullImage: false,
              },
            ],
          },
        ],
        isRunning: false,
      },
    ]

    const hydratedMessage = {
      id: 'message-1',
      role: 'user',
      content: [{ type: 'text', text: 'retry this' }],
      parentId: null,
      imageAttachments: [
        {
          id: 'att-1',
          type: 'image' as const,
          position: 0,
          imageBase64: 'full-1',
          imagePreviewBase64: 'preview-1',
          imageDescription: 'attachment',
          hasFullImage: true,
        },
      ],
    }

    storeState.ensureFullImageAttachments.mockResolvedValue(hydratedMessage)

    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"hello"}',
          'data: {"type":"finish","messageMetadata":{"chatMode":"chat","modelId":"model-1","reasoningEffort":"medium"}}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'message-1',
          role: 'user',
          content: [{ type: 'text', text: 'retry this' }],
          parentId: null,
          imageAttachments: [
            {
              id: 'att-1',
              type: 'image' as const,
              position: 0,
              imagePreviewBase64: 'preview-1',
              imageDescription: 'attachment',
              hasFullImage: false,
            },
          ],
        },
      ] as any,
      'thread-1'
    )

    expect(storeState.ensureFullImageAttachments).toHaveBeenCalledWith(
      'chatbot-1',
      'thread-1',
      'message-1'
    )
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toMatchObject({
      images: ['full-1'],
    })
    expect(storeState.threads[0]?.messages[0]).toMatchObject({
      id: 'message-1',
      imageAttachments: [
        {
          id: 'att-1',
          imageBase64: 'full-1',
          imagePreviewBase64: 'preview-1',
          imageDescription: 'attachment',
          hasFullImage: true,
        },
      ],
    })
    expect(storeState.threads[0]?.allMessages?.[0]).toMatchObject({
      id: 'message-1',
      imageAttachments: [
        {
          id: 'att-1',
          imageBase64: 'full-1',
          imagePreviewBase64: 'preview-1',
          imageDescription: 'attachment',
          hasFullImage: true,
        },
      ],
    })
  })

  test('hydrates edited messages using their persisted attachment source id', async () => {
    storeState.ensureFullImageAttachments.mockResolvedValue({
      id: 'edited-message-id',
      role: 'user',
      content: [{ type: 'text', text: 'retry this' }],
      parentId: null,
      attachmentSourceMessageId: 'persisted-message-1',
      imageAttachments: [
        {
          id: 'att-1',
          type: 'image' as const,
          position: 0,
          imageBase64: 'full-1',
          imagePreviewBase64: 'preview-1',
          imageDescription: 'attachment',
          hasFullImage: true,
        },
      ],
    })

    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"hello"}',
          'data: {"type":"finish","messageMetadata":{"chatMode":"chat","modelId":"model-1","reasoningEffort":"medium"}}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'edited-message-id',
          role: 'user',
          content: [{ type: 'text', text: 'retry this' }],
          parentId: null,
          attachmentSourceMessageId: 'persisted-message-1',
          imageAttachments: [
            {
              id: 'att-1',
              type: 'image' as const,
              position: 0,
              imagePreviewBase64: 'preview-1',
              imageDescription: 'attachment',
              hasFullImage: false,
            },
          ],
        },
      ] as any,
      'thread-1'
    )

    expect(storeState.ensureFullImageAttachments).toHaveBeenCalledWith(
      'chatbot-1',
      'thread-1',
      'edited-message-id',
      'persisted-message-1'
    )
  })

  test('sends embedded chat context with the chat request', async () => {
    const context = {
      version: 1,
      source: 'pwa',
      surface: 'practice-quiz',
      locale: 'en',
      courseId: 'course-1',
      activity: { type: 'practiceQuiz', id: 'quiz-1' },
      question: {
        stackId: '10',
        elementInstanceId: 20,
        type: 'SC',
        contentPreview: 'What is opportunity cost?',
        currentStep: 1,
        totalSteps: 3,
      },
    }
    mockUseChatContextStore.mockImplementation((selector: any) =>
      selector({ context })
    )

    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"hello"}',
          'data: {"type":"finish","messageMetadata":{"chatMode":"chat","modelId":"model-1","reasoningEffort":"medium"}}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'message-1',
          role: 'user',
          content: [{ type: 'text', text: 'help me' }],
          parentId: null,
        },
      ] as any,
      'thread-1'
    )

    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toMatchObject({
      chatContext: context,
    })
  })

  test('same-session local full images are sent directly without hydration', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"hello"}',
          'data: {"type":"finish","messageMetadata":{"chatMode":"chat","modelId":"model-1","reasoningEffort":"medium"}}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'local-message-1',
          role: 'user',
          content: [{ type: 'text', text: 'retry this' }],
          parentId: null,
          imageAttachments: [
            {
              type: 'image' as const,
              position: 0,
              imageBase64: 'full-local-1',
              imagePreviewBase64: 'preview-local-1',
              hasFullImage: true,
            },
          ],
        },
      ] as any,
      'thread-1'
    )

    expect(storeState.ensureFullImageAttachments).not.toHaveBeenCalled()
    expect(JSON.parse(fetchSpy.mock.calls[0][1].body)).toMatchObject({
      images: ['full-local-1'],
    })
  })

  test('failed hydration keeps attachments intact and aborts instead of submitting', async () => {
    storeState.ensureFullImageAttachments.mockResolvedValue({
      id: 'message-1',
      role: 'user',
      content: [{ type: 'text', text: 'retry this' }],
      parentId: null,
      imageAttachments: [
        {
          id: 'att-1',
          type: 'image' as const,
          position: 0,
          imagePreviewBase64: 'preview-1',
          imageDescription: 'attachment',
          hasFullImage: false,
        },
      ],
    })

    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const messagesToSend = [
      {
        id: 'message-1',
        role: 'user',
        content: [{ type: 'text', text: 'retry this' }],
        parentId: null,
        imageAttachments: [
          {
            id: 'att-1',
            type: 'image' as const,
            position: 0,
            imagePreviewBase64: 'preview-1',
            imageDescription: 'attachment',
            hasFullImage: false,
          },
        ],
      },
    ]

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(messagesToSend as any, 'thread-1')

    expect(storeState.ensureFullImageAttachments).toHaveBeenCalledWith(
      'chatbot-1',
      'thread-1',
      'message-1'
    )
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(messagesToSend[0]?.imageAttachments).toEqual([
      {
        id: 'att-1',
        type: 'image',
        position: 0,
        imagePreviewBase64: 'preview-1',
        imageDescription: 'attachment',
        hasFullImage: false,
      },
    ])
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('could not be loaded')
    )
  })

  test('network-level send failure shows a localized error bubble instead of failing silently', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchSpy = vi.fn().mockRejectedValue(new Error('network down'))
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'message-1',
          role: 'user',
          content: [{ type: 'text', text: 'hello' }],
          parentId: null,
        },
      ] as any,
      'thread-1'
    )

    const messages = storeState.threads[0]?.messages ?? []
    expect(messages).toHaveLength(2)
    expect(messages[1]).toMatchObject({
      id: 'assistant-message-id',
      role: 'assistant',
      content: [
        {
          type: 'data',
          name: 'chat-error',
          data: {
            errorLabel: 'chat.response.errorLabel',
            message: 'chat.response.networkError',
          },
        },
      ],
    })
  })

  test('a stream error part stops the read loop cleanly instead of stacking a connection-interrupted suffix', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"partial answer"}',
          'data: {"type":"error","errorText":"boom"}',
          'data: {"type":"text-delta","delta":" should not be appended"}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'message-1',
          role: 'user',
          content: [{ type: 'text', text: 'hello' }],
          parentId: null,
        },
      ] as any,
      'thread-1'
    )

    const finalMessage = storeState.threads[0]?.messages.at(-1)
    const content = finalMessage?.content as Array<{
      type: string
      text?: string
      name?: string
      data?: { errorLabel: string; message: string }
    }>

    // exactly one error part landed — the interrupted-connection suffix must
    // not also stack on top of it
    const errorParts = content.filter(
      (part) =>
        part.type === 'data' &&
        part.name === 'chat-error' &&
        part.data?.message === 'chat.response.genericError'
    )
    expect(errorParts).toHaveLength(1)

    const interruptedParts = content.filter((part) =>
      part.text?.includes('chat.response.connectionInterrupted')
    )
    expect(interruptedParts).toHaveLength(0)

    // the partial answer that streamed before the error must remain visible
    expect(
      content.some(
        (part) => part.type === 'text' && part.text === 'partial answer'
      )
    ).toBe(true)

    // the text-delta received after the error part must not have been
    // processed, and must not have been duplicated after the error block
    // either (see the `!hasStreamError` guard on the finalize-text step)
    expect(
      content.some((part) => part.text?.includes('should not be appended'))
    ).toBe(false)
    expect(content.filter((part) => part.type === 'text')).toHaveLength(1)
  })

  test('a non-ok response shows the localized error as a distinct data part, not markdown', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'boom' }),
    })
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'message-1',
          role: 'user',
          content: [{ type: 'text', text: 'hello' }],
          parentId: null,
        },
      ] as any,
      'thread-1'
    )

    const messages = storeState.threads[0]?.messages ?? []
    expect(messages[1]).toMatchObject({
      role: 'assistant',
      content: [
        {
          type: 'data',
          name: 'chat-error',
          data: {
            errorLabel: 'chat.response.errorLabel',
            message: 'chat.response.genericError',
          },
        },
      ],
    })
  })

  test('a truncated response (finishReason "length") appends the localized truncation notice', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"a long answer"}',
          'data: {"type":"finish","messageMetadata":{"finishReason":"length"}}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'message-1',
          role: 'user',
          content: [{ type: 'text', text: 'hello' }],
          parentId: null,
        },
      ] as any,
      'thread-1'
    )

    const finalMessage = storeState.threads[0]?.messages.at(-1)
    const content = finalMessage?.content as Array<{
      type: string
      text?: string
    }>

    const truncationPart = content.find((part) =>
      part.text?.includes('chat.response.truncated')
    )
    expect(truncationPart).toBeDefined()
    // the hardcoded English literal this replaces must be gone
    expect(
      content.some((part) => part.text?.includes('Response truncated'))
    ).toBe(false)
  })

  for (const regenerate of [false, true]) {
    test(`refreshes the credit balance once the ${regenerate ? 'regenerated' : 'new'} answer has finished`, async () => {
      // The balance view reads the store that `loadCredits` fills, so the
      // refetch must start only after the answer (and its server-side charge)
      // has finished streaming. Record what the thread looked like at that
      // moment; an expect inside the mock would be swallowed by the hook.
      let messagesAtRefresh: unknown[] | undefined
      loadCreditsMock.mockImplementationOnce(async () => {
        messagesAtRefresh = JSON.parse(
          JSON.stringify(storeState.threads[0]?.messages ?? [])
        )
      })
      const fetchSpy = vi
        .fn()
        .mockResolvedValue(
          createStreamingResponse([
            'data: {"type":"text-delta","delta":"finished answer"}',
            'data: {"type":"finish","messageMetadata":{"finishReason":"stop","creditsUsed":0.02}}',
            'data: [DONE]',
          ])
        )
      vi.stubGlobal('fetch', fetchSpy)

      const { generateChatResponse } = useChatResponse(
        'model-1',
        'chat',
        'medium'
      )

      await generateChatResponse(
        [
          {
            id: 'message-1',
            role: 'user',
            content: [{ type: 'text', text: 'hello' }],
            parentId: null,
          },
        ] as any,
        'thread-1',
        regenerate ? { allowRegeneration: true } : undefined
      )

      expect(loadCreditsMock).toHaveBeenCalledTimes(1)
      expect(loadCreditsMock).toHaveBeenCalledWith('chatbot-1')
      expect(JSON.stringify(messagesAtRefresh)).toContain('finished answer')
      expect(JSON.stringify(messagesAtRefresh)).toContain('"creditsUsed":0.02')
    })
  }

  test('an aborted request writes the stopped turn to both message arrays after the cancel resync', async () => {
    const fetchSpy = vi.fn().mockRejectedValue(
      Object.assign(new Error('The user aborted a request.'), {
        name: 'AbortError',
      })
    )
    vi.stubGlobal('fetch', fetchSpy)

    const userMessage = {
      id: 'message-1',
      role: 'user',
      content: [{ type: 'text', text: 'hello' }],
      parentId: null,
    }
    storeState.threads[0]!.messages = [userMessage]
    storeState.threads[0]!.allMessages = [userMessage]

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse([userMessage] as any, 'thread-1')

    // The stopped-turn write is intentionally deferred one macrotask past
    // assistant-ui's own cancel resync; nothing may land synchronously.
    const messagesBeforeFlush = storeState.threads[0]?.messages ?? []
    expect(
      messagesBeforeFlush.some((message) => message.role === 'assistant')
    ).toBe(false)

    await new Promise((resolve) => setTimeout(resolve, 0))

    // `by` marks the stop as deliberate; the persisted marker never has it.
    const stoppedTurn = {
      role: 'assistant',
      content: [
        { type: 'data', name: 'chat-stopped', data: { by: 'participant' } },
      ],
    }
    expect(storeState.threads[0]?.messages).toEqual([
      expect.objectContaining({ id: 'message-1' }),
      expect.objectContaining(stoppedTurn),
    ])
    expect(storeState.threads[0]?.allMessages).toEqual([
      expect.objectContaining({ id: 'message-1' }),
      expect.objectContaining(stoppedTurn),
    ])
  })

  test('assistant turns without text are excluded from the request body', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValue(
        createStreamingResponse([
          'data: {"type":"text-delta","delta":"hi"}',
          'data: {"type":"finish","messageMetadata":{}}',
          'data: [DONE]',
        ])
      )
    vi.stubGlobal('fetch', fetchSpy)

    const { generateChatResponse } = useChatResponse(
      'model-1',
      'chat',
      'medium'
    )

    await generateChatResponse(
      [
        {
          id: 'message-1',
          role: 'user',
          content: [{ type: 'text', text: 'first question' }],
          parentId: null,
        },
        {
          id: 'assistant-stopped',
          role: 'assistant',
          content: [{ type: 'data', name: 'chat-stopped', data: {} }],
          parentId: 'message-1',
        },
        {
          id: 'message-2',
          role: 'user',
          content: [{ type: 'text', text: 'second question' }],
          parentId: 'assistant-stopped',
        },
      ] as any,
      'thread-1'
    )

    const body = JSON.parse(fetchSpy.mock.calls[0][1].body)
    expect(body.messages.map((message: { id: string }) => message.id)).toEqual([
      'message-1',
      'message-2',
    ])
  })

  describe('empty completed responses', () => {
    test.each([
      false,
      true,
    ])('classifies tool output by receipt, completed=%s', async (completed) => {
      const events = [
        { type: 'tool-input-start', toolCallId: 'call-1', toolName: 'search' },
        { type: 'tool-input-available', toolCallId: 'call-1', input: {} },
        ...(completed
          ? [
              {
                type: 'tool-output-available',
                toolCallId: 'call-1',
                output: [],
              },
            ]
          : []),
        { type: 'finish', messageMetadata: { finishReason: 'length' } },
      ]
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            createStreamingResponse(
              events.map((event) => `data: ${JSON.stringify(event)}`)
            )
          )
      )
      const { generateChatResponse } = useChatResponse(
        'auto',
        'explainer',
        'none'
      )
      await generateChatResponse(
        [
          {
            id: 'question',
            role: 'user',
            content: [{ type: 'text', text: 'Synthetic request' }],
          },
        ] as any,
        'thread-1'
      )
      const content = storeState.threads[0]?.messages.at(-1)?.content
      expect(
        content.some(
          (part: any) => part.type === 'data' && part.name === 'chat-error'
        )
      ).toBe(!completed)
      expect((storeState.threads[0] as any).lastRunOutcome).toBe(
        completed ? 'completed' : 'error'
      )
      if (completed) expect(content[0].result).toEqual([])
      else expect(content.some((part: any) => part.type === 'text')).toBe(false)
    })

    test.each([
      'stop',
      'length',
    ])('retains retry state for reasoning-only %s finish', async (finishReason) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            createStreamingResponse([
              'data: {"type":"reasoning-delta","delta":""}',
              `data: {"type":"finish","messageMetadata":{"finishReason":"${finishReason}"}}`,
              'data: [DONE]',
            ])
          )
      )
      const { generateChatResponse } = useChatResponse(
        'auto',
        'explainer',
        'none'
      )
      await generateChatResponse(
        [
          {
            id: 'question',
            role: 'user',
            content: [{ type: 'text', text: 'Synthetic request' }],
          },
        ] as any,
        'thread-1'
      )
      const content = storeState.threads[0]?.messages.at(-1)?.content
      expect(content).toEqual([
        { type: 'data', name: 'chat-error', data: { code: 'EMPTY_RESPONSE' } },
      ])
      expect((storeState.threads[0] as any).lastRunOutcome).toBe('error')
    })
  })
})
