import { mkdirSync, readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect, test } from '../util/fixtures.js'
import { getPrisma } from '../global-setup.js'
import { URL_MANAGE, USER_ID_TEST } from '../util/constants.js'
import {
  cleanupQuestionGenerationReviewFixture,
  seedQuestionGenerationReviewFixture,
} from '../util/fixtures/questionGenerationReview.js'
import { fillAnswerField, fillEditorField } from '../util/fixtures/elements.js'
import { gotoCommit } from '../util/workflow.js'

const FIXTURE_PREFIX = 'Synthetic question-generation review fixture'

type BuildQueryVariables = { id?: string; input?: { buildId?: string } }

// Synthetic ElementGenerationBuild payload for intercepted responses. Only the
// fields the review page reads are provided, so a cache merge keeps the real
// design summary and drafts of a seeded fixture build.
function syntheticBuild(buildId: string, status: string) {
  const timestamp = new Date().toISOString()
  return {
    __typename: 'ElementGenerationBuild',
    id: buildId,
    elementType: 'SC',
    status,
    stage: 'running',
    requestedElementCount: 4,
    generatedElementCount: 0,
    unresolvedElementCount: 0,
    warningCount: 0,
    retryCount: 0,
    errorCode: null,
    errorMessage: null,
    errorRetryable: false,
    startedAt: timestamp,
    completedAt: null,
    incompletePublishedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}

test.describe('Generated element review inbox', () => {
  test('reviews synthetic generated elements through the canonical editor', async ({
    loginLecturer,
    page,
  }) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const prisma = await getPrisma()
    const previousAccess = await prisma.user.findUniqueOrThrow({
      where: { id: USER_ID_TEST },
      select: { aiFeaturesEnabled: true, betaEnabled: true },
    })

    try {
      await prisma.user.update({
        where: { id: USER_ID_TEST },
        data: { aiFeaturesEnabled: true, betaEnabled: true },
      })
      const fixture = await seedQuestionGenerationReviewFixture()
      await loginLecturer()

      await gotoCommit(
        page,
        `${manageUrl}/elements/generate?buildId=${fixture.primaryBuildId}`
      )
      const review = page.getByTestId('generated-element-review')
      await expect(review.locator('tbody tr')).toHaveCount(20)
      for (const type of [
        'Single choice',
        'Multiple choice',
        'KPRIM',
        'Flashcard',
      ]) {
        await expect(review).toContainText(type)
      }
      await expect(review).toContainText('Synthetic course website')
      await expect(review).toContainText('Synthetic course handout.pdf')
      await expect(review).toContainText('Website')
      await expect(review).toContainText('Document')
      await expect(review).toContainText('Page 7')
      await expect(review).toContainText('Page 12')
      await expect(review).toContainText('Learning design')
      await expect(review).toContainText('Bloom: Understand')
      // Each of the 15 questions shows an estimate; flashcards have none.
      await expect(
        review.locator('[data-cy^="generated-element-estimated-difficulty-"]')
      ).toHaveCount(15)
      // The flagged draft explains itself with one reason node, an unflagged
      // draft renders none.
      await expect(
        review
          .getByTestId(`generated-element-row-${fixture.primaryDraftIds[4]}`)
          .getByRole('listitem')
      ).toHaveCount(1)
      await expect(
        review
          .getByTestId(`generated-element-row-${fixture.primaryDraftIds[2]}`)
          .getByRole('listitem')
      ).toHaveCount(0)
      await expect(review).toContainText('Updated')
      await expect(review).not.toContainText('.md')

      for (const [type, choiceCount] of [
        ['SC', 2],
        ['MC', 5],
        ['KPRIM', 4],
        ['FLASHCARD', 0],
      ] as const) {
        const draftId = fixture.draftIdsByType[type]
        await review.getByTestId(`element-generation-open-${draftId}`).click()
        const typeEditor = page.getByRole('dialog')
        await expect(
          typeEditor.getByTestId('insert-question-title')
        ).toBeVisible()
        await expect(
          typeEditor.getByTestId('insert-question-text')
        ).toBeVisible()
        await expect(
          typeEditor.getByTestId(/^insert-answer-field-/)
        ).toHaveCount(choiceCount)
        if (type === 'SC') {
          await typeEditor
            .getByTestId('insert-question-title')
            .fill(`${FIXTURE_PREFIX} unsaved close`)
          await typeEditor.getByTestId('close-element-modal').click()
          const discardChanges = page.getByRole('dialog', {
            name: 'Discard unsaved changes?',
          })
          await expect(discardChanges).toBeVisible()
          await discardChanges
            .getByTestId('cancel-discard-element-changes')
            .click()
          await expect(discardChanges).toBeHidden()
          await expect(typeEditor).toBeVisible()
          await typeEditor.getByTestId('close-element-modal').click()
          await discardChanges
            .getByTestId('confirm-discard-element-changes')
            .click()
        } else {
          await typeEditor.getByTestId('close-element-modal').click()
        }
        await expect(typeEditor).toBeHidden()
      }

      await expect(
        review.getByTestId('element-generation-filter-all')
      ).toHaveText('All (20)')
      await expect(
        review.getByTestId('element-generation-filter-open')
      ).toHaveText('Needs review (19)')
      await expect(
        review.getByTestId('element-generation-filter-attention')
      ).toHaveText('Needs attention (1)')
      await expect(
        review.getByTestId('element-generation-filter-kept')
      ).toHaveText('Kept (0)')
      await expect(
        review.getByTestId('element-generation-filter-discarded')
      ).toHaveText('Discarded (0)')

      const keepDraftId = fixture.primaryDraftIds[0]
      const discardDraftId = fixture.primaryDraftIds[1]
      const keepRow = review.getByTestId(`generated-element-row-${keepDraftId}`)
      const discardRow = review.getByTestId(
        `generated-element-row-${discardDraftId}`
      )

      await keepRow
        .getByTestId(`element-generation-open-${keepDraftId}`)
        .click()
      const editor = page.getByRole('dialog')
      await expect(editor.getByTestId('select-question-status')).toBeVisible()
      await expect(editor.getByTestId('insert-question-title')).toBeVisible()
      await expect(editor.getByTestId('insert-question-text')).toBeVisible()
      await expect(
        editor.getByTestId('generated-element-sources')
      ).toContainText('Page 7')
      await expect(
        editor.getByTestId('generated-element-sources')
      ).toContainText('Page 12')
      await expect(
        editor.getByTestId('generated-element-source-0')
      ).toHaveAttribute('href', 'https://example.invalid/synthetic-course')
      await expect(
        editor.getByTestId('generated-element-source-1')
      ).toHaveCount(0)
      await expect(
        editor.getByTestId('generated-element-sources')
      ).toContainText('Synthetic course handout.pdf')
      await expect(
        editor.getByTestId('generated-element-sources')
      ).toContainText('Document')

      const editedTitle = `${FIXTURE_PREFIX} SC 1 edited`
      await editor.getByTestId('insert-question-title').fill(editedTitle)
      await editor.getByTestId(`generated-element-keep-${keepDraftId}`).click()
      await expect(editor).toBeHidden()
      await expect(keepRow).toContainText('Kept')
      await expect(
        keepRow.getByTestId(`element-generation-open-saved-${keepDraftId}`)
      ).toHaveAttribute('href', /\?editElementId=\d+/)

      const savedElementDraft = await prisma.generatedElementDraft.findUnique({
        where: { id: keepDraftId },
        select: {
          savedElement: {
            select: {
              id: true,
              name: true,
              ownerId: true,
              type: true,
              status: true,
            },
          },
        },
      })
      const savedElement = savedElementDraft?.savedElement
      expect(savedElement).not.toBeNull()
      if (!savedElement) throw new Error('The kept draft has no saved element')
      expect(savedElement).toMatchObject({
        name: editedTitle,
        ownerId: USER_ID_TEST,
        type: 'SC',
        status: 'REVIEW',
      })
      const savedElementId = savedElement.id

      await discardRow
        .getByTestId(`element-generation-open-${discardDraftId}`)
        .click()
      const discardEditor = page.getByRole('dialog')
      await discardEditor
        .getByTestId(`generated-element-discard-${discardDraftId}`)
        .click()
      await expect(discardEditor).toBeHidden()
      await expect(discardRow).toContainText('Discarded')
      await review
        .getByTestId(`generated-element-rejection-UNCLEAR-${discardDraftId}`)
        .check()
      await review
        .getByTestId(`generated-element-rejection-submit-${discardDraftId}`)
        .click()
      await expect(
        discardRow.getByTestId(`generated-element-rejection-${discardDraftId}`)
      ).toBeVisible()

      await review.getByTestId('element-generation-filter-kept').click()
      await expect(review.locator('tbody tr')).toHaveCount(1)
      await review.getByTestId('element-generation-filter-discarded').click()
      await expect(review.locator('tbody tr')).toHaveCount(1)
      await review
        .getByTestId(`element-generation-restore-${discardDraftId}`)
        .click()
      await review.getByTestId('element-generation-filter-all').click()
      await expect(review.locator('tbody tr')).toHaveCount(20)
      await expect(discardRow).toContainText('Needs review')

      const roundTripEdits = {
        MC: {
          content: 'Edited multiple-choice prompt',
          choice: 'Edited multiple-choice answer',
        },
        KPRIM: {
          content: 'Edited KPRIM prompt',
          choice: 'Edited KPRIM answer',
        },
        FLASHCARD: {
          content: 'Edited flashcard front',
          explanation: 'Edited flashcard back',
        },
      } as const
      const roundTripTypes = Object.keys(roundTripEdits) as Array<
        keyof typeof roundTripEdits
      >
      for (const type of roundTripTypes) {
        const draftId = fixture.draftIdsByType[type]
        await review.getByTestId(`element-generation-open-${draftId}`).click()
        const roundTripEditor = page.getByRole('dialog')
        const edit = roundTripEdits[type]
        await fillEditorField(page, 'insert-question-text', edit.content, true)
        if ('choice' in edit) {
          await fillAnswerField(page, 0, edit.choice, true)
          await roundTripEditor.getByTestId('set-correctness-0').press(' ')
          await expect(
            roundTripEditor.getByTestId('set-correctness-0')
          ).toHaveAttribute('aria-checked', 'false')
        } else {
          await fillEditorField(
            page,
            'insert-question-explanation',
            edit.explanation,
            true
          )
        }
        await roundTripEditor
          .getByTestId(`generated-element-keep-${draftId}`)
          .click()
        await expect(roundTripEditor).toBeHidden()
      }

      const roundTripDrafts = await prisma.generatedElementDraft.findMany({
        where: {
          id: {
            in: roundTripTypes.map((type) => fixture.draftIdsByType[type]),
          },
        },
        select: {
          elementType: true,
          savedElement: {
            select: {
              type: true,
              status: true,
              content: true,
              explanation: true,
              basePoints: true,
              options: true,
            },
          },
        },
      })
      for (const draft of roundTripDrafts) {
        expect(draft.savedElement).not.toBeNull()
        if (!draft.savedElement) {
          throw new Error(`${draft.elementType} was not persisted`)
        }
        expect(draft.savedElement).toMatchObject({
          type: draft.elementType,
          status: 'REVIEW',
        })
        if (
          draft.elementType !== 'MC' &&
          draft.elementType !== 'KPRIM' &&
          draft.elementType !== 'FLASHCARD'
        ) {
          throw new Error(`Unexpected round-trip type ${draft.elementType}`)
        }
        const edit = roundTripEdits[draft.elementType]
        expect(draft.savedElement.content).toContain(edit.content)
        if (draft.elementType === 'FLASHCARD') {
          expect(draft.savedElement.explanation).toContain(
            roundTripEdits.FLASHCARD.explanation
          )
          expect(draft.savedElement.basePoints).toBe(false)
          expect(draft.savedElement.options).toEqual({})
        } else {
          const options = draft.savedElement.options as {
            choices: Array<{ value: string; correct: boolean }>
          }
          expect(options.choices).toHaveLength(
            draft.elementType === 'MC' ? 5 : 4
          )
          expect(options.choices[0]).toMatchObject({
            // ContentInput serializes edited rich text as markdown and may keep
            // a trailing newline from an empty final editor block; rendering is
            // unaffected, so assert the value without trailing whitespace.
            value: expect.stringContaining(
              roundTripEdits[draft.elementType].choice
            ),
            correct: false,
          })
        }
      }

      await page.reload()
      const reloadedReview = page.getByTestId('generated-element-review')
      await expect(reloadedReview).toBeVisible()
      await expect(
        reloadedReview.getByTestId(`generated-element-row-${keepDraftId}`)
      ).toContainText('Kept')
      await expect(
        reloadedReview.getByTestId(`generated-element-row-${discardDraftId}`)
      ).toContainText('Needs review')
      const openSaved = reloadedReview
        .getByTestId(`generated-element-row-${keepDraftId}`)
        .getByTestId(`element-generation-open-saved-${keepDraftId}`)
      await expect(openSaved).toHaveAttribute(
        'href',
        `/?editElementId=${savedElementId}`
      )
      await openSaved.click()
      await expect(page).toHaveURL(
        new RegExp(`[?&]editElementId=${savedElementId}(?:&|$)`)
      )
      const savedEditor = page.getByRole('dialog')
      await expect(
        savedEditor.getByTestId('insert-question-title')
      ).toHaveValue(editedTitle)
    } finally {
      try {
        await cleanupQuestionGenerationReviewFixture()
      } finally {
        await prisma.user.update({
          where: { id: USER_ID_TEST },
          data: previousAccess,
        })
      }
    }
  })

  test('explains quality flags and a pending save through reason nodes', async ({
    loginLecturer,
    page,
  }) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const prisma = await getPrisma()
    const previousAccess = await prisma.user.findUniqueOrThrow({
      where: { id: USER_ID_TEST },
      select: { aiFeaturesEnabled: true, betaEnabled: true },
    })

    try {
      await prisma.user.update({
        where: { id: USER_ID_TEST },
        data: { aiFeaturesEnabled: true, betaEnabled: true },
      })
      const fixture = await seedQuestionGenerationReviewFixture()
      await loginLecturer()

      await gotoCommit(
        page,
        `${manageUrl}/elements/generate?buildId=${fixture.attentionBuildId}`
      )
      const build = page.getByTestId('element-generation-build')
      const review = page.getByTestId('generated-element-review')
      await expect(review.locator('tbody tr')).toHaveCount(4)

      // Workflow warnings and per-element quality reasons are separate values:
      // the build reports two warnings while the drafts below render their own
      // reason nodes.
      await expect(build.getByRole('definition')).toHaveText([
        '4',
        '0',
        '2',
        '0',
      ])

      const reasons = (draftId: string) =>
        review
          .getByTestId(`generated-element-row-${draftId}`)
          .getByRole('listitem')

      // Every known flag maps to one reason, and any number of unknown flags
      // collapses into a single generic reason.
      await expect(reasons(fixture.attentionDraftIds.mixedFlags)).toHaveCount(4)
      await expect(reasons(fixture.attentionDraftIds.unknownFlags)).toHaveCount(
        1
      )
      // Advisory findings are listed as hints.
      await expect(
        review.getByTestId(
          `generated-element-hints-${fixture.attentionDraftIds.hintsOnly}`
        )
      ).toBeVisible()
      await expect(reasons(fixture.attentionDraftIds.hintsOnly)).toHaveCount(2)
      // Findings about the whole set are shown once, above the table.
      await expect(
        review
          .getByTestId('generated-element-set-findings')
          .getByRole('listitem')
      ).toHaveCount(1)
      // A pending library save is explained even without a quality flag.
      await expect(
        reasons(fixture.attentionDraftIds.acceptedUnsaved)
      ).toHaveCount(1)

      // Flagged drafts and the pending save need attention; the draft with
      // hints only stays in the open queue.
      await review.getByTestId('element-generation-filter-attention').click()
      await expect(review.locator('tbody tr')).toHaveCount(3)
      await review.getByTestId('element-generation-filter-open').click()
      await expect(review.locator('tbody tr')).toHaveCount(1)
      await expect(
        review.getByTestId(
          `generated-element-row-${fixture.attentionDraftIds.hintsOnly}`
        )
      ).toBeVisible()
    } finally {
      try {
        await cleanupQuestionGenerationReviewFixture()
      } finally {
        await prisma.user.update({
          where: { id: USER_ID_TEST },
          data: previousAccess,
        })
      }
    }
  })
})

