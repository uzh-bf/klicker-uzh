-- Abstract levels: an optional tier above competence tree levels (B1 for
-- B1.1–B1.3). Presentation and mastery only, never part of the tree
-- structure, scales or fingerprints. Publications freeze the grouping in
-- their evidence snapshot. Existing levels have none.

-- AlterTable
ALTER TABLE "CompetenceTreeLevel" ADD COLUMN     "groupLabel" TEXT;

-- AddCheckConstraint
ALTER TABLE "CompetenceTreeLevel" ADD CONSTRAINT ctl_group_label_check CHECK ((("groupLabel" IS NULL) OR ((length(btrim("groupLabel")) >= 1) AND (length("groupLabel") <= 100))));
