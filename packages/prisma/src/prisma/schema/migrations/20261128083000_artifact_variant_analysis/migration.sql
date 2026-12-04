-- CreateTable
CREATE TABLE "ArtifactVariantAnalysis" (
    "instanceId" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArtifactVariantAnalysis_pkey" PRIMARY KEY ("instanceId")
);

-- AddForeignKey
ALTER TABLE "ArtifactVariantAnalysis" ADD CONSTRAINT "ArtifactVariantAnalysis_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
