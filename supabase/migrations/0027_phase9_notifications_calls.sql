alter table public.notifications
  add column if not exists in_app_visible boolean not null default true;

create index if not exists notifications_inbox_idx
  on public.notifications (user_id, created_at desc)
  where in_app_visible;

create index if not exists notifications_unread_visible_idx
  on public.notifications (user_id)
  where in_app_visible and read_at is null;

create or replace function private.in_quiet_hours(p_user uuid, p_at timestamptz default now()) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  s notification_settings;
  tz text;
  local_t time;
begin
  select * into s from notification_settings where user_id = p_user;
  if s.user_id is null or s.quiet_from is null or s.quiet_to is null or s.quiet_from = s.quiet_to then
    return false;
  end if;
  tz := coalesce(nullif(trim(s.timezone), ''), 'UTC');
  if not exists (select 1 from pg_timezone_names where name = tz) then
    tz := 'UTC';
  end if;
  local_t := (p_at at time zone tz)::time;
  if s.quiet_from < s.quiet_to then
    return local_t >= s.quiet_from and local_t < s.quiet_to;
  end if;
  return local_t >= s.quiet_from or local_t < s.quiet_to;
end $$;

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
  v_quiet boolean := false;
  v_tribe uuid;
begin
  if p_user is null or p_user is not distinct from auth.uid() then
    return;
  end if;

  if p_category = 'tribes' and p_data ? 'tribe_id' and p_type in ('tribe_activity', 'tribe_joined', 'tribe_join_request') then
    begin
      v_tribe := (p_data ->> 'tribe_id')::uuid;
      if exists (select 1 from tribe_members tm where tm.tribe_id = v_tribe and tm.user_id = p_user and tm.muted) then
        return;
      end if;
    exception when invalid_text_representation then
      null;
    end;
  end if;

  select np.in_app, np.push, np.email
    into v_in_app, v_push, v_email
  from notification_preferences np
  where np.user_id = p_user and np.category = p_category;

  v_in_app := coalesce(v_in_app, true);
  v_push := coalesce(v_push, true);
  v_email := coalesce(v_email, false);

  if not v_in_app and not v_push and not v_email then
    return;
  end if;

  insert into notifications (user_id, category, type, data, dedupe_key, in_app_visible, read_at)
  values (
    p_user,
    p_category,
    p_type,
    coalesce(p_data, '{}') || case when auth.uid() is not null then jsonb_build_object('actor_id', auth.uid()) else '{}'::jsonb end,
    p_dedupe,
    v_in_app,
    case when v_in_app then null else now() end
  )
  on conflict (user_id, dedupe_key) do nothing
  returning id into nid;

  if nid is null then
    return;
  end if;

  v_quiet := private.in_quiet_hours(p_user, now());
  if not v_quiet then
    if v_push then
      insert into notification_delivery_logs (notification_id, channel, status, attempts)
      values (nid, 'push', 'queued', 0)
      on conflict (notification_id, channel) do nothing;
    end if;
    if v_email then
      insert into notification_delivery_logs (notification_id, channel, status, attempts)
      values (nid, 'email', 'queued', 0)
      on conflict (notification_id, channel) do nothing;
    end if;
  end if;
end $$;

create or replace function public.join_tribe(p_id uuid) returns text
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t tribes; mod uuid;
begin
  select * into t from tribes where id = p_id and deleted_at is null and privacy = 'public' for update;
  if t.id is null or private.is_blocked(uid, t.owner_id) then perform private.fail('not_found'); end if;
  if private.tribe_role(p_id, uid) is not null then return 'joined'; end if;
  if not t.join_approval then
    perform private.tribe_join(p_id, uid);
    update tribe_invitations set status = 'accepted', responded_at = now() where tribe_id = p_id and user_id = uid and status = 'pending';
    for mod in select user_id from tribe_members where tribe_id = p_id and user_id <> uid and private.role_rank(role) >= 2 loop
      perform private.notify(mod, 'tribes', 'tribe_joined', jsonb_build_object('tribe_id', p_id), 'tjoined:' || p_id || ':' || uid || ':' || now()::date);
    end loop;
    return 'joined';
  end if;
  insert into tribe_invitations (tribe_id, user_id, kind) values (p_id, uid, 'join_request') on conflict do nothing;
  for mod in select user_id from tribe_members where tribe_id = p_id and private.role_rank(role) >= 2 loop
    perform private.notify(mod, 'tribes', 'tribe_join_request', jsonb_build_object('tribe_id', p_id), 'tjr:' || p_id || ':' || uid || ':' || now()::date);
  end loop;
  return 'requested';
