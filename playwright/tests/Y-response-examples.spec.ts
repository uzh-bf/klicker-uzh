import { expect, test } from '../util/fixtures.js'
import { URL_MANAGE } from '../util/constants.js'
import { getPrisma } from '../global-setup.js'
import { seedResponseExamples } from '../../packages/prisma-data/src/data/seedResponseExamples.js'
import { chatUrl, ensureChatbotSeeded } from '../util/chat.js'
import { mockGrowthBookFeatureFlags } from '../util/fixtures/manage.js'
import { gotoCommit } from '../util/workflow.js'

const CHATBOT_ID_TEST = '8f9c2e1d-4b7a-4c3e-9f5d-1a2b3c4d5e6f'
const CANDIDATE_ID = 'a1111111-1111-4111-8111-111111111111'
const NEEDS_REVIEW_ID = 'a2222222-2222-4222-8222-222222222222'
const APPROVED_ID = 'a3333333-3333-4333-8333-333333333333'
const REJECTED_ID = 'a4444444-4444-4444-8444-444444444444'

test.describe('Chatbot response-example review', () => {
  test('captures the first owner-preview answer and exposes its review link', async ({
    loginLecturer,
    page,
  }, testInfo) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const question = 'Why does a higher discount rate reduce present value?'
    const answer = 'A higher discount rate reduces the present value. [1]'
    const textPartId = 'response-example-answer'
    let captureBody: unknown

    await ensureChatbotSeeded()
    await loginLecturer()
    await page.route(
      `**/api/manage/chatbots/${CHATBOT_ID_TEST}/preview/chat`,
      async (route) => {
        if (route.request().method() !== 'POST') return route.fallback()
        const stream = [
          { type: 'start' },
          { type: 'start-step' },
          { type: 'text-start', id: textPartId },
          { type: 'text-delta', id: textPartId, delta: answer },
          { type: 'text-end', id: textPartId },
          {
            type: 'data-response-example-receipt',
            data: {
              token: 'synthetic-signed-receipt',
              question,
              answer,
            },
          },
          { type: 'finish-step' },
          {
            type: 'finish',
            messageMetadata: {
              chatMode: 'tutor',
              finishReason: 'stop',
              modelId: 'gpt-4.1-mini',
            },
          },
        ]
          .map((part) => `data: ${JSON.stringify(part)}`)
          .concat('data: [DONE]')
          .join('\n\n')
          .concat('\n\n')

        await route.fulfill({
          status: 200,
          headers: {
            'content-type': 'text/event-stream',
            'x-vercel-ai-ui-message-stream': 'v1',
          },
          body: stream,
        })
      }
    )
    await page.route(
      `**/api/manage/chatbots/${CHATBOT_ID_TEST}/preview/capture`,
      async (route) => {
        captureBody = route.request().postDataJSON()
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            exampleId: CANDIDATE_ID,
            created: true,
            reviewUrl: `${manageUrl}/resources/chatbots?chatbotId=${CHATBOT_ID_TEST}&view=knowledge&responseExampleId=${CANDIDATE_ID}`,
          }),
        })
      }
    )

    await page.goto(`${chatUrl()}/preview/${CHATBOT_ID_TEST}`, {
      waitUntil: 'domcontentloaded',
    })
    const composer = page.getByTestId('chat-composer-input')
    await page.getByTestId('chat-welcome-suggestion').first().click()
    await expect(composer).not.toHaveValue('')
    await composer.fill(question)
    await expect(composer).toHaveValue(question)
    await page.getByTestId('chat-send-button').click()

    const capture = page.getByTestId('owner-preview-response-example-capture')
    await expect(capture).toBeVisible()
    await expect(capture).not.toHaveAccessibleName('')
    await page.screenshot({
      path: testInfo.outputPath('response-example-capture-available.png'),
      fullPage: true,
    })

    await capture.click()
    await expect(
      page.getByTestId('owner-preview-response-example-status')
    ).toBeVisible()
    await expect(
      page.getByTestId('owner-preview-response-example-review')
    ).toHaveAttribute(
      'href',
      `${manageUrl}/resources/chatbots?chatbotId=${CHATBOT_ID_TEST}&view=knowledge&responseExampleId=${CANDIDATE_ID}`
    )
    expect(captureBody).toEqual({
      receipt: 'synthetic-signed-receipt',
      question,
      answer,
    })
    await page.screenshot({
      path: testInfo.outputPath('response-example-capture-created.png'),
      fullPage: true,
    })
  })

  test('lets the owner review seeded examples without losing a stale draft', async ({
    loginLecturer,
    page,
  }, testInfo) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const prisma = await getPrisma()
    await ensureChatbotSeeded()
    await seedResponseExamples(prisma)
    // The review is hidden unless the response examples flag is on.
    await mockGrowthBookFeatureFlags(page, {
      aiBeta: true,
      responseExamples: true,
    })
    await loginLecturer()
    await gotoCommit(
      page,
      `${manageUrl}/resources/chatbots?chatbotId=${CHATBOT_ID_TEST}&view=knowledge&responseExampleId=${CANDIDATE_ID}`
    )

    // The review link opens the knowledge graph section and its review.
    await expect(
      page.getByTestId('chatbot-section-graph-toggle')
    ).toHaveAttribute('aria-expanded', 'true')
    const review = page.getByTestId('response-examples-review')
    await expect(review).toBeVisible()
    await expect(review.getByTestId('response-examples-loading')).toBeHidden()

    const candidate = review.getByTestId(`response-example-${CANDIDATE_ID}`)
    const needsReview = review.getByTestId(
      `response-example-${NEEDS_REVIEW_ID}`
    )
    const approved = review.getByTestId(`response-example-${APPROVED_ID}`)
    const rejected = review.getByTestId(`response-example-${REJECTED_ID}`)

    await expect(candidate).toBeVisible()
    await expect(candidate).toHaveAttribute('data-focused', 'true')
    await expect(candidate).toBeFocused()
    await expect(needsReview).toBeVisible()
    await expect(approved).toBeVisible()
    await expect(rejected).toBeVisible()
    await expect(
      candidate.getByTestId(`response-example-citation-parity-${CANDIDATE_ID}`)
    ).toBeVisible()
    await expect(
      needsReview.getByTestId(
        `response-example-citation-parity-${NEEDS_REVIEW_ID}`
      )
    ).toBeVisible()
    await expect(
      candidate.getByTestId(`response-example-approve-${CANDIDATE_ID}`)
    ).toBeEnabled()
    await expect(
      needsReview.getByTestId(`response-example-approve-${NEEDS_REVIEW_ID}`)
    ).toBeDisabled()
    await expect(
      rejected.getByTestId(`response-example-reject-${REJECTED_ID}`)
    ).toHaveCount(0)

    await page.screenshot({
      path: testInfo.outputPath('response-examples-en-desktop.png'),
      fullPage: true,
    })

    await candidate
      .getByTestId(`response-example-approve-${CANDIDATE_ID}`)
      .click()
    await expect
      .poll(
        async () =>
          (
            await prisma.responseExample.findUniqueOrThrow({
              where: { id: CANDIDATE_ID },
              select: { status: true },
            })
          ).status
      )
      .toBe('APPROVED')

    let staleOnce = true
    await page.route('**/graphql', async (route) => {
      const request = route.request()
      if (request.method() !== 'POST' || !staleOnce) {
        await route.continue()
        return
      }

      const operationName = (
        request.postDataJSON() as { operationName?: string }
      ).operationName
      if (operationName !== 'EditAndApproveResponseExample') {
        await route.continue()
        return
      }

      staleOnce = false
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          errors: [
            {
              message: 'Synthetic stale response-example update',
              extensions: { code: 'RESPONSE_EXAMPLE_STALE_UPDATE' },
            },
          ],
        }),
      })
    })

    await candidate
      .getByTestId(`response-example-edit-approve-${CANDIDATE_ID}`)
      .click()
    const modal = page.getByTestId('response-example-edit-modal')
    await expect(modal).toBeVisible()
    await expect(
      modal.getByTestId('response-example-edit-reference-answer')
    ).toBeVisible()

    const draftQuestion = 'A draft that must survive a stale update.'
    await modal
      .getByTestId('response-example-edit-question')
      .fill(draftQuestion)
    await modal.getByTestId('response-example-edit-submit').click()
    await expect(modal.getByTestId('response-example-edit-error')).toBeVisible()
    await expect(
      modal.getByTestId('response-example-edit-question')
    ).toHaveValue(draftQuestion)
    await expect(
      modal.getByTestId('response-example-edit-submit')
    ).toBeDisabled()

    await modal.getByTestId('response-example-edit-cancel').click()
    await expect(modal).toBeHidden()
    await candidate
      .getByTestId(`response-example-edit-approve-${CANDIDATE_ID}`)
      .click()
    await expect(page.getByTestId('response-example-edit-modal')).toBeVisible()

    const reopenedModal = page.getByTestId('response-example-edit-modal')
    const editedQuestion =
      'Why does a higher discount rate reduce present value?'
    await reopenedModal
      .getByTestId('response-example-edit-question')
      .fill(editedQuestion)
    await reopenedModal.getByTestId('response-example-edit-submit').click()
    await expect(reopenedModal).toBeHidden()
    await expect
      .poll(() =>
        prisma.responseExample.findUniqueOrThrow({
          where: { id: CANDIDATE_ID },
          select: { status: true, studentMessage: true },
        })
      )
      .toEqual({ status: 'APPROVED', studentMessage: editedQuestion })

    await needsReview
      .getByTestId(`response-example-reject-${NEEDS_REVIEW_ID}`)
      .click()
    await expect
      .poll(
        async () =>
          (
            await prisma.responseExample.findUniqueOrThrow({
              where: { id: NEEDS_REVIEW_ID },
              select: { status: true },
            })
          ).status
      )
      .toBe('REJECTED')
    await expect(
      needsReview.getByTestId(
        `response-example-edit-approve-${NEEDS_REVIEW_ID}`
      )
    ).toHaveCount(0)
    await expect(candidate).not.toBeFocused()
  })

  test('tests one example and preserves its answer across assessment failures', async ({
    loginLecturer,
    page,
  }, testInfo) => {
    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    await ensureChatbotSeeded()
    await seedResponseExamples(await getPrisma())
    await mockGrowthBookFeatureFlags(page, {
      aiBeta: true,
      responseExamples: true,
    })
    await loginLecturer()

    const now = new Date().toISOString()
    const evidence = [
      {
        citationIndex: 1,
        sourceId: '55555555-5555-4555-8555-555555555555',
        chunkId: 'synthetic-chunk',
        contentHash: 'a'.repeat(64),
        citationAnchor: 'Synthetic section',
      },
    ]
    type TestResult = {
      __typename: 'ResponseExampleBaseline'
      id: string
      exampleId: string
      chatMode: string
      question: string
      idealAnswer: string
      expectedEvidence: typeof evidence
      status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'
      actualAnswer: string | null
      actualEvidence: typeof evidence | null
      assessmentStatus:
        | 'PENDING'
        | 'SENDING'
        | 'SUBMITTED'
        | 'UNAVAILABLE'
        | 'COMPLETE'
      assessment: {
        status: 'PASS' | 'NEEDS_ATTENTION'
        explanation: string
      } | null
      errorCode: string | null
      stale: boolean
      createdAt: string
      updatedAt: string
    }
    type StartVariables = {
      chatbotId: string
      exampleId: string
      requestId: string
      previousTestId: string | null
    }
    const accepted = new Map<string, TestResult>()
    const starts: StartVariables[] = []
    let saved: TestResult | null = null
    let reads = 0
    let loseFirstResponse = true
    let rejectNextStart = false
    const langfuseRequests: string[] = []
    page.on('request', (request) => {
      if (request.url().toLowerCase().includes('langfuse')) {
        langfuseRequests.push(request.url())
      }
    })

    await page.route('**/graphql*', async (route) => {
      const request = route.request()
      const body =
        request.method() === 'POST'
          ? (request.postDataJSON() as {
              operationName?: string
              variables?: StartVariables
            })
          : null
      const operationName =
        body?.operationName ??
        new URL(request.url()).searchParams.get('operationName')

      if (operationName === 'GetResponseExampleBaseline') {
        reads += 1
        await route.fulfill({
          json: { data: { getResponseExampleBaseline: saved } },
        })
        return
      }
      if (operationName === 'StartResponseExampleBaseline') {
        const variables = body?.variables
        if (!variables) throw new Error('Expected start variables')
        starts.push(variables)
        if (rejectNextStart) {
          rejectNextStart = false
          await route.fulfill({
            json: {
              errors: [
                {
                  message: 'Synthetic eligibility rejection',
                  extensions: { code: 'BASELINE_NO_ELIGIBLE_EXAMPLE' },
                },
              ],
            },
          })
          return
        }
        let result = accepted.get(variables.requestId)
        if (!result) {
          result = {
            __typename: 'ResponseExampleBaseline',
            id: variables.requestId,
            exampleId: APPROVED_ID,
            chatMode: 'tutor',
            question: 'Synthetic question?',
            idealAnswer: '**Reference**\n\nSynthetic reference. [1]',
            expectedEvidence: evidence,
            status: 'QUEUED',
            actualAnswer: null,
            actualEvidence: null,
            assessmentStatus: 'PENDING',
            assessment: null,
            errorCode: null,
            stale: false,
            createdAt: now,
            updatedAt: now,
          }
          accepted.set(variables.requestId, result)
        }
        if (loseFirstResponse) {
          loseFirstResponse = false
          await route.abort('failed')
          return
        }
        saved = result
        await route.fulfill({
          json: { data: { startResponseExampleBaseline: result } },
        })
        return
      }
      await route.continue()
    })

    await gotoCommit(
      page,
      `${manageUrl}/resources/chatbots?chatbotId=${CHATBOT_ID_TEST}&view=knowledge&responseExampleId=${APPROVED_ID}`
    )
    const approved = page.getByTestId(`response-example-${APPROVED_ID}`)
    const candidate = page.getByTestId(`response-example-${CANDIDATE_ID}`)
    await expect(
      candidate.getByTestId('response-example-baseline-open')
    ).toHaveCount(0)
    await expect(
      approved.getByTestId('response-example-baseline-open')
    ).toBeVisible()
    expect(reads).toBe(0)
    await approved.getByTestId('response-example-baseline-open').click()
    const panel = approved.getByTestId('response-example-baseline')
    const start = panel.getByTestId('response-example-baseline-start')
    const refresh = panel.getByTestId('response-example-baseline-refresh')
    await expect(start).toBeEnabled()
    await start.click()
    await expect(
      panel.getByTestId('response-example-baseline-uncertain')
    ).toBeVisible()
    expect(starts).toHaveLength(1)
    expect(starts[0]).toEqual({
      chatbotId: CHATBOT_ID_TEST,
      exampleId: APPROVED_ID,
      requestId: expect.any(String),
      previousTestId: null,
    })
    expect(starts[0].requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    )
    const stored = await page.evaluate(
      (key) => window.sessionStorage.getItem(key),
      `response-example-test:${CHATBOT_ID_TEST}:${APPROVED_ID}`
    )
    expect(JSON.parse(stored ?? 'null')).toEqual({
      requestId: starts[0].requestId,
      previousTestId: null,
    })
    await refresh.click()
    expect(starts).toHaveLength(1)
    await start.click()
    await expect(panel).toHaveAttribute('data-test-status', 'QUEUED')
    expect(starts).toHaveLength(2)
    expect(starts[1]).toEqual(starts[0])
    expect(accepted.size).toBe(1)
    await expect(start).toBeDisabled()

    saved = {
      ...accepted.get(starts[0].requestId)!,
      status: 'COMPLETED',
      actualAnswer: '**Chatbot**\n\nSynthetic answer. [1]',
      actualEvidence: evidence,
      assessmentStatus: 'UNAVAILABLE',
    }
    await refresh.click()
    await expect(panel).toHaveAttribute('data-assessment-status', 'UNAVAILABLE')
    await expect(panel).toHaveAttribute('data-verdict', 'NONE')
    const actual = panel.getByTestId('response-example-baseline-answer-actual')
    const ideal = panel.getByTestId('response-example-baseline-answer-ideal')
    await expect(actual).toBeVisible()
    await expect(ideal).toBeVisible()
    await expect(actual.locator('strong')).toHaveCount(1)
    await expect(ideal.locator('strong')).toHaveCount(1)
    const actualTarget = actual
      .locator('li[id^="response-example-citation-"]')
      .first()
    const idealTarget = ideal
      .locator('li[id^="response-example-citation-"]')
      .first()
    const actualLink = actual.locator('a[href^="#response-example-citation-"]')
    const idealLink = ideal.locator('a[href^="#response-example-citation-"]')
    await expect(actualLink).toHaveAttribute(
      'href',
      `#${await actualTarget.getAttribute('id')}`
    )
    await expect(idealLink).toHaveAttribute(
      'href',
      `#${await idealTarget.getAttribute('id')}`
    )
    expect(await actualLink.getAttribute('href')).not.toBe(
      await idealLink.getAttribute('href')
    )
    await panel.screenshot({
      path: testInfo.outputPath('baseline-unavailable.png'),
    })

    await expect(
      panel.getByTestId('response-example-baseline-missing-citations')
    ).toHaveCount(0)
    saved = { ...saved, errorCode: 'BASELINE_TARGET_UNASSESSED' }
    await refresh.click()
    await expect(
      panel.getByTestId('response-example-baseline-missing-citations')
    ).toBeVisible()
    await expect(panel).toHaveAttribute('data-verdict', 'NONE')
    await expect(actual).toBeVisible()

    saved = { ...saved, assessmentStatus: 'PENDING', errorCode: null }
    await refresh.click()
    await expect(panel).toHaveAttribute('data-assessment-status', 'PENDING')
    await expect(panel).toHaveAttribute('data-verdict', 'NONE')
    await expect(actual).toBeVisible()

    saved = {
      ...saved,
      assessmentStatus: 'COMPLETE',
      assessment: { status: 'PASS', explanation: '' },
    }
    await refresh.click()
    await expect(panel).toHaveAttribute('data-assessment-status', 'COMPLETE')
    await expect(panel).toHaveAttribute('data-verdict', 'NONE')
    await expect(actual).toBeVisible()

    saved = {
      ...saved,
      assessment: {
        status: 'NEEDS_ATTENTION',
        explanation: 'Synthetic rationale',
      },
      stale: true,
    }
    await refresh.click()
    await expect(panel).toHaveAttribute('data-verdict', 'NEEDS_ATTENTION')
    await expect(panel).toHaveAttribute('data-test-stale', 'true')
    await panel.screenshot({
      path: testInfo.outputPath('baseline-complete-stale.png'),
    })

    saved = {
      ...saved,
      actualAnswer: '',
      assessment: { status: 'PASS', explanation: 'Synthetic rationale' },
    }
    await refresh.click()
    await expect(panel).toHaveAttribute('data-verdict', 'NONE')
    saved = { ...saved, actualAnswer: '**Chatbot**\n\nSynthetic answer. [1]' }
    await page.reload({ waitUntil: 'domcontentloaded' })
    await approved.getByTestId('response-example-baseline-open').click()
    await expect(panel).toHaveAttribute('data-test-stale', 'true')
    await expect(panel).toHaveAttribute('data-verdict', 'PASS')
    await expect(actual).toBeVisible()
    expect(starts).toHaveLength(2)

    rejectNextStart = true
    await start.click()
    await expect(
      panel.getByTestId('response-example-baseline-action-error')
    ).toBeVisible()
    await expect(
      panel.getByTestId('response-example-baseline-uncertain')
    ).toHaveCount(0)
    expect(
      await page.evaluate(
        (key) => window.sessionStorage.getItem(key),
        `response-example-test:${CHATBOT_ID_TEST}:${APPROVED_ID}`
      )
    ).toBeNull()
    expect(starts).toHaveLength(3)
    expect(accepted.size).toBe(1)

    await start.click()
    await expect(panel).toHaveAttribute('data-test-status', 'QUEUED')
    expect(starts).toHaveLength(4)
    expect(starts[3].previousTestId).toBe(starts[0].requestId)
    expect(starts[3].requestId).not.toBe(starts[2].requestId)
    expect(accepted.size).toBe(2)
    expect(langfuseRequests).toEqual([])
  })
})
