-- AlterTable
ALTER TABLE "ArtifactAssignmentTurn" ADD COLUMN     "acceptedId" UUID,
ADD COLUMN     "beforeHash" TEXT,
ADD COLUMN     "dismissed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "proposalHash" TEXT,
ADD COLUMN     "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "starterId" UUID;

-- CreateTable
CREATE TABLE "ArtifactHistoryState" (
    "instanceId" INTEGER NOT NULL,
    "participantId" UUID NOT NULL,
    "digest" TEXT NOT NULL,
    "source" BYTEA NOT NULL,
    "thumbnail" BYTEA,

    CONSTRAINT "ArtifactHistoryState_pkey" PRIMARY KEY ("instanceId","participantId","digest")
);

-- AddForeignKey
ALTER TABLE "ArtifactHistoryState" ADD CONSTRAINT "ArtifactHistoryState_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtifactHistoryState" ADD CONSTRAINT "ArtifactHistoryState_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
