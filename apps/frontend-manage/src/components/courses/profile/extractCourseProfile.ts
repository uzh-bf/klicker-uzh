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

const PROFILE_FIELDS = [
  'goals',
  'topics',
  'audience',
  'examFormat',
  'gradedWorkRule',
] as const
export type CourseProfileField = (typeof PROFILE_FIELDS)[number]

/** A proposal for a field that is already filled, for the lecturer to decide. */
export type PendingProposal = {
  content: Omit<CourseProfileContentInput, 'sourceFileName'>
  unsupported: string[]
  fileName: string | null
}

/** The texts of a field, which are also what decides whether two are equal. */
export function describeField(
  content: PendingProposal['content'],
  field: CourseProfileField
): string[] {
  switch (field) {
    case 'goals':
      return content.goals.map(({ text }) => text)
    case 'topics':
      return content.topics.map(({ period, title }) =>
        period ? `${period}: ${title}` : title
      )
    case 'gradedWorkRule':
      return String(content.gradedWorkRule) === 'STANDARD'
        ? []
        : [String(content.gradedWorkRule)]
    default:
      return content[field] ? [content[field].text] : []
  }
}

function keysOf(
  content: PendingProposal['content'],
  field: CourseProfileField
): string[] {
  return field === 'goals' || field === 'topics'
    ? content[field].map(({ id }) => id)
    : [field]
}

/** Puts one proposed field into the form, in place of what was there. */
export function applyProposal(
  current: { content: CourseProfileContentInput; unsupported: string[] },
  field: CourseProfileField,
  { content: proposed, unsupported, fileName }: PendingProposal
) {
  const replaced = keysOf(current.content, field)
  const added = keysOf(proposed, field)
  const fileNames = current.content.sourceFileName?.split(', ') ?? []
  if (fileName) fileNames.push(fileName)
  return {
    content: {
      ...current.content,
      [field]: proposed[field],
      sourceFileName: [...new Set(fileNames)].join(', ').slice(0, 255) || null,
    } as CourseProfileContentInput,
    unsupported: [
      ...current.unsupported.filter((key) => !replaced.includes(key)),
      ...unsupported.filter((key) => added.includes(key)),
    ],
  }
}

/**
 * Goals, schedule and exam rules often sit in separate documents, and a general
 * document can be vaguer than a specific one. A proposal therefore only fills
 * empty fields. For filled ones, the lecturer decides.
 */
export function mergeExtraction(
  current: { content: CourseProfileContentInput; unsupported: string[] },
  proposal: PendingProposal
) {
  let merged = current
  const pending: Partial<Record<CourseProfileField, PendingProposal>> = {}
  for (const field of PROFILE_FIELDS) {
    const proposed = describeField(proposal.content, field)
    if (proposed.length === 0) continue
    const existing = describeField(current.content, field)
    if (existing.length === 0) merged = applyProposal(merged, field, proposal)
    else if (existing.join('\n') !== proposed.join('\n')) {
      pending[field] = proposal
    }
  }
  return { ...merged, pending }
}
