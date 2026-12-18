create table public.user_consents_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  document text not null check (document in ('terms', 'privacy', 'guidelines', 'contacts', 'facebook', 'instagram')),
  version text not null,
  action text not null check (action in ('accepted', 'revoked')),
  created_at timestamptz not null default now()
);
create index on public.user_consents_log (user_id, created_at desc);

alter table public.user_consents_log enable row level security;
revoke all on public.user_consents_log from anon, authenticated;
grant all on public.user_consents_log to service_role;
grant select on public.user_consents_log to authenticated;
create policy own_rows on public.user_consents_log for select to authenticated using (user_id = auth.uid());

create function private.log_consent_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into user_consents_log (user_id, document, version, action)
    values (new.user_id, new.document, new.version, case when new.revoked_at is null then 'accepted' else 'revoked' end);
  elsif tg_op = 'UPDATE' and old.revoked_at is distinct from new.revoked_at and new.revoked_at is not null then
    insert into user_consents_log (user_id, document, version, action)
    values (new.user_id, new.document, new.version, 'revoked');
  end if;
  return new;
end $$;

create trigger consents_audit after insert or update on public.consents
  for each row execute function private.log_consent_change();

create index if not exists social_import_logs_user_created_idx on public.social_import_logs (user_id, created_at desc);
create index if not exists user_verifications_user_created_idx on public.user_verifications (user_id, created_at desc);
create index if not exists user_verifications_status_created_idx on public.user_verifications (status, created_at);
create index if not exists safety_reports_reporter_created_idx on public.safety_reports (reporter_id, created_at desc);
create index if not exists safety_reports_target_user_idx on public.safety_reports (target_user_id);
create index if not exists invitations_accepted_by_idx on public.invitations (accepted_by);
create index if not exists support_tickets_user_created_idx on public.support_tickets (user_id, created_at desc);
create index if not exists saved_activities_user_created_idx on public.saved_activities (user_id, created_at desc);
create index if not exists notification_delivery_logs_pending_idx on public.notification_delivery_logs (status, updated_at)
  where status in ('queued', 'failed');

alter table public.social_import_logs
  add constraint social_import_logs_source_check check (source in ('phone', 'facebook', 'instagram'));
alter table public.notification_preferences
  add constraint notification_preferences_category_check check (category in ('friend_requests', 'followers', 'messages', 'group_messages', 'tribes', 'events', 'referrals', 'table_talk', 'system'));
alter table public.events
  add constraint events_cost_currency_check check (cost_amount is null or cost_currency ~ '^[A-Z]{3}$');
alter table public.table_talks
  add constraint table_talks_expires_window_check check (expires_at > starts_at and expires_at <= ends_at);
alter table public.user_recommendations
  add constraint user_recommendations_score_check check (score >= 0);

create or replace function public.respond_friend_request(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); r friend_requests;
begin
  select * into r from friend_requests where id = p_id and recipient_id = uid and status = 'pending' for update;
  if r.id is null or private.is_blocked(uid, r.sender_id) then perform private.fail('not_found'); end if;
  perform private.pair_lock(uid, r.sender_id);
  if p_accept then
    perform private.befriend(uid, r.sender_id);
    perform private.notify(r.sender_id, 'friend_requests', 'friend_accepted', '{}', 'faccept:' || r.id);
  else
    update friend_requests set status = 'declined', responded_at = now() where id = r.id;
  end if;
end $$;

create or replace function public.leave_tribe(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); role text;
begin
  perform 1 from tribes where id = p_id and deleted_at is null for update;
  role := private.tribe_role(p_id, uid);
  if role is null then perform private.fail('not_found'); end if;
  if role = 'owner' then perform private.fail('owner_cannot_leave'); end if;
  perform private.tribe_leave(p_id, uid);
end $$;

create or replace function public.remove_tribe_member(p_id uuid, p_user uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform 1 from tribes where id = p_id and deleted_at is null for update;
  if not private.tribe_can(p_id, uid, 'remove_members') or private.role_rank(private.tribe_role(p_id, p_user)) >= private.role_rank(private.tribe_role(p_id, uid)) then
    perform private.fail('not_allowed');
  end if;
  perform private.tribe_leave(p_id, p_user);
end $$;

create or replace function public.set_tribe_role(p_id uuid, p_user uuid, p_role text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform 1 from tribes where id = p_id and deleted_at is null for update;
  if not private.tribe_can(p_id, uid, 'manage_roles') or p_user = uid then perform private.fail('not_allowed'); end if;
  if p_role not in ('owner', 'admin', 'moderator', 'member') then perform private.fail('invalid', 'role'); end if;
  if private.tribe_role(p_id, p_user) is null then perform private.fail('not_found'); end if;
  if p_role = 'owner' then
    update tribe_members set role = 'admin' where tribe_id = p_id and user_id = uid;
    update tribes set owner_id = p_user where id = p_id;
  end if;
  update tribe_members set role = p_role where tribe_id = p_id and user_id = p_user;
  update conversation_members set role = case when private.role_rank(p_role) >= 3 then 'admin' else 'member' end
    where user_id = p_user and conversation_id = (select id from conversations where tribe_id = p_id);
  perform private.notify(p_user, 'tribes', 'tribe_role', jsonb_build_object('tribe_id', p_id, 'role', p_role));
end $$;

