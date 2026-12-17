create function private.can_see_event(e events, u uuid) returns boolean language sql stable security definer set search_path = public, private as $$
  select e.creator_id = u or (not private.is_blocked(u, e.creator_id) and (
    exists (select 1 from event_attendees where event_id = e.id and user_id = u)
    or exists (select 1 from event_invitations where event_id = e.id and invitee_id = u and status in ('pending', 'accepted'))
    or (e.status <> 'draft' and (
      e.visibility = 'public'
      or (e.visibility = 'friends' and private.are_friends(u, e.creator_id))
      or (e.visibility = 'tribes' and exists (select 1 from event_shares s where s.event_id = e.id and (
            exists (select 1 from tribe_members m where m.tribe_id = s.tribe_id and m.user_id = u)
            or exists (select 1 from community_members c where c.community_id = s.community_id and c.user_id = u))))))));
$$;

create function private.event_card(e events, u uuid) returns jsonb language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'cover', e.cover_path, 'starts_at', e.starts_at, 'ends_at', e.ends_at,
    'venue_name', e.venue_name, 'status', e.status, 'visibility', e.visibility, 'total_seats', e.total_seats,
    'confirmed_count', e.confirmed_count, 'cost_amount', e.cost_amount, 'cost_currency', e.cost_currency,
    'category', (select name from categories where id = e.category_id),
    'host', private.person(e.creator_id), 'mine', e.creator_id = u,
    'my_status', coalesce((select status from event_attendees where event_id = e.id and user_id = u),
                          case when exists (select 1 from event_waitlist where event_id = e.id and user_id = u) then 'waitlisted' end),
    'distance_km', (select greatest(1, round(private.distance_km(l.approx_latitude, l.approx_longitude, e.latitude, e.longitude)))::int
                    from user_locations l where l.user_id = u));
$$;

create function private.take_seat(p_event uuid, u uuid) returns text language plpgsql security definer set search_path = public, private as $$
declare e events;
begin
  select * into e from events where id = p_event for update;
  if e.id is null or e.creator_id = u then perform private.fail('not_found'); end if;
  if exists (select 1 from event_attendees where event_id = p_event and user_id = u and status = 'confirmed') then return 'confirmed'; end if;
  if e.status not in ('active', 'full') or e.registration_closes_at < now() then perform private.fail('registration_closed'); end if;
  if e.confirmed_count >= e.total_seats then
    if not e.waitlist_enabled then perform private.fail('event_full'); end if;
    insert into event_waitlist (event_id, user_id) values (p_event, u) on conflict do nothing;
    return 'waitlisted';
  end if;
  insert into event_attendees (event_id, user_id) values (p_event, u)
    on conflict (event_id, user_id) do update set status = 'confirmed', joined_at = now();
  delete from event_waitlist where event_id = p_event and user_id = u;
  update events set confirmed_count = confirmed_count + 1,
    status = case when confirmed_count + 1 >= total_seats then 'full' else 'active' end where id = p_event;
  perform private.notify(e.creator_id, 'events', 'event_joined', jsonb_build_object('event_id', p_event), 'ejoin:' || p_event || ':' || u);
  return 'confirmed';
end $$;

