-- Catalog-only comparison for separately provisioned, synthetic databases.
-- Run the same query on schemas built by the old and candidate migration paths.
-- This supplements Prisma's contract verification; it is not a complete DDL diff.
WITH inventory AS (
  SELECT 'check' AS kind, c.relname AS relation, con.conname AS name,
    pg_get_constraintdef(con.oid) AS definition
  FROM pg_constraint con
  JOIN pg_class c ON c.oid = con.conrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE con.contype = 'c' AND n.nspname = 'public'
  UNION ALL
  SELECT 'partial_index', c.relname, idx.relname, pg_get_indexdef(i.indexrelid)
  FROM pg_index i
  JOIN pg_class c ON c.oid = i.indrelid
  JOIN pg_class idx ON idx.oid = i.indexrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE i.indpred IS NOT NULL AND n.nspname = 'public'
  UNION ALL
  SELECT 'trigger', c.relname, t.tgname, pg_get_triggerdef(t.oid)
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE NOT t.tgisinternal AND n.nspname = 'public'
  UNION ALL
  SELECT 'function', '', quote_ident(p.proname) || '(' || pg_get_function_identity_arguments(p.oid) || ')',
    pg_get_functiondef(p.oid)
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE p.prokind = 'f' AND n.nspname = 'public'
  UNION ALL
  SELECT CASE WHEN v.relkind = 'm' THEN 'materialized_view' ELSE 'view' END,
    '', v.relname, pg_get_viewdef(v.oid)
  FROM pg_class v
  JOIN pg_namespace n ON n.oid = v.relnamespace
  WHERE v.relkind IN ('v', 'm') AND n.nspname = 'public'
  UNION ALL
  SELECT 'enum', '', typ.typname,
    string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder)
  FROM pg_type typ
  JOIN pg_enum e ON e.enumtypid = typ.oid
  JOIN pg_namespace n ON n.oid = typ.typnamespace
  WHERE n.nspname = 'public'
  GROUP BY typ.typname
)
SELECT kind, relation, name, definition
FROM inventory
ORDER BY kind, relation, name, definition;
