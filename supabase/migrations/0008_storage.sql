-- 0008: private buckets. Files live under "<owner id>/...".

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']),
  ('selfies', 'selfies', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function private.owns_path(name text) returns boolean language sql stable as $$
  select (storage.foldername(name))[1] = auth.uid()::text;
$$;

create function private.path_owner(name text) returns uuid language sql immutable as $$
  select case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then ((storage.foldername(name))[1])::uuid end;
$$;

grant execute on function private.owns_path(text), private.path_owner(text) to authenticated;

create policy tribeo_upload on storage.objects for insert to authenticated
  with check (bucket_id in ('photos', 'selfies') and private.owns_path(name));
create policy tribeo_delete on storage.objects for delete to authenticated
  using (bucket_id in ('photos', 'selfies') and private.owns_path(name));
create policy tribeo_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and private.path_owner(name) is not null and private.can_view_profile(auth.uid(), private.path_owner(name)));
-- Verification selfies: the person who took them, and reviewers.
create policy tribeo_selfies_read on storage.objects for select to authenticated
  using (bucket_id = 'selfies' and (private.owns_path(name) or private.has_role(array['super_admin', 'admin', 'moderator'])));
