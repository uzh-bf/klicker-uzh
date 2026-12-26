import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { useSettingsStore } from '../src/stores/settingsStore'

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

function modesResponse(mode: string) {
  return {
    ok: true,
    json: async () => ({
      modeOptions: { [mode]: `${mode} mode` },
    }),
  }
}

describe('settingsStore mode loading', () => {
  afterEach(() => vi.unstubAllGlobals())
  beforeEach(() => {
    vi.restoreAllMocks()
    useSettingsStore.setState({
      modeOptions: {},
      modeOptionsChatbotId: null,
      selectedMode: 'tutor',
    })
  })

  test('clears persisted mode context until the current chatbot is loaded', async () => {
    const pending = deferred<ReturnType<typeof modesResponse>>()
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(pending.promise))

    const load = useSettingsStore.getState().loadModeOptions('chatbot-1')

    expect(useSettingsStore.getState().modeOptions).toEqual({})
    expect(useSettingsStore.getState().modeOptionsChatbotId).toBeNull()

    pending.resolve(modesResponse('explainer'))
    await load

    expect(useSettingsStore.getState().modeOptionsChatbotId).toBe('chatbot-1')
  })

  test('ignores a stale response from a previous chatbot', async () => {
    const first = deferred<ReturnType<typeof modesResponse>>()
    const second = deferred<ReturnType<typeof modesResponse>>()
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise)
    )

    const firstLoad = useSettingsStore.getState().loadModeOptions('chatbot-1')
    const secondLoad = useSettingsStore.getState().loadModeOptions('chatbot-2')

    second.resolve(modesResponse('explainer'))
    await secondLoad
    first.resolve(modesResponse('tutor'))
    await firstLoad

    expect(useSettingsStore.getState().modeOptionsChatbotId).toBe('chatbot-2')
    expect(useSettingsStore.getState().modeOptions).toEqual({
      explainer: { description: 'explainer mode' },
    })
  })

  test('keeps a selected mode whose description is empty', async () => {
    useSettingsStore.setState({ selectedMode: 'custom' })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          modeOptions: {
            tutor: 'Tutor mode',
            custom: '',
          },
        }),
      })
    )

    await useSettingsStore.getState().loadModeOptions('chatbot-1')

    expect(useSettingsStore.getState().selectedMode).toBe('custom')
    expect(useSettingsStore.getState().modeOptions).toEqual({
      tutor: { description: 'Tutor mode' },
      custom: { description: '' },
    })
  })

  test('accepts an empty server-resolved mode set', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ modeOptions: {} }),
      })
    )

    await useSettingsStore.getState().loadModeOptions('chatbot-1', {
      tutor: { description: 'Stale initial mode' },
    })

    expect(useSettingsStore.getState().modeOptions).toEqual({})
    expect(useSettingsStore.getState().selectedMode).toBe('')
  })

  test('keeps initial chatbot modes when the mode refresh fails', async () => {
    useSettingsStore.setState({ selectedMode: 'explainer' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

    await useSettingsStore.getState().loadModeOptions('chatbot-1', {
      explainer: { description: 'Explainer mode' },
    })

    expect(useSettingsStore.getState().selectedMode).toBe('explainer')
    expect(useSettingsStore.getState().modeOptions).toEqual({
      explainer: { description: 'Explainer mode' },
    })
  })

  test('keeps initial chatbot modes on a non-ok mode refresh', async () => {
    useSettingsStore.setState({ selectedMode: 'custom' })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({}),
      })
    )

    await useSettingsStore.getState().loadModeOptions('chatbot-1', {
      custom: { description: 'Custom mode' },
    })

    expect(useSettingsStore.getState().selectedMode).toBe('custom')
    expect(useSettingsStore.getState().modeOptions).toEqual({
      custom: { description: 'Custom mode' },
    })
  })

  test('keeps an empty initial mode set when the refresh fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

    await useSettingsStore.getState().loadModeOptions('chatbot-1', {})

    expect(useSettingsStore.getState().modeOptions).toEqual({})
    expect(useSettingsStore.getState().selectedMode).toBe('')
  })

  test('selects the first server mode when the stored selection is unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          modeOptions: { 'synthetic-mode': 'synthetic-description' },
        }),
      })
    )
    useSettingsStore.setState({ selectedMode: 'unavailable-mode' })
    await useSettingsStore.getState().loadModeOptions('chatbot-1')
    expect(useSettingsStore.getState().selectedMode).toBe('synthetic-mode')
  })

  test('keeps the newest exam window of the shown chatbot', () => {
    const examWindow = (serverNow: string) => ({
      phase: 'OPEN' as const,
      opensAt: null,
      endsAt: null,
      durationMinutes: null,
      started: true,
      retryUntil: null,
      retryQuestionId: null,
      serverNow,
    })
    const current = examWindow('2027-01-15T08:10:00.000Z')
    useSettingsStore.setState({
      modeOptionsChatbotId: 'chatbot-1',
      examWindow: current,
    })
    const { setExamWindow } = useSettingsStore.getState()

    setExamWindow('chatbot-1', examWindow('2027-01-15T08:09:00.000Z'))
    setExamWindow('chatbot-2', examWindow('2027-01-15T08:11:00.000Z'))
    expect(useSettingsStore.getState().examWindow).toBe(current)

    const newer = examWindow('2027-01-15T08:11:00.000Z')
    setExamWindow('chatbot-1', newer)
    expect(useSettingsStore.getState().examWindow).toBe(newer)
  })
})
