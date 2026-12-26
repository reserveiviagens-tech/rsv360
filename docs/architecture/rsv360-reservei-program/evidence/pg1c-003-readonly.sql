\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
\pset fieldsep '|'

\echo '# PG1C-003 META'
SELECT 'meta' AS section,
       current_database() AS db,
       current_user AS usr,
       (SELECT COUNT(*)::int FROM pg_tables WHERE schemaname = 'public') AS public_tables_n;

\echo '# PG1C-003 PUBLIC_TABLES'
SELECT 'table' AS section, tablename AS name
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

\echo '# PG1C-003 COLUMNS'
SELECT 'column' AS section,
       c.table_name,
       c.column_name,
       c.data_type,
       c.udt_name,
       c.is_nullable,
       COALESCE(c.character_maximum_length::text, ''),
       COALESCE(c.numeric_precision::text, ''),
       COALESCE(c.numeric_scale::text, ''),
       COALESCE(c.column_default::text, '')
FROM information_schema.columns c
WHERE c.table_schema = 'public'
ORDER BY c.table_name, c.ordinal_position;

\echo '# PG1C-003 FK'
SELECT 'fk' AS section,
       cl.relname AS table_name,
       c.conname,
       pg_get_constraintdef(c.oid) AS def
FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace
JOIN pg_class cl ON cl.oid = c.conrelid
WHERE n.nspname = 'public' AND c.contype = 'f'
ORDER BY cl.relname, c.conname;

\echo '# PG1C-003 MIGRATION_TRACKING'
SELECT 'migration_table' AS section, schemaname || '.' || tablename AS qualified
FROM pg_tables
WHERE (schemaname = 'public' AND (tablename ILIKE '%migration%' OR tablename = 'knex_migrations_lock'))
   OR (schemaname = 'drizzle' AND tablename = '__drizzle_migrations')
ORDER BY 1, 2;

\echo '# PG1C-003 DRIZZLE_COUNT'
SELECT 'drizzle_count' AS section,
       CASE
         WHEN to_regclass('drizzle.__drizzle_migrations') IS NOT NULL
         THEN (SELECT COUNT(*)::int FROM drizzle.__drizzle_migrations)
         ELSE -1
       END AS n;