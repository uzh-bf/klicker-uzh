// Shared class names for the controller redesign (UZH DF design-system tokens,
// defined in globals.css). Design-system components receive these through
// their `className` prop so the visual language stays consistent.

export const cardClass =
  'rounded-md border border-ctrl-border bg-ctrl-surface shadow-ctrl'

export const eyebrowClass =
  'text-xs font-semibold uppercase tracking-[0.06em] text-ctrl-muted'

export const iconButtonClass =
  'min-h-11 min-w-11 shrink-0 rounded-md border-ctrl-border bg-ctrl-surface p-2.5 text-ctrl-ink hover:bg-ctrl-bg focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none'

export const primaryButtonClass =
  'border-ctrl-primary-fill bg-ctrl-primary-fill text-white hover:border-ctrl-blue-hover hover:bg-ctrl-blue-hover hover:text-white focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none'

export const dangerButtonClass =
  'border-ctrl-danger-fill bg-ctrl-danger-fill text-white hover:border-ctrl-danger-fill-hover hover:bg-ctrl-danger-fill-hover hover:text-white focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none'

export const outlineButtonClass =
  'border-ctrl-border bg-ctrl-surface text-ctrl-ink hover:bg-ctrl-bg focus-visible:ring-2 focus-visible:ring-ctrl-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ctrl-surface focus-visible:outline-none'

export const smallButtonClass =
  'h-auto min-h-11 whitespace-normal px-3 py-2.5 text-sm font-semibold'

export const largeButtonClass =
  'h-auto min-h-12 whitespace-normal w-full gap-2 px-4 py-2.5 text-base font-semibold'

// buttons side by side in a sheet's action row
export const sheetButtonClass =
  'h-auto min-h-12 whitespace-normal min-w-0 max-w-full flex-[1_1_auto] gap-2 px-3 py-2.5 text-base font-semibold [overflow-wrap:anywhere]'
