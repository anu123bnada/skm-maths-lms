-- Reference data for the PRODUCTION project. Safe to re-run.
--
-- Unlike seed.sql (local development), this inserts NO site_settings: seed.sql creates public
-- rows whose value is the word PLACEHOLDER, and on a live site those would be shown to the
-- public until replaced. In production every setting is entered by the teacher in
-- Admin -> Settings; until then the website shows its honest empty states.
--
-- Run it once in the Supabase SQL Editor (or `supabase db query --remote -f`), after all
-- migrations are applied. Staging was seeded with exactly these two statements.

insert into public.grades (level, name_en, name_si) values
  (6, 'Grade 6', '6 ශ්‍රේණිය'),
  (7, 'Grade 7', '7 ශ්‍රේණිය'),
  (8, 'Grade 8', '8 ශ්‍රේණිය'),
  (9, 'Grade 9', '9 ශ්‍රේණිය'),
  (10, 'Grade 10', '10 ශ්‍රේණිය'),
  (11, 'Grade 11', '11 ශ්‍රේණිය')
on conflict (level) do nothing;

insert into public.academic_years (label, starts_on, ends_on, is_current) values
  ('2027', date '2027-01-01', date '2027-12-31', true)
on conflict (label) do nothing;
