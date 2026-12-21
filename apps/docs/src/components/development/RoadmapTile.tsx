interface RoadmapTileProps {
  title: string
  children: React.ReactNode
  guide?: { href: string; label: string }
}

export default function RoadmapTile({
  title,
  children,
  guide,
}: RoadmapTileProps) {
  return (
    <article className="border-0 border-t border-solid border-slate-200 py-6 sm:grid sm:grid-cols-[1fr_2fr] sm:gap-8">
      <h3 className="mb-2 text-xl font-semibold text-slate-950">{title}</h3>
      <div className="leading-7 text-slate-700">
        <p className="mb-0">{children}</p>
        {guide && (
          <a
            className="mt-2 inline-block font-semibold text-uzh-blue underline underline-offset-4"
            href={guide.href}
          >
            {guide.label} <span aria-hidden="true">→</span>
          </a>
        )}
      </div>
    </article>
  )
}
