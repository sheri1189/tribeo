-- 0014: direct, group and Tribe messaging.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'audio/mp4', 'audio/m4a',
  'audio/aac', 'audio/mpeg', 'application/pdf', 'text/plain', 'application/zip', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

/** Attachments live at "<conversation>/<sender>/<file>". */
create function private.chat_member(name text) returns boolean language sql stable security definer set search_path = public, private as $$
  select case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then private.is_conversation_member(((storage.foldername(name))[1])::uuid) else false end;
$$;
grant execute on function private.chat_member(text) to authenticated;

create policy chat_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and private.chat_member(name) and (storage.foldername(name))[2] = auth.uid()::text);
create policy chat_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat' and (storage.foldername(name))[2] = auth.uid()::text);
create policy chat_read on storage.objects for select to authenticated using (bucket_id = 'chat' and private.chat_member(name));

create function private.other_member(c uuid, u uuid) returns uuid language sql stable security definer set search_path = public as $$
  select case when split_part(direct_key, ':', 1)::uuid = u then split_part(direct_key, ':', 2)::uuid else split_part(direct_key, ':', 1)::uuid end
  from conversations where id = c and direct_key is not null;
$$;

/** Why the person may not write here, or null when they may. */
create function private.send_block(c uuid, u uuid) returns text language plpgsql stable security definer set search_path = public, private as $$
declare conv conversations; other uuid; audience text;
begin
  select * into conv from conversations where id = c;
  if conv.id is null or not exists (select 1 from conversation_members where conversation_id = c and user_id = u and left_at is null) then
    return 'not_found';
  end if;
  if conv.kind = 'direct' then
    other := private.other_member(c, u);
    if private.is_blocked(u, other) or not exists (select 1 from user_profiles where user_id = other and status = 'active') then return 'not_allowed'; end if;
    if not private.are_friends(u, other) then
      select who_can_message into audience from user_preferences where user_id = other;
      if audience <> 'everyone' then return 'not_allowed'; end if;
    end if;
  elsif conv.kind = 'tribe' then
    if private.role_rank(private.tribe_role(conv.tribe_id, u)) <
       (select case who_can_post when 'members' then 1 when 'moderators' then 2 else 3 end from tribes where id = conv.tribe_id and deleted_at is null) then
      return 'not_allowed';
    end if;
  end if;
  return null;
end $$;

create function public.open_direct(p_user uuid) returns uuid language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); k text := least(uid, p_user)::text || ':' || greatest(uid, p_user)::text; c uuid; audience text;
begin
  if p_user = uid or not exists (select 1 from user_profiles where user_id = p_user) or private.is_blocked(uid, p_user) then
    perform private.fail('not_found');
  end if;
  select id into c from conversations where direct_key = k;
  if c is null then
    if not private.are_friends(uid, p_user) then
      select who_can_message into audience from user_preferences where user_id = p_user;
      if not private.can_view_profile(uid, p_user) or audience <> 'everyone' then perform private.fail('not_allowed'); end if;
    end if;
    insert into conversations (kind, direct_key, created_by) values ('direct', k, uid) on conflict (direct_key) do nothing;
    select id into c from conversations where direct_key = k;
  end if;
  insert into conversation_members (conversation_id, user_id) values (c, uid), (c, p_user)
    on conflict (conversation_id, user_id) do update set left_at = null;
  return c;
end $$;

