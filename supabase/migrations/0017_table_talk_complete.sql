create table public.table_talk_broadcast_jobs (
  table_talk_id uuid primary key references public.table_talks(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'done', 'cancelled')),
  total_recipients int not null default 0,
  processed_count int not null default 0,
  chunk_size int not null default 100 check (chunk_size between 1 and 500),
  last_user_id uuid,
  attempts int not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.table_talk_broadcast_jobs (status, created_at);
create trigger touch before update on public.table_talk_broadcast_jobs for each row execute function private.touch_updated_at();

alter table public.table_talk_broadcast_jobs enable row level security;
revoke all on public.table_talk_broadcast_jobs from anon, authenticated;
grant all on public.table_talk_broadcast_jobs to service_role;

create or replace function private.notify(p_user uuid, p_category text, p_type text, p_data jsonb default '{}', p_dedupe text default null)
returns void language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  if p_user is null or p_user is not distinct from auth.uid() then return; end if;
  if exists (select 1 from notification_preferences where user_id = p_user and category = p_category and not in_app) then return; end if;
  insert into notifications (user_id, category, type, data, dedupe_key)
  values (p_user, p_category, p_type, p_data || jsonb_build_object('actor_id', auth.uid()), p_dedupe)
  on conflict (user_id, dedupe_key) do nothing
  returning id into nid;
  if nid is not null and not exists (select 1 from notification_preferences where user_id = p_user and category = p_category and not push) then
    insert into notification_delivery_logs (notification_id, channel, status, attempts)
    values (nid, 'push', 'queued', 0)
    on conflict (notification_id, channel) do nothing;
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
    and not exists (select 1 from notification_preferences np where np.user_id = u.user_id and np.category = 'table_talk' and not np.in_app and not np.push)
  order by u.user_id;
$$;

create or replace function private.tt_card(t table_talks, u uuid) returns jsonb language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object(
    'id', t.id,
    'message', t.message,
    'venue_name', t.venue_name,
    'latitude', t.latitude,
    'longitude', t.longitude,
    'starts_at', t.starts_at,
    'ends_at', t.ends_at,
    'expires_at', t.expires_at,
    'ended_at', t.ended_at,
    'capacity', t.capacity,
    'joined_count', t.joined_count,
    'approval_required', t.approval_required,
    'status', t.status,
    'category', (select name from categories where id = t.category_id),
    'category_slug', (select slug from categories where id = t.category_id),
    'host', private.person(t.creator_id),
    'mine', t.creator_id = u,
    'my_status', (select status from table_talk_participants where table_talk_id = t.id and user_id = u),
    'can_contact', (t.creator_id <> u and not private.is_blocked(u, t.creator_id)
      and (private.are_friends(u, t.creator_id) or coalesce((select who_can_message = 'everyone' from user_preferences where user_id = t.creator_id), false))),
    'distance_km', (select greatest(1, round(private.distance_km(l.approx_latitude, l.approx_longitude, t.latitude, t.longitude)))::int
                    from user_locations l where l.user_id = u)
  );
$$;

