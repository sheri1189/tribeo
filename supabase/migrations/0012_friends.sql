-- 0012: friend requests, friendships, follows, blocks, reports, invitations and contact matching.

create function private.pair_lock(a uuid, b uuid) returns void language sql as $$
  select pg_advisory_xact_lock(hashtextextended(least(a, b)::text || greatest(a, b)::text, 0));
$$;

create function private.befriend(a uuid, b uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into friendships (user_a, user_b) values (least(a, b), greatest(a, b)) on conflict do nothing;
  update friend_requests set status = 'accepted', responded_at = now()
    where status = 'pending' and least(sender_id, recipient_id) = least(a, b) and greatest(sender_id, recipient_id) = greatest(a, b);
end $$;

create function public.send_friend_request(p_user uuid, p_message text default null) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); audience text; rid uuid; msg text := nullif(trim(p_message), '');
begin
  if p_user = uid or not private.can_view_profile(uid, p_user) then perform private.fail('not_found'); end if;
  if char_length(msg) > 200 then perform private.fail('invalid', 'message'); end if;
  perform private.pair_lock(uid, p_user);
  if private.are_friends(uid, p_user) then perform private.fail('already_friends'); end if;
  if exists (select 1 from friend_requests where status = 'pending'
      and least(sender_id, recipient_id) = least(uid, p_user) and greatest(sender_id, recipient_id) = greatest(uid, p_user)) then
    perform private.fail('request_exists');
  end if;
  select who_can_request into audience from user_preferences where user_id = p_user;
  if audience = 'nobody' or (audience = 'friends_of_friends' and private.mutual_friends(uid, p_user) = 0) then
    perform private.fail('not_allowed');
  end if;
  if (select count(*) from friend_requests where sender_id = uid and created_at > now() - interval '24 hours') >= 50 then
    perform private.fail('rate_limited');
  end if;
  insert into friend_requests (sender_id, recipient_id, message) values (uid, p_user, msg) returning id into rid;
  insert into recommendation_interactions (user_id, target_id, action) values (uid, p_user, 'requested');
  perform private.notify(p_user, 'friend_requests', 'friend_request', jsonb_build_object('request_id', rid), 'freq:' || rid);
  return rid;
end $$;

create function public.respond_friend_request(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); r friend_requests;
begin
  select * into r from friend_requests where id = p_id and recipient_id = uid and status = 'pending' for update;
  if r.id is null or private.is_blocked(uid, r.sender_id) then perform private.fail('not_found'); end if;
  if p_accept then
    perform private.befriend(uid, r.sender_id);
    perform private.notify(r.sender_id, 'friend_requests', 'friend_accepted', '{}', 'faccept:' || r.id);
  else
    update friend_requests set status = 'declined', responded_at = now() where id = r.id;
  end if;
end $$;

create function public.cancel_friend_request(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update friend_requests set status = 'cancelled', responded_at = now() where id = p_id and sender_id = uid and status = 'pending';
  if not found then perform private.fail('not_found'); end if;
  delete from notifications where dedupe_key = 'freq:' || p_id;
end $$;

create function public.remove_friend(p_user uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from friendships where user_a = least(uid, p_user) and user_b = greatest(uid, p_user);
  if not found then perform private.fail('not_found'); end if;
end $$;

/** The caller's friends, or the mutual friends with `p_mutual_with`. */
create function public.my_friends(p_search text default null, p_mutual_with uuid default null) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); q text := lower(nullif(trim(p_search), ''));
begin
  return coalesce((
    select jsonb_agg(private.person(p.user_id) || jsonb_build_object('mutual_friends', private.mutual_friends(uid, p.user_id)) order by lower(p.first_name), p.user_id)
    from friendships f
    join user_profiles p on p.user_id = case when f.user_a = uid then f.user_b else f.user_a end
    where uid in (f.user_a, f.user_b) and p.status = 'active'
      and (q is null or strpos(lower(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '') || ' ' || coalesce(p.username::text, '')), q) > 0)
      and (p_mutual_with is null or (private.can_view_profile(uid, p_mutual_with) and private.are_friends(p_mutual_with, p.user_id)))
  ), '[]');
end $$;

