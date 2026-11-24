-- Rollback for 20261124091000_a01_session_security.sql. NOT part of the migration chain.
drop function if exists public.revoke_user_sessions(uuid);
drop table if exists public.security_events;
