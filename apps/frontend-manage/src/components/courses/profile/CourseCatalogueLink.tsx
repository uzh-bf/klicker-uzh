import {
  buildUzhCatalogueLink,
  parseUzhCatalogueLink,
  type UzhCatalogueSemester,
} from '@klicker-uzh/util/uzh-catalogue'
import { useTranslations } from 'next-intl'

const PAST_SEMESTERS = 7

function toIndex({ year, term }: UzhCatalogueSemester) {
  return year * 2 + (term === 'spring' ? 1 : 0)
}

function fromIndex(index: number): UzhCatalogueSemester {
  return {
    year: Math.floor(index / 2),
    term: index % 2 === 1 ? 'spring' : 'autumn',
  }
}

// Autumn semesters start in August, spring semesters in February.
function currentSemester(now: Date): UzhCatalogueSemester {
  const month = now.getMonth()
  const year = now.getFullYear()
  if (month >= 7) return { year, term: 'autumn' }
  return { year: year - 1, term: month >= 1 ? 'spring' : 'autumn' }
}

interface CourseCatalogueLinkProps {
  value: string
  onChange: (value: string) => void
  disabled: boolean
  inputClassName: string
}

function CourseCatalogueLink({
  value,
  onChange,
  disabled,
  inputClassName,
}: CourseCatalogueLinkProps) {
  const t = useTranslations('manage.courseProfile')
  const link = parseUzhCatalogueLink(value)
  const semester = link?.semester ?? null
  const invalid = value.trim() !== '' && !link

  // The catalogue shows the seven past semesters, the current and the next one.
  const next = toIndex(currentSemester(new Date())) + 1
  const options = Array.from(
    { length: PAST_SEMESTERS + 2 },
    (_, ix) => next - ix
  )
  const selected = semester ? toIndex(semester) : null
  if (selected !== null && !options.includes(selected)) options.push(selected)

  return (
    <div className="flex flex-col gap-3">
      <div>
        <input
          type="url"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          placeholder="https://studentservices.uzh.ch/uzh/anonym/vvz/…"
          aria-label={t('catalogueTitle')}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'course-catalogue-error' : undefined}
          className={inputClassName}
          data-cy="course-profile-catalogue-link"
        />
        {invalid ? (
          <p
            id="course-catalogue-error"
            className="mt-1 text-sm text-red-700"
            role="alert"
            data-cy="course-profile-catalogue-error"
          >
            {t('catalogueInvalid')}
          </p>
        ) : null}
      </div>
      {link ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            {t('catalogueSemester')}
            <select
              value={selected ?? ''}
              onChange={(event) =>
                onChange(
                  buildUzhCatalogueLink(
                    link.moduleId,
                    fromIndex(Number(event.target.value))
                  )
                )
              }
              disabled={disabled}
              className="h-9 rounded-md border border-slate-300 bg-white pr-8 pl-2 text-sm"
              data-cy="course-profile-catalogue-semester"
            >
              {semester ? null : (
                <option value="" disabled>
                  {t('catalogueChooseSemester')}
                </option>
              )}
              {options.map((index) => {
                const { year, term } = fromIndex(index)
                return (
                  <option key={index} value={index}>
                    {term === 'autumn'
                      ? t('autumnSemester', { year: String(year) })
                      : t('springSemester', { year: String(year + 1) })}
                  </option>
                )
              })}
            </select>
          </label>
          {semester ? (
            <a
              href={buildUzhCatalogueLink(link.moduleId, semester)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary-100 underline"
              data-cy="course-profile-catalogue-open"
            >
              {t('catalogueOpen')}
            </a>
          ) : (
            <span className="text-amber-800">
              {t('catalogueSemesterMissing')}
            </span>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default CourseCatalogueLink
