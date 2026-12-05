import { Sheet, SheetContent, SheetTitle } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'

interface ResponsiveSheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  actions: React.ReactNode
  dataCy?: string
}

// Bottom sheet on phones, centred dialog (max 520px) from 720px.
function ResponsiveSheet({
  open,
  onClose,
  title,
  children,
  actions,
  dataCy,
}: ResponsiveSheetProps) {
  const openerRef = useRef<HTMLElement | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const t = useTranslations()

  useEffect(() => {
    if (open) return
    const rememberFocus = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && event.target !== document.body)
        openerRef.current = event.target
    }
    document.addEventListener('focusin', rememberFocus)
    return () => document.removeEventListener('focusin', rememberFocus)
  }, [open])

  return (
    <Sheet open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <SheetContent
        ref={contentRef}
        side="bottom"
        data-cy={dataCy}
        // the body may hold interactive content (links, copy buttons), so it
        // is not wired up as the dialog description; the title labels it
        aria-describedby={undefined}
        className="border-ctrl-border bg-ctrl-surface [&>button]:ring-offset-ctrl-surface [&>button]:focus-visible:ring-ctrl-accent [&>button]:focus-visible:ring-2 [&>button]:focus-visible:ring-offset-2 [&>button]:hover:bg-ctrl-bg [&>button]:bg-transparent [&>button]:text-ctrl-ink-2 [&>button]:grid [&>button]:h-11 [&>button]:w-11 [&>button]:place-items-center [&>button]:rounded-full [&>button]:top-2 [&>button]:right-2 max-h-[88%] gap-0 rounded-t-xl border font-sans min-[720px]:inset-x-auto min-[720px]:top-1/2 min-[720px]:bottom-auto min-[720px]:left-1/2 min-[720px]:w-[calc(100%-48px)] min-[720px]:max-w-[520px] min-[720px]:-translate-x-1/2 min-[720px]:-translate-y-1/2 min-[720px]:rounded-xl"
        onOpenAutoFocus={() => {
          // The installed sheet primitive exposes no close-label prop.
          const close = contentRef.current?.querySelector(':scope > button')
          close?.setAttribute('aria-label', t('shared.generic.close'))
          const activeElement = document.activeElement
          if (
            activeElement instanceof HTMLElement &&
            activeElement !== document.body &&
            !contentRef.current?.contains(activeElement)
          )
            openerRef.current = activeElement
        }}
        onCloseAutoFocus={(event) => {
          const opener = openerRef.current
          if (!opener?.isConnected || opener.matches(':disabled')) return

          event.preventDefault()
          opener.focus({ preventScroll: true })
          openerRef.current = null
        }}
      >
        <div className="bg-ctrl-border mx-auto mt-2 h-1 w-9 rounded-full min-[720px]:hidden" />
        <div className="px-5 pt-4 [overflow-wrap:anywhere]">
          <SheetTitle className="text-ctrl-ink pr-12 text-xl font-bold">
            {title}
          </SheetTitle>
        </div>
        <div className="text-ctrl-ink-2 overflow-auto px-5 py-3 text-[0.9375rem] leading-normal [overflow-wrap:anywhere]">
          {children}
        </div>
        <div className="border-ctrl-hair flex flex-wrap gap-2 border-t px-5 pt-3 pb-[calc(1.25rem_+_env(safe-area-inset-bottom))] [overflow-wrap:anywhere]">
          {actions}
        </div>
      </SheetContent>
    </Sheet>
  )
}

export default ResponsiveSheet
