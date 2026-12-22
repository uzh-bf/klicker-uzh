-- CreateEnum
CREATE TYPE "GeneratedElementRejectionReason" AS ENUM ('INCORRECT', 'OFF_TOPIC', 'UNCLEAR', 'TOO_EASY', 'TOO_HARD', 'DUPLICATE', 'OTHER');

-- AlterTable
ALTER TABLE "GeneratedElementDraft" ADD COLUMN     "rejectionNote" TEXT,
ADD COLUMN     "rejectionReason" "GeneratedElementRejectionReason";
