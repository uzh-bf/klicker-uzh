import { type ApolloClient, ApolloError } from '@apollo/client'
import {
  CourseDocumentFormat,
  type CourseProfileContentDataFragment,
  ExtractCourseProfileDocument,
} from '@klicker-uzh/graphql/dist/ops'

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
      profile: CourseProfileContentDataFragment
    }
  | { ok: false; error: CourseProfileExtractionError }

function formatOf(fileName: string) {
  const extension = fileName.split('.').pop()?.toLowerCase()
  if (extension === 'pdf') return CourseDocumentFormat.Pdf
  return extension === 'txt' || extension === 'md'
    ? CourseDocumentFormat.Text
    : null
}

function toBase64(document: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(document)
  })
}

function toError(error: unknown): CourseProfileExtractionError {
  const code =
    error instanceof ApolloError
      ? error.graphQLErrors[0]?.extensions?.code
      : undefined
  return (
    KNOWN_ERRORS.find((known) => code === `COURSE_DOCUMENT_${known}`) ??
    'FAILED'
  )
}

export async function extractCourseProfile(
  client: ApolloClient<object>,
  courseId: string,
  document: File | string,
  /** The name that the entries cite; pasted text can have none. */
  documentName: string | null
): Promise<CourseProfileExtractionResult> {
  const format =
    typeof document === 'string'
      ? CourseDocumentFormat.PastedText
      : formatOf(document.name)
  if (!format) return { ok: false, error: 'UNSUPPORTED_TYPE' }
  const content = new Blob([document])
  if (content.size > MAX_FILE_BYTES) return { ok: false, error: 'TOO_LARGE' }

  try {
    const { data } = await client.mutate({
      mutation: ExtractCourseProfileDocument,
      variables: {
        courseId,
        document: await toBase64(content),
        format,
        documentName,
      },
      // A proposal is not course data until the lecturer saves it.
      fetchPolicy: 'no-cache',
    })
    const profile = data?.extractCourseProfile
    return profile ? { ok: true, profile } : { ok: false, error: 'FAILED' }
  } catch (error) {
    return { ok: false, error: toError(error) }
  }
}