create function private.fill_from_waitlist(p_event uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare e events; w uuid;
begin
  loop
    select * into e from events where id = p_event for update;
    exit when e.status not in ('active', 'full') or e.confirmed_count >= e.total_seats;
    select user_id into w from event_waitlist where event_id = p_event order by created_at limit 1;
    exit when w is null;
    delete from event_waitlist where event_id = p_event and user_id = w;
    insert into event_attendees (event_id, user_id) values (p_event, w)
      on conflict (event_id, user_id) do update set status = 'confirmed', joined_at = now();
    update events set confirmed_count = confirmed_count + 1,
      status = case when confirmed_count + 1 >= total_seats then 'full' else 'active' end where id = p_event;
    perform private.notify(w, 'events', 'waitlist_promoted', jsonb_build_object('event_id', p_event), 'wl:' || p_event || ':' || w);
  end loop;
end $$;

create function public.save_event(p jsonb, p_id uuid default null) returns uuid language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  publish boolean := coalesce((p ->> 'publish')::boolean, false);
  v_start timestamptz := (p ->> 'starts_at')::timestamptz;
  v_end timestamptz := (p ->> 'ends_at')::timestamptz;
  v_close timestamptz := coalesce(nullif(p ->> 'registration_closes_at', '')::timestamptz, (p ->> 'starts_at')::timestamptz);
  v_seats int := (p ->> 'total_seats')::int;
  v_vis text := coalesce(nullif(p ->> 'visibility', ''), 'public');
  old events;
  eid uuid;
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
  if nullif(p ->> 'cover_path', '') is not null and private.path_owner(p ->> 'cover_path') is distinct from uid then perform private.fail('invalid', 'cover_path'); end if;

  if p_id is null then
    if (select count(*) from events where creator_id = uid and created_at > now() - interval '24 hours') >= 10 then perform private.fail('rate_limited'); end if;
    insert into events (creator_id, title, category_id, description, starts_at, ends_at, registration_closes_at, venue_name, latitude, longitude, total_seats)
    values (uid, trim(p ->> 'title'), (p ->> 'category_id')::uuid, trim(p ->> 'description'), v_start, v_end, v_close, trim(p ->> 'venue_name'),
      (p ->> 'latitude')::float8, (p ->> 'longitude')::float8, v_seats) returning id into eid;
  else
    select * into old from events where id = p_id and creator_id = uid for update;
    if old.id is null or old.status not in ('draft', 'active', 'full') then perform private.fail('not_found'); end if;
    if v_seats < old.confirmed_count then perform private.fail('invalid', 'total_seats'); end if;
    eid := p_id;
  end if;
  update events set title = trim(p ->> 'title'), category_id = (p ->> 'category_id')::uuid, description = trim(p ->> 'description'),
    cover_path = nullif(p ->> 'cover_path', ''), starts_at = v_start, ends_at = v_end, registration_closes_at = v_close,
    venue_name = trim(p ->> 'venue_name'), address = nullif(trim(p ->> 'address'), ''), latitude = (p ->> 'latitude')::float8,
    longitude = (p ->> 'longitude')::float8, total_seats = v_seats, waitlist_enabled = coalesce((p ->> 'waitlist_enabled')::boolean, false),
    visibility = v_vis, cost_amount = nullif(p ->> 'cost_amount', '')::numeric,
    cost_currency = case when nullif(p ->> 'cost_amount', '') is not null then 'USD' end,
    instructions = nullif(trim(p ->> 'instructions'), ''), allow_referrals = coalesce((p ->> 'allow_referrals')::boolean, false),
    status = case when status = 'draft' and not publish then 'draft' when confirmed_count >= v_seats then 'full' else 'active' end
  where id = eid;

  delete from event_shares where event_id = eid;
  insert into event_shares (event_id, tribe_id)
    select eid, t::uuid from jsonb_array_elements_text(coalesce(p -> 'tribe_ids', '[]')) t where private.tribe_role(t::uuid, uid) is not null;
  perform private.fill_from_waitlist(eid);
  return eid;
end $$;

create function public.events_list(p_tab text default 'discover', p_search text default null) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); q text := lower(nullif(trim(p_search), ''));
begin
  return coalesce((select jsonb_agg(private.event_card(x.e, uid) order by
      case when p_tab = 'past' then null else (x.e).starts_at end asc nulls last, (x.e).starts_at desc) from (
    select e from events e
    where private.can_see_event(e, uid)
      and (q is null or strpos(lower(e.title || ' ' || e.venue_name), q) > 0)
      and case p_tab
        when 'hosting' then e.creator_id = uid and e.ends_at > now()
        when 'going' then e.status in ('active', 'full') and e.ends_at > now() and (
          exists (select 1 from event_attendees a where a.event_id = e.id and a.user_id = uid and a.status = 'confirmed')
          or exists (select 1 from event_waitlist w where w.event_id = e.id and w.user_id = uid))
        when 'invites' then e.status in ('active', 'full') and exists (select 1 from event_invitations i where i.event_id = e.id and i.invitee_id = uid and i.status = 'pending')
        when 'past' then e.ends_at <= now() and (e.creator_id = uid or exists (select 1 from event_attendees a where a.event_id = e.id and a.user_id = uid))
        else e.status in ('active', 'full') and e.starts_at > now() and e.creator_id <> uid
      end
    order by e.starts_at limit 100) x), '[]');
end $$;

