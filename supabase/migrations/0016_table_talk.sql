create function private.tt_recipients(p_creator uuid, p_audiences jsonb, p_lat double precision, p_lng double precision)
returns setof uuid language sql stable security definer set search_path = public, private as $$
  with a as (
    select x ->> 'kind' kind, nullif(x ->> 'ref_id', '')::uuid ref_id, least(100, greatest(1, coalesce((x ->> 'radius_km')::int, 10))) radius
    from jsonb_array_elements(coalesce(p_audiences, '[]')) x),
  near as (
    select l.user_id, private.distance_km(l.approx_latitude, l.approx_longitude, p_lat, p_lng) km from user_locations l)
  select distinct u.user_id from (
    select n.user_id from a join near n on (a.kind = 'nearby' and n.km <= a.radius) or (a.kind = 'all' and n.km <= 100)
    union all select p.user_id from a join user_profiles p on a.kind = 'friends' and private.are_friends(p_creator, p.user_id)
    union all select m.user_id from a join tribe_members m on a.kind = 'tribe' and m.tribe_id = a.ref_id
      where private.tribe_role(a.ref_id, p_creator) is not null
    union all select c.user_id from a join community_members c on a.kind = 'community' and c.community_id = a.ref_id
      where exists (select 1 from community_members where community_id = a.ref_id and user_id = p_creator)
    union all select i.user_id from a join user_interests i on a.kind = 'interest' and i.interest_id = a.ref_id
      join near n on n.user_id = i.user_id and n.km <= 100
  ) u
  where u.user_id <> p_creator and not private.is_blocked(p_creator, u.user_id)
    and not exists (select 1 from notification_preferences np where np.user_id = u.user_id and np.category = 'table_talk' and not np.in_app and not np.push)
  limit 2000;
$$;

create function private.tt_card(t table_talks, u uuid) returns jsonb language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object('id', t.id, 'message', t.message, 'venue_name', t.venue_name, 'latitude', t.latitude, 'longitude', t.longitude,
    'starts_at', t.starts_at, 'ends_at', t.ends_at, 'expires_at', t.expires_at, 'capacity', t.capacity, 'joined_count', t.joined_count,
    'approval_required', t.approval_required, 'status', t.status, 'category', (select name from categories where id = t.category_id),
    'host', private.person(t.creator_id), 'mine', t.creator_id = u,
    'my_status', (select status from table_talk_participants where table_talk_id = t.id and user_id = u),
    'distance_km', (select greatest(1, round(private.distance_km(l.approx_latitude, l.approx_longitude, t.latitude, t.longitude)))::int
                    from user_locations l where l.user_id = u));
$$;

create function private.tt_stats(p_id uuid) returns void language sql security definer set search_path = public as $$
  insert into table_talk_analytics (table_talk_id, reached, views, interested, joined, updated_at)
  select p_id,
    (select count(*) from table_talk_interactions where table_talk_id = p_id and action = 'delivered'),
    (select count(*) from table_talk_interactions where table_talk_id = p_id and action = 'viewed'),
    (select count(*) from table_talk_participants where table_talk_id = p_id and status in ('interested', 'requested', 'joined')),
    (select count(*) from table_talk_participants where table_talk_id = p_id and status = 'joined'), now()
  on conflict (table_talk_id) do update set reached = excluded.reached, views = excluded.views, interested = excluded.interested,
    joined = excluded.joined, updated_at = now();
  update table_talks set joined_count = (select count(*) from table_talk_participants where table_talk_id = p_id and status = 'joined') where id = p_id;
$$;

create function private.advance_table_talks() returns void language plpgsql security definer set search_path = public as $$
begin
  update table_talks set status = 'expired', ended_at = now() where status = 'active' and expires_at < now();
end $$;

create function public.table_talk_reach(p jsonb) returns int language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  return (select count(*) from private.tt_recipients(uid, p -> 'audiences', (p ->> 'latitude')::float8, (p ->> 'longitude')::float8));
end $$;