test.describe('Generated element revision requests', () => {
  // The backend serves the revision capability only behind a worker switch, so
  // the journey enables it on the real capability answer.
  async function enableRevisionCapability(page: Page) {
    const persisted = JSON.parse(
      readFileSync(
        new URL(
          '../../packages/graphql/src/public/client.json',
          import.meta.url
        ),
        'utf8'
      )
    ) as Record<string, string>
    const operationNames = new Map(
      Object.entries(persisted).map(([name, hash]) => [hash, name])
    )
    const requests: Record<string, number> = {}
    await page.route('**/graphql*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const body = request.method() === 'POST' ? request.postDataJSON() : null
      const extensions =
        body?.extensions ??
        JSON.parse(url.searchParams.get('extensions') ?? '{}')
      const operation =
        body?.operationName ??
        url.searchParams.get('operationName') ??
        operationNames.get(extensions.persistedQuery?.sha256Hash)
      if (operation) requests[operation] = (requests[operation] ?? 0) + 1
      if (operation !== 'ElementGenerationCapabilities') {
        await route.continue()
        return
      }
      const response = await route.fetch()
      const json = await response.json()
      for (const capability of json.data?.elementGenerationCapabilities
        ?.typeCapabilities ?? []) {
        capability.supportsIndividualRegeneration =
          capability.elementType !== 'FLASHCARD'
      }
      await route.fulfill({ response, json })
    })
    return requests
  }

  async function withFixture(
    run: (
      fixture: Awaited<ReturnType<typeof seedQuestionGenerationReviewFixture>>
    ) => Promise<void>
  ) {
    const prisma = await getPrisma()
    const previousAccess = await prisma.user.findUniqueOrThrow({
      where: { id: USER_ID_TEST },
      select: { aiFeaturesEnabled: true, betaEnabled: true },
    })
    try {
      await prisma.user.update({
        where: { id: USER_ID_TEST },
        data: { aiFeaturesEnabled: true, betaEnabled: true },
      })
      await run(await seedQuestionGenerationReviewFixture())
    } finally {
      try {
        await cleanupQuestionGenerationReviewFixture()
      } finally {
        await prisma.user.update({
          where: { id: USER_ID_TEST },
          data: previousAccess,
        })
      }
    }
  }

  test('offers the request for questions only and shows every request state', async ({
    loginLecturer,
    page,
  }) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await withFixture(async (fixture) => {
      const requests = await enableRevisionCapability(page)
      await loginLecturer()

      // A mixed build offers the action on question rows and not on the card.
      await gotoCommit(
        page,
        `${manageUrl}/elements/generate?buildId=${fixture.primaryBuildId}`
      )
      const primary = page.getByTestId('generated-element-review')
      await expect(
        primary.getByTestId(
          `element-generation-revise-${fixture.draftIdsByType.SC}`
        )
      ).toBeVisible()
      await expect(
        primary.getByTestId(
          `element-generation-revise-${fixture.draftIdsByType.FLASHCARD}`
        )
      ).toHaveCount(0)

      await gotoCommit(
        page,
        `${manageUrl}/elements/generate?buildId=${fixture.revisionBuildId}`
      )
      const review = page.getByTestId('generated-element-review')
      const ids = fixture.revisionDraftIds

      // Running: progress and note, and no new request or editing.
      const running = review.getByTestId(
        `generated-element-revision-status-${ids.running}`
      )
      await expect(running).toHaveAttribute('data-state', 'running')
      await expect(running).toContainText('Make the distractors more plausible')
      await expect(
        review.getByTestId(`element-generation-revise-${ids.running}`)
      ).toHaveCount(0)
      await expect(
        review.getByTestId(`element-generation-open-${ids.running}`)
      ).toHaveCount(0)

      // Failed: the reason, the retry and the earlier request as history.
      const failed = review.getByTestId(
        `generated-element-revision-status-${ids.failed}`
      )
      await expect(failed).toHaveAttribute('data-state', 'failed')
      await expect(failed).toContainText('Synthetic revision failure.')
      await expect(failed).toContainText('Shorter stem please')
      await expect(
        review.getByTestId(`generated-element-revision-retry-${ids.failed}`)
      ).toBeVisible()
      await expect(
        review.getByTestId(`generated-element-revision-history-${ids.failed}`)
      ).toHaveAttribute('data-count', '1')

      // Finished: the original keeps its note, the revised draft is labelled.
      const finished = review.getByTestId(
        `generated-element-revision-status-${ids.original}`
      )
      await expect(finished).toHaveAttribute('data-state', 'completed')
      await expect(finished).toContainText('Use a real-world example')
      const revisedLabel = review.getByTestId(
        `generated-element-revision-of-${ids.revised}`
      )
      await expect(revisedLabel).toContainText('Use a real-world example')

      // A plain draft can request a revision with an optional note.
      await review.getByTestId(`element-generation-revise-${ids.plain}`).click()
      const note = review.getByTestId(
        `generated-element-revision-note-${ids.plain}`
      )
      await expect(note).toHaveAttribute('maxlength', '1000')
      await expect(
        review.getByTestId(`generated-element-evidence-purged-${ids.plain}`)
      ).toHaveCount(0)

      // Polling continues while a child build is unfinished.
      const before = requests.ElementGenerationBuild ?? 0
      await expect
        .poll(() => requests.ElementGenerationBuild ?? 0, { timeout: 15_000 })
        .toBeGreaterThan(before + 1)
    })
  })

  test('submits the note and hints when the source material is gone', async ({
    loginLecturer,
    page,
  }) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await withFixture(async (fixture) => {
      await enableRevisionCapability(page)
      await loginLecturer()
      await gotoCommit(
        page,
        `${manageUrl}/elements/generate?buildId=${fixture.purgedBuildId}`
      )
      const review = page.getByTestId('generated-element-review')
      await review
        .getByTestId(`element-generation-revise-${fixture.purgedDraftId}`)
        .click()
      await expect(
        review.getByTestId(
          `generated-element-evidence-purged-${fixture.purgedDraftId}`
        )
      ).toBeVisible()

      // The backend refuses the request without the revision worker, so the
      // submitted variables are asserted on the intercepted mutation.
      const mutation = page.waitForRequest(
        (request) =>
          request.method() === 'POST' &&
          (request.postData() ?? '').includes('SetGeneratedElementDecision')
      )
      await review
        .getByTestId(`generated-element-revision-note-${fixture.purgedDraftId}`)
        .fill('Ask about the second example')
      await review
        .getByTestId(
          `generated-element-revision-submit-${fixture.purgedDraftId}`
        )
        .click()
      const input = (await mutation).postDataJSON().variables.input
      expect(input).toEqual({
        draftId: fixture.purgedDraftId,
        decision: 'REVISION_REQUESTED',
        note: 'Ask about the second example',
      })
    })
  })
})

