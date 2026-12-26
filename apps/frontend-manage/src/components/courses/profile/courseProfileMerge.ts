import type { CourseProfileContentInput } from '@klicker-uzh/graphql/dist/ops'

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