end $$;

create or replace function public.set_tribe_role(p_id uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public, private as $$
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
  perform private.notify(p_user, 'tribes', 'tribe_role', jsonb_build_object('tribe_id', p_id, 'role', p_role), 'trole:' || p_id || ':' || p_user || ':' || p_role || ':' || now()::date);
end $$;

create or replace function public.share_to_tribe(p_tribe_id uuid, p_kind text, p_ref_id uuid) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  t tribes;
  c uuid;
  mid uuid;
  label text;
  ev events;
  tt table_talks;
  member uuid;
begin
  select * into t from tribes where id = p_tribe_id and deleted_at is null;
  if t.id is null or private.role_rank(private.tribe_role(p_tribe_id, uid)) <
     (case t.who_can_post when 'members' then 1 when 'moderators' then 2 else 3 end) then
    perform private.fail('not_allowed');
  end if;
  select id into c from conversations where tribe_id = p_tribe_id;
  if c is null then perform private.fail('not_found'); end if;
  if (select count(*) from messages where sender_id = uid and created_at > now() - interval '1 minute') >= 60 then
    perform private.fail('rate_limited');
  end if;
  if p_kind = 'event' then
    select * into ev from events where id = p_ref_id and status in ('active', 'full');
    if ev.id is null then perform private.fail('not_found'); end if;
    if ev.creator_id = uid then
      insert into event_shares (event_id, tribe_id) values (ev.id, p_tribe_id) on conflict do nothing;
    end if;
    label := ev.title || ' · ' || ev.venue_name;
  elsif p_kind = 'table_talk' then
    select * into tt from table_talks where id = p_ref_id and status = 'active' and expires_at > now();
    if tt.id is null then perform private.fail('not_found'); end if;
    if tt.creator_id = uid and not exists (select 1 from table_talk_audiences where table_talk_id = tt.id and kind = 'tribe' and ref_id = p_tribe_id) then
      insert into table_talk_audiences (table_talk_id, kind, ref_id) values (tt.id, 'tribe', p_tribe_id);
    end if;
    label := tt.venue_name || ': ' || tt.message;
  else
    perform private.fail('invalid', 'kind');
  end if;

  insert into messages (conversation_id, sender_id, kind, body)
  values (c, uid, 'text', left(label, 2000)) returning id into mid;
  update conversations set last_message_at = now() where id = c;
  update conversation_members set last_read_at = now() where conversation_id = c and user_id = uid;
  for member in
    select m.user_id from conversation_members m
    where m.conversation_id = c and m.left_at is null and m.user_id <> uid and not private.is_blocked(uid, m.user_id)
      and (m.muted_until is null or m.muted_until < now())
  loop
    perform private.notify(member, 'tribes', 'tribe_activity', jsonb_build_object('tribe_id', p_tribe_id, 'kind', p_kind, 'ref_id', p_ref_id), 'tact:' || p_tribe_id || ':' || p_kind || ':' || p_ref_id || ':' || member);
  end loop;
  return c;
end $$;

create or replace function public.mark_invitation_registered(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); inv invitations;
begin
  select * into inv from invitations where token = p_token for update;
  if inv.id is null or inv.sender_id = uid or inv.status <> 'sent' or inv.expires_at < now() then
    return;
  end if;
  update invitations set status = 'registered', accepted_by = coalesce(accepted_by, uid) where id = inv.id;
  insert into invitation_events (invitation_id, event) values (inv.id, 'registered');
  perform private.notify(inv.sender_id, 'friend_requests', 'invitation_registered', jsonb_build_object('invitation_id', inv.id), 'invreg:' || inv.id);
end $$;

create function public.send_system_announcement(p_title text, p_body text, p_user_ids uuid[] default null) returns int
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  v_title text := nullif(trim(p_title), '');
  v_body text := nullif(trim(p_body), '');
  target uuid;
  sent int := 0;
begin
  if not private.has_role(array['super_admin', 'admin']) then perform private.fail('not_allowed'); end if;
  if v_title is null or char_length(v_title) > 120 then perform private.fail('invalid', 'title'); end if;
  if v_body is null or char_length(v_body) > 500 then perform private.fail('invalid', 'body'); end if;
  for target in
    select u.user_id from user_profiles u
    where u.status = 'active' and u.user_id <> uid
      and (p_user_ids is null or u.user_id = any (p_user_ids))
  loop
    perform private.notify(target, 'system', 'system_announcement', jsonb_build_object('title', v_title, 'body', v_body), 'sys:' || md5(v_title || ':' || v_body) || ':' || current_date::text);
    sent := sent + 1;
  end loop;
  return sent;
end $$;

create function public.notification_unread_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from notifications where user_id = auth.uid() and in_app_visible and read_at is null;
$$$;

create function public.notifications_list(p_limit int default 30, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  lim int := least(100, greatest(1, coalesce(p_limit, 30)));
  off int := greatest(0, coalesce(p_offset, 0));
begin
  return coalesce((select jsonb_agg(x.j order by x.created_at desc) from (
    select n.created_at, jsonb_build_object(
      'id', n.id,
      'category', n.category,
      'type', n.type,
      'data', n.data,
      'read_at', n.read_at,
      'created_at', n.created_at,
      'actor', case when (n.data ->> 'actor_id') ~ '^[0-9a-f-]{36}$' then private.person((n.data ->> 'actor_id')::uuid) end,
      'target_title', coalesce(
        (select t.name from tribes t where t.id = nullif(n.data ->> 'tribe_id', '')::uuid),
        (select e.title from events e where e.id = nullif(n.data ->> 'event_id', '')::uuid),
        (select tt.venue_name from table_talks tt where tt.id = nullif(n.data ->> 'table_talk_id', '')::uuid),
        (select c.title from conversations c where c.id = nullif(n.data ->> 'conversation_id', '')::uuid),
        n.data ->> 'title'
      )
    ) j
    from notifications n
    where n.user_id = uid and n.in_app_visible
    order by n.created_at desc
    limit lim offset off
  ) x), '[]'::jsonb);
end $$;

create function public.mark_notification_read(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update notifications set read_at = coalesce(read_at, now()) where id = p_id and user_id = uid;
end $$;

create function public.mark_all_notifications_read() returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update notifications set read_at = now() where user_id = uid and in_app_visible and read_at is null;
end $$;

create function public.delete_notification(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from notifications where id = p_id and user_id = uid;
end $$;

create function public.get_notification_settings() returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  cats text[] := array['friend_requests', 'followers', 'messages', 'group_messages', 'tribes', 'events', 'referrals', 'table_talk', 'system'];
  c text;
  s notification_settings;
begin
  foreach c in array cats loop
    insert into notification_preferences (user_id, category) values (uid, c) on conflict do nothing;
  end loop;
  insert into notification_settings (user_id) values (uid) on conflict do nothing;
  select * into s from notification_settings where user_id = uid;

  return jsonb_build_object(
    'preferences', coalesce((
      select jsonb_agg(jsonb_build_object('category', np.category, 'push', np.push, 'in_app', np.in_app, 'email', np.email)
        order by array_position(cats, np.category))
      from notification_preferences np where np.user_id = uid
    ), '[]'::jsonb),
    'settings', jsonb_build_object(
      'sound_enabled', s.sound_enabled,
      'sound', s.sound,
      'quiet_from', case when s.quiet_from is not null then to_char(s.quiet_from, 'HH24:MI') end,
      'quiet_to', case when s.quiet_to is not null then to_char(s.quiet_to, 'HH24:MI') end,
      'timezone', s.timezone
    ),
    'muted_conversations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', conv.id,
        'kind', conv.kind,
        'title', coalesce(conv.title, (select up.first_name from user_profiles up where up.user_id = private.other_member(conv.id, uid))),
        'muted_until', cm.muted_until
      ) order by cm.joined_at desc)
      from conversation_members cm
      join conversations conv on conv.id = cm.conversation_id
      where cm.user_id = uid and cm.left_at is null and conv.kind <> 'tribe' and cm.muted_until > now()
    ), '[]'::jsonb),
    'muted_tribes', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by lower(t.name))
      from tribe_members tm join tribes t on t.id = tm.tribe_id
      where tm.user_id = uid and tm.muted and t.deleted_at is null
    ), '[]'::jsonb)
  );
