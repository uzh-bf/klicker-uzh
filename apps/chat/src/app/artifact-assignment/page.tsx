'use client'

import {
  AssistantRuntimeProvider,
  useExternalStoreRuntime,
  type ThreadMessageLike,
} from '@assistant-ui/react'
import { useEffect, useState } from 'react'
import {
  DictationProvider,
  useOnDeviceDictation,
} from '@/src/components/dictation-context'
import { ChatUiProvider } from '@/src/components/chat-ui-context'
import { ModeOptionsProvider } from '@/src/components/mode-options-context'
import { Thread } from '@/src/components/thread'
import { TooltipProvider } from '@/src/components/ui/tooltip'

const modes = { tutor: { name: 'Tutor', description: 'Model your assignment' } }

export default function AssignmentCourseChat() {
  const dictation = useOnDeviceDictation({ disabled: true })
  const [messages, setMessages] = useState<ThreadMessageLike[]>([])
  const [running, setRunning] = useState(false)
  const origin = process.env.NEXT_PUBLIC_PWA_URL
    ? new URL(process.env.NEXT_PUBLIC_PWA_URL).origin
    : null
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (
        event.source !== window.parent ||
        event.origin !== origin ||
        event.data?.type !== 'assignment-reply' ||
        typeof event.data.text !== 'string'
      )
        return
      setMessages((current) => [
        ...current,
        { role: 'assistant', content: event.data.text },
      ])
      setRunning(false)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [origin])
  const runtime = useExternalStoreRuntime({
    messages,
    convertMessage: (message) => message,
    isRunning: running,
    isDisabled: !origin,
    onNew: async (message) => {
      const prompt = message.content
        .flatMap((part) => (part.type === 'text' ? [part.text] : []))
        .join('\n')
      if (!origin || !prompt.trim()) return
      setRunning(true)
      setMessages((current) => [...current, { role: 'user', content: prompt }])
      window.parent.postMessage({ type: 'assignment-prompt', prompt }, origin)
    },
  })
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ChatUiProvider>
        <ModeOptionsProvider modeOptions={modes}>
          <DictationProvider value={dictation}>
            <TooltipProvider>
              <Thread
                chatbotAvatar=""
                chatbotName="Course chat"
                contextLabel="Hedging assignment"
                welcomeMessage="What would you like to investigate or change in your hedge?"
                suggestions={[]}
                maxImageAttachments={0}
                allowDocumentAttachments={false}
                initialModeOptions={modes}
              />
            </TooltipProvider>
          </DictationProvider>
        </ModeOptionsProvider>
      </ChatUiProvider>
    </AssistantRuntimeProvider>
  )
}
