// The layout hook reads storage during server rendering as well as in the browser.
export const panelLayoutStorage: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem(key) {
    try {
      return typeof window === 'undefined'
        ? null
        : window.localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem(key, value) {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, value)
      }
    } catch {
      // Keep the panels usable when the browser blocks storage.
    }
  },
}
