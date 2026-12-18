alter table public.notification_delivery_logs
  add column if not exists next_retry_at timestamptz,
  add column if not exists claimed_at timestamptz,
  add column if not exists provider_tickets jsonb not null default '[]'::jsonb;
alter table public.notification_delivery_logs
  drop constraint if exists notification_delivery_logs_status_check;
alter table public.notification_delivery_logs
  add constraint notification_delivery_logs_status_check
  check (status in ('queued', 'sending', 'sent', 'failed', 'dead'));
create index if not exists notification_delivery_pending_idx
  on public.notification_delivery_logs (channel, status, next_retry_at, updated_at);

alter table public.call_participants
  add column if not exists last_seen_at timestamptz;
alter table public.call_sessions
  drop constraint if exists call_sessions_status_check;
alter table public.call_sessions
  add constraint call_sessions_status_check
  check (status in ('ringing', 'active', 'ended', 'missed', 'rejected', 'cancelled'));
create index if not exists call_sessions_status_created_idx
  on public.call_sessions (status, created_at);
create index if not exists call_participants_user_open_idx
  on public.call_participants (user_id) where left_at is null;

alter table public.notifications replica identity full;
alter table public.event_shares replica identity full;
alter table public.call_sessions replica identity full;
alter table public.call_participants replica identity full;

drop policy if exists own_rows on public.notifications;
create policy own_visible on public.notifications for select to authenticated
  using (user_id = auth.uid() and in_app_visible);

create or replace function private.notify(
  p_user uuid,
  p_category text,
  p_type text,
  p_data jsonb default '{}',
  p_dedupe text default null
) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  nid uuid;
  v_in_app boolean := true;
  v_push boolean := true;
  v_email boolean := false;
  v_actor uuid;
  v_data jsonb := coalesce(p_data, '{}'::jsonb);
  v_ref uuid;
  v_repeatable boolean := false;
begin
  if p_user is null then
    return;
  end if;
  if (v_data ->> 'actor_id') ~ '^[0-9a-fA-F-]{36}$' then
    v_actor := (v_data ->> 'actor_id')::uuid;
  elsif auth.uid() is not null and p_category <> 'system' then
    v_actor := auth.uid();
    v_data := v_data || jsonb_build_object('actor_id', v_actor);
  end if;
  if p_user is not distinct from auth.uid() and (v_actor is null or v_actor = p_user) then
    return;
  end if;
  if v_actor is not null and v_actor <> p_user and private.is_blocked(p_user, v_actor) then
    return;
  end if;

  if p_category = 'tribes' and (v_data ->> 'tribe_id') ~ '^[0-9a-fA-F-]{36}$'
     and p_type in ('tribe_activity', 'tribe_joined', 'tribe_join_request') then
    v_ref := (v_data ->> 'tribe_id')::uuid;
    if exists (select 1 from tribe_members tm where tm.tribe_id = v_ref and tm.user_id = p_user and tm.muted) then
      return;
    end if;
  end if;

  if p_type <> 'mention' and (v_data ->> 'conversation_id') ~ '^[0-9a-fA-F-]{36}$'
     and p_category in ('messages', 'group_messages') then
    v_ref := (v_data ->> 'conversation_id')::uuid;
    if exists (
      select 1 from conversation_members cm
      where cm.conversation_id = v_ref and cm.user_id = p_user
        and cm.muted_until is not null and cm.muted_until > now()
    ) then
      return;
    end if;
  end if;

  select np.in_app, np.push, np.email
    into v_in_app, v_push, v_email
  from notification_preferences np
  where np.user_id = p_user and np.category = p_category;
  v_in_app := coalesce(v_in_app, true);
  v_push := coalesce(v_push, true);
  v_email := coalesce(v_email, false) and p_type <> 'call_incoming';
  if not v_in_app and not v_push and not v_email then
    return;
  end if;

  v_repeatable := coalesce(p_dedupe, '') ~ '^(follow:|faccepted:|gadd:|ejoin:|einv:|ref:|wl:|tinv:|tok:|ttacc:|ttdec:|tjr:|tjoined:|trole:)';

  insert into notifications (user_id, category, type, data, dedupe_key, in_app_visible, read_at)
  values (
    p_user, p_category, p_type, v_data, p_dedupe, v_in_app,
    case when v_in_app then null else now() end
  )
  on conflict (user_id, dedupe_key) do update set
    category = excluded.category,
    type = excluded.type,
    data = excluded.data,
    in_app_visible = excluded.in_app_visible,
    read_at = excluded.read_at,
    created_at = now()
  where v_repeatable
    and (notifications.read_at is not null or notifications.created_at < now() - interval '1 day')
  returning id into nid;

  if nid is null then
    return;
  end if;

  if v_push then
    insert into notification_delivery_logs (notification_id, channel, status, attempts)
    values (nid, 'push', 'queued', 0)
    on conflict (notification_id, channel) do update set
      status = 'queued', attempts = 0, error = null, next_retry_at = null,
      claimed_at = null, provider_tickets = '[]'::jsonb, updated_at = now()
    where v_repeatable;
  end if;
  if v_email then
    insert into notification_delivery_logs (notification_id, channel, status, attempts)
    values (nid, 'email', 'queued', 0)
    on conflict (notification_id, channel) do update set
      status = 'queued', attempts = 0, error = null, next_retry_at = null,
      claimed_at = null, provider_tickets = '[]'::jsonb, updated_at = now()
    where v_repeatable;
  end if;
