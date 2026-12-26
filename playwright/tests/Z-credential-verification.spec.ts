import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { getPrisma } from '../global-setup.js'
import { cleanupTest } from '../util/cleanup.js'
import {
  ASSESSMENT_REPORT_COURSE_NAME,
  ASSESSMENT_REPORT_COURSE_REFERENCE,
  ASSESSMENT_REPORT_EDUID_GIVEN_NAME,
  ASSESSMENT_REPORT_EDUID_MATRICULATION_NUMBER,
  ASSESSMENT_REPORT_EDUID_SURNAME,
  ASSESSMENT_REPORT_PARTICIPANT_IDS,
  ASSESSMENT_REPORT_PROFILE_EMAIL,
  ASSESSMENT_REPORT_SUBJECT_EMAIL,
  COURSE_ID_ASSESSMENT_REPORT,
  LIVE_QUIZ_ID_ASSESSMENT_REPORT,
  URL_MANAGE,
  URL_STUDENT,
} from '../util/constants.js'
import {
  changeAssessmentReportCourseDisplayName,
  changeAssessmentReportPeerScore,
  changeAssessmentReportSubjectScore,
  enableAssessmentReportEduIdIdentity,
  expectOneActiveAssessmentReport,
  getAssessmentReportRecords,
  removeAssessmentReportLastPeer,
  resetAssessmentReportFixture,
  seedAssessmentReportTenBinFixture,
  seedAssessmentReportFixture,
  setAssessmentReportCourseEnded,
} from '../util/credentialVerification.js'
import { expect, test } from '../util/fixtures.js'
import type { TokenData } from '../util/types.js'

type LoginFactory = (
  tokenData: TokenData,
  cookieName?: string,
  redirectUrl?: string
) => Promise<void>

const assessmentManageUrl = process.env.URL_MANAGE ?? URL_MANAGE
const assessmentStudentUrl = process.env.URL_STUDENT ?? URL_STUDENT

async function loginAssessmentStudent(loginFactory: LoginFactory) {
  await loginFactory(
    {
      email: ASSESSMENT_REPORT_SUBJECT_EMAIL,
      sub: ASSESSMENT_REPORT_PARTICIPANT_IDS[0]!,
      role: 'PARTICIPANT',
      scope: 'ACCOUNT_OWNER',
      catalystInstitutional: false,
      catalystIndividual: false,
    },
    'participant_token',
    assessmentStudentUrl
  )
}

