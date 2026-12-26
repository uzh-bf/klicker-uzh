import { beforeEach, describe, expect, test, vi } from 'vitest'
import { z } from 'zod'

const mocks = vi.hoisted(() => ({
  getPersonalElementGenerationContext: vi.fn(),
  listPersonalElements: vi.fn(),
  listSavedPersonalElementCandidateIds: vi.fn(),
  listDiscardedCandidateIds: vi.fn(),
  listCompletedGenerationLeaseAttemptTokens: vi.fn(),
  claimLease: vi.fn(),
  completeLease: vi.fn(),
  abortLease: vi.fn(),
  createAttemptMessage: vi.fn(),
  isPersonalCardGenerationEnabled: vi.fn(),
}))

vi.mock('../src/lib/server/personalElements/graphqlClient', () => ({
  getPersonalElementGenerationContext:
    mocks.getPersonalElementGenerationContext,
  listPersonalElements: mocks.listPersonalElements,
  listSavedPersonalElementCandidateIds:
    mocks.listSavedPersonalElementCandidateIds,
  prepareCardPlan: vi.fn(),
  validateCardCandidate: vi.fn().mockResolvedValue(true),
  listDiscardedCandidateIds: mocks.listDiscardedCandidateIds,
  listCompletedGenerationLeaseAttemptTokens:
    mocks.listCompletedGenerationLeaseAttemptTokens,
}))

vi.mock('../src/lib/server/personalElements/lease', () => ({
  claimGenerationLease: mocks.claimLease,
  completeGenerationLease: mocks.completeLease,
  abortGenerationLease: mocks.abortLease,
  createGenerationAttemptMessage: mocks.createAttemptMessage,
}))

vi.mock('../src/lib/server/personalElements/tools', () => ({
  createGenerateCardsTool: vi.fn(() => ({ execute: vi.fn() })),
  createListPersonalElementsTool: vi.fn(() => ({ execute: vi.fn() })),
  createProposeCardPlanTool: vi.fn(() => ({ execute: vi.fn() })),
  createRevisePersonalElementTool: vi.fn(() => ({ execute: vi.fn() })),
}))

vi.mock('../src/lib/server/featureFlags', () => ({
  isPersonalCardGenerationEnabled: mocks.isPersonalCardGenerationEnabled,
}))

import { createCardGeneration } from '../src/lib/server/personalElements/cardGeneration'

const retrieval = {
  sources: [
    {
      file_name: 'Lecture 1',
      chunks: [{ chunk_id: 'chunk-1', content: 'Synthetic evidence.' }],
    },
  ],
}

const emptyRetrieval = { sources: [] }