create function public.my_friend_requests() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); incoming jsonb; outgoing jsonb;
begin
  select coalesce(jsonb_agg(private.person(sender_id) || jsonb_build_object('id', id, 'message', message, 'created_at', created_at,
      'mutual_friends', private.mutual_friends(uid, sender_id)) order by created_at desc), '[]') into incoming
    from friend_requests where recipient_id = uid and status = 'pending' and private.can_view_profile(uid, sender_id);
  select coalesce(jsonb_agg(private.person(recipient_id) || jsonb_build_object('id', id, 'message', message, 'created_at', created_at) order by created_at desc), '[]') into outgoing
    from friend_requests where sender_id = uid and status = 'pending';
  return jsonb_build_object('incoming', incoming, 'outgoing', outgoing);
end $$;

create function public.follow_user(p_user uuid) returns text language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); audience text; state text;
begin
  if p_user = uid or not private.can_view_profile(uid, p_user) then perform private.fail('not_found'); end if;
  select status into state from user_follows where follower_id = uid and followee_id = p_user;
  if state is not null then return state; end if;
  select who_can_follow into audience from user_preferences where user_id = p_user;
  if audience = 'nobody' then perform private.fail('not_allowed'); end if;
  state := case when audience = 'approval' then 'pending' else 'active' end;
  insert into user_follows (follower_id, followee_id, status) values (uid, p_user, state) on conflict do nothing;
  perform private.notify(p_user, 'followers', case when state = 'active' then 'new_follower' else 'follow_request' end, '{}', 'follow:' || uid);
  return state;
end $$;

