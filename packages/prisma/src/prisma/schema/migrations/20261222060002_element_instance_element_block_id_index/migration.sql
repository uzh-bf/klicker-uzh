-- CreateIndex
-- Keep this migration to one statement so Prisma can run the concurrent build outside a transaction.
CREATE INDEX CONCURRENTLY "ElementInstance_elementBlockId_idx" ON "ElementInstance"("elementBlockId");