test.describe('Background generation notifications', () => {
  test('keeps review, completion, partial, and failure outcomes distinct', async ({
    page,
    loginLecturer,
  }) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const reviewBuildId = '00000000-0000-4000-8000-0000000000a1'
    const failedBuildId = '00000000-0000-4000-8000-0000000000a2'
    const partialBuildId = '00000000-0000-4000-8000-0000000000a3'
    const statusByBuildId = new Map<string, string>()
    let interceptedPolls = 0

    // The provider polls ElementGenerationBuild while a job is tracked, so the
    // notification lifecycle is driven with synthetic responses for that
    // operation only.
    await page.route('**/api/graphql**', async (route) => {
      const request = route.request()
      let operationName: string | undefined
      let variables: { id?: string } | undefined

      if (request.method() === 'GET') {
        const url = new URL(request.url())
        operationName = url.searchParams.get('operationName') ?? undefined
        const rawVariables = url.searchParams.get('variables')
        if (rawVariables) {
          variables = JSON.parse(rawVariables) as { id?: string }
        }
      } else {
        const body = request.postDataJSON() as {
          operationName?: string
          variables?: { id?: string }
        }
        operationName = body?.operationName
        variables = body?.variables
      }

      if (operationName !== 'ElementGenerationBuild') {
        await route.fallback()
        return
      }

      const buildId = variables?.id ?? ''
      const status = statusByBuildId.get(buildId)
      if (status === undefined) {
        // Builds are answered from the real backend unless a synthetic status
        // was registered for them.
        await route.fallback()
        return
      }

      interceptedPolls += 1
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'cache-control': 'no-store' },
        body: JSON.stringify({
          data: {
            elementGenerationBuild: {
              __typename: 'ElementGenerationBuild',
              id: buildId,
              status,
              generatedElementCount: 3,
              requestedElementCount: 4,
            },
          },
        }),
      })
    })

    await loginLecturer()
    await expect(page.getByTestId('element-library-sidebar')).toBeVisible({
      timeout: 20_000,
    })

    const preActionUrl = page.url()
    const tracker = page.getByTestId('generation-status')
    const toaster = page.getByLabel(/Notifications/)
    const toasts = toaster.locator('[data-sonner-toast]')
    const warningToasts = toaster.locator(
      '[data-sonner-toast][data-type="warning"]'
    )
    const successToasts = toaster.locator(
      '[data-sonner-toast][data-type="success"]'
    )
    const errorToasts = toaster.locator(
      '[data-sonner-toast][data-type="error"]'
    )
    const completeAction = successToasts.locator('button[data-action]')

    const startGeneration = (buildId: string) =>
      page.evaluate((id) => {
        window.dispatchEvent(
          new CustomEvent('klicker:generation-started', {
            detail: {
              kind: 'element',
              id,
              label: `Synthetic background build ${id}`,
              startedAt: Date.now(),
            },
          })
        )
      }, buildId)

    // A running build stays tracked and raises no notification, even after it
    // has been polled more than once.
    statusByBuildId.set(reviewBuildId, 'RUNNING')
    const pollsBeforeStart = interceptedPolls
    await startGeneration(reviewBuildId)
    await expect(tracker).toBeVisible({ timeout: 15_000 })
    await expect
      .poll(() => interceptedPolls, { timeout: 15_000 })
      .toBeGreaterThanOrEqual(pollsBeforeStart + 2)
    await expect(tracker).toBeVisible()
    await expect(toasts).toHaveCount(0)

    // Each approval gate pauses tracking without claiming completion.
    for (const status of [
      'WAITING_FOR_DESIGN_REVIEW',
      'WAITING_FOR_PLAN_REVIEW',
      'AWAITING_INCOMPLETE_PUBLICATION',
    ]) {
      statusByBuildId.set(reviewBuildId, status)
      await expect(tracker).toHaveCount(0, { timeout: 20_000 })
      await expect(toasts).toHaveCount(1)
      await expect(warningToasts).toHaveCount(1)
      await expect(warningToasts.locator('button[data-action]')).toHaveCount(1)
      await warningToasts.locator('button[data-close-button]').focus()
      await warningToasts.locator('button[data-close-button]').press('Enter')
      await expect(toasts).toHaveCount(0)
      statusByBuildId.set(reviewBuildId, 'RUNNING')
      await startGeneration(reviewBuildId)
      await expect(tracker).toBeVisible({ timeout: 15_000 })
    }

    // The same job can complete after re-registration by its caller.
    statusByBuildId.set(reviewBuildId, 'COMPLETED')
    await expect(tracker).toHaveCount(0, { timeout: 20_000 })
    await expect(toasts).toHaveCount(1)
    await expect(successToasts).toHaveCount(1)
    await expect(completeAction).toHaveCount(1)

    // A completion notification does not navigate on its own.
    await expect(page).toHaveURL(preActionUrl)

    await gotoCommit(page, manageUrl)
    await expect(page.getByTestId('element-library-sidebar')).toBeVisible({
      timeout: 20_000,
    })

    // A failed build reports an error without offering an action.
    statusByBuildId.set(failedBuildId, 'RUNNING')
    await startGeneration(failedBuildId)
    await expect(tracker).toBeVisible({ timeout: 15_000 })
    statusByBuildId.set(failedBuildId, 'FAILED')
    await expect(tracker).toHaveCount(0, { timeout: 20_000 })
    await expect(toasts).toHaveCount(1)
    await expect(errorToasts).toHaveCount(1)
    await expect(errorToasts.locator('button[data-action]')).toHaveCount(0)
    await expect(errorToasts.locator('button[data-close-button]')).toHaveCount(
      1
    )

    // A partial result is announced as an actionable, non-success outcome.
    statusByBuildId.set(partialBuildId, 'RUNNING')
    await startGeneration(partialBuildId)
    await expect(tracker).toBeVisible({ timeout: 15_000 })
    statusByBuildId.set(partialBuildId, 'INCOMPLETE')
    await expect(tracker).toHaveCount(0, { timeout: 20_000 })
    await expect(toasts).toHaveCount(2)
    await expect(warningToasts.locator('button[data-action]')).toHaveCount(1)

    // A notification for a real build completes against the real backend, so
    // its action can be followed to the fully rendered build page.
    const prisma = await getPrisma()
    const previousAccess = await prisma.user.findUniqueOrThrow({
      where: { id: USER_ID_TEST },
      select: { aiFeaturesEnabled: true, betaEnabled: true },
    })

    try {
      await prisma.user.update({
        where: { id: USER_ID_TEST },
        data: { aiFeaturesEnabled: true, betaEnabled: true },
      })
      const fixture = await seedQuestionGenerationReviewFixture()
      await startGeneration(fixture.primaryBuildId)
      await expect(successToasts).toHaveCount(1)
      await expect(completeAction).toHaveCount(1)
      await completeAction.focus()
      await completeAction.press('Enter')
      await expect(page).toHaveURL(
        new RegExp(`/elements/generate\\?buildId=${fixture.primaryBuildId}`)
      )
      await expect(page.getByTestId('element-generation-build')).toBeVisible({
        timeout: 20_000,
      })
    } finally {
      try {
        await cleanupQuestionGenerationReviewFixture()
      } finally {
        await prisma.user.update({
          where: { id: USER_ID_TEST },
          data: previousAccess,
        })
      }
    }
  })

  test('re-arms the tracked build only after a successful approval', async ({
    page,
    loginLecturer,
  }) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const statusByBuildId = new Map<string, string>()
    let reviewCalls = 0
    let approvalFails = true

    // The approval mutation is answered synthetically so the gate outcome can
    // be driven without touching the real build. The build query is only
    // answered once a synthetic status was registered for that build, so the
    // initial page render still uses the seeded fixture build.
    await page.route('**/api/graphql**', async (route) => {
      const request = route.request()
      let operationName: string | undefined
      let variables: BuildQueryVariables | undefined

      if (request.method() === 'GET') {
        const url = new URL(request.url())
        operationName = url.searchParams.get('operationName') ?? undefined
        const rawVariables = url.searchParams.get('variables')
        if (rawVariables) {
          variables = JSON.parse(rawVariables) as BuildQueryVariables
        }
      } else {
        const body = request.postDataJSON() as {
          operationName?: string
          variables?: BuildQueryVariables
        }
        operationName = body?.operationName
        variables = body?.variables
      }

      if (operationName === 'ReviewElementGeneration') {
        reviewCalls += 1
        const buildId = variables?.input?.buildId ?? ''
        if (approvalFails) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              errors: [
                {
                  message: 'Synthetic approval failure',
                  extensions: { code: 'SYNTHETIC_APPROVAL_FAILED' },
                },
              ],
            }),
          })
          return
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: {
              reviewElementGeneration: syntheticBuild(buildId, 'RUNNING'),
            },
          }),
        })
        return
      }

      if (operationName !== 'ElementGenerationBuild') {
        await route.fallback()
        return
      }

      const buildId = variables?.id ?? ''
      const status = statusByBuildId.get(buildId)
      if (status === undefined) {
        await route.fallback()
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'cache-control': 'no-store' },
        body: JSON.stringify({
          data: { elementGenerationBuild: syntheticBuild(buildId, status) },
        }),
      })
    })

    const prisma = await getPrisma()
    const previousAccess = await prisma.user.findUniqueOrThrow({
      where: { id: USER_ID_TEST },
      select: { aiFeaturesEnabled: true, betaEnabled: true },
    })

    try {
      await prisma.user.update({
        where: { id: USER_ID_TEST },
        data: { aiFeaturesEnabled: true, betaEnabled: true },
      })
      const fixture = await seedQuestionGenerationReviewFixture()
      await loginLecturer()

      await gotoCommit(
        page,
        `${manageUrl}/elements/generate?buildId=${fixture.gateBuildId}`
      )
      const approve = page.getByTestId('element-generation-approve-gate')
      await expect(approve).toBeVisible({ timeout: 20_000 })
      const tracker = page.getByTestId('generation-status')
      const toaster = page.getByLabel(/Notifications/)
      const successToasts = toaster.locator(
        '[data-sonner-toast][data-type="success"]'
      )
      const warningToasts = toaster.locator(
        '[data-sonner-toast][data-type="warning"]'
      )

      // A failed approval is reported and must not re-register the job.
      await expect(approve).toBeEnabled()
      await approve.click()
      await expect(
        page.getByTestId('element-generation-action-error')
      ).toBeVisible({ timeout: 20_000 })
      await expect.poll(() => reviewCalls).toBe(1)
      await expect(tracker).toHaveCount(0)
      await expect(successToasts).toHaveCount(0)
      await expect(warningToasts).toHaveCount(0)

      // An approved gate re-registers the same build, which then completes.
      statusByBuildId.set(fixture.gateBuildId, 'RUNNING')
      approvalFails = false
      await approve.click()
      await expect.poll(() => reviewCalls).toBe(2)
      await expect(tracker).toBeVisible({ timeout: 20_000 })
      await expect(successToasts).toHaveCount(0)
      await expect(warningToasts).toHaveCount(0)
      await expect(
        page.getByTestId('element-generation-action-error')
      ).toHaveCount(0)

      statusByBuildId.set(fixture.gateBuildId, 'COMPLETED')
      await expect(tracker).toHaveCount(0, { timeout: 30_000 })
      await expect(successToasts).toHaveCount(1)
      await expect(successToasts.locator('button[data-action]')).toHaveCount(1)
    } finally {
      try {
        await cleanupQuestionGenerationReviewFixture()
      } finally {
        await prisma.user.update({
          where: { id: USER_ID_TEST },
          data: previousAccess,
        })
      }
    }
  })
})

