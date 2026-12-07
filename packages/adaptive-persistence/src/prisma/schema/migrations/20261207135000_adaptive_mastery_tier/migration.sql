-- Lecturers choose which tier the student mastery note describes: each level
-- (B2.1) or its abstract level (B2). Presentation only. Existing
-- configurations keep the per-level note; publications freeze the choice in
-- their evidence snapshot.

-- CreateEnum
CREATE TYPE "AdaptiveMasteryTier" AS ENUM ('LEVEL', 'ABSTRACT_LEVEL');

-- AlterTable
ALTER TABLE "PracticeQuizAdaptiveConfig" ADD COLUMN     "masteryTier" "AdaptiveMasteryTier" NOT NULL DEFAULT 'LEVEL';
