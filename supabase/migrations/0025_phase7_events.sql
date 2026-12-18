create or replace function private.advance_events() returns void
language plpgsql security definer set search_path = public as $$
begin
  update events set status = 'completed' where status in ('active', 'full') and ends_at < now();
  update events set status = 'expired' where status = 'draft' and starts_at < now();
  update event_invitations i set status = 'expired'
    from events e
    where e.id = i.event_id and i.status = 'pending'
      and (e.starts_at < now() or e.registration_closes_at < now() or e.status in ('completed', 'cancelled', 'expired'));
  update event_referrals r set status = 'cancelled'
    from events e
    where e.id = r.event_id and r.status in ('pending_creator', 'invited')
      and (e.starts_at < now() or e.status in ('completed', 'cancelled', 'expired'));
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

    if p_id is not null and old.status in ('active', 'full') then
      for a in select user_id from event_attendees where event_id = eid and status = 'confirmed' loop
        perform private.notify(a, 'events', 'event_updated', jsonb_build_object('event_id', eid), 'eupd:' || eid || ':' || extract(epoch from now())::bigint::text);
      end loop;
    end if;
  end if;

  perform private.fill_from_waitlist(eid);
  return eid;
end $$;

create or replace function public.events_list(p_tab text default 'discover', p_search text default null) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); q text := lower(nullif(trim(p_search), ''));
begin
  perform private.advance_events();
  return coalesce((select jsonb_agg(private.event_card(x.e, uid) order by
      case when p_tab = 'past' then null else (x.e).starts_at end asc nulls last, (x.e).starts_at desc) from (
    select e from events e
    where private.can_see_event(e, uid)
      and (q is null or strpos(lower(e.title || ' ' || e.venue_name), q) > 0)
      and case p_tab
        when 'hosting' then e.creator_id = uid and e.status in ('draft', 'active', 'full') and e.ends_at > now()
        when 'going' then e.status in ('active', 'full') and e.ends_at > now() and (
          exists (select 1 from event_attendees a where a.event_id = e.id and a.user_id = uid and a.status = 'confirmed')
          or exists (select 1 from event_waitlist w where w.event_id = e.id and w.user_id = uid))
        when 'invites' then e.status in ('active', 'full') and exists (select 1 from event_invitations i where i.event_id = e.id and i.invitee_id = uid and i.status = 'pending')
        when 'past' then (e.ends_at <= now() or e.status in ('completed', 'cancelled', 'expired'))
          and (e.creator_id = uid or exists (select 1 from event_attendees a where a.event_id = e.id and a.user_id = uid))
        else e.status in ('active', 'full') and e.starts_at > now() and e.creator_id <> uid
      end
    order by e.starts_at limit 100) x), '[]');
end $$;

create or replace function public.event_detail(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); e events; host boolean; going boolean;
begin
  perform private.advance_events();
  select * into e from events where id = p_id;
  if e.id is null or not private.can_see_event(e, uid) then perform private.fail('not_found'); end if;
  host := e.creator_id = uid;
  going := exists (select 1 from event_attendees where event_id = p_id and user_id = uid and status = 'confirmed');
  return private.event_card(e, uid) || jsonb_build_object(
    'description', e.description,
    'address', e.address,
    'latitude', e.latitude,
    'longitude', e.longitude,
    'registration_closes_at', e.registration_closes_at,
    'instructions', e.instructions,
    'waitlist_enabled', e.waitlist_enabled,
    'allow_referrals', e.allow_referrals,
    'cancel_reason', e.cancel_reason,
    'category_id', e.category_id,
    'available_seats', greatest(0, e.total_seats - e.confirmed_count),
    'waitlist_count', (select count(*) from event_waitlist where event_id = p_id),
    'tribe_ids', coalesce((select jsonb_agg(tribe_id) from event_shares where event_id = p_id and tribe_id is not null), '[]'),
    'community_ids', coalesce((select jsonb_agg(community_id) from event_shares where event_id = p_id and community_id is not null), '[]'),
    'shared_tribes', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name)
      from event_shares s join tribes t on t.id = s.tribe_id where s.event_id = p_id and t.deleted_at is null), '[]'),
    'shared_communities', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name)
      from event_shares s join communities c on c.id = s.community_id where s.event_id = p_id), '[]'),
    'invitation_id', (select id from event_invitations where event_id = p_id and invitee_id = uid and status = 'pending'),
    'waitlist_position', (select n from (select user_id, row_number() over (order by created_at) n from event_waitlist where event_id = p_id) w where user_id = uid),
    'attendees', case when host or going then coalesce((select jsonb_agg(private.person(user_id) order by joined_at) from event_attendees
        where event_id = p_id and status = 'confirmed' and not private.is_blocked(uid, user_id)), '[]') else '[]'::jsonb end,
    'pending_invitations', case when host then coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'source', i.source, 'created_at', i.created_at, 'user', private.person(i.invitee_id)) order by i.created_at desc)
        from event_invitations i where i.event_id = p_id and i.status = 'pending'), '[]') else '[]'::jsonb end,
    'waitlist', case when host then coalesce((select jsonb_agg(private.person(w.user_id) || jsonb_build_object('joined_at', w.created_at) order by w.created_at)
        from event_waitlist w where w.event_id = p_id), '[]') else '[]'::jsonb end,
    'cancellations', case when host then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'reason', c.reason, 'note', c.note, 'created_at', c.created_at, 'user', private.person(c.user_id)) order by c.created_at desc)
        from event_cancellations c where c.event_id = p_id), '[]') else '[]'::jsonb end,
    'referrals', case when host then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'message', message,
        'referrer', private.person(referrer_id), 'friend', private.person(friend_id)) order by created_at)
        from event_referrals where event_id = p_id and status = 'pending_creator'), '[]') else '[]'::jsonb end,
    'my_referrals', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'message', r.message, 'friend', private.person(r.friend_id),
        'response_note', (select rr.note from event_referral_responses rr where rr.referral_id = r.id limit 1)) order by r.created_at desc)
        from event_referrals r where r.event_id = p_id and r.referrer_id = uid), '[]'));
end $$;

create function public.remove_event_attendee(p_id uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); e events;
begin
  select * into e from events where id = p_id and creator_id = uid for update;
  if e.id is null or e.status not in ('active', 'full') then perform private.fail('not_found'); end if;
  update event_attendees set status = 'cancelled' where event_id = p_id and user_id = p_user and status = 'confirmed';
  if not found then perform private.fail('not_found'); end if;
  update events set confirmed_count = greatest(0, confirmed_count - 1), status = case when status = 'full' then 'active' else status end where id = p_id;
  perform private.notify(p_user, 'events', 'event_removed', jsonb_build_object('event_id', p_id), 'erem:' || p_id || ':' || p_user);
  perform private.fill_from_waitlist(p_id);
end $$;

grant execute on function public.remove_event_attendee(uuid, uuid) to authenticated;

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['events', 'event_attendees', 'event_invitations', 'event_waitlist', 'event_referrals', 'event_cancellations'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
