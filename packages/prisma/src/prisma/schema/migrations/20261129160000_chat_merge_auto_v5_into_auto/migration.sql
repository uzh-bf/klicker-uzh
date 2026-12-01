-- Data-only migration: Klicker keeps a single Auto. The global "auto" registry
-- entry now routes through LiteLLM auto-router-v5, so the separate "auto-v5"
-- entry is retired. Prisma cannot generate data updates, so this SQL is
-- hand-written, following 20261008120000_chat_drop_retired_model_ids.
-- "auto-v5" becomes "auto" in live and stored (draft) chatbot policies, in
-- its original position, and is dropped where "auto" is already allowed.
-- Auto takes no reasoning effort, so an "auto-v5" effort entry is dropped.
-- Historical ChatMessage.modelId values keep the id that answered. Every
-- statement matches only rows that still name "auto-v5", so a re-run changes
-- nothing. Lecturers can still save "auto-v5" while the registry lists it, so
-- the follow-up that removes the registry entry re-applies these statements
-- as a fresh migration.

UPDATE "Chatbot"
SET "allowedModelIds" = CASE
  WHEN 'auto' = ANY("allowedModelIds")
    THEN array_remove("allowedModelIds", 'auto-v5')
  ELSE array_replace("allowedModelIds", 'auto-v5', 'auto')
END
WHERE 'auto-v5' = ANY("allowedModelIds");

UPDATE "Chatbot"
SET "allowedReasoningEffortsByModel" =
  "allowedReasoningEffortsByModel" - 'auto-v5'
WHERE jsonb_typeof("allowedReasoningEffortsByModel") = 'object'
  AND "allowedReasoningEffortsByModel" ? 'auto-v5';

UPDATE "Chatbot"
SET "draftConfig" = jsonb_set(
  "draftConfig",
  '{allowedModelIds}',
  CASE
    WHEN "draftConfig" -> 'allowedModelIds' ? 'auto'
      THEN ("draftConfig" -> 'allowedModelIds') - 'auto-v5'
    ELSE (
      SELECT jsonb_agg(
        CASE WHEN e = '"auto-v5"'::jsonb THEN '"auto"'::jsonb ELSE e END
        ORDER BY ord
      )
      FROM jsonb_array_elements("draftConfig" -> 'allowedModelIds')
        WITH ORDINALITY AS t(e, ord)
    )
  END
)
WHERE jsonb_typeof("draftConfig") = 'object'
  AND jsonb_typeof("draftConfig" -> 'allowedModelIds') = 'array'
  AND "draftConfig" -> 'allowedModelIds' ? 'auto-v5';

UPDATE "Chatbot"
SET "draftConfig" = jsonb_set(
  "draftConfig",
  '{allowedReasoningEffortsByModel}',
  ("draftConfig" -> 'allowedReasoningEffortsByModel') - 'auto-v5'
)
WHERE jsonb_typeof("draftConfig") = 'object'
  AND jsonb_typeof("draftConfig" -> 'allowedReasoningEffortsByModel') = 'object'
  AND "draftConfig" -> 'allowedReasoningEffortsByModel' ? 'auto-v5';
