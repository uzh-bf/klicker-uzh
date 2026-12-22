-- CreateEnum
CREATE TYPE "ResponseExampleTestStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ResponseExampleAssessmentStatus" AS ENUM ('PENDING', 'SENDING', 'SUBMITTED', 'UNAVAILABLE', 'COMPLETE');

-- CreateEnum
CREATE TYPE "BaselineOperationStatus" AS ENUM ('CLAIMED', 'DISPATCHED', 'SETTLED', 'RELEASED', 'UNCERTAIN');

-- CreateTable
CREATE TABLE "ResponseExampleTest" (
    "id" UUID NOT NULL,
    "exampleId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "question" TEXT NOT NULL,
    "chatMode" TEXT NOT NULL,
    "idealAnswer" TEXT NOT NULL,
    "expectedEvidence" JSONB NOT NULL,
    "actualAnswer" TEXT,
    "actualEvidence" JSONB,
    "assessment" JSONB,
    "errorCode" TEXT,
    "status" "ResponseExampleTestStatus" NOT NULL DEFAULT 'QUEUED',
    "assessmentStatus" "ResponseExampleAssessmentStatus" NOT NULL DEFAULT 'PENDING',
    "configurationDigest" TEXT NOT NULL,
    "exampleUpdatedAt" TIMESTAMP(3) NOT NULL,
    "modelId" TEXT NOT NULL,
    "modelConfigurationDigest" TEXT NOT NULL,
    "deadline" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResponseExampleTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResponseExampleBaselineOperation" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "ownerSlotId" UUID,
    "chatbotId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "caseId" UUID NOT NULL,
    "status" "BaselineOperationStatus" NOT NULL DEFAULT 'CLAIMED',
    "monthStart" DATE NOT NULL,
    "inputRate" DECIMAL(18,6) NOT NULL,
    "outputRate" DECIMAL(18,6) NOT NULL,
    "creditsUsed" DECIMAL(18,6),
    "dispatchedAt" TIMESTAMP(3),
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResponseExampleBaselineOperation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ResponseExampleTest_exampleId_key" ON "ResponseExampleTest"("exampleId");

-- CreateIndex
CREATE UNIQUE INDEX "ResponseExampleBaselineOperation_ownerSlotId_key" ON "ResponseExampleBaselineOperation"("ownerSlotId");

-- CreateIndex
CREATE INDEX "BaselineOperation_owner_status_idx" ON "ResponseExampleBaselineOperation"("ownerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BaselineOperation_run_case_key" ON "ResponseExampleBaselineOperation"("runId", "caseId");

-- AddForeignKey
ALTER TABLE "ResponseExampleTest" ADD CONSTRAINT "ResponseExampleTest_exampleId_fkey" FOREIGN KEY ("exampleId") REFERENCES "ResponseExample"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResponseExampleTest" ADD CONSTRAINT "ResponseExampleTest_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResponseExampleBaselineOperation" ADD CONSTRAINT "ResponseExampleBaselineOperation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