create function public.create_group(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); c uuid; ids uuid[];
begin
  select array_agg(distinct x::uuid) into ids from jsonb_array_elements_text(coalesce(p -> 'member_ids', '[]')) x where x::uuid <> uid;
  if char_length(trim(coalesce(p ->> 'title', ''))) not between 1 and 60 then perform private.fail('required', 'title'); end if;
  if char_length(p ->> 'description') > 300 then perform private.fail('invalid', 'description'); end if;
  if coalesce(array_length(ids, 1), 0) < 2 then perform private.fail('min_members', 'member_ids'); end if;
  if array_length(ids, 1) > 100 then perform private.fail('invalid', 'member_ids'); end if;
  if exists (select 1 from unnest(ids) m where not private.are_friends(uid, m)) then perform private.fail('not_allowed', 'member_ids'); end if;
  if nullif(p ->> 'picture_path', '') is not null and private.path_owner(p ->> 'picture_path') is distinct from uid then
    perform private.fail('invalid', 'picture_path');
  end if;
  insert into conversations (kind, title, description, picture_path, created_by, last_message_at)
  values ('group', trim(p ->> 'title'), nullif(trim(p ->> 'description'), ''), nullif(p ->> 'picture_path', ''), uid, now()) returning id into c;
  insert into conversation_members (conversation_id, user_id, role) values (c, uid, 'admin');
  insert into conversation_members (conversation_id, user_id) select c, unnest(ids);
  perform private.notify(m, 'group_messages', 'group_added', jsonb_build_object('conversation_id', c), 'gadd:' || c) from unnest(ids) m;
  return c;
end $$;

create function private.require_group_admin(c uuid, u uuid) returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not exists (select 1 from conversation_members m join conversations x on x.id = m.conversation_id
      where m.conversation_id = c and m.user_id = u and m.left_at is null and m.role = 'admin' and x.kind = 'group') then
    perform private.fail('not_allowed');
  end if;
end $$;

create function public.update_group(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform private.require_group_admin(p_id, uid);
  if char_length(trim(coalesce(p ->> 'title', ''))) not between 1 and 60 then perform private.fail('required', 'title'); end if;
  if char_length(p ->> 'description') > 300 then perform private.fail('invalid', 'description'); end if;
  update conversations set title = trim(p ->> 'title'), description = nullif(trim(p ->> 'description'), ''),
    picture_path = case when p ? 'picture_path' then nullif(p ->> 'picture_path', '') else picture_path end
  where id = p_id;
end $$;

create function public.add_group_members(p_id uuid, p_user_ids uuid[]) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); m uuid;
begin
  perform private.require_group_admin(p_id, uid);
  if coalesce(array_length(p_user_ids, 1), 0) > 50 then perform private.fail('invalid', 'member_ids'); end if;
  foreach m in array coalesce(p_user_ids, '{}') loop
    continue when not private.are_friends(uid, m);
    insert into conversation_members (conversation_id, user_id) values (p_id, m)
      on conflict (conversation_id, user_id) do update set left_at = null, joined_at = now() where conversation_members.left_at is not null;
    perform private.notify(m, 'group_messages', 'group_added', jsonb_build_object('conversation_id', p_id), 'gadd:' || p_id);
  end loop;
end $$;