create or replace function private.notify_table_talk_closed(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = public, private as $$
declare r uuid;
begin
  update table_talk_broadcast_jobs set status = 'cancelled', updated_at = now()
  where table_talk_id = p_id and status in ('queued', 'processing');
  for r in select user_id from table_talk_participants where table_talk_id = p_id and status in ('joined', 'interested', 'requested') loop
    perform private.notify(r, 'table_talk', 'table_talk_' || p_status, jsonb_build_object('table_talk_id', p_id, 'status', p_status), 'ttclose:' || p_id || ':' || p_status || ':' || r);
  end loop;
end $$;

create or replace function private.advance_table_talks() returns void language plpgsql security definer set search_path = public, private as $$
declare tid uuid;
begin
  for tid in
    update table_talks set status = 'expired', ended_at = now()
    where status = 'active' and least(expires_at, ends_at) <= now()
    returning id
  loop
    perform private.notify_table_talk_closed(tid, 'expired');
  end loop;
end $$;

create or replace function private.process_table_talk_broadcasts(p_max_jobs int default 10, p_chunk_size int default 100) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  rec record;
  aud jsonb;
  r_ids uuid[];
  r uuid;
  lim int := least(500, greatest(1, coalesce(p_chunk_size, 100)));
  jobs_run int := 0;
  total_delivered int := 0;
  seen uuid[] := '{}';
begin
  while jobs_run < greatest(1, coalesce(p_max_jobs, 10)) loop
    select j.*, t.creator_id, t.latitude, t.longitude, t.status tt_status, t.expires_at, t.ends_at into rec
    from table_talk_broadcast_jobs j
    join table_talks t on t.id = j.table_talk_id
    where j.status in ('queued', 'processing') and not (j.table_talk_id = any (seen))
    order by j.created_at
    limit 1
    for update of j skip locked;

    exit when not found;
    seen := array_append(seen, rec.table_talk_id);
    jobs_run := jobs_run + 1;

    if rec.tt_status <> 'active' or least(rec.expires_at, rec.ends_at) <= now() then
      update table_talk_broadcast_jobs set status = 'cancelled', updated_at = now() where table_talk_id = rec.table_talk_id;
      continue;
    end if;

    select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'ref_id', ref_id, 'radius_km', radius_km)), '[]'::jsonb) into aud
    from table_talk_audiences where table_talk_id = rec.table_talk_id;

    select coalesce(array_agg(u order by u), '{}') into r_ids from (
      select u from private.tt_recipients(rec.creator_id, aud, rec.latitude, rec.longitude) u
      where rec.last_user_id is null or u > rec.last_user_id
      order by u
      limit lim
    ) s;

    foreach r in array r_ids loop
      insert into table_talk_interactions (table_talk_id, user_id, action) values (rec.table_talk_id, r, 'delivered') on conflict do nothing;
      perform private.notify(r, 'table_talk', 'table_talk_new', jsonb_build_object('table_talk_id', rec.table_talk_id), 'tt:' || rec.table_talk_id);
    end loop;

    total_delivered := total_delivered + coalesce(array_length(r_ids, 1), 0);

    update table_talk_broadcast_jobs set
      processed_count = processed_count + coalesce(array_length(r_ids, 1), 0),
      last_user_id = coalesce(r_ids[array_length(r_ids, 1)], last_user_id),
      status = case when coalesce(array_length(r_ids, 1), 0) < lim then 'done' else 'processing' end,
      attempts = attempts + 1,
      updated_at = now()
    where table_talk_id = rec.table_talk_id;

    perform private.tt_stats(rec.table_talk_id);
  end loop;

  return jsonb_build_object('jobs', jobs_run, 'delivered', total_delivered);
end $$;

create or replace function public.broadcast_table_talk(p jsonb) returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  v_start timestamptz := coalesce(nullif(p ->> 'starts_at', '')::timestamptz, now());
  v_end timestamptz := nullif(p ->> 'ends_at', '')::timestamptz;
  v_expires timestamptz := coalesce(nullif(p ->> 'expires_at', '')::timestamptz, v_end);
  v_cap int := nullif(p ->> 'capacity', '')::int;
  v_cat uuid := nullif(p ->> 'category_id', '')::uuid;
  msg text := trim(coalesce(p ->> 'message', ''));
  tid uuid;
  reach int;
