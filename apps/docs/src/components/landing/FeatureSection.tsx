import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { twMerge } from 'tailwind-merge'

interface Feature {
  title: string
  icon: IconDefinition
  text: string
  hoverImage: string
  shadow?: boolean
  isComingSoon?: boolean
}

interface FeatureSectionProps {
  title: string
  description: string
  features: Feature[]
}

function FeatureSection({ title, description, features }: FeatureSectionProps) {
  const [hoveredFeatureIx, setHoveredFeatureIx] = useState<number>(0)

  return (
    <div className="mx-auto max-w-7xl px-6 pt-16 lg:px-8">
      <div className="text-center lg:pr-8 lg:pt-4">
        <h2 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
          {title}
        </h2>
        <p className="mt-6 text-lg text-gray-600">{description}</p>
      </div>

      <div className="flex flex-col justify-between gap-8 sm:flex-row">
        <div className="max-w-xl flex-1 space-y-6 text-base text-gray-600 lg:max-w-none">
          {features.map((feature, ix) => (
            <button
              type="button"
              aria-pressed={hoveredFeatureIx === ix}
              onClick={() => setHoveredFeatureIx(ix)}
              onFocus={() => setHoveredFeatureIx(ix)}
              key={feature.title}
              onMouseEnter={() => setHoveredFeatureIx(ix)}
              className={twMerge(
                'flex w-full cursor-pointer items-center gap-6 border-0 bg-transparent p-6 text-left text-base leading-7 text-gray-600 focus-visible:outline-2 focus-visible:outline-uzh-blue',
                hoveredFeatureIx === ix && 'rounded-xl bg-gray-100'
              )}
            >
              <FontAwesomeIcon
                aria-hidden="true"
                icon={feature.icon}
                className="text-uzh-red-100 h-5 w-5"
              />
              <span>
                <span className="block font-semibold text-gray-900">
                  {feature.title}
                </span>
                {feature.text}
              </span>
            </button>
          ))}
        </div>

        <div className="flex-1 pt-4">
          <img
            src={features[hoveredFeatureIx].hoverImage ?? ''}
            alt={features[hoveredFeatureIx].title}
            className="h-auto max-h-[400px] w-full object-contain"
          />
        </div>
      </div>
    </div>
  )
}

export default FeatureSection
