-- 0013: Tribes and communities.

-- Pictures of Tribes, groups and events. Readable by signed-in users; you can only write under your own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy media_upload on storage.objects for insert to authenticated with check (bucket_id = 'media' and private.owns_path(name));
create policy media_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and private.owns_path(name));
create policy media_read on storage.objects for select to authenticated using (bucket_id = 'media');

create function private.tribe_role(t uuid, u uuid) returns text language sql stable security definer set search_path = public as $$
  select m.role from tribe_members m join tribes x on x.id = m.tribe_id where m.tribe_id = t and m.user_id = u and x.deleted_at is null;
$$;

create function private.tribe_can(t uuid, u uuid, perm text) returns boolean language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from tribe_roles where role = private.tribe_role(t, u) and permission = perm);
$$;

create function private.role_rank(r text) returns int language sql immutable as $$
  select case r when 'owner' then 4 when 'admin' then 3 when 'moderator' then 2 when 'member' then 1 else 0 end;
$$;

/** Membership and the Tribe chat always change together. */
create function private.tribe_join(t uuid, u uuid, r text default 'member') returns void language plpgsql security definer set search_path = public as $$
begin
  insert into tribe_members (tribe_id, user_id, role) values (t, u, r) on conflict do nothing;
  insert into conversation_members (conversation_id, user_id, role)
    select id, u, case when r in ('owner', 'admin') then 'admin' else 'member' end from conversations where tribe_id = t
  on conflict (conversation_id, user_id) do update set left_at = null, joined_at = now();
end $$;

