-- CreateEnum
CREATE TYPE "CourseLtiContextStatus" AS ENUM ('PENDING', 'ALLOWED');

-- CreateTable
CREATE TABLE "CourseLtiContext" (
    "id" UUID NOT NULL,
    "contextId" TEXT NOT NULL,
    "title" TEXT,
    "status" "CourseLtiContextStatus" NOT NULL DEFAULT 'PENDING',
    "autoApproved" BOOLEAN NOT NULL DEFAULT false,
    "firstSeenAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "courseId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseLtiContext_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CourseLtiContext_courseId_status_idx" ON "CourseLtiContext"("courseId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CourseLtiContext_courseId_contextId_key" ON "CourseLtiContext"("courseId", "contextId");

-- AddForeignKey
ALTER TABLE "CourseLtiContext" ADD CONSTRAINT "CourseLtiContext_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

