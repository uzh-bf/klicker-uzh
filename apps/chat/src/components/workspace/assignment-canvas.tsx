'use client'

import ActivityArtifactFrame from '@klicker-uzh/shared-components/src/ActivityArtifactFrame'
import type { AssignmentCanvasSnapshot } from '@klicker-uzh/types'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useCallback } from 'react'
import ArtifactHistoryView from '@klicker-uzh/shared-components/src/ArtifactHistoryView'
import {
  readAssignment,
  readHistoryImage,
  selectAssignment,
} from '../../lib/client/assignment'
import {
  useChatWorkspace,
  WORKSPACE_SPLIT_QUERY,
} from './chat-workspace-context'

export function AssignmentCanvasLauncher() {
  const params = useSearchParams()
  const instanceId = Number(params.get('assignment'))
  const path = params.get('activityPath')
  const pwa = process.env.NEXT_PUBLIC_PWA_URL
  const back =
    path &&
    /^\/(?:[a-z]{2}\/)?course\/[a-f0-9-]+\/microLearnings\/[a-f0-9-]+\/\d+$/.test(
      path
    ) &&
    pwa
      ? new URL(path, pwa)
      : null
  if (back) back.searchParams.set('returnAssignment', String(instanceId))
  const {
    artifacts: { active, open, register },
  } = useChatWorkspace()
  const [snapshot, setSnapshot] = useState<AssignmentCanvasSnapshot | null>(
    null
  )
  const [error, setError] = useState('')
  useEffect(() => {
    if (!Number.isSafeInteger(instanceId) || instanceId < 1) return
    let previous = '',
      unregister: (() => void) | undefined,
      request: AbortController
    const refresh = async () => {
      request?.abort()
      request = new AbortController()
      try {
        const next = await readAssignment(instanceId, request.signal)
        const key = JSON.stringify([
          next.revisionId,
          next.pending?.id,
          next.history?.at(-1)?.id,
        ])
        if (key === previous) return
        const first = !previous
        previous = key
        setSnapshot(next)
        setError('')
        unregister?.()
        unregister = register('assignment', String(instanceId), next)
        if (!first || next.pending || matchMedia(WORKSPACE_SPLIT_QUERY).matches)
          open('assignment', String(instanceId), next)
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return
        previous = ''
        unregister?.()
        setSnapshot(null)
        setError('Assignment unavailable.')
      }
    }
    void refresh()
    window.addEventListener('klicker:assignment-updated', refresh)
    return () => {
      request?.abort()
      unregister?.()
      window.removeEventListener('klicker:assignment-updated', refresh)
    }
  }, [instanceId, open, register])
  if (!instanceId) return null
  return (
    <div
      className="flex flex-wrap justify-between border-b px-3 py-2"
      data-canvas-artifact="assignment"
      data-canvas-artifact-id={String(instanceId)}
    >
      {back && (
        <a href={back.href} className="text-primary underline">
          Return to Microlearning
        </a>
      )}
      {error && <span role="alert">{error}</span>}
      {snapshot?.instanceId === instanceId && active?.kind !== 'assignment' && (
        <button
          type="button"
          data-canvas-artifact-open
          className="text-primary font-medium underline"
          onClick={() => open('assignment', String(instanceId), snapshot)}
        >
          View model
        </button>
      )}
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
  const loadImage = useCallback(
    (digest: string, signal: AbortSignal) =>
      readHistoryImage(item.instanceId, digest, signal),
    [item.instanceId]
  )
  async function select(dismiss = false) {
    if (!pending || busy) return
    setBusy(true)
    setError('')
    try {
      await selectAssignment(item, dismiss)
    } catch {
      setError('Reopen the workspace to check the latest version.')
    } finally {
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
            disabled={busy}
            className="rounded border px-3 py-2"
            onClick={() => void select(true)}
          >
            Keep current version
          </button>
        )}
        {pending && (
          <button
            type="button"
            disabled={!proposed || busy}
            className="rounded bg-blue-800 px-3 py-2 text-white disabled:opacity-50"
            onClick={() => void select()}
          >
            Use this version
          </button>
        )}
      </div>
      <p className="shrink-0 border-b px-3 py-2 text-sm">
        {pending
          ? 'Proposed revision'
          : model.kind === 'html-document'
            ? model.title
            : label(model.discount)}
      </p>
      {error && <p role="alert">{error}</p>}
      {item.history?.length ? (
        <details className="max-h-[50vh] shrink-0 overflow-auto border-b px-3 py-2">
          <summary>Artifact history ({item.history.length})</summary>
          <ArtifactHistoryView turns={item.history} load={loadImage} />
        </details>
      ) : null}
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