create function private.tribe_leave(t uuid, u uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from tribe_members where tribe_id = t and user_id = u;
  update conversation_members set left_at = now() where user_id = u and conversation_id = (select id from conversations where tribe_id = t);
end $$;

create function private.check_tribe(uid uuid, p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
begin
  if char_length(trim(coalesce(p ->> 'name', ''))) not between 3 and 40 then perform private.fail('invalid', 'name'); end if;
  if char_length(p ->> 'description') > 500 then perform private.fail('invalid', 'description'); end if;
  if char_length(p ->> 'rules') > 800 then perform private.fail('invalid', 'rules'); end if;
  if coalesce(p ->> 'privacy', '') not in ('public', 'private') then perform private.fail('required', 'privacy'); end if;
  if coalesce(p ->> 'who_can_post', 'members') not in ('members', 'moderators', 'admins') then perform private.fail('invalid', 'who_can_post'); end if;
  if coalesce(p ->> 'who_can_invite', 'admins') not in ('members', 'moderators', 'admins') then perform private.fail('invalid', 'who_can_invite'); end if;
  if nullif(p ->> 'picture_path', '') is not null and private.path_owner(p ->> 'picture_path') is distinct from uid then
    -- A picture somebody else in the Tribe uploaded may be kept.
    if not exists (select 1 from tribes where picture_path = p ->> 'picture_path') then perform private.fail('invalid', 'picture_path'); end if;
  end if;
end $$;

/** May this person invite others? Depends on the Tribe's "who can invite" setting. */
create function private.can_invite(t uuid, u uuid) returns boolean language sql stable security definer set search_path = public, private as $$
  select coalesce(private.role_rank(private.tribe_role(t, u)) >=
    (select case who_can_invite when 'members' then 1 when 'moderators' then 2 else 3 end from tribes where id = t), false);
$$;

create function private.invite_friends(t uuid, uid uuid, ids uuid[]) returns int language plpgsql security definer set search_path = public, private as $$
declare f uuid; sent int := 0;
begin
  foreach f in array coalesce(ids, '{}') loop
    continue when not private.are_friends(uid, f) or private.tribe_role(t, f) is not null;
    insert into tribe_invitations (tribe_id, user_id, invited_by, kind) values (t, f, uid, 'invite')
      on conflict do nothing;
    if found then
      sent := sent + 1;
      perform private.notify(f, 'tribes', 'tribe_invite', jsonb_build_object('tribe_id', t), 'tinv:' || t || ':' || f || ':' || now()::date);
    end if;
  end loop;
  return sent;
end $$;

create function public.create_tribe(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t uuid;
begin
  perform private.check_tribe(uid, p);
  if (select count(*) from tribes where owner_id = uid and created_at > now() - interval '24 hours') >= 5 then perform private.fail('rate_limited'); end if;
  insert into tribes (owner_id, name, description, rules, privacy, category_id, picture_path, join_approval, who_can_post, who_can_invite)
  values (uid, trim(p ->> 'name'), nullif(trim(p ->> 'description'), ''), nullif(trim(p ->> 'rules'), ''), p ->> 'privacy',
    nullif(p ->> 'category_id', '')::uuid, nullif(p ->> 'picture_path', ''), coalesce((p ->> 'join_approval')::boolean, true),
    coalesce(p ->> 'who_can_post', 'members'), coalesce(p ->> 'who_can_invite', 'admins'))
  returning id into t;
  insert into conversations (kind, tribe_id, created_by) values ('tribe', t, uid);
  perform private.tribe_join(t, uid, 'owner');
  perform private.invite_friends(t, uid, array(select jsonb_array_elements_text(coalesce(p -> 'friend_ids', '[]'))::uuid));
  return t;
end $$;

create function public.update_tribe(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if not private.tribe_can(p_id, uid, 'edit_tribe') then perform private.fail('not_allowed'); end if;
  perform private.check_tribe(uid, p);
  update tribes set name = trim(p ->> 'name'), description = nullif(trim(p ->> 'description'), ''), rules = nullif(trim(p ->> 'rules'), ''),
    privacy = p ->> 'privacy', category_id = nullif(p ->> 'category_id', '')::uuid, picture_path = nullif(p ->> 'picture_path', ''),
    join_approval = coalesce((p ->> 'join_approval')::boolean, true), who_can_post = coalesce(p ->> 'who_can_post', 'members'),
    who_can_invite = coalesce(p ->> 'who_can_invite', 'admins')
  where id = p_id;
end $$;

create function public.delete_tribe(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if not private.tribe_can(p_id, uid, 'delete_tribe') then perform private.fail('not_allowed'); end if;
  update tribes set deleted_at = now() where id = p_id;
  update conversation_members set left_at = now() where conversation_id = (select id from conversations where tribe_id = p_id);
  update tribe_invitations set status = 'cancelled' where tribe_id = p_id and status = 'pending';
end $$;

create function private.tribe_summary(t tribes, uid uuid) returns jsonb language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'description', t.description, 'privacy', t.privacy, 'picture', t.picture_path,
    'category', (select name from categories where id = t.category_id),
    'members', (select count(*) from tribe_members where tribe_id = t.id),
    'role', private.tribe_role(t.id, uid));
$$;

/** The caller's Tribes and open invitations, plus public Tribes that match the search. */
create function public.tribes_home(p_search text default null) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); q text := lower(nullif(trim(p_search), ''));
begin
  return jsonb_build_object(
    'mine', coalesce((select jsonb_agg(private.tribe_summary(t, uid) order by lower(t.name)) from tribes t
      join tribe_members m on m.tribe_id = t.id and m.user_id = uid
      where t.deleted_at is null and (q is null or strpos(lower(t.name), q) > 0)), '[]'),
    'invitations', coalesce((select jsonb_agg(private.tribe_summary(t, uid) || jsonb_build_object('invitation_id', i.id,
        'invited_by', (select first_name from user_profiles where user_id = i.invited_by)) order by i.created_at desc)
      from tribe_invitations i join tribes t on t.id = i.tribe_id
      where i.user_id = uid and i.kind = 'invite' and i.status = 'pending' and t.deleted_at is null), '[]'),
    'discover', coalesce((select jsonb_agg(x.s) from (
      select private.tribe_summary(t, uid) s from tribes t
      where t.deleted_at is null and t.privacy = 'public' and private.tribe_role(t.id, uid) is null
        and not private.is_blocked(uid, t.owner_id)
        and (q is null or strpos(lower(t.name || ' ' || coalesce(t.description, '')), q) > 0)
      order by (select count(*) from tribe_members where tribe_id = t.id) desc, t.created_at desc limit 30) x), '[]'));
end $$;

create function public.get_tribe(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, private as $$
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
      from tribe_invitations i where i.tribe_id = p_id and i.kind = 'join_request' and i.status = 'pending'), '[]') end);
end $$;

/** Returns 'joined' or 'requested'. */
create function public.join_tribe(p_id uuid) returns text language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t tribes; mod uuid;
begin
  select * into t from tribes where id = p_id and deleted_at is null and privacy = 'public';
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

create function public.invite_to_tribe(p_id uuid, p_user_ids uuid[]) returns int language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if not private.can_invite(p_id, uid) then perform private.fail('not_allowed'); end if;
  if coalesce(array_length(p_user_ids, 1), 0) > 50 then perform private.fail('invalid', 'friend_ids'); end if;
  return private.invite_friends(p_id, uid, p_user_ids);
end $$;

/** Answers an invitation (the invitee) or a join request (someone who may approve members). */
create function public.respond_tribe_invitation(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); i tribe_invitations;
begin
  select * into i from tribe_invitations where id = p_id and status = 'pending' for update;
  if i.id is null
     or (i.kind = 'invite' and i.user_id <> uid)
     or (i.kind = 'join_request' and not private.tribe_can(i.tribe_id, uid, 'approve_members'))
     or exists (select 1 from tribes where id = i.tribe_id and deleted_at is not null) then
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

create function public.leave_tribe(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); role text := private.tribe_role(p_id, uid);
begin
  if role is null then perform private.fail('not_found'); end if;
  if role = 'owner' then perform private.fail('owner_cannot_leave'); end if;
  perform private.tribe_leave(p_id, uid);
end $$;

create function public.remove_tribe_member(p_id uuid, p_user uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if not private.tribe_can(p_id, uid, 'remove_members') or private.role_rank(private.tribe_role(p_id, p_user)) >= private.role_rank(private.tribe_role(p_id, uid)) then
    perform private.fail('not_allowed');
  end if;
  perform private.tribe_leave(p_id, p_user);
end $$;

/** Owner only. Giving someone 'owner' hands the Tribe over and makes the old owner an admin. */
create function public.set_tribe_role(p_id uuid, p_user uuid, p_role text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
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

create function public.mute_tribe(p_id uuid, p_muted boolean) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update tribe_members set muted = p_muted where tribe_id = p_id and user_id = uid;
  if not found then perform private.fail('not_found'); end if;
  update conversation_members set muted_until = case when p_muted then 'infinity'::timestamptz end
    where user_id = uid and conversation_id = (select id from conversations where tribe_id = p_id);
end $$;

-- Communities: open groups with a shared board. ------------------------------------------------------------

create function public.communities_list(p_search text default null) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); q text := lower(nullif(trim(p_search), ''));
begin
  return coalesce((select jsonb_agg(x.c order by x.joined desc, x.n desc, x.name) from (
    select c.name, m.user_id is not null joined, (select count(*) from community_members where community_id = c.id) n,
      jsonb_build_object('id', c.id, 'name', c.name, 'description', c.description, 'city', (select name from cities where id = c.city_id),
        'members', (select count(*) from community_members where community_id = c.id), 'joined', m.user_id is not null) c
    from communities c left join community_members m on m.community_id = c.id and m.user_id = uid
    where q is null or strpos(lower(c.name), q) > 0
    limit 100) x), '[]');
end $$;

create function public.create_community(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); c uuid;
begin
  if char_length(trim(coalesce(p ->> 'name', ''))) not between 3 and 60 then perform private.fail('invalid', 'name'); end if;
  if char_length(p ->> 'description') > 500 then perform private.fail('invalid', 'description'); end if;
  if exists (select 1 from communities where lower(name) = lower(trim(p ->> 'name'))) then perform private.fail('taken', 'name'); end if;
  if (select count(*) from communities where created_by = uid and created_at > now() - interval '24 hours') >= 3 then perform private.fail('rate_limited'); end if;
  insert into communities (name, description, city_id, created_by)
  values (trim(p ->> 'name'), nullif(trim(p ->> 'description'), ''), nullif(p ->> 'city_id', '')::uuid, uid) returning id into c;
  insert into community_members (community_id, user_id) values (c, uid);
  return c;
end $$;

create function public.set_community_membership(p_id uuid, p_join boolean) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if not exists (select 1 from communities where id = p_id) then perform private.fail('not_found'); end if;
  if p_join then insert into community_members (community_id, user_id) values (p_id, uid) on conflict do nothing;
  else delete from community_members where community_id = p_id and user_id = uid; end if;
end $$;

create function public.community_detail(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); c communities;
begin
  select * into c from communities where id = p_id;
  if c.id is null then perform private.fail('not_found'); end if;
  return jsonb_build_object('id', c.id, 'name', c.name, 'description', c.description,
    'members', (select count(*) from community_members where community_id = p_id),
    'joined', exists (select 1 from community_members where community_id = p_id and user_id = uid),
    'posts', coalesce((select jsonb_agg(x.j order by x.created_at desc) from (
      select p.created_at, jsonb_build_object('id', p.id, 'body', p.body, 'created_at', p.created_at, 'mine', p.user_id = uid,
        'author', private.person(p.user_id)) j
      from community_posts p where p.community_id = p_id and p.deleted_at is null and not private.is_blocked(uid, p.user_id)
      order by p.created_at desc limit 100) x), '[]'));
end $$;

create function public.create_community_post(p_id uuid, p_body text) returns uuid language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); post uuid;
begin
  if not exists (select 1 from community_members where community_id = p_id and user_id = uid) then perform private.fail('not_allowed'); end if;
  if char_length(trim(coalesce(p_body, ''))) not between 1 and 2000 then perform private.fail('invalid', 'body'); end if;
  if (select count(*) from community_posts where user_id = uid and created_at > now() - interval '1 hour') >= 20 then perform private.fail('rate_limited'); end if;
  insert into community_posts (community_id, user_id, body) values (p_id, uid, trim(p_body)) returning id into post;
  return post;
end $$;

create function public.delete_community_post(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update community_posts set deleted_at = now()
    where id = p_id and (user_id = uid or private.has_role(array['super_admin', 'admin', 'moderator']));
  if not found then perform private.fail('not_found'); end if;
end $$;

grant execute on function
  public.create_tribe(jsonb), public.update_tribe(uuid, jsonb), public.delete_tribe(uuid), public.tribes_home(text), public.get_tribe(uuid),
  public.join_tribe(uuid), public.invite_to_tribe(uuid, uuid[]), public.respond_tribe_invitation(uuid, boolean), public.leave_tribe(uuid),
  public.remove_tribe_member(uuid, uuid), public.set_tribe_role(uuid, uuid, text), public.mute_tribe(uuid, boolean),
  public.communities_list(text), public.create_community(jsonb), public.set_community_membership(uuid, boolean),
  public.community_detail(uuid), public.create_community_post(uuid, text), public.delete_community_post(uuid)
to authenticated;
