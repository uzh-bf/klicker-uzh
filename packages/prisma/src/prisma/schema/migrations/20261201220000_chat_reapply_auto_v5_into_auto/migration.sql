-- Data-only migration: re-applies 20261129160000_chat_merge_auto_v5_into_auto
-- now that the "auto-v5" registry entry is removed. Between that migration and
-- the registry change, lecturers could still save "auto-v5" into a chatbot
-- policy; these statements fold any such value into "auto" the same way.
-- Every statement matches only rows that still name "auto-v5", so on a
-- database with none it changes nothing.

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
