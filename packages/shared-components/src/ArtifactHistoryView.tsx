import type { ArtifactHistoryTurn } from '@klicker-uzh/types'
import { useEffect, useState } from 'react'

const copy = {
  en: {
    applied: 'Applied',
    proposed: 'Proposed',
    declined: 'Declined',
    unchanged: 'No change',
    before: 'Before this prompt',
    candidate: 'Proposed version',
    loading: 'Loading preview…',
    unavailable: 'Preview unavailable',
    retry: 'Reload preview',
    label: 'Artifact history',
  },
  de: {
    applied: 'Übernommen',
    proposed: 'Vorgeschlagen',
    declined: 'Verworfen',
    unchanged: 'Unverändert',
    before: 'Vor dieser Nachricht',
    candidate: 'Vorgeschlagene Version',
    loading: 'Vorschau wird geladen…',
    unavailable: 'Vorschau nicht verfügbar',
    retry: 'Vorschau erneut laden',
    label: 'Artefaktverlauf',
  },
}
export default function ArtifactHistoryView({
  turns,
  load,
  locale,
  selected,
}: {
  turns: ArtifactHistoryTurn[]
  load: (digest: string, signal: AbortSignal) => Promise<string | null>
  locale?: string
  selected?: number
}) {
  const t = locale === 'de' ? copy.de : copy.en
  const [index, setIndex] = useState(0),
    [before, setBefore] = useState(false),
    [retry, setRetry] = useState(0)
  const turn = turns[selected ?? index] ?? turns[0]
  const showBefore = turn?.status === 'declined' ? !before : before
  const digest =
    turn && (!showBefore && turn.proposed ? turn.proposed : turn.before)
  const [result, setResult] = useState<{ digest: string; src: string | null }>()
  useEffect(() => {
    if (!digest) return
    const abort = new AbortController()
    setResult(undefined)
    load(digest, abort.signal)
      .then((src) => {
        if (!abort.signal.aborted) setResult({ digest, src })
      })
      .catch(() => {
        if (!abort.signal.aborted) setResult({ digest, src: null })
      })
    return () => abort.abort()
  }, [load, digest, retry])
  if (!turn) return null
  const src = result && result.digest === digest ? result.src : undefined
  return (
    <section aria-label={t.label} className="space-y-2 py-2">
      {selected === undefined && (
        <ol className="divide-y rounded border">
          {turns.map((entry, i) => (
            <li key={entry.id}>
              <button
                type="button"
                aria-pressed={i === index}
                className="w-full p-2 text-left aria-pressed:bg-uzh-blue-20"
                onClick={() => {
                  setIndex(i)
                  setBefore(false)
                }}
              >
                {i + 1}. {entry.prompt} · {t[entry.status]}
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <strong>{t[turn.status]}</strong>
        {turn.proposed && (
          <button
            type="button"
            className="text-uzh-blue underline"
            onClick={() => setBefore(!before)}
          >
            {showBefore ? t.candidate : t.before}
          </button>
        )}
      </div>
      {src ? (
        <figure>
          <img
            src={src}
            alt={turn.prompt}
            className="max-h-[45vh] w-full rounded border object-contain"
          />
          <figcaption className="text-sm">
            {digest === turn.before ? t.before : t.candidate}
          </figcaption>
        </figure>
      ) : (
        <div role="status">
          {src === undefined ? t.loading : t.unavailable}{' '}
          {src === null && (
            <button
              type="button"
              className="underline"
              onClick={() => setRetry(retry + 1)}
            >
              {t.retry}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
