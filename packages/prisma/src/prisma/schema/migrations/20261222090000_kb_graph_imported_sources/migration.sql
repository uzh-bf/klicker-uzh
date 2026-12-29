-- AlterTable
ALTER TABLE "KB" ADD COLUMN     "graphIncludesImportedContent" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "KBGraphBuildSource" ADD COLUMN     "isImported" BOOLEAN NOT NULL DEFAULT false;

