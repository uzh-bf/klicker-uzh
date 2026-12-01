-- CreateEnum
CREATE TYPE "KBVideoCutMode" AS ENUM ('CLIP', 'EDITED', 'AS_RECORDED');

-- CreateEnum
CREATE TYPE "KBVideoSourceStatus" AS ENUM ('SUBMITTED', 'REJECTED', 'PENDING_APPROVAL', 'AWAITING_ADMIN', 'APPROVED', 'REVOKED');

-- CreateEnum
CREATE TYPE "KBVideoApprovalRequestStatus" AS ENUM ('OPEN', 'APPROVED', 'ACTIVE', 'SUPERSEDED', 'REVOKED');

-- CreateEnum
CREATE TYPE "KBVideoApprovalDecisionKind" AS ENUM ('APPROVE', 'REVOKE', 'ADMIN_APPROVE', 'ADMIN_REVOKE');

-- CreateTable
CREATE TABLE "KBVideoSource" (
    "id" UUID NOT NULL,
    "kbId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "externalRef" TEXT,
    "sourceUrl" TEXT NOT NULL,
    "directoryUrl" TEXT NOT NULL,
    "kalturaCategoryId" TEXT,
    "cutMode" "KBVideoCutMode",
    "namePattern" TEXT,
    "captionLanguage" TEXT,
    "status" "KBVideoSourceStatus" NOT NULL DEFAULT 'SUBMITTED',
    "rejectionReason" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "activeRequestId" UUID,
    "validUntil" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KBVideoSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KBVideoApprovalRequest" (
    "id" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "periodLabel" TEXT NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "kalturaCategoryId" TEXT NOT NULL,
    "requestedById" UUID NOT NULL,
    "requestedByName" TEXT NOT NULL,
    "requestedByEmail" TEXT NOT NULL,
    "courseTitle" TEXT NOT NULL,
    "courseShortName" TEXT NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "status" "KBVideoApprovalRequestStatus" NOT NULL DEFAULT 'OPEN',
    "grantExpiresAt" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KBVideoApprovalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KBVideoApprovalRecipient" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "roles" TEXT[],
    "tokenSha256" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KBVideoApprovalRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KBVideoApprovalDecision" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "recipientId" UUID,
    "kind" "KBVideoApprovalDecisionKind" NOT NULL,
    "userId" UUID NOT NULL,
    "userEmail" TEXT NOT NULL,
    "eduIdSubject" TEXT,
    "identityMatched" BOOLEAN NOT NULL,
    "consentVersion" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KBVideoApprovalDecision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KBVideoSource_activeRequestId_key" ON "KBVideoSource"("activeRequestId");

-- CreateIndex
CREATE INDEX "KBVideoSource_kbId_idx" ON "KBVideoSource"("kbId");

-- CreateIndex
CREATE INDEX "KBVideoSource_status_idx" ON "KBVideoSource"("status");

-- CreateIndex
CREATE INDEX "KBVideoApprovalRequest_sourceId_status_idx" ON "KBVideoApprovalRequest"("sourceId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "KBVideoApprovalRecipient_tokenSha256_key" ON "KBVideoApprovalRecipient"("tokenSha256");

-- CreateIndex
CREATE INDEX "KBVideoApprovalRecipient_requestId_idx" ON "KBVideoApprovalRecipient"("requestId");

-- CreateIndex
CREATE INDEX "KBVideoApprovalDecision_requestId_idx" ON "KBVideoApprovalDecision"("requestId");

-- AddForeignKey
ALTER TABLE "KBVideoSource" ADD CONSTRAINT "KBVideoSource_kbId_fkey" FOREIGN KEY ("kbId") REFERENCES "KB"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KBVideoApprovalRequest" ADD CONSTRAINT "KBVideoApprovalRequest_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "KBVideoSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KBVideoApprovalRecipient" ADD CONSTRAINT "KBVideoApprovalRecipient_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "KBVideoApprovalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KBVideoApprovalDecision" ADD CONSTRAINT "KBVideoApprovalDecision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "KBVideoApprovalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KBVideoApprovalDecision" ADD CONSTRAINT "KBVideoApprovalDecision_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "KBVideoApprovalRecipient"("id") ON DELETE SET NULL ON UPDATE CASCADE;