end $$;

create or replace function public.notifications_list(p_limit int default 30, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  lim int := least(100, greatest(1, coalesce(p_limit, 30)));
  off int := greatest(0, coalesce(p_offset, 0));
begin
  return coalesce((select jsonb_agg(x.j order by x.created_at desc, x.id desc) from (
    select n.id, n.created_at, jsonb_build_object(
      'id', n.id,
      'category', n.category,
      'type', n.type,
      'data', n.data,
      'read_at', n.read_at,
      'created_at', n.created_at,
      'actor', case when (n.data ->> 'actor_id') ~ '^[0-9a-fA-F-]{36}$'
        then private.person((n.data ->> 'actor_id')::uuid) end,
      'target_title', coalesce(
        (select t.name from tribes t where (n.data ->> 'tribe_id') ~ '^[0-9a-fA-F-]{36}$' and t.id = (n.data ->> 'tribe_id')::uuid),
        (select e.title from events e where (n.data ->> 'event_id') ~ '^[0-9a-fA-F-]{36}$' and e.id = (n.data ->> 'event_id')::uuid),
        (select tt.venue_name from table_talks tt where (n.data ->> 'table_talk_id') ~ '^[0-9a-fA-F-]{36}$' and tt.id = (n.data ->> 'table_talk_id')::uuid),
        (select c.title from conversations c where (n.data ->> 'conversation_id') ~ '^[0-9a-fA-F-]{36}$' and c.id = (n.data ->> 'conversation_id')::uuid),
        n.data ->> 'title'
      )
    ) j
    from notifications n
    where n.user_id = uid and n.in_app_visible
    order by n.created_at desc, n.id desc
    limit lim offset off
  ) x), '[]'::jsonb);
end $$;

create or replace function public.pending_push_deliveries(p_limit int default 100) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare claimed uuid[];
begin
  select coalesce(array_agg(id), '{}') into claimed from (
    select l.id
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    where l.channel = 'push'
      and ((l.status in ('queued', 'failed') and l.attempts < 3
            and (l.next_retry_at is null or l.next_retry_at <= now()))
           or (l.status = 'sending' and l.claimed_at < now() - interval '5 minutes'))
      and (n.type = 'call_incoming' or not private.in_quiet_hours(n.user_id, now()))
      and (n.type <> 'call_incoming' or n.created_at > now() - interval '2 minutes')
    order by l.updated_at
    limit least(100, greatest(1, coalesce(p_limit, 100)))
    for update of l skip locked
  ) s;
  update notification_delivery_logs
    set status = 'sending', claimed_at = now(), updated_at = now()
    where id = any (claimed);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'log_id', l.id,
      'notification_id', n.id,
      'user_id', n.user_id,
      'category', n.category,
      'type', n.type,
      'data', n.data,
      'attempts', l.attempts,
      'sound_enabled', coalesce(ns.sound_enabled, true),
      'sound', coalesce(ns.sound, 'default'),
      'unread_count', (select count(*)::int from notifications u
        where u.user_id = n.user_id and u.in_app_visible and u.read_at is null),
      'tokens', coalesce((select jsonb_agg(d.token) from notification_devices d where d.user_id = n.user_id), '[]'::jsonb)
    ) order by n.created_at)
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    left join notification_settings ns on ns.user_id = n.user_id
    where l.id = any (claimed)
  ), '[]'::jsonb);
