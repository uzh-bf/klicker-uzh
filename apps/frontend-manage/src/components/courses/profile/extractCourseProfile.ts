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
      /** Ids or field names of proposals without a passage in the document. */
      unsupported: string[]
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
  document: Blob,
  fileName: string
): Promise<CourseProfileExtractionResult> {
  const format = formatOf(fileName)
  if (!format) return { ok: false, error: 'UNSUPPORTED_TYPE' }
  if (document.size > MAX_FILE_BYTES) return { ok: false, error: 'TOO_LARGE' }

  try {
    const { data } = await client.mutate({
      mutation: ExtractCourseProfileDocument,
      variables: { courseId, document: await toBase64(document), format },
      // A proposal is not course data until the lecturer saves it.
      fetchPolicy: 'no-cache',
    })
    const extraction = data?.extractCourseProfile
    return extraction
      ? { ok: true, ...extraction }
      : { ok: false, error: 'FAILED' }
  } catch (error) {
    return { ok: false, error: toError(error) }
  }
}
