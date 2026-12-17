import { prisma } from '@klicker-uzh/prisma'
import { type ChatThread, Prisma } from '@klicker-uzh/prisma/client'
import { isAssessmentMode } from '../lib/assessmentMode.js'
import { withTransaction } from '../utils/transactions.js'

export interface Thread {
  id: string
  title: string | null
  // Where the conversation began ('elearning' | 'pwa'); null for legacy rows.
  origin: string | null
  createdAt: string
  updatedAt: string
  lastChatMode: string | null
}

/**
 * Service class for thread-related operations
 */
export class ThreadService {
  /**
   * Map Prisma thread object to API response format.
   * `lastChatMode` is only authoritative from `getAllThreads` (which loads the
   * latest message's mode); other callers pass the default `null`.
   */
  private static mapThreadToResponse(
    thread: ChatThread,
    lastChatMode: string | null = null
  ): Thread {
    return {
      id: thread.id,
      title: thread.title,
      origin: thread.origin,
      createdAt: thread.createdAt.toISOString(),
      updatedAt: thread.updatedAt.toISOString(),
      lastChatMode,
    }
  }

  /**
   * Creates new thread with optional title. In assessment mode a participant
   * holds one thread per chatbot: the oldest existing thread is returned with
   * `created: false`, and the advisory lock makes two concurrent creates agree.
   */
  static async createThread(
    participantId: string,
    chatbotId: string,
    title?: string | null,
    id?: string,
    origin?: string | null
  ): Promise<{ thread: Thread; created: boolean }> {
    const data = {
      ...(id ? { id } : {}),
      title,
      ...(origin ? { origin } : {}),
      participant: {
        connect: { id: participantId },
      },
      chatbot: {
        connect: { id: chatbotId },
      },
    }

    if (isAssessmentMode()) {
      return withTransaction(async (tx) => {
        await tx.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`chat-thread-create:${participantId}:${chatbotId}`}))`
        )
        const existing = await tx.chatThread.findFirst({
          where: { participantId, chatbotId },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        })
        if (existing) {
          return {
            thread: ThreadService.mapThreadToResponse(existing),
            created: false,
          }
        }
        const thread = await tx.chatThread.create({ data })
        return {
          thread: ThreadService.mapThreadToResponse(thread),
          created: true,
        }
      })
    }

    const thread = await prisma.chatThread.create({ data })

    return { thread: ThreadService.mapThreadToResponse(thread), created: true }
  }

  /**
   * Finds the participant-owned thread for a failed assistant attempt so a
   * retry without a thread ID can reclaim the original lifecycle key.
   */
  static async findFailedTurnThreadId(
    participantId: string,
    chatbotId: string,
    assistantMessageId: string
  ): Promise<string | null> {
    const message = await prisma.chatMessage.findFirst({
      where: {
        id: assistantMessageId,
        role: 'assistant',
        lifecycleStatus: 'FAILED',
        thread: { participantId, chatbotId },
      },
      select: { threadId: true },
    })

    return message?.threadId ?? null
  }

  /**
   * Retrieves all threads for a specific participant and chatbot ordered by most recently updated
   */
  static async getAllThreads(
    participantId: string,
    chatbotId: string
  ): Promise<Thread[]> {
    const threads = await prisma.chatThread.findMany({
      where: {
        participantId,
        chatbotId,
      },
      orderBy: { updatedAt: 'desc' },
      // Pull only the most recent message's mode so the sidebar can badge each
      // thread with the mode it was last used in (D6).
      include: {
        messages: {
          where: { lifecycleStatus: 'COMPLETED' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { chatMode: true },
        },
      },
    })

    return threads.map((thread) =>
      ThreadService.mapThreadToResponse(
        thread,
        thread.messages[0]?.chatMode ?? null
      )
    )
  }

  /**
   * Retrieves a specific thread by ID if it belongs to the participant and chatbot
   */
  static async getThreadById(
    threadId: string,
    participantId: string,
    chatbotId: string
  ): Promise<Thread | null> {
    const thread = await prisma.chatThread.findFirst({
      where: {
        id: threadId,
        participantId,
        chatbotId,
      },
    })

    if (!thread) return null
    return ThreadService.mapThreadToResponse(thread)
  }

  /**
   * Updates thread title if it belongs to the participant and chatbot
   */
  static async updateThreadTitle(
    threadId: string,
    participantId: string,
    chatbotId: string,
    title: string
  ): Promise<Thread | null> {
    // verify ownership
    const existingThread = await ThreadService.getThreadById(
      threadId,
      participantId,
      chatbotId
    )
    if (!existingThread) return null

    const thread = await prisma.chatThread.update({
      where: { id: threadId },
      data: { title },
    })

    return ThreadService.mapThreadToResponse(thread)
  }

  /**
   * Deletes a thread and all its associated messages if it belongs to the participant
   */
  static async deleteThread(
    threadId: string,
    participantId: string,
    chatbotId: string
  ): Promise<boolean> {
    // One ownership-scoped parent deletion lets the database cascade messages
    // atomically, so no retry can insert a new claim between child and parent
    // cleanup.
    const result = await prisma.chatThread.deleteMany({
      where: { id: threadId, participantId, chatbotId },
    })

    return result.count > 0
  } /**
   * Updates thread's updatedAt timestamp
   */
  static async updateThreadTimestamp(threadId: string): Promise<Thread> {
    const thread = await prisma.chatThread.update({
      where: { id: threadId },
      data: { updatedAt: new Date() },
    })

    return ThreadService.mapThreadToResponse(thread)
  }
}