end $$;

create or replace function public.mark_push_deliveries(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare item jsonb; ok boolean; defer boolean; err text; att int; bad text[];
begin
  for item in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    ok := coalesce((item ->> 'ok')::boolean, false);
    defer := coalesce((item ->> 'defer')::boolean, false);
    err := nullif(item ->> 'error', '');
    select attempts into att from notification_delivery_logs
      where id = (item ->> 'log_id')::uuid and status = 'sending';
    if att is null then
      continue;
    end if;
    if defer then
      update notification_delivery_logs set
        status = 'queued', error = left(err, 300),
        next_retry_at = now() + interval '1 hour', claimed_at = null, updated_at = now()
      where id = (item ->> 'log_id')::uuid;
    else
      update notification_delivery_logs set
        status = case when ok then 'sent' when att + 1 >= 3 then 'dead' else 'failed' end,
        attempts = att + 1,
        error = case when ok then null else left(err, 300) end,
        next_retry_at = case when ok or att + 1 >= 3 then null
          else now() + make_interval(mins => (att + 1) * (att + 1)) end,
        claimed_at = null,
        provider_tickets = coalesce(item -> 'tickets', '[]'::jsonb),
        updated_at = now()
      where id = (item ->> 'log_id')::uuid;
    end if;
    select coalesce(array_agg(x), '{}') into bad
      from jsonb_array_elements_text(coalesce(item -> 'bad_tokens', '[]'::jsonb)) x;
    if array_length(bad, 1) > 0 then
      delete from notification_devices where token = any (bad);
    end if;
  end loop;
end $$;

create function public.pending_push_receipts(p_limit int default 100) returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'log_id', l.id, 'tickets', l.provider_tickets
  ) order by l.updated_at), '[]'::jsonb)
  from (
    select * from notification_delivery_logs
    where channel = 'push' and status = 'sent'
      and jsonb_array_length(provider_tickets) > 0
      and updated_at < now() - interval '15 minutes'
      and updated_at > now() - interval '2 days'
    order by updated_at
    limit least(100, greatest(1, coalesce(p_limit, 100)))
  ) l;
$$;

