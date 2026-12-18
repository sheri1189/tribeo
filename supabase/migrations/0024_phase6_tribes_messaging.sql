alter table public.user_preferences
  add column if not exists who_can_add_groups text not null default 'friends'
  check (who_can_add_groups in ('everyone', 'friends', 'nobody'));

create or replace function public.save_preferences(p jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  begin
    update user_preferences set
      age_min = (p ->> 'age_min')::int,
      age_max = (p ->> 'age_max')::int,
      max_distance_km = (p ->> 'max_distance_km')::int,
      show_me = p ->> 'show_me',
      preferred_interest_ids = coalesce((
        select array_agg(i.id) from interests i
        where i.id::text in (select jsonb_array_elements_text(coalesce(p -> 'preferred_interest_ids', '[]')))
      ), '{}'),
      who_can_request = p ->> 'who_can_request',
      discoverable = (p ->> 'discoverable')::boolean,
      distance_visibility = p ->> 'distance_visibility',
      profile_visibility = p ->> 'profile_visibility',
      who_can_message = p ->> 'who_can_message',
      who_can_follow = p ->> 'who_can_follow',
      who_can_add_groups = coalesce(nullif(p ->> 'who_can_add_groups', ''), who_can_add_groups),
      show_online = (p ->> 'show_online')::boolean,
      show_last_seen = (p ->> 'show_last_seen')::boolean,
      show_read_receipts = coalesce((p ->> 'show_read_receipts')::boolean, show_read_receipts),
      show_typing = coalesce((p ->> 'show_typing')::boolean, show_typing)
    where user_id = uid;
  exception when check_violation or not_null_violation or invalid_text_representation then
    perform private.fail('invalid', 'preferences');
  end;
  perform private.advance(uid, 6);
end $$;

create or replace function public.create_group(p jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); c uuid; ids uuid[];
begin
  select array_agg(id order by ord) into ids from (
    select x::uuid id, min(ord) ord
    from jsonb_array_elements_text(coalesce(p -> 'member_ids', '[]')) with ordinality t(x, ord)
    where x::uuid <> uid
    group by x::uuid
  ) s;
  if char_length(trim(coalesce(p ->> 'title', ''))) not between 1 and 60 then perform private.fail('required', 'title'); end if;
  if char_length(p ->> 'description') > 300 then perform private.fail('invalid', 'description'); end if;
  if coalesce(array_length(ids, 1), 0) < 2 then perform private.fail('min_members', 'member_ids'); end if;
  if array_length(ids, 1) > 100 then perform private.fail('invalid', 'member_ids'); end if;
  if exists (
    select 1 from unnest(ids) m
    left join user_preferences pr on pr.user_id = m
    where private.is_blocked(uid, m)
       or coalesce(pr.who_can_add_groups, 'friends') = 'nobody'
       or (coalesce(pr.who_can_add_groups, 'friends') <> 'everyone' and not private.are_friends(uid, m))
  ) then perform private.fail('not_allowed', 'member_ids'); end if;
  if nullif(p ->> 'picture_path', '') is not null and private.path_owner(p ->> 'picture_path') is distinct from uid then
    perform private.fail('invalid', 'picture_path');
  end if;
  insert into conversations (kind, title, description, picture_path, created_by, last_message_at)
  values ('group', trim(p ->> 'title'), nullif(trim(p ->> 'description'), ''), nullif(p ->> 'picture_path', ''), uid, now()) returning id into c;
  insert into conversation_members (conversation_id, user_id, role, joined_at) values (c, uid, 'admin', now());
  insert into conversation_members (conversation_id, user_id, role, joined_at)
  select c, m, 'member', now() + (ord * interval '1 millisecond')
  from unnest(ids) with ordinality t(m, ord);
  perform private.notify(m, 'group_messages', 'group_added', jsonb_build_object('conversation_id', c), 'gadd:' || c) from unnest(ids) m;
  return c;
end $$;

create or replace function public.add_group_members(p_id uuid, p_user_ids uuid[]) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); m uuid; who text;
begin
  perform private.require_group_admin(p_id, uid);
  if coalesce(array_length(p_user_ids, 1), 0) > 50 then perform private.fail('invalid', 'member_ids'); end if;
  foreach m in array coalesce(p_user_ids, '{}') loop
    continue when m = uid or private.is_blocked(uid, m);
    select coalesce(who_can_add_groups, 'friends') into who from user_preferences where user_id = m;
    continue when who = 'nobody' or (who <> 'everyone' and not private.are_friends(uid, m));
    insert into conversation_members (conversation_id, user_id) values (p_id, m)
      on conflict (conversation_id, user_id) do update set left_at = null, joined_at = now() where conversation_members.left_at is not null;
    perform private.notify(m, 'group_messages', 'group_added', jsonb_build_object('conversation_id', p_id), 'gadd:' || p_id);
  end loop;
