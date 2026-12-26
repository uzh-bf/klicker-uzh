-- CreateIndex
-- Keep this migration to one statement so Prisma can run the concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "ElementInstance_elementStackId_idx" ON "ElementInstance"("elementStackId");