create function public.mark_push_receipts(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare item jsonb; bad text[];
begin
  for item in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    update notification_delivery_logs
      set provider_tickets = '[]'::jsonb, updated_at = now()
      where id = (item ->> 'log_id')::uuid;
    select coalesce(array_agg(x), '{}') into bad
      from jsonb_array_elements_text(coalesce(item -> 'bad_tokens', '[]'::jsonb)) x;
    if array_length(bad, 1) > 0 then
      delete from notification_devices where token = any (bad);
    end if;
  end loop;
end $$;

create or replace function public.pending_email_deliveries(p_limit int default 100) returns jsonb
language plpgsql security definer set search_path = public, private, auth as $$
declare claimed uuid[];
begin
  select coalesce(array_agg(id), '{}') into claimed from (
    select l.id
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    join auth.users u on u.id = n.user_id and u.email is not null
    where l.channel = 'email' and n.type <> 'call_incoming'
      and ((l.status in ('queued', 'failed') and l.attempts < 3
            and (l.next_retry_at is null or l.next_retry_at <= now()))
           or (l.status = 'sending' and l.claimed_at < now() - interval '5 minutes'))
      and not private.in_quiet_hours(n.user_id, now())
    order by l.updated_at
    limit least(100, greatest(1, coalesce(p_limit, 100)))
    for update of l skip locked
  ) s;
  update notification_delivery_logs
    set status = 'sending', claimed_at = now(), updated_at = now()
    where id = any (claimed);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'log_id', l.id,
      'notification_id', n.id,
      'user_id', n.user_id,
      'email', u.email,
      'first_name', up.first_name,
      'category', n.category,
      'type', n.type,
      'data', n.data,
      'attempts', l.attempts
    ) order by n.created_at)
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    join auth.users u on u.id = n.user_id
    left join user_profiles up on up.user_id = n.user_id
    where l.id = any (claimed)
  ), '[]'::jsonb);
end $$;

create or replace function public.mark_email_deliveries(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare item jsonb; ok boolean; defer boolean; err text; att int;
begin
  for item in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    ok := coalesce((item ->> 'ok')::boolean, false);
    defer := coalesce((item ->> 'defer')::boolean, false);
    err := nullif(item ->> 'error', '');
    select attempts into att from notification_delivery_logs
      where id = (item ->> 'log_id')::uuid and status = 'sending';
    if att is null then
      continue;
    end if;
    if defer then
      update notification_delivery_logs set
        status = 'queued', error = left(err, 300),
        next_retry_at = now() + interval '1 hour', claimed_at = null, updated_at = now()
      where id = (item ->> 'log_id')::uuid;
    else
      update notification_delivery_logs set
        status = case when ok then 'sent' when att + 1 >= 3 then 'dead' else 'failed' end,
        attempts = att + 1,
        error = case when ok then null else left(err, 300) end,
        next_retry_at = case when ok or att + 1 >= 3 then null
          else now() + make_interval(mins => (att + 1) * (att + 1)) end,
        claimed_at = null, updated_at = now()
      where id = (item ->> 'log_id')::uuid;
    end if;
  end loop;
end $$;

grant execute on function
  public.pending_push_receipts(int),
  public.mark_push_receipts(jsonb)
to service_role;

create or replace function public.mark_invitation_registered(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); i invitations;
begin
  select * into i from invitations where token_hash = private.token_hash(p_token) for update;
  if i.id is null or i.sender_id = uid or private.is_blocked(uid, i.sender_id) then return; end if;
  if private.invitation_state(i) <> 'open' then return; end if;
  if i.status in ('created', 'opened') then
    update invitations set status = 'registered', accepted_by = coalesce(accepted_by, uid) where id = i.id;
    insert into invitation_events (invitation_id, event) values (i.id, 'registered');
    perform private.notify(i.sender_id, 'friend_requests', 'invitation_registered',
      jsonb_build_object('invitation_id', i.id), 'invreg:' || i.id);
  end if;
end $$;

create or replace function private.tt_recipients(p_creator uuid, p_audiences jsonb, p_lat double precision, p_lng double precision)
returns setof uuid language sql stable security definer set search_path = public, private as $$
  with a as (
    select x ->> 'kind' kind, nullif(x ->> 'ref_id', '')::uuid ref_id, least(100, greatest(1, coalesce((x ->> 'radius_km')::int, 10))) radius
    from jsonb_array_elements(coalesce(p_audiences, '[]')) x),
  near as (
    select l.user_id, private.distance_km(l.approx_latitude, l.approx_longitude, p_lat, p_lng) km from user_locations l)
  select distinct u.user_id from (
    select n.user_id from a
      join near n on (a.kind = 'nearby' and n.km <= a.radius) or (a.kind = 'all' and n.km <= 100)
      join user_preferences pr on pr.user_id = n.user_id and pr.discoverable
    union all
    select p.user_id from a
      join user_profiles p on a.kind = 'friends' and private.are_friends(p_creator, p.user_id)
    union all
    select m.user_id from a
      join tribe_members m on a.kind = 'tribe' and m.tribe_id = a.ref_id
      where private.tribe_role(a.ref_id, p_creator) is not null
    union all
    select c.user_id from a
      join community_members c on a.kind = 'community' and c.community_id = a.ref_id
      where exists (select 1 from community_members cm where cm.community_id = a.ref_id and cm.user_id = p_creator)
    union all
    select i.user_id from a
      join user_interests i on a.kind = 'interest' and i.interest_id = a.ref_id
      join near n on n.user_id = i.user_id and n.km <= 100
      join user_preferences pr on pr.user_id = i.user_id and pr.discoverable
  ) u
  join user_profiles up on up.user_id = u.user_id and up.status = 'active' and up.onboarding_completed_at is not null
  where u.user_id <> p_creator
    and not private.is_blocked(p_creator, u.user_id)
    and not exists (select 1 from notification_preferences np where np.user_id = u.user_id
      and np.category = 'table_talk' and not np.in_app and not np.push and not np.email)
  order by u.user_id;
$$;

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
    elsif i.invited_by is not null then
      perform private.notify(i.invited_by, 'tribes', 'tribe_joined',
        jsonb_build_object('tribe_id', i.tribe_id, 'actor_id', i.user_id), 'tjoined:' || i.tribe_id || ':' || i.user_id || ':' || now()::date);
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
          union select user_id from event_waitlist where event_id = p_id
          union select invitee_id from event_invitations where event_id = p_id and status = 'pending'
          union select friend_id from event_referrals where event_id = p_id and status in ('pending_creator', 'invited')) x
    where x.user_id <> uid;
  update event_invitations set status = 'cancelled' where event_id = p_id and status = 'pending';
  update event_referrals set status = 'cancelled' where event_id = p_id and status in ('pending_creator', 'invited');
