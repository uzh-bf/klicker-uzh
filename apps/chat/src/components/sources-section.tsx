import { useThreadViewportStore } from '@assistant-ui/react'
import {
  BookOpenIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  FileTextIcon,
  ImageIcon,
  LinkIcon,
  PlayIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  type ComponentType,
  type SVGProps,
  useLayoutEffect,
  useRef,
} from 'react'
import { twMerge } from 'tailwind-merge'
import { useSourceMedia } from '@/src/hooks/useSourceMedia'
import { getSourceSecondaryLine } from '@/src/lib/sources/sourceDisplay'
import type { ChatSource, ChatSourceType } from '@/src/lib/sources/types'
import { useChatUi } from './chat-ui-context'
import {
  partitionSources,
  useMessageSourcesContext,
} from './message-sources-context'
import { SourceActionLinks } from './source-action-links'
import { SourcePreviewContent } from './source-preview-content'
import { SourceRow } from './source-row'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

// Module-scope map (not a function returning a component per call) so
// `<Icon />` below resolves to a stable, already-existing component
// reference rather than one "created during render".
const SOURCE_TYPE_ICONS: Record<
  ChatSourceType,
  ComponentType<SVGProps<SVGSVGElement>>
> = {
  video: PlayIcon,
  image: ImageIcon,
  link: LinkIcon,
  document: FileTextIcon,
}

// Cited cards are previewed inline up to this count. The remaining cited cards
// move into the "Other retrieved material" disclosure together with the
// uncited sources; every card still renders and keeps its `src-...` DOM id, so
// a citation chip can open the disclosure and focus its card.
const CITED_SOURCES_PREVIEW_LIMIT = 12

function SourceCard({
  source,
  messageId,
  citedPageRange,
}: {
  source: ChatSource
  messageId: string
  citedPageRange?: string
}) {
  const t = useTranslations()
  const { href } = useSourceMedia(source)
  const Icon = SOURCE_TYPE_ICONS[source.type]
  const secondaryLine = getSourceSecondaryLine(source, t, citedPageRange)

  const inner = (
    <>
      {/* The visible index badge below is aria-hidden — without this, a
          screen-reader user following a citation chip's "Source 1: ..." link
          would land on a card with no announced number to confirm the
          match. Styled as the same filled-badge family as `CitationChip`
          (bg-primary/10 + rounded square), just a size up for the roomier
          card context, so the two indices read as one visual token instead
          of two different numbering conventions — hence a plain digit
          here too, no leading-zero `padStart`, matching the inline chip. */}
      <span className="sr-only">
        {t('chat.citations.label', {
          index: source.index,
          title: source.title,
        })}
      </span>
      <span
        aria-hidden="true"
        className="bg-primary/10 text-primary mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] font-mono text-xs font-semibold tabular-nums"
      >
        {source.index}
      </span>
      {/* Documents are the default source kind, so only media and links
          carry a type icon; the index badge alone identifies a document. */}
      {source.type !== 'document' && (
        <Icon
          aria-hidden="true"
          className="text-muted-foreground mt-0.5 size-3.5 shrink-0"
        />
      )}
      <span className="min-w-0 flex-1">
        {/* Two lines, not `truncate`: these are file names like
            `kapitel-4-erwartungswert-und-varianz.pdf`, which a single
            ellipsized line cuts before the part that identifies it. No
            `block` here —
            it would override the `display: -webkit-box` that `line-clamp-2`
            needs, silently disabling the clamp. */}
        <span className="text-foreground line-clamp-2 break-words text-sm font-medium">
          {source.title}
        </span>
        {secondaryLine && (
          <span className="text-muted-foreground block truncate text-xs">
            {secondaryLine}
          </span>
        )}
      </span>
      {(href || source.elementReference) && (
        <ExternalLinkIcon
          aria-hidden="true"
          className="text-muted-foreground mt-0.5 size-3 shrink-0"
        />
      )}
    </>
  )

  const sharedProps = {
    id: `src-${messageId}-${source.index}`,
    'data-cy': 'chat-source-card',
    className: twMerge(
      // `focus-visible` applies to both branches: a citation chip can send
      // programmatic focus to a non-url card too, and that focus needs to
      // stay visible even though the card itself isn't a link. All cards use
      // the same passive tooltip for their source details.
      'border-border bg-background focus-visible:ring-ring flex h-full min-w-0 items-start gap-2 rounded-lg border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-1',
      href &&
        !source.elementReference &&
        'hover:bg-accent hover:text-accent-foreground'
    ),
  }

  const card = source.elementReference ? (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: Citation navigation focuses this passive source summary before the participant chooses a locator action.
    <div {...sharedProps} tabIndex={0}>
      {inner}
      <SourceActionLinks source={source.elementReference} />
    </div>
  ) : href ? (
    <a {...sharedProps} href={href} target="_blank" rel="noopener noreferrer">
      {inner}
      {/* `target="_blank"` is otherwise only signalled visually (the
            external-link icon above is aria-hidden), so the accessible name
            has to carry the new-tab hint itself. */}
      <span className="sr-only">{t('chat.common.opensInNewTab')}</span>
    </a>
  ) : (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: The passive source card must be keyboard-focusable so its hover-equivalent preview is available without presenting a fake action.
    <div {...sharedProps} tabIndex={0}>
      {inner}
    </div>
  )

  return (
    <Tooltip>
      <TooltipTrigger asChild>{card}</TooltipTrigger>
      <TooltipContent className="max-w-80 text-left">
        <SourcePreviewContent source={source} />
      </TooltipContent>
    </Tooltip>
  )
}

