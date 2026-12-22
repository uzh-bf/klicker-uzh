-- AlterTable
ALTER TABLE "LiveQuiz" ADD COLUMN     "secretVoteLabel" TEXT;

-- AlterTable
ALTER TABLE "ParticipantInvitation" ADD COLUMN     "labels" TEXT[] DEFAULT ARRAY[]::TEXT[];