end $$;

create or replace function private.expire_stale_calls() returns void
language plpgsql security definer set search_path = public, private as $$
declare r record; m uuid;
begin
  for r in
    update call_sessions set status = 'missed', ended_at = now()
    where status = 'ringing' and created_at < now() - interval '45 seconds'
    returning id, conversation_id, started_by, kind
  loop
    for m in
      select cp.user_id from call_participants cp
      where cp.call_id = r.id and cp.user_id <> r.started_by
        and cp.joined_at is null and cp.left_at is null
    loop
      perform private.notify(
        m,
        case when (select kind from conversations where id = r.conversation_id) = 'direct' then 'messages' else 'group_messages' end,
        'call_missed',
        jsonb_build_object('call_id', r.id, 'conversation_id', r.conversation_id, 'kind', r.kind, 'actor_id', r.started_by),
        'cmiss:' || r.id || ':' || m
      );
    end loop;
    update call_participants set left_at = coalesce(left_at, now()) where call_id = r.id and left_at is null;
  end loop;

  update call_participants cp set left_at = now()
  from call_sessions cs
  where cs.id = cp.call_id and cs.status = 'active'
    and cp.joined_at is not null and cp.left_at is null
    and coalesce(cp.last_seen_at, cp.joined_at) < now() - interval '90 seconds';

  update call_sessions cs set status = 'ended', ended_at = now()
  where cs.status = 'active'
    and coalesce(cs.answered_at, cs.created_at) < now() - interval '90 seconds'
    and (select count(*) from call_participants cp
         where cp.call_id = cs.id and cp.joined_at is not null and cp.left_at is null) <= 1;
  update call_participants cp set left_at = coalesce(cp.left_at, now())
  from call_sessions cs
  where cs.id = cp.call_id and cs.status in ('ended', 'missed', 'rejected', 'cancelled')
    and cp.left_at is null and cs.ended_at is not null and cs.ended_at < now() - interval '5 minutes';
end $$;

