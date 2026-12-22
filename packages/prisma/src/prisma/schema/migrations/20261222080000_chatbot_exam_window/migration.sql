-- AlterTable
ALTER TABLE "Chatbot" ADD COLUMN     "examClosesAt" TIMESTAMP(3),
ADD COLUMN     "examDurationMinutes" INTEGER,
ADD COLUMN     "examOpensAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ParticipantInvitation" ADD COLUMN     "extraTimeMinutes" INTEGER;

-- CreateTable
CREATE TABLE "ChatbotExamScheduleChange" (
    "id" UUID NOT NULL,
    "chatbotId" UUID NOT NULL,
    "userId" UUID,
    "previous" JSONB NOT NULL,
    "next" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatbotExamScheduleChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChatbotExamScheduleChange_chatbotId_createdAt_idx" ON "ChatbotExamScheduleChange"("chatbotId", "createdAt");

-- AddForeignKey
ALTER TABLE "ChatbotExamScheduleChange" ADD CONSTRAINT "ChatbotExamScheduleChange_chatbotId_fkey" FOREIGN KEY ("chatbotId") REFERENCES "Chatbot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatbotExamScheduleChange" ADD CONSTRAINT "ChatbotExamScheduleChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