async function exportAssessmentReport(page: Page) {
  await page.context().addInitScript(() => {
    window.print = () => {
      const root = document.documentElement
      const printCalls = Number(root.dataset.assessmentReportPrintCalls ?? '0')
      root.dataset.assessmentReportPrintCalls = String(printCalls + 1)
    }
  })
  await page.goto(
    `${assessmentStudentUrl}/course/${COURSE_ID_ASSESSMENT_REPORT}`
  )
  const exportButton = page.getByTestId('export-report-button')
  await expect(exportButton).toBeVisible()
  await exportButton.click()

  const viewButton = page.getByTestId('view-assessment-report')
  const downloadButton = page.getByTestId('download-assessment-report')
  const refreshButton = page.getByTestId('refresh-assessment-report')
  await expect(viewButton).toBeVisible()
  await expect(downloadButton).toBeVisible()
  await expect(refreshButton).toBeVisible()

  const printWindowPromise = page.waitForEvent('popup')
  const [reportPage] = await Promise.all([
    printWindowPromise,
    downloadButton.click(),
  ])
  await reportPage.waitForLoadState('load')
  await expect(reportPage.locator('html')).toHaveAttribute(
    'data-assessment-report-print-calls',
    '1'
  )
  const content = await reportPage.content()
  const pdf = await reportPage.pdf({
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
  })
  const qrCodeSize = await reportPage
    .getByRole('img', { name: 'QR code for the KlickerUZH verification page' })
    .evaluate((image: HTMLImageElement) => ({
      height: image.naturalHeight,
      width: image.naturalWidth,
    }))
  const histogramBarCount = await reportPage.locator('.chart svg rect').count()
  const histogramRowCount = await reportPage
    .locator('.histogram-table tbody tr')
    .count()
  if (histogramRowCount > 0) {
    await reportPage.emulateMedia({ media: 'print' })
    await expect(reportPage.locator('.histogram-table')).toBeVisible()
  }
  await reportPage.close()
  const match = content.match(/\/verify#([a-f0-9]{64})/)
  if (!match?.[1]) throw new Error('ASSESSMENT_REPORT_TOKEN_MISSING')
  const reportWindowPromise = page.waitForEvent('popup')
  await viewButton.click()
  const viewPage = await reportWindowPromise
  await viewPage.waitForLoadState('load')
  await viewPage.close()
  return {
    content,
    pdf,
    qrCodeSize,
    histogramBarCount,
    histogramRowCount,
    token: match[1],
  }
}

async function revokeThroughLecturerUi({
  page,
  loginLecturer,
  subjectEmail,
}: {
  page: Page
  loginLecturer: () => Promise<void>
  subjectEmail: string
}) {
  await loginLecturer()
  await page.goto(
    `${assessmentManageUrl}/courses/${COURSE_ID_ASSESSMENT_REPORT}/assessment/results`
  )
  await page.getByTestId('assessment-quiz-credentials').click()
  const dialog = page.getByRole('dialog').first()
  await expect(dialog).toContainText('Issued assessment reports')
  const row = dialog.getByRole('row').filter({ hasText: subjectEmail })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'Revoke' }).click()

  const confirmation = page.getByRole('dialog').last()
  await expect(confirmation).toContainText(
    'The same unchanged assessment snapshot cannot be issued again'
  )
  await confirmation.getByRole('button', { name: 'Revoke report' }).click()
  await expect(row).toContainText('Revoked')
}

test('CLEANUP', async () => {
  await cleanupTest()
  await seedAssessmentReportFixture()
})

