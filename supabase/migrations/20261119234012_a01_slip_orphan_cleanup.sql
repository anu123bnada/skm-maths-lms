-- Agent 01: let a submission clean up its own refused slip upload.
--
-- The student payment action uploads the slip, then inserts the payment. When the database
-- refuses the payment (duplicate bank reference, duplicate file, a race with another slip),
-- the uploaded file used to stay behind in the private bucket (staging finding F4), because
-- students had no delete right on payment-slips.
--
-- New rule: a student may delete a file in their own payment-slips folder only while no
-- payment references it. A slip that backs a payment (pending, verified, rejected or
-- refunded) can never be deleted by the student, so evidence for staff is preserved.
-- The subquery runs under the student's RLS; a payment's slip_path is always inside its
-- own student's folder (payments insert guard), so the student sees every row that matters.

create policy "payment-slips owner delete unreferenced" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'payment-slips'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.payments p where p.slip_path = storage.objects.name)
  );
