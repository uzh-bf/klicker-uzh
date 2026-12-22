import type { CourseProfileContentInput } from '@klicker-uzh/graphql/dist/ops'

const MAX_FILE_BYTES = 5 * 1024 * 1024

const KNOWN_ERRORS = [
  'NO_TEXT',
  'RATE_LIMITED',
  'TOO_LARGE',
  'TOO_LONG',
  'UNREADABLE',
  'UNSUPPORTED_TYPE',
] as const
export type CourseProfileExtractionError =
  | (typeof KNOWN_ERRORS)[number]
  | 'FAILED'

export type CourseProfileExtractionResult =
  | {
      ok: true
      profile: Omit<CourseProfileContentInput, 'sourceFileName'>
      /** Ids or field names of proposals without a passage in the document. */
      unsupported: string[]
    }
  | { ok: false; error: CourseProfileExtractionError }

// Browsers report no reliable media type for Markdown files.
function mediaTypeOf(fileName: string) {
  const extension = fileName.split('.').pop()?.toLowerCase()
  if (extension === 'pdf') return 'application/pdf'
  return extension === 'txt' || extension === 'md' ? 'text/plain' : null
}

/** The chat app reads the document, because only it can call a model. */
export async function extractCourseProfile(
  document: Blob,
  fileName: string
): Promise<CourseProfileExtractionResult> {
  const mediaType = mediaTypeOf(fileName)
  if (!mediaType) return { ok: false, error: 'UNSUPPORTED_TYPE' }
  if (document.size > MAX_FILE_BYTES) return { ok: false, error: 'TOO_LARGE' }

  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_CHAT_URL}/api/manage/course-profile/extract`,
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': mediaType },
        body: document,
      }
    )
    const body = await response.json()
    if (response.ok) return { ok: true, ...body }
    return {
      ok: false,
      error: KNOWN_ERRORS.find((known) => known === body.error) ?? 'FAILED',
    }
  } catch {
    return { ok: false, error: 'FAILED' }
  }
}

/**
 * Goals, schedule and exam rules often sit in separate documents, so a document
 * only replaces the fields it says something about.
 */
export function mergeExtraction(
  current: CourseProfileContentInput,
  { profile }: { profile: Omit<CourseProfileContentInput, 'sourceFileName'> },
  fileName: string | null
) {
  const keptKeys = new Set<string>()
  const content: CourseProfileContentInput = { ...current }

  if (profile.goals.length > 0) content.goals = profile.goals
  else current.goals.forEach(({ id }) => keptKeys.add(id))
  // An outline without weeks, such as in exam information, must not replace a
  // week plan.
  const hasPeriod = ({ period }: { period?: string | null }) => Boolean(period)
  if (
    profile.topics.length > 0 &&
    (profile.topics.some(hasPeriod) || !current.topics.some(hasPeriod))
  ) {
    content.topics = profile.topics
  } else current.topics.forEach(({ id }) => keptKeys.add(id))
  if (profile.audience) content.audience = profile.audience
  else if (current.audience) keptKeys.add('audience')
  if (profile.examFormat) content.examFormat = profile.examFormat
  else if (current.examFormat) keptKeys.add('examFormat')
  if (String(profile.gradedWorkRule) !== 'STANDARD') {
    content.gradedWorkRule = profile.gradedWorkRule
  } else if (String(current.gradedWorkRule) !== 'STANDARD') {
    keptKeys.add('gradedWorkRule')
  }
  // Without anything kept, the new document is the only source.
  content.sourceFileName =
    keptKeys.size > 0 && current.sourceFileName && fileName
      ? [...new Set([...current.sourceFileName.split(', '), fileName])]
          .join(', ')
          .slice(0, 255)
      : fileName
  return { content, keptKeys }
}