create function public.unfollow_user(p_user uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from user_follows where follower_id = uid and followee_id = p_user;
end $$;

/** Accept or reject a pending follower; rejecting also removes an existing one. */
create function public.respond_follow(p_follower uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_accept then
    update user_follows set status = 'active' where follower_id = p_follower and followee_id = uid and status = 'pending';
    if not found then perform private.fail('not_found'); end if;
    perform private.notify(p_follower, 'followers', 'follow_accepted', '{}', 'faccepted:' || uid);
  else
    delete from user_follows where follower_id = p_follower and followee_id = uid;
  end if;
end $$;

create function public.follow_list(p_user uuid, p_kind text) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_kind not in ('followers', 'following', 'requests') then perform private.fail('invalid', 'kind'); end if;
  if p_user <> uid and (p_kind = 'requests' or not private.can_view_profile(uid, p_user)) then perform private.fail('not_found'); end if;
  return coalesce((
    select jsonb_agg(private.person(x.other) order by x.created_at desc) from (
      select case when p_kind = 'following' then followee_id else follower_id end other, created_at from user_follows
      where case when p_kind = 'following' then follower_id = p_user and status = 'active'
                 else followee_id = p_user and status = case when p_kind = 'requests' then 'pending' else 'active' end end
    ) x
    where x.other = uid or private.can_view_profile(uid, x.other)
  ), '[]');
end $$;

create function private.block(uid uuid, target uuid) returns void language plpgsql security definer set search_path = public, private as $$
begin
  if target is null or target = uid or not exists (select 1 from user_profiles where user_id = target) then perform private.fail('not_found'); end if;
  perform private.pair_lock(uid, target);
  insert into blocked_users (blocker_id, blocked_id) values (uid, target) on conflict do nothing;
  delete from friendships where user_a = least(uid, target) and user_b = greatest(uid, target);
  update friend_requests set status = 'cancelled', responded_at = now()
    where status = 'pending' and least(sender_id, recipient_id) = least(uid, target) and greatest(sender_id, recipient_id) = greatest(uid, target);
  delete from user_follows where (follower_id = uid and followee_id = target) or (follower_id = target and followee_id = uid);
  update tribe_invitations set status = 'cancelled'
    where status = 'pending' and ((user_id = uid and invited_by = target) or (user_id = target and invited_by = uid));
  update event_invitations set status = 'cancelled'
    where status = 'pending' and ((invitee_id = uid and inviter_id = target) or (invitee_id = target and inviter_id = uid));
end $$;

create function public.block_user(p_user uuid) returns void language plpgsql security definer set search_path = public, private as $$
begin
  perform private.block(private.require_user(), p_user);
end $$;

create function public.unblock_user(p_user uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from blocked_users where blocker_id = uid and blocked_id = p_user;
end $$;

create function public.blocked_list() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  return coalesce((select jsonb_agg(private.person(blocked_id) order by created_at desc) from blocked_users where blocker_id = uid), '[]');
end $$;

-- Reports -------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reports', 'reports', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy reports_upload on storage.objects for insert to authenticated with check (bucket_id = 'reports' and private.owns_path(name));
create policy reports_delete on storage.objects for delete to authenticated using (bucket_id = 'reports' and private.owns_path(name));
create policy reports_read on storage.objects for select to authenticated
  using (bucket_id = 'reports' and (private.owns_path(name) or private.has_role(array['super_admin', 'admin', 'moderator'])));

create function public.submit_report(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  rid uuid;
  target uuid := (p ->> 'target_user_id')::uuid;
  shot text := nullif(p ->> 'screenshot_path', '');
begin
  if coalesce(p ->> 'target_type', '') not in ('user', 'message', 'event', 'table_talk', 'tribe', 'post') then perform private.fail('invalid', 'target_type'); end if;
  if coalesce(p ->> 'reason', '') not in ('fake_profile', 'harassment', 'inappropriate', 'spam', 'unsafe_event', 'underage', 'other') then
    perform private.fail('required', 'reason');
  end if;
  if char_length(p ->> 'details') > 1000 then perform private.fail('invalid', 'details'); end if;
  if shot is not null and private.path_owner(shot) is distinct from uid then perform private.fail('invalid', 'screenshot_path'); end if;
  if target = uid then perform private.fail('not_found'); end if;
  if (select count(*) from safety_reports where reporter_id = uid and created_at > now() - interval '24 hours') >= 20 then
    perform private.fail('rate_limited');
  end if;
  insert into safety_reports (reporter_id, target_user_id, target_type, target_id, reason, details, screenshot_path)
  values (uid, target, p ->> 'target_type', coalesce((p ->> 'target_id')::uuid, target), p ->> 'reason', nullif(trim(p ->> 'details'), ''), shot)
  returning id into rid;
  if coalesce((p ->> 'also_block')::boolean, false) and target is not null then perform private.block(uid, target); end if;
  return rid;
end $$;

-- Invitations ---------------------------------------------------------------------------------------------

create function private.token_hash(token text) returns text language sql immutable as $$
  select encode(sha256(convert_to(token, 'utf8')), 'hex');
$$;

/** The token is returned once and only its hash is stored. */
create function public.create_invitation(p jsonb) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  token text := replace(gen_random_uuid()::text, '-', '');
  inv invitations;
begin
  if coalesce(p ->> 'channel', '') not in ('whatsapp', 'sms', 'email', 'link', 'share') then perform private.fail('required', 'channel'); end if;
  if char_length(p ->> 'recipient_name') > 60 then perform private.fail('invalid', 'recipient_name'); end if;
  if char_length(p ->> 'recipient_hint') > 120 then perform private.fail('invalid', 'recipient_hint'); end if;
  if char_length(p ->> 'message') > 200 then perform private.fail('invalid', 'message'); end if;
  if (select count(*) from invitations where sender_id = uid and created_at > now() - interval '24 hours') >= 30 then
    perform private.fail('rate_limited');
  end if;
  insert into invitations (sender_id, token_hash, channel, recipient_name, recipient_hint, message, expires_at)
  values (uid, private.token_hash(token), p ->> 'channel', nullif(trim(p ->> 'recipient_name'), ''),
          nullif(trim(p ->> 'recipient_hint'), ''), nullif(trim(p ->> 'message'), ''), now() + interval '14 days')
  returning * into inv;
  insert into invitation_events (invitation_id, event) values (inv.id, 'created');
  return jsonb_build_object('id', inv.id, 'token', token, 'expires_at', inv.expires_at);
end $$;

create function private.invitation_state(i invitations) returns text language sql stable as $$
  select case when i.status = 'revoked' then 'revoked' when i.status in ('accepted', 'declined') then 'used'
              when i.expires_at < now() then 'expired' else 'open' end;
$$;

create function public.my_invitations() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'channel', i.channel, 'recipient_name', i.recipient_name,
      'recipient_hint', i.recipient_hint, 'status', case when private.invitation_state(i) = 'expired' then 'expired' else i.status end,
      'created_at', i.created_at, 'expires_at', i.expires_at) order by i.created_at desc)
    from invitations i where i.sender_id = uid), '[]');