create function public.set_group_member(p_id uuid, p_user uuid, p_action text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform private.require_group_admin(p_id, uid);
  if p_user = uid then perform private.fail('not_allowed'); end if;
  if p_action = 'remove' then update conversation_members set left_at = now() where conversation_id = p_id and user_id = p_user;
  elsif p_action in ('admin', 'member') then update conversation_members set role = p_action where conversation_id = p_id and user_id = p_user and left_at is null;
  else perform private.fail('invalid', 'action'); end if;
end $$;

create function public.leave_group(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update conversation_members m set left_at = now() from conversations c
    where c.id = m.conversation_id and c.kind = 'group' and m.conversation_id = p_id and m.user_id = uid and m.left_at is null;
  if not found then perform private.fail('not_found'); end if;
  -- Someone must be able to run the group.
  if not exists (select 1 from conversation_members where conversation_id = p_id and left_at is null and role = 'admin') then
    update conversation_members set role = 'admin' where (conversation_id, user_id) =
      (select conversation_id, user_id from conversation_members where conversation_id = p_id and left_at is null order by joined_at limit 1);
  end if;
end $$;

create function public.mute_conversation(p_id uuid, p_hours int) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update conversation_members set muted_until = case when p_hours is null then 'infinity'::timestamptz when p_hours <= 0 then null else now() + make_interval(hours => p_hours) end
    where conversation_id = p_id and user_id = uid;
  if not found then perform private.fail('not_found'); end if;
end $$;

create function private.preview(m messages) returns text language sql immutable as $$
  select case when m.deleted_at is not null then null else coalesce(left(m.body, 120), '') end;
$$;

create function private.conversation_card(c conversations, uid uuid) returns jsonb language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind,
    'title', case c.kind when 'direct' then o.first_name when 'tribe' then t.name else c.title end,
    'picture', case c.kind when 'tribe' then t.picture_path when 'group' then c.picture_path end,
    'other', case when c.kind = 'direct' then private.person(o.user_id) end,
    'muted', coalesce(me.muted_until > now(), false),
    'unread', (select count(*) from messages m where m.conversation_id = c.id and m.sender_id is distinct from uid and m.deleted_at is null
                 and m.created_at > coalesce(me.last_read_at, me.joined_at) and m.created_at >= me.joined_at),
    'last', (select jsonb_build_object('text', private.preview(m), 'kind', m.kind, 'at', m.created_at, 'mine', m.sender_id = uid,
                 'sender', (select first_name from user_profiles where user_id = m.sender_id))
             from messages m
             where m.conversation_id = c.id and m.created_at >= me.joined_at
               and not exists (select 1 from message_reads r where r.message_id = m.id and r.user_id = uid and r.hidden_at is not null)
             order by m.created_at desc limit 1))
  from conversation_members me
  left join tribes t on t.id = c.tribe_id
  left join user_profiles o on o.user_id = private.other_member(c.id, uid)
  where me.conversation_id = c.id and me.user_id = uid;
$$;

create function public.my_conversations(p_search text default null) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); q text := lower(nullif(trim(p_search), ''));
begin
  return coalesce((select jsonb_agg(x.card order by x.at desc) from (
    select private.conversation_card(c, uid) card, coalesce(c.last_message_at, c.created_at) at
    from conversations c join conversation_members m on m.conversation_id = c.id and m.user_id = uid and m.left_at is null
    where (c.kind <> 'direct' or (c.last_message_at is not null and not private.is_blocked(uid, private.other_member(c.id, uid))))
    ) x
    where q is null or strpos(lower(coalesce(x.card ->> 'title', '')), q) > 0
      or exists (select 1 from messages s where s.conversation_id = (x.card ->> 'id')::uuid and s.deleted_at is null and strpos(lower(coalesce(s.body, '')), q) > 0)), '[]');
end $$;

create function public.get_conversation(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, private as $$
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
    'show_typing', (select show_typing from user_preferences where user_id = uid),
    'my_role', (select role from conversation_members where conversation_id = p_id and user_id = uid),
    'members', coalesce((select jsonb_agg(private.person(m.user_id) || jsonb_build_object('role', m.role) order by m.joined_at)
      from conversation_members m where m.conversation_id = p_id and m.left_at is null), '[]'));
end $$;

