-- CreateTable
CREATE TABLE "ArtifactFundedCall" (
    "requestId" UUID NOT NULL,
    "instanceId" INTEGER NOT NULL,
    "participantId" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "rates" DOUBLE PRECISION[],
    "generation" TEXT,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArtifactFundedCall_pkey" PRIMARY KEY ("requestId")
);

-- CreateIndex
CREATE INDEX "ArtifactFundedCall_courseId_idx" ON "ArtifactFundedCall"("courseId");

-- AddForeignKey
ALTER TABLE "ArtifactFundedCall" ADD CONSTRAINT "ArtifactFundedCall_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
