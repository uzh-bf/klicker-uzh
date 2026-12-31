import type {
  CourseProfileContentInput,
  CourseProfileSourceInput,
  CourseProfileSourceStatus,
} from '@klicker-uzh/graphql/dist/ops'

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
  content: CourseProfileContentInput
  documentName: string | null
}

/** The texts of a field, which are also what decides whether two are equal. */
export function describeField(
  content: CourseProfileContentInput,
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

/** The sources of a field, in the order of its texts. */
export function sourcesOf(
  content: CourseProfileContentInput,
  field: CourseProfileField
): (CourseProfileSourceInput | null | undefined)[] {
  switch (field) {
    case 'goals':
    case 'topics':
      return content[field].map(({ source }) => source)
    case 'gradedWorkRule':
      return [content.gradedWorkSource]
    default:
      return [content[field]?.source]
  }
}

/**
 * The source of an entry whose wording the lecturer changes. The document still
 * tells where the entry came from, but no longer proves it. A passage that was
 * never found is no source for the lecturer's own words.
 */
export function editedSource(
  source: CourseProfileSourceInput | null | undefined
): CourseProfileSourceInput | null {
  if (!source || String(source.status) === 'NOT_FOUND') return null
  return { ...source, status: 'EDITED' as CourseProfileSourceStatus }
}

/** Puts one proposed field into the form, in place of what was there. */
export function applyProposal(
  current: CourseProfileContentInput,
  field: CourseProfileField,
  proposed: CourseProfileContentInput
): CourseProfileContentInput {
  return {
    ...current,
    [field]: proposed[field],
    ...(field === 'gradedWorkRule' && {
      gradedWorkSource: proposed.gradedWorkSource,
    }),
  }
}

/**
 * Goals, schedule and exam rules often sit in separate documents, and a general
 * document can be vaguer than a specific one. A proposal therefore only fills
 * empty fields. For filled ones, the lecturer decides.
 */
export function mergeExtraction(
  current: CourseProfileContentInput,
  proposal: PendingProposal
) {
  let content = current
  const pending: Partial<Record<CourseProfileField, PendingProposal>> = {}
  for (const field of PROFILE_FIELDS) {
    const proposed = describeField(proposal.content, field)
    if (proposed.length === 0) continue
    const existing = describeField(current, field)
    if (existing.length === 0) {
      content = applyProposal(content, field, proposal.content)
    } else if (existing.join('\n') !== proposed.join('\n')) {
      pending[field] = proposal
    }
  }
  return { content, pending }
}
