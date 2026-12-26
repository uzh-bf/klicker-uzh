-- AlterEnum
ALTER TYPE "ElementType" ADD VALUE 'ARTIFACT_ASSIGNMENT';

-- AlterEnum
ALTER TYPE "ResponseCorrectness" ADD VALUE 'UNGRADED';

-- CreateTable
CREATE TABLE "ArtifactAssignmentRevision" (
    "id" UUID NOT NULL,
    "instanceId" INTEGER NOT NULL,
    "participantId" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "starterId" UUID NOT NULL,
    "digest" TEXT NOT NULL,
    "model" JSONB NOT NULL,
    "prompts" TEXT[],

    CONSTRAINT "ArtifactAssignmentRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArtifactAssignmentTurn" (
    "id" UUID NOT NULL,
    "instanceId" INTEGER NOT NULL,
    "participantId" UUID NOT NULL,
    "baseRevision" UUID NOT NULL,
    "prompts" TEXT[],
    "discount" TEXT,

    CONSTRAINT "ArtifactAssignmentTurn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ArtifactAssignmentRevision_instanceId_participantId_sequenc_key" ON "ArtifactAssignmentRevision"("instanceId", "participantId", "sequence");

-- CreateIndex
CREATE INDEX "ArtifactAssignmentTurn_instanceId_participantId_idx" ON "ArtifactAssignmentTurn"("instanceId", "participantId");

-- AddForeignKey
ALTER TABLE "ArtifactAssignmentRevision" ADD CONSTRAINT "ArtifactAssignmentRevision_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtifactAssignmentRevision" ADD CONSTRAINT "ArtifactAssignmentRevision_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtifactAssignmentTurn" ADD CONSTRAINT "ArtifactAssignmentTurn_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtifactAssignmentTurn" ADD CONSTRAINT "ArtifactAssignmentTurn_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