create function public.send_message(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  c uuid := (p ->> 'conversation_id')::uuid;
  cid uuid := nullif(p ->> 'client_id', '')::uuid;
  v_kind text := coalesce(p ->> 'kind', 'text');
  v_body text := nullif(trim(p ->> 'body'), '');
  v_reply uuid := nullif(p ->> 'reply_to', '')::uuid;
  a jsonb := coalesce(p -> 'attachments', '[]');
  conv conversations; mid uuid; why text; member uuid; mentions uuid[];
begin
  if cid is not null then
    select id into mid from messages where sender_id = uid and client_id = cid;
    if mid is not null then return mid; end if;
  end if;
  why := private.send_block(c, uid);
  if why is not null then perform private.fail(why); end if;
  if v_kind not in ('text', 'image', 'video', 'voice', 'file') then perform private.fail('invalid', 'kind'); end if;
  if char_length(v_body) > 2000 then perform private.fail('invalid', 'body'); end if;
  if jsonb_array_length(a) > 10 then perform private.fail('invalid', 'attachments'); end if;
  if v_kind = 'text' and v_body is null then perform private.fail('required', 'body'); end if;
  if v_kind <> 'text' and jsonb_array_length(a) = 0 then perform private.fail('required', 'attachments'); end if;
  if exists (select 1 from jsonb_array_elements(a) x where x ->> 'path' not like c::text || '/' || uid::text || '/%') then
    perform private.fail('invalid', 'attachments');
  end if;
  if v_reply is not null and not exists (select 1 from messages where id = v_reply and conversation_id = c) then v_reply := null; end if;
  if (select count(*) from messages where sender_id = uid and created_at > now() - interval '1 minute') >= 60 then
    perform private.fail('rate_limited');
  end if;

  insert into messages (conversation_id, sender_id, kind, body, reply_to, client_id)
  values (c, uid, v_kind, v_body, v_reply, cid) returning id into mid;
  insert into message_attachments (message_id, path, mime_type, size_bytes, duration_seconds, file_name)
    select mid, x ->> 'path', x ->> 'mime_type', greatest(1, (x ->> 'size_bytes')::int), (x ->> 'duration_seconds')::int, left(x ->> 'file_name', 120)
    from jsonb_array_elements(a) x;
  update conversations set last_message_at = now() where id = c returning * into conv;
  update conversation_members set last_read_at = now() where conversation_id = c and user_id = uid;

  select coalesce(array_agg(x::uuid), '{}') into mentions from jsonb_array_elements_text(coalesce(p -> 'mentions', '[]')) x;
  for member in
    select m.user_id from conversation_members m
    where m.conversation_id = c and m.left_at is null and m.user_id <> uid and not private.is_blocked(uid, m.user_id)
      and (m.muted_until is null or m.muted_until < now() or m.user_id = any (mentions))
  loop
    perform private.notify(member,
      case when conv.kind = 'direct' then 'messages' else 'group_messages' end,
      case when member = any (mentions) then 'mention' else 'message' end,
      jsonb_build_object('conversation_id', c, 'preview', left(coalesce(v_body, ''), 80), 'kind', v_kind), 'msg:' || mid);
  end loop;
  return mid;
end $$;

create function public.list_messages(p_id uuid, p_before timestamptz default null, p_limit int default 30) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); joined timestamptz; out jsonb;
begin
  select joined_at into joined from conversation_members where conversation_id = p_id and user_id = uid and left_at is null;
  if joined is null then perform private.fail('not_found'); end if;

  insert into message_reads (message_id, user_id, delivered_at)
    select id, uid, now() from messages where conversation_id = p_id and sender_id is distinct from uid and created_at >= joined
    order by created_at desc limit 100
  on conflict (message_id, user_id) do update set delivered_at = coalesce(message_reads.delivered_at, now());

  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]') into out from (
    select m.created_at, jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'created_at', m.created_at, 'mine', m.sender_id = uid,
      'sender_id', m.sender_id, 'sender', (select first_name from user_profiles where user_id = m.sender_id),
      'body', case when m.deleted_at is null then m.body end,
      'deleted', m.deleted_at is not null, 'edited', m.edited_at is not null, 'automated', m.is_automated, 'client_id', m.client_id,
      'reply', (select jsonb_build_object('id', q.id, 'text', private.preview(q), 'sender', (select first_name from user_profiles where user_id = q.sender_id))
                from messages q where q.id = m.reply_to),
      'attachments', case when m.deleted_at is null then coalesce((select jsonb_agg(jsonb_build_object('path', path, 'mime_type', mime_type,
          'size_bytes', size_bytes, 'duration_seconds', duration_seconds, 'file_name', file_name)) from message_attachments where message_id = m.id), '[]') else '[]' end,
      'reactions', coalesce((select jsonb_agg(jsonb_build_object('emoji', emoji, 'count', n, 'mine', mine) order by emoji)
          from (select emoji, count(*) n, bool_or(user_id = uid) mine from message_reactions where message_id = m.id group by emoji) r), '[]'),
      -- Read receipts only from people who share them.
      'status', case when m.sender_id is distinct from uid then null
          when exists (select 1 from message_reads r join user_preferences pr on pr.user_id = r.user_id
                       where r.message_id = m.id and r.user_id <> uid and r.read_at is not null and pr.show_read_receipts) then 'read'
          when exists (select 1 from message_reads r where r.message_id = m.id and r.user_id <> uid and r.delivered_at is not null) then 'delivered'
          else 'sent' end) j
    from messages m
    where m.conversation_id = p_id and m.created_at >= joined and (p_before is null or m.created_at < p_before)
      and not exists (select 1 from message_reads r where r.message_id = m.id and r.user_id = uid and r.hidden_at is not null)
      and (m.sender_id is null or not private.is_blocked(uid, m.sender_id))
    order by m.created_at desc
    limit least(greatest(p_limit, 1), 100)) x;
  return out;
