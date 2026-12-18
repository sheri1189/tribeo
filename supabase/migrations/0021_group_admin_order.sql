create or replace function public.create_group(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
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
  if exists (select 1 from unnest(ids) m where not private.are_friends(uid, m)) then perform private.fail('not_allowed', 'member_ids'); end if;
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

create or replace function public.leave_group(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform 1 from conversations where id = p_id and kind = 'group' for update;
  update conversation_members m set left_at = now()
    where m.conversation_id = p_id and m.user_id = uid and m.left_at is null and exists (select 1 from conversations c where c.id = p_id and c.kind = 'group');
  if not found then perform private.fail('not_found'); end if;
  if not exists (select 1 from conversation_members where conversation_id = p_id and left_at is null and role = 'admin') then
    update conversation_members set role = 'admin' where (conversation_id, user_id) =
      (select conversation_id, user_id from conversation_members where conversation_id = p_id and left_at is null order by joined_at asc, user_id asc limit 1);
  end if;
end $$;