end $$;

create or replace function public.get_conversation(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); c conversations; other uuid; presence jsonb;
begin
  select * into c from conversations where id = p_id;
  if c.id is null or not private.is_conversation_member(p_id) then perform private.fail('not_found'); end if;
  if c.kind = 'direct' then
    other := private.other_member(p_id, uid);
    select jsonb_build_object(
      'online', pr.show_online and p.last_active_at > now() - interval '2 minutes',
      'last_seen', case when pr.show_last_seen then p.last_active_at end) into presence
    from user_profiles p join user_preferences pr on pr.user_id = p.user_id where p.user_id = other;
  end if;
  return private.conversation_card(c, uid) || coalesce(presence, '{}') || jsonb_build_object(
    'description', c.description, 'tribe_id', c.tribe_id,
    'can_send', private.send_block(p_id, uid) is null,
    'can_remove_messages', case when c.tribe_id is not null then private.tribe_can(c.tribe_id, uid, 'remove_messages') else false end,
    'can_edit_group', c.kind = 'group' and exists (
      select 1 from conversation_members m where m.conversation_id = c.id and m.user_id = uid and m.left_at is null and m.role = 'admin'
    ),
    'show_typing', coalesce((select show_typing from user_preferences where user_id = uid), true),
    'my_role', (select role from conversation_members where conversation_id = p_id and user_id = uid),
    'members', coalesce((select jsonb_agg(private.person(m.user_id) || jsonb_build_object('role', m.role) order by m.joined_at)
      from conversation_members m where m.conversation_id = p_id and m.left_at is null), '[]'));
end $$;

create function public.search_messages(p_id uuid, p_query text, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); joined timestamptz; q text := lower(nullif(trim(p_query), '')); out jsonb;
begin
  select joined_at into joined from conversation_members where conversation_id = p_id and user_id = uid and left_at is null;
  if joined is null then perform private.fail('not_found'); end if;
  if q is null then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]') into out from (
    select m.created_at, jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'created_at', m.created_at, 'mine', m.sender_id = uid,
      'sender_id', m.sender_id, 'sender', (select first_name from user_profiles where user_id = m.sender_id),
      'body', m.body,
      'deleted', false, 'edited', m.edited_at is not null, 'automated', m.is_automated, 'client_id', m.client_id,
      'reply', (select jsonb_build_object('id', q2.id, 'text', private.preview(q2), 'sender', (select first_name from user_profiles where user_id = q2.sender_id))
                from messages q2 where q2.id = m.reply_to),
      'attachments', coalesce((select jsonb_agg(jsonb_build_object('path', path, 'mime_type', mime_type,
          'size_bytes', size_bytes, 'duration_seconds', duration_seconds, 'file_name', file_name)) from message_attachments where message_id = m.id), '[]'),
      'reactions', coalesce((select jsonb_agg(jsonb_build_object('emoji', emoji, 'count', n, 'mine', mine) order by emoji)
          from (select emoji, count(*) n, bool_or(user_id = uid) mine from message_reactions where message_id = m.id group by emoji) r), '[]'),
      'status', case when m.sender_id is distinct from uid then null
          when exists (select 1 from message_reads r join user_preferences pr on pr.user_id = r.user_id
                       where r.message_id = m.id and r.user_id <> uid and r.read_at is not null and pr.show_read_receipts) then 'read'
          when exists (select 1 from message_reads r where r.message_id = m.id and r.user_id <> uid and r.delivered_at is not null) then 'delivered'
          else 'sent' end) j
    from messages m
    where m.conversation_id = p_id and m.created_at >= joined and m.deleted_at is null
      and not exists (select 1 from message_reads r where r.message_id = m.id and r.user_id = uid and r.hidden_at is not null)
      and (m.sender_id is null or not private.is_blocked(uid, m.sender_id))
      and (
        strpos(lower(coalesce(m.body, '')), q) > 0
        or exists (select 1 from message_attachments a where a.message_id = m.id and strpos(lower(coalesce(a.file_name, '')), q) > 0)
      )
    order by m.created_at desc
    limit least(greatest(p_limit, 1), 100)) x;
  return out;
end $$;