end $$;

create function public.revoke_invitation(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update invitations set status = 'revoked' where id = p_id and sender_id = uid and status in ('created', 'opened', 'registered');
  if not found then perform private.fail('not_found'); end if;
end $$;

/** Shown on the invitation screen and the landing page, before sign-up. Only the inviter's first name is revealed. */
create function public.invitation_preview(p_token text) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare i invitations; state text;
begin
  select * into i from invitations where token_hash = private.token_hash(p_token);
  if i.id is null then perform private.fail('not_found'); end if;
  state := private.invitation_state(i);
  if state = 'open' and i.status = 'created' and auth.uid() is distinct from i.sender_id then
    update invitations set status = 'opened' where id = i.id;
    insert into invitation_events (invitation_id, event) values (i.id, 'opened');
  end if;
  return jsonb_build_object('inviter_name', (select first_name from user_profiles where user_id = i.sender_id),
    'message', case when state = 'open' then i.message end, 'state', state, 'own', i.sender_id is not distinct from auth.uid());
end $$;

create function public.respond_invitation(p_token text, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); i invitations;
begin
  select * into i from invitations where token_hash = private.token_hash(p_token) for update;
  if i.id is null or i.sender_id = uid or private.is_blocked(uid, i.sender_id) then perform private.fail('not_found'); end if;
  if private.invitation_state(i) <> 'open' then perform private.fail('expired'); end if;
  update invitations set status = case when p_accept then 'accepted' else 'declined' end, accepted_by = uid where id = i.id;
  insert into invitation_events (invitation_id, event) values (i.id, case when p_accept then 'accepted' else 'declined' end);
  if p_accept then
    perform private.befriend(uid, i.sender_id);
    perform private.notify(i.sender_id, 'friend_requests', 'invitation_accepted', '{}', 'invite:' || i.id);
  end if;
end $$;

-- Contacts ------------------------------------------------------------------------------------------------

/** Takes SHA-256 hashes of contact emails (never the address book itself) and returns members who allow being found. */
create function public.match_contacts(p_hashes text[]) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if coalesce(array_length(p_hashes, 1), 0) > 2000 or exists (select 1 from unnest(p_hashes) h where h !~ '^[0-9a-f]{64}$') then
    perform private.fail('invalid', 'contacts');
  end if;
  delete from imported_contacts where user_id = uid and source = 'phone';
  insert into imported_contacts (user_id, contact_hash, source) select uid, h, 'phone' from (select distinct unnest(p_hashes) h) x;
  return coalesce((
    select jsonb_agg(private.person(u.id) order by u.id)
    from auth.users u
    join user_preferences pr on pr.user_id = u.id
    where u.id <> uid and pr.contact_discovery and private.token_hash(lower(u.email)) = any (p_hashes)
      and private.can_view_profile(uid, u.id) and not private.are_friends(uid, u.id)
  ), '[]');
end $$;

create function public.delete_contacts() returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from imported_contacts where user_id = uid;
end $$;

grant execute on function
  public.send_friend_request(uuid, text), public.respond_friend_request(uuid, boolean), public.cancel_friend_request(uuid),
  public.remove_friend(uuid), public.my_friends(text, uuid), public.my_friend_requests(), public.follow_user(uuid), public.unfollow_user(uuid),
  public.respond_follow(uuid, boolean), public.follow_list(uuid, text), public.block_user(uuid), public.unblock_user(uuid), public.blocked_list(),
  public.submit_report(jsonb), public.create_invitation(jsonb), public.my_invitations(), public.revoke_invitation(uuid),
  public.respond_invitation(text, boolean), public.match_contacts(text[]), public.delete_contacts()
to authenticated;
grant execute on function public.invitation_preview(text) to anon, authenticated;
