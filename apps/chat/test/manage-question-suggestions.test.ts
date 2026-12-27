import type {
  ManageQuestionSuggestionsRequest,
  ManageTalkingPointsRequest,
} from '@klicker-uzh/types'
import { MockLanguageModelV4 } from 'ai/test'
import { describe, expect, test } from 'vitest'
import {
  suggestForQuestion,
  suggestTalkingPoints,
} from '@/src/services/manageSuggestionGeneration'

const request: ManageQuestionSuggestionsRequest = {
  task: 'question',
  type: 'MC',
  content: 'Which positions belong to the assets?',
  explanation: null,
  options: [
    { text: 'Cash', correct: true },
    { text: 'Equity', correct: false },
  ],
  instruction: null,
}

function modelReturning(toolName: string, input: unknown) {
  return new MockLanguageModelV4({
    doGenerate: {
      content: [
        {
          type: 'tool-call',
          toolCallId: 'submit',
          toolName,
          input: JSON.stringify(input),
        },
      ],
      finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    },
  })
}

const submission = {
  distractors: [
    ' equity ',
    'Provisions',
    'provisions',
    '',
    'Loans',
    'A',
    'B',
  ].map((text) => ({ text, feedback: ' Wrong. ' })),
  feedbacks: [
    { option: 2, text: ' Equity is a source of funds. ' },
    { option: 1, text: '' },
    { option: 7, text: 'Unknown option' },
  ],
  explanation: ' ',
}

describe('question suggestions', () => {
  test('keeps only new distractors and feedback on known options', async () => {
    const model = modelReturning('submit_question_suggestions', submission)

    expect(await suggestForQuestion(request, { model })).toEqual({
      distractors: ['Provisions', 'Loans', 'A'].map((text) => ({
        text,
        feedback: 'Wrong.',
      })),
      feedbacks: [{ option: 1, text: 'Equity is a source of funds.' }],
      explanation: null,
    })
    // the question must not reach the model as an instruction
    const [system, user] = model.doGenerateCalls[0]!.prompt
    expect(system?.role).toBe('system')
    expect(JSON.stringify(system)).not.toContain(request.content)
    expect(user?.role).toBe('user')
    expect(JSON.stringify(user)).toContain(request.content)
  })

  test('respects the four statements of KPRIM questions', async () => {
    const options = ['1', '2', '3', '4'].map((text) => ({
      text,
      correct: true,
    }))
    const suggest = async (count: number) =>
      (
        await suggestForQuestion(
          { ...request, type: 'KPRIM', options: options.slice(0, count) },
          { model: modelReturning('submit_question_suggestions', submission) }
        )
      ).distractors.length

    expect(await suggest(3)).toBe(1)
    expect(await suggest(4)).toBe(0)
  })

  test('rejects a malformed answer of the model', async () => {
    await expect(
      suggestForQuestion(request, {
        model: modelReturning('submit_question_suggestions', { feedbacks: 1 }),
      })
    ).rejects.toThrow()
  })
})

describe('talking points', () => {
  const results: ManageTalkingPointsRequest = {
    task: 'talkingPoints',
    type: 'SC',
    content: request.content,
    explanation: null,
    totalAnswers: 3,
    options: [
      { text: 'Cash', correct: true, count: 1 },
      { text: 'Equity', correct: false, count: 2 },
    ],
  }

  test('gives the model shares and returns at most three points', async () => {
    const model = modelReturning('submit_talking_points', {
      talkingPoints: [' ', ' A ', 'B', 'C', 'D'],
      followUpQuestion: ' ',
    })

    expect(await suggestTalkingPoints(results, { model })).toEqual({
      talkingPoints: ['A', 'B', 'C'],
      followUpQuestion: null,
    })
    const [message] = model.doGenerateCalls[0]!.prompt.filter(
      ({ role }) => role === 'user'
    )
    const [part] = message!.content as { text: string }[]
    expect(JSON.parse(part!.text).options).toEqual([
      { text: 'Cash', correct: true, count: 1, percent: 33 },
      { text: 'Equity', correct: false, count: 2, percent: 67 },
    ])
  })

  test('fails when the model has no point to make', async () => {
    await expect(
      suggestTalkingPoints(results, {
        model: modelReturning('submit_talking_points', {
          talkingPoints: [''],
          followUpQuestion: null,
        }),
      })
    ).rejects.toThrow()
  })
})