export function SourcesSection() {
  const t = useTranslations()
  const { embedded } = useChatUi()
  // Computed once in `AssistantMessage` (see `useMessageSources`) and shared
  // via context with the inline citation chips, instead of re-parsing the
  // tool JSON here again.
  const {
    citationCounts,
    citationsReady,
    citedPageRanges,
    messageId,
    sources,
  } = useMessageSourcesContext()
  const threadViewportStore = useThreadViewportStore()
  const revealOnMountRef = useRef(threadViewportStore.getState().isAtBottom)
  const didRevealRef = useRef(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Auto-scroll follows the answer while it streams but deliberately switches
  // off before this terminal-only section mounts. If the participant was still
  // following at the bottom, reveal just the sources heading with the smallest
  // possible scroll instead of jumping to the final card. If they had scrolled
  // up, preserve their position entirely.
  useLayoutEffect(() => {
    if (!citationsReady || didRevealRef.current || !revealOnMountRef.current) {
      return
    }

    if (!headingRef.current) return
    headingRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    didRevealRef.current = true
  }, [citationsReady])

  if (sources.length === 0 || !citationsReady) return null

  const { citedSources, uncitedSources } = partitionSources(
    sources,
    citationCounts
  )

  const previewSources = citedSources.slice(0, CITED_SOURCES_PREVIEW_LIMIT)
  const otherSources = [
    ...citedSources.slice(CITED_SOURCES_PREVIEW_LIMIT),
    ...uncitedSources,
  ]

  const headingId = `chat-sources-heading-${messageId}`

  // Embedded (and other narrow) layouts render the same normalized list as
  // one compact line per source. No heading block and no border: the heading
  // carries the count, and every row keeps its tooltip detail, so the compact
  // form stays an accessibility-equivalent view, not a different feature.
  if (embedded) {
    return (
      <section
        aria-labelledby={headingId}
        data-cy="chat-sources-section"
        className="animate-in fade-in mt-2 min-w-0 duration-300 motion-reduce:animate-none"
      >
        <h3
          ref={headingRef}
          id={headingId}
          className="text-muted-foreground mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide"
        >
          <BookOpenIcon aria-hidden="true" className="size-3" />
          {t('chat.sources.title')}
        </h3>
        <ul data-cy="chat-cited-sources" className="flex min-w-0 flex-col">
          {citedSources.map((source) => (
            <li key={source.id} className="min-w-0">
              <SourceRow
                source={source}
                citedPageRange={citedPageRanges.get(source.index)}
              />
            </li>
          ))}
          {uncitedSources.length > 0 && (
            <li>
              <details data-cy="chat-other-sources" className="mt-0.5">
                <summary
                  data-cy="chat-other-sources-toggle"
                  className="text-muted-foreground flex min-h-11 cursor-pointer list-none select-none items-center fine-pointer:min-h-0 text-[11px] font-semibold uppercase tracking-wide outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {t('chat.sources.otherRetrieved', {
                    count: uncitedSources.length,
                  })}
                </summary>
                <ul className="mt-0.5 flex flex-col">
                  {uncitedSources.map((source) => (
                    <li key={source.id}>
                      <SourceRow
                        source={source}
                        citedPageRange={citedPageRanges.get(source.index)}
                      />
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )}
        </ul>
      </section>
    )
  }

  return (
    <section
      aria-labelledby={headingId}
      data-cy="chat-sources-section"
      className="animate-in fade-in mt-3 min-w-0 duration-300 motion-reduce:animate-none"
    >
      <h3
        ref={headingRef}
        id={headingId}
        className="text-muted-foreground mb-1.5 flex items-center gap-1.5 text-xs font-medium"
      >
        <BookOpenIcon aria-hidden="true" className="size-3.5" />
        {t('chat.sources.title')}
      </h3>

      {previewSources.length > 0 && (
        <>
          {/* All source types share one responsive grid. Equal-width tracks keep
              mixed document/media results aligned, while min(230px, 100%) prevents
              horizontal overflow in mobile and embedded containers. */}
          <div
            data-cy="chat-cited-sources"
            className="grid grid-cols-[repeat(auto-fit,minmax(min(230px,100%),1fr))] items-stretch gap-2"
          >
            {previewSources.map((source) => (
              <SourceCard
                key={source.id}
                source={source}
                citedPageRange={citedPageRanges.get(source.index)}
                messageId={messageId}
              />
            ))}
          </div>
        </>
      )}

      {otherSources.length > 0 && (
        <details data-cy="chat-other-sources" className="group/other mt-1.5">
          <summary
            data-cy="chat-other-sources-toggle"
            className="text-muted-foreground hover:text-foreground inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-xs fine-pointer:min-h-0 outline-none focus-visible:ring-1 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"
          >
            <ChevronRightIcon
              aria-hidden="true"
              className="size-3.5 transition-transform group-open/other:rotate-90 motion-reduce:transition-none"
            />
            {t('chat.sources.otherRetrieved', {
              count: otherSources.length,
            })}
          </summary>
          <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(230px,100%),1fr))] items-stretch gap-2">
            {otherSources.map((source) => (
              <SourceCard
                key={source.id}
                source={source}
                citedPageRange={citedPageRanges.get(source.index)}
                messageId={messageId}
              />
            ))}
          </div>
        </details>
      )}
    </section>
  )
}