begin
  if v_cat is null or not exists (select 1 from categories where id = v_cat and kind = 'table_talk') then perform private.fail('required', 'category_id'); end if;
  if char_length(trim(coalesce(p ->> 'venue_name', ''))) not between 1 and 120 then perform private.fail('required', 'venue_name'); end if;
  if p ->> 'latitude' is null or p ->> 'longitude' is null then perform private.fail('required', 'place'); end if;
  if char_length(msg) not between 1 and 160 then perform private.fail('required', 'message'); end if;
  if v_end is null or v_end <= greatest(v_start, now()) or v_end > now() + interval '24 hours' then perform private.fail('invalid', 'until'); end if;
  if v_expires is null or v_expires <= greatest(v_start, now()) or v_expires > v_end then perform private.fail('invalid', 'expires_at'); end if;
  if v_cap is not null and v_cap not between 1 and 100 then perform private.fail('invalid', 'capacity'); end if;
  if jsonb_array_length(coalesce(p -> 'audiences', '[]')) = 0 then perform private.fail('required', 'audience'); end if;
  if (select count(*) from table_talks where creator_id = uid and status = 'active' and least(expires_at, ends_at) > now()) >= 1
     or (select count(*) from table_talks where creator_id = uid and created_at > now() - interval '24 hours') >= 6 then
    perform private.fail('rate_limited');
  end if;

  insert into table_talks (creator_id, category_id, venue_name, latitude, longitude, starts_at, ends_at, expires_at, message, capacity, approval_required)
  values (uid, v_cat, trim(p ->> 'venue_name'), (p ->> 'latitude')::float8, (p ->> 'longitude')::float8,
    v_start, v_end, v_expires, msg, v_cap, coalesce((p ->> 'approval_required')::boolean, false))
  returning id into tid;

  insert into table_talk_audiences (table_talk_id, kind, ref_id, radius_km)
  select tid, x ->> 'kind', nullif(x ->> 'ref_id', '')::uuid,
    case when x ->> 'kind' = 'nearby' then least(100, greatest(1, coalesce((x ->> 'radius_km')::int, 10))) end
  from jsonb_array_elements(p -> 'audiences') x
  where x ->> 'kind' in ('all', 'nearby', 'friends', 'tribe', 'community', 'interest')
    and (
      (x ->> 'kind' in ('all', 'nearby', 'friends') and nullif(x ->> 'ref_id', '') is null)
      or (x ->> 'kind' = 'tribe' and nullif(x ->> 'ref_id', '') is not null and private.tribe_role((x ->> 'ref_id')::uuid, uid) is not null)
      or (x ->> 'kind' = 'community' and nullif(x ->> 'ref_id', '') is not null and exists (select 1 from community_members cm where cm.community_id = (x ->> 'ref_id')::uuid and cm.user_id = uid))
      or (x ->> 'kind' = 'interest' and nullif(x ->> 'ref_id', '') is not null and exists (select 1 from interests i where i.id = (x ->> 'ref_id')::uuid and i.is_active))
    )
  on conflict do nothing;

  if not exists (select 1 from table_talk_audiences where table_talk_id = tid) then
    perform private.fail('required', 'audience');
  end if;

  select count(*) into reach from private.tt_recipients(uid, p -> 'audiences', (p ->> 'latitude')::float8, (p ->> 'longitude')::float8);
  insert into table_talk_analytics (table_talk_id, reached, views, interested, joined) values (tid, 0, 0, 0, 0);
  insert into table_talk_broadcast_jobs (table_talk_id, status, total_recipients) values (tid, 'queued', reach);

  return tid;
end $$;

drop function if exists public.table_talks_feed(text);
create function public.table_talks_feed(p_tab text default 'live', p_limit int default 30, p_offset int default 0) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); lim int := least(50, greatest(1, coalesce(p_limit, 30))); off int := greatest(0, coalesce(p_offset, 0));
begin
  perform private.advance_table_talks();
  return coalesce((select jsonb_agg(private.tt_card(x.t, uid) order by (x.t).created_at desc) from (
    select t from table_talks t
    where case p_tab
      when 'mine' then t.creator_id = uid
      else t.status = 'active' and least(t.expires_at, t.ends_at) > now() and t.creator_id <> uid and not private.is_blocked(uid, t.creator_id)
        and exists (select 1 from table_talk_interactions i where i.table_talk_id = t.id and i.user_id = uid and i.action = 'delivered')
        and not exists (select 1 from table_talk_interactions i where i.table_talk_id = t.id and i.user_id = uid and i.action = 'hidden')
      end
    order by t.created_at desc limit lim offset off) x), '[]');