test('generation configuration follows graph language and scopes focus to questions', async ({
  loginLecturer,
  page,
}) => {
  const submitted: Array<Record<string, unknown>> = []
  const persisted = JSON.parse(
    readFileSync(
      new URL('../../packages/graphql/src/public/client.json', import.meta.url),
      'utf8'
    )
  ) as Record<string, string>
  const operationNames = new Map(
    Object.entries(persisted).map(([name, hash]) => [hash, name])
  )
  const sources = ['en', 'de'].map((language, index) => ({
    kbId: `b2000000-0000-4000-8000-00000000000${index}`,
    kbName: `Synthetic ${language} course`,
    preparationState: 'READY',
    preparationPendingReason: null,
    basis: {
      graphBuildId: `b1000000-0000-4000-8000-00000000000${index}`,
      fingerprint: `synthetic-basis-${index}`,
      language,
      indexedAt: '2026-09-01T00:00:00Z',
      recentChangesExcluded: false,
      sourceCount: 1,
      sources: [
        {
          resourceId: `b3000000-0000-4000-8000-00000000000${index}`,
          title: 'Synthetic course evidence',
          sourceFile: `course-${index}.md`,
          pageCount: null,
        },
      ],
    },
  }))
  await page.route('**/graphql*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const body = request.method() === 'POST' ? request.postDataJSON() : null
    const extensions =
      body?.extensions ?? JSON.parse(url.searchParams.get('extensions') ?? '{}')
    const operation =
      body?.operationName ??
      url.searchParams.get('operationName') ??
      operationNames.get(extensions.persistedQuery?.sha256Hash)
    let data: unknown
    if (operation === 'ElementGenerationSourcesWithLanguage') {
      data = { elementGenerationSources: sources }
    } else if (operation === 'ElementGenerationCapabilities') {
      data = {
        elementGenerationCapabilities: {
          configured: true,
          elementTypes: ['SC', 'FLASHCARD'],
          languages: ['de', 'en'],
          bloomLevels: [
            'remember',
            'understand',
            'apply',
            'analyze',
            'evaluate',
          ],
          difficultyLevels: [1, 2, 3, 4, 5],
          supportsIndividualRegeneration: false,
          typeCapabilities: ['SC', 'FLASHCARD'].map((elementType) => ({
            elementType,
            reviewGates: elementType === 'SC' ? ['DESIGN', 'PLAN'] : [],
            supportsSourceScopes: elementType === 'SC',
            supportsDifficulty: elementType === 'SC',
            supportsBloomLevels: elementType === 'SC',
            supportsFocusTopic: elementType === 'SC',
            supportsRetry: elementType === 'FLASHCARD',
            supportsIncompletePublication: elementType === 'FLASHCARD',
            supportsIndividualRegeneration: false,
          })),
        },
      }
    } else if (operation === 'StartElementGeneration') {
      submitted.push(body.variables.input)
      await route.fulfill({
        json: { errors: [{ message: 'Synthetic dispatch intercepted' }] },
      })
      return
    } else {
      await route.continue()
      return
    }
    await route.fulfill({ json: { data } })
  })
  await loginLecturer()
  const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
  const gallery = new URL(
    '../../project/_local/gallery/kg-generation-simplification/',
    import.meta.url
  )
  mkdirSync(gallery, { recursive: true })
  for (const locale of ['en', 'de']) {
    await gotoCommit(
      page,
      `${manageUrl}${locale === 'de' ? '/de' : ''}/elements/generate?kbId=${sources[0].kbId}`
    )
    const language = page.getByTestId('element-generation-language')
    await expect(language).toHaveValue('en')
    await expect(language).toBeDisabled()
    await page
      .getByTestId(`element-generation-source-${sources[1].kbId}`)
      .check()
    await expect(language).toHaveValue('de')
    await page
      .getByTestId(`element-generation-source-${sources[0].kbId}`)
      .check()
    await page
      .getByTestId('element-generation-focus-topic')
      .fill('Synthetic topic')
    for (const [width, height, size] of [
      [1440, 1000, 'desktop'],
      [390, 844, 'mobile'],
    ] as const) {
      await page.setViewportSize({ width, height })
      await language.locator('xpath=ancestor::section').screenshot({
        path: new URL(`questions-${locale}-${size}.png`, gallery).pathname,
      })
    }
    await page.getByTestId('element-generation-start').click()
    await expect.poll(() => submitted.length).toBe(locale === 'en' ? 1 : 3)
    expect(submitted.at(-1)).toMatchObject({
      kbId: sources[0].kbId,
      graphBuildId: sources[0].basis.graphBuildId,
      basisFingerprint: sources[0].basis.fingerprint,
      language: 'en',
      focusTopic: 'Synthetic topic',
      elementType: 'SC',
    })
    await page
      .getByTestId('element-generation-type-flashcard')
      .locator('..')
      .click()
    await expect(
      page.getByTestId('element-generation-type-flashcard')
    ).toBeChecked()
    await expect(
      page.getByTestId('element-generation-focus-topic')
    ).toHaveCount(0)
    await page.getByTestId('element-generation-start').click()
    await expect.poll(() => submitted.length).toBe(locale === 'en' ? 2 : 4)
    expect(submitted.at(-1)).not.toHaveProperty('focusTopic')
    await page.reload()
    await expect(language).toHaveValue('en')
  }
})