end $$;

create function public.save_notification_settings(p jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  pref jsonb;
  v_cat text;
  v_sound text := coalesce(nullif(trim(coalesce(p #>> '{settings,sound}', p ->> 'sound', '')), ''), 'default');
  v_qf text := nullif(trim(coalesce(p #>> '{settings,quiet_from}', p ->> 'quiet_from', '')), '');
  v_qt text := nullif(trim(coalesce(p #>> '{settings,quiet_to}', p ->> 'quiet_to', '')), '');
  v_tz text := coalesce(nullif(trim(coalesce(p #>> '{settings,timezone}', p ->> 'timezone', '')), ''), 'UTC');
  t_qf time;
  t_qt time;
begin
  if v_sound not in ('default', 'chime', 'pop', 'bell', 'gentle') then
    perform private.fail('invalid', 'sound');
  end if;
  if char_length(v_tz) > 64 then
    perform private.fail('invalid', 'timezone');
  end if;
  if not exists (select 1 from pg_timezone_names where name = v_tz) then
    v_tz := 'UTC';
  end if;

  if (v_qf is null) <> (v_qt is null) then
    perform private.fail('invalid', 'quiet_from');
  end if;
  if v_qf is not null then
    begin
      t_qf := v_qf::time;
      t_qt := v_qt::time;
    exception when others then
      perform private.fail('invalid', 'quiet_from');
    end;
  end if;

  insert into notification_settings (user_id, sound_enabled, sound, quiet_from, quiet_to, timezone)
  values (
    uid,
    coalesce((coalesce(p #> '{settings,sound_enabled}', p -> 'sound_enabled'))::boolean, true),
    v_sound,
    t_qf,
    t_qt,
    v_tz
  )
  on conflict (user_id) do update set
    sound_enabled = excluded.sound_enabled,
    sound = excluded.sound,
    quiet_from = excluded.quiet_from,
    quiet_to = excluded.quiet_to,
    timezone = excluded.timezone;

  for pref in select * from jsonb_array_elements(coalesce(p -> 'preferences', '[]'::jsonb)) loop
    v_cat := pref ->> 'category';
    continue when coalesce(v_cat, '') not in ('friend_requests', 'followers', 'messages', 'group_messages', 'tribes', 'events', 'referrals', 'table_talk', 'system');
    insert into notification_preferences (user_id, category, push, in_app, email)
    values (
      uid,
      v_cat,
      coalesce((pref ->> 'push')::boolean, true),
      coalesce((pref ->> 'in_app')::boolean, true),
      coalesce((pref ->> 'email')::boolean, false)
    )
    on conflict (user_id, category) do update set
      push = excluded.push,
      in_app = excluded.in_app,
      email = excluded.email;
  end loop;
end $$;

create function public.unregister_push_device(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from notification_devices where user_id = uid and token = trim(coalesce(p_token, ''));
end $$;

create or replace function public.pending_push_deliveries(p_limit int default 100) returns jsonb
language sql security definer set search_path = public, private as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'log_id', l.id,
    'notification_id', n.id,
    'user_id', n.user_id,
    'category', n.category,
    'type', n.type,
    'data', n.data,
    'attempts', l.attempts,
    'sound_enabled', coalesce(ns.sound_enabled, true),
    'sound', coalesce(ns.sound, 'default'),
    'tokens', coalesce((select jsonb_agg(d.token) from notification_devices d where d.user_id = n.user_id), '[]'::jsonb)
  ) order by n.created_at), '[]'::jsonb)
  from (
    select l.* from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    where l.channel = 'push'
      and (l.status = 'queued' or (l.status = 'failed' and l.attempts < 3))
      and not private.in_quiet_hours(n.user_id, now())
    order by l.updated_at
    limit least(200, greatest(1, coalesce(p_limit, 100)))
  ) l
  join notifications n on n.id = l.notification_id
  left join notification_settings ns on ns.user_id = n.user_id;
$$$;

create or replace function public.mark_push_deliveries(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  item jsonb;
  ok boolean;
  err text;
  att int;
  bad text[];
begin
  for item in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    ok := coalesce((item ->> 'ok')::boolean, false);
    err := nullif(item ->> 'error', '');
    select attempts + 1 into att from notification_delivery_logs where id = (item ->> 'log_id')::uuid;
    update notification_delivery_logs set
      status = case when ok then 'sent' when coalesce(att, 1) >= 3 then 'dead' else 'failed' end,
      attempts = coalesce(att, attempts + 1),
      error = case when ok then null else left(err, 300) end,
      updated_at = now()
    where id = (item ->> 'log_id')::uuid;

    select coalesce(array_agg(x), '{}') into bad from jsonb_array_elements_text(coalesce(item -> 'bad_tokens', '[]'::jsonb)) x;
    if array_length(bad, 1) > 0 then
      delete from notification_devices where token = any (bad);
    end if;
  end loop;
end $$;

create function public.pending_email_deliveries(p_limit int default 100) returns jsonb
language sql security definer set search_path = public, private, auth as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'log_id', l.id,
    'notification_id', n.id,
    'user_id', n.user_id,
    'email', u.email,
    'first_name', up.first_name,
    'category', n.category,
    'type', n.type,
    'data', n.data,
    'attempts', l.attempts
  ) order by n.created_at), '[]'::jsonb)
  from (
    select l.* from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    where l.channel = 'email'
      and (l.status = 'queued' or (l.status = 'failed' and l.attempts < 3))
      and not private.in_quiet_hours(n.user_id, now())
    order by l.updated_at
    limit least(200, greatest(1, coalesce(p_limit, 100)))
  ) l
  join notifications n on n.id = l.notification_id
  join auth.users u on u.id = n.user_id
  left join user_profiles up on up.user_id = n.user_id
  where u.email is not null;
$$$;

create function public.mark_email_deliveries(p_results jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare item jsonb; ok boolean; err text; att int;
begin
  for item in select * from jsonb_array_elements(coalesce(p_results, '[]'::jsonb)) loop
    ok := coalesce((item ->> 'ok')::boolean, false);
    err := nullif(item ->> 'error', '');
    select attempts + 1 into att from notification_delivery_logs where id = (item ->> 'log_id')::uuid;
    update notification_delivery_logs set
      status = case when ok then 'sent' when coalesce(att, 1) >= 3 then 'dead' else 'failed' end,
      attempts = coalesce(att, attempts + 1),
      error = case when ok then null else left(err, 300) end,
      updated_at = now()
    where id = (item ->> 'log_id')::uuid;
  end loop;
end $$;

create function private.expire_stale_calls() returns void
language plpgsql security definer set search_path = public, private as $$
declare r record; m uuid;
begin
  for r in
    update call_sessions set status = 'missed', ended_at = now()
    where status = 'ringing' and created_at < now() - interval '45 seconds'
    returning id, conversation_id, started_by, kind
  loop
    update call_participants set left_at = coalesce(left_at, now()) where call_id = r.id and left_at is null;
    for m in
      select cp.user_id from call_participants cp
      where cp.call_id = r.id and cp.user_id <> r.started_by and cp.joined_at is null
    loop
      perform private.notify(
        m,
        case when (select kind from conversations where id = r.conversation_id) = 'direct' then 'messages' else 'group_messages' end,
        'call_missed',
        jsonb_build_object('call_id', r.id, 'conversation_id', r.conversation_id, 'kind', r.kind, 'actor_id', r.started_by),
        'cmiss:' || r.id || ':' || m
      );
    end loop;
  end loop;
end $$;

create function private.call_detail(p_call_id uuid, p_uid uuid) returns jsonb
language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object(
    'id', cs.id,
    'conversation_id', cs.conversation_id,
    'conversation_kind', conv.kind,
    'title', case when conv.kind = 'direct'
      then (select first_name from user_profiles where user_id = private.other_member(conv.id, p_uid))
      when conv.kind = 'tribe' then (select name from tribes where id = conv.tribe_id)
      else conv.title end,
    'started_by', cs.started_by,
    'kind', cs.kind,
    'status', cs.status,
    'created_at', cs.created_at,
    'answered_at', cs.answered_at,
    'ended_at', cs.ended_at,
    'participants', coalesce((
      select jsonb_agg(private.person(cp.user_id) || jsonb_build_object('joined_at', cp.joined_at, 'left_at', cp.left_at) order by cp.joined_at nulls last)
      from call_participants cp where cp.call_id = cs.id
    ), '[]'::jsonb)
  )
  from call_sessions cs
  join conversations conv on conv.id = cs.conversation_id
  where cs.id = p_call_id;
$$$;

create function public.start_call(p_conversation_id uuid, p_kind text) returns jsonb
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

  select * into conv from conversations where id = p_conversation_id for update;
  if conv.id is null or not private.is_conversation_member(p_conversation_id) then
    perform private.fail('not_found');
  end if;

  if conv.kind = 'direct' then
    other := private.other_member(p_conversation_id, uid);
    if other is null or private.is_blocked(uid, other) then
      perform private.fail('not_allowed');
    end if;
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
    order by cm.joined_at asc
    limit 7
  ) cm;

  if coalesce(array_length(members, 1), 0) = 0 then
    perform private.fail('not_allowed');
  end if;

  insert into call_sessions (conversation_id, started_by, kind, status)
  values (p_conversation_id, uid, p_kind, 'ringing')
  returning id into cid;

  insert into call_participants (call_id, user_id, joined_at) values (cid, uid, now());
  insert into call_participants (call_id, user_id) select cid, unnest(members);

  cat := case when conv.kind = 'direct' then 'messages' else 'group_messages' end;
  foreach member in array members loop
    continue when exists (select 1 from conversation_members cm where cm.conversation_id = p_conversation_id and cm.user_id = member and cm.muted_until > now());
    perform private.notify(
      member,
      cat,
      'call_incoming',
      jsonb_build_object('call_id', cid, 'conversation_id', p_conversation_id, 'kind', p_kind),
      'call:' || cid || ':' || member
    );
  end loop;

  return private.call_detail(cid, uid);
end $$;

create function public.answer_call(p_call_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  cs call_sessions;
  joined_count int;
begin
  perform private.expire_stale_calls();
  select * into cs from call_sessions where id = p_call_id for update;
  if cs.id is null or not private.is_conversation_member(cs.conversation_id) or private.is_blocked(uid, cs.started_by) then
    perform private.fail('not_found');
  end if;
  if cs.status not in ('ringing', 'active') then
    perform private.fail('expired');
  end if;

  select count(*) into joined_count from call_participants where call_id = p_call_id and joined_at is not null and left_at is null;
  if joined_count >= 8 and not exists (select 1 from call_participants where call_id = p_call_id and user_id = uid and joined_at is not null and left_at is null) then
    perform private.fail('busy');
  end if;

  insert into call_participants (call_id, user_id, joined_at, left_at)
  values (p_call_id, uid, now(), null)
  on conflict (call_id, user_id) do update set joined_at = coalesce(call_participants.joined_at, now()), left_at = null;

  if cs.status = 'ringing' then
    update call_sessions set status = 'active', answered_at = coalesce(answered_at, now()) where id = p_call_id;
  end if;

  return private.call_detail(p_call_id, uid);
end $$;

create function public.reject_call(p_call_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  cs call_sessions;
  remaining_invitees int;
begin
  select * into cs from call_sessions where id = p_call_id for update;
  if cs.id is null or not private.is_conversation_member(cs.conversation_id) then
    perform private.fail('not_found');
  end if;

  update call_participants set left_at = now() where call_id = p_call_id and user_id = uid;
  if cs.status = 'ringing' then
    select count(*) into remaining_invitees
    from call_participants
    where call_id = p_call_id and user_id <> cs.started_by and left_at is null;
    if remaining_invitees = 0 then
      update call_sessions set status = 'rejected', ended_at = now() where id = p_call_id;
    end if;
  end if;
end $$;

create function public.end_call(p_call_id uuid, p_reason text default 'ended') returns void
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
  select * into cs from call_sessions where id = p_call_id for update;
  if cs.id is null or not private.is_conversation_member(cs.conversation_id) then
    perform private.fail('not_found');
  end if;

  update call_participants set left_at = coalesce(left_at, now()) where call_id = p_call_id and user_id = uid;
  select kind into conv_kind from conversations where id = cs.conversation_id;

  if cs.status = 'ringing' and (uid = cs.started_by or p_reason = 'missed' or conv_kind = 'direct') then
    final_status := case when p_reason = 'missed' or uid = cs.started_by then 'missed' else 'ended' end;
    update call_sessions set status = final_status, ended_at = coalesce(ended_at, now()) where id = p_call_id;
    update call_participants set left_at = coalesce(left_at, now()) where call_id = p_call_id and left_at is null;
    if final_status = 'missed' then
      for m in select user_id from call_participants where call_id = p_call_id and user_id <> cs.started_by and joined_at is null loop
        perform private.notify(
          m,
          case when conv_kind = 'direct' then 'messages' else 'group_messages' end,
          'call_missed',
          jsonb_build_object('call_id', p_call_id, 'conversation_id', cs.conversation_id, 'kind', cs.kind),
          'cmiss:' || p_call_id || ':' || m
        );
      end loop;
    end if;
    return;
  end if;

  select count(*) into active_count from call_participants where call_id = p_call_id and joined_at is not null and left_at is null;
  if active_count <= 1 and cs.status = 'active' then
    update call_sessions set status = 'ended', ended_at = coalesce(ended_at, now()) where id = p_call_id;
    update call_participants set left_at = coalesce(left_at, now()) where call_id = p_call_id and left_at is null;
  end if;
end $$;

create function public.get_call(p_call_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); cs call_sessions;
begin
  perform private.expire_stale_calls();
  select * into cs from call_sessions where id = p_call_id;
  if cs.id is null or not private.is_conversation_member(cs.conversation_id) or private.is_blocked(uid, cs.started_by) then
    perform private.fail('not_found');
  end if;
  return private.call_detail(p_call_id, uid);
end $$;

create function public.incoming_calls() returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform private.expire_stale_calls();
  return coalesce((
    select jsonb_agg(private.call_detail(cs.id, uid) order by cs.created_at desc)
    from call_sessions cs
    join call_participants cp on cp.call_id = cs.id and cp.user_id = uid
    where cs.status = 'ringing'
      and cs.started_by <> uid
      and cp.left_at is null
      and cp.joined_at is null
      and not private.is_blocked(uid, cs.started_by)
  ), '[]'::jsonb);
end $$;

create function public.call_history(p_limit int default 30, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  lim int := least(100, greatest(1, coalesce(p_limit, 30)));
  off int := greatest(0, coalesce(p_offset, 0));
begin
  perform private.expire_stale_calls();
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc)
    from (
      select cs.created_at, jsonb_build_object(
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
        'missed', cs.status = 'missed' or (cs.status = 'rejected' and cs.started_by <> uid),
        'duration_seconds', case when cs.answered_at is not null and cs.ended_at is not null
          then greatest(0, extract(epoch from (cs.ended_at - cs.answered_at))::int) else 0 end,
        'created_at', cs.created_at,
        'peer', case when conv.kind = 'direct' then private.person(private.other_member(conv.id, uid)) else private.person(cs.started_by) end,
        'participants_count', (select count(*) from call_participants cp where cp.call_id = cs.id)
      ) j
      from call_sessions cs
      join call_participants cp on cp.call_id = cs.id and cp.user_id = uid
      join conversations conv on conv.id = cs.conversation_id
      where not private.is_blocked(uid, cs.started_by)
      order by cs.created_at desc
      limit lim offset off
    ) x
  ), '[]'::jsonb);
end $$;

create or replace function public.save_event(p jsonb, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  publish boolean := coalesce((p ->> 'publish')::boolean, false);
  v_start timestamptz := (p ->> 'starts_at')::timestamptz;
  v_end timestamptz := (p ->> 'ends_at')::timestamptz;
  v_close timestamptz := coalesce(nullif(p ->> 'registration_closes_at', '')::timestamptz, (p ->> 'starts_at')::timestamptz);
  v_seats int := (p ->> 'total_seats')::int;
  v_vis text := coalesce(nullif(p ->> 'visibility', ''), 'public');
  v_lat float8 := round((p ->> 'latitude')::numeric, 2)::float8;
  v_lng float8 := round((p ->> 'longitude')::numeric, 2)::float8;
  v_cost numeric := nullif(trim(coalesce(p ->> 'cost_amount', '')), '')::numeric;
  v_curr char(3) := upper(coalesce(nullif(trim(coalesce(p ->> 'cost_currency', '')), ''), 'USD'));
  v_status text;
  old events;
  eid uuid;
  f uuid;
  a uuid;
  tm record;
begin
  if char_length(trim(coalesce(p ->> 'title', ''))) not between 3 and 80 then perform private.fail('invalid', 'title'); end if;
  if nullif(p ->> 'category_id', '') is null then perform private.fail('required', 'category_id'); end if;
  if char_length(trim(coalesce(p ->> 'description', ''))) not between 1 and 1000 then perform private.fail('invalid', 'description'); end if;
  if v_start is null or v_start < now() then perform private.fail('invalid', 'date'); end if;
  if v_end is null or v_end <= v_start then perform private.fail('invalid', 'end_time'); end if;
  if v_close > v_start then perform private.fail('invalid', 'closes_date'); end if;
  if char_length(trim(coalesce(p ->> 'venue_name', ''))) not between 1 and 120 then perform private.fail('required', 'venue_name'); end if;
  if p ->> 'latitude' is null or p ->> 'longitude' is null then perform private.fail('required', 'place'); end if;
  if v_seats is null or v_seats not between 1 and 500 then perform private.fail('invalid', 'total_seats'); end if;
  if v_vis not in ('public', 'friends', 'tribes', 'invite') then perform private.fail('invalid', 'visibility'); end if;
  if v_cost is not null and v_cost < 0 then perform private.fail('invalid', 'cost_amount'); end if;
  if nullif(p ->> 'cover_path', '') is not null and private.path_owner(p ->> 'cover_path') is distinct from uid then perform private.fail('invalid', 'cover_path'); end if;

  if p_id is null then
    if (select count(*) from events where creator_id = uid and created_at > now() - interval '24 hours') >= 10 then perform private.fail('rate_limited'); end if;
    insert into events (creator_id, title, category_id, description, starts_at, ends_at, registration_closes_at, venue_name, latitude, longitude, total_seats)
    values (uid, trim(p ->> 'title'), (p ->> 'category_id')::uuid, trim(p ->> 'description'), v_start, v_end, v_close, trim(p ->> 'venue_name'),
      v_lat, v_lng, v_seats) returning id into eid;
  else
    select * into old from events where id = p_id and creator_id = uid for update;
    if old.id is null or old.status not in ('draft', 'active', 'full') then perform private.fail('not_found'); end if;
    if v_seats < old.confirmed_count then perform private.fail('invalid', 'total_seats'); end if;
    eid := p_id;
  end if;

  update events set
    title = trim(p ->> 'title'),
    category_id = (p ->> 'category_id')::uuid,
    description = trim(p ->> 'description'),
    cover_path = nullif(p ->> 'cover_path', ''),
    starts_at = v_start,
    ends_at = v_end,
    registration_closes_at = v_close,
    venue_name = trim(p ->> 'venue_name'),
    address = nullif(trim(p ->> 'address'), ''),
    latitude = v_lat,
    longitude = v_lng,
    total_seats = v_seats,
    waitlist_enabled = coalesce((p ->> 'waitlist_enabled')::boolean, false),
    visibility = v_vis,
    cost_amount = v_cost,
    cost_currency = case when v_cost is not null then v_curr end,
    instructions = nullif(trim(p ->> 'instructions'), ''),
    allow_referrals = coalesce((p ->> 'allow_referrals')::boolean, false),
    status = case when status = 'draft' and not publish then 'draft' when confirmed_count >= v_seats then 'full' else 'active' end
  where id = eid
  returning status into v_status;

  delete from event_shares where event_id = eid;
  insert into event_shares (event_id, tribe_id)
    select eid, t::uuid from jsonb_array_elements_text(coalesce(p -> 'tribe_ids', '[]')) t where private.tribe_role(t::uuid, uid) is not null
  on conflict do nothing;
  insert into event_shares (event_id, community_id)
    select eid, c::uuid from jsonb_array_elements_text(coalesce(p -> 'community_ids', '[]')) c
    where exists (select 1 from community_members cm where cm.community_id = c::uuid and cm.user_id = uid)
  on conflict do nothing;

  if v_status in ('active', 'full') then
    for f in select x::uuid from jsonb_array_elements_text(coalesce(p -> 'friend_ids', '[]')) x loop
      continue when f = uid or not private.are_friends(uid, f);
      insert into event_invitations (event_id, inviter_id, invitee_id) values (eid, uid, f) on conflict do nothing;
      if found then
        perform private.notify(f, 'events', 'event_invite', jsonb_build_object('event_id', eid), 'einv:' || eid || ':' || f);
      end if;
    end loop;

    for tm in
      select distinct s.tribe_id, m.user_id
      from event_shares s
      join tribe_members m on m.tribe_id = s.tribe_id and not m.muted
      where s.event_id = eid and s.tribe_id is not null and m.user_id <> uid and not private.is_blocked(uid, m.user_id)
    loop
      perform private.notify(tm.user_id, 'tribes', 'tribe_activity', jsonb_build_object('tribe_id', tm.tribe_id, 'kind', 'event', 'ref_id', eid), 'tevt:' || tm.tribe_id || ':' || eid || ':' || tm.user_id);
    end loop;

    if p_id is not null and old.status in ('active', 'full') then
      for a in select user_id from event_attendees where event_id = eid and status = 'confirmed' loop
        perform private.notify(a, 'events', 'event_updated', jsonb_build_object('event_id', eid), 'eupd:' || eid || ':' || extract(epoch from now())::bigint::text);
      end loop;
    end if;
  end if;

  perform private.fill_from_waitlist(eid);
  return eid;
end $$;

grant execute on function
  public.send_system_announcement(text, text, uuid[]),
  public.notification_unread_count(),
  public.notifications_list(int, int),
  public.mark_notification_read(uuid),
  public.mark_all_notifications_read(),
  public.delete_notification(uuid),
  public.get_notification_settings(),
  public.save_notification_settings(jsonb),
  public.unregister_push_device(text),
  public.start_call(uuid, text),
  public.answer_call(uuid),
  public.reject_call(uuid),
  public.end_call(uuid, text),
  public.get_call(uuid),
  public.incoming_calls(),
  public.call_history(int, int)
to authenticated;

grant execute on function
  public.pending_email_deliveries(int),
  public.mark_email_deliveries(jsonb)
to service_role;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['call_sessions', 'call_participants'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
