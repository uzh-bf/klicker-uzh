'use client'

import ActivityArtifactFrame from '@klicker-uzh/shared-components/src/ActivityArtifactFrame'
import type { AssignmentCanvasSnapshot } from '@klicker-uzh/types'
import { useEffect, useRef, useState } from 'react'
import { useChatContextStore } from '../../stores/chatContextStore'
import {
  useChatWorkspace,
  WORKSPACE_SPLIT_QUERY,
} from './chat-workspace-context'

function pwaOrigin() {
  const url = process.env.NEXT_PUBLIC_PWA_URL
  return url ? new URL(url).origin : null
}

export function AssignmentCanvasLauncher() {
  const context = useChatContextStore((state) => state.context)
  const instanceId =
    context?.source === 'pwa' &&
    context.surface === 'microlearning' &&
    context.question?.type === 'ARTIFACT_ASSIGNMENT'
      ? context.question.elementInstanceId
      : undefined
  const {
    artifacts: { active, open, register },
    chatbotId,
  } = useChatWorkspace()
  const [snapshot, setSnapshot] = useState<AssignmentCanvasSnapshot | null>(
    null
  )
  useEffect(() => {
    const origin = pwaOrigin()
    if (!instanceId || !origin || window.parent === window) return
    let previous = '',
      restored = false
    let unregister: (() => void) | undefined
    const receive = (event: MessageEvent) => {
      if (
        event.source !== window.parent ||
        event.origin !== origin ||
        event.data?.type !== 'klicker:assignment-canvas'
      )
        return
      const next: AssignmentCanvasSnapshot = event.data.snapshot
      if (
        next?.instanceId !== instanceId ||
        next.current?.kind !== 'liability-hedge-v1' ||
        typeof next.revisionId !== 'string'
      )
        return
      if (!restored) {
        restored = true
        if (
          next.threadId &&
          /^[-a-f0-9]{36}$/i.test(next.threadId) &&
          location.pathname === '/' + chatbotId
        ) {
          const url = new URL(location.href)
          url.pathname += '/threads/' + next.threadId
          window.history.replaceState(null, '', url)
        }
      }
      const key = next.revisionId + ':' + (next.pending?.id ?? '')
      if (key === previous) return
      const first = !previous
      previous = key
      setSnapshot(next)
      unregister?.()
      unregister = register('assignment', String(instanceId), next)
      if (!first || next.pending || matchMedia(WORKSPACE_SPLIT_QUERY).matches)
        open('assignment', String(instanceId), next)
    }
    window.addEventListener('message', receive)
    window.parent.postMessage(
      { type: 'klicker:assignment-canvas-ready' },
      origin
    )
    return () => {
      window.removeEventListener('message', receive)
      unregister?.()
    }
  }, [chatbotId, instanceId, open, register])
  if (
    !snapshot ||
    instanceId !== snapshot.instanceId ||
    active?.kind === 'assignment'
  )
    return null
  return (
    <div
      className="border-b px-3 py-2"
      data-canvas-artifact="assignment"
      data-canvas-artifact-id={String(instanceId)}
    >
      <button
        type="button"
        data-canvas-artifact-open
        className="text-primary font-medium underline"
        onClick={() => open('assignment', String(instanceId), snapshot)}
      >
        View model
      </button>
    </div>
  )
}

export function AssignmentCanvasContent({
  item,
}: {
  item: AssignmentCanvasSnapshot
}) {
  const [showSelected, setShowSelected] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const pending = item.pending,
    proposed = !!pending && !showSelected
  const model = proposed ? pending.model : item.current
  const label = (rule: string) =>
    rule === 'spot' ? 'Maturity-specific spot rates' : 'One flat rate'
  const request = useRef<MessagePort | null>(null)
  useEffect(
    () => () => {
      request.current?.close()
    },
    []
  )
  async function select() {
    const origin = pwaOrigin()
    if (!pending || !origin || busy) return
    setBusy(true)
    setError('')
    const channel = new MessageChannel()
    request.current = channel.port1
    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error()), 12000)
        channel.port1.onmessage = (e) => {
          clearTimeout(timeout)
          if (e.data?.selected) resolve()
          else reject(Error())
        }
        window.parent.postMessage(
          {
            type: 'klicker:select-assignment-revision',
            instanceId: item.instanceId,
            turnId: pending.id,
            baseRevision: pending.base,
          },
          origin,
          [channel.port2]
        )
      })
    } catch {
      setError('Reopen the workspace to check the latest version.')
    } finally {
      channel.port1.close()
      setBusy(false)
    }
  }
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b p-3">
        {pending ? (
          <div
            className="flex flex-wrap gap-1"
            role="group"
            aria-label="Model version"
          >
            <button
              type="button"
              aria-pressed={showSelected}
              className="rounded border px-3 py-1 aria-pressed:bg-slate-200"
              onClick={() => setShowSelected(true)}
            >
              Current model
            </button>
            <button
              type="button"
              aria-pressed={!showSelected}
              className="rounded border px-3 py-1 aria-pressed:bg-slate-200"
              onClick={() => setShowSelected(false)}
            >
              Proposed change
            </button>
          </div>
        ) : (
          <span>
            {item.revisionId === item.starterId
              ? 'Assigned starter'
              : 'Selected revision'}
          </span>
        )}
        {pending && (
          <button
            type="button"
            disabled={!proposed || busy}
            className="rounded bg-blue-800 px-3 py-2 text-white disabled:opacity-50"
            onClick={select}
          >
            Use this version
          </button>
        )}
      </div>
      <p className="shrink-0 border-b px-3 py-2 text-sm">
        {pending
          ? label(item.current.discount) + ' → ' + label(pending.model.discount)
          : label(model.discount)}
      </p>
      {error && <p role="alert">{error}</p>}
      <ActivityArtifactFrame
        title={proposed ? 'Proposed model' : 'Current model'}
        canonicalUrl={item.url}
        frameUrl={item.frameUrl}
        exercise={model}
        className="block min-h-0 w-full flex-1 border-0"
      />
    </section>
  )
}
