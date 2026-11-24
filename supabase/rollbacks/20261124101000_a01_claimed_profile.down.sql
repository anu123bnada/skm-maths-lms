-- Rollback for 20261124101000_a01_claimed_profile.sql. NOT part of the migration chain.
drop function if exists public.complete_claimed_profile(text, text, text, text, text, boolean, boolean);
