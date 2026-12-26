import { Button, UserNotification } from '@uzh-bf/design-system'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import Loader from './Loader'

export type ArtifactReplyRequest = {
  instructions?: string
  messages: { role: string; content: string }[]
}
export type ArtifactReplyResult =
  | { text: string }
  | { code: string; message: string }

/** The request comes from the page inside the frame, so nothing is certain. */
function parseReplyRequest(value: unknown): ArtifactReplyRequest | null {
  const request = value as Partial<ArtifactReplyRequest> | null | undefined
  if (
    !Array.isArray(request?.messages) ||
    !request.messages.every(
      (message) =>
        typeof message?.role === 'string' && typeof message.content === 'string'
    ) ||
    !['string', 'undefined'].includes(typeof request.instructions)
  )
    return null
  return {
    instructions: request.instructions,
    messages: request.messages.map(({ role, content }) => ({ role, content })),
  }
}

/**
 * Shows an artifact. Its address works only for a short time, so it is
 * requested when the frame opens and again whenever `version` changes.
 *
 * The artifact can ask for AI replies over a message channel. Without `onReply`
 * it is told that they work for students only.
 */
function ArtifactFrame({
  title,
  version,
  requestUrl,
  onReply,
  className,
}: {
  title: string
  version: string
  requestUrl: () => Promise<string | null | undefined>
  onReply?: (request: ArtifactReplyRequest) => Promise<ArtifactReplyResult>
  className?: string
}) {
  const t = useTranslations()
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const portRef = useRef<MessagePort | null>(null)
  const requestUrlRef = useRef(requestUrl)
  const onReplyRef = useRef(onReply)
  useEffect(() => {
    requestUrlRef.current = requestUrl
    onReplyRef.current = onReply
  }, [requestUrl, onReply])

  useEffect(() => {
    let active = true
    setUrl(null)
    setFailed(false)
    requestUrlRef
      .current()
      .then((next) => {
        if (!active) return
        if (next) setUrl(next)
        else setFailed(true)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      portRef.current?.close()
      portRef.current = null
    }
  }, [version, attempt])

  const answer = async (value: unknown): Promise<ArtifactReplyResult> => {
    if (!onReplyRef.current)
      return { code: 'preview', message: t('shared.artifacts.replyPreview') }
    const request = parseReplyRequest(value)
    if (!request)
      return {
        code: 'invalid_request',
        message: t('shared.artifacts.replyInvalid'),
      }
    return onReplyRef.current(request)
  }

  // Only the page at this address receives the channel.
  const connect = (frame: HTMLIFrameElement, address: string) => {
    const { port1, port2 } = new MessageChannel()
    portRef.current?.close()
    portRef.current = port1
    port1.onmessage = async ({ data }) => {
      const result = await answer(data?.request)
      port1.postMessage({ id: data?.id, ...result })
    }
    frame.contentWindow?.postMessage(
      { type: 'klicker:artifact-host' },
      new URL(address).origin,
      [port2]
    )
  }

  if (failed)
    return (
      <UserNotification type="error" className={{ root: 'items-center' }}>
        <div data-cy="artifact-unavailable">
          {t('shared.artifacts.unavailable')}
        </div>
        <Button
          onClick={() => setAttempt((current) => current + 1)}
          className={{ root: 'mt-2' }}
          data={{ cy: 'artifact-retry' }}
        >
          <Button.Label>{t('shared.artifacts.retry')}</Button.Label>
        </Button>
      </UserNotification>
    )

  return (
    <div
      className={twMerge(
        'h-[70vh] w-full overflow-hidden rounded border bg-white',
        className
      )}
    >
      {url ? (
        <iframe
          key={url}
          src={url}
          title={title}
          onLoad={({ currentTarget }) => connect(currentTarget, url)}
          referrerPolicy="no-referrer"
          className="h-full w-full border-0"
          data-cy="artifact-frame"
        />
      ) : (
        <Loader />
      )}
    </div>
  )
}

export default ArtifactFrame
