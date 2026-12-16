-- SECURITY: signed-in users could execute internal functions (notify anyone, dissolve any Circle, post system messages),
-- because new functions are executable by default and only signed-out access had been revoked. From here on a function is
-- callable by the app only if it is granted by name. Keep scripts/security-allowlist.json in step (npm run audit:security).
do $$
declare
  allowed constant text[] := array[
    'add_memory_item', 'admin_apply_matching', 'admin_backfill', 'admin_get_candidates', 'admin_get_match_pool', 'admin_list_cafes',
    'admin_list_reports', 'admin_list_verifications', 'admin_open_circles', 'admin_reset_time', 'admin_resolve_report', 'admin_review_verification',
    'admin_run_matching', 'admin_set_time_multiplier', 'admin_set_user_status', 'begin_erasure', 'block_user', 'check_in',
    'circle_day', 'delete_account', 'delete_message', 'dev_promote_self', 'erasing_now', 'export_my_data',
    'get_circle_home', 'get_graduation', 'get_meetup', 'get_memory_book', 'get_my_appreciation_notes', 'get_my_blocks',
    'get_my_circles', 'get_my_host_duty', 'get_my_reports', 'get_pool_status', 'get_prompt_days', 'get_season',
    'get_time_state', 'get_today_prompt', 'get_verification_status', 'has_answered', 'host_prompt_options', 'host_set_prompt',
    'is_active_member', 'is_admin', 'is_blocked_between', 'is_circle_member', 'is_staff', 'leave_circle',
    'mark_notes_read', 'mark_notifications_read', 'media_readable', 'mock_purchase', 'my_entitlements', 'my_files',
    'pause_membership', 'photo_visible_to_me', 'post_message', 'pricing_for_me', 'record_consent', 'register_device_token',
    'remove_memory_item', 'report_content', 'respond_to_circle_invite', 'resume_membership', 'rsvp_meetup', 'save_onboarding_draft',
    'send_appreciation', 'set_date_of_birth', 'set_memory_consent', 'sos', 'start_extra_season', 'submit_onboarding',
    'submit_reflection', 'submit_response', 'submit_verification', 'tick_circle', 'tick_season', 'unblock_user',
    'video_access', 'vote_meetup', 'vote_permanent', 'vote_season'];
  r record;
begin
  for r in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    if r.proname = any (allowed) then execute format('grant execute on function %s to authenticated', r.sig); end if;
  end loop;
end $$;

alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- Block relationships are only answerable about yourself (server jobs have no auth.uid()).
do $$
declare src text := pg_get_functiondef('public.is_blocked_between(uuid,uuid)'::regprocedure);
begin
  if src not like '%auth.uid() is null%' then
    create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
    language sql stable security definer set search_path = public, pg_temp as $f$
      select (auth.uid() is null or auth.uid() in (a, b))
         and exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
    $f$;
  end if;
end $$;

-- Age and gender decide who you can be matched with: set once through the RPCs, never by a direct update.
create or replace function protect_identity_columns() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.date_of_birth := old.date_of_birth;
    new.gender := old.gender;
  end if;
  return new;
end $$;
drop trigger if exists cs_protect_identity on profiles;
create trigger cs_protect_identity before update on profiles for each row execute function protect_identity_columns();
