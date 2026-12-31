import { faPlus, faTrash } from '@fortawesome/free-solid-svg-icons'
import type { CourseProfileSourceInput } from '@klicker-uzh/graphql/dist/ops'
import { Button } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { twMerge } from 'tailwind-merge'

/** Fields fill their cell, so that a row reads as text until it is edited. */
export const CELL_INPUT_STYLE =
  'block w-full min-w-0 rounded-md border border-slate-300 bg-transparent px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-inset focus:ring-uzh-blue md:rounded-none md:border-0 md:hover:bg-slate-100 md:focus:bg-white'

const CELL_STYLE =
  'align-top max-md:block md:h-px md:border-t md:border-slate-200'

type Row = { id: string; source?: CourseProfileSourceInput | null }

interface CourseProfileTableProps<T extends Row> {
  name: 'goal' | 'topic'
  label: string
  rows: T[]
  columns: {
    header: string
    className: string
    render: (row: T, ix: number) => ReactNode
  }[]
  /** The columns of a row on a small screen, the last one for removing it. */
  rowClassName: string
  /** The index of the field that a new row starts with. */
  firstField: number
  maxRows: number
  disabled: boolean
  addLabel: string
  removeLabel: (number: number) => string
  onAdd: () => void
  onRemove: (id: string) => void
}

function focusField(
  body: HTMLTableSectionElement | null,
  row: number,
  field: number
) {
  body?.rows[row]?.querySelectorAll<HTMLElement>('[data-field]')[field]?.focus()
}

function CourseProfileTable<T extends Row>({
  name,
  label,
  rows,
  columns,
  rowClassName,
  firstField,
  maxRows,
  disabled,
  addLabel,
  removeLabel,
  onAdd,
  onRemove,
}: CourseProfileTableProps<T>) {
  const t = useTranslations('manage.courseProfile')
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  // The field to focus once an added row is there.
  const [addedField, setAddedField] = useState<number | null>(null)

  useEffect(() => {
    if (addedField === null) return
    focusField(bodyRef.current, rows.length - 1, addedField)
    setAddedField(null)
  }, [addedField, rows.length])

  const add = (field: number) => {
    if (disabled || rows.length >= maxRows) return
    onAdd()
    setAddedField(field)
  }

  // Enter goes down the column, as in a spreadsheet, and adds a row at the end.
  const handleKeyDown = (event: KeyboardEvent<HTMLTableSectionElement>) => {
    const target = event.target as HTMLElement
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      !['INPUT', 'TEXTAREA'].includes(target.tagName)
    ) {
      return
    }
    event.preventDefault()
    const row = target.closest('tr')!
    const field = [...row.querySelectorAll('[data-field]')].indexOf(target)
    if (row.sectionRowIndex < rows.length - 1) {
      focusField(bodyRef.current, row.sectionRowIndex + 1, field)
    } else {
      add(field)
    }
  }

  const renderSource = (source: CourseProfileSourceInput) => {
    const notFound = String(source.status) === 'NOT_FOUND'
    const documentName = source.documentName ?? t('pastedText')
    const details = [
      source.page && t('page', { page: source.page }),
      source.line && t('line', { line: source.line }),
      String(source.status) === 'EDITED' && t('edited'),
      notFound && t('notFoundShort'),
    ].filter(Boolean)
    return (
      <div
        className={twMerge(
          'px-2 py-2 text-xs text-slate-600 max-md:px-0 max-md:py-0',
          notFound && 'font-medium text-amber-800'
        )}
        data-cy={
          notFound ? 'course-profile-unsupported' : 'course-profile-source'
        }
      >
        <span className="block break-words md:truncate" title={documentName}>
          {documentName}
        </span>
        <span>{details.join(', ')}</span>
      </div>
    )
  }

  return (
    <div>
      {rows.length > 0 ? (
        <table
          className="w-full table-fixed border-slate-200 max-md:block md:border-b"
          aria-label={label}
        >
          <thead className="max-md:hidden">
            {/* The offset cancels the padding of the page's scroll area. */}
            <tr className="text-left text-xs text-slate-600">
              <th
                scope="col"
                className="sticky -top-4 z-10 shadow-[inset_0_-1px_0_var(--color-slate-200)] w-9 bg-white p-2"
              >
                #
              </th>
              {columns.map(({ header, className }) => (
                <th
                  key={header}
                  scope="col"
                  className={twMerge(
                    'sticky -top-4 z-10 shadow-[inset_0_-1px_0_var(--color-slate-200)] bg-white p-2 font-semibold',
                    className
                  )}
                >
                  {header}
                </th>
              ))}
              <th
                scope="col"
                className="sticky -top-4 z-10 shadow-[inset_0_-1px_0_var(--color-slate-200)] w-40 bg-white lg:w-52 p-2 font-semibold"
              >
                {t('sourceHeader')}
              </th>
              <th
                scope="col"
                className="sticky -top-4 z-10 shadow-[inset_0_-1px_0_var(--color-slate-200)] w-11 bg-white p-2"
              >
                <span className="sr-only">{t('removeHeader')}</span>
              </th>
            </tr>
          </thead>
          <tbody
            ref={bodyRef}
            className="max-md:block"
            onKeyDown={handleKeyDown}
          >
            {rows.map((row, ix) => (
              <tr
                key={row.id}
                className={twMerge(
                  'max-md:grid max-md:gap-2 max-md:border-t max-md:border-slate-200 max-md:-mx-2 max-md:px-2 max-md:py-3',
                  rowClassName,
                  String(row.source?.status) === 'NOT_FOUND' && 'bg-amber-50'
                )}
              >
                <td
                  className={twMerge(
                    CELL_STYLE,
                    'p-2 text-sm text-slate-500 max-md:hidden'
                  )}
                >
                  {ix + 1}
                </td>
                {columns.map(({ header, className, render }) => (
                  <td key={header} className={twMerge(CELL_STYLE, className)}>
                    {render(row, ix)}
                  </td>
                ))}
                <td
                  className={twMerge(
                    CELL_STYLE,
                    'max-md:order-5 max-md:col-span-full',
                    !row.source && 'max-md:hidden'
                  )}
                >
                  {row.source ? renderSource(row.source) : null}
                </td>
                <td className={twMerge(CELL_STYLE, 'max-md:order-2')}>
                  <Button
                    basic
                    onClick={() => onRemove(row.id)}
                    disabled={disabled}
                    className={{
                      root: 'h-9 w-9 justify-center text-slate-500 hover:text-slate-900',
                    }}
                    aria-label={removeLabel(ix + 1)}
                    data={{ cy: `course-profile-remove-${name}-${ix}` }}
                  >
                    <Button.Icon icon={faTrash} />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <Button
        basic
        onClick={() => add(firstField)}
        disabled={disabled || rows.length >= maxRows}
        className={{ root: 'mt-2 h-9 px-2 text-sm' }}
        data={{ cy: `course-profile-add-${name}` }}
      >
        <Button.Icon icon={faPlus} />
        <Button.Label>{addLabel}</Button.Label>
      </Button>
    </div>
  )
}

export default CourseProfileTable
