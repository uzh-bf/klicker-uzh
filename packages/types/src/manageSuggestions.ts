/** Contract of the one-shot suggestions that the Manage app requests from Chat. */

export const MANAGE_SUGGESTION_CONTENT_MAX_LENGTH = 20_000
export const MANAGE_SUGGESTION_OPTION_MAX_LENGTH = 5_000
export const MANAGE_SUGGESTION_MAX_OPTIONS = 20
export const MANAGE_SUGGESTION_INSTRUCTION_MAX_LENGTH = 500
export const MANAGE_SUGGESTION_MAX_DISTRACTORS = 3
export const MANAGE_SUGGESTION_MAX_TAGS = 500
export const KPRIM_OPTION_COUNT = 4

export type ManageQuestionSuggestionsRequest = {
  task: 'question'
  type: 'SC' | 'MC' | 'KPRIM'
  content: string
  explanation: string | null
  options: { text: string; correct: boolean }[]
  /** Wish of the lecturer for this suggestion, in their own words. */
  instruction: string | null
}

export type ManageQuestionSuggestions = {
  distractors: { text: string; feedback: string }[]
  /** `option` is the index in the options of the request. */
  feedbacks: { option: number; text: string }[]
  explanation: string | null
}

export type ManageTalkingPointsRequest = {
  task: 'talkingPoints'
  type: 'SC' | 'MC' | 'KPRIM'
  content: string
  explanation: string | null
  /** Aggregated results only: no participants and no text by students. */
  totalAnswers: number
  /** `correct` is null when the question has no sample solution. */
  options: { text: string; correct: boolean | null; count: number }[]
}

export type ManageTalkingPoints = {
  talkingPoints: string[]
  followUpQuestion: string | null
}

export type ManageTagSuggestionsRequest = {
  task: 'tags'
  name: string
  content: string
  options: string[]
  /** Existing tags of the lecturer. Suggestions never go beyond these. */
  tags: string[]
}

export type ManageTagSuggestions = {
  /** Best match first. */
  tags: string[]
}

/** Answer to a GET request. Tag suggestions need a separately configured model. */
export type ManageSuggestionAvailability = { tags: boolean }

/** Response of each request, by its `task`. */
export type ManageSuggestionTasks = {
  question: {
    request: ManageQuestionSuggestionsRequest
    response: ManageQuestionSuggestions
  }
  talkingPoints: {
    request: ManageTalkingPointsRequest
    response: ManageTalkingPoints
  }
  tags: {
    request: ManageTagSuggestionsRequest
    response: ManageTagSuggestions
  }
}
