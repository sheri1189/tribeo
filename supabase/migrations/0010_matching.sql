-- 0010: matching glue. The algorithm itself is the pure TS module src/features/matching (shared by the admin screen,
-- scripts/run-matching.ts and — when deployed — the matching-run Edge Function). SQL only reads candidates and writes invites.

create or replace function match_pool_candidates(p_city uuid) returns jsonb
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'first_name', p.first_name, 'gender', p.gender,
    'age', extract(year from age(p.date_of_birth))::int, 'circle_pref', p.circle_pref, 'age_pref_range', p.age_pref_range,
    'languages', p.languages, 'interests', p.interests, 'goals', p.goals, 'personality', p.personality, 'values', p.values_vec,
    'availability', p.availability, 'embedding', p.interest_embedding::text,
    'waiting_days', extract(epoch from (now() - mp.joined_at)) / 86400.0, 'priority', mp.priority, 'declines', mp.declines,
    'past_mates', coalesce((select jsonb_agg(distinct o.user_id) from circle_members me join circle_members o on o.circle_id = me.circle_id
                            where me.user_id = p.id and o.user_id <> p.id and me.joined_at is not null and o.joined_at is not null), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(x) from (select blocked as x from blocks where blocker = p.id union select blocker from blocks where blocked = p.id) b), '[]'::jsonb)
  ) order by mp.priority desc, mp.joined_at), '[]'::jsonb)
  from match_pool mp join profiles p on p.id = mp.user_id
  where mp.city_id = p_city and p.onboarding_done and p.verified and p.status = 'active' and p.date_of_birth is not null
    and not exists (select 1 from circle_members cm join circles c on c.id = cm.circle_id
                    where cm.user_id = p.id and cm.status in ('invited','active','paused') and c.status in ('forming','accepting','online_phase','season','permanent','paused'));
$$;

create or replace function create_circles_from_groups(p_city uuid, p_groups jsonb, p_run uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; m jsonb; v_circle uuid; v_n int := 0; v_deadline timestamptz := effective_now() + make_interval(hours => config_int('invite_hours', 48)); v_name text;
begin
  for g in select * from jsonb_array_elements(coalesce(p_groups, '[]'::jsonb)) loop
    v_name := (array['Lantern','Saffron','Monsoon','Jasmine','Cedar','Mulberry','Willow','Ember','Harbor','Orchard'])[1 + floor(random() * 10)::int] || ' Circle';
    insert into circles (name, city_id, type, status, invite_deadline, vibe)
      values (v_name, p_city, coalesce(g->>'type', 'mixed')::circle_type, 'accepting', v_deadline, jsonb_build_object('score', g->'score', 'min_pair', g->'minPair'))
      returning id into v_circle;
    for m in select * from jsonb_array_elements(g->'members') loop
      insert into circle_members (circle_id, user_id, status, why_fit, shared_interests)
        values (v_circle, (m->>'user_id')::uuid, 'invited', m->>'why_fit', coalesce(array(select jsonb_array_elements_text(m->'shared_interests')), '{}'));
      perform notify_user((m->>'user_id')::uuid, 'circle_invite', 'circle', 'Meet your Circle',
        'Five people who fit you are waiting. You have 48 hours to say yes.', jsonb_build_object('circle_id', v_circle), 'circle_invite:' || v_circle);
    end loop;
    v_n := v_n + 1;
  end loop;
  if p_run is not null then
    update matching_runs set status = 'completed', result = jsonb_build_object('groups', v_n), finished_at = now() where id = p_run;
  end if;
  return v_n;
end $$;

-- Add one pool member to a running Circle (backfill window). The member accepts through respond_to_circle_invite().
create or replace function invite_to_circle(p_circle uuid, p_user uuid, p_why text default null, p_shared text[] default '{}') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from circles where id = p_circle and status in ('online_phase','season') and (backfill_until is null or effective_now() <= backfill_until)) then
    raise exception 'backfill_closed';
  end if;
  insert into circle_members (circle_id, user_id, status, why_fit, shared_interests) values (p_circle, p_user, 'invited', p_why, coalesce(p_shared, '{}'))
    on conflict (circle_id, user_id) do update set status = 'invited', why_fit = excluded.why_fit, shared_interests = excluded.shared_interests, declined_at = null;
  perform notify_user(p_user, 'circle_invite', 'circle', 'A Circle has a seat for you', 'A Circle that fits you has an open seat. Tap to meet them.',
    jsonb_build_object('circle_id', p_circle), 'circle_invite:' || p_circle);
end $$;

-- Staff wrappers (the app's admin screen). Internal functions above are not callable by clients.
create or replace function admin_get_match_pool(p_city uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return match_pool_candidates(p_city);
end $$;

create or replace function admin_apply_matching(p_city uuid, p_groups jsonb, p_run uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return create_circles_from_groups(p_city, p_groups, p_run);
end $$;

create or replace function admin_backfill(p_circle uuid, p_user uuid, p_why text default null, p_shared text[] default '{}') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  perform invite_to_circle(p_circle, p_user, p_why, p_shared);
end $$;

-- Circles that are running with open seats inside the backfill window (staff).
create or replace function admin_open_circles(p_city uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'active', n.active, 'members', n.ids) order by c.created_at)
    from circles c cross join lateral (select count(*) filter (where status in ('active','invited')) active, jsonb_agg(user_id) filter (where status in ('active','paused','invited')) ids
                                       from circle_members where circle_id = c.id) n
    where c.city_id = p_city and c.status = 'online_phase' and (c.backfill_until is null or effective_now() <= c.backfill_until) and n.active < 6), '[]'::jsonb);
end $$;

revoke all on function match_pool_candidates(uuid), create_circles_from_groups(uuid, jsonb, uuid), invite_to_circle(uuid, uuid, text, text[]) from public, anon, authenticated;
grant execute on function admin_get_match_pool(uuid), admin_apply_matching(uuid, jsonb, uuid), admin_backfill(uuid, uuid, text, text[]), admin_open_circles(uuid) to authenticated;
