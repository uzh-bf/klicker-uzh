-- CreateEnum
CREATE TYPE "ChatConversationResetMode" AS ENUM ('LAST_QUESTIONS', 'START_OVER');

-- CreateTable
CREATE TABLE "ChatConversationReset" (
    "id" UUID NOT NULL,
    "chatbotId" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "userId" UUID,
    "threadId" UUID NOT NULL,
    "mode" "ChatConversationResetMode" NOT NULL,
    "removedQuestions" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "extraMinutes" INTEGER NOT NULL DEFAULT 0,
    "startedAtBefore" TIMESTAMP(3),
    "startedAtAfter" TIMESTAMP(3),
    "removedMessages" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatConversationReset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChatConversationReset_chatbotId_participantId_createdAt_idx" ON "ChatConversationReset"("chatbotId", "participantId", "createdAt");

-- CreateIndex
CREATE INDEX "ChatConversationReset_participantId_idx" ON "ChatConversationReset"("participantId");

-- AddForeignKey
ALTER TABLE "ChatConversationReset" ADD CONSTRAINT "ChatConversationReset_chatbotId_fkey" FOREIGN KEY ("chatbotId") REFERENCES "Chatbot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatConversationReset" ADD CONSTRAINT "ChatConversationReset_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatConversationReset" ADD CONSTRAINT "ChatConversationReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
