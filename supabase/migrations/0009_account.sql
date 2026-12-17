-- 0009: account lifecycle — creation, state, consent, deactivation and deletion.

/** The signed-in user, who must have an active account. Used by every writing function. */
create function private.require_user() returns uuid language plpgsql stable security definer set search_path = public, private as $$
declare uid uuid := auth.uid();
begin
  if uid is null then perform private.fail('not_signed_in'); end if;
  if not exists (select 1 from user_profiles where user_id = uid and status = 'active') then
    perform private.fail('account_inactive');
  end if;
  return uid;
end $$;

create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}');
  full_name text := nullif(trim(coalesce(meta ->> 'full_name', meta ->> 'name', '')), '');
  version text := nullif(meta ->> 'accepted_terms', '');
begin
  insert into user_profiles (user_id, first_name, last_name) values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'given_name'), ''), split_part(full_name, ' ', 1)), 30),
    left(coalesce(nullif(trim(meta ->> 'family_name'), ''), nullif(trim(substr(full_name, length(split_part(full_name, ' ', 1)) + 2)), '')), 30)
  );
  insert into user_private (user_id) values (new.id);
  insert into user_preferences (user_id) values (new.id);
  insert into notification_settings (user_id) values (new.id);
  if version is not null then
    insert into consents (user_id, document, version) values (new.id, 'terms', version), (new.id, 'privacy', version), (new.id, 'guidelines', version);
  end if;
  return new;
end $$;

create trigger tribeo_new_user after insert on auth.users for each row execute function private.handle_new_user();

create function public.get_my_state() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', p.status,
    'consented', (select count(distinct c.document) = 3 from consents c where c.user_id = p.user_id and c.document in ('terms', 'privacy', 'guidelines') and c.revoked_at is null),
    'onboarding_done', p.onboarding_completed_at is not null,
    'onboarding_step', p.onboarding_step,
    'first_name', p.first_name,
    'username', p.username
  )
  from user_profiles p where p.user_id = auth.uid();
$$;

create function public.accept_consents(p_version text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if coalesce(p_version, '') !~ '^[0-9]{4}-[0-9]{2}$' then perform private.fail('invalid', 'version'); end if;
  insert into consents (user_id, document, version) values (uid, 'terms', p_version), (uid, 'privacy', p_version), (uid, 'guidelines', p_version)
  on conflict do nothing;
end $$;

create function public.deactivate_account(p_reason text, p_note text default null) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if coalesce(p_reason, '') not in ('break', 'privacy', 'not_useful', 'safety', 'other') then perform private.fail('invalid', 'reason'); end if;
  update user_profiles set status = 'deactivated' where user_id = uid;
  insert into audit_logs (actor_id, action, entity, entity_id, data) values (uid, 'account.deactivate', 'user', uid::text, jsonb_build_object('reason', p_reason, 'note', left(p_note, 300)));
end $$;

/** Data is erased 30 days after the request; signing in and reactivating before then cancels it. */
create function public.request_account_deletion() returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update user_profiles set status = 'pending_deletion', deletion_requested_at = now() where user_id = uid;
  insert into audit_logs (actor_id, action, entity, entity_id) values (uid, 'account.delete_request', 'user', uid::text);
end $$;

create function public.reactivate_account() returns void language plpgsql security definer set search_path = public, private as $$
begin
  if auth.uid() is null then perform private.fail('not_signed_in'); end if;
  -- Only self-service states can be undone here; suspensions and bans cannot.
  update user_profiles set status = 'active', deletion_requested_at = null
  where user_id = auth.uid() and status in ('deactivated', 'pending_deletion');
  if not found then perform private.fail('account_inactive'); end if;
end $$;

create function private.purge_deleted_accounts() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from auth.users u using user_profiles p
  where p.user_id = u.id and p.status = 'pending_deletion' and p.deletion_requested_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on function
  public.get_my_state(), public.accept_consents(text), public.deactivate_account(text, text),
  public.request_account_deletion(), public.reactivate_account()
to authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('tribeo-purge-accounts', '17 3 * * *', 'select private.purge_deleted_accounts()');
  end if;
end $$;
