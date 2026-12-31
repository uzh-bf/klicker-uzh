'use client'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { authedFetch } from '../lib/client/authedFetch'
import {
  ANSWER_STYLES,
  ANSWER_TONES,
  type AnswerStyle,
  type AnswerTone,
  DEFAULT_ANSWER_STYLE,
  DEFAULT_ANSWER_TONE,
} from '../lib/config/answerStyles'
import { DEFAULT_MODE_DESCRIPTIONS } from '../lib/config/mode-descriptions'
import type { ModelID, ModelOption } from '../lib/config/models'
import {
  type ChatModeOptions,
  parseModeOptions,
  resolveSelectedMode,
} from '../lib/config/modes'
import type { ReasoningEffort } from '../lib/config/reasoning'
import {
  type ExamWindowPayload,
  parseExamWindowPayload,
} from '../lib/examWindow'

export interface ModeOption {
  name: string
  description: string
}

export type AuthMode = 'account' | 'anonymous'

const DEFAULT_REASONING_EFFORT: ReasoningEffort = 'none'
let creditsRequestGeneration = 0
let creditsLoadedChatbotId: string | null = null
let modeOptionsRequestGeneration = 0
const SAFE_FALLBACK_MODE_OPTIONS = {
  tutor: { description: DEFAULT_MODE_DESCRIPTIONS.tutor },
}

const resolveAllowedReasoningEfforts = (
  model?: ModelOption
): ReasoningEffort[] => {
  if (!model?.supportsReasoning) {
    return []
  }

  return model.allowedReasoningEfforts.length > 0
    ? model.allowedReasoningEfforts
    : [DEFAULT_REASONING_EFFORT]
}

const resolveReasoningEffortForModel = (
  currentEffort: ReasoningEffort,
  model?: ModelOption
): ReasoningEffort => {
  const allowedReasoningEfforts = resolveAllowedReasoningEfforts(model)
  if (allowedReasoningEfforts.length === 0) {
    return DEFAULT_REASONING_EFFORT
  }

  if (allowedReasoningEfforts.includes(currentEffort)) {
    return currentEffort
  }

  if (allowedReasoningEfforts.includes('medium')) {
    return 'medium'
  }

  return allowedReasoningEfforts[0]
}

interface SettingsState {
  // Current selections
  selectedModel: ModelID
  selectedMode: string
  selectedReasoningEffort: ReasoningEffort
  answerStyle: AnswerStyle
  answerTone: AnswerTone
  credits: {
    current: number
    total: number
    // ISO timestamp of the next refill; null when the chatbot never refills.
    nextResetAt: string | null
  }
  // False until a credits fetch has succeeded. The placeholder credits below
  // would otherwise read as "0 left, never refills", which is a claim we
  // cannot make before the server has answered.
  creditsLoaded: boolean
  modelSelectionEnabled: boolean
  // Whether the chatbot lets students choose an answer format and tone. Off
  // until the chatbot's settings have loaded, so the controls never flash.
  answerPreferencesEnabled: boolean
  authMode: AuthMode
  // Exam chat only: the participant's exam window as the server last sent
  // it, and the server clock's offset from this browser when it arrived.
  examWindow: ExamWindowPayload | null
  examWindowSkewMs: number

  // Available options
  modelOptions: ModelOption[]
  modeOptions: ChatModeOptions
  modeOptionsChatbotId: string | null

  // Actions
  setSelectedModel: (model: ModelID) => void
  setSelectedMode: (mode: string) => void
  setSelectedReasoningEffort: (effort: ReasoningEffort) => void
  setAnswerStyle: (answerStyle: AnswerStyle) => void
  setAnswerTone: (answerTone: AnswerTone) => void
  loadModeOptions: (
    chatbotId: string,
    initialModeOptions?: ChatModeOptions
  ) => Promise<void>
  loadCredits: (chatbotId: string) => Promise<void>
  setExamWindow: (chatbotId: string, examWindow: ExamWindowPayload) => void
  loadExamWindow: (chatbotId: string) => Promise<void>
  decrementCredits: (amount: number) => void
  resetCredits: () => void
}

/**
 * Whether rendered PDF pages may be sent to the given model. Unlike image
 * attachments, pages are only sent once the model option confirms image
 * support. An unknown model (options not loaded yet, or no longer listed)
 * returns null: no pages, but no stored claim that it cannot read images.
 */
export function selectModelReadsDocumentPages(
  state: { modelOptions: ModelOption[] },
  modelId: string
): boolean | null {
  const option = state.modelOptions.find((model) => model.id === modelId)
  if (!option || option.supportsImageAttachments == null) return null
  return option.supportsImageAttachments
}

