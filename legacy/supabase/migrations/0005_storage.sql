-- 0005: private media buckets + policies. Signed URLs only (no public buckets).
-- Path conventions:
--   selfies   {user_id}/{uuid}.jpg                 (owner can upload; ONLY staff can read)
--   photos    {user_id}/{uuid}.jpg                 (real profile photo; circle-mates can read after the reveal day)
--   responses {circle_id}/{user_id}/{uuid}.ext     (photo/video answers; hidden until the reader has answered)
--   voice     {circle_id}/{user_id}/{uuid}.m4a     (voice answers & thread voice notes; same rule as responses)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('selfies',   'selfies',   false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('photos',    'photos',    false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('responses', 'responses', false, 31457280, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']),
  ('voice',     'voice',     false, 10485760, array['audio/mp4','audio/m4a','audio/x-m4a','audio/mpeg','audio/aac','audio/webm','audio/wav','audio/3gpp','audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'cs\_%' loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

-- selfies: owner uploads/replaces/deletes; staff (admin/moderator) read. Nobody else — not even the owner — reads.
create policy cs_selfies_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_selfies_update on storage.objects for update to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_selfies_delete on storage.objects for delete to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_selfies_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'selfies' and public.is_staff());

-- photos: owner manages; circle-mates read only once the circle reached the photo-reveal day.
create policy cs_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.photo_visible_to_me(((storage.foldername(name))[1])::uuid));

-- responses + voice: write into your own circle/user folder; read = own, or "answered + approved" via media_readable().
create policy cs_media_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('responses','voice')
              and (storage.foldername(name))[2] = auth.uid()::text
              and public.is_active_member(((storage.foldername(name))[1])::uuid));
create policy cs_media_delete on storage.objects for delete to authenticated
  using (bucket_id in ('responses','voice') and (storage.foldername(name))[2] = auth.uid()::text);
create policy cs_media_read on storage.objects for select to authenticated
  using (bucket_id in ('responses','voice')
         and ((storage.foldername(name))[2] = auth.uid()::text or public.media_readable(name)));
