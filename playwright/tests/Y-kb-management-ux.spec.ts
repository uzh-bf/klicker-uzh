import { readFile } from 'node:fs/promises'
import deMessages from '../../packages/i18n/messages/de.js'
import enMessages from '../../packages/i18n/messages/en.js'
import { URL_MANAGE } from '../util/constants.js'
import { expect, test } from '../util/fixtures.js'
import { selectOption } from '../util/fixtures/activities.js'
import { setAiSettingsMode } from '../util/fixtures/manage.js'

const FAILURE_DETAILS = [
  'The fetched source did not match the version recorded when the source was added, so the import was rejected.',
  'The source could not be fetched.',
  'The source content could not be processed.',
  'The source is larger than the supported size limit.',
  'The imported content could not be activated.',
] as const

const UNKNOWN_FAILURE_MARKER = `synthetic-unrecognized-prefix-${FAILURE_DETAILS[0]}-suffix`

test.describe('Knowledge base management workspace', () => {
  // The workspace checks below cover the advanced settings, which include
  // search, filters, quotas and bulk ingestion.
  test.beforeEach(async ({ page }) => {
    await setAiSettingsMode(page, 'advanced')
  })

  test('keeps the resource workspace scannable and add flow keyboard-accessible in English and German', async ({
    loginLecturer,
    page,
  }, testInfo) => {
    await loginLecturer()

    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const kbName = `UX review ${Date.now()}`
    const resourceTitle = `UX website ${Date.now()}`
    let detailPath: string | undefined
    let importedSourceMode: 'data' | 'empty' | 'error' | 'incomplete' = 'data'

    try {
      await page.goto(`${manageUrl}/resources/knowledgeBases`)
      await expect(
        page.getByRole('main').getByRole('heading', { level: 1 })
      ).toBeVisible()
      await expect(page.getByTestId('knowledge-base-loading')).toBeHidden()

      await page.getByTestId('create-knowledge-base').click()
      await page.getByTestId('knowledge-base-name').fill(kbName)
      await page.getByTestId('submit-create-knowledge-base').click()

      const knowledgeBaseLink = page
        .getByRole('link')
        .filter({ hasText: kbName })
      await expect(knowledgeBaseLink).toBeVisible()
      detailPath = new URL(
        (await knowledgeBaseLink.getAttribute('href')) ?? '',
        manageUrl
      ).pathname
      await knowledgeBaseLink.click()

      const detail = page.getByTestId('knowledge-base-detail')
      await expect(detail.getByRole('heading', { level: 1 })).toContainText(
        kbName
      )
      await expect(page.getByTestId('kb-metrics')).toBeVisible()

      const chatbotSettings = page.getByTestId('kb-chatbot-settings')
      const graphSettings = page.getByTestId('kb-graph-settings')
      await expect(chatbotSettings).not.toHaveAttribute('open')
      await expect(graphSettings).not.toHaveAttribute('open')
      await expect(
        chatbotSettings.getByText(/Configure|Konfigurieren/)
      ).toBeVisible()
      await expect(
        graphSettings.getByText(/Configure|Konfigurieren/)
      ).toBeVisible()

      await page.getByTestId('add-kb-resource').focus()
      await page.getByTestId('add-kb-resource').click()
      const modal = page.getByTestId('kb-add-resource-modal')
      await expect(modal).toHaveRole('dialog')
      await expect(modal).toHaveAttribute(
        'aria-describedby',
        'kb-add-resource-description'
      )
      await expect(modal.locator('#kb-add-resource-description')).toBeVisible()
      await expect(page.getByTestId('choose-kb-resource-video')).toBeDisabled()
      await expect(page.getByTestId('choose-kb-resource-website')).toBeFocused()

      const modalButtons = modal.getByRole('button')
      const lastModalButton = modalButtons.last()
      await page.getByTestId('choose-kb-resource-website').press('Shift+Tab')
      await expect(lastModalButton).toBeFocused()
      await lastModalButton.press('Tab')
      await expect(page.getByTestId('choose-kb-resource-website')).toBeFocused()

      await page.getByTestId('choose-kb-resource-website').click()
      await expect(page.getByTestId('kb-url-title')).toBeFocused()
      const noticeVersion = await page
        .getByTestId('kb-material-confirmation')
        .getAttribute('data-attestation-version')
      expect(noticeVersion).toBeTruthy()
      await page.getByTestId('back-kb-add-resource').click()
      await expect(page.getByTestId('choose-kb-resource-website')).toBeFocused()
      await page.getByTestId('close-kb-add-resource-modal').click()
      await expect(modal).toBeHidden()
      await expect(page.getByTestId('add-kb-resource')).toBeFocused()

      let releasePendingUpload = () => {}
      let signalUploadStarted = () => {}
      let failNextKbMetricsRefresh = false
      let bulkIngestCalls = 0
      let replaceCalls = 0
      const resourceUrl = `https://example.org/${resourceTitle.replaceAll(' ', '-')}`
      let syntheticFileVisible = false
      let submittedUrl:
        | { title: string; materialType: string; url: string }
        | undefined
      let syntheticFileReplaced = false
      let syntheticFailureVisible = false
      let syntheticHistoryBatch:
        | 'knownReasons'
        | 'fallbackAndStatus'
        | 'errorCodePrecedence' = 'knownReasons'
      // Synthetic imported inventory: a video-derived source without any
      // stored file, a link source with a safe original URL and an unknown
      // ingestion time, a document source, and a document with a signed
      // query in its stored URL. The second page is served only after the
      // bounded inventory cursor is used.
      const importedObservedAt = new Date(
        Date.UTC(2026, 7, 2, 9, 0)
      ).toISOString()
      const importedIngestedAt = new Date(
        Date.UTC(2026, 6, 18, 14, 30)
      ).toISOString()
      const importedVideoSource = {
        id: 'imported-video-source',
        origin: 'IMPORTED',
        sourceType: 'video',
        title: 'Synthetic lecture recording',
        sourceUrl: null,
        ingestedAt: importedIngestedAt,
        observedAt: importedObservedAt,
        chunkCount: 12,
      }
      const importedLinkSource = {
        id: 'imported-link-source',
        origin: 'IMPORTED',
        sourceType: 'link',
        title: 'Synthetic reading list',
        sourceUrl: 'https://example.org/synthetic-reading-list',
        ingestedAt: null,
        observedAt: importedObservedAt,
        chunkCount: 3,
      }
      const importedDocumentSource = {
        id: 'imported-document-source',
        // A resource the lecturer added through the app, so it is app-managed.
        origin: 'MANAGED',
        sourceType: 'document',
        title: 'Synthetic handbook',
        sourceUrl: null,
        ingestedAt: importedIngestedAt,
        observedAt: importedObservedAt,
        chunkCount: 7,
      }
      // A stored value that carries credentials, a query or a fragment is
      // rejected by registration and must never render as a link.
      const importedSignedSource = {
        id: 'imported-signed-source',
        origin: 'IMPORTED',
        sourceType: 'document',
        title: 'Synthetic signed handbook',
        sourceUrl:
          'https://example.org/synthetic-handbook.pdf?sv=2025-11-05&sig=secret',
        ingestedAt: importedIngestedAt,
        observedAt: importedObservedAt,
        chunkCount: 2,
      }
      const pendingUpload = new Promise<void>((resolve) => {
        releasePendingUpload = resolve
      })
      const uploadStarted = new Promise<void>((resolve) => {
        signalUploadStarted = resolve
      })
      const syntheticHistoryRuns = {
        knownReasons: FAILURE_DETAILS.map((statusMessage, index) => ({
          id: `synthetic-failure-reason-${index}`,
          status: 'FAILED',
          resourceVersion: 2,
          errorCode: null,
          statusMessage,
          createdAt: new Date(0).toISOString(),
        })),
        fallbackAndStatus: [
          {
            id: 'synthetic-unknown-failure',
            status: 'FAILED',
            resourceVersion: 2,
            errorCode: null,
            statusMessage: UNKNOWN_FAILURE_MARKER,
            createdAt: new Date(0).toISOString(),
          },
          {
            id: 'synthetic-queued-with-detail',
            status: 'QUEUED',
            resourceVersion: 3,
            errorCode: null,
            statusMessage: FAILURE_DETAILS[0],
            createdAt: new Date(0).toISOString(),
          },
          {
            id: 'synthetic-superseded-with-detail',
            status: 'SUPERSEDED',
            resourceVersion: 1,
            errorCode: null,
            statusMessage: FAILURE_DETAILS[0],
            createdAt: new Date(0).toISOString(),
          },
        ],
        errorCodePrecedence: [
          {
            id: 'synthetic-queue-dispatch-error',
            status: 'FAILED',
            resourceVersion: 2,
            errorCode: 'QUEUE_DISPATCH_FAILED',
            statusMessage: FAILURE_DETAILS[0],
            createdAt: new Date(0).toISOString(),
          },
          {
            id: 'synthetic-ingestion-dispatch-error',
            status: 'FAILED',
            resourceVersion: 2,
            errorCode: 'INGESTION_DISPATCH_FAILED',
            statusMessage: FAILURE_DETAILS[0],
            createdAt: new Date(0).toISOString(),
          },
          {
            id: 'synthetic-storage-limit-error',
            status: 'FAILED',
            resourceVersion: 2,
            errorCode: 'KB_STORAGE_LIMIT_REACHED',
            statusMessage: FAILURE_DETAILS[0],
            createdAt: new Date(0).toISOString(),
          },
        ],
      }

      const persistedOperations = JSON.parse(
        await readFile(
          new URL(
            '../../packages/graphql/src/public/client.json',
            import.meta.url
          ),
          'utf8'
        )
      ) as Record<string, string>
      const persistedNames = Object.fromEntries(
        Object.entries(persistedOperations).map(([name, hash]) => [hash, name])
      )

      await page.route('**/graphql*', async (route) => {
        const request = route.request()
        const requestUrl = new URL(request.url())
        let operationName =
          requestUrl.searchParams.get('operationName') ?? undefined

        if (!operationName && request.method() === 'POST') {
          operationName = (request.postDataJSON() as { operationName?: string })
            .operationName
        }
        if (!operationName) {
          const extensions = requestUrl.searchParams.get('extensions')
          const hash = extensions
            ? (
                JSON.parse(extensions) as {
                  persistedQuery?: { sha256Hash?: string }
                }
              ).persistedQuery?.sha256Hash
            : undefined
          operationName = hash ? persistedNames[hash] : undefined
        }
        if (operationName === 'GetKbImportedSources') {
          if (importedSourceMode === 'error') {
            await route.fulfill({
              status: 500,
              contentType: 'application/json',
              body: JSON.stringify({
                errors: [{ message: 'synthetic inventory failure' }],
              }),
            })
            return
          }
          if (importedSourceMode === 'empty') {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                data: {
                  getKbImportedSources: {
                    items: [],
                    pageInfo: { hasNextPage: false, endCursor: null },
                    totalSourcesInScan: 0,
                    incomplete: false,
                    unidentifiedChunks: 0,
                  },
                },
              }),
            })
            return
          }
          const variables = (() => {
            // Persisted-query GET requests carry the variables in the URL;
            // POST requests carry them in the JSON body. Both must resolve
            // so the pagination cursor reaches this synthetic handler.
            const urlVariables = requestUrl.searchParams.get('variables')
            if (urlVariables) {
              try {
                return JSON.parse(urlVariables) as { after?: unknown }
              } catch {
                return {}
              }
            }
            try {
              return (
                (
                  request.postDataJSON() as {
                    variables?: { after?: unknown }
                  }
                ).variables ?? {}
              )
            } catch {
              return {}
            }
          })()
          const after =
            typeof variables.after === 'string' ? variables.after : null
          const incomplete = importedSourceMode === 'incomplete'
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                getKbImportedSources: after
                  ? {
                      items: [
                        importedLinkSource,
                        importedDocumentSource,
                        importedSignedSource,
                      ],
                      pageInfo: { hasNextPage: false, endCursor: null },
                      totalSourcesInScan: 4,
                      incomplete: false,
                      unidentifiedChunks: 0,
                    }
                  : {
                      items: [importedVideoSource],
                      pageInfo: incomplete
                        ? { hasNextPage: false, endCursor: null }
                        : {
                            hasNextPage: true,
                            endCursor: 'synthetic-imported-page-2',
                          },
                      totalSourcesInScan: incomplete ? 5000 : 4,
                      incomplete,
                      unidentifiedChunks: incomplete ? 2 : 0,
                    },
              },
            }),
          })
          return
        }
        if (operationName === 'CreateKbUrlResource') {
          // Keep the UI fixture independent of worker timing. The service tests
          // cover URL persistence and queuing against PostgreSQL.
          const { variables } = request.postDataJSON()
          expect(variables).toMatchObject({
            rightsConfirmed: true,
            personalDataConfirmed: true,
            transferAttestationVersion: noticeVersion,
            title: resourceTitle,
            url: resourceUrl,
            materialType: 'ADMINISTRATIVE',
          })
          submittedUrl = variables
          await route.fulfill({
            json: { data: { createKbUrlResource: { id: 'synthetic-url' } } },
          })
          return
        }
        if (operationName === 'RequestKbFileUpload') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                requestKbFileUpload: {
                  uploadSasURL: 'https://kb-upload.invalid/?sig=test',
                  containerName: 'kb',
                  blobName: 'pending.txt',
                },
              },
            }),
          })
          return
        }
        if (operationName === 'ConfirmKbFileUpload') {
          syntheticFileVisible = true
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: { confirmKbFileUpload: { id: 'synthetic-resource' } },
            }),
          })
          return
        }
        if (operationName === 'RequestKbFileReplacement') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                requestKbFileReplacement: {
                  uploadSasURL: 'https://kb-upload.invalid/?sig=test',
                  containerName: 'kb',
                  blobName: 'replacement.txt',
                },
              },
            }),
          })
          return
        }
        if (operationName === 'ConfirmKbFileReplacement') {
          replaceCalls += 1
          syntheticFileReplaced = true
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                confirmKbFileReplacement: {
                  id: 'synthetic-resource',
                  status: 'QUEUED',
                  resourceVersion: 2,
                  activeResourceVersion: 1,
                },
              },
            }),
          })
          return
        }

        if (operationName === 'GetKbResourceIngestionRunsWithFailureDetail') {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                getKbResourceIngestionRuns:
                  syntheticHistoryRuns[syntheticHistoryBatch],
              },
            }),
          })
          return
        }

        if (
          operationName === 'GetKbResourcesWithFailureDetail' &&
          syntheticFileVisible
        ) {
          const response = await route.fetch()
          const body = (await response.json()) as {
            data?: {
              getKbResources?: {
                items: Array<Record<string, unknown> & { id: string }>
                totalCount: number
                failedIngestionCount: number
                needsIngestionCount: number
                inProgressCount: number
              }
            }
          }
          const connection = body.data?.getKbResources
          if (connection) {
            connection.items = [
              {
                id: 'synthetic-resource',
                type: 'BLOB',
                materialType: 'COURSE_CONTENT',
                title: 'pending.txt',
                sourceUrl: null,
                originalFilename: syntheticFileReplaced
                  ? 'replaced.txt'
                  : 'pending.txt',
                mimeType: 'text/plain',
                sizeBytes: syntheticFileReplaced ? 16 : 14,
                status: syntheticFailureVisible
                  ? 'FAILED'
                  : syntheticFileReplaced
                    ? 'QUEUED'
                    : 'READY',
                ingestedAt: new Date(0).toISOString(),
                resourceVersion: syntheticFileReplaced ? 2 : 1,
                activeResourceVersion: 1,
                latestIngestionRun: syntheticFileReplaced
                  ? {
                      id: 'replacement-attempt',
                      status: syntheticFailureVisible ? 'FAILED' : 'QUEUED',
                      errorCode: null,
                      statusMessage: syntheticFailureVisible
                        ? FAILURE_DETAILS[0]
                        : null,
                    }
                  : null,
                createdAt: new Date(0).toISOString(),
                updatedAt: new Date(0).toISOString(),
              },
              // Ordinary uploads and URLs are queued on creation, so a
              // resource that still waits for ingestion comes from a seed or
              // an import. It keeps the bulk-ingestion path reachable.
              {
                id: 'synthetic-imported-resource',
                type: 'BLOB',
                materialType: 'COURSE_CONTENT',
                title: 'imported-notes.txt',
                sourceUrl: null,
                originalFilename: 'imported-notes.txt',
                mimeType: 'text/plain',
                sizeBytes: 14,
                status: 'ADDED',
                ingestedAt: null,
                resourceVersion: 1,
                activeResourceVersion: null,
                latestIngestionRun: null,
                createdAt: new Date(0).toISOString(),
                updatedAt: new Date(0).toISOString(),
              },
              ...connection.items.filter(
                ({ id }) =>
                  id !== 'synthetic-resource' &&
                  id !== 'synthetic-imported-resource'
              ),
            ]
            connection.totalCount += 2
            if (submittedUrl) {
              connection.items.push({
                id: 'synthetic-url',
                type: 'URL',
                title: submittedUrl.title,
                materialType: submittedUrl.materialType,
                sourceUrl: submittedUrl.url,
                originalFilename: null,
                mimeType: null,
                sizeBytes: null,
                status: 'READY',
                ingestedAt: new Date(0).toISOString(),
                resourceVersion: 1,
                activeResourceVersion: 1,
                latestIngestionRun: null,
                createdAt: new Date(0).toISOString(),
                updatedAt: new Date(0).toISOString(),
              })
              connection.totalCount += 1
            }
            connection.needsIngestionCount += 1
            if (syntheticFailureVisible) {
              connection.failedIngestionCount += 1
            } else if (syntheticFileReplaced) {
              connection.inProgressCount += 1
            }
          }
          await route.fulfill({ response, json: body })
          return
        }
        if (operationName === 'IngestAllKbResources') {
          bulkIngestCalls += 1
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                ingestAllKbResources: {
                  queuedCount: 1,
                  retriedFailedCount: 0,
                  alreadyCurrentCount: 0,
                  alreadyInProgressCount: 0,
                  queueFailureCount: 0,
                },
              },
            }),
          })
          return
        }

        if (operationName === 'GetKb' && failNextKbMetricsRefresh) {
          failNextKbMetricsRefresh = false
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              errors: [{ message: 'Synthetic metrics refresh failure' }],
            }),
          })
          return
        }

        await route.continue()
      })
      await page.route('https://kb-upload.invalid/**', async (route) => {
        if (route.request().method() === 'OPTIONS') {
          await route.fulfill({
            status: 204,
            headers: {
              'access-control-allow-headers': '*',
              'access-control-allow-methods': 'PUT, OPTIONS',
              'access-control-allow-origin': '*',
            },
          })
          return
        }

        signalUploadStarted()
        await pendingUpload
        await route.fulfill({
          status: 201,
          headers: {
            'access-control-allow-origin': '*',
            etag: '"synthetic-etag"',
            'last-modified': new Date(0).toUTCString(),
            'x-ms-request-id': 'synthetic-request',
            'x-ms-version': '2025-11-05',
          },
        })
      })

      await page.getByTestId('add-kb-resource').click()
      await page.getByTestId('choose-kb-resource-document').click()
      await page.getByTestId('kb-file-input').setInputFiles({
        name: 'pending.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('pending upload'),
      })
      const uploadButton = page.getByTestId('confirm-kb-file-upload')
      await expect(uploadButton).toBeDisabled()
      await modal.screenshot({
        path: testInfo.outputPath('kb-transfer-notice-en.png'),
      })
      await page.getByTestId('kb-rights-confirmation').click()
      await expect(uploadButton).toBeDisabled()
      await page.getByTestId('kb-personal-data-confirmation').click()
      await uploadButton.click()
      await uploadStarted
      await expect(page.getByTestId('close-kb-add-resource-modal')).toHaveCount(
        0
      )
      await expect(page.getByTestId('back-kb-add-resource')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(modal).toBeVisible()

      releasePendingUpload()
      await expect(modal).toBeHidden()

      await page.getByTestId('add-kb-resource').click()
      await page.getByTestId('choose-kb-resource-website').click()
      await page.getByTestId('kb-url-title').fill(resourceTitle)
      await page.getByTestId('kb-url').fill(resourceUrl)
      await selectOption(
        page,
        '[data-cy="kb-url-material-type"]',
        'Administrative'
      )
      failNextKbMetricsRefresh = true
      await page.getByTestId('kb-rights-confirmation').click()
      await page.getByTestId('kb-personal-data-confirmation').click()
      await page.getByTestId('add-kb-url-resource').click()
      await expect(modal).toBeHidden()
      await page.reload()
      await expect(detail).toBeVisible()

      // The imported-source inventory is a sibling table on the same page, so
      // the resource table is selected by its accessible name.
      const resourceTable = page.getByRole('table', {
        name: /Resources|Ressourcen/,
      })
      await expect(resourceTable).toBeVisible()
      await expect(
        resourceTable.getByRole('columnheader', { name: /Resource|Ressource/ })
      ).toBeVisible()
      await expect(
        resourceTable.getByRole('columnheader', {
          name: /Latest ingestion|Letzte Verarbeitung/,
        })
      ).toBeVisible()
      await expect(
        resourceTable.getByRole('columnheader', {
          name: /Material category|Materialkategorie/,
        })
      ).toBeVisible()
      const resourceRow = resourceTable.getByRole('row').filter({
        hasText: resourceTitle,
      })
      await expect(resourceRow).toBeVisible()
      await expect(resourceRow).toContainText(/Administrative/)
      await expect(
        resourceRow.locator('[data-cy^="kb-resource-status-"]')
      ).not.toContainText(/Added|Hinzugefügt/)
      await expect(page.getByTestId('kb-ingestion-summary')).toContainText(
        /1 need ingestion/
      )
      await expect(page.getByTestId('ingest-all-kb-resources')).toBeVisible()
      // The simple settings keep the resource list and hide the expert tools.
      await page.getByTestId('ai-settings-mode-simple').click()
      await expect(page.getByTestId('kb-ingestion-summary')).toHaveCount(0)
      await expect(page.getByTestId('ingest-all-kb-resources')).toHaveCount(0)
      await expect(page.getByTestId('kb-metrics')).toHaveCount(0)
      await expect(
        page.getByTestId('kb-resource-material-type-filter')
      ).toHaveCount(0)
      await expect(resourceRow).toBeVisible()
      await page.getByTestId('ai-settings-mode-advanced').click()
      await expect(page.getByTestId('ingest-all-kb-resources')).toBeVisible()
      await selectOption(
        page,
        '[data-cy="kb-resource-material-type-filter"]',
        'Administrative'
      )
      await expect(resourceRow).toBeVisible()
      await selectOption(
        page,
        '[data-cy="kb-resource-material-type-filter"]',
        'All'
      )
      await page.getByTestId('ingest-all-kb-resources').click()
      const ingestAllModal = page.getByTestId('ingest-all-kb-resources-modal')
      await expect(ingestAllModal).toBeVisible()
      await expect(ingestAllModal).toContainText('1 resource')
      await ingestAllModal
        .getByTestId('confirm-ingest-all-kb-resources')
        .click()
      await expect(ingestAllModal).toBeHidden()
      expect(bulkIngestCalls).toBe(1)
      await resourceRow.getByTestId(/inspect-kb-resource-/).click()
      await expect(page.getByTestId('kb-resource-inspector')).toBeVisible()
      await expect(
        page.getByTestId('kb-inspector-material-type')
      ).toContainText('Administrative')
      await expect(
        page.getByTestId('ingest-kb-resource-inspector')
      ).toContainText(/Re-ingest|Retry|Neu verarbeiten|Erneut versuchen/)
      await page.getByTestId('done-kb-resource-inspector').click()

      await resourceRow.getByTestId(/kb-resource-actions-/).click()
      await expect(page.getByTestId(/replace-kb-resource-/)).toHaveCount(0)
      await page.keyboard.press('Escape')

      const fileRow = resourceTable.getByRole('row').filter({
        hasText: 'pending.txt',
      })
      await fileRow.getByTestId(/kb-resource-actions-/).click()
      await page.getByTestId('replace-kb-resource-synthetic-resource').click()
      const replaceModal = page.getByTestId('kb-replace-file-modal')
      await expect(replaceModal).toBeVisible()
      await expect(replaceModal).toContainText(
        /Choose a new file|Wählen Sie eine neue Datei/
      )
      await page.getByTestId('kb-file-input').setInputFiles({
        name: 'replaced.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('replaced content'),
      })
      await expect(
        page.getByTestId('confirm-kb-file-replacement')
      ).toBeVisible()
      failNextKbMetricsRefresh = true
      await expect(
        page.getByTestId('confirm-kb-file-replacement')
      ).toBeDisabled()
      await page.getByTestId('kb-rights-confirmation').click()
      await page.getByTestId('kb-personal-data-confirmation').click()
      await page.getByTestId('confirm-kb-file-replacement').click()
      await expect(replaceModal).toBeHidden()
      expect(replaceCalls).toBe(1)
      syntheticFailureVisible = true
      await page.reload()
      await expect(detail).toBeVisible()
      await expect(fileRow).toContainText(
        enMessages.kb.servingPreviousVersion.replace('{version}', '1')
      )
      await expect(
        page.getByTestId('kb-resource-status-synthetic-resource')
      ).toContainText(enMessages.kb.runStatusFailed)
      const latestFailureMessage = page.getByTestId(
        'kb-resource-status-message-synthetic-resource'
      )
      await expect(latestFailureMessage).toContainText(
        enMessages.kb.ingestionFailureSourceVersionMismatch
      )

      await fileRow.getByTestId(/inspect-kb-resource-/).click()
      const resourceHistory = page.getByTestId(
        'kb-resource-history-synthetic-resource'
      )
      await resourceHistory.locator('summary').click()
      for (const [index, expectedMessage] of [
        enMessages.kb.ingestionFailureSourceVersionMismatch,
        enMessages.kb.ingestionFailureSourceFetch,
        enMessages.kb.ingestionFailureSourceProcessing,
        enMessages.kb.ingestionFailureSourceSizeLimit,
        enMessages.kb.ingestionFailureActivation,
      ].entries()) {
        const run = resourceHistory.getByTestId(
          `kb-ingestion-run-synthetic-failure-reason-${index}`
        )
        await expect(run).toContainText(expectedMessage)
      }
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.screenshot({
        path: testInfo.outputPath('kb-ingestion-failure-history-en.png'),
        fullPage: true,
      })

      const loadHistoryBatch = async (batch: typeof syntheticHistoryBatch) => {
        await resourceHistory.locator('summary').click()
        syntheticHistoryBatch = batch
        await resourceHistory.locator('summary').click()
      }
      await loadHistoryBatch('fallbackAndStatus')
      const unknownFailureRun = resourceHistory.getByTestId(
        'kb-ingestion-run-synthetic-unknown-failure'
      )
      await expect(unknownFailureRun).toContainText(
        enMessages.kb.ingestionFailed
      )
      await expect(unknownFailureRun).not.toContainText(UNKNOWN_FAILURE_MARKER)

      const queuedRun = resourceHistory.getByTestId(
        'kb-ingestion-run-synthetic-queued-with-detail'
      )
      await expect(queuedRun).toContainText(enMessages.kb.runStatusQueued)
      await expect(queuedRun).not.toContainText(
        enMessages.kb.ingestionFailureSourceVersionMismatch
      )

      const supersededRun = resourceHistory.getByTestId(
        'kb-ingestion-run-synthetic-superseded-with-detail'
      )
      await expect(supersededRun).toContainText(
        enMessages.kb.ingestionSuperseded
      )
      await expect(supersededRun).not.toContainText(
        enMessages.kb.ingestionFailureSourceVersionMismatch
      )

      await loadHistoryBatch('errorCodePrecedence')
      for (const [id, expectedMessage] of [
        ['queue-dispatch-error', enMessages.kb.ingestResourceError],
        ['ingestion-dispatch-error', enMessages.kb.ingestionStartError],
        ['storage-limit-error', enMessages.kb.storageLimitError],
      ] as const) {
        const run = resourceHistory.getByTestId(
          `kb-ingestion-run-synthetic-${id}`
        )
        await expect(run).toContainText(expectedMessage)
        await expect(run).not.toContainText(
          enMessages.kb.ingestionFailureSourceVersionMismatch
        )
      }
      await page.getByTestId('done-kb-resource-inspector').click()

      const importedSection = page.getByTestId('kb-imported-sources')
      await expect(importedSection).toBeVisible()
      await expect(page.getByTestId('kb-imported-sources-notice')).toBeVisible()

      const importedVideoRow = page.getByTestId(
        'kb-imported-source-imported-video-source'
      )
      await expect(importedVideoRow).toContainText(
        'Synthetic lecture recording'
      )
      await expect(
        page.getByTestId('kb-imported-source-type-imported-video-source')
      ).toContainText('Video')
      // The origin badge distinguishes operator imports from app uploads.
      await expect(
        page.getByTestId('kb-imported-source-origin-imported-video-source')
      ).toContainText(/Manually imported|Manuell importiert/)
      // A video-derived source is listed without any stored file or link.
      await expect(
        page.getByTestId('kb-imported-source-video-hint-imported-video-source')
      ).toBeVisible()
      await expect(importedVideoRow.locator('a')).toHaveCount(0)
      await expect(
        page.getByTestId('kb-imported-source-ingested-imported-video-source')
      ).toBeVisible()

      // The bounded inventory loads its next page on demand.
      await page.getByTestId('load-more-imported-sources').click()
      await expect(
        page.getByTestId('kb-imported-source-imported-link-source')
      ).toBeVisible()
      await expect(importedSection.locator('tbody tr')).toHaveCount(4)
      await expect(
        page.getByTestId('kb-imported-source-link-imported-link-source')
      ).toHaveAttribute('href', 'https://example.org/synthetic-reading-list')
      await expect(
        page.getByTestId('kb-imported-source-origin-imported-document-source')
      ).toContainText(/App-managed|App-verwaltet/)
      // An unrecorded ingestion time stays honestly unknown.
      await expect(
        page.getByTestId('kb-imported-source-ingested-imported-link-source')
      ).toContainText(/not recorded|nicht erfasst/)
      // A stored URL with credentials, query or fragment stays unlinked.
      const importedSignedRow = page.getByTestId(
        'kb-imported-source-imported-signed-source'
      )
      await expect(importedSignedRow).toContainText('Synthetic signed handbook')
      await expect(importedSignedRow.locator('a')).toHaveCount(0)
      // The inventory is read-only: no ingestion, retry or deletion controls.
      await expect(importedSection.getByRole('button')).toHaveCount(0)

      await page.setViewportSize({ width: 1440, height: 900 })
      await page.screenshot({
        path: testInfo.outputPath('kb-management-en-desktop.png'),
        fullPage: true,
      })

      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`${manageUrl}/de${detailPath}`)
      await expect(page.getByTestId('knowledge-base-detail')).toBeVisible()
      await expect(page.getByTestId('add-kb-resource')).toContainText(
        'Ressource hinzufügen'
      )
      const germanResourceRow = page
        .getByRole('table', { name: /Ressourcen/ })
        .getByRole('row')
        .filter({ hasText: 'pending.txt' })
      await expect(
        page.getByTestId('kb-resource-status-message-synthetic-resource')
      ).toContainText(deMessages.kb.ingestionFailureSourceVersionMismatch)
      await germanResourceRow.getByTestId(/inspect-kb-resource-/).click()
      const germanResourceHistory = page.getByTestId(
        'kb-resource-history-synthetic-resource'
      )
      syntheticHistoryBatch = 'knownReasons'
      await germanResourceHistory.locator('summary').click()
      for (const [index, expectedMessage] of [
        deMessages.kb.ingestionFailureSourceVersionMismatch,
        deMessages.kb.ingestionFailureSourceFetch,
        deMessages.kb.ingestionFailureSourceProcessing,
        deMessages.kb.ingestionFailureSourceSizeLimit,
        deMessages.kb.ingestionFailureActivation,
      ].entries()) {
        await expect(
          germanResourceHistory.getByTestId(
            `kb-ingestion-run-synthetic-failure-reason-${index}`
          )
        ).toContainText(expectedMessage)
      }
      await page.screenshot({
        path: testInfo.outputPath('kb-ingestion-failure-history-de.png'),
        fullPage: true,
      })
      await page.getByTestId('done-kb-resource-inspector').click()
      await page.getByTestId('add-kb-resource').click()
      await page.getByTestId('choose-kb-resource-document').click()
      await expect(
        page.getByTestId('kb-personal-data-confirmation')
      ).not.toBeChecked()
      await modal.screenshot({
        path: testInfo.outputPath('kb-transfer-notice-de.png'),
      })
      await page.getByTestId('close-kb-add-resource-modal').click()
      await expect(
        page.getByTestId('kb-chatbot-settings').getByText('Konfigurieren')
      ).toBeVisible()
      await page.getByTestId('kb-imported-sources').scrollIntoViewIfNeeded()
      await page.screenshot({
        path: testInfo.outputPath('kb-management-de-desktop.png'),
        fullPage: true,
      })

      await page.setViewportSize({ width: 390, height: 844 })
      await expect(page.getByTestId('kb-imported-sources')).toBeVisible()
      await page.screenshot({
        path: testInfo.outputPath('kb-management-de-mobile.png'),
        fullPage: true,
      })

      await page.goto(`${manageUrl}${detailPath}`)
      await expect(page.getByTestId('kb-imported-sources')).toBeVisible()
      await page.screenshot({
        path: testInfo.outputPath('kb-management-en-mobile.png'),
        fullPage: true,
      })

      // The inventory renders its empty and failed initial-load branches.
      importedSourceMode = 'empty'
      await page.goto(`${manageUrl}${detailPath}`)
      await expect(page.getByTestId('kb-imported-sources')).toBeVisible()
      await expect(page.getByTestId('kb-imported-sources-empty')).toBeVisible()

      importedSourceMode = 'error'
      await page.goto(`${manageUrl}${detailPath}`)
      await expect(page.getByTestId('kb-imported-sources')).toBeVisible()
      await expect(page.getByTestId('kb-imported-sources-error')).toBeVisible()

      // A truncated scan window is surfaced instead of a fake total.
      importedSourceMode = 'incomplete'
      await page.goto(`${manageUrl}${detailPath}`)
      await expect(page.getByTestId('kb-imported-sources')).toBeVisible()
      await expect(
        page.getByTestId('kb-imported-sources-incomplete')
      ).toBeVisible()
      importedSourceMode = 'data'
    } finally {
      importedSourceMode = 'data'
      if (detailPath) {
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(`${manageUrl}/resources/knowledgeBases`)
        const knowledgeBaseRow = page.locator('li').filter({ hasText: kbName })
        if (await knowledgeBaseRow.count()) {
          await knowledgeBaseRow
            .getByRole('button', { name: /Delete|Löschen/ })
            .click()
          await page.getByTestId('confirm-delete-knowledge-base').click()
          await expect(knowledgeBaseRow).toHaveCount(0)
        }
      }
    }
  })

  test('adds several documents in one drop and keeps the batch intact when one file fails', async ({
    loginLecturer,
    page,
  }, testInfo) => {
    await loginLecturer()

    const manageUrl = process.env.URL_MANAGE ?? URL_MANAGE
    const kbName = `Batch upload ${Date.now()}`

    try {
      await page.goto(`${manageUrl}/resources/knowledgeBases`)
      await expect(page.getByTestId('knowledge-base-loading')).toBeHidden()
      await page.getByTestId('create-knowledge-base').click()
      await page.getByTestId('knowledge-base-name').fill(kbName)
      await page.getByTestId('submit-create-knowledge-base').click()

      const knowledgeBaseLink = page
        .getByRole('link')
        .filter({ hasText: kbName })
      await expect(knowledgeBaseLink).toBeVisible()
      await knowledgeBaseLink.click()
      await expect(page.getByTestId('knowledge-base-detail')).toBeVisible()

      const persistedOperations = JSON.parse(
        await readFile(
          new URL(
            '../../packages/graphql/src/public/client.json',
            import.meta.url
          ),
          'utf8'
        )
      ) as Record<string, string>
      const persistedNames = Object.fromEntries(
        Object.entries(persistedOperations).map(([name, hash]) => [hash, name])
      )

      // Each reservation is named after its position in the batch so that the
      // blob route can reject exactly the second transfer.
      let reservedUploads = 0
      const confirmedBlobNames: string[] = []
      let outdatedNotice = false

      await page.route('**/graphql*', async (route) => {
        const request = route.request()
        const requestUrl = new URL(request.url())
        let operationName =
          requestUrl.searchParams.get('operationName') ?? undefined

        if (!operationName && request.method() === 'POST') {
          operationName = (request.postDataJSON() as { operationName?: string })
            .operationName
        }
        if (!operationName) {
          const extensions = requestUrl.searchParams.get('extensions')
          const hash = extensions
            ? (
                JSON.parse(extensions) as {
                  persistedQuery?: { sha256Hash?: string }
                }
              ).persistedQuery?.sha256Hash
            : undefined
          operationName = hash ? persistedNames[hash] : undefined
        }

        if (
          outdatedNotice &&
          (operationName === 'RequestKbFileUpload' ||
            operationName === 'CreateKbUrlResource')
        ) {
          await route.fulfill({
            json: {
              errors: [
                {
                  message: 'Confirmation required',
                  extensions: { code: 'KB_TRANSFER_ATTESTATION_REQUIRED' },
                },
              ],
            },
          })
          return
        }
        if (operationName === 'RequestKbFileUpload') {
          const variables =
            request.method() === 'POST'
              ? request.postDataJSON().variables
              : JSON.parse(requestUrl.searchParams.get('variables') ?? '{}')
          expect(variables).toMatchObject({
            rightsConfirmed: true,
            personalDataConfirmed: true,
          })
          reservedUploads += 1
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                requestKbFileUpload: {
                  uploadSasURL: 'https://kb-upload.invalid/?sig=test',
                  containerName: 'kb',
                  blobName: `batch-${reservedUploads}.txt`,
                },
              },
            }),
          })
          return
        }
        if (operationName === 'ConfirmKbFileUpload') {
          const { blobName } = request.postDataJSON().variables
          confirmedBlobNames.push(blobName)
          if (blobName === 'batch-3.txt' && confirmedBlobNames.length === 2) {
            // The server accepted the upload, but the browser lost its reply.
            await route.abort('connectionreset')
            return
          }
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              data: {
                confirmKbFileUpload: {
                  id: `batch-resource-${blobName}`,
                },
              },
            }),
          })
          return
        }

        await route.continue()
      })

      await page.route('https://kb-upload.invalid/**', async (route) => {
        if (route.request().method() === 'OPTIONS') {
          await route.fulfill({
            status: 204,
            headers: {
              'access-control-allow-headers': '*',
              'access-control-allow-methods': 'PUT, OPTIONS',
              'access-control-allow-origin': '*',
            },
          })
          return
        }

        // A 403 is refused outright by the storage client, so the second file
        // fails once instead of running through the retry policy.
        if (new URL(route.request().url()).pathname.includes('batch-2')) {
          await route.fulfill({
            status: 403,
            headers: { 'access-control-allow-origin': '*' },
          })
          return
        }

        await route.fulfill({
          status: 201,
          headers: {
            'access-control-allow-origin': '*',
            etag: '"synthetic-etag"',
            'last-modified': new Date(0).toUTCString(),
            'x-ms-request-id': 'synthetic-request',
            'x-ms-version': '2025-11-05',
          },
        })
      })

      const modal = page.getByTestId('kb-add-resource-modal')
      await page.getByTestId('add-kb-resource').click()
      await page.getByTestId('choose-kb-resource-document').click()
      await page.getByTestId('kb-file-input').setInputFiles([
        {
          name: 'alpha.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('first of the batch'),
        },
        {
          name: 'beta.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('second of the batch'),
        },
        {
          name: 'gamma.txt',
          mimeType: 'text/plain',
          buffer: Buffer.from('third of the batch'),
        },
      ])

      const uploadButton = page.getByTestId('confirm-kb-file-upload')
      await expect(uploadButton).toBeDisabled()
      expect(reservedUploads).toBe(0)
      await page.getByTestId('kb-rights-confirmation').check()
      await expect(uploadButton).toBeDisabled()
      expect(reservedUploads).toBe(0)
      await page.getByTestId('kb-personal-data-confirmation').check()
      await uploadButton.click()

      const errorToast = page.locator('[data-sonner-toast][data-type="error"]')
      await expect(errorToast).toBeVisible()
      await expect(errorToast).toContainText('beta.txt')
      await expect(errorToast).not.toContainText('alpha.txt')

      // The files after the failed one were still transferred, and the modal
      // stays open so the failed file can be chosen again.
      expect(reservedUploads).toBe(3)
      expect(confirmedBlobNames).toEqual(['batch-1.txt', 'batch-3.txt'])
      await expect(modal).toBeVisible()
      await expect(page.getByTestId('kb-rights-confirmation')).not.toBeChecked()
      await expect(
        page.getByTestId('kb-personal-data-confirmation')
      ).not.toBeChecked()
      await expect(uploadButton).toBeDisabled()
      await page.getByTestId('kb-rights-confirmation').check()
      await page.getByTestId('kb-personal-data-confirmation').check()
      await uploadButton.click()
      await expect(modal).toBeHidden()
      expect(reservedUploads).toBe(4)
      expect(confirmedBlobNames).toEqual([
        'batch-1.txt',
        'batch-3.txt',
        'batch-4.txt',
        'batch-3.txt',
      ])

      outdatedNotice = true
      await page.getByTestId('add-kb-resource').click()
      await page.getByTestId('choose-kb-resource-document').click()
      await page.getByTestId('kb-file-input').setInputFiles({
        name: 'notice.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('notice recovery'),
      })
      await page.getByTestId('kb-rights-confirmation').check()
      await page.getByTestId('kb-personal-data-confirmation').check()
      await uploadButton.click()
      await expect(page.getByTestId('kb-transfer-notice-expired')).toBeVisible()
      await expect(uploadButton).toBeDisabled()
      await modal.screenshot({
        path: testInfo.outputPath('kb-stale-file-notice.png'),
      })

      await page.reload()
      await page.getByTestId('add-kb-resource').click()
      await page.getByTestId('choose-kb-resource-website').click()
      await page.getByTestId('kb-url-title').fill('Synthetic link')
      await page.getByTestId('kb-url').fill('https://example.org/notice')
      await page.getByTestId('kb-rights-confirmation').check()
      await page.getByTestId('kb-personal-data-confirmation').check()
      await page.getByTestId('add-kb-url-resource').click()
      await expect(page.getByTestId('kb-transfer-notice-expired')).toBeVisible()
      await expect(page.getByTestId('add-kb-url-resource')).toBeDisabled()
      await modal.screenshot({
        path: testInfo.outputPath('kb-stale-url-notice.png'),
      })
    } finally {
      await page.unrouteAll({ behavior: 'ignoreErrors' })
      await page.goto(`${manageUrl}/resources/knowledgeBases`)
      const knowledgeBaseRow = page.locator('li').filter({ hasText: kbName })
      if (await knowledgeBaseRow.count()) {
        await knowledgeBaseRow
          .getByRole('button', { name: /Delete|Löschen/ })
          .click()
        await page.getByTestId('confirm-delete-knowledge-base').click()
        await expect(knowledgeBaseRow).toHaveCount(0)
      }
    }
  })
})