function examWindowState(examWindow: ExamWindowPayload | null) {
  return {
    examWindow,
    examWindowSkewMs: examWindow
      ? Date.parse(examWindow.serverNow) - Date.now()
      : 0,
  }
}

/**
 * Whether a window response still applies: it is for the shown chatbot, and
 * no response the server sent later has arrived before it.
 */
function acceptsExamWindow(
  state: SettingsState,
  chatbotId: string,
  examWindow: ExamWindowPayload | null
): boolean {
  if (state.modeOptionsChatbotId !== chatbotId) return false
  return (
    !examWindow ||
    !state.examWindow ||
    Date.parse(examWindow.serverNow) >= Date.parse(state.examWindow.serverNow)
  )
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      // initial state
      selectedModel: 'auto',
      selectedMode: 'tutor',
      selectedReasoningEffort: 'none',
      answerStyle: DEFAULT_ANSWER_STYLE,
      answerTone: DEFAULT_ANSWER_TONE,
      credits: {
        current: 0.0,
        total: 0.0,
        nextResetAt: null,
      },
      creditsLoaded: false,
      modelSelectionEnabled: false,
      answerPreferencesEnabled: false,
      authMode: 'account' as AuthMode,
      examWindow: null,
      examWindowSkewMs: 0,
      modeOptions: {},
      modeOptionsChatbotId: null,

      // available options
      modelOptions: [],

      // actions
      setSelectedModel: (model) =>
        set((state) => {
          const selectedModelOption = state.modelOptions.find(
            (option) => option.id === model
          )

          return {
            selectedModel: model,
            selectedReasoningEffort: resolveReasoningEffortForModel(
              state.selectedReasoningEffort,
              selectedModelOption
            ),
          }
        }),
      setSelectedMode: (mode: string) => set({ selectedMode: mode }),
      setSelectedReasoningEffort: (effort: ReasoningEffort) =>
        set((state) => {
          const selectedModelOption = state.modelOptions.find(
            (option) => option.id === state.selectedModel
          )
          const resolvedEffort = resolveReasoningEffortForModel(
            effort,
            selectedModelOption
          )

          return { selectedReasoningEffort: resolvedEffort }
        }),
      setAnswerStyle: (answerStyle: AnswerStyle) => set({ answerStyle }),
      setAnswerTone: (answerTone: AnswerTone) => set({ answerTone }),

      loadModeOptions: async (
        chatbotId: string,
        initialModeOptions?: ChatModeOptions
      ) => {
        const requestGeneration = ++modeOptionsRequestGeneration
        const hasInitialModeOptions = initialModeOptions !== undefined
        const fallbackModeOptions = hasInitialModeOptions
          ? initialModeOptions
          : SAFE_FALLBACK_MODE_OPTIONS
        const applyFallbackModeOptions = () =>
          set((state) => ({
            modeOptions: fallbackModeOptions,
            modeOptionsChatbotId: chatbotId,
            selectedMode: resolveSelectedMode(
              fallbackModeOptions,
              state.selectedMode
            ),
            modelSelectionEnabled: false,
            answerPreferencesEnabled: false,
          }))
        set({
          modeOptions: {},
          modeOptionsChatbotId: null,
          modelSelectionEnabled: false,
          answerPreferencesEnabled: false,
          examWindow: null,
          examWindowSkewMs: 0,
        })

        try {
          const response = await authedFetch(`/api/chatbots/${chatbotId}`)
          const responseData = await response.json()
          if (requestGeneration !== modeOptionsRequestGeneration) return

          if (!response.ok) {
            console.warn(
              'No valid mode options found, falling back to initial or default mode options.'
            )
            applyFallbackModeOptions()
            return
          }

          const modelSelectionEnabled = responseData.modelSelection ?? false
          const answerPreferencesEnabled =
            responseData.answerPreferencesEnabled === true

          const resolvedModeOptions = parseModeOptions(responseData.modeOptions)
          if (!resolvedModeOptions) {
            throw new Error('Invalid mode options response')
          }

          const examWindow = parseExamWindowPayload(responseData.examWindow)
          set((state) => {
            return {
              ...examWindowState(examWindow),
              modeOptions: resolvedModeOptions,
              modeOptionsChatbotId: chatbotId,
              modelSelectionEnabled,
              answerPreferencesEnabled,
              selectedMode: resolveSelectedMode(
                resolvedModeOptions,
                state.selectedMode
              ),
            }
          })
        } catch (error) {
          console.error('Error fetching mode options:', error)
          if (requestGeneration !== modeOptionsRequestGeneration) return

          applyFallbackModeOptions()
        }
      },

      setExamWindow: (chatbotId, examWindow) =>
        set((state) =>
          acceptsExamWindow(state, chatbotId, examWindow)
            ? examWindowState(examWindow)
            : {}
        ),

      // Refreshes the exam window without touching the other settings. The
      // server withholds the mode details before the opening, so they are taken
      // over when the phase changes. A failed refresh keeps the last window.
      loadExamWindow: async (chatbotId: string) => {
        try {
          const response = await authedFetch(`/api/chatbots/${chatbotId}`)
          if (!response.ok) return
          const responseData = await response.json()
          const examWindow = parseExamWindowPayload(responseData.examWindow)
          const modeOptions = parseModeOptions(responseData.modeOptions)
          set((state) => {
            if (!acceptsExamWindow(state, chatbotId, examWindow)) return {}
            const phaseChanged = state.examWindow?.phase !== examWindow?.phase
            return {
              ...examWindowState(examWindow),
              ...(phaseChanged && modeOptions ? { modeOptions } : {}),
            }
          })
        } catch (error) {
          console.error('Error refreshing the exam window:', error)
        }
      },

      loadCredits: async (chatbotId: string) => {
        // `creditsLoaded` is sticky once a load has succeeded FOR THIS
        // chatbot: a refresh (or a failed one) keeps the last known balance
        // visible instead of hiding the footer for the rest of the session.
        // A different chatbot id must not inherit the stickiness, or a failed
        // cross-chatbot load would pin the previous chatbot's balance.
        const requestGeneration = ++creditsRequestGeneration
        if (
          creditsLoadedChatbotId !== null &&
          creditsLoadedChatbotId !== chatbotId
        ) {
          creditsLoadedChatbotId = null
          set({ creditsLoaded: false })
        }

        try {
          const response = await authedFetch(
            `/api/chatbots/${chatbotId}/credits`
          )
          if (requestGeneration !== creditsRequestGeneration) return

          if (!response.ok) {
            console.error('Failed to load credits:', response.statusText)
            return
          }

          const data = await response.json()

          const creditsData = {
            current: data.current ?? 0,
            total: data.total ?? 0,
            nextResetAt: data.nextResetAt ?? null,
          }
          const availableModels: ModelOption[] = data.availableModels ?? []
          const automaticModelId: string | undefined = data.automaticModelId
          const authMode: AuthMode =
            data.authMode === 'anonymous' ? 'anonymous' : 'account'

          set((state) => {
            if (requestGeneration !== creditsRequestGeneration) return state
            creditsLoadedChatbotId = chatbotId

            let selectedModel = state.selectedModel

            if (!state.modelSelectionEnabled) {
              if (automaticModelId) selectedModel = automaticModelId
            } else {
              const isSelectedModelAvailable = availableModels.some(
                (m) => m.id === selectedModel
              )
              if (!isSelectedModelAvailable) {
                selectedModel =
                  automaticModelId ?? availableModels[0]?.id ?? selectedModel
              }
            }

            const selectedModelOption = availableModels.find(
              (modelOption) => modelOption.id === selectedModel
            )
            const selectedReasoningEffort = resolveReasoningEffortForModel(
              state.selectedReasoningEffort,
              selectedModelOption
            )

            return {
              credits: creditsData,
              creditsLoaded: true,
              modelOptions: availableModels,
              selectedModel,
              selectedReasoningEffort,
              authMode,
            }
          })
        } catch (error) {
          console.error('Error loading credits:', error)
        }
      },

      decrementCredits: (amount) =>
        set((state) => ({
          credits: {
            ...state.credits,
            current: Math.max(0, state.credits.current - amount),
          },
        })),
      resetCredits: () =>
        set((state) => ({
          credits: {
            ...state.credits,
            current: state.credits.total,
          },
        })),
    }),
    {
      name: 'settings-storage',
      merge: (persistedState, currentState) => {
        const state = {
          ...currentState,
          ...(persistedState as Partial<SettingsState>),
        }
        return {
          ...state,
          answerStyle: ANSWER_STYLES.includes(state.answerStyle)
            ? state.answerStyle
            : DEFAULT_ANSWER_STYLE,
          answerTone: ANSWER_TONES.includes(state.answerTone)
            ? state.answerTone
            : DEFAULT_ANSWER_TONE,
        }
      },
      partialize: (state) => ({
        selectedModel: state.selectedModel,
        selectedMode: state.selectedMode,
        selectedReasoningEffort: state.selectedReasoningEffort,
        answerStyle: state.answerStyle,
        answerTone: state.answerTone,
      }),
    }
  )
)