end $$;

create function public.mark_read(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update conversation_members set last_read_at = now() where conversation_id = p_id and user_id = uid and left_at is null;
  if not found then perform private.fail('not_found'); end if;
  insert into message_reads (message_id, user_id, delivered_at, read_at)
    select id, uid, now(), now() from messages where conversation_id = p_id and sender_id is distinct from uid
    order by created_at desc limit 100
  on conflict (message_id, user_id) do update set delivered_at = coalesce(message_reads.delivered_at, now()), read_at = coalesce(message_reads.read_at, now());
  update notifications set read_at = now() where user_id = uid and read_at is null and data ->> 'conversation_id' = p_id::text;
end $$;

create function public.edit_message(p_id uuid, p_body text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); v text := nullif(trim(p_body), '');
begin
  if v is null or char_length(v) > 2000 then perform private.fail('invalid', 'body'); end if;
  update messages set body = v, edited_at = now()
    where id = p_id and sender_id = uid and deleted_at is null and created_at > now() - interval '15 minutes'
      and private.is_conversation_member(conversation_id);
  if not found then perform private.fail('too_late'); end if;
end $$;

create function public.delete_message(p_id uuid, p_for_everyone boolean) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); m messages; t uuid;
begin
  select * into m from messages where id = p_id;
  if m.id is null or not private.is_conversation_member(m.conversation_id) then perform private.fail('not_found'); end if;
  if not p_for_everyone then
    insert into message_reads (message_id, user_id, hidden_at) values (p_id, uid, now())
      on conflict (message_id, user_id) do update set hidden_at = now();
    return;
  end if;
  select tribe_id into t from conversations where id = m.conversation_id;
  if not (m.sender_id = uid and m.created_at > now() - interval '1 hour') and not (t is not null and private.tribe_can(t, uid, 'remove_messages')) then
    perform private.fail('too_late');
  end if;
  update messages set deleted_at = now(), body = null where id = p_id;
  delete from message_reactions where message_id = p_id;
end $$;

/** Adds the reaction, or takes it back if it was already there. */
create function public.react_to_message(p_id uuid, p_emoji text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); m messages;
begin
  select * into m from messages where id = p_id and deleted_at is null;
  if m.id is null or not private.is_conversation_member(m.conversation_id) then perform private.fail('not_found'); end if;
  if coalesce(char_length(p_emoji), 0) not between 1 and 16 then perform private.fail('invalid', 'emoji'); end if;
  delete from message_reactions where message_id = p_id and user_id = uid and emoji = p_emoji;
  if not found then insert into message_reactions (message_id, user_id, emoji) values (p_id, uid, p_emoji); end if;
end $$;

grant execute on function
  public.open_direct(uuid), public.create_group(jsonb), public.update_group(uuid, jsonb), public.add_group_members(uuid, uuid[]),
  public.set_group_member(uuid, uuid, text), public.leave_group(uuid), public.mute_conversation(uuid, int), public.my_conversations(text),
  public.get_conversation(uuid), public.send_message(jsonb), public.list_messages(uuid, timestamptz, int), public.mark_read(uuid),
  public.edit_message(uuid, text), public.delete_message(uuid, boolean), public.react_to_message(uuid, text)
to authenticated;

-- Live updates on real Supabase; row level security decides who receives each row.
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['messages', 'message_reactions', 'notifications'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