test('refreshes the generation capabilities after a rejected submission', async ({
  loginLecturer,
  page,
}) => {
  const submitted: Array<Record<string, unknown>> = []
  const persisted = JSON.parse(
    readFileSync(
      new URL('../../packages/graphql/src/public/client.json', import.meta.url),
      'utf8'
    )
  ) as Record<string, string>
  const operationNames = new Map(
    Object.entries(persisted).map(([name, hash]) => [hash, name])
  )
  const source = {
    kbId: 'b2000000-0000-4000-8000-00000000000a',
    kbName: 'Synthetic focus course',
    preparationState: 'READY',
    preparationPendingReason: null,
    basis: {
      graphBuildId: 'b1000000-0000-4000-8000-00000000000a',
      fingerprint: 'synthetic-basis-a',
      language: 'en',
      indexedAt: '2026-09-01T00:00:00Z',
      recentChangesExcluded: false,
      sourceCount: 1,
      sources: [
        {
          resourceId: 'b3000000-0000-4000-8000-00000000000a',
          title: 'Synthetic course evidence',
          sourceFile: 'course.md',
          pageCount: null,
        },
      ],
    },
  }
  // The first capability answer still offers focus; every answer after the
  // rejection reflects the actor's current rollout.
  let capabilityCalls = 0
  let focusAdmitted = true
  await page.route('**/graphql*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const body = request.method() === 'POST' ? request.postDataJSON() : null
    const extensions =
      body?.extensions ?? JSON.parse(url.searchParams.get('extensions') ?? '{}')
    const operation =
      body?.operationName ??
      url.searchParams.get('operationName') ??
      operationNames.get(extensions.persistedQuery?.sha256Hash)
    if (operation === 'ElementGenerationSourcesWithLanguage') {
      await route.fulfill({
        json: { data: { elementGenerationSources: [source] } },
      })
      return
    }
    if (operation === 'ElementGenerationCapabilities') {
      capabilityCalls += 1
      await route.fulfill({
        json: {
          data: {
            elementGenerationCapabilities: {
              configured: true,
              elementTypes: ['SC'],
              languages: ['en'],
              bloomLevels: ['remember'],
              difficultyLevels: [1, 2, 3, 4, 5],
              supportsIndividualRegeneration: false,
              typeCapabilities: [
                {
                  elementType: 'SC',
                  reviewGates: ['DESIGN', 'PLAN'],
                  supportsSourceScopes: true,
                  supportsDifficulty: true,
                  supportsBloomLevels: true,
                  supportsFocusTopic: focusAdmitted,
                  supportsRetry: false,
                  supportsIncompletePublication: false,
                  supportsIndividualRegeneration: false,
                },
              ],
            },
          },
        },
      })
      return
    }
    if (operation === 'StartElementGeneration') {
      submitted.push(body.variables.input)
      focusAdmitted = false
      await route.fulfill({
        json: {
          errors: [
            {
              message: 'This deployment does not support question focus topics',
              extensions: { code: 'CONFIGURATION_INVALID' },
            },
          ],
        },
      })
      return
    }
    await route.continue()
  })
  await loginLecturer()
  const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
  await gotoCommit(page, `${manageUrl}/elements/generate?kbId=${source.kbId}`)

  const focus = page.getByTestId('element-generation-focus-topic')
  await expect(focus).toBeVisible()
  await focus.fill('Synthetic topic')
  await page.getByTestId('element-generation-start').click()

  // The rejection is surfaced, and the form re-reads the capabilities it acted
  // on instead of keeping a control the deployment would refuse again.
  // Next.js renders its own route announcer with role="alert", so match the
  // submission error by its text.
  await expect(
    page.getByRole('alert').filter({ hasText: 'CONFIGURATION_INVALID' })
  ).toBeVisible()
  await expect(focus).toHaveCount(0)
  await expect.poll(() => capabilityCalls).toBeGreaterThan(1)
  expect(submitted).toHaveLength(1)
  expect(submitted[0]).toMatchObject({
    kbId: source.kbId,
    graphBuildId: source.basis.graphBuildId,
    basisFingerprint: source.basis.fingerprint,
    focusTopic: 'Synthetic topic',
  })
})

