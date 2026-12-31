-- CreateTable
CREATE TABLE "CourseProfile" (
    "courseId" UUID NOT NULL,
    "draft" JSONB,
    "published" JSONB,
    "publishedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourseProfile_pkey" PRIMARY KEY ("courseId")
);

-- AddForeignKey
ALTER TABLE "CourseProfile" ADD CONSTRAINT "CourseProfile_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;
