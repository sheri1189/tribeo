-- Release hardening: erasure covers uploaded files, fuller data export, rate limits. Idempotent.

-- A file can only be removed through the Storage API by someone who may also see it: owners may see their own selfie.
drop policy if exists cs_selfies_own_read on storage.objects;
create policy cs_selfies_own_read on storage.objects for select to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);

-- Every file the caller uploaded, so the app can remove them before deleting the account.
create or replace function my_files() returns table (bucket text, path text)
language sql stable security definer set search_path = public, storage, pg_temp as $$
  select o.bucket_id::text, o.name::text from storage.objects o
  where auth.uid() is not null and (
    (o.bucket_id in ('selfies','photos') and (storage.foldername(o.name))[1] = auth.uid()::text)
    or (o.bucket_id in ('responses','voice') and (storage.foldername(o.name))[2] = auth.uid()::text))
$$;

create or replace function export_my_data() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  return jsonb_build_object(
    'profile', (select to_jsonb(p) - 'interest_embedding' from profiles p where p.id = u),
    'responses', coalesce((select jsonb_agg(to_jsonb(r)) from responses r where r.user_id = u), '[]'),
    'messages', coalesce((select jsonb_agg(to_jsonb(m)) from circle_messages m where m.user_id = u), '[]'),
    'notes_sent', coalesce((select jsonb_agg(to_jsonb(n)) from appreciation_notes n where n.from_user = u), '[]'),
    'notes_received', coalesce((select jsonb_agg(to_jsonb(n)) from appreciation_notes n where n.to_user = u), '[]'),
    'circles', coalesce((select jsonb_agg(to_jsonb(c)) from circle_members c where c.user_id = u), '[]'),
    'trusted_contacts', coalesce((select jsonb_agg(to_jsonb(t)) from trusted_contacts t where t.user_id = u), '[]'),
    'memory_items', coalesce((select jsonb_agg(to_jsonb(i)) from memory_items i where i.user_id = u), '[]'),
    'memory_consents', coalesce((select jsonb_agg(to_jsonb(k)) from memory_consents k where k.user_id = u), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object('reason', r.reason, 'details', r.details, 'created_at', r.created_at)) from reports r where r.reporter = u), '[]'),
    'files', coalesce((select jsonb_agg(to_jsonb(f)) from my_files() f), '[]'),
    'exported_at', now());
end $$;

-- ---- rate limits (server side, so a modified client cannot skip them) -----------------------------------------------
create or replace function limit_messages() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.user_id is not null and new.kind <> 'system'
     and (select count(*) from circle_messages m where m.circle_id = new.circle_id and m.user_id = new.user_id and m.created_at > effective_now() - interval '1 minute') >= 30 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
drop trigger if exists cs_limit_messages on circle_messages;
create trigger cs_limit_messages before insert on circle_messages for each row execute function limit_messages();

-- Only reports a person files by hand are limited; automated holds always go through.
create or replace function limit_reports() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.reporter is not null and new.reporter = auth.uid()
     and (select count(*) from reports r where r.reporter = new.reporter and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
drop trigger if exists cs_limit_reports on reports;
create trigger cs_limit_reports before insert on reports for each row execute function limit_reports();

revoke all on function my_files(), export_my_data(), limit_messages(), limit_reports() from public, anon;
grant execute on function my_files(), export_my_data() to authenticated;