create function public.broadcast_table_talk(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  v_start timestamptz := coalesce((p ->> 'starts_at')::timestamptz, now());
  v_end timestamptz := (p ->> 'ends_at')::timestamptz;
  msg text := trim(coalesce(p ->> 'message', ''));
  tid uuid;
  r uuid;
begin
  if nullif(p ->> 'category_id', '') is null then perform private.fail('required', 'category_id'); end if;
  if char_length(trim(coalesce(p ->> 'venue_name', ''))) not between 1 and 120 then perform private.fail('required', 'venue_name'); end if;
  if p ->> 'latitude' is null or p ->> 'longitude' is null then perform private.fail('required', 'place'); end if;
  if char_length(msg) not between 1 and 160 then perform private.fail('required', 'message'); end if;
  if v_end is null or v_end <= greatest(v_start, now()) or v_end > now() + interval '24 hours' then perform private.fail('invalid', 'until'); end if;
  if jsonb_array_length(coalesce(p -> 'audiences', '[]')) = 0 then perform private.fail('required', 'audience'); end if;
  if (select count(*) from table_talks where creator_id = uid and status = 'active' and expires_at > now()) >= 1
     or (select count(*) from table_talks where creator_id = uid and created_at > now() - interval '24 hours') >= 6 then
    perform private.fail('rate_limited');
  end if;
  insert into table_talks (creator_id, category_id, venue_name, latitude, longitude, starts_at, ends_at, expires_at, message, capacity, approval_required)
  values (uid, (p ->> 'category_id')::uuid, trim(p ->> 'venue_name'), (p ->> 'latitude')::float8, (p ->> 'longitude')::float8,
    v_start, v_end, v_end, msg, nullif(p ->> 'capacity', '')::int, coalesce((p ->> 'approval_required')::boolean, false))
  returning id into tid;
  insert into table_talk_audiences (table_talk_id, kind, ref_id, radius_km)
    select tid, x ->> 'kind', nullif(x ->> 'ref_id', '')::uuid, (x ->> 'radius_km')::int from jsonb_array_elements(p -> 'audiences') x;
  for r in select * from private.tt_recipients(uid, p -> 'audiences', (p ->> 'latitude')::float8, (p ->> 'longitude')::float8) loop
    insert into table_talk_interactions (table_talk_id, user_id, action) values (tid, r, 'delivered') on conflict do nothing;
    perform private.notify(r, 'table_talk', 'table_talk_new', jsonb_build_object('table_talk_id', tid), 'tt:' || tid);
  end loop;
  perform private.tt_stats(tid);
  return tid;
end $$;

create function public.table_talks_feed(p_tab text default 'live') returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform private.advance_table_talks();
  return coalesce((select jsonb_agg(private.tt_card(x.t, uid) order by (x.t).created_at desc) from (
    select t from table_talks t
    where case p_tab
      when 'mine' then t.creator_id = uid
      else t.status = 'active' and t.creator_id <> uid and not private.is_blocked(uid, t.creator_id)
        and exists (select 1 from table_talk_interactions i where i.table_talk_id = t.id and i.user_id = uid and i.action = 'delivered')
        and not exists (select 1 from table_talk_interactions i where i.table_talk_id = t.id and i.user_id = uid and i.action = 'hidden')
      end
    order by t.created_at desc limit 50) x), '[]');
end $$;

create function private.tt_visible(p_id uuid, u uuid) returns table_talks language plpgsql security definer set search_path = public, private as $$
declare t table_talks;
begin
  select * into t from table_talks where id = p_id;
  if t.id is null or (t.creator_id <> u and (private.is_blocked(u, t.creator_id)
     or not exists (select 1 from table_talk_interactions where table_talk_id = p_id and user_id = u and action = 'delivered'))) then
    perform private.fail('not_found');
  end if;
  return t;
end $$;

create function public.table_talk_detail(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t table_talks;
begin
  perform private.advance_table_talks();
  t := private.tt_visible(p_id, uid);
  if t.creator_id <> uid then
    insert into table_talk_interactions (table_talk_id, user_id, action) values (p_id, uid, 'viewed') on conflict do nothing;
    perform private.tt_stats(p_id);
  end if;
  return private.tt_card(t, uid) || jsonb_build_object('people', case when t.creator_id = uid then coalesce((
    select jsonb_agg(private.person(user_id) || jsonb_build_object('state', status) order by updated_at)
    from table_talk_participants where table_talk_id = p_id and status in ('interested', 'requested', 'joined')), '[]') else '[]'::jsonb end);
end $$;

create function public.table_talk_action(p_id uuid, p_action text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t table_talks; v_status text; taken int;
begin
  perform private.advance_table_talks();
  t := private.tt_visible(p_id, uid);
  if t.creator_id = uid then perform private.fail('not_allowed'); end if;
  if p_action in ('hidden', 'directions', 'contacted') then
    insert into table_talk_interactions (table_talk_id, user_id, action) values (p_id, uid, p_action) on conflict do nothing;
    return;
  end if;
  select * into t from table_talks where id = p_id for update;
  if t.status <> 'active' then perform private.fail('not_allowed'); end if;
  if p_action = 'interest' then v_status := 'interested';
  elsif p_action = 'leave' then v_status := 'declined';
  elsif p_action = 'join' then
    select count(*) into taken from table_talk_participants where table_talk_id = p_id and status = 'joined';
    if t.capacity is not null and taken >= t.capacity then perform private.fail('event_full'); end if;
    v_status := case when t.approval_required then 'requested' else 'joined' end;
  else perform private.fail('invalid');
  end if;
  if exists (select 1 from table_talk_participants where table_talk_id = p_id and user_id = uid and status = 'removed') then perform private.fail('not_allowed'); end if;
  insert into table_talk_participants (table_talk_id, user_id, status) values (p_id, uid, v_status)
    on conflict (table_talk_id, user_id) do update set status = excluded.status, updated_at = now();
  perform private.tt_stats(p_id);
  if v_status <> 'declined' then
    perform private.notify(t.creator_id, 'table_talk', 'table_talk_' || v_status, jsonb_build_object('table_talk_id', p_id), 'tt' || v_status || ':' || p_id || ':' || uid);
  end if;
end $$;

create function public.decide_table_talk(p_id uuid, p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t table_talks; taken int;
begin
  select * into t from table_talks where id = p_id and creator_id = uid and status = 'active' for update;
  if t.id is null then perform private.fail('not_found'); end if;
  if p_accept then
    select count(*) into taken from table_talk_participants where table_talk_id = p_id and status = 'joined';
    if t.capacity is not null and taken >= t.capacity then perform private.fail('event_full'); end if;
  end if;
  update table_talk_participants set status = case when p_accept then 'joined' else 'removed' end, updated_at = now()
    where table_talk_id = p_id and user_id = p_user;
  perform private.tt_stats(p_id);
  if p_accept then
    perform private.notify(p_user, 'table_talk', 'table_talk_accepted', jsonb_build_object('table_talk_id', p_id), 'ttacc:' || p_id);
  end if;
end $$;

create function public.end_table_talk(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update table_talks set status = 'ended', ended_at = now() where id = p_id and creator_id = uid and status = 'active';
  if not found then perform private.fail('not_found'); end if;
end $$;

create function public.table_talk_dashboard() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform private.advance_table_talks();
  return (select jsonb_build_object('total', count(*), 'active', count(*) filter (where t.status = 'active'),
    'completed', count(*) filter (where t.status = 'ended'), 'expired', count(*) filter (where t.status = 'expired'),
    'reached', coalesce(sum(a.reached), 0), 'views', coalesce(sum(a.views), 0), 'interested', coalesce(sum(a.interested), 0),
    'joined', coalesce(sum(a.joined), 0))
    from table_talks t left join table_talk_analytics a on a.table_talk_id = t.id where t.creator_id = uid);
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tribeo-table-talks', '* * * * *', 'select private.advance_table_talks()');
  end if;
end $$;

grant execute on function
  public.table_talk_reach(jsonb), public.broadcast_table_talk(jsonb), public.table_talks_feed(text), public.table_talk_detail(uuid),
  public.table_talk_action(uuid, text), public.decide_table_talk(uuid, uuid, boolean), public.end_table_talk(uuid), public.table_talk_dashboard()
to authenticated;
