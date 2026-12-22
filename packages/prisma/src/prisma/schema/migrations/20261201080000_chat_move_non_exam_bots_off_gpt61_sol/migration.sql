-- Data-only migration: GPT-6.1 Sol is reserved for exam chatbots, so its
-- Azure deployment and quota stay free for the exam. Exam chatbots are those
-- of assessment-enabled courses, which only the exam chat serves (apiGuards).
-- Every other chatbot moves from "gpt-6.1-sol" to "gpt-6.2-sol" in its live
-- and stored (draft) policy, in its original position, and drops it where
-- "gpt-6.2-sol" is already allowed. A reasoning-effort entry moves with it
-- unless "gpt-6.2-sol" already has one; both models take low, medium, high.
-- Prisma cannot generate data updates, so this SQL is hand-written,
-- following 20261008120000_chat_drop_retired_model_ids. Historical
-- ChatMessage.modelId values keep the id that answered. Every statement
-- matches only rows that still name "gpt-6.1-sol", so a re-run changes
-- nothing.

UPDATE "Chatbot" AS c
SET "allowedModelIds" = CASE
  WHEN 'gpt-6.2-sol' = ANY(c."allowedModelIds")
    THEN array_remove(c."allowedModelIds", 'gpt-6.1-sol')
  ELSE array_replace(c."allowedModelIds", 'gpt-6.1-sol', 'gpt-6.2-sol')
END
FROM "Course" AS course
WHERE course."id" = c."courseId"
  AND course."isAssessmentEnabled" = false
  AND 'gpt-6.1-sol' = ANY(c."allowedModelIds");

UPDATE "Chatbot" AS c
SET "allowedReasoningEffortsByModel" = CASE
  WHEN c."allowedReasoningEffortsByModel" ? 'gpt-6.2-sol'
    THEN c."allowedReasoningEffortsByModel" - 'gpt-6.1-sol'
  ELSE (c."allowedReasoningEffortsByModel" - 'gpt-6.1-sol')
    || jsonb_build_object(
      'gpt-6.2-sol',
      c."allowedReasoningEffortsByModel" -> 'gpt-6.1-sol'
    )
END
FROM "Course" AS course
WHERE course."id" = c."courseId"
  AND course."isAssessmentEnabled" = false
  AND jsonb_typeof(c."allowedReasoningEffortsByModel") = 'object'
  AND c."allowedReasoningEffortsByModel" ? 'gpt-6.1-sol';

UPDATE "Chatbot" AS c
SET "draftConfig" = jsonb_set(
  c."draftConfig",
  '{allowedModelIds}',
  CASE
    WHEN c."draftConfig" -> 'allowedModelIds' ? 'gpt-6.2-sol'
      THEN (c."draftConfig" -> 'allowedModelIds') - 'gpt-6.1-sol'
    ELSE (
      SELECT jsonb_agg(
        CASE
          WHEN e = '"gpt-6.1-sol"'::jsonb THEN '"gpt-6.2-sol"'::jsonb
          ELSE e
        END
        ORDER BY ord
      )
      FROM jsonb_array_elements(c."draftConfig" -> 'allowedModelIds')
        WITH ORDINALITY AS t(e, ord)
    )
  END
)
FROM "Course" AS course
WHERE course."id" = c."courseId"
  AND course."isAssessmentEnabled" = false
  AND jsonb_typeof(c."draftConfig") = 'object'
  AND jsonb_typeof(c."draftConfig" -> 'allowedModelIds') = 'array'
  AND c."draftConfig" -> 'allowedModelIds' ? 'gpt-6.1-sol';

UPDATE "Chatbot" AS c
SET "draftConfig" = jsonb_set(
  c."draftConfig",
  '{allowedReasoningEffortsByModel}',
  CASE
    WHEN c."draftConfig" -> 'allowedReasoningEffortsByModel' ? 'gpt-6.2-sol'
      THEN (c."draftConfig" -> 'allowedReasoningEffortsByModel')
        - 'gpt-6.1-sol'
    ELSE ((c."draftConfig" -> 'allowedReasoningEffortsByModel')
        - 'gpt-6.1-sol')
      || jsonb_build_object(
        'gpt-6.2-sol',
        c."draftConfig" -> 'allowedReasoningEffortsByModel' -> 'gpt-6.1-sol'
      )
  END
)
FROM "Course" AS course
WHERE course."id" = c."courseId"
  AND course."isAssessmentEnabled" = false
  AND jsonb_typeof(c."draftConfig") = 'object'
  AND jsonb_typeof(c."draftConfig" -> 'allowedReasoningEffortsByModel')
    = 'object'
  AND c."draftConfig" -> 'allowedReasoningEffortsByModel' ? 'gpt-6.1-sol';