end $$;

create or replace function public.table_talk_action(p_id uuid, p_action text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t table_talks; v_prev text; v_status text; taken int; can_msg boolean;
begin
  perform private.advance_table_talks();
  t := private.tt_visible(p_id, uid);
  if t.creator_id = uid then perform private.fail('not_allowed'); end if;
  if p_action in ('hidden', 'directions') then
    insert into table_talk_interactions (table_talk_id, user_id, action) values (p_id, uid, p_action) on conflict do nothing;
    return;
  end if;
  if p_action = 'contacted' then
    can_msg := not private.is_blocked(uid, t.creator_id)
      and (private.are_friends(uid, t.creator_id) or coalesce((select who_can_message = 'everyone' from user_preferences where user_id = t.creator_id), false));
    if not can_msg then perform private.fail('not_allowed'); end if;
    insert into table_talk_interactions (table_talk_id, user_id, action) values (p_id, uid, 'contacted') on conflict do nothing;
    return;
  end if;
  select * into t from table_talks where id = p_id for update;
  if t.status <> 'active' or least(t.expires_at, t.ends_at) <= now() then perform private.fail('not_allowed'); end if;
  select status into v_prev from table_talk_participants where table_talk_id = p_id and user_id = uid;
  if v_prev = 'removed' then perform private.fail('not_allowed'); end if;
  if p_action = 'interest' then
    if v_prev in ('joined', 'requested') then return; end if;
    v_status := 'interested';
  elsif p_action = 'leave' then
    v_status := 'declined';
  elsif p_action = 'join' then
    if v_prev in ('joined', 'requested') then return; end if;
    select count(*) into taken from table_talk_participants where table_talk_id = p_id and status = 'joined';
    if t.capacity is not null and taken >= t.capacity then perform private.fail('table_talk_full'); end if;
    v_status := case when t.approval_required then 'requested' else 'joined' end;
  else
    perform private.fail('invalid');
  end if;
  insert into table_talk_participants (table_talk_id, user_id, status) values (p_id, uid, v_status)
    on conflict (table_talk_id, user_id) do update set status = excluded.status, updated_at = now();
  perform private.tt_stats(p_id);
  if v_status <> 'declined' then
    perform private.notify(t.creator_id, 'table_talk', 'table_talk_' || v_status, jsonb_build_object('table_talk_id', p_id), 'tt' || v_status || ':' || p_id || ':' || uid);
  end if;
end $$;

create or replace function public.decide_table_talk(p_id uuid, p_user uuid, p_accept boolean) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); t table_talks; taken int; p_row table_talk_participants;
begin
  perform private.advance_table_talks();
  select * into t from table_talks where id = p_id and creator_id = uid and status = 'active' for update;
  if t.id is null then perform private.fail('not_found'); end if;
  select * into p_row from table_talk_participants where table_talk_id = p_id and user_id = p_user and status = 'requested' for update;
  if p_row.user_id is null then perform private.fail('not_found'); end if;
  if p_accept then
    select count(*) into taken from table_talk_participants where table_talk_id = p_id and status = 'joined';
    if t.capacity is not null and taken >= t.capacity then perform private.fail('table_talk_full'); end if;
  end if;
  update table_talk_participants set status = case when p_accept then 'joined' else 'removed' end, updated_at = now()
    where table_talk_id = p_id and user_id = p_user and status = 'requested';
  perform private.tt_stats(p_id);
  if p_accept then
    perform private.notify(p_user, 'table_talk', 'table_talk_accepted', jsonb_build_object('table_talk_id', p_id), 'ttacc:' || p_id || ':' || p_user);
  else
    perform private.notify(p_user, 'table_talk', 'table_talk_declined', jsonb_build_object('table_talk_id', p_id), 'ttdec:' || p_id || ':' || p_user);
  end if;
