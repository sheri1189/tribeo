-- Selfies stay unreadable to their owner except for a few minutes while the owner is deleting the account.
create table if not exists erasure_requests (user_id uuid primary key references profiles on delete cascade, at timestamptz not null default now());
alter table erasure_requests enable row level security;
revoke all on erasure_requests from anon, authenticated;

create or replace function begin_erasure() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  insert into erasure_requests (user_id) values (u) on conflict (user_id) do update set at = now();
end $$;

create or replace function erasing_now() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from erasure_requests where user_id = auth.uid() and at > now() - interval '5 minutes')
$$;

drop policy if exists cs_selfies_own_read on storage.objects;
create policy cs_selfies_own_read on storage.objects for select to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text and public.erasing_now());

revoke all on function begin_erasure(), erasing_now() from public, anon;
grant execute on function begin_erasure(), erasing_now() to authenticated;
