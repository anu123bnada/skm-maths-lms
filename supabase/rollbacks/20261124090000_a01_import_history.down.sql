-- Rollback for 20261124090000_a01_import_history.sql. NOT part of the migration chain.
drop function if exists public.admin_import_students(jsonb, uuid);
drop table if exists public.import_batches;
