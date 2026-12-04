import type {
  ActivityArtifactExercise,
  SourceArtifact,
} from '@klicker-uzh/types'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'

interface ActivityArtifactFrameProps {
  frameUrl: string
  canonicalUrl: string
  title: string
  exercise: ActivityArtifactExercise | SourceArtifact
  onScenarioChange?: (rates: number[] | null) => void
  fitContent?: boolean
  className?: string
}

// Source documents run in an opaque sandbox. Report their size without giving
// the host access to the document or granting the artifact a host-origin capability.
const sourceResizeScript = `<script>addEventListener('DOMContentLoaded', () => {
  const body = document.body
  if (body.classList.contains('uzh-artifact')) body.classList.remove('min-h-screen')
  const report = () => {
    const height = Math.ceil(body.getBoundingClientRect().top + Math.max(body.offsetHeight, body.scrollHeight) + (parseFloat(getComputedStyle(body).marginBottom) || 0))
    parent.postMessage({type:'activity-artifact-height', height}, '*')
  }
  new ResizeObserver(report).observe(body)
  report()
})</script>`

/**
 * Trusted numeric renderer for an attached activity artifact.
 *
 * The host accepts only the fixed `/frame` route of the configured publisher
 * origin, renders it with `sandbox="allow-scripts"` and sends nothing through
 * the URL. The opaque child starts the connection by transferring a
 * MessagePort to a configured parent origin. The host accepts that port only
 * from this iframe, then sends exercises over the private port.
 */
function ActivityArtifactFrame({
  frameUrl,
  canonicalUrl,
  title,
  exercise,
  fitContent = false,
  onScenarioChange,
  className,
}: ActivityArtifactFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const framePortRef = useRef<MessagePort | null>(null)
  const lastSentPayloadRef = useRef<string | null>(null)
  const exerciseRef = useRef(exercise)
  const exercisePayload = useMemo(() => JSON.stringify(exercise), [exercise])
  const exercisePayloadRef = useRef(exercisePayload)

  // Publish the committed exercise before the handshake or payload effect
  // reads these refs.
  useLayoutEffect(() => {
    exerciseRef.current = exercise
    exercisePayloadRef.current = exercisePayload
  }, [exercise, exercisePayload])

  const frameSrc = useMemo(() => {
    try {
      const url = new URL(frameUrl)
      const canonical = new URL(canonicalUrl)
      if (url.protocol !== 'https:') return null
      if (canonical.protocol !== 'https:') return null
      if (url.origin !== canonical.origin) return null
      if (url.pathname !== '/frame') return null
      if (url.search !== '' || url.hash !== '') return null
      if (url.username !== '' || url.password !== '') return null
      return url.toString()
    } catch {
      return null
    }
  }, [canonicalUrl, frameUrl])

  const sendExercise = useCallback(
    (port: MessagePort | null) => {
      if (!port) return
      port.postMessage({
        type: 'activity-artifact',
        exercise: exerciseRef.current,
        fitContent,
        reportScenario: Boolean(onScenarioChange),
      })
      lastSentPayloadRef.current = exercisePayloadRef.current
    },
    [fitContent, onScenarioChange]
  )

  const handleFrameMessage = useCallback(
    (event: MessageEvent) => {
      const frame = frameRef.current
      if (!frame?.contentWindow || event.source !== frame.contentWindow) return

      // A sandboxed child has an opaque origin. Its exact WindowProxy above
      // binds the message to this iframe while this check requires sandboxing.
      if (event.origin !== 'null') return
      const data = event.data as { type?: unknown; height?: unknown } | null
      if (data?.type === 'activity-artifact-height' && fitContent) {
        const height = data.height
        if (
          typeof height === 'number' &&
          Number.isFinite(height) &&
          height > 0
        ) {
          frame.style.height = Math.min(Math.ceil(height), 16384) + 'px'
        }
        return
      }
      if (data?.type !== 'activity-artifact-ready') return
      const current = exerciseRef.current
      if ('kind' in current && current.kind === 'html-document') return

      const port = event.ports[0]
      if (!port) return
      framePortRef.current?.close()
      if (
        onScenarioChange &&
        'kind' in current &&
        current.kind === 'liability-hedge-v1'
      ) {
        port.onmessage = ({ data }) => {
          if (data?.type !== 'hedge-rates') return
          const rates = data.rates
          onScenarioChange(
            Array.isArray(rates) &&
              rates.length === 3 &&
              rates.every((r) => Number.isFinite(r) && r >= -20 && r <= 100)
              ? rates
              : null
          )
        }
      }
      framePortRef.current = port
      sendExercise(port)
    },
    [fitContent, sendExercise, onScenarioChange]
  )

  const setFrameRef = useCallback(
    (frame: HTMLIFrameElement | null) => {
      // Current callers render this only after a client query or preview
      // action, so the listener is installed before the iframe document can
      // send its one-shot handshake. A server-rendered caller needs a listener
      // established before that HTML reaches the browser.
      if (frameRef.current === frame) return
      window.removeEventListener('message', handleFrameMessage)
      framePortRef.current?.close()
      framePortRef.current = null
      lastSentPayloadRef.current = null
      frameRef.current = frame
      if (frame) window.addEventListener('message', handleFrameMessage)
    },
    [handleFrameMessage]
  )

  // A fresh authorized response replaces the rendered exercise. The frame
  // preserves its rendered state when the serialized definition is unchanged.
  useEffect(() => {
    if (lastSentPayloadRef.current === exercisePayload) return
    sendExercise(framePortRef.current)
  }, [exercisePayload, sendExercise])

  if (!frameSrc) return null
  if ('kind' in exercise && exercise.kind === 'html-document') {
    const policy =
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'"
    return (
      <iframe
        ref={fitContent ? setFrameRef : undefined}
        title={title}
        className={className}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        allow="camera 'none'; microphone 'none'; geolocation 'none'; display-capture 'none'; clipboard-read 'none'; clipboard-write 'none'; payment 'none'; usb 'none'"
        srcDoc={
          '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' +
          policy +
          '">' +
          (fitContent ? sourceResizeScript : '') +
          exercise.html
        }
      />
    )
  }

  return (
    <iframe
      key={frameSrc}
      ref={setFrameRef}
      src={frameSrc}
      title={title}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      className={className}
    />
  )
}

export default ActivityArtifactFrame
