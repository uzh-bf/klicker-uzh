-- IRT_V1 randomized routing switch (Catalyst routing SEQUENTIAL_ROOTS_V8).
-- On keeps the engine's seeded choices (the previous behaviour, so existing
-- configurations and publications are unchanged). Off makes routing
-- independent of the attempt: the same answers give the same questions.
-- Publications freeze the value in their evidence snapshot. IRT v2 keeps its
-- versioned randomized selection policy, so the switch stays on there.

-- AlterTable
ALTER TABLE "PracticeQuizAdaptiveConfig" ADD COLUMN     "randomizedRouting" BOOLEAN NOT NULL DEFAULT true;

-- AddCheckConstraint
ALTER TABLE "PracticeQuizAdaptiveConfig" ADD CONSTRAINT pqac_randomized_routing_irt_v1_check CHECK (("randomizedRouting" OR ("measurementVersion" = 'IRT_V1'::"AdaptiveMeasurementVersion")));
