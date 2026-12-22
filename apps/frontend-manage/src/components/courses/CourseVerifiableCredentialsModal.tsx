import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { routing } from '@klicker-uzh/i18n'
import Loader from '@klicker-uzh/shared-components/src/Loader'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Modal,
  Select,
  TextField,
  UserNotification,
  toast,
} from '@uzh-bf/design-system'
import { useLocale, useTranslations } from 'next-intl'
import { useDeferredValue, useEffect, useState } from 'react'
import Pagination, {
  type PaginationPageSize,
} from '@components/common/Pagination'
import { useTRPC } from '~/lib/trpc'
import CourseVerifiableCredentialsList, {
  type AssessmentReportRecord,
} from './CourseVerifiableCredentialsList'

type StatusFilter = 'ALL' | AssessmentReportRecord['status']

export default function CourseVerifiableCredentialsModal({
  courseId,
  onClose,
}: {
  courseId: string
  onClose: () => void
}) {
  const t = useTranslations()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const locale = useLocale()
  const [searchString, setSearchString] = useState('')
  const deferredSearchString = useDeferredValue(searchString)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] =
    useState<Exclude<PaginationPageSize, 'all'>>(20)
  const [pendingRevocation, setPendingRevocation] =
    useState<AssessmentReportRecord | null>(null)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  const recordsQuery = trpc.assessmentReport.list.queryOptions(
    {
      courseId,
      statusFilter: statusFilter === 'ALL' ? undefined : [statusFilter],
      searchString: deferredSearchString.trim() || undefined,
      numEntries: pageSize,
      offset: (currentPage - 1) * pageSize,
    },
    // Students can issue reports at any time: never show a cached page.
    { gcTime: 0 }
  )
  const {
    data: page,
    isPending: loading,
    error,
    refetch,
  } = useQuery(recordsQuery)
  const { mutateAsync: revokeAssessmentReport } = useMutation(
    trpc.assessmentReport.revoke.mutationOptions()
  )

  const records = page?.records ?? []
  const totalCount = page?.totalCount ?? 0
  const totalPages = Math.max(Math.ceil(totalCount / pageSize), 1)

  useEffect(() => {
    if (!loading && currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, loading, totalPages])

  function setPageSizeAndReset(value: PaginationPageSize) {
    if (value === 'all') return
    setPageSize(value)
    setCurrentPage(1)
  }

  async function copyVerificationLink(record: AssessmentReportRecord) {
    try {
      const baseUrl = (
        process.env.NEXT_PUBLIC_ASSESSMENT_URL ??
        process.env.NEXT_PUBLIC_PWA_URL ??
        'https://assessment.klicker.com'
      ).replace(/\/$/, '')
      const localePrefix = locale === routing.defaultLocale ? '' : `/${locale}`
      await navigator.clipboard.writeText(
        `${baseUrl}${localePrefix}/verify#${record.verificationToken}`
      )
      toast({
        type: 'success',
        message: t('manage.assessment.reportLinkCopied'),
      })
    } catch {
      toast({
        type: 'error',
        message: t('manage.assessment.reportLinkCopyError'),
      })
    }
  }

  async function confirmRevocation() {
    if (!pendingRevocation) return
    const record = pendingRevocation
    setRevokingId(record.id)

    try {
      const updatedRecord = await revokeAssessmentReport({ id: record.id })
      if (updatedRecord.status === 'ACTIVE') {
        throw new Error('ASSESSMENT_REPORT_REVOCATION_FAILED')
      }
      // Show the new status even if the refresh below fails.
      queryClient.setQueryData(
        recordsQuery.queryKey,
        (current) =>
          current && {
            ...current,
            records: current.records.map((entry) =>
              entry.id === updatedRecord.id ? updatedRecord : entry
            ),
          }
      )
      setPendingRevocation(null)
      toast({
        type: updatedRecord.status === 'REVOKED' ? 'success' : 'warning',
        message:
          updatedRecord.status === 'REVOKED'
            ? t('manage.assessment.reportRevocationSuccess')
            : t('manage.assessment.reportAlreadyInactive'),
      })
      try {
        await refetch({ throwOnError: true })
      } catch {
        toast({
          type: 'warning',
          message: t('manage.assessment.reportRecordsRefreshError'),
          options: { duration: 10000 },
        })
      }
    } catch {
      toast({
        type: 'error',
        message: t('manage.assessment.reportRevocationError'),
        options: { duration: 10000 },
      })
    } finally {
      setRevokingId(null)
    }
  }

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={t('manage.assessment.reportRecordsTitle')}
        className={{
          content:
            'min-w-0 max-w-[calc(100%-2rem)] overflow-visible p-4 md:max-w-6xl md:p-6',
        }}
        dataCloseButton={{ cy: 'close-assessment-report-records' }}
      >
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <TextField
            id="assessment-report-search"
            label={t('manage.assessment.reportSearchPlaceholder')}
            value={searchString}
            onChange={(value: string) => {
              setSearchString(value)
              setCurrentPage(1)
            }}
            placeholder={t('manage.assessment.reportSearchPlaceholder')}
            icon={faMagnifyingGlass}
            className={{ field: 'w-full md:w-80', input: 'pl-8! h-9' }}
            data={{ cy: 'assessment-report-search' }}
          />
          <div className="w-full md:w-52">
            <label
              htmlFor="assessment-report-status-filter"
              className="mb-1 block text-sm font-semibold"
            >
              {t('manage.assessment.reportStatus')}
            </label>
            <Select
              id="assessment-report-status-filter"
              value={statusFilter}
              onChange={(value) => {
                setStatusFilter(value as StatusFilter)
                setCurrentPage(1)
              }}
              items={[
                {
                  value: 'ALL',
                  label: t('manage.assessment.reportStatusAll'),
                },
                {
                  value: 'ACTIVE',
                  label: t('manage.assessment.reportStatusActive'),
                },
                {
                  value: 'REVOKED',
                  label: t('manage.assessment.reportStatusRevoked'),
                },
                {
                  value: 'SUPERSEDED',
                  label: t('manage.assessment.reportStatusSuperseded'),
                },
              ]}
              className={{ trigger: 'h-9 w-full' }}
              data={{ cy: 'assessment-report-status-filter' }}
            />
          </div>
        </div>

        {error ? (
          <div className="mb-4" role="alert">
            <UserNotification
              type="error"
              message={t('manage.assessment.reportRecordsLoadError')}
            />
          </div>
        ) : null}

        {loading ? (
          <div className="flex h-32 items-center justify-center" role="status">
            <Loader />
          </div>
        ) : error && !page ? null : records.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-600">
            {t('manage.assessment.reportRecordsEmpty')}
          </div>
        ) : (
          <>
            {/* Single scroll boundary: the modal content is overflow-visible (see
                className.content above), so only this list scrolls while the search
                row and pagination stay pinned. 12rem reserves room for those pinned
                elements plus modal padding, keeping the whole modal within ~80vh. */}
            <div className="max-h-[calc(80vh-12rem)] overflow-y-auto">
              <CourseVerifiableCredentialsList
                records={records}
                locale={locale}
                revokingId={revokingId}
                onCopy={copyVerificationLink}
                onRevoke={setPendingRevocation}
              />
            </div>
            <Pagination
              totalPages={totalPages}
              currentPage={currentPage}
              setCurrentPage={setCurrentPage}
              numOfObjects={totalCount}
              pageSize={pageSize}
              setPageSize={setPageSizeAndReset}
            />
          </>
        )}
      </Modal>

      {pendingRevocation ? (
        <Modal
          open
          hideCloseButton
          onClose={() => setPendingRevocation(null)}
          title={t('manage.assessment.reportRevokeTitle')}
          secondaryLabel={t('shared.generic.cancel')}
          onSecondaryAction={() => setPendingRevocation(null)}
          primaryLabel={t('manage.assessment.reportRevokeConfirm')}
          primaryButtonStyle="destructive"
          primaryLoading={revokingId === pendingRevocation.id}
          onPrimaryAction={confirmRevocation}
          className={{ content: 'max-w-lg' }}
          dataPrimaryAction={{ cy: 'confirm-assessment-report-revocation' }}
          dataSecondaryAction={{ cy: 'cancel-assessment-report-revocation' }}
        >
          <p className="mb-3 text-base">
            {t('manage.assessment.reportRevokeMessage', {
              email: pendingRevocation.subjectEmail,
            })}
          </p>
          <p className="text-sm text-slate-600">
            {t('manage.assessment.reportRevokePolicy')}
          </p>
        </Modal>
      ) : null}
    </>
  )
}
