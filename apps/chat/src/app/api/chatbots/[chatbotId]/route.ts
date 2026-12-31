import { type NextRequest, NextResponse } from 'next/server'
import { getChatbotOr404, withChatbotAuth } from '@/src/lib/server/apiGuards'
import { resolveEffectiveChatModeOptions } from '@/src/lib/server/effectiveChatModes'
import {
  loadExamWindow,
  withholdModeDetailsBeforeExam,
} from '@/src/lib/server/examWindowGuard'

/**
 * Retrieves model details for a specific chatbot.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ chatbotId: string }> }
) {
  const { chatbotId } = await params

  try {
    const authResult = await withChatbotAuth(req, chatbotId)
    if ('response' in authResult) {
      return authResult.response
    }

    const chatbotResult = await getChatbotOr404(chatbotId, {
      modelSelection: true,
      answerPreferencesEnabled: true,
      systemPrompts: true,
      standardModeConfig: true,
      customModeConfig: true,
      mcpConfigurations: {
        select: {
          allowedTools: true,
          chatMode: true,
          isEnabled: true,
          parameters: true,
          priority: true,
          mcpServer: { select: { id: true } },
        },
      },
    })

    if ('response' in chatbotResult) {
      return chatbotResult.response
    }

    const { mcpConfigurations, ...chatbot } = chatbotResult.chatbot
    // Only the exam chat sends a window, and only for a chatbot that has one.
    const examWindow = await loadExamWindow(chatbotId, authResult.participantId)
    return NextResponse.json({
      ...(examWindow ? { examWindow: examWindow.payload } : {}),
      modelSelection: chatbot.modelSelection,
      answerPreferencesEnabled: chatbot.answerPreferencesEnabled,
      modeOptions: withholdModeDetailsBeforeExam(
        resolveEffectiveChatModeOptions(
          chatbot.systemPrompts,
          mcpConfigurations,
          chatbot.standardModeConfig,
          { customModeConfig: chatbot.customModeConfig }
        ),
        examWindow
      ),
    })
  } catch (error) {
    console.error('Failed to fetch model details:', error)
    return NextResponse.json(
      { error: 'Failed to fetch model details' },
      { status: 500 }
    )
  }
}