create function public.event_detail(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); e events; host boolean; going boolean;
begin
  select * into e from events where id = p_id;
  if e.id is null or not private.can_see_event(e, uid) then perform private.fail('not_found'); end if;
  host := e.creator_id = uid;
  going := exists (select 1 from event_attendees where event_id = p_id and user_id = uid and status = 'confirmed');
  return private.event_card(e, uid) || jsonb_build_object(
    'description', e.description, 'address', e.address, 'latitude', e.latitude, 'longitude', e.longitude,
    'registration_closes_at', e.registration_closes_at, 'instructions', e.instructions, 'waitlist_enabled', e.waitlist_enabled,
    'allow_referrals', e.allow_referrals, 'cancel_reason', e.cancel_reason, 'category_id', e.category_id,
    'tribe_ids', coalesce((select jsonb_agg(tribe_id) from event_shares where event_id = p_id and tribe_id is not null), '[]'),
    'invitation_id', (select id from event_invitations where event_id = p_id and invitee_id = uid and status = 'pending'),
    'waitlist_position', (select n from (select user_id, row_number() over (order by created_at) n from event_waitlist where event_id = p_id) w where user_id = uid),
    'attendees', case when host or going then coalesce((select jsonb_agg(private.person(user_id) order by joined_at) from event_attendees
        where event_id = p_id and status = 'confirmed' and not private.is_blocked(uid, user_id)), '[]') else '[]'::jsonb end,
    'referrals', case when host then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'message', message,
        'referrer', private.person(referrer_id), 'friend', private.person(friend_id)) order by created_at)
        from event_referrals where event_id = p_id and status = 'pending_creator'), '[]') else '[]'::jsonb end);
end $$;

create function public.join_event(p_id uuid) returns text language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); e events;
begin
  select * into e from events where id = p_id;
  if e.id is null or not private.can_see_event(e, uid) then perform private.fail('not_found'); end if;
  return private.take_seat(p_id, uid);
end $$;

create function public.cancel_attendance(p_id uuid, p_reason text, p_note text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); e events; note text := nullif(trim(p_note), '');
begin
  select * into e from events where id = p_id for update;
  if exists (select 1 from event_waitlist where event_id = p_id and user_id = uid) then
    delete from event_waitlist where event_id = p_id and user_id = uid;
    return;
  end if;
  if coalesce(p_reason, '') not in ('schedule_conflict', 'emergency', 'not_well', 'other') then perform private.fail('required', 'reason'); end if;
  if p_reason = 'other' and note is null then perform private.fail('required', 'note'); end if;
  update event_attendees set status = 'cancelled' where event_id = p_id and user_id = uid and status = 'confirmed';
  if not found then perform private.fail('not_found'); end if;
  insert into event_cancellations (event_id, user_id, reason, note) values (p_id, uid, p_reason, left(note, 300));
  update events set confirmed_count = confirmed_count - 1, status = case when status = 'full' then 'active' else status end where id = p_id;
  perform private.notify(e.creator_id, 'events', 'attendance_cancelled', jsonb_build_object('event_id', p_id, 'reason', p_reason));
  perform private.fill_from_waitlist(p_id);
end $$;

create function public.cancel_event(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); r text := nullif(trim(p_reason), '');
begin
  if r is null or char_length(r) > 300 then perform private.fail('required', 'reason'); end if;
  update events set status = 'cancelled', cancel_reason = r where id = p_id and creator_id = uid and status in ('draft', 'active', 'full');
  if not found then perform private.fail('not_found'); end if;
  perform private.notify(x.user_id, 'events', 'event_cancelled', jsonb_build_object('event_id', p_id, 'reason', r), 'ecancel:' || p_id)
    from (select user_id from event_attendees where event_id = p_id and status = 'confirmed'
          union select user_id from event_waitlist where event_id = p_id) x;
  update event_invitations set status = 'cancelled' where event_id = p_id and status = 'pending';
  update event_referrals set status = 'cancelled' where event_id = p_id and status in ('pending_creator', 'invited');
end $$;

create function public.invite_to_event(p_id uuid, p_user_ids uuid[]) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); f uuid;
begin
  if not exists (select 1 from events where id = p_id and creator_id = uid and status in ('active', 'full')) then perform private.fail('not_found'); end if;
  foreach f in array coalesce(p_user_ids, '{}') loop
    continue when not private.are_friends(uid, f);
    insert into event_invitations (event_id, inviter_id, invitee_id) values (p_id, uid, f) on conflict do nothing;
    perform private.notify(f, 'events', 'event_invite', jsonb_build_object('event_id', p_id), 'einv:' || p_id);
  end loop;
