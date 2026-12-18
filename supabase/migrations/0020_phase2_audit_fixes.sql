alter table public.user_locations
  add constraint user_locations_approx_lat_check check (approx_latitude between -90 and 90),
  add constraint user_locations_approx_lng_check check (approx_longitude between -180 and 180);

alter table public.user_photos
  add constraint user_photos_thumb_path_check check (char_length(thumb_path) > 0);

alter table public.message_attachments
  add constraint message_attachments_duration_check check (duration_seconds is null or duration_seconds >= 0);

create index if not exists user_profiles_pending_deletion_idx on public.user_profiles (deletion_requested_at)
  where status = 'pending_deletion';
create index if not exists user_locations_country_code_idx on public.user_locations (country_code);
create index if not exists user_verifications_reviewed_by_idx on public.user_verifications (reviewed_by);
create index if not exists recommendation_interactions_target_idx on public.recommendation_interactions (target_id);
create index if not exists invitations_expires_at_idx on public.invitations (expires_at);
create index if not exists tribes_owner_id_idx on public.tribes (owner_id);
create index if not exists tribes_category_id_idx on public.tribes (category_id);
create index if not exists tribes_public_active_idx on public.tribes (created_at desc) where deleted_at is null and privacy = 'public';
create index if not exists tribe_invitations_invited_by_idx on public.tribe_invitations (invited_by);
create index if not exists communities_city_id_idx on public.communities (city_id);
create index if not exists communities_created_by_idx on public.communities (created_by);
create index if not exists community_posts_user_id_idx on public.community_posts (user_id);
create index if not exists conversations_created_by_idx on public.conversations (created_by);
create index if not exists conversations_last_message_idx on public.conversations (last_message_at desc);
create index if not exists messages_sender_id_idx on public.messages (sender_id);
create index if not exists messages_reply_to_idx on public.messages (reply_to);
create index if not exists message_reactions_user_id_idx on public.message_reactions (user_id);
create index if not exists message_reads_user_id_idx on public.message_reads (user_id);
create index if not exists call_sessions_started_by_idx on public.call_sessions (started_by);
create index if not exists call_participants_user_id_idx on public.call_participants (user_id);
create index if not exists events_category_id_idx on public.events (category_id);
create index if not exists event_shares_tribe_id_idx on public.event_shares (tribe_id);
create index if not exists event_shares_community_id_idx on public.event_shares (community_id);
create index if not exists event_invitations_inviter_id_idx on public.event_invitations (inviter_id);
create index if not exists event_cancellations_user_id_idx on public.event_cancellations (user_id);
create index if not exists event_referrals_referrer_id_idx on public.event_referrals (referrer_id);
create index if not exists event_referrals_friend_id_idx on public.event_referrals (friend_id);
create index if not exists event_referral_responses_responder_id_idx on public.event_referral_responses (responder_id);
create index if not exists event_waitlist_user_id_idx on public.event_waitlist (user_id);
create index if not exists table_talks_category_id_idx on public.table_talks (category_id);
create index if not exists table_talk_interactions_user_id_idx on public.table_talk_interactions (user_id);
create index if not exists ai_conversation_settings_conv_id_idx on public.ai_conversation_settings (conversation_id);
create index if not exists ai_autoreply_logs_conv_id_idx on public.ai_autoreply_logs (conversation_id);
create index if not exists ai_autoreply_logs_trigger_msg_idx on public.ai_autoreply_logs (trigger_message_id);
create index if not exists ai_autoreply_logs_reply_msg_idx on public.ai_autoreply_logs (reply_message_id);
create index if not exists activity_reminders_user_id_idx on public.activity_reminders (user_id);
create index if not exists activity_reminders_plan_id_idx on public.activity_reminders (plan_id);
create index if not exists activity_reminders_event_id_idx on public.activity_reminders (event_id);
create index if not exists saved_activities_event_id_idx on public.saved_activities (event_id);
create index if not exists saved_activities_table_talk_id_idx on public.saved_activities (table_talk_id);
create index if not exists safety_reports_handled_by_idx on public.safety_reports (handled_by);
create index if not exists moderation_actions_report_id_idx on public.moderation_actions (report_id);
create index if not exists moderation_actions_actor_id_idx on public.moderation_actions (actor_id);
create index if not exists audit_logs_actor_id_idx on public.audit_logs (actor_id);
create index if not exists support_tickets_category_id_idx on public.support_tickets (category_id);

do $$
declare t text;
begin
  foreach t in array array[
    'app_settings',
    'user_locations',
    'user_activities',
    'notification_devices',
    'notification_delivery_logs',
    'table_talk_participants',
    'table_talk_analytics'
  ] loop
    if not exists (
      select 1 from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = t and g.tgname = 'touch'
    ) then
      execute format('create trigger touch before update on public.%I for each row execute function private.touch_updated_at()', t);
    end if;
  end loop;
end $$;

create or replace function private.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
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
  insert into notification_preferences (user_id, category, push, in_app, email)
  select new.id, c, true, true, false
  from unnest(array['friend_requests', 'followers', 'messages', 'group_messages', 'tribes', 'events', 'referrals', 'table_talk', 'system']) c
  on conflict (user_id, category) do nothing;
  if version is not null then
    insert into consents (user_id, document, version) values (new.id, 'terms', version), (new.id, 'privacy', version), (new.id, 'guidelines', version);
  end if;
  return new;
end $$;

insert into public.notification_preferences (user_id, category, push, in_app, email)
select p.user_id, c, true, true, false
from public.user_profiles p
cross join unnest(array['friend_requests', 'followers', 'messages', 'group_messages', 'tribes', 'events', 'referrals', 'table_talk', 'system']) c
on conflict (user_id, category) do nothing;

