import { useTranslations } from 'next-intl'
import { type KeyboardEvent, useRef } from 'react'
import { twMerge } from 'tailwind-merge'

export type SessionTab = 'control' | 'qa' | 'stats'

interface SessionTabsProps {
  tab: SessionTab
  onChange: (tab: SessionTab) => void
  // questions waiting for moderation, shown as a red counter on the Q&A tab
  pendingQuestions: number
}

function SessionTabs({ tab, onChange, pendingQuestions }: SessionTabsProps) {
  const t = useTranslations()
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const tabs: { id: SessionTab; label: string }[] = [
    { id: 'control', label: t('control.liveQuiz.tabControl') },
    { id: 'qa', label: t('control.liveQuiz.tabQA') },
    { id: 'stats', label: t('control.liveQuiz.tabStats') },
  ]
  const selectTab = (index: number) => {
    const entry = tabs[index]
    if (!entry) return

    onChange(entry.id)
    tabRefs.current[index]?.focus()
  }

  // These lightweight view switches use automatic activation, so moving focus
  // with the arrow keys selects the tab immediately.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = tabs.findIndex((entry) => entry.id === tab)
    let nextIndex: number

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % tabs.length
        break
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = tabs.length - 1
        break
      default:
        return
    }

    event.preventDefault()
    selectTab(nextIndex)
  }

  return (
    <div
      role="tablist"
      aria-label={t('control.liveQuiz.liveQuizControl')}
      onKeyDown={onKeyDown}
      className="bg-ctrl-hair mt-3.5 flex flex-wrap gap-1 rounded-md p-1"
    >
      {tabs.map((entry, index) => {
        const active = entry.id === tab
        return (
          <button
            key={entry.id}
            ref={(node) => {
              tabRefs.current[index] = node
            }}
            id={`control-session-tab-${entry.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`control-session-panel-${entry.id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(entry.id)}
            data-cy={`session-tab-${entry.id}`}
            className={twMerge(
              'text-ctrl-ink-2 flex min-h-11 min-w-0 flex-[1_1_auto] items-center justify-center gap-1.5 rounded px-2 py-2.5 text-sm font-semibold [overflow-wrap:anywhere] focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-hair focus-visible:outline-none',
              active && 'shadow-ctrl text-ctrl-accent bg-ctrl-surface'
            )}
          >
            <span>{entry.label}</span>
            {entry.id === 'qa' && pendingQuestions > 0 && (
              <span
                className="bg-ctrl-danger-fill inline-flex min-h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-bold text-white"
                data-cy="session-tab-qa-pending"
              >
                <span aria-hidden>{pendingQuestions}</span>
                <span className="sr-only">
                  {t('control.liveQuiz.qaPendingCount', {
                    count: pendingQuestions,
                  })}
                </span>
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default SessionTabs