create or replace function public.get_tribe(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t tribes; role text; invited uuid;
begin
  select * into t from tribes where id = p_id and deleted_at is null;
  role := private.tribe_role(p_id, uid);
  select id into invited from tribe_invitations where tribe_id = p_id and user_id = uid and kind = 'invite' and status = 'pending';
  if t.id is null or (t.privacy = 'private' and role is null and invited is null) or private.is_blocked(uid, t.owner_id) then
    perform private.fail('not_found');
  end if;
  return private.tribe_summary(t, uid) || jsonb_build_object(
    'rules', t.rules, 'category_id', t.category_id, 'join_approval', t.join_approval, 'who_can_post', t.who_can_post,
    'who_can_invite', t.who_can_invite, 'invitation_id', invited,
    'requested', exists (select 1 from tribe_invitations where tribe_id = p_id and user_id = uid and kind = 'join_request' and status = 'pending'),
    'muted', coalesce((select muted from tribe_members where tribe_id = p_id and user_id = uid), false),
    'can_invite', private.can_invite(p_id, uid),
    'permissions', coalesce((select jsonb_agg(permission) from tribe_roles r where r.role = private.tribe_role(p_id, uid)), '[]'),
    'conversation_id', case when role is not null then (select id from conversations where tribe_id = p_id) end,
    'member_list', case when role is null then '[]'::jsonb else coalesce((
      select jsonb_agg(private.person(m.user_id) || jsonb_build_object('role', m.role) order by private.role_rank(m.role) desc, m.joined_at)
      from tribe_members m where m.tribe_id = p_id and not private.is_blocked(uid, m.user_id)), '[]') end,
    'join_requests', case when not private.tribe_can(p_id, uid, 'approve_members') then '[]'::jsonb else coalesce((
      select jsonb_agg(private.person(i.user_id) || jsonb_build_object('id', i.id) order by i.created_at)
      from tribe_invitations i where i.tribe_id = p_id and i.kind = 'join_request' and i.status = 'pending'), '[]') end,
    'shared_events', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'venue_name', e.venue_name, 'status', e.status) order by e.starts_at asc)
      from event_shares s join events e on e.id = s.event_id
      where s.tribe_id = p_id and e.status in ('active', 'full') and not private.is_blocked(uid, e.creator_id)), '[]'),
    'shared_table_talks', coalesce((
      select jsonb_agg(jsonb_build_object('id', tt.id, 'venue_name', tt.venue_name, 'starts_at', tt.starts_at, 'expires_at', tt.expires_at,
        'category', (select name from categories where id = tt.category_id), 'status', tt.status) order by tt.starts_at asc)
      from table_talk_audiences a join table_talks tt on tt.id = a.table_talk_id
      where a.kind = 'tribe' and a.ref_id = p_id and tt.status = 'active' and tt.expires_at > now() and not private.is_blocked(uid, tt.creator_id)), '[]'));
end $$;

create function public.my_shareable_to_tribe(p_tribe_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if private.tribe_role(p_tribe_id, uid) is null then perform private.fail('not_allowed'); end if;
  return jsonb_build_object(
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'starts_at', e.starts_at, 'venue_name', e.venue_name) order by e.starts_at asc)
      from events e
      where e.status in ('active', 'full') and e.ends_at > now()
        and (e.creator_id = uid or (e.visibility = 'public' and exists (select 1 from event_attendees ea where ea.event_id = e.id and ea.user_id = uid and ea.status = 'confirmed')))
      limit 30), '[]'),
    'table_talks', coalesce((
      select jsonb_agg(jsonb_build_object('id', tt.id, 'venue_name', tt.venue_name, 'starts_at', tt.starts_at,
        'category', (select name from categories where id = tt.category_id)) order by tt.starts_at asc)
      from table_talks tt
      where tt.creator_id = uid and tt.status = 'active' and tt.expires_at > now()
      limit 30), '[]'));
end $$;

create function public.share_to_tribe(p_tribe_id uuid, p_kind text, p_ref_id uuid) returns uuid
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
    perform private.notify(member, 'group_messages', 'message', jsonb_build_object('conversation_id', c, 'preview', left(label, 80), 'kind', 'text'), 'msg:' || mid);
  end loop;
  return c;
end $$;

grant execute on function
  public.search_messages(uuid, text, int),
  public.my_shareable_to_tribe(uuid),
  public.share_to_tribe(uuid, text, uuid)
to authenticated;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['conversation_members', 'tribes', 'tribe_members', 'tribe_invitations', 'community_posts', 'event_shares', 'table_talk_audiences'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