create function public.heartbeat_call(p_call_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update call_participants set last_seen_at = now()
  where call_id = p_call_id and user_id = uid and left_at is null;
end $$;

create or replace function public.start_call(p_conversation_id uuid, p_kind text) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  conv conversations;
  other uuid;
  cid uuid;
  member uuid;
  members uuid[];
  cat text;
begin
  if coalesce(p_kind, '') not in ('voice', 'video') then perform private.fail('invalid', 'kind'); end if;
  perform private.expire_stale_calls();
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 9));

  select * into conv from conversations where id = p_conversation_id for update;
  if conv.id is null or not private.is_conversation_member(p_conversation_id) then
    perform private.fail('not_found');
  end if;
  if exists (
    select 1 from call_participants cp
    join call_sessions cs on cs.id = cp.call_id
    where cp.user_id = uid and cp.left_at is null and cs.status in ('ringing', 'active')
  ) then
    perform private.fail('busy');
  end if;

  if conv.kind = 'direct' then
    other := private.other_member(p_conversation_id, uid);
    if other is null or private.is_blocked(uid, other) then
      perform private.fail('not_allowed');
    end if;
    perform pg_advisory_xact_lock(hashtextextended(other::text, 9));
    if not exists (select 1 from user_profiles where user_id = other and status = 'active') then
      perform private.fail('not_allowed');
    end if;
    if not private.are_friends(uid, other) then
      if coalesce((select who_can_message <> 'everyone' from user_preferences where user_id = other), true) then
        perform private.fail('not_allowed');
      end if;
    end if;
    if exists (
      select 1 from call_participants cp
      join call_sessions cs on cs.id = cp.call_id
      where cp.user_id = other and cp.left_at is null and cs.status in ('ringing', 'active')
    ) then
      perform private.fail('busy');
    end if;
  end if;

  if exists (select 1 from call_sessions where conversation_id = p_conversation_id and status in ('ringing', 'active')) then
    perform private.fail('busy');
  end if;

  select coalesce(array_agg(cm.user_id order by cm.joined_at), '{}') into members
  from (
    select cm.user_id, cm.joined_at
    from conversation_members cm
    join user_profiles up on up.user_id = cm.user_id and up.status = 'active'
    where cm.conversation_id = p_conversation_id
      and cm.left_at is null
      and cm.user_id <> uid
      and not private.is_blocked(uid, cm.user_id)
      and not exists (
        select 1 from call_participants cp
        join call_sessions cs on cs.id = cp.call_id
        where cp.user_id = cm.user_id and cp.left_at is null and cs.status in ('ringing', 'active')
      )
    order by cm.joined_at asc
    limit 7
  ) cm;

  if coalesce(array_length(members, 1), 0) = 0 then
    perform private.fail('busy');
  end if;

  insert into call_sessions (conversation_id, started_by, kind, status)
  values (p_conversation_id, uid, p_kind, 'ringing')
  returning id into cid;

  insert into call_participants (call_id, user_id, joined_at, last_seen_at) values (cid, uid, now(), now());
  insert into call_participants (call_id, user_id) select cid, unnest(members);

  cat := case when conv.kind = 'direct' then 'messages' else 'group_messages' end;
  foreach member in array members loop
    perform private.notify(
      member, cat, 'call_incoming',
      jsonb_build_object('call_id', cid, 'conversation_id', p_conversation_id, 'kind', p_kind),
      'call:' || cid || ':' || member
    );
  end loop;

  return private.call_detail(cid, uid);
end $$;

