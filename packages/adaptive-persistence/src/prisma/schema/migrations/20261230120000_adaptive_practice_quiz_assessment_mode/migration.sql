-- Adaptive practice quizzes in an assessment course may now run in assessment
-- mode (one attempt per student, results by name for course admins). They still
-- award no points and take no part in gamification.

-- AlterCheckConstraint
ALTER TABLE "PracticeQuiz" DROP CONSTRAINT practice_quiz_adaptive_no_gamification_check;
ALTER TABLE "PracticeQuiz" ADD CONSTRAINT practice_quiz_adaptive_no_gamification_check CHECK (
  mode <> 'ADAPTIVE' OR ("pointsMultiplier" = 0 AND "isGamificationEnabled" = false)
);
