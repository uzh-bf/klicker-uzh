import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { panelLayoutStorage } from '@klicker-uzh/shared-components/src/utils/panelLayoutStorage'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'

const layoutId = 'live-quiz-synthetic-panels'
const panelIds = ['live-quiz-synthetic-question', 'live-quiz-synthetic-sidebar']
let useDefaultLayout: typeof import('@uzh-bf/design-system')['useDefaultLayout']

function LayoutProbe({ onLayout }: { onLayout?: (layout: unknown) => void }) {
  const { defaultLayout } = useDefaultLayout({
    id: layoutId,
    panelIds,
    storage: panelLayoutStorage,
  })
  onLayout?.(defaultLayout)
  return null
}

describe('live quiz layout storage during rendering', () => {
  before(async () => {
    useDefaultLayout = (await import('@uzh-bf/design-system')).useDefaultLayout
  })

  it('renders without browser storage on the server', () => {
    assert.equal(typeof window, 'undefined')
    let layout: unknown = 'not rendered'
    assert.doesNotThrow(() =>
      renderToString(
        createElement(LayoutProbe, {
          onLayout: (value) => {
            layout = value
          },
        })
      )
    )
    assert.equal(layout, undefined)
    assert.doesNotThrow(() => panelLayoutStorage.setItem('synthetic', '{}'))
  })

  it('reads saved percentages without writing defaults during a render', () => {
    const saved = { [panelIds[0]]: 65, [panelIds[1]]: 35 }
    const writes: [string, string][] = []
    const reads: string[] = []
    const storage = {
      getItem(key: string) {
        reads.push(key)
        return JSON.stringify(saved)
      },
      setItem(key: string, value: string) {
        writes.push([key, value])
      },
    }
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { localStorage: storage },
    })
    try {
      let layout: unknown
      renderToString(
        createElement(LayoutProbe, {
          onLayout: (value) => {
            layout = value
          },
        })
      )
      assert.deepEqual(layout, saved)
      assert.ok(reads.length > 0)
      assert.equal(
        reads[0],
        `react-resizable-panels:${[layoutId, ...panelIds].join(':')}`
      )
      assert.deepEqual(writes, [])
      panelLayoutStorage.setItem(reads[0], JSON.stringify(saved))
      assert.deepEqual(writes, [[reads[0], JSON.stringify(saved)]])
    } finally {
      Reflect.deleteProperty(globalThis, 'window')
    }
  })

  it('keeps optional persistence from failing when browser storage is restricted', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        get localStorage() {
          throw new Error('Synthetic storage restriction')
        },
      },
    })
    try {
      assert.equal(panelLayoutStorage.getItem('synthetic'), null)
      assert.doesNotThrow(() => panelLayoutStorage.setItem('synthetic', '{}'))
      assert.doesNotThrow(() => renderToString(createElement(LayoutProbe)))
    } finally {
      Reflect.deleteProperty(globalThis, 'window')
    }
  })
})
