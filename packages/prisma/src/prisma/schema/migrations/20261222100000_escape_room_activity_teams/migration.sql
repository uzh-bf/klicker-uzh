-- CreateEnum
CREATE TYPE "EscapeTeamSource" AS ENUM ('COURSE_GROUPS', 'ACTIVITY_TEAMS');

-- AlterTable
ALTER TABLE "EscapeRoomAttempt" ADD COLUMN     "activityTeamId" UUID;

-- AlterTable
ALTER TABLE "EscapeRoomConfig" ADD COLUMN     "retainedStageCounts" JSONB;

-- AlterTable
ALTER TABLE "GroupActivity" ADD COLUMN     "escapeJoinPin" TEXT,
ADD COLUMN     "escapeTeamSource" "EscapeTeamSource" NOT NULL DEFAULT 'COURSE_GROUPS';

-- CreateTable
CREATE TABLE "ActivityTeam" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "groupActivityId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityTeam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityTeamMember" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityTeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ActivityTeam_groupActivityId_code_key" ON "ActivityTeam"("groupActivityId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "ActivityTeam_groupActivityId_name_key" ON "ActivityTeam"("groupActivityId", "name");

-- CreateIndex
CREATE INDEX "ActivityTeamMember_teamId_idx" ON "ActivityTeamMember"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "EscapeRoomAttempt_activityTeamId_groupActivityId_key" ON "EscapeRoomAttempt"("activityTeamId", "groupActivityId");

-- AddForeignKey
ALTER TABLE "EscapeRoomAttempt" ADD CONSTRAINT "EscapeRoomAttempt_activityTeamId_fkey" FOREIGN KEY ("activityTeamId") REFERENCES "ActivityTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityTeam" ADD CONSTRAINT "ActivityTeam_groupActivityId_fkey" FOREIGN KEY ("groupActivityId") REFERENCES "GroupActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityTeamMember" ADD CONSTRAINT "ActivityTeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "ActivityTeam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Prisma cannot express check constraints: an attempt belongs to exactly one
-- participant, course group or activity team.
ALTER TABLE "EscapeRoomAttempt" ADD CONSTRAINT "EscapeRoomAttempt_exactly_one_owner_check" CHECK (num_nonnulls("participantId", "groupId", "activityTeamId") = 1);