create or replace function public.answer_call(p_call_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  cs call_sessions;
  joined_count int;
begin
  perform private.expire_stale_calls();
  select * into cs from call_sessions where id = p_call_id for update;
  if cs.id is null or private.is_blocked(uid, cs.started_by)
     or not exists (select 1 from call_participants cp
       where cp.call_id = p_call_id and cp.user_id = uid and cp.left_at is null) then
    perform private.fail('not_found');
  end if;
  if cs.status not in ('ringing', 'active') then
    perform private.fail('expired');
  end if;
  select count(*) into joined_count from call_participants
    where call_id = p_call_id and joined_at is not null and left_at is null;
  if joined_count >= 8 and not exists (select 1 from call_participants
      where call_id = p_call_id and user_id = uid and joined_at is not null and left_at is null) then
    perform private.fail('busy');
  end if;
  update call_participants
    set joined_at = coalesce(joined_at, now()), last_seen_at = now()
    where call_id = p_call_id and user_id = uid;
  if cs.status = 'ringing' then
    update call_sessions set status = 'active', answered_at = coalesce(answered_at, now()) where id = p_call_id;
  end if;
  return private.call_detail(p_call_id, uid);
end $$;

create or replace function public.reject_call(p_call_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  cs call_sessions;
  remaining_invitees int;
begin
  perform private.expire_stale_calls();
  select * into cs from call_sessions where id = p_call_id for update;
  if cs.id is null or uid = cs.started_by
     or not exists (select 1 from call_participants cp
       where cp.call_id = p_call_id and cp.user_id = uid and cp.joined_at is null and cp.left_at is null) then
    perform private.fail('not_found');
  end if;
  if cs.status not in ('ringing', 'active') then
    return;
  end if;
  update call_participants set left_at = now() where call_id = p_call_id and user_id = uid;
  if cs.status = 'ringing' then
    select count(*) into remaining_invitees
    from call_participants
    where call_id = p_call_id and user_id <> cs.started_by and left_at is null;
    if remaining_invitees = 0 then
      update call_sessions set status = 'rejected', ended_at = now() where id = p_call_id;
      update call_participants set left_at = coalesce(left_at, now()) where call_id = p_call_id and left_at is null;
    end if;
  end if;
end $$;

create or replace function public.end_call(p_call_id uuid, p_reason text default 'ended') returns void
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  cs call_sessions;
  active_count int;
  conv_kind text;
  final_status text;
  m uuid;
begin
  if coalesce(p_reason, 'ended') not in ('ended', 'missed') then perform private.fail('invalid', 'reason'); end if;
  perform private.expire_stale_calls();
  select * into cs from call_sessions where id = p_call_id for update;
  if cs.id is null
     or not exists (select 1 from call_participants cp
       where cp.call_id = p_call_id and cp.user_id = uid and cp.left_at is null) then
    perform private.fail('not_found');
  end if;
  if cs.status not in ('ringing', 'active') then
    return;
  end if;
  select kind into conv_kind from conversations where id = cs.conversation_id;

  if cs.status = 'ringing' and uid <> cs.started_by then
    perform public.reject_call(p_call_id);
    return;
  end if;

  update call_participants set left_at = coalesce(left_at, now())
    where call_id = p_call_id and user_id = uid;

  if cs.status = 'ringing' then
    final_status := case when p_reason = 'missed' then 'missed' else 'cancelled' end;
    update call_sessions set status = final_status, ended_at = coalesce(ended_at, now()) where id = p_call_id;
    if final_status = 'missed' then
      for m in select user_id from call_participants
        where call_id = p_call_id and user_id <> cs.started_by and joined_at is null and left_at is null
      loop
        perform private.notify(
          m,
          case when conv_kind = 'direct' then 'messages' else 'group_messages' end,
          'call_missed',
          jsonb_build_object('call_id', p_call_id, 'conversation_id', cs.conversation_id, 'kind', cs.kind, 'actor_id', cs.started_by),
          'cmiss:' || p_call_id || ':' || m
        );
      end loop;
    end if;
    update call_participants set left_at = coalesce(left_at, now())
      where call_id = p_call_id and left_at is null;
    return;
  end if;

  select count(*) into active_count from call_participants
    where call_id = p_call_id and joined_at is not null and left_at is null;
  if active_count <= 1 then
    update call_sessions set status = 'ended', ended_at = coalesce(ended_at, now()) where id = p_call_id;
    update call_participants set left_at = coalesce(left_at, now())
      where call_id = p_call_id and left_at is null;
  end if;
end $$;

create or replace function public.get_call(p_call_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); cs call_sessions;
begin
  perform private.expire_stale_calls();
  select * into cs from call_sessions where id = p_call_id;
  if cs.id is null or private.is_blocked(uid, cs.started_by)
     or not exists (select 1 from call_participants cp where cp.call_id = p_call_id and cp.user_id = uid) then
    perform private.fail('not_found');
  end if;
  return private.call_detail(p_call_id, uid);
end $$;

create or replace function public.call_history(p_limit int default 30, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  lim int := least(100, greatest(1, coalesce(p_limit, 30)));
  off int := greatest(0, coalesce(p_offset, 0));
begin
  perform private.expire_stale_calls();
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc, x.id desc)
    from (
      select cs.id, cs.created_at, jsonb_build_object(
        'id', cs.id,
        'conversation_id', cs.conversation_id,
        'conversation_kind', conv.kind,
        'title', case when conv.kind = 'direct'
          then (select first_name from user_profiles where user_id = private.other_member(conv.id, uid))
          when conv.kind = 'tribe' then (select name from tribes where id = conv.tribe_id)
          else conv.title end,
        'kind', cs.kind,
        'status', cs.status,
        'direction', case when cs.started_by = uid then 'outgoing' else 'incoming' end,
        'missed', cs.started_by <> uid and cp.joined_at is null and cs.status in ('missed', 'cancelled'),
        'duration_seconds', case when cp.joined_at is not null and cp.left_at is not null
          then greatest(0, extract(epoch from (cp.left_at - greatest(cp.joined_at, coalesce(cs.answered_at, cp.joined_at))))::int)
          when cs.answered_at is not null and cs.ended_at is not null
          then greatest(0, extract(epoch from (cs.ended_at - cs.answered_at))::int) else 0 end,
        'created_at', cs.created_at,
        'peer', case when conv.kind = 'direct' then private.person(private.other_member(conv.id, uid)) else private.person(cs.started_by) end,
        'participants_count', (select count(*) from call_participants p where p.call_id = cs.id)
      ) j
      from call_sessions cs
      join call_participants cp on cp.call_id = cs.id and cp.user_id = uid
      join conversations conv on conv.id = cs.conversation_id
      where cs.status not in ('ringing', 'active')
      order by cs.created_at desc, cs.id desc
      limit lim offset off
    ) x
  ), '[]'::jsonb);
