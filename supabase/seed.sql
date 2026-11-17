-- Reference data for local development. Safe to re-run.
-- Contains NO real teacher details: everything marked PLACEHOLDER must be replaced.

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

insert into public.site_settings (key, value, is_public) values
  ('teacher.name', '{"en": "Supun Karunarathne", "si": "සුපුන් කරුණාරත්න"}', true),
  ('teacher.bio', '{"en": "PLACEHOLDER - teacher biography", "si": "PLACEHOLDER"}', true),
  ('contact.phone', '"PLACEHOLDER"', true),
  ('contact.whatsapp', '"PLACEHOLDER"', true),
  ('contact.email', '"PLACEHOLDER"', true),
  ('social.youtube', '"PLACEHOLDER"', true),
  ('social.facebook', '"PLACEHOLDER"', true),
  ('payments.bank_details', '{"bank": "PLACEHOLDER", "branch": "PLACEHOLDER", "account_name": "PLACEHOLDER", "account_no": "PLACEHOLDER"}', false)
on conflict (key) do nothing;