test('attested exports keep assessment results separate from research choices', async ({
  page,
  loginLecturer,
}, testInfo) => {
  const prisma = await getPrisma()
  const courseId = COURSE_ID_ASSESSMENT_REPORT
  const courseUrl = `${assessmentManageUrl}/courses/${courseId}`
  const participant = { id: ASSESSMENT_REPORT_PARTICIPANT_IDS[0]! }
  await loginLecturer()
  await page.setViewportSize({ width: 1440, height: 1700 })

  async function downloadExport(
    kind: 'assessment' | 'research',
    liveQuizId?: string
  ) {
    const submit = page.getByTestId(`${kind}-export-submit`)
    await expect(submit).toBeDisabled()
    await page.getByTestId(`${kind}-export-acknowledgement`).check()
    await expect(submit).toBeEnabled()
    await page.getByTestId(`${kind}-export-modal`).screenshot({
      animations: 'disabled',
      path: testInfo.outputPath(
        liveQuizId ? 'quiz-export.png' : `${kind}-export.png`
      ),
    })
    const [response, download] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === 'POST' &&
          res.url().endsWith(`/api/data-exports/${kind}`)
      ),
      page.waitForEvent('download'),
      submit.click(),
    ])
    expect(response.status()).toBe(200)
    const request = response.request().postDataJSON()
    const bytes = await readFile(await download.path())
    const where = { id: request.requestId }
    const receipt =
      kind === 'assessment'
        ? await prisma.assessmentExportReceipt.findUniqueOrThrow({ where })
        : await prisma.researchExportReceipt.findUniqueOrThrow({ where })
    expect(receipt).toMatchObject({
      status: 'RELEASED',
      courseId,
      ...(kind === 'assessment' && { liveQuizId: liveQuizId ?? null }),
      recordCount:
        kind === 'assessment' ? ASSESSMENT_REPORT_PARTICIPANT_IDS.length : 1,
      byteCount: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    })
    const denied = await page.request.post(response.url(), {
      headers: {
        origin: new URL(courseUrl).origin,
        'x-graphql-yoga-csrf': '1',
      },
      data: { ...request, requestId: randomUUID(), acknowledgement: false },
    })
    expect(denied.status()).toBe(400)
    expect(await denied.json()).toMatchObject({
      code: 'DATA_EXPORT_INVALID_REQUEST',
    })
    return bytes.toString('utf8')
  }

  await page.goto(`${courseUrl}/assessment/results`)
  await page.getByTestId('assessment-export-open').click()
  const csv = await downloadExport('assessment')
  const rows = csv.trim().split('\r\n').slice(1)
  expect(rows).toHaveLength(ASSESSMENT_REPORT_PARTICIPANT_IDS.length)
  expect(rows).toContain(
    `"${ASSESSMENT_REPORT_PROFILE_EMAIL}";"";"";"";2;0;0;2`
  )

  await page.goto(
    `${courseUrl}/assessment/liveQuiz/${LIVE_QUIZ_ID_ASSESSMENT_REPORT}`
  )
  await page.getByTestId('assessment-export-open').click()
  const quizCsv = await downloadExport(
    'assessment',
    LIVE_QUIZ_ID_ASSESSMENT_REPORT
  )
  expect(quizCsv.trim().split('\r\n').slice(1).sort()).toEqual(rows.sort())

  await prisma.participant.update({
    where: participant,
    data: { researchConsent: true },
  })
  try {
    await page.goto(courseUrl)
    await page.getByTestId('course-actions-menu').click()
    await page.getByTestId('course-research-export').click()
    const modal = page.getByTestId('research-export-modal')
    await modal.locator('[name="projectTitle"]').fill('Quiz response study')
    await modal.locator('[name="responsiblePerson"]').fill('Demo researcher')
    await modal.locator('[name="contactEmail"]').fill('study@example.org')
    await modal
      .locator('[name="purpose"]')
      .fill('Compare response patterns across quizzes.')
    await modal
      .locator('[name="deletionDate"]')
      .fill(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10))
    await page.getByTestId('research-export-class-live-quiz-responses').check()
    await expect(
      page.getByTestId('research-export-class-learning-analytics')
    ).toBeDisabled()
    await expect(
      page.getByTestId('research-export-class-chat-transcripts')
    ).toBeDisabled()
    const json = await downloadExport('research')
    const artifact = JSON.parse(json)
    expect(artifact.manifest.selectedClasses).toEqual(['LIVE_QUIZ_RESPONSES'])
    expect(artifact.LIVE_QUIZ_RESPONSES).toMatchObject([
      { participantKey: expect.any(String), points: 2 },
    ])
    expect(artifact.ASYNCHRONOUS_RESPONSES).toBeUndefined()
    expect(json).not.toContain(participant.id)
    expect(json).not.toContain(ASSESSMENT_REPORT_SUBJECT_EMAIL)
    expect(json).not.toContain(ASSESSMENT_REPORT_PROFILE_EMAIL)
  } finally {
    await prisma.participant.update({
      where: participant,
      data: { researchConsent: false },
    })
  }
})

