import * as DB from '@klicker-uzh/prisma/client'
import type { GeneratedFlashcardEditable } from '@klicker-uzh/types'
import type { ContextWithUser } from '../lib/context.js'
import { decisionUpdate } from './questionGenerationDrafts.js'
import { questionGenerationServiceError } from './questionGenerationErrors.js'
import { assertQuestionGenerationPreviewAccess } from './questionGenerationGraph.js'

const MAX_NAME_LENGTH = 500
const MAX_SIDE_LENGTH = 20_000
const MAX_TAG_LENGTH = 100
const MAX_TAGS = 20
const EDITABLE_BUILD_STATUSES: DB.ElementGenerationBuildStatus[] = [
  DB.ElementGenerationBuildStatus.COMPLETED,
  DB.ElementGenerationBuildStatus.INCOMPLETE,
]

export type UpdateGeneratedFlashcardDraftInput = {
  draftId: string
  expectedRevision: number
  current: GeneratedFlashcardEditable
}

export type GeneratedFlashcardDecisionInput = 'OPEN' | 'ACCEPTED' | 'REJECTED'

function draftError(message: string): never {
  throw questionGenerationServiceError('DRAFT_INVALID', message)
}

function requiredText(value: string, field: string, maxLength: number): string {
  const normalized = value.trim()
  if (
    !normalized ||
    normalized.length > maxLength ||
    Array.from(normalized).some(
      (character) =>
        character !== '\n' &&
        character !== '\r' &&
        character !== '\t' &&
        /\p{C}/u.test(character)
    )
  ) {
    return draftError(`${field} is invalid`)
  }
  return normalized
}

export function normalizeGeneratedFlashcardEditable(
  value: GeneratedFlashcardEditable
): GeneratedFlashcardEditable {
  if (
    value.cardType !== 'definition' &&
    value.cardType !== 'formula' &&
    value.cardType !== 'calculation'
  ) {
    return draftError('Flashcard type is invalid')
  }
  if (!Array.isArray(value.tags) || value.tags.length > MAX_TAGS) {
    return draftError(`Flashcard tags are limited to ${MAX_TAGS}`)
  }
  const tags = value.tags
    .map((tag, index) => requiredText(tag, `Tag ${index + 1}`, MAX_TAG_LENGTH))
    .filter(
      (tag) => tag !== 'generated-flashcard' && !tag.startsWith('flashcard:')
    )
  const requiredTags = ['generated-flashcard', `flashcard:${value.cardType}`]
  const normalizedTags = [...requiredTags, ...tags].filter(
    (tag, index, entries) => entries.indexOf(tag) === index
  )
  if (normalizedTags.length > MAX_TAGS) {
    return draftError(`Flashcard tags are limited to ${MAX_TAGS}`)
  }
  return {
    name: requiredText(value.name, 'Flashcard name', MAX_NAME_LENGTH),
    front: requiredText(value.front, 'Flashcard front', MAX_SIDE_LENGTH),
    back: requiredText(value.back, 'Flashcard back', MAX_SIDE_LENGTH),
    cardType: value.cardType,
    tags: normalizedTags,
  }
}

async function findOwnedDraft(draftId: string, ctx: ContextWithUser) {
  const draft = await ctx.prisma.generatedElementDraft.findFirst({
    where: {
      id: draftId,
      elementType: DB.ElementType.FLASHCARD,
      build: { is: { ownerId: ctx.user.sub } },
    },
    include: { build: { select: { status: true } } },
  })
  if (!draft) {
    throw questionGenerationServiceError(
      'GENERATED_FLASHCARD_DRAFT_NOT_FOUND',
      'Generated flashcard draft not found'
    )
  }
  return draft
}

function assertDraftCanChange(
  draft: Awaited<ReturnType<typeof findOwnedDraft>>
) {
  if (!EDITABLE_BUILD_STATUSES.includes(draft.build.status)) {
    throw questionGenerationServiceError(
      'INVALID_STAGE',
      'Generated flashcards can only change after terminal publication'
    )
  }
  if (draft.savedElementId !== null) {
    return draftError('A saved generated flashcard is immutable')
  }
}

async function lockBuild(
  transaction: DB.Prisma.TransactionClient,
  buildId: string
) {
  await transaction.$queryRaw`
    SELECT "id"
    FROM "ElementGenerationBuild"
    WHERE "id" = ${buildId}::uuid
    FOR UPDATE
  `
}

export async function updateGeneratedFlashcardDraft(
  input: UpdateGeneratedFlashcardDraftInput,
  ctx: ContextWithUser
) {
  await assertQuestionGenerationPreviewAccess(ctx)
  const owned = await findOwnedDraft(input.draftId, ctx)
  assertDraftCanChange(owned)
  if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 0) {
    return draftError('Expected draft revision is invalid')
  }
  const current = normalizeGeneratedFlashcardEditable(input.current)
  return ctx.prisma.$transaction(async (transaction) => {
    await lockBuild(transaction, owned.buildId)
    const updated = await transaction.generatedElementDraft.updateMany({
      where: {
        id: owned.id,
        revision: input.expectedRevision,
        savedElementId: null,
        build: {
          is: {
            ownerId: ctx.user.sub,
            status: { in: EDITABLE_BUILD_STATUSES },
          },
        },
      },
      data: { current, revision: { increment: 1 } },
    })
    if (updated.count !== 1) {
      throw questionGenerationServiceError(
        'CONCURRENT_MODIFICATION',
        'Generated flashcard was changed by another request'
      )
    }
    return transaction.generatedElementDraft.findUniqueOrThrow({
      where: { id: owned.id },
    })
  })
}

export async function setGeneratedFlashcardDecision(
  input: {
    draftId: string
    decision: GeneratedFlashcardDecisionInput
    rejectionReason?: DB.GeneratedElementRejectionReason | null
    note?: string | null
  },
  ctx: ContextWithUser
) {
  await assertQuestionGenerationPreviewAccess(ctx)
  if (!Object.values(DB.GeneratedElementDecision).includes(input.decision)) {
    return draftError('Generated flashcard decision is invalid')
  }
  const draft = await findOwnedDraft(input.draftId, ctx)
  assertDraftCanChange(draft)
  const update = decisionUpdate(draft, input)
  if (update === null) return draft

  const updated = await ctx.prisma.generatedElementDraft.updateMany({
    where: {
      id: draft.id,
      savedElementId: null,
      build: { is: { status: { in: EDITABLE_BUILD_STATUSES } } },
    },
    data: update,
  })
  if (updated.count !== 1) {
    throw questionGenerationServiceError(
      'CONCURRENT_MODIFICATION',
      'Generated flashcard was saved by another request'
    )
  }
  return ctx.prisma.generatedElementDraft.findUniqueOrThrow({
    where: { id: draft.id },
  })
}
