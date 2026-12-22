-- AlterTable
ALTER TABLE "LiveQuiz" ADD COLUMN     "isSecretVote" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "SecretBallot" (
    "submissionId" UUID NOT NULL,
    "choice" INTEGER NOT NULL,
    "instanceId" INTEGER NOT NULL,
    "elementBlockExecution" INTEGER NOT NULL,

    CONSTRAINT "SecretBallot_pkey" PRIMARY KEY ("submissionId")
);

-- CreateTable
CREATE TABLE "SecretVoteParticipation" (
    "instanceId" INTEGER NOT NULL,
    "elementBlockExecution" INTEGER NOT NULL,
    "participantId" UUID NOT NULL,

    CONSTRAINT "SecretVoteParticipation_pkey" PRIMARY KEY ("instanceId","elementBlockExecution","participantId")
);

-- CreateTable
CREATE TABLE "SecretVoteRound" (
    "instanceId" INTEGER NOT NULL,
    "elementBlockExecution" INTEGER NOT NULL,
    "voters" INTEGER NOT NULL,
    "accepted" INTEGER NOT NULL,
    "counted" INTEGER NOT NULL,
    "late" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SecretVoteRound_pkey" PRIMARY KEY ("instanceId","elementBlockExecution")
);

-- CreateIndex
CREATE INDEX "SecretBallot_instanceId_elementBlockExecution_idx" ON "SecretBallot"("instanceId", "elementBlockExecution");

-- AddForeignKey
ALTER TABLE "SecretBallot" ADD CONSTRAINT "SecretBallot_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretVoteParticipation" ADD CONSTRAINT "SecretVoteParticipation_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretVoteParticipation" ADD CONSTRAINT "SecretVoteParticipation_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecretVoteRound" ADD CONSTRAINT "SecretVoteRound_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "ElementInstance"("id") ON DELETE CASCADE ON UPDATE CASCADE;
