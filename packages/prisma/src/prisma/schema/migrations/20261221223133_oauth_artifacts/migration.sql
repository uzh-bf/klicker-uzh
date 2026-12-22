-- CreateTable
CREATE TABLE "OAuthArtifact" (
    "id" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "uid" TEXT,
    "grantId" TEXT,
    "userId" UUID,
    "consumedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OAuthArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OAuthArtifact_model_uid_idx" ON "OAuthArtifact"("model", "uid");

-- CreateIndex
CREATE INDEX "OAuthArtifact_grantId_idx" ON "OAuthArtifact"("grantId");

-- CreateIndex
CREATE INDEX "OAuthArtifact_userId_idx" ON "OAuthArtifact"("userId");

-- CreateIndex
CREATE INDEX "OAuthArtifact_expiresAt_idx" ON "OAuthArtifact"("expiresAt");

-- AddForeignKey
ALTER TABLE "OAuthArtifact" ADD CONSTRAINT "OAuthArtifact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
