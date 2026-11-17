-- Storage buckets and object policies.
-- Path conventions:
--   public-media     <anything>                 public site images (teacher photo, gallery ...)
--   avatars          <user_id>/<file>           profile pictures
--   payment-slips    <user_id>/<file>           bank slips; student writes once, staff read
--   lesson-files     <lesson_id>/<file>         PDFs / worksheets; gated like lesson_resources

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-media', 'public-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('payment-slips', 'payment-slips', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('lesson-files', 'lesson-files', false, 52428800, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- public-media: anyone can read through the public URL; staff manage.
create policy "public-media staff write" on storage.objects
  for all to authenticated
  using (bucket_id = 'public-media' and (select private.is_staff()))
  with check (bucket_id = 'public-media' and (select private.is_staff()));

-- avatars: owner manages their own folder; staff can read.
create policy "avatars owner all" on storage.objects
  for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars staff read" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (select private.is_staff()));

-- payment-slips: student uploads and reads own; no update/delete for students.
create policy "payment-slips owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-slips' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "payment-slips owner read" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-slips' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "payment-slips staff all" on storage.objects
  for all to authenticated
  using (bucket_id = 'payment-slips' and (select private.is_staff()))
  with check (bucket_id = 'payment-slips' and (select private.is_staff()));

-- lesson-files: staff manage; students read when they can access the lesson.
create policy "lesson-files staff all" on storage.objects
  for all to authenticated
  using (bucket_id = 'lesson-files' and (select private.is_staff()))
  with check (bucket_id = 'lesson-files' and (select private.is_staff()));

create policy "lesson-files student read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lesson-files'
    and private.can_access_lesson(private.try_uuid((storage.foldername(name))[1]))
  );
