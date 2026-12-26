-- CreateTable
CREATE TABLE "CourseArtifact" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "artifactId" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "deploymentId" UUID NOT NULL,
    "isHandInEnabled" BOOLEAN NOT NULL DEFAULT false,
    "handInDeadline" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "courseId" UUID NOT NULL,
    "addedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseArtifactWork" (
    "id" UUID NOT NULL,
    "artifactId" UUID NOT NULL,
    "handedInAt" TIMESTAMP(3),
    "handedInRevisionId" UUID,
    "handedInVersion" INTEGER,
    "handedInDigest" TEXT,
    "handedInHtml" TEXT,
    "points" DOUBLE PRECISION,
    "feedback" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "courseArtifactId" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseArtifactWork_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseArtifactReply" (
    "id" UUID NOT NULL,
    "creditsUsed" DECIMAL(18,6),
    "finishedAt" TIMESTAMP(3),
    "courseArtifactId" UUID NOT NULL,
    "chatbotId" UUID NOT NULL,
    "participantId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseArtifactReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourseArtifact_courseId_idx" ON "CourseArtifact"("courseId");

-- An artifact is in a course only once, unless it was withdrawn.
CREATE UNIQUE INDEX "CourseArtifact_active_artifact_key" ON "CourseArtifact"("courseId", "artifactId") WHERE "withdrawnAt" IS NULL;

-- CreateIndex
CREATE INDEX "CourseArtifactWork_participantId_idx" ON "CourseArtifactWork"("participantId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseArtifactWork_courseArtifactId_participantId_key" ON "CourseArtifactWork"("courseArtifactId", "participantId");

-- AddForeignKey
ALTER TABLE "CourseArtifact" ADD CONSTRAINT "CourseArtifact_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseArtifact" ADD CONSTRAINT "CourseArtifact_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseArtifactWork" ADD CONSTRAINT "CourseArtifactWork_courseArtifactId_fkey" FOREIGN KEY ("courseArtifactId") REFERENCES "CourseArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseArtifactWork" ADD CONSTRAINT "CourseArtifactWork_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "CourseArtifactReply_participantId_createdAt_idx" ON "CourseArtifactReply"("participantId", "createdAt");

-- AddForeignKey
ALTER TABLE "CourseArtifactReply" ADD CONSTRAINT "CourseArtifactReply_courseArtifactId_fkey" FOREIGN KEY ("courseArtifactId") REFERENCES "CourseArtifact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseArtifactReply" ADD CONSTRAINT "CourseArtifactReply_chatbotId_fkey" FOREIGN KEY ("chatbotId") REFERENCES "Chatbot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseArtifactReply" ADD CONSTRAINT "CourseArtifactReply_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