create or replace function public.respond_invitation(p_token text, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); i invitations;
begin
  select * into i from invitations where token_hash = private.token_hash(p_token) for update;
  if i.id is null or i.sender_id = uid or private.is_blocked(uid, i.sender_id) then perform private.fail('not_found'); end if;
  if private.invitation_state(i) <> 'open' then perform private.fail('expired'); end if;
  perform private.pair_lock(uid, i.sender_id);
  update invitations set status = case when p_accept then 'accepted' else 'declined' end, accepted_by = uid where id = i.id;
  insert into invitation_events (invitation_id, event) values (i.id, case when p_accept then 'accepted' else 'declined' end);
  if p_accept then
    perform private.befriend(uid, i.sender_id);
    perform private.notify(i.sender_id, 'friend_requests', 'invitation_accepted', '{}', 'invite:' || i.id);
  end if;
end $$;

create or replace function public.delete_tribe(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform 1 from tribes where id = p_id and deleted_at is null for update;
  if not found or not private.tribe_can(p_id, uid, 'delete_tribe') then perform private.fail('not_allowed'); end if;
  update tribes set deleted_at = now() where id = p_id;
  update conversation_members set left_at = now() where conversation_id = (select id from conversations where tribe_id = p_id);
  update tribe_invitations set status = 'cancelled' where tribe_id = p_id and status = 'pending';
end $$;

create or replace function public.join_tribe(p_id uuid) returns text language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t tribes; mod uuid;
begin
  select * into t from tribes where id = p_id and deleted_at is null and privacy = 'public' for update;
  if t.id is null or private.is_blocked(uid, t.owner_id) then perform private.fail('not_found'); end if;
  if private.tribe_role(p_id, uid) is not null then return 'joined'; end if;
  if not t.join_approval then
    perform private.tribe_join(p_id, uid);
    update tribe_invitations set status = 'accepted', responded_at = now() where tribe_id = p_id and user_id = uid and status = 'pending';
    return 'joined';
  end if;
  insert into tribe_invitations (tribe_id, user_id, kind) values (p_id, uid, 'join_request') on conflict do nothing;
  for mod in select user_id from tribe_members where tribe_id = p_id and private.role_rank(role) >= 2 loop
    perform private.notify(mod, 'tribes', 'tribe_join_request', jsonb_build_object('tribe_id', p_id), 'tjr:' || p_id || ':' || uid || ':' || now()::date);
  end loop;
  return 'requested';
end $$;

create or replace function public.respond_tribe_invitation(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); i tribe_invitations; t tribes;
begin
  select * into i from tribe_invitations where id = p_id and status = 'pending' for update;
  if i.id is null then perform private.fail('not_found'); end if;
  select * into t from tribes where id = i.tribe_id and deleted_at is null for update;
  if t.id is null
     or (i.kind = 'invite' and i.user_id <> uid)
     or (i.kind = 'join_request' and not private.tribe_can(i.tribe_id, uid, 'approve_members')) then
    perform private.fail('not_found');
  end if;
  update tribe_invitations set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = p_id;
  if p_accept then
    perform private.tribe_join(i.tribe_id, i.user_id);
    if i.kind = 'join_request' then
      perform private.notify(i.user_id, 'tribes', 'tribe_approved', jsonb_build_object('tribe_id', i.tribe_id), 'tok:' || i.id);
    end if;
  end if;
end $$;

create or replace function public.cancel_event(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); r text := nullif(trim(p_reason), ''); e events;
begin
  if r is null or char_length(r) > 300 then perform private.fail('required', 'reason'); end if;
  select * into e from events where id = p_id and creator_id = uid and status in ('draft', 'active', 'full') for update;
  if e.id is null then perform private.fail('not_found'); end if;
  update events set status = 'cancelled', cancel_reason = r where id = p_id;
  perform private.notify(x.user_id, 'events', 'event_cancelled', jsonb_build_object('event_id', p_id, 'reason', r), 'ecancel:' || p_id)
    from (select user_id from event_attendees where event_id = p_id and status = 'confirmed'
          union select user_id from event_waitlist where event_id = p_id) x;
  update event_invitations set status = 'cancelled' where event_id = p_id and status = 'pending';
  update event_referrals set status = 'cancelled' where event_id = p_id and status in ('pending_creator', 'invited');
end $$;

create or replace function public.decide_referral(p_id uuid, p_accept boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); r event_referrals; e events;
begin
  select x.* into r from event_referrals x join events ev on ev.id = x.event_id
    where x.id = p_id and ev.creator_id = uid and x.status = 'pending_creator' for update of x;
  if r.id is null then perform private.fail('not_found'); end if;
  select * into e from events where id = r.event_id and status in ('active', 'full') for update;
  if e.id is null then perform private.fail('not_found'); end if;
  update event_referrals set status = case when p_accept then 'invited' else 'creator_declined' end where id = p_id;
  insert into event_referral_responses (referral_id, responder_id, accepted, note) values (p_id, uid, p_accept, left(nullif(trim(p_note), ''), 200));
  if p_accept then
    insert into event_invitations (event_id, inviter_id, invitee_id, source) values (r.event_id, r.referrer_id, r.friend_id, 'referral')
      on conflict (event_id, invitee_id) do update set status = 'pending', source = 'referral';
    perform private.notify(r.friend_id, 'events', 'event_invite', jsonb_build_object('event_id', r.event_id), 'einv:' || r.event_id);
  end if;
  perform private.notify(r.referrer_id, 'referrals', case when p_accept then 'referral_approved' else 'referral_declined' end,
    jsonb_build_object('event_id', r.event_id), 'refr:' || p_id);
end $$;
