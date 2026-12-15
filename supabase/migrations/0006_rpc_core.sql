-- 0006: client-facing RPCs (Section 12). Every function is SECURITY DEFINER with a pinned search_path and validates
-- its inputs server-side. Errors are raised as short machine codes (e.g. 'contact_info_blocked') for the client to map.

alter table profiles drop constraint if exists profiles_adult;
alter table profiles add constraint profiles_adult check (date_of_birth is null or date_of_birth <= (current_date - interval '18 years'));

-- ---- internal helpers ----------------------------------------------------------------------------------------------

create or replace function notify_user(p_user uuid, p_type text, p_category text, p_title text, p_body text,
  p_data jsonb default '{}', p_dedupe text default null, p_send_at timestamptz default null)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into notifications (user_id, type, category, title, body, data, dedupe_key, send_at)
  values (p_user, p_type, p_category, p_title, p_body, coalesce(p_data, '{}'), p_dedupe, coalesce(p_send_at, effective_now()))
  on conflict (user_id, dedupe_key) do nothing;
$$;

create or replace function system_message(p_circle uuid, p_body text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into circle_messages (circle_id, user_id, kind, body, moderation) values (p_circle, null, 'system', p_body, 'approved');
$$;

create or replace function require_user() returns uuid language plpgsql stable as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not_authenticated'; end if;
  return u;
end $$;

-- ---- time machine --------------------------------------------------------------------------------------------------

create or replace function get_time_state() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'multiplier', coalesce((value->>'multiplier')::float8, 1),
    'real_start', value->>'real_start',
    'base', value->>'base',
    'now', effective_now(),
    'dev_mode', coalesce((select (value #>> '{}')::boolean from app_config where key = 'dev_mode'), false))
  from app_config where key = 'time_machine';
$$;

-- p_multiplier: simulated seconds per real second (720 => "1 day = 2 minutes"). p_jump_days: skip forward instantly.
create or replace function admin_set_time_multiplier(p_multiplier numeric, p_jump_days numeric default 0) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_now timestamptz;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_multiplier is null or p_multiplier < 1 or p_multiplier > 100000 then raise exception 'invalid_multiplier'; end if;
  if p_jump_days < 0 or p_jump_days > 400 then raise exception 'invalid_jump'; end if;
  v_now := effective_now() + make_interval(secs => (p_jump_days * 86400)::float8);
  update app_config set value = jsonb_build_object('multiplier', p_multiplier, 'real_start', now(), 'base', v_now), updated_at = now()
    where key = 'time_machine';
  update app_config set value = to_jsonb(p_multiplier), updated_at = now() where key = 'time_multiplier';
  return get_time_state();
end $$;

create or replace function admin_reset_time() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update app_config set value = '{"multiplier":1,"real_start":null,"base":null}', updated_at = now() where key = 'time_machine';
  update app_config set value = '1', updated_at = now() where key = 'time_multiplier';
  return get_time_state();
end $$;

-- Dev convenience: lets a tester promote their own account while app_config.dev_mode = true. MUST be switched off
-- before launch (docs/LAUNCH_CHECKLIST.md): `update app_config set value='false' where key='dev_mode'`.
create or replace function dev_promote_self() returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if not coalesce((select (value #>> '{}')::boolean from app_config where key = 'dev_mode'), false) then raise exception 'dev_mode_off'; end if;
  update profiles set role = 'admin' where id = u;
  return 'admin';
end $$;

-- ---- onboarding ---------------------------------------------------------------------------------------------------

create or replace function save_onboarding_draft(p_step int, p_data jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  update profiles set onboarding_step = greatest(0, least(p_step, 20)),
    onboarding_draft = coalesce(onboarding_draft, '{}') || coalesce(p_data, '{}') where id = u;
end $$;

create or replace function record_consent(p_terms_version text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  update profiles set consented_at = now(), terms_version = left(coalesce(p_terms_version, 'v1'), 20) where id = u;
end $$;

create or replace function set_date_of_birth(p_dob date) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if p_dob is null or p_dob > current_date - interval '18 years' then raise exception 'underage'; end if;
  if p_dob < current_date - interval '110 years' then raise exception 'invalid_dob'; end if;
  update profiles set date_of_birth = p_dob where id = u;
end $$;

create or replace function submit_verification(p_selfie_path text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_auto boolean;
begin
  if p_selfie_path is null or p_selfie_path not like u::text || '/%' then raise exception 'invalid_path'; end if;
  insert into verifications (user_id, selfie_path) values (u, p_selfie_path);
  -- Dev auto-approve flag (Section: "temporary dev auto-approve flag"). Real review happens in the admin queue.
  v_auto := coalesce((select (value #>> '{}')::boolean from app_config where key = 'dev_auto_approve_verification'), false);
  if v_auto then
    update verifications set status = 'approved', reviewed_at = now() where user_id = u and status = 'pending';
    update profiles set verified = true, verified_at = now() where id = u;
    return 'approved';
  end if;
  return 'pending';
end $$;

create or replace function get_verification_status() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when (select verified from profiles where id = auth.uid()) then 'approved'
              else coalesce((select status from verifications where user_id = auth.uid() order by created_at desc limit 1), 'none') end;
$$;

create or replace function submit_onboarding(p_payload jsonb, p_embedding float8[] default null) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  u uuid := require_user();
  pr profiles%rowtype;
  v_first text := trim(p_payload->>'first_name');
  v_city uuid := nullif(p_payload->>'city_id', '')::uuid;
  v_interests text[] := coalesce(array(select jsonb_array_elements_text(p_payload->'interests')), '{}');
  v_goals text[] := coalesce(array(select jsonb_array_elements_text(p_payload->'goals')), '{}');
  v_langs text[] := coalesce(array(select jsonb_array_elements_text(p_payload->'languages')), '{en}');
  v_gender text := p_payload->>'gender';
  v_pref circle_type := coalesce(nullif(p_payload->>'circle_pref', '')::circle_type, 'mixed');
begin
  select * into pr from profiles where id = u;
  if pr.date_of_birth is null then raise exception 'dob_required'; end if;
  if pr.consented_at is null then raise exception 'consent_required'; end if;
  if v_first is null or char_length(v_first) < 2 or char_length(v_first) > 30 then raise exception 'invalid_first_name'; end if;
  if v_city is null or not exists (select 1 from cities where id = v_city) then raise exception 'invalid_city'; end if;
  if coalesce(array_length(v_interests, 1), 0) < 5 or array_length(v_interests, 1) > 12 then raise exception 'invalid_interests'; end if;
  if coalesce(array_length(v_goals, 1), 0) < 1 then raise exception 'invalid_goals'; end if;
  if v_pref = 'women_only' and coalesce(v_gender, '') <> 'woman' then raise exception 'circle_type_gender_mismatch'; end if;
  if v_pref = 'men_only' and coalesce(v_gender, '') <> 'man' then raise exception 'circle_type_gender_mismatch'; end if;
  if p_embedding is not null and array_length(p_embedding, 1) <> 1024 then raise exception 'invalid_embedding'; end if;

  update profiles set
    first_name = v_first, city_id = v_city, languages = v_langs, pronouns = left(p_payload->>'pronouns', 30),
    avatar_key = coalesce(p_payload->>'avatar_key', avatar_key), gender = v_gender, circle_pref = v_pref,
    age_pref_range = coalesce((p_payload->>'age_pref_range')::int, 8), interests = v_interests,
    interest_text = left(p_payload->>'interest_text', 120), goals = v_goals,
    personality = p_payload->'personality', values_vec = p_payload->'values', availability = p_payload->'availability',
    budget_band = p_payload->>'budget_band',
    notify_time = coalesce(nullif(p_payload->>'notify_time', '')::time, notify_time),
    timezone = coalesce(nullif(p_payload->>'timezone', ''), timezone),
    interest_embedding = case when p_embedding is not null then p_embedding::extensions.vector(1024) else interest_embedding end,
    onboarding_done = true, onboarding_step = 99
  where id = u;

  insert into match_pool (user_id, city_id) values (u, v_city)
  on conflict (user_id) do update set city_id = excluded.city_id;

  return get_pool_status();
end $$;

create or replace function get_pool_status() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_city uuid; v_count int; v_target int; v_name text; v_open boolean; v_pos int; v_pri int; v_joined timestamptz;
begin
  select city_id into v_city from profiles where id = u;
  if v_city is null then return jsonb_build_object('in_pool', false); end if;
  select name, pool_target, is_open into v_name, v_target, v_open from cities where id = v_city;
  select count(*) into v_count from match_pool mp join profiles p on p.id = mp.user_id where mp.city_id = v_city and p.onboarding_done;
  select priority, joined_at into v_pri, v_joined from match_pool where user_id = u;
  if v_pri is not null then
    select count(*) + 1 into v_pos from match_pool mp where mp.city_id = v_city
      and (mp.priority > v_pri or (mp.priority = v_pri and mp.joined_at < v_joined));
  end if;
  return jsonb_build_object('in_pool', v_pri is not null, 'city_id', v_city, 'city_name', v_name,
    'pool_count', v_count, 'pool_target', v_target, 'city_open', v_open, 'position', v_pos);
end $$;

-- ---- circle lifecycle ---------------------------------------------------------------------------------------------

create or replace function activate_circle(p_circle uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_start timestamptz := effective_now(); r record;
begin
  update circles set status = 'online_phase', started_at = v_start, video_unlocks_at = v_start + interval '30 days',
    backfill_until = v_start + interval '10 days'
  where id = p_circle and status in ('forming','accepting');
  if not found then return; end if;
  perform generate_due_prompts();
  perform system_message(p_circle, 'Your Circle is open. Day 1 starts now — answer today''s question to unlock everyone''s.');
  for r in select user_id from circle_members where circle_id = p_circle and status = 'active' loop
    perform notify_user(r.user_id, 'circle_ready', 'circle', 'Your Circle is ready', 'Everyone said yes. Day 1 starts now.',
      jsonb_build_object('circle_id', p_circle), 'circle_ready:' || p_circle);
  end loop;
end $$;

create or replace function respond_to_circle_invite(p_circle uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); cm circle_members%rowtype; ci circles%rowtype; v_active int; v_decl int;
begin
  select * into cm from circle_members where circle_id = p_circle and user_id = u for update;
  if not found then raise exception 'not_invited'; end if;
  select * into ci from circles where id = p_circle for update;
  if cm.status <> 'invited' then raise exception 'already_responded'; end if;
  if ci.invite_deadline is not null and effective_now() > ci.invite_deadline and ci.status in ('forming','accepting') then
    raise exception 'invite_expired';
  end if;

  if p_accept then
    update circle_members set status = 'active', accepted_at = effective_now(), joined_at = effective_now(), last_active_at = effective_now()
      where circle_id = p_circle and user_id = u;
    delete from match_pool where user_id = u;
    select count(*) into v_active from circle_members where circle_id = p_circle and status = 'active';
    if ci.status in ('forming','accepting') and v_active >= 5 then perform activate_circle(p_circle);
    elsif ci.status in ('online_phase') then
      -- late joiner / backfill: catch-up message
      perform system_message(p_circle, 'A new member joined your Circle.');
    end if;
  else
    select coalesce(declines, 0) into v_decl from match_pool where user_id = u;
    if coalesce(v_decl, (select count(*) from circle_members where user_id = u and declined_at is not null)) >= 2 then
      raise exception 'decline_limit';
    end if;
    update circle_members set status = 'left', declined_at = effective_now() where circle_id = p_circle and user_id = u;
    insert into match_pool (user_id, city_id, declines, priority)
      select u, p.city_id, coalesce(v_decl, 0) + 1, 1 from profiles p where p.id = u
      on conflict (user_id) do update set declines = match_pool.declines + 1, priority = match_pool.priority + 1;
    select count(*) into v_active from circle_members where circle_id = p_circle and status in ('active','invited');
    if v_active < 4 and ci.status in ('forming','accepting') then perform dissolve_circle(p_circle); end if;
  end if;
  return get_circle_home(p_circle);
end $$;

-- Close a circle that could not form; accepted members go back to the pool with priority.
create or replace function dissolve_circle(p_circle uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  for r in select cm.user_id, p.city_id from circle_members cm join profiles p on p.id = cm.user_id
           where cm.circle_id = p_circle and cm.status in ('active','invited') loop
    insert into match_pool (user_id, city_id, priority) values (r.user_id, r.city_id, 2)
      on conflict (user_id) do update set priority = greatest(match_pool.priority, 2);
    perform notify_user(r.user_id, 'circle_dissolved', 'circle', 'We''re finding you another Circle',
      'That group didn''t come together. You''re back at the front of the line.', jsonb_build_object('circle_id', p_circle));
  end loop;
  update circle_members set status = 'left' where circle_id = p_circle and status in ('active','invited');
  update circles set status = 'closed' where id = p_circle;
end $$;

-- Cron: expire unanswered invitations (48h) and dissolve circles that did not reach 5 acceptances.
create or replace function process_circle_invites() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_active int; n int := 0;
begin
  for r in select id from circles where status in ('forming','accepting') and invite_deadline is not null and effective_now() > invite_deadline loop
    select count(*) into v_active from circle_members where circle_id = r.id and status = 'active';
    if v_active >= 4 then
      update circle_members set status = 'left', declined_at = effective_now() where circle_id = r.id and status = 'invited';
      perform activate_circle(r.id);
    else
      perform dissolve_circle(r.id);
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---- home & prompts -----------------------------------------------------------------------------------------------

create or replace function current_prompt_id(p_circle uuid) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select id from daily_prompts where circle_id = p_circle and drops_at <= effective_now() order by day_number desc limit 1;
$$;

create or replace function get_circle_home(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); ci circles%rowtype; v_day int; v_prompt uuid; v_members jsonb; v_my text; v_active int;
begin
  if not is_circle_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle;
  v_day := circle_day(p_circle);
  v_prompt := current_prompt_id(p_circle);
  select status::text into v_my from circle_members where circle_id = p_circle and user_id = u;
  select count(*) into v_active from circle_members where circle_id = p_circle and status in ('active','paused');
  select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', m.user_id, 'first_name', m.first_name, 'avatar_key', m.avatar_key, 'interests', m.interests,
      'shared_interests', m.shared_interests, 'why_fit', m.why_fit, 'status', m.status, 'is_me', m.is_me,
      'photo_path', m.photo_path, 'has_photo', m.has_photo,
      'answered_today', v_prompt is not null and exists (select 1 from responses r where r.prompt_id = v_prompt and r.user_id = m.user_id)
    ) order by m.user_id), '[]'::jsonb) into v_members
  from circle_member_public m where m.circle_id = p_circle;
  return jsonb_build_object(
    'circle', jsonb_build_object('id', ci.id, 'name', ci.name, 'status', ci.status, 'type', ci.type, 'started_at', ci.started_at,
      'video_unlocks_at', ci.video_unlocks_at, 'invite_deadline', ci.invite_deadline, 'backfill_until', ci.backfill_until, 'day', v_day),
    'my_status', v_my, 'active_count', v_active, 'members', v_members, 'current_prompt_id', v_prompt, 'now', effective_now());
end $$;

create or replace function get_my_circles() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'status', c.status, 'my_status', cm.status,
      'started_at', c.started_at, 'day', circle_day(c.id), 'invite_deadline', c.invite_deadline) order by c.created_at desc), '[]'::jsonb)
  from circle_members cm join circles c on c.id = cm.circle_id
  where cm.user_id = auth.uid() and cm.status in ('invited','active','paused') and c.status <> 'closed';
$$;

create or replace function allowed_kinds_for_day(p_kinds response_kind[], p_day int) returns response_kind[]
language sql immutable as $$
  select coalesce(array(select k from unnest(p_kinds) k
    where k = 'text' or (k = 'voice' and p_day >= reveal_day('voice')) or (k = 'photo' and p_day >= reveal_day('photo'))
       or (k = 'video' and p_day >= reveal_day('video_answers'))), '{text}'::response_kind[]);
$$;

create or replace function get_today_prompt(p_circle uuid, p_day int default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); dp daily_prompts%rowtype; v_day int; v_status text; v_answered jsonb; v_mine uuid; v_host text;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  v_day := circle_day(p_circle);
  select * into dp from daily_prompts where circle_id = p_circle and drops_at <= effective_now()
    and (p_day is null or day_number = p_day) order by day_number desc limit 1;
  if not found then return jsonb_build_object('prompt', null, 'day', v_day); end if;
  select first_name into v_host from profiles where id = dp.host_id;
  select id into v_mine from responses where prompt_id = dp.id and user_id = u;
  select coalesce(jsonb_agg(jsonb_build_object('user_id', r.user_id, 'is_late', r.is_late, 'response_id', case when v_mine is not null then r.id end)), '[]'::jsonb)
    into v_answered from responses r where r.prompt_id = dp.id and r.moderation <> 'removed'
      and (r.user_id = u or not is_blocked_between(u, r.user_id));
  v_status := case when effective_now() > dp.expires_at then 'closed'
                   when effective_now() > dp.drops_at + make_interval(hours => config_int('prompt_window_hours', 24)) then 'late'
                   else 'open' end;
  return jsonb_build_object('day', v_day,
    'prompt', jsonb_build_object('id', dp.id, 'day_number', dp.day_number, 'text', dp.text, 'theme', dp.theme,
      'allowed_kinds', allowed_kinds_for_day(dp.allowed_kinds, v_day), 'host_id', dp.host_id, 'host_name', v_host,
      'is_host', dp.host_id = u, 'drops_at', dp.drops_at, 'expires_at', dp.expires_at, 'status', v_status),
    'answered', v_answered, 'my_response_id', v_mine);
end $$;

-- ---- answers --------------------------------------------------------------------------------------------------------

create or replace function submit_response(p_prompt uuid, p_kind response_kind, p_body text default null,
  p_media_path text default null, p_duration int default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  u uuid := require_user(); dp daily_prompts%rowtype; v_day int; v_late boolean; v_mod moderation_status := 'approved';
  v_sev int; v_cats text[]; v_contact boolean; v_id uuid; v_crisis boolean := false; v_body text := nullif(trim(coalesce(p_body, '')), '');
begin
  select * into dp from daily_prompts where id = p_prompt;
  if not found then raise exception 'prompt_not_found'; end if;
  if not is_active_member(dp.circle_id) then raise exception 'not_a_member'; end if;
  if (select status from profiles where id = u) in ('banned','suspended','deleted') then raise exception 'account_restricted'; end if;
  if dp.drops_at > effective_now() then raise exception 'prompt_not_open'; end if;
  if effective_now() > dp.expires_at then raise exception 'prompt_closed'; end if;
  if exists (select 1 from responses where prompt_id = p_prompt and user_id = u) then raise exception 'already_answered'; end if;

  v_day := circle_day(dp.circle_id);
  if not (p_kind = any (allowed_kinds_for_day(dp.allowed_kinds, v_day))) then raise exception 'kind_not_allowed'; end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) > 1000) then raise exception 'invalid_text'; end if;
  if p_kind <> 'text' then
    if p_media_path is null or p_media_path not like dp.circle_id::text || '/' || u::text || '/%' then raise exception 'invalid_media'; end if;
    if v_body is not null and char_length(v_body) > 1000 then raise exception 'invalid_text'; end if;
  end if;
  if p_kind = 'voice' and (p_duration is null or p_duration < 1 or p_duration > 60) then raise exception 'invalid_duration'; end if;

  select s.severity, s.categories, s.contact_info into v_sev, v_cats, v_contact from moderation_screen(v_body, v_day) s;
  if v_contact and v_day < reveal_day('photo') then raise exception 'contact_info_blocked'; end if;
  if v_sev >= 2 and not ('self_harm' = any (v_cats) and not (v_cats && array['threat','harassment','sexual','scam'])) then v_mod := 'flagged'; end if;
  if 'self_harm' = any (v_cats) then v_crisis := true; end if;

  v_late := effective_now() > dp.drops_at + make_interval(hours => config_int('prompt_window_hours', 24));
  insert into responses (prompt_id, circle_id, user_id, kind, body, media_path, duration_sec, is_late, moderation)
  values (p_prompt, dp.circle_id, u, p_kind, v_body, p_media_path, p_duration, v_late, v_mod) returning id into v_id;

  if v_sev >= 1 or p_kind <> 'text' then
    insert into moderation_events (user_id, content_type, content_id, provider, categories, severity, action)
    values (u, 'response', v_id, 'rules', to_jsonb(v_cats), v_sev,
      case when v_crisis then 'escalate' when v_mod = 'flagged' then 'hold' when p_kind <> 'text' then 'media_unscreened' else 'log' end);
  end if;
  update circle_members set last_active_at = effective_now() where circle_id = dp.circle_id and user_id = u;

  -- "Someone answered": no content leak, max 2 per member per day.
  insert into notifications (user_id, type, category, title, body, data, send_at)
  select cm.user_id, 'answered', 'answered',
         (select first_name from profiles where id = u) || ' answered', 'Answer to unlock theirs',
         jsonb_build_object('circle_id', dp.circle_id, 'prompt_id', p_prompt), effective_now()
  from circle_members cm
  where cm.circle_id = dp.circle_id and cm.user_id <> u and cm.status in ('active','paused')
    and not is_blocked_between(u, cm.user_id)
    and not exists (select 1 from responses r2 where r2.prompt_id = p_prompt and r2.user_id = cm.user_id)
    and (select count(*) from notifications n where n.user_id = cm.user_id and n.type = 'answered'
         and n.send_at > effective_now() - interval '1 day') < 2;

  return jsonb_build_object('id', v_id, 'is_late', v_late, 'moderation', v_mod, 'crisis', v_crisis);
end $$;

create or replace function send_appreciation(p_response uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); r responses%rowtype; v_note text := trim(coalesce(p_note, '')); v_id uuid; v_sev int; v_cats text[]; v_contact boolean;
begin
  select * into r from responses where id = p_response;
  if not found then raise exception 'not_found'; end if;
  if r.user_id = u then raise exception 'cannot_appreciate_self'; end if;
  if not is_active_member(r.circle_id) or not has_answered(r.prompt_id) or r.moderation <> 'approved' or is_blocked_between(u, r.user_id) then
    raise exception 'not_allowed';
  end if;
  if char_length(v_note) < 1 or char_length(v_note) > 140 then raise exception 'invalid_note'; end if;
  if exists (select 1 from appreciation_notes where response_id = p_response and from_user = u) then raise exception 'already_sent'; end if;
  if exists (select 1 from appreciation_notes where from_user = u and to_user = r.user_id and created_at > effective_now() - interval '1 day') then
    raise exception 'daily_limit';
  end if;
  select s.severity, s.categories, s.contact_info into v_sev, v_cats, v_contact from moderation_screen(v_note, circle_day(r.circle_id)) s;
  if v_contact and circle_day(r.circle_id) < reveal_day('photo') then raise exception 'contact_info_blocked'; end if;
  if v_sev >= 2 then raise exception 'content_not_allowed'; end if;
  insert into appreciation_notes (response_id, from_user, to_user, note) values (p_response, u, r.user_id, v_note) returning id into v_id;
  perform notify_user(r.user_id, 'appreciation', 'appreciation', 'Someone appreciated your answer', 'Open to read their note',
    jsonb_build_object('circle_id', r.circle_id, 'response_id', p_response, 'note_id', v_id));
  return jsonb_build_object('id', v_id);
end $$;

create or replace function get_my_appreciation_notes() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'note', n.note, 'created_at', n.created_at, 'read', n.read_at is not null,
      'from_first_name', p.first_name, 'from_avatar_key', p.avatar_key, 'response_id', n.response_id) order by n.created_at desc), '[]'::jsonb)
  from appreciation_notes n join profiles p on p.id = n.from_user
  where n.to_user = auth.uid() and not is_blocked_between(auth.uid(), n.from_user);
$$;

create or replace function mark_notes_read() returns void language sql security definer set search_path = public, pg_temp as $$
  update appreciation_notes set read_at = effective_now() where to_user = auth.uid() and read_at is null;
$$;

-- ---- thread ---------------------------------------------------------------------------------------------------------

create or replace function post_message(p_circle uuid, p_body text default null, p_kind text default 'text',
  p_media_path text default null, p_reply_to uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_day int; v_body text := nullif(trim(coalesce(p_body, '')), ''); v_sev int; v_cats text[]; v_contact boolean;
  v_mod moderation_status := 'approved'; v_id uuid; v_row circle_messages%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  if (select status from profiles where id = u) in ('banned','suspended','deleted') then raise exception 'account_restricted'; end if;
  if p_kind not in ('text','voice') then raise exception 'invalid_kind'; end if;
  v_day := circle_day(p_circle);
  if p_kind = 'text' and (v_body is null or char_length(v_body) > 2000) then raise exception 'invalid_text'; end if;
  if p_kind = 'voice' then
    if v_day < reveal_day('voice') then raise exception 'kind_not_allowed'; end if;
    if p_media_path is null or p_media_path not like p_circle::text || '/' || u::text || '/%' then raise exception 'invalid_media'; end if;
  end if;
  if p_reply_to is not null and not exists (select 1 from circle_messages where id = p_reply_to and circle_id = p_circle) then raise exception 'invalid_reply'; end if;
  select s.severity, s.categories, s.contact_info into v_sev, v_cats, v_contact from moderation_screen(v_body, v_day) s;
  if v_contact and v_day < reveal_day('photo') then raise exception 'contact_info_blocked'; end if;
  if v_sev >= 2 and not ('self_harm' = any (v_cats) and not (v_cats && array['threat','harassment','sexual','scam'])) then v_mod := 'flagged'; end if;
  insert into circle_messages (circle_id, user_id, kind, body, media_path, reply_to, moderation)
  values (p_circle, u, p_kind, v_body, p_media_path, p_reply_to, v_mod) returning * into v_row;
  if v_sev >= 1 then
    insert into moderation_events (user_id, content_type, content_id, provider, categories, severity, action)
    values (u, 'message', v_row.id, 'rules', to_jsonb(v_cats), v_sev, case when v_mod = 'flagged' then 'hold' else 'log' end);
  end if;
  update circle_members set last_active_at = effective_now() where circle_id = p_circle and user_id = u;
  return to_jsonb(v_row) || jsonb_build_object('crisis', 'self_harm' = any (v_cats));
end $$;

create or replace function delete_message(p_id uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); m circle_messages%rowtype;
begin
  select * into m from circle_messages where id = p_id and user_id = u;
  if not found then raise exception 'not_found'; end if;
  if effective_now() - m.created_at > interval '5 minutes' then raise exception 'delete_window_passed'; end if;
  update circle_messages set deleted_at = effective_now(), body = null, media_path = null where id = p_id;
end $$;

-- ---- safety ---------------------------------------------------------------------------------------------------------

create or replace function block_user(p_user uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if p_user = u then raise exception 'invalid_target'; end if;
  insert into blocks (blocker, blocked) values (u, p_user) on conflict do nothing;
end $$;

create or replace function unblock_user(p_user uuid) returns void language sql security definer set search_path = public, pg_temp as $$
  delete from blocks where blocker = auth.uid() and blocked = p_user;
$$;

create or replace function report_content(p_target_user uuid, p_target_type text, p_target_id uuid, p_reason text, p_details text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_id uuid;
begin
  if p_reason is null or char_length(p_reason) < 2 or char_length(p_reason) > 60 then raise exception 'invalid_reason'; end if;
  if p_target_type not in ('user','response','message','circle') then raise exception 'invalid_target'; end if;
  if p_target_user = u then raise exception 'invalid_target'; end if;
  insert into reports (reporter, target_user, target_type, target_id, reason, details)
  values (u, p_target_user, p_target_type, p_target_id, p_reason, left(p_details, 1000)) returning id into v_id;
  -- Reported content is held for review: hide the specific response/message from everyone else.
  if p_target_type = 'response' then update responses set moderation = 'flagged' where id = p_target_id and user_id = p_target_user and moderation = 'approved'; end if;
  if p_target_type = 'message' then update circle_messages set moderation = 'flagged' where id = p_target_id and user_id = p_target_user and moderation = 'approved'; end if;
  return v_id;
end $$;

create or replace function leave_circle(p_circle uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_name text; v_left int;
begin
  update circle_members set status = 'left' where circle_id = p_circle and user_id = u and status in ('invited','active','paused');
  if not found then raise exception 'not_a_member'; end if;
  select first_name into v_name from profiles where id = u;
  perform system_message(p_circle, v_name || ' has stepped away from the Circle.');
  select count(*) into v_left from circle_members where circle_id = p_circle and status in ('active','paused');
  if v_left < 2 then update circles set status = 'closed' where id = p_circle; end if;
end $$;

create or replace function pause_membership(p_circle uuid, p_days int) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if p_days is null or p_days < 1 or p_days > 14 then raise exception 'invalid_days'; end if;
  update circle_members set status = 'paused', paused_until = effective_now() + make_interval(days => p_days)
    where circle_id = p_circle and user_id = u and status in ('active','paused');
  if not found then raise exception 'not_a_member'; end if;
  perform system_message(p_circle, (select first_name from profiles where id = u) || ' is taking a short break.');
end $$;

create or replace function resume_membership(p_circle uuid) returns void language sql security definer set search_path = public, pg_temp as $$
  update circle_members set status = 'active', paused_until = null where circle_id = p_circle and user_id = auth.uid() and status = 'paused';
$$;

create or replace function process_paused_members() returns int language sql security definer set search_path = public, pg_temp as $$
  with x as (update circle_members set status = 'active', paused_until = null where status = 'paused' and paused_until <= effective_now() returning 1)
  select count(*)::int from x;
$$;

-- ---- notifications / devices ----------------------------------------------------------------------------------------

create or replace function register_device_token(p_token text, p_platform text) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if p_token is null or char_length(p_token) < 10 then raise exception 'invalid_token'; end if;
  insert into device_tokens (user_id, token, platform) values (u, p_token, p_platform)
  on conflict (token) do update set user_id = u, platform = excluded.platform, updated_at = now();
end $$;

create or replace function mark_notifications_read(p_ids uuid[] default null) returns void language sql security definer set search_path = public, pg_temp as $$
  update notifications set read_at = effective_now() where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
$$;

-- ---- account --------------------------------------------------------------------------------------------------------

create or replace function export_my_data() returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  return jsonb_build_object(
    'profile', (select to_jsonb(p) - 'interest_embedding' from profiles p where p.id = u),
    'responses', coalesce((select jsonb_agg(to_jsonb(r)) from responses r where r.user_id = u), '[]'),
    'messages', coalesce((select jsonb_agg(to_jsonb(m)) from circle_messages m where m.user_id = u), '[]'),
    'notes_sent', coalesce((select jsonb_agg(to_jsonb(n)) from appreciation_notes n where n.from_user = u), '[]'),
    'notes_received', coalesce((select jsonb_agg(to_jsonb(n)) from appreciation_notes n where n.to_user = u), '[]'),
    'circles', coalesce((select jsonb_agg(to_jsonb(c)) from circle_members c where c.user_id = u), '[]'),
    'trusted_contacts', coalesce((select jsonb_agg(to_jsonb(t)) from trusted_contacts t where t.user_id = u), '[]'),
    'exported_at', now());
end $$;

-- Immediate erasure: remove from circles/pools, then delete the auth user (cascades profile + owned rows).
create or replace function delete_account() returns void language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare u uuid := require_user(); r record;
begin
  for r in select circle_id from circle_members where user_id = u and status in ('invited','active','paused') loop
    perform leave_circle(r.circle_id);
  end loop;
  delete from match_pool where user_id = u;
  delete from auth.users where id = u;
end $$;

-- ---- admin (matching entry point; execution is completed in 0009_matching.sql) ---------------------------------------

create or replace function admin_run_matching(p_city uuid) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_pool int;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  select count(*) into v_pool from match_pool mp join profiles p on p.id = mp.user_id
    where mp.city_id = p_city and p.onboarding_done and p.verified and p.status = 'active';
  insert into matching_runs (city_id, requested_by, status) values (p_city, auth.uid(), 'requested') returning id into v_id;
  return jsonb_build_object('run_id', v_id, 'pool_size', v_pool);
end $$;

-- ---- grants ---------------------------------------------------------------------------------------------------------
grant execute on function
  get_time_state(), admin_set_time_multiplier(numeric, numeric), admin_reset_time(), dev_promote_self(),
  save_onboarding_draft(int, jsonb), record_consent(text), set_date_of_birth(date), submit_verification(text), get_verification_status(),
  submit_onboarding(jsonb, float8[]), get_pool_status(), respond_to_circle_invite(uuid, boolean), get_circle_home(uuid), get_my_circles(),
  get_today_prompt(uuid, int), submit_response(uuid, response_kind, text, text, int), send_appreciation(uuid, text),
  get_my_appreciation_notes(), mark_notes_read(), post_message(uuid, text, text, text, uuid), delete_message(uuid), block_user(uuid),
  unblock_user(uuid), report_content(uuid, text, uuid, text, text), leave_circle(uuid), pause_membership(uuid, int), resume_membership(uuid),
  register_device_token(text, text), mark_notifications_read(uuid[]), export_my_data(), delete_account(), admin_run_matching(uuid)
to authenticated;
