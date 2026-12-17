-- Retention: photo and voice files are removed 90 days after a Circle closes, unless saved to the Memory Book.
alter table circles add column if not exists closed_at timestamptz;

create or replace function stamp_circle_closed() returns trigger language plpgsql as $$
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then new.closed_at := now(); end if;
  return new;
end $$;
drop trigger if exists cs_circle_closed on circles;
create trigger cs_circle_closed before update on circles for each row execute function stamp_circle_closed();
-- Circles closed before this column existed start their 90 days now.
update circles set closed_at = now() where status = 'closed' and closed_at is null;

create or replace function expired_media(p_days integer default 90) returns table (bucket text, path text)
language sql stable security definer set search_path = public, storage, pg_temp as $$
  select o.bucket_id::text, o.name::text from storage.objects o
  join circles c on c.id::text = (storage.foldername(o.name))[1]
  where o.bucket_id in ('responses','voice') and c.status = 'closed' and c.closed_at < now() - make_interval(days => p_days)
    and not exists (select 1 from memory_items i where i.media_path = o.name)
$$;
revoke all on function expired_media(integer) from public, anon, authenticated;
