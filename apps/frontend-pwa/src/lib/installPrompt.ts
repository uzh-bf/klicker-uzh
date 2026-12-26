import type { BeforeInstallPromptEvent } from '@klicker-uzh/shared-components/src/hooks/usePWAInstall'
import { useSyncExternalStore } from 'react'

let deferredPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

function setDeferredPrompt(prompt: BeforeInstallPromptEvent | null) {
  deferredPrompt = prompt
  for (const listener of listeners) listener()
}

/**
 * Browsers fire `beforeinstallprompt` once per page load, usually before the
 * student opens the guide. It is therefore captured when the app starts.
 */
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    setDeferredPrompt(event as BeforeInstallPromptEvent)
  })
  window.addEventListener('appinstalled', () => setDeferredPrompt(null))
}

async function install() {
  const prompt = deferredPrompt
  if (!prompt) return

  // a prompt can only be shown once, regardless of the choice
  setDeferredPrompt(null)
  try {
    await prompt.prompt()
  } catch (error) {
    console.error('The install prompt could not be shown: ', error)
  }
}

export function useInstallPrompt() {
  const canInstall = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => deferredPrompt !== null,
    () => false
  )

  return { canInstall, install }
}
