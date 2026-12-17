import { useMutation } from '@apollo/client'
import {
  ConfirmKbFileReplacementDocument,
  ConfirmKbFileUploadDocument,
  KbResourceMaterialType,
  RequestKbFileReplacementDocument,
  RequestKbFileUploadDocument,
} from '@klicker-uzh/graphql/dist/ops'
import { KB_TRANSFER_ATTESTATION_VERSION } from '@klicker-uzh/util/knowledge-transfer-attestation'
import { Button, H3, SelectField, toast } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import React, { useEffect, useRef, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { getGraphQLErrorCode } from '../graphqlError'
import { refreshAfterMutation } from '../refreshAfterMutation'
import KnowledgeBaseMaterialConfirmation, {
  EMPTY_KB_TRANSFER_ATTESTATION,
  isKbTransferAttestationGiven,
} from './KnowledgeBaseMaterialConfirmation'

const MAX_FILE_SIZE = 25 * 1024 * 1024
const CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/plain',
}

const ACCEPTED_FILES = {
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt', '.md'],
}

function KnowledgeBaseFileDropzone({
  kbId,
  embedded = false,
  replaceResource,
  onUploadStateChange,
  onResourceCreated,
  onUploadFinished,
}: {
  kbId: string
  embedded?: boolean
  replaceResource?: { id: string; title: string }
  onUploadStateChange?: (uploading: boolean) => void
  onResourceCreated: () => Promise<unknown>
  onUploadFinished?: (outcome: { succeeded: number; failed: number }) => void
}) {
  const t = useTranslations()
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState<{
    current: number
    total: number
  } | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [attestation, setAttestation] = useState(EMPTY_KB_TRANSFER_ATTESTATION)
  const [materialType, setMaterialType] = useState(
    KbResourceMaterialType.CourseContent
  )
  // A lost confirmation response can mean the resource already exists.
  // Reconfirm the uploaded blob to recover the server's idempotent result.
  const uploadedBlobs = useRef(new WeakMap<File, string>())
  const [noticeExpired, setNoticeExpired] = useState(false)
  const [requestUpload] = useMutation(RequestKbFileUploadDocument)
  const [confirmUpload] = useMutation(ConfirmKbFileUploadDocument)
  const [requestReplacement] = useMutation(RequestKbFileReplacementDocument)
  const [confirmReplacement] = useMutation(ConfirmKbFileReplacementDocument)

  useEffect(() => {
    onUploadStateChange?.(uploading)
  }, [onUploadStateChange, uploading])

  // Each file is transferred on its own so that one rejected or failed file
  // leaves the others in the batch intact. Returns the message to report when
  // this file did not reach the knowledge base.
  const transferFile = async (
    file: File,
    rightsConfirmed: boolean,
    personalDataConfirmed: boolean,
    selectedMaterialType: KbResourceMaterialType
  ): Promise<{ reason: string; retryable: boolean } | null> => {
    const extension = file.name.split('.').pop()?.toLowerCase()
    const contentType = extension ? CONTENT_TYPES[extension] : undefined
    if (!contentType) {
      return { reason: t('kb.fileRejected'), retryable: true }
    }

    try {
      let blobName = uploadedBlobs.current.get(file)
      if (!blobName) {
        const requestVariables = {
          kbId,
          fileName: file.name,
          contentType,
          sizeBytes: file.size,
          transferAttestationVersion: KB_TRANSFER_ATTESTATION_VERSION,
          rightsConfirmed,
          personalDataConfirmed,
        }
        const uploadReservation = replaceResource
          ? (
              await requestReplacement({
                variables: {
                  ...requestVariables,
                  resourceId: replaceResource.id,
                },
              })
            ).data?.requestKbFileReplacement
          : (await requestUpload({ variables: requestVariables })).data
              ?.requestKbFileUpload
        if (!uploadReservation)
          throw new Error('Upload reservation was not returned')

        const { BlobServiceClient } = await import('@azure/storage-blob')
        const serviceClient = new BlobServiceClient(
          uploadReservation.uploadSasURL
        )
        const blockBlobClient = serviceClient
          .getContainerClient(uploadReservation.containerName)
          .getBlockBlobClient(uploadReservation.blobName)
        await blockBlobClient.uploadData(file, {
          blobHTTPHeaders: { blobContentType: contentType },
        })
        blobName = uploadReservation.blobName
        uploadedBlobs.current.set(file, blobName)
      }

      if (replaceResource) {
        await confirmReplacement({
          variables: {
            kbId,
            resourceId: replaceResource.id,
            blobName,
            originalFilename: file.name,
            mimeType: contentType,
            sizeBytes: file.size,
          },
        })
      } else {
        await confirmUpload({
          variables: {
            kbId,
            blobName,
            title: file.name,
            originalFilename: file.name,
            mimeType: contentType,
            sizeBytes: file.size,
            materialType: selectedMaterialType,
          },
        })
      }
      uploadedBlobs.current.delete(file)
      return null
    } catch (error) {
      console.error('Failed to upload KB file', error)
      const code = getGraphQLErrorCode(error)
      let retryable = true
      if (code === 'KB_INGESTION_QUEUE_FAILED') {
        await refreshAfterMutation(
          onResourceCreated,
          'KB resources after upload queue failure'
        )
        retryable = false
      }
      switch (code) {
        case 'KB_RESOURCE_LIMIT_REACHED':
          return { reason: t('kb.resourceLimitError'), retryable }
        case 'KB_STORAGE_LIMIT_REACHED':
          return { reason: t('kb.storageLimitError'), retryable }
        case 'KB_TRANSFER_ATTESTATION_REQUIRED':
          setNoticeExpired(true)
          return { reason: t('kb.transferNoticeExpired'), retryable }
        case 'KB_UPLOAD_TICKET_MISMATCH':
          uploadedBlobs.current.delete(file)
          return { reason: t('kb.uploadMismatchError'), retryable }
        case 'KB_INGESTION_QUEUE_FAILED':
          return { reason: t('kb.ingestResourceError'), retryable }
        case 'KB_INGESTION_DISABLED':
          return { reason: t('kb.ingestionDisabledError'), retryable }
        default:
          return { reason: t('kb.fileUploadError'), retryable }
      }
    }
  }

  const uploadFiles = async (
    files: File[],
    confirmedAttestation: {
      rightsConfirmed: boolean
      personalDataConfirmed: boolean
    },
    materialTypeForBatch: KbResourceMaterialType
  ) => {
    if (
      files.length === 0 ||
      uploading ||
      noticeExpired ||
      !isKbTransferAttestationGiven(confirmedAttestation)
    )
      return

    const batchFiles = [...files]
    setUploading(true)
    const failed: {
      file: File
      name: string
      reason: string
      retryable: boolean
    }[] = []
    let succeeded = 0
    try {
      for (const [index, file] of batchFiles.entries()) {
        setProgress({ current: index + 1, total: batchFiles.length })
        const failure = await transferFile(
          file,
          confirmedAttestation.rightsConfirmed,
          confirmedAttestation.personalDataConfirmed,
          materialTypeForBatch
        )
        if (failure === null) {
          succeeded += 1
        } else {
          failed.push({
            file,
            name: file.name,
            reason: failure.reason,
            retryable: failure.retryable,
          })
          // A single file keeps its precise reason; a batch reports the names
          // once the whole transfer is done.
          if (batchFiles.length === 1) {
            toast({ type: 'error', message: failure.reason })
          }
        }
      }

      if (succeeded > 0) {
        await refreshAfterMutation(
          onResourceCreated,
          'KB resources after upload'
        )
        if (
          !replaceResource &&
          failed.length === 0 &&
          succeeded === batchFiles.length
        ) {
          setMaterialType(KbResourceMaterialType.CourseContent)
        }
      }

      if (failed.length > 0 && batchFiles.length > 1) {
        toast({
          type: 'error',
          message: t('kb.fileUploadBatchPartial', {
            succeeded,
            total: batchFiles.length,
            files: failed.map(({ name }) => name).join(', '),
            // Files that failed for the same reason report it once.
            reason: [...new Set(failed.map(({ reason }) => reason))].join(' '),
          }),
        })
      } else if (failed.length === 0) {
        toast({
          type: 'success',
          message: replaceResource
            ? t('kb.replaceFileSuccess')
            : batchFiles.length > 1
              ? t('kb.fileUploadBatchSuccess', { count: batchFiles.length })
              : t('kb.fileUploadSuccess'),
        })
      }
    } finally {
      setSelectedFiles(
        failed.filter(({ retryable }) => retryable).map(({ file }) => file)
      )
      setAttestation(EMPTY_KB_TRANSFER_ATTESTATION)
      setProgress(null)
      setUploading(false)
      onUploadFinished?.({ succeeded, failed: failed.length })
    }
  }

  const { getInputProps, getRootProps, isDragActive } = useDropzone({
    accept: ACCEPTED_FILES,
    disabled: uploading,
    maxSize: MAX_FILE_SIZE,
    multiple: !replaceResource,
    onDropAccepted: (files) => {
      setSelectedFiles(replaceResource ? files.slice(0, 1) : files)
      setAttestation(EMPTY_KB_TRANSFER_ATTESTATION)
    },
    onDropRejected: (rejections) => {
      const names = rejections.map((rejection) => rejection.file.name)
      toast({
        type: 'error',
        message:
          names.length > 1
            ? t('kb.filesRejected', { files: names.join(', ') })
            : t('kb.fileRejected'),
      })
    },
  })

  const dropPrompt = replaceResource
    ? t('kb.fileDropPrompt')
    : t('kb.filesDropPrompt')

  const content = (
    <>
      {!embedded ? <H3>{t('kb.fileUploadTitle')}</H3> : null}
      {replaceResource ? (
        <p className="mt-1 text-sm text-slate-600">
          {t('kb.replaceFileDescription', { title: replaceResource.title })}
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-600">
            {t('kb.fileUploadDescription')}
          </p>
          <SelectField
            id="kb-file-material-type"
            label={t('kb.materialType')}
            value={materialType}
            onChange={(value) => {
              setAttestation(EMPTY_KB_TRANSFER_ATTESTATION)
              setMaterialType(value as KbResourceMaterialType)
            }}
            items={[
              {
                value: KbResourceMaterialType.Unclassified,
                label: t('kb.materialTypeUnclassified'),
              },
              {
                value: KbResourceMaterialType.CourseContent,
                label: t('kb.materialTypeCourseContent'),
              },
              {
                value: KbResourceMaterialType.Administrative,
                label: t('kb.materialTypeAdministrative'),
              },
            ]}
            disabled={
              uploading ||
              selectedFiles.some((file) => uploadedBlobs.current.has(file))
            }
            data={{ cy: 'kb-file-material-type' }}
          />
        </>
      )}
      <KnowledgeBaseMaterialConfirmation
        attestation={attestation}
        noticeExpired={noticeExpired}
        onChange={setAttestation}
        disabled={uploading}
      />
      <div
        {...getRootProps({
          role: 'button',
          'aria-label': dropPrompt,
          'aria-busy': uploading,
          'data-cy': 'kb-file-dropzone',
          className: `mt-4 flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-4 py-6 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-100 ${
            isDragActive
              ? 'border-primary-100 bg-uzh-blue-20'
              : 'border-slate-300 hover:bg-slate-50'
          } ${uploading ? 'cursor-wait opacity-70' : ''}`,
        })}
      >
        <input {...getInputProps()} data-cy="kb-file-input" />
        <span className="font-medium" aria-live="polite">
          {uploading
            ? progress && progress.total > 1
              ? t('kb.uploadingProgress', {
                  current: progress.current,
                  total: progress.total,
                })
              : t('kb.uploading')
            : selectedFiles.length > 0
              ? selectedFiles.map((file) => file.name).join(', ')
              : dropPrompt}
        </span>
        <span className="mt-1 text-xs text-slate-500">
          {t('kb.fileUploadFormats')}
        </span>
      </div>
      {selectedFiles.length > 0 ? (
        <>
          <Button
            onClick={() =>
              void uploadFiles(selectedFiles, attestation, materialType)
            }
            disabled={
              noticeExpired ||
              uploading ||
              !isKbTransferAttestationGiven(attestation)
            }
            data={{
              cy: replaceResource
                ? 'confirm-kb-file-replacement'
                : 'confirm-kb-file-upload',
            }}
            className={{ root: 'mt-4 w-full justify-center' }}
          >
            <Button.Label>
              {replaceResource
                ? t('kb.replaceAndIngest')
                : t('kb.fileUploadTitle')}
            </Button.Label>
          </Button>
          {!noticeExpired && !isKbTransferAttestationGiven(attestation) ? (
            <p
              role="status"
              className="mt-2 text-sm text-slate-600"
              data-cy="kb-material-confirmation-hint"
            >
              {t('kb.materialConfirmationRequired')}
            </p>
          ) : null}
        </>
      ) : null}
    </>
  )

  return embedded ? (
    <div data-cy="kb-file-upload-form">{content}</div>
  ) : (
    <section
      id="kb-file-upload"
      tabIndex={-1}
      className="scroll-mt-4 rounded-md border border-slate-200 bg-white p-4 shadow-sm"
    >
      {content}
    </section>
  )
}

export default KnowledgeBaseFileDropzone