end $$;

grant execute on function public.heartbeat_call(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tribeo-expire-calls', '* * * * *', 'select private.expire_stale_calls()');
  end if;
  if to_regclass('realtime.messages') is not null then
    execute 'alter table realtime.messages enable row level security';
    execute 'drop policy if exists tribeo_call_signal_read on realtime.messages';
    execute 'drop policy if exists tribeo_call_signal_send on realtime.messages';
    execute $p$
      create policy tribeo_call_signal_read on realtime.messages
      for select to authenticated
      using (
        realtime.topic() like 'call:%'
        and substring(realtime.topic() from 6) ~ '^[0-9a-fA-F-]{36}$'
        and exists (
          select 1 from public.call_participants cp
          join public.call_sessions cs on cs.id = cp.call_id
          where cp.call_id = substring(realtime.topic() from 6)::uuid
            and cp.user_id = auth.uid() and cp.left_at is null
            and cs.status in ('ringing', 'active')
        )
      )
    $p$;
    execute $p$
      create policy tribeo_call_signal_send on realtime.messages
      for insert to authenticated
      with check (
        realtime.topic() like 'call:%'
        and substring(realtime.topic() from 6) ~ '^[0-9a-fA-F-]{36}$'
        and exists (
          select 1 from public.call_participants cp
          join public.call_sessions cs on cs.id = cp.call_id
          where cp.call_id = substring(realtime.topic() from 6)::uuid
            and cp.user_id = auth.uid() and cp.joined_at is not null and cp.left_at is null
            and cs.status in ('ringing', 'active')
        )
      )
    $p$;
  end if;
end $$;
