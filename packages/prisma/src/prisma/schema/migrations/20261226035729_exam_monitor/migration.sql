-- AlterTable
ALTER TABLE "ParticipantInvitation" ADD COLUMN     "isTestAccount" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "ChatThread_chatbotId_participantId_idx" ON "ChatThread"("chatbotId", "participantId");