function createPrisma() {
  return {
    course: { findUnique: vi.fn().mockResolvedValue({ language: 'en' }) },
    chatMessage: {
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  } as never
}

async function createSetup({
  hasGenerationCredits = true,
  offered = true,
  baseTools = {
    KB_doc_query: {
      description: 'Search course material.',
      inputSchema: z.object({ query: z.string() }),
      execute: vi.fn(),
    },
  },
}: {
  hasGenerationCredits?: boolean
  offered?: boolean
  baseTools?: Record<string, never> | Record<string, object>
} = {}) {
  const result = await createCardGeneration({
    prisma: createPrisma(),
    participantId: 'participant-1',
    chatbotId: 'chatbot-1',
    courseId: 'course-1',
    threadId: 'thread-1',
    activeBranchLeafId: null,
    attemptParentMessageId: 'user-1',
    assistantMessageId: 'assistant-1',
    threadHistory: [],
    baseTools: baseTools as never,
    offered,
    model: {} as never,
    latestUserContent: 'Explain CAPM',
    hasGenerationCredits: async () => hasGenerationCredits,
    calculateNestedCost: () => 0,
  })
  if (!result.ok) throw new Error(result.error)
  return result
}

function retrievedStep() {
  return {
    toolResults: [
      { type: 'tool-result', toolName: 'KB_doc_query', result: retrieval },
    ],
  }
}

function failedRetrievalStep() {
  return {
    toolResults: [
      {
        type: 'tool-result',
        toolName: 'KB_doc_query',
        result: emptyRetrieval,
      },
    ],
  }
}

function responseTypeStep(responseType: 'answer' | 'card_plan') {
  return {
    toolResults: [
      {
        type: 'tool-result',
        toolName: 'select_response_type',
        result: { responseType },
      },
    ],
  }
}

describe('retrieval protocol state machine', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.listPersonalElements.mockResolvedValue([])
    mocks.getPersonalElementGenerationContext.mockResolvedValue({
      courseLanguage: 'en',
      existingTitles: [],
    })
    mocks.listSavedPersonalElementCandidateIds.mockResolvedValue([])
    mocks.listDiscardedCandidateIds.mockResolvedValue([])
    mocks.listCompletedGenerationLeaseAttemptTokens.mockResolvedValue([])
    mocks.claimLease.mockResolvedValue({
      id: 'lease-1',
      attemptToken: 'assistant-1',
    })
    mocks.completeLease.mockResolvedValue(true)
    mocks.abortLease.mockResolvedValue(true)
    mocks.createAttemptMessage.mockResolvedValue(undefined)
    mocks.isPersonalCardGenerationEnabled.mockResolvedValue(true)
  })

  test('leaves the first and failed retrieval steps to the chat route', async () => {
    const setup = await createSetup()

    expect(setup.prepareStep({ stepNumber: 0, steps: [] })).toBeNull()
    expect(
      setup.prepareStep({ stepNumber: 1, steps: [failedRetrievalStep()] })
    ).toBeNull()
  })

  test('forces the response type, then a plan only when it selects card_plan', async () => {
    const setup = await createSetup()

    expect(
      setup.prepareStep({ stepNumber: 1, steps: [retrievedStep()] })
    ).toEqual({
      activeTools: ['select_response_type'],
      toolChoice: { type: 'tool', toolName: 'select_response_type' },
    })
    expect(
      setup.prepareStep({
        stepNumber: 2,
        steps: [retrievedStep(), responseTypeStep('card_plan')],
      })
    ).toEqual({
      activeTools: ['propose_card_plan'],
      toolChoice: { type: 'tool', toolName: 'propose_card_plan' },
    })
    expect(
      setup.prepareStep({
        stepNumber: 2,
        steps: [retrievedStep(), responseTypeStep('answer')],
      })
    ).toBeNull()
  })

  test.each([
    'propose_card_plan',
    'revise_personal_element',
  ])('ends the turn on %s', async (toolName) => {
    const setup = await createSetup()

    expect(
      setup.stopWhen.some((condition) =>
        condition({ steps: [{ toolCalls: [{ toolName }] }] } as never)
      )
    ).toBe(true)
  })

  test.each([
    ['the flag is off', {}, false],
    ['no credits are left', { hasGenerationCredits: false }, true],
    ['the turn does not offer cards', { offered: false }, true],
    ['there is no retrieval tool', { baseTools: {} }, true],
  ])('adds nothing to the turn when %s', async (_, options, enabled) => {
    mocks.isPersonalCardGenerationEnabled.mockResolvedValue(enabled)
    const setup = await createSetup(options)

    expect(setup).toMatchObject({
      active: false,
      tools: {},
      instructions: '',
      turnContext: '',
      forcedOnlyToolNames: [],
      extraSteps: 0,
      stopWhen: [],
    })
    expect(
      setup.prepareStep({ stepNumber: 1, steps: [retrievedStep()] })
    ).toBeNull()
    expect(mocks.getPersonalElementGenerationContext).not.toHaveBeenCalled()
  })

  test('adds nothing when the participant may not own cards', async () => {
    mocks.getPersonalElementGenerationContext.mockRejectedValue(
      new Error('Forbidden')
    )

    expect((await createSetup()).active).toBe(false)
  })
})
