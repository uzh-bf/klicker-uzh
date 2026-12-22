'use client'

import { ARTIFACT_UPDATED_MESSAGE_TYPE } from '@klicker-uzh/types'
import { CheckIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type FC, useEffect } from 'react'
import { asChangeArtifactResult } from '@/src/lib/courseArtifact'
import { useChatContextStore } from '@/src/stores/chatContextStore'

/**
 * Reports a change of the student's artifact and asks the page around the chat
 * to show it.
 */
export const ArtifactUpdateCard: FC<{
  result: unknown
  isRunning: boolean
}> = ({ result, isRunning }) => {
  const t = useTranslations()
  const parentOrigin = useChatContextStore((state) => state.parentOrigin)
  const change = asChangeArtifactResult(result)
  const updatedId =
    change?.kind === 'artifact-updated' ? change.courseArtifactId : null

  useEffect(() => {
    if (!updatedId || !parentOrigin || window.parent === window) return
    window.parent.postMessage(
      {
        type: ARTIFACT_UPDATED_MESSAGE_TYPE,
        payload: { version: 1, courseArtifactId: updatedId },
      },
      parentOrigin
    )
  }, [updatedId, parentOrigin])

  return (
    <div
      className="my-2 flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
      role="status"
      data-cy={
        isRunning
          ? 'artifact-updating'
          : updatedId
            ? 'artifact-updated'
            : 'artifact-not-updated'
      }
    >
      {isRunning ? (
        <>
          <LoaderCircleIcon className="size-4 animate-spin" />
          {t('chat.artifact.updating')}
        </>
      ) : change?.kind === 'artifact-updated' ? (
        <>
          <CheckIcon className="size-4 text-emerald-600" />
          {t('chat.artifact.updated', { version: change.version })}
        </>
      ) : (
        <>
          <TriangleAlertIcon className="size-4 text-amber-600" />
          {t('chat.artifact.notUpdated')}
        </>
      )}
    </div>
  )
}
