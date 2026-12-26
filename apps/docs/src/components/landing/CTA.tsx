import { H2, Prose } from '@uzh-bf/design-system'

export function CTA() {
  const buttons = [
    {
      title: 'Roadmap',
      description: 'Check which tools you can use and see what’s planned.',
      href: '/development/',
    },
    {
      title: 'Feedback',
      description:
        'Suggest an improvement or report a problem. Please leave out personal and course data.',
      href: 'https://klicker-uzh.feedback.df-app.ch/',
    },
    {
      title: 'Community',
      description:
        'Ask other lecturers how they use KlickerUZH and share ideas for your next class.',
      href: 'https://community.klicker.uzh.ch',
    },
  ]

  return (
    <div className="space-y-4 py-16 text-center sm:py-24 md:space-y-8">
      <H2 className={{ root: 'text-3xl font-bold' }}>Help shape KlickerUZH</H2>
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 md:grid-cols-3">
        {buttons.map((button) => (
          <a
            key={button.title}
            href={button.href}
            rel={
              button.href.startsWith('http') ? 'noreferrer noopener' : undefined
            }
            target={button.href.startsWith('http') ? '_blank' : undefined}
            className="group flex h-full cursor-pointer flex-col items-start rounded-xl bg-linear-to-br from-gray-50 to-gray-100 p-6 text-left text-lg shadow-lg transition-[transform,box-shadow] duration-300 motion-safe:hover:scale-105 motion-reduce:transition-none hover:from-gray-100 hover:to-gray-200 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-100"
          >
            <div className="text-uzh-blue mb-2 font-bold">{button.title}</div>
            <Prose
              className={{ root: 'text-gray-700 group-hover:text-gray-900' }}
            >
              {button.description}
            </Prose>
          </a>
        ))}
      </div>
    </div>
  )
}

export default CTA
