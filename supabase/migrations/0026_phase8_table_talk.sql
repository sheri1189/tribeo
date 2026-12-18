create or replace function public.broadcast_table_talk(p jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  v_start timestamptz := coalesce(nullif(p ->> 'starts_at', '')::timestamptz, now());
  v_end timestamptz := nullif(p ->> 'ends_at', '')::timestamptz;
  v_expires timestamptz := coalesce(nullif(p ->> 'expires_at', '')::timestamptz, v_end);
  v_cap int := nullif(p ->> 'capacity', '')::int;
  v_cat uuid := nullif(p ->> 'category_id', '')::uuid;
  v_lat float8 := round((p ->> 'latitude')::numeric, 2)::float8;
  v_lng float8 := round((p ->> 'longitude')::numeric, 2)::float8;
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
  values (uid, v_cat, trim(p ->> 'venue_name'), v_lat, v_lng,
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

  select count(*) into reach from private.tt_recipients(uid, p -> 'audiences', v_lat, v_lng);
  insert into table_talk_analytics (table_talk_id, reached, views, interested, joined) values (tid, 0, 0, 0, 0);
  insert into table_talk_broadcast_jobs (table_talk_id, status, total_recipients) values (tid, 'queued', reach);

  return tid;
end $$;
