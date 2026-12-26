import { useApolloClient } from '@apollo/client'
import { faFileLines, faUpload } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button, H2, UserNotification } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { type ChangeEvent, useRef, useState } from 'react'
import {
  type CourseProfileExtractionError,
  type CourseProfileExtractionResult,
  extractCourseProfile,
} from './extractCourseProfile'

interface CourseProfileUploadProps {
  courseId: string
  extracting: boolean
  setExtracting: (extracting: boolean) => void
  onExtracted: (
    result: Extract<CourseProfileExtractionResult, { ok: true }>,
    fileName: string | null
  ) => void
}

function CourseProfileUpload({
  courseId,
  extracting,
  setExtracting,
  onExtracted,
}: CourseProfileUploadProps) {
  const t = useTranslations('manage.courseProfile')
  const client = useApolloClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [pastedText, setPastedText] = useState('')
  const [error, setError] = useState<CourseProfileExtractionError | null>(null)

  const extract = async (document: Blob, fileName: string | null) => {
    setExtracting(true)
    setError(null)
    const result = await extractCourseProfile(
      client,
      courseId,
      document,
      fileName ?? 'text.txt'
    )
    setExtracting(false)
    if (result.ok) {
      setPastedText('')
      onExtracted(result, fileName)
    } else {
      setError(result.error)
    }
  }

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Allows choosing the same file again after an error.
    event.target.value = ''
    if (file) await extract(file, file.name)
  }

  return (
    <section
      className="rounded-md border border-slate-200 bg-white p-5 shadow-sm"
      aria-labelledby="course-profile-upload-title"
    >
      <H2 id="course-profile-upload-title" className={{ root: 'mb-1' }}>
        {t('uploadTitle')}
      </H2>
      <p className="mb-4 max-w-3xl text-sm text-slate-600">
        {t('uploadDescription')}
      </p>

      <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="bg-uzh-blue/10 text-uzh-blue flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
            <FontAwesomeIcon icon={faFileLines} aria-hidden="true" />
          </div>
          <div className="min-w-0" role="status">
            <p className="font-medium">
              {extracting ? t('extracting') : t('uploadPrompt')}
            </p>
            <p className="text-sm text-slate-600">
              {extracting ? t('extractingHint') : t('uploadLimits')}
            </p>
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,.md"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={handleFile}
          data-cy="course-profile-file-input"
        />
        <Button
          onClick={() => inputRef.current?.click()}
          loading={extracting}
          disabled={extracting}
          className={{ root: 'shrink-0' }}
          data={{ cy: 'course-profile-select-file' }}
        >
          <Button.Icon icon={faUpload} />
          <Button.Label>{t('selectFile')}</Button.Label>
        </Button>
      </div>

      <details className="mt-3 text-sm">
        <summary
          className="cursor-pointer text-slate-700"
          data-cy="course-profile-paste-toggle"
        >
          {t('pasteToggle')}
        </summary>
        <textarea
          value={pastedText}
          onChange={(event) => setPastedText(event.target.value)}
          rows={6}
          aria-label={t('pasteToggle')}
          className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2"
          data-cy="course-profile-paste-input"
        />
        <Button
          onClick={() => extract(new Blob([pastedText]), null)}
          disabled={extracting || pastedText.trim().length === 0}
          data={{ cy: 'course-profile-paste-submit' }}
        >
          <Button.Label>{t('pasteSubmit')}</Button.Label>
        </Button>
      </details>

      {error ? (
        <div role="alert">
          <UserNotification
            type="error"
            message={t(`errors.${error}`)}
            className={{ root: 'mt-3' }}
            data={{ cy: 'course-profile-upload-error' }}
          />
        </div>
      ) : null}
    </section>
  )
}

export default CourseProfileUpload