end $$;

create function public.respond_event_invitation(p_id uuid, p_accept boolean) returns text language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); i event_invitations; result text := 'declined';
begin
  select * into i from event_invitations where id = p_id and invitee_id = uid and status = 'pending' for update;
  if i.id is null then perform private.fail('not_found'); end if;
  if p_accept then result := private.take_seat(i.event_id, uid); end if;
  update event_invitations set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now() where id = p_id;
  update event_referrals set status = case when p_accept then 'accepted' else 'friend_declined' end
    where event_id = i.event_id and friend_id = uid and status = 'invited';
  return result;
end $$;

create function public.refer_friend(p_event uuid, p_friend uuid, p_message text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); e events; msg text := nullif(trim(p_message), '');
begin
  select * into e from events where id = p_event;
  if e.id is null or not e.allow_referrals or e.status not in ('active', 'full')
     or not exists (select 1 from event_attendees where event_id = p_event and user_id = uid and status = 'confirmed') then
    perform private.fail('not_allowed');
  end if;
  if e.confirmed_count >= e.total_seats then perform private.fail('event_full'); end if;
  if p_friend is null or not private.are_friends(uid, p_friend) or private.is_blocked(p_friend, e.creator_id) or p_friend = e.creator_id then
    perform private.fail('not_allowed', 'friend');
  end if;
  if msg is null or char_length(msg) > 200 then perform private.fail('required', 'message'); end if;
  if exists (select 1 from event_attendees where event_id = p_event and user_id = p_friend and status = 'confirmed')
     or exists (select 1 from event_referrals where event_id = p_event and friend_id = p_friend and status in ('pending_creator', 'invited')) then
    perform private.fail('request_exists');
  end if;
  insert into event_referrals (event_id, referrer_id, friend_id, message) values (p_event, uid, p_friend, msg);
  perform private.notify(e.creator_id, 'referrals', 'referral_request', jsonb_build_object('event_id', p_event), 'ref:' || p_event || ':' || p_friend);
end $$;

create function public.decide_referral(p_id uuid, p_accept boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); r event_referrals;
begin
  select x.* into r from event_referrals x join events e on e.id = x.event_id
    where x.id = p_id and e.creator_id = uid and x.status = 'pending_creator' for update of x;
  if r.id is null then perform private.fail('not_found'); end if;
  update event_referrals set status = case when p_accept then 'invited' else 'creator_declined' end where id = p_id;
  insert into event_referral_responses (referral_id, responder_id, accepted, note) values (p_id, uid, p_accept, left(nullif(trim(p_note), ''), 200));
  if p_accept then
    insert into event_invitations (event_id, inviter_id, invitee_id, source) values (r.event_id, r.referrer_id, r.friend_id, 'referral')
      on conflict (event_id, invitee_id) do update set status = 'pending', source = 'referral';
    perform private.notify(r.friend_id, 'events', 'event_invite', jsonb_build_object('event_id', r.event_id), 'einv:' || r.event_id);
  end if;
  perform private.notify(r.referrer_id, 'referrals', case when p_accept then 'referral_approved' else 'referral_declined' end,
    jsonb_build_object('event_id', r.event_id), 'refr:' || p_id);
end $$;

create function private.advance_events() returns void language plpgsql security definer set search_path = public as $$
begin
  update events set status = 'completed' where status in ('active', 'full') and ends_at < now();
  update events set status = 'expired' where status = 'draft' and starts_at < now();
  update event_invitations i set status = 'expired' from events e where e.id = i.event_id and i.status = 'pending' and e.starts_at < now();
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tribeo-events', '*/5 * * * *', 'select private.advance_events()');
  end if;
end $$;

grant execute on function
  public.save_event(jsonb, uuid), public.events_list(text, text), public.event_detail(uuid), public.join_event(uuid),
  public.cancel_attendance(uuid, text, text), public.cancel_event(uuid, text), public.invite_to_event(uuid, uuid[]),
  public.respond_event_invitation(uuid, boolean), public.refer_friend(uuid, uuid, text), public.decide_referral(uuid, boolean, text)
to authenticated;