test.describe('Generation source readiness', () => {
  type SyntheticSource = {
    kbId: string
    kbName: string
    preparationState: string
    preparationPendingReason: string | null
    basis: {
      graphBuildId: string
      fingerprint: string
      language: string
      indexedAt: string
      recentChangesExcluded: boolean
      sourceCount: number
      sources: Array<{
        resourceId: string
        title: string
        sourceFile: string
        pageCount: number | null
      }>
    } | null
  }

  function syntheticSource(
    suffix: string,
    preparationState: string,
    resourceSuffixes: string[] = [suffix]
  ): SyntheticSource {
    return {
      kbId: `b2100000-0000-4000-8000-00000000000${suffix}`,
      kbName: `Synthetic readiness course ${suffix}`,
      preparationState,
      preparationPendingReason: null,
      basis:
        preparationState === 'READY'
          ? {
              graphBuildId: `b1100000-0000-4000-8000-00000000000${suffix}`,
              fingerprint: `synthetic-readiness-${resourceSuffixes.join('')}`,
              language: 'en',
              indexedAt: '2026-09-01T00:00:00Z',
              recentChangesExcluded: false,
              sourceCount: resourceSuffixes.length,
              sources: resourceSuffixes.map((resource) => ({
                resourceId: `b3100000-0000-4000-8000-00000000000${resource}`,
                title: `Synthetic material ${resource}`,
                sourceFile: `material-${resource}.md`,
                pageCount: null,
              })),
            }
          : null,
    }
  }

  // Serves the generation form from synthetic sources. `sources` is read on
  // every request so a test can change the preparation between refreshes.
  async function routeGenerationForm(
    page: Page,
    options: {
      sources: () => SyntheticSource[]
      onStart: (input: Record<string, unknown>) => unknown
    }
  ) {
    const persisted = JSON.parse(
      readFileSync(
        new URL(
          '../../packages/graphql/src/public/client.json',
          import.meta.url
        ),
        'utf8'
      )
    ) as Record<string, string>
    const operationNames = new Map(
      Object.entries(persisted).map(([name, hash]) => [hash, name])
    )
    const counts = { sources: 0 }
    await page.route('**/graphql*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const body = request.method() === 'POST' ? request.postDataJSON() : null
      const extensions =
        body?.extensions ??
        JSON.parse(url.searchParams.get('extensions') ?? '{}')
      const operation =
        body?.operationName ??
        url.searchParams.get('operationName') ??
        operationNames.get(extensions.persistedQuery?.sha256Hash)
      if (operation === 'ElementGenerationSourcesWithLanguage') {
        counts.sources += 1
        await route.fulfill({
          json: { data: { elementGenerationSources: options.sources() } },
        })
        return
      }
      if (operation === 'ElementGenerationCapabilities') {
        await route.fulfill({
          json: {
            data: {
              elementGenerationCapabilities: {
                configured: true,
                elementTypes: ['SC'],
                languages: ['en'],
                bloomLevels: ['understand'],
                difficultyLevels: [1, 2, 3, 4, 5],
                supportsIndividualRegeneration: false,
                typeCapabilities: [
                  {
                    elementType: 'SC',
                    reviewGates: ['DESIGN', 'PLAN'],
                    supportsSourceScopes: true,
                    supportsDifficulty: true,
                    supportsBloomLevels: true,
                    supportsFocusTopic: false,
                    supportsRetry: false,
                    supportsIncompletePublication: false,
                    supportsIndividualRegeneration: false,
                  },
                ],
              },
            },
          },
        })
        return
      }
      if (operation === 'StartElementGeneration') {
        await route.fulfill({ json: options.onStart(body.variables.input) })
        return
      }
      await route.continue()
    })
    return counts
  }

  async function refreshOnReturn(page: Page) {
    await page.evaluate(() =>
      document.dispatchEvent(new Event('visibilitychange'))
    )
  }

  test('keeps a requested unready knowledge base selected while another is ready', async ({
    loginLecturer,
    page,
  }) => {
    const ready = syntheticSource('1', 'READY')
    let requested: SyntheticSource = {
      ...syntheticSource('2', 'QUEUED'),
      preparationPendingReason: 'SETTINGS_CHANGED',
    }
    const delayed = syntheticSource('3', 'DELAYED')
    const submitted: Array<Record<string, unknown>> = []
    const counts = await routeGenerationForm(page, {
      sources: () => [ready, requested, delayed],
      onStart: (input) => {
        submitted.push(input)
        return { errors: [{ message: 'Synthetic dispatch intercepted' }] }
      },
    })
    await loginLecturer()
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await gotoCommit(
      page,
      `${manageUrl}/elements/generate?kbId=${requested.kbId}`
    )

    await expect(
      page.getByTestId(`element-generation-source-${requested.kbId}`)
    ).toBeChecked()
    const detail = page.getByTestId('element-generation-preparation-detail')
    await expect(detail).toHaveAttribute('data-state', 'QUEUED')
    await expect(
      page.getByTestId('element-generation-settings-changed')
    ).toBeVisible()
    await expect(
      page.getByTestId('element-generation-preparation-contact')
    ).toHaveCount(0)
    await expect(
      page.getByTestId(`element-generation-preparation-${delayed.kbId}`)
    ).toHaveAttribute('data-state', 'DELAYED')
    await expect(
      page.getByTestId(`element-generation-preparation-${ready.kbId}`)
    ).toHaveCount(0)

    // An unready selection is never submitted, and no other KB stands in.
    await page.getByTestId('element-generation-start').click()
    await expect(page.getByTestId('element-generation-scope-0')).toHaveCount(0)

    // Finished preparation updates the form on return but starts nothing.
    requested = syntheticSource('2', 'READY')
    const before = counts.sources
    await refreshOnReturn(page)
    await expect.poll(() => counts.sources).toBeGreaterThan(before)
    await expect(detail).toHaveCount(0)
    await expect(page.getByTestId('element-generation-scope-0')).toBeVisible()
    await expect(
      page.getByTestId(`element-generation-source-${requested.kbId}`)
    ).toBeChecked()
    expect(submitted).toHaveLength(0)

    // A delayed KB offers the escalation route instead of a waiting time.
    await page.getByTestId(`element-generation-source-${delayed.kbId}`).check()
    await expect(detail).toHaveAttribute('data-state', 'DELAYED')
    await expect(
      page.getByTestId('element-generation-preparation-contact')
    ).toHaveAttribute('href', /^mailto:/)
  })

  test('reports a missing requested knowledge base without substituting another', async ({
    loginLecturer,
    page,
  }) => {
    const ready = syntheticSource('4', 'READY')
    const submitted: Array<Record<string, unknown>> = []
    await routeGenerationForm(page, {
      sources: () => [ready],
      onStart: (input) => {
        submitted.push(input)
        return { errors: [{ message: 'Synthetic dispatch intercepted' }] }
      },
    })
    await loginLecturer()
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await gotoCommit(
      page,
      `${manageUrl}/elements/generate?kbId=b2100000-0000-4000-8000-0000000000ff`
    )

    await expect(
      page.getByTestId('element-generation-requested-source-missing')
    ).toBeVisible()
    await expect(
      page.getByTestId(`element-generation-source-${ready.kbId}`)
    ).not.toBeChecked()
    await page.getByTestId('element-generation-start').click()
    await expect(page.getByTestId('element-generation-start')).toBeEnabled()
    expect(submitted).toHaveLength(0)
  })

  test('shows the refreshed basis after a basis-changed rejection', async ({
    loginLecturer,
    page,
  }) => {
    let current = syntheticSource('5', 'READY', ['5', '6', '7'])
    const submitted: Array<Record<string, unknown>> = []
    const counts = await routeGenerationForm(page, {
      sources: () => [current],
      onStart: (input) => {
        submitted.push(input)
        if (submitted.length === 1) {
          // The basis moves on while the lecturer reviews the form.
          current = syntheticSource('5', 'READY', ['5', '6'])
          return {
            errors: [
              {
                message: 'Synthetic basis changed',
                extensions: { code: 'KB_GRAPH_BASIS_CHANGED' },
              },
            ],
          }
        }
        return { errors: [{ message: 'Synthetic dispatch intercepted' }] }
      },
    })
    await loginLecturer()
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await gotoCommit(
      page,
      `${manageUrl}/elements/generate?kbId=${current.kbId}`
    )

    await expect(page.getByTestId('element-generation-scope-2')).toBeVisible()
    // A deselected source stays deselected when the basis is refreshed.
    await page.getByTestId('element-generation-scope-0').uncheck()
    const before = counts.sources
    await page.getByTestId('element-generation-start').click()
    await expect.poll(() => counts.sources).toBeGreaterThan(before)
    await expect(page.getByTestId('element-generation-scope-2')).toHaveCount(0)
    await expect(
      page.getByTestId('element-generation-scope-0')
    ).not.toBeChecked()
    await expect(page.getByTestId('element-generation-scope-1')).toBeChecked()
    expect(submitted).toHaveLength(1)

    // The next submission carries the refreshed basis.
    await page.getByTestId('element-generation-start').click()
    await expect.poll(() => submitted.length).toBe(2)
    expect(submitted[1]).toMatchObject({
      kbId: current.kbId,
      basisFingerprint: current.basis?.fingerprint,
      sourceScopes: [{ resourceId: current.basis?.sources[1].resourceId }],
    })
  })
})
