-- CreateTable
CREATE TABLE "OAuthServerRecord" (
    "model" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "grantId" TEXT,
    "uid" TEXT,
    "userId" UUID,
    "expiresAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OAuthServerRecord_pkey" PRIMARY KEY ("model","id")
);

-- CreateIndex
CREATE INDEX "OAuthServerRecord_grantId_idx" ON "OAuthServerRecord"("grantId");

-- CreateIndex
CREATE INDEX "OAuthServerRecord_uid_idx" ON "OAuthServerRecord"("uid");

-- CreateIndex
CREATE INDEX "OAuthServerRecord_userId_idx" ON "OAuthServerRecord"("userId");

-- CreateIndex
CREATE INDEX "OAuthServerRecord_expiresAt_idx" ON "OAuthServerRecord"("expiresAt");

-- AddForeignKey
ALTER TABLE "OAuthServerRecord" ADD CONSTRAINT "OAuthServerRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

