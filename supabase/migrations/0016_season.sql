-- 0016: circle health, video gate, season vote, meetup concierge, check-in, activity decks, SOS. Idempotent.

-- ---- cafés: the check-in code must never be readable by members -------------------------------------------------------
update cafes set qr_secret = upper(substr(md5(gen_random_uuid()::text), 1, 8)) where qr_secret is null;
alter table cafes alter column qr_secret set default upper(substr(md5(gen_random_uuid()::text), 1, 8));
revoke select on cafes from authenticated;
grant select (id, city_id, name, address, lat, lng, price_band, tags, is_partner, offer, opening_hours, capacity, active) on cafes to authenticated;
alter table meetups add column if not exists slot_votes jsonb not null default '{}';

create or replace function admin_list_cafes() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'city', c.name, 'code', f.qr_secret) order by c.name, f.name)
                   from cafes f join cities c on c.id = f.city_id where f.active), '[]'::jsonb);
end $$;

-- ---- circle health ---------------------------------------------------------------------------------------------------
-- p_circle null = cron run over every running circle (demo circles are never pruned by cron).
create or replace function run_health_check(p_circle uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; m record; v_day int; v_silent int; v_active int; v_engaged int; v_total int; n int := 0;
begin
  for c in select * from circles where status in ('online_phase','season') and started_at is not null and (p_circle is null or id = p_circle) loop
    v_day := circle_day(c.id); v_engaged := 0; v_total := 0;
    for m in select cm.user_id, p.first_name, coalesce(cm.last_active_at, cm.joined_at, c.started_at) as seen
             from circle_members cm join profiles p on p.id = cm.user_id where cm.circle_id = c.id and cm.status = 'active' loop
      v_total := v_total + 1;
      v_silent := floor(extract(epoch from (effective_now() - m.seen)) / 3600)::int;
      if v_silent < 48 then v_engaged := v_engaged + 1; continue; end if;
      perform notify_user(m.user_id, 'nudge', 'circle', 'Your Circle misses you', 'Your Circle would love to hear from you.',
        jsonb_build_object('circle_id', c.id), 'nudge48:' || c.id || ':' || m.seen::date);
      if v_silent >= 72 then
        perform notify_user(m.user_id, 'nudge', 'circle', 'Still here for you', 'One short answer is enough to rejoin the conversation.',
          jsonb_build_object('circle_id', c.id), 'nudge72:' || c.id || ':' || m.seen::date);
      end if;
      if v_silent >= 120 then
        if v_day <= 10 and (p_circle is not null or not c.is_demo) then
          -- Still inside the backfill window: free the seat so someone new can join.
          update circle_members set status = 'removed' where circle_id = c.id and user_id = m.user_id;
          perform system_message(c.id, m.first_name || '''s seat is open again. A new member may join soon.');
          perform notify_user(p.id, 'staff_backfill', 'circle', 'A Circle needs a new member', c.name, jsonb_build_object('circle_id', c.id), 'backfill:' || c.id || ':' || m.user_id)
            from profiles p where p.role in ('admin','moderator');
        elsif not exists (select 1 from circle_messages where circle_id = c.id and kind = 'system' and body like m.first_name || ' has been quiet%' and created_at > effective_now() - interval '14 days') then
          perform system_message(c.id, m.first_name || ' has been quiet for a few days. A kind hello goes a long way.');
        end if;
      end if;
    end loop;
    select count(*) into v_active from circle_members where circle_id = c.id and status in ('active','paused');
    insert into circle_health (circle_id, day, score, signals)
    values (c.id, effective_now()::date, case when v_total = 0 then 0 else (100 * v_engaged / v_total) end,
            jsonb_build_object('active', v_active, 'engaged_48h', v_engaged, 'below_minimum', v_active < 4, 'needs_backfill', v_active < 6 and v_day <= 10))
    on conflict (circle_id, day) do update set score = excluded.score, signals = excluded.signals;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---- video gate --------------------------------------------------------------------------------------------------------
-- The single source of truth for calls; the LiveKit token function uses it too.
create or replace function video_access(p_circle uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ci circles%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle;
  return jsonb_build_object('audio', circle_day(p_circle) >= 25, 'video', ci.video_unlocks_at is not null and effective_now() >= ci.video_unlocks_at,
    'unlocks_at', ci.video_unlocks_at, 'day', circle_day(p_circle), 'room', 'circle-' || p_circle);
end $$;

-- ---- season vote -------------------------------------------------------------------------------------------------------
create or replace function vote_season(p_circle uuid, p_yes boolean) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); s seasons%rowtype; v_yes int; v_start date; r record;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  if not (video_access(p_circle)->>'video')::boolean then raise exception 'too_early'; end if;
  perform 1 from circles where id = p_circle for update;
  select * into s from seasons where circle_id = p_circle order by created_at desc limit 1;
  if not found then insert into seasons (circle_id) values (p_circle) returning * into s; end if;
  if s.status <> 'voting' then return jsonb_build_object('status', s.status); end if;
  update seasons set votes = votes || jsonb_build_object(u::text, p_yes) where id = s.id returning * into s;
  select count(*) into v_yes from jsonb_each(s.votes) v join circle_members m on m.circle_id = p_circle and m.user_id::text = v.key and m.status in ('active','paused')
    where v.value = 'true'::jsonb;
  if v_yes >= 4 then
    v_start := (date_trunc('week', effective_now()) + interval '7 days')::date;
    update seasons set status = 'active', starts_on = v_start where id = s.id;
    update circles set status = 'season', season_starts_on = v_start where id = p_circle;
    perform system_message(p_circle, 'Your Season is on. Eight weeks of café meetups start soon.');
    for r in select user_id from circle_members where circle_id = p_circle and status in ('active','paused') loop
      perform notify_user(r.user_id, 'season', 'meetup', 'Your Season is on', 'We are lining up your first café meetup.', jsonb_build_object('circle_id', p_circle), 'season:' || s.id);
    end loop;
    perform season_tick(p_circle);
    return jsonb_build_object('status', 'active', 'yes', v_yes);
  end if;
  return jsonb_build_object('status', 'voting', 'yes', v_yes);
end $$;

-- ---- concierge ---------------------------------------------------------------------------------------------------------
create or replace function week_meetup_theme(p_week int) returns text language sql immutable as $$
  select (array['First table','Where you come from','Small joys','Play night','Real talk','Try something new','People who shaped you','Full circle'])[greatest(1, least(8, p_week))];
$$;

-- Three slot options from what most members said they can do, each paired with a café in the circle's city.
create or replace function meetup_options(p_circle uuid, p_week int, p_week_start date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_city uuid; v_tz text; v_cafes uuid[]; v_out jsonb := '[]'; s record; i int := 0; v_at timestamptz;
begin
  select ci.city_id, coalesce(c.timezone, 'UTC') into v_city, v_tz from circles ci left join cities c on c.id = ci.city_id where ci.id = p_circle;
  if v_city is null then
    select p.city_id, coalesce(c.timezone, 'UTC') into v_city, v_tz from circle_members m join profiles p on p.id = m.user_id join cities c on c.id = p.city_id
      where m.circle_id = p_circle and m.status in ('active','paused') limit 1;
  end if;
  v_tz := coalesce(v_tz, 'UTC');
  select array_agg(id order by is_partner desc, name) into v_cafes from cafes where city_id = v_city and active;
  for s in
    with avail as (
      select d.key as kind, t.value as part, count(*) as n
      from circle_members m join profiles p on p.id = m.user_id
      cross join lateral jsonb_each(coalesce(p.availability, '{}')) d
      cross join lateral jsonb_array_elements_text(case when jsonb_typeof(d.value) = 'array' then d.value else '[]'::jsonb end) t
      where m.circle_id = p_circle and m.status in ('active','paused') and d.key in ('weekday','weekend')
      group by 1, 2),
    all_slots as (
      select kind, part, n from avail
      union all select * from (values ('weekend','afternoon',0::bigint), ('weekend','morning',0), ('weekday','evening',0)) f(kind, part, n))
    select kind, part from all_slots group by 1, 2 order by max(n) desc, 1, 2 limit 3
  loop
    v_at := ((p_week_start + case when s.kind = 'weekend' then 5 else 2 end + case when i = 2 then 1 else 0 end)
             + case s.part when 'morning' then time '11:00' when 'afternoon' then time '15:00' else time '19:00' end) at time zone v_tz;
    v_out := v_out || jsonb_build_object('id', 'o' || (i + 1), 'at', v_at,
      'cafe_id', case when v_cafes is null then null else v_cafes[1 + ((p_week - 1) * 3 + i) % array_length(v_cafes, 1)] end);
    i := i + 1;
  end loop;
  return v_out;
end $$;

create or replace function confirm_meetup(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare mt meetups%rowtype; o jsonb; r record; v_at timestamptz; v_cafe text;
begin
  select * into mt from meetups where id = p_id and status = 'voting' for update;
  if not found then return; end if;
  select e into o from jsonb_array_elements(mt.options) e
    order by (select count(*) from jsonb_each_text(mt.slot_votes) v where v.value = e->>'id') desc, e->>'at' limit 1;
  v_at := (o->>'at')::timestamptz;
  update meetups set status = 'confirmed', scheduled_at = v_at, cafe_id = (o->>'cafe_id')::uuid where id = p_id;
  select name into v_cafe from cafes where id = (o->>'cafe_id')::uuid;
  perform system_message(mt.circle_id, 'Week ' || mt.week_no || ' is confirmed' || coalesce(' at ' || v_cafe, '') || '.');
  for r in select user_id from circle_members where circle_id = mt.circle_id and status in ('active','paused') loop
    perform notify_user(r.user_id, 'meetup_confirmed', 'meetup', 'Meetup confirmed', coalesce(v_cafe, 'Your café') || ' — tap for the details.',
      jsonb_build_object('meetup_id', p_id), 'mconf:' || p_id);
    if v_at - interval '24 hours' > effective_now() then
      perform notify_user(r.user_id, 'meetup_reminder', 'meetup', 'Meetup tomorrow', coalesce(v_cafe, 'Your Circle') || ' is expecting you.',
        jsonb_build_object('meetup_id', p_id), 'm24:' || p_id, v_at - interval '24 hours');
    end if;
    if v_at - interval '2 hours' > effective_now() then
      perform notify_user(r.user_id, 'meetup_reminder', 'meetup', 'Meetup in two hours', 'Check in when you arrive.',
        jsonb_build_object('meetup_id', p_id), 'm2:' || p_id, v_at - interval '2 hours');
    end if;
  end loop;
end $$;

create or replace function season_tick(p_circle uuid default null) returns int language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; mt record; w int; v_start date; v_opts jsonb; n int := 0;
begin
  for s in select * from seasons where status = 'active' and (p_circle is null or circle_id = p_circle) loop
    for w in 1..s.week_count loop
      v_start := s.starts_on + 7 * (w - 1);
      if effective_now() >= (v_start - 7)::timestamptz and not exists (select 1 from meetups where season_id = s.id and week_no = w) then
        v_opts := meetup_options(s.circle_id, w, v_start);
        -- A week that is already over (large Time Machine jump) is confirmed immediately below.
        insert into meetups (season_id, circle_id, week_no, theme, options, status) values (s.id, s.circle_id, w, week_meetup_theme(w), v_opts, 'voting')
          on conflict (season_id, week_no) do nothing;
        n := n + 1;
      end if;
    end loop;
    for mt in select * from meetups where season_id = s.id and status = 'voting' loop
      if effective_now() >= (select min((e->>'at')::timestamptz) from jsonb_array_elements(mt.options) e) - interval '48 hours'
         or (select count(*) from jsonb_object_keys(mt.slot_votes)) >= (select count(*) from circle_members where circle_id = mt.circle_id and status = 'active') then
        perform confirm_meetup(mt.id);
      end if;
    end loop;
    update meetups set status = 'completed' where season_id = s.id and status = 'confirmed' and scheduled_at + interval '3 hours' < effective_now();
    if exists (select 1 from meetups where season_id = s.id and week_no = s.week_count and status = 'completed') then
      update seasons set status = 'completed' where id = s.id;
    end if;
  end loop;
  return n;
end $$;

-- ---- activity deck -----------------------------------------------------------------------------------------------------
-- Curated fallback deck, personalised with names and the days members answered. The AI function may overwrite it.
create or replace function build_activity_deck(p_meetup uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare mt meetups%rowtype; v_cards jsonb := '[]'; r record; i int; k int := 0;
  bank text[][] := array[
    ['icebreaker','Two-word weather','Describe your week as a weather report, in two words.'],
    ['game','Guess the answer','One person reads a daily prompt aloud. Everyone guesses what another member wrote.'],
    ['reflection','A small win','Share one thing from this week you are quietly pleased about.'],
    ['challenge','Order for your neighbour','Choose a drink for the person on your left and explain why.'],
    ['icebreaker','Unpopular opinion','Share a harmless opinion you would defend to the end.'],
    ['reflection','Before and after','What has changed for you since this Circle started?'],
    ['game','Three clues','Describe a place you love in three clues. The others guess.'],
    ['reflection','Hard season','Tell us about a time that was harder than people realised.'],
    ['challenge','Make a plan','Together, pick one thing to try before the next meetup.']];
  levels int[] := array[1,1,2,1,1,2,2,3,2];
begin
  select * into mt from meetups where id = p_meetup;
  for i in 1..array_length(bank, 1) loop
    v_cards := v_cards || jsonb_build_object('id', 'c' || i, 'type', bank[i][1], 'title', bank[i][2], 'body', bank[i][3], 'duration_min', 10, 'intensity', levels[i]);
  end loop;
  for r in select distinct on (resp.user_id) p.first_name, d.day_number from responses resp
           join daily_prompts d on d.id = resp.prompt_id join profiles p on p.id = resp.user_id
           join circle_members m on m.circle_id = resp.circle_id and m.user_id = resp.user_id and m.status = 'active'
           where resp.circle_id = mt.circle_id and resp.moderation = 'approved' and resp.kind = 'text' order by resp.user_id, random() loop
    k := k + 1;
    v_cards := v_cards || jsonb_build_object('id', 'p' || k, 'type', 'reflection', 'title', 'Tell us more, ' || r.first_name,
      'body', r.first_name || ', tell us the story behind what you shared on Day ' || r.day_number || '.', 'duration_min', 8, 'intensity', 2);
  end loop;
  -- Deep cards so every dial setting has something to offer.
  v_cards := v_cards || jsonb_build_array(
    jsonb_build_object('id','d1','type','reflection','title','What you needed','body','What did you need a year ago that you did not have?','duration_min',12,'intensity',3),
    jsonb_build_object('id','d2','type','reflection','title','Said out loud','body','Tell someone here something you appreciate about them.','duration_min',10,'intensity',3));
  return jsonb_build_object('week', mt.week_no, 'cards', v_cards);
end $$;

-- ---- meetup reads and actions --------------------------------------------------------------------------------------------
create or replace function get_season(p_circle uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); s seasons%rowtype; v_yes int := 0; v_members int; v_weeks jsonb := '[]';
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into s from seasons where circle_id = p_circle order by created_at desc limit 1;
  select count(*) into v_members from circle_members where circle_id = p_circle and status in ('active','paused');
  if s.id is not null then
    select count(*) into v_yes from jsonb_each(s.votes) v join circle_members m on m.circle_id = p_circle and m.user_id::text = v.key and m.status in ('active','paused') where v.value = 'true'::jsonb;
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'week', m.week_no, 'theme', m.theme, 'status', m.status, 'scheduled_at', m.scheduled_at,
        'cafe_name', f.name, 'checked_in', r.checked_in_at is not null) order by m.week_no), '[]'::jsonb) into v_weeks
      from meetups m left join cafes f on f.id = m.cafe_id left join meetup_rsvps r on r.meetup_id = m.id and r.user_id = u where m.season_id = s.id;
  end if;
  return jsonb_build_object('status', coalesce(s.status, 'none'), 'eligible', (video_access(p_circle)->>'video')::boolean,
    'starts_on', s.starts_on, 'week_count', coalesce(s.week_count, 8), 'yes', v_yes, 'needed', 4, 'members', v_members,
    'my_vote', s.votes -> u::text, 'weeks', v_weeks);
end $$;

create or replace function my_meetup(p_id uuid) returns meetups language plpgsql stable security definer set search_path = public, pg_temp as $$
declare mt meetups%rowtype;
begin
  select * into mt from meetups where id = p_id;
  if not found then raise exception 'not_found'; end if;
  if not is_active_member(mt.circle_id) then raise exception 'not_a_member'; end if;
  return mt;
end $$;

create or replace function get_meetup(p_id uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); mt meetups%rowtype := my_meetup(p_id); r meetup_rsvps%rowtype; v_opts jsonb;
begin
  if mt.activity_deck is null and mt.status in ('confirmed','completed') then
    update meetups set activity_deck = build_activity_deck(p_id) where id = p_id returning * into mt;
  end if;
  select * into r from meetup_rsvps where meetup_id = p_id and user_id = u;
  select coalesce(jsonb_agg(jsonb_build_object('id', e->>'id', 'at', e->>'at', 'cafe_name', f.name, 'cafe_address', f.address,
      'votes', (select count(*) from jsonb_each_text(mt.slot_votes) v where v.value = e->>'id')) order by e->>'id'), '[]'::jsonb) into v_opts
    from jsonb_array_elements(mt.options) e left join cafes f on f.id = (e->>'cafe_id')::uuid;
  return jsonb_build_object('id', mt.id, 'circle_id', mt.circle_id, 'week', mt.week_no, 'theme', mt.theme, 'status', mt.status,
    'scheduled_at', mt.scheduled_at, 'options', v_opts, 'my_vote', mt.slot_votes ->> u::text,
    'cafe', (select jsonb_build_object('name', f.name, 'address', f.address, 'lat', f.lat, 'lng', f.lng, 'offer', f.offer) from cafes f where f.id = mt.cafe_id),
    'my_rsvp', r.response, 'checked_in', r.checked_in_at is not null, 'reflected', r.mood is not null,
    'going', (select count(*) from meetup_rsvps x where x.meetup_id = p_id and x.response = 'going'),
    'check_in_open', mt.status in ('confirmed','completed') and effective_now() between mt.scheduled_at - interval '30 minutes' and mt.scheduled_at + interval '2 hours',
    'deck', mt.activity_deck);
end $$;

create or replace function vote_meetup(p_id uuid, p_option text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); mt meetups%rowtype := my_meetup(p_id);
begin
  if mt.status <> 'voting' then raise exception 'voting_closed'; end if;
  if not exists (select 1 from jsonb_array_elements(mt.options) e where e->>'id' = p_option) then raise exception 'invalid_option'; end if;
  update meetups set slot_votes = slot_votes || jsonb_build_object(u::text, p_option) where id = p_id;
  perform season_tick(mt.circle_id);
end $$;

create or replace function rsvp_meetup(p_id uuid, p_response text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); mt meetups%rowtype := my_meetup(p_id);
begin
  insert into meetup_rsvps (meetup_id, user_id, response) values (mt.id, u, p_response)
    on conflict (meetup_id, user_id) do update set response = excluded.response;
end $$;

create or replace function meters_between(lat1 float8, lng1 float8, lat2 float8, lng2 float8) returns float8 language sql immutable as $$
  select 6371000 * 2 * asin(sqrt(power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)));
$$;

-- Location is used once for the distance test and never stored.
create or replace function check_in(p_id uuid, p_code text, p_lat float8 default null, p_lng float8 default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); mt meetups%rowtype := my_meetup(p_id); f cafes%rowtype;
begin
  if mt.status not in ('confirmed','completed') or effective_now() not between mt.scheduled_at - interval '30 minutes' and mt.scheduled_at + interval '2 hours' then
    raise exception 'check_in_closed';
  end if;
  select * into f from cafes where id = mt.cafe_id;
  if f.id is null or upper(trim(coalesce(p_code, ''))) <> f.qr_secret then raise exception 'wrong_code'; end if;
  if f.lat is not null and f.lng is not null then
    if p_lat is null or p_lng is null then raise exception 'location_required'; end if;
    if meters_between(p_lat, p_lng, f.lat, f.lng) > config_int('checkin_radius_m', 200) then raise exception 'too_far'; end if;
  end if;
  insert into meetup_rsvps (meetup_id, user_id, response, checked_in_at) values (p_id, u, 'going', effective_now())
    on conflict (meetup_id, user_id) do update set response = 'going', checked_in_at = effective_now();
end $$;

create or replace function submit_reflection(p_id uuid, p_mood int, p_safety int, p_note text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); mt meetups%rowtype := my_meetup(p_id);
begin
  if p_mood not between 1 and 5 or p_safety not between 1 and 5 then raise exception 'invalid_rating'; end if;
  if mt.scheduled_at is null or effective_now() < mt.scheduled_at then raise exception 'too_early'; end if;
  insert into meetup_rsvps (meetup_id, user_id, mood, safety_pulse, note) values (p_id, u, p_mood, p_safety, left(p_note, 500))
    on conflict (meetup_id, user_id) do update set mood = excluded.mood, safety_pulse = excluded.safety_pulse, note = excluded.note;
  if p_safety <= 2 then
    insert into reports (reporter, target_type, target_id, reason, details) values (u, 'meetup', p_id, 'auto_escalation', 'low_safety_pulse: ' || coalesce(left(p_note, 500), ''));
  end if;
end $$;

-- Flags staff and returns the caller's trusted contacts; the device itself sends the message. No location reaches us.
create or replace function sos(p_meetup uuid default null) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if p_meetup is not null then perform my_meetup(p_meetup); end if;
  if not exists (select 1 from reports where reporter = u and details = 'sos' and created_at > now() - interval '10 minutes') then
    insert into reports (reporter, target_type, target_id, reason, details) values (u, 'meetup', p_meetup, 'auto_escalation', 'sos');
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('name', name, 'phone', phone)) from trusted_contacts where user_id = u), '[]'::jsonb);
end $$;

-- ---- privileges and schedules -----------------------------------------------------------------------------------------------
revoke all on function run_health_check(uuid), meetup_options(uuid, int, date), confirm_meetup(uuid), season_tick(uuid),
  build_activity_deck(uuid), my_meetup(uuid) from public, anon, authenticated;
revoke all on function admin_list_cafes(), video_access(uuid), vote_season(uuid, boolean), get_season(uuid), get_meetup(uuid),
  vote_meetup(uuid, text), rsvp_meetup(uuid, text), check_in(uuid, text, float8, float8), submit_reflection(uuid, int, int, text), sos(uuid) from public, anon;
grant execute on function admin_list_cafes(), video_access(uuid), vote_season(uuid, boolean), get_season(uuid), get_meetup(uuid),
  vote_meetup(uuid, text), rsvp_meetup(uuid, text), check_in(uuid, text, float8, float8), submit_reflection(uuid, int, int, text), sos(uuid) to authenticated;

-- Members open the app at any Time Machine speed: tick_circle also advances the season.
create or replace function tick_season(p_circle uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  perform season_tick(p_circle);
end $$;
revoke all on function tick_season(uuid) from public, anon;
grant execute on function tick_season(uuid) to authenticated;

select cron.schedule('cs-health', '17 * * * *', 'select public.run_health_check()');
select cron.schedule('cs-season', '*/5 * * * *', 'select public.season_tick()');

-- Deleting a circle (demo cleanup, dissolve) must take its meetups with it.
alter table meetups drop constraint if exists meetups_circle_id_fkey;
alter table meetups add constraint meetups_circle_id_fkey foreign key (circle_id) references circles (id) on delete cascade;