test.describe('Assessment report credential lifecycle', () => {
  test.beforeEach(async () => {
    await resetAssessmentReportFixture()
  })

  test('student saves a self-contained report from the server snapshot', async ({
    page,
    loginFactory,
  }) => {
    await loginAssessmentStudent(loginFactory)
    const {
      content,
      histogramBarCount,
      histogramRowCount,
      pdf,
      qrCodeSize,
      token,
    } = await exportAssessmentReport(page)

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.toString().match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
    expect(histogramBarCount).toBe(3)
    expect(histogramRowCount).toBe(3)
    expect(qrCodeSize).toEqual({ height: 336, width: 336 })
    expect(content).toContain('Universität Zürich')
    expect(content).toContain(
      `<title>Assessment performance report - ${ASSESSMENT_REPORT_COURSE_NAME}</title>`
    )
    expect(content).toContain(ASSESSMENT_REPORT_COURSE_NAME)
    expect(content).toContain(ASSESSMENT_REPORT_COURSE_REFERENCE)
    expect(content).toContain(ASSESSMENT_REPORT_SUBJECT_EMAIL)
    expect(content).toContain('Accepted assessment-course invitation email')
    expect(content).toContain('Peer comparison')
    expect(content).toContain('Europe/Zurich')
    expect(content).toContain('Your score range:')
    expect(content).toContain('(You)')
    expect(content).toContain(`/verify#${token}`)
    expect(content).not.toContain(`/verify/${token}`)
    expect(content).not.toContain('digitally signed')
    expect(content).toContain(
      `Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'`
    )

    const reportPagePromise = page.waitForEvent('popup')
    await page.getByTestId('view-assessment-report').click()
    const reportPage = await reportPagePromise
    await expect(reportPage).toHaveTitle(
      `Assessment performance report - ${ASSESSMENT_REPORT_COURSE_NAME}`
    )
    await expect(
      reportPage.getByRole('heading', {
        name: 'Assessment performance report',
      })
    ).toBeVisible()
    await reportPage.close()

    const histogramBarWidths = Array.from(
      content.matchAll(/<rect x="[^"]+" y="[^"]+" width="([^"]+)"/g),
      (match) => Number(match[1])
    )
    expect(histogramBarWidths[0]).toBeCloseTo(histogramBarWidths[1]!, 5)
    expect(content).toContain('stroke="#0028a5" stroke-width="2"')
    expect(content).toContain('>0</text>')
    expect(content).toContain('>100</text>')
    expect(content).toContain('Comparison cohort: 10 active participants')

    const record = await expectOneActiveAssessmentReport()
    expect(record.token).toBe(token)
    expect(record.subjectEmail).toBe(ASSESSMENT_REPORT_SUBJECT_EMAIL)
    expect(record.snapshotVersion).toBe(1)
  })

  test('student saves a ten-bin report on one A4 page', async ({
    page,
    loginFactory,
  }) => {
    try {
      await seedAssessmentReportTenBinFixture()
      await loginAssessmentStudent(loginFactory)
      const { content, histogramBarCount, histogramRowCount, pdf } =
        await exportAssessmentReport(page)

      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
      expect(pdf.toString().match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
      expect(histogramBarCount).toBe(10)
      expect(histogramRowCount).toBe(10)
      expect(content).toContain(ASSESSMENT_REPORT_COURSE_NAME)
    } finally {
      await resetAssessmentReportFixture()
    }
  })

  test('V2 report uses edu-ID identity privately and only the name publicly', async ({
    page,
    loginFactory,
  }) => {
    await enableAssessmentReportEduIdIdentity()
    await loginAssessmentStudent(loginFactory)
    const { content, pdf, token } = await exportAssessmentReport(page)

    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.toString().match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
    expect(content).toContain(
      `${ASSESSMENT_REPORT_EDUID_GIVEN_NAME} ${ASSESSMENT_REPORT_EDUID_SURNAME}`
    )
    expect(content).toContain(ASSESSMENT_REPORT_EDUID_MATRICULATION_NUMBER)
    expect(content).toContain('SWITCH edu-ID')
    // The credential carries the accepted invitation address, which is only ever
    // matched against a verified edu-ID affiliation, never the profile address.
    expect(content).toContain(ASSESSMENT_REPORT_SUBJECT_EMAIL)
    expect(content).not.toContain(ASSESSMENT_REPORT_PROFILE_EMAIL)

    const record = await expectOneActiveAssessmentReport()
    expect(record.snapshotVersion).toBe(2)
    expect(record.subjectEmail).toBe(ASSESSMENT_REPORT_SUBJECT_EMAIL)
    expect(record.snapshot).toMatchObject({
      version: 2,
      subject: {
        email: ASSESSMENT_REPORT_SUBJECT_EMAIL,
        givenName: ASSESSMENT_REPORT_EDUID_GIVEN_NAME,
        surname: ASSESSMENT_REPORT_EDUID_SURNAME,
        matriculationNumber: ASSESSMENT_REPORT_EDUID_MATRICULATION_NUMBER,
        source: 'SWITCH_EDUID',
      },
    })

    await page.goto(`${assessmentStudentUrl}/verify#${token}`)
    await expect(
      page.getByRole('heading', { name: 'Active assessment record' })
    ).toBeVisible()
    await expect(
      page.getByText(
        `${ASSESSMENT_REPORT_EDUID_GIVEN_NAME} ${ASSESSMENT_REPORT_EDUID_SURNAME}`
      )
    ).toBeVisible()
    await expect(page.getByText('SWITCH edu-ID')).toBeVisible()
    await expect(page.locator('body')).not.toContainText(
      ASSESSMENT_REPORT_EDUID_MATRICULATION_NUMBER
    )
    await expect(page.locator('body')).not.toContainText(
      ASSESSMENT_REPORT_SUBJECT_EMAIL
    )
    await expect(page.locator('body')).not.toContainText(
      ASSESSMENT_REPORT_PROFILE_EMAIL
    )
  })

  test('student gets a bounded error when the QR logo cannot decode', async ({
    page,
    loginFactory,
  }) => {
    await page.route('**/KlickerLogo.png', async (route) => {
      await route.fulfill({
        body: 'not a PNG image',
        contentType: 'image/png',
        status: 200,
      })
    })
    await loginAssessmentStudent(loginFactory)
    await page.goto(
      `${assessmentStudentUrl}/course/${COURSE_ID_ASSESSMENT_REPORT}`
    )
    const exportButton = page.getByTestId('export-report-button')
    await exportButton.click()

    await expect(
      page.getByRole('alert').filter({
        hasText:
          'The report was issued, but its browser document could not be created. Please try again.',
      })
    ).toBeVisible({ timeout: 15_000 })
    await expect(exportButton).toBeEnabled()
  })

  test('standalone report escapes course-controlled HTML', async ({
    page,
    loginFactory,
  }) => {
    const maliciousName = '</title><script>window.reportInjected=true</script>'
    await changeAssessmentReportCourseDisplayName(maliciousName)
    await loginAssessmentStudent(loginFactory)
    const { content } = await exportAssessmentReport(page)

    expect(content).toContain(
      '&lt;/title&gt;&lt;script&gt;window.reportInjected=true&lt;/script&gt;'
    )
    expect(content).not.toContain('<script')
  })

  test('public verification shows active claims without leaking the token', async ({
    page,
    loginFactory,
  }) => {
    await loginAssessmentStudent(loginFactory)
    const { token } = await exportAssessmentReport(page)
    const requestUrls: string[] = []
    const requestBodies: string[] = []
    page.on('request', (request) => {
      requestUrls.push(request.url())
      if (request.postData()) requestBodies.push(request.postData()!)
    })

    await page.goto(`${assessmentStudentUrl}/verify#${token}`)
    await expect(
      page.getByRole('heading', { name: 'Active assessment record' })
    ).toBeVisible()
    await expect(page.getByText(ASSESSMENT_REPORT_COURSE_NAME)).toBeVisible()
    await expect(
      page.getByText(ASSESSMENT_REPORT_COURSE_REFERENCE)
    ).toBeVisible()
    await expect(page.getByText(ASSESSMENT_REPORT_SUBJECT_EMAIL)).toHaveCount(0)
    await expect(
      page.getByText('Accepted assessment-course invitation email')
    ).toBeVisible()
    await expect(
      page.getByText('Comparison cohort: 10 active participants')
    ).toBeVisible()
    await expect(page.getByText(/Europe\/Zurich/)).toBeVisible()
    await expect(
      page.getByRole('img', { name: /Your score range:/ })
    ).toBeVisible()
    await expect(
      page.getByRole('row').filter({ hasText: '(You)' })
    ).toBeVisible()
    await expect(page.locator('body')).not.toContainText(token)
    expect(requestUrls.some((url) => url.includes(token))).toBe(false)
    expect(requestBodies.some((body) => body.includes(token))).toBe(true)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex,nofollow,noarchive'
    )
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute(
      'content',
      'no-referrer'
    )
    const logo = page.getByRole('img', { name: 'Universität Zürich' })
    await expect(logo).toBeVisible()
    expect(
      await logo.evaluate((image: HTMLImageElement) => image.naturalWidth)
    ).toBeGreaterThan(0)
  })

  test('lecturer can search, copy, and revoke without displaying the full token', async ({
    context,
    page,
    loginFactory,
    loginLecturer,
  }) => {
    await loginAssessmentStudent(loginFactory)
    const { token } = await exportAssessmentReport(page)
    await expectOneActiveAssessmentReport()

    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: assessmentManageUrl,
    })
    await loginLecturer()
    await page.goto(
      `${assessmentManageUrl}/courses/${COURSE_ID_ASSESSMENT_REPORT}/assessment/results`
    )
    await expect(page.getByTestId('assessment-quiz-credentials')).toContainText(
      '(1)'
    )
    await page.getByTestId('assessment-quiz-credentials').click()
    const dialog = page.getByRole('dialog').first()
    const recipientSearch = dialog.getByRole('textbox', {
      name: 'Search recipient email',
    })
    await expect(recipientSearch).toBeVisible()
    await expect(dialog.getByRole('combobox', { name: 'Status' })).toBeVisible()
    await recipientSearch.fill(ASSESSMENT_REPORT_SUBJECT_EMAIL)
    const row = dialog
      .getByRole('row')
      .filter({ hasText: ASSESSMENT_REPORT_SUBJECT_EMAIL })
    await expect(row).toContainText(`${token.slice(0, 8)}...${token.slice(-4)}`)
    await expect(row).not.toContainText(token)
    await expect(row).toContainText('Europe/Zurich')

    let failRecordsRefresh = false
    await page.route('**/*', async (route) => {
      const request = route.request()
      if (
        failRecordsRefresh &&
        request.method() === 'POST' &&
        request.postData()?.includes('QGetCourseVerificationRecords')
      ) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            errors: [{ message: 'ASSESSMENT_REPORT_TEST_REFRESH_FAILED' }],
          }),
        })
        return
      }
      await route.continue()
    })

    await row.getByRole('button', { name: 'Copy verification link' }).click()
    const copiedLink = await page.evaluate(() => navigator.clipboard.readText())
    expect(copiedLink).toContain(`/verify#${token}`)

    await row.getByRole('button', { name: 'Revoke' }).click()
    const confirmation = page.getByRole('dialog').last()
    await expect(confirmation).toContainText(ASSESSMENT_REPORT_SUBJECT_EMAIL)
    failRecordsRefresh = true
    await confirmation.getByRole('button', { name: 'Revoke report' }).click()
    await expect(
      page.getByTestId('confirm-assessment-report-revocation')
    ).not.toBeVisible()
    await expect(
      page.getByText('The assessment report was revoked.')
    ).toBeVisible()
    await expect(page.getByText(/list could not be refreshed/)).toBeVisible()
    await expect(row).toContainText('Revoked')
  })

  test('revoked claims stay redacted while changed authoritative data can reissue', async ({
    page,
    loginFactory,
    loginLecturer,
  }) => {
    await loginAssessmentStudent(loginFactory)
    const first = await exportAssessmentReport(page)
    await revokeThroughLecturerUi({
      page,
      loginLecturer,
      subjectEmail: ASSESSMENT_REPORT_SUBJECT_EMAIL,
    })

    await page.goto(`${assessmentStudentUrl}/verify#${first.token}`)
    await expect(
      page.getByRole('heading', { name: 'Revoked assessment record' })
    ).toBeVisible()
    await expect(page.locator('body')).not.toContainText(
      ASSESSMENT_REPORT_SUBJECT_EMAIL
    )
    await expect(page.locator('body')).not.toContainText(
      ASSESSMENT_REPORT_COURSE_NAME
    )

    await loginAssessmentStudent(loginFactory)
    await page.goto(
      `${assessmentStudentUrl}/course/${COURSE_ID_ASSESSMENT_REPORT}`
    )
    await page.getByTestId('export-report-button').click()
    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'was revoked and cannot be issued again' })
    ).toBeVisible()

    await changeAssessmentReportSubjectScore()
    await loginAssessmentStudent(loginFactory)
    const replacement = await exportAssessmentReport(page)
    expect(replacement.token).not.toBe(first.token)
    expect(replacement.content).toContain('>3<')

    const records = await getAssessmentReportRecords()
    expect(records.map((record) => record.status).sort()).toEqual([
      'ACTIVE',
      'REVOKED',
    ])
    await page.goto(`${assessmentStudentUrl}/verify#${replacement.token}`)
    await expect(
      page.getByRole('heading', { name: 'Active assessment record' })
    ).toBeVisible()
  })

  test('student sees points during the course and the peer comparison after it ends', async ({
    page,
    loginFactory,
  }) => {
    await setAssessmentReportCourseEnded(false)
    await loginAssessmentStudent(loginFactory)
    const interim = await exportAssessmentReport(page)
    expect(interim.histogramBarCount).toBe(0)
    expect(interim.content).toContain(ASSESSMENT_REPORT_COURSE_NAME)

    await page.goto(`${assessmentStudentUrl}/verify#${interim.token}`)
    await expect(
      page.getByRole('heading', { name: 'Active assessment record' })
    ).toBeVisible()
    await expect(
      page.getByRole('img', { name: /Your score range:/ })
    ).toHaveCount(0)

    await setAssessmentReportCourseEnded(true)
    const final = await exportAssessmentReport(page)
    expect(final.token).not.toBe(interim.token)
    expect(final.histogramBarCount).toBeGreaterThan(0)

    await page.goto(`${assessmentStudentUrl}/verify#${final.token}`)
    await expect(
      page.getByRole('img', { name: /Your score range:/ })
    ).toBeVisible()

    await changeAssessmentReportPeerScore()
    const repeated = await exportAssessmentReport(page)
    expect(repeated.token).toBe(final.token)
    expect(repeated.histogramBarCount).toBeGreaterThan(0)
  })

  test('a correction after the course end issues a new report with the comparison', async ({
    page,
    loginFactory,
  }) => {
    await loginAssessmentStudent(loginFactory)
    const original = await exportAssessmentReport(page)

    await changeAssessmentReportSubjectScore()
    const corrected = await exportAssessmentReport(page)
    expect(corrected.token).not.toBe(original.token)
    expect(corrected.histogramBarCount).toBeGreaterThan(0)

    await page.goto(`${assessmentStudentUrl}/verify#${original.token}`)
    await expect(
      page.getByRole('heading', { name: 'Superseded assessment record' })
    ).toBeVisible()
    await page.goto(`${assessmentStudentUrl}/verify#${corrected.token}`)
    await expect(
      page.getByRole('heading', { name: 'Active assessment record' })
    ).toBeVisible()
  })

  test('an ended course below the cohort threshold shows points only', async ({
    page,
    loginFactory,
  }) => {
    await removeAssessmentReportLastPeer()
    await loginAssessmentStudent(loginFactory)
    const report = await exportAssessmentReport(page)
    expect(report.histogramBarCount).toBe(0)
    expect(report.content).toContain(ASSESSMENT_REPORT_COURSE_NAME)
  })

  test('public route handles missing and malformed fragments locally', async ({
    page,
  }) => {
    await page.goto(`${assessmentStudentUrl}/verify`)
    await expect(
      page.getByRole('heading', { name: 'Invalid verification link' })
    ).toBeVisible()
    await expect(
      page.getByText('does not contain a verification token')
    ).toBeVisible()

    await page.goto(`${assessmentStudentUrl}/verify#not-a-token`)
    await expect(page.getByText('has an invalid format')).toBeVisible()
  })
})