end $$;

create or replace function public.end_table_talk(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update table_talks set status = 'ended', ended_at = now() where id = p_id and creator_id = uid and status = 'active';
  if not found then perform private.fail('not_found'); end if;
  perform private.notify_table_talk_closed(p_id, 'ended');
end $$;

create function public.cancel_table_talk(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update table_talks set status = 'cancelled', ended_at = now() where id = p_id and creator_id = uid and status = 'active';
  if not found then perform private.fail('not_found'); end if;
  perform private.notify_table_talk_closed(p_id, 'cancelled');
end $$;

create or replace function public.table_talk_dashboard() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform private.advance_table_talks();
  return (
    select jsonb_build_object(
      'total', count(*),
      'active', count(*) filter (where t.status = 'active'),
      'completed', count(*) filter (where t.status = 'ended'),
      'expired', count(*) filter (where t.status = 'expired'),
      'cancelled', count(*) filter (where t.status = 'cancelled'),
      'reached', coalesce(sum(a.reached), 0),
      'views', coalesce(sum(a.views), 0),
      'interested', coalesce(sum(a.interested), 0),
      'joined', coalesce(sum(a.joined), 0),
      'engagement_rate', case when coalesce(sum(a.reached), 0) > 0
        then round(((coalesce(sum(a.views), 0) + coalesce(sum(a.interested), 0) + coalesce(sum(a.joined), 0))::numeric / sum(a.reached)) * 100, 1)
        else 0 end
    )
    from table_talks t left join table_talk_analytics a on a.table_talk_id = t.id where t.creator_id = uid
  );
end $$;

create function public.register_push_device(p_token text, p_platform text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); tok text := trim(coalesce(p_token, ''));
begin
  if char_length(tok) not between 1 and 512 then perform private.fail('invalid', 'token'); end if;
  if coalesce(p_platform, '') not in ('android', 'ios', 'web') then perform private.fail('invalid', 'platform'); end if;
  insert into notification_devices (user_id, token, platform) values (uid, tok, p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;

create function public.drain_table_talk_broadcasts(p_max_jobs int default 10, p_chunk_size int default 100) returns jsonb
language plpgsql security definer set search_path = public, private as $$
begin
  return private.process_table_talk_broadcasts(p_max_jobs, p_chunk_size);
end $$;

create function public.pending_push_deliveries(p_limit int default 100) returns jsonb
language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'log_id', l.id,
    'notification_id', n.id,
    'user_id', n.user_id,
    'category', n.category,
    'type', n.type,
    'data', n.data,
    'attempts', l.attempts,
    'sound_enabled', coalesce(ns.sound_enabled, true),
    'tokens', coalesce((select jsonb_agg(d.token) from notification_devices d where d.user_id = n.user_id), '[]'::jsonb)
  ) order by n.created_at), '[]'::jsonb)
  from (
    select l.* from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    where l.channel = 'push' and (l.status = 'queued' or (l.status = 'failed' and l.attempts < 3))
    order by l.updated_at
    limit least(200, greatest(1, coalesce(p_limit, 100)))
  ) l
  join notifications n on n.id = l.notification_id
  left join notification_settings ns on ns.user_id = n.user_id;
$$;

create function public.mark_push_deliveries(p_results jsonb) returns void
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

grant execute on function
  public.table_talks_feed(text, int, int),
  public.cancel_table_talk(uuid),
  public.register_push_device(text, text)
to authenticated;

grant execute on function
  public.drain_table_talk_broadcasts(int, int),
  public.pending_push_deliveries(int),
  public.mark_push_deliveries(jsonb)
to service_role;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['table_talks', 'table_talk_participants', 'table_talk_analytics'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tribeo-table-talk-broadcasts', '* * * * *', 'select private.process_table_talk_broadcasts(10, 100)');
  end if;
end $$;

