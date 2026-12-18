alter table public.user_preferences
  add column if not exists availability_visibility text not null default 'friends'
    check (availability_visibility in ('private', 'friends', 'everyone'));

alter table public.support_tickets
  add column if not exists category text not null default 'other'
    check (category in ('account', 'safety', 'bug', 'idea', 'other'));

create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  report_id uuid references public.safety_reports on delete set null,
  moderation_action_id uuid references public.moderation_actions on delete set null,
  message text not null check (char_length(message) between 1 and 2000),
  screenshot_path text,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  resolution text,
  reviewed_by uuid references auth.users on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists appeals_user_created_idx on public.appeals (user_id, created_at desc);
alter table public.appeals enable row level security;

create or replace function public.get_privacy_settings() returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); result jsonb;
begin
  insert into user_preferences (user_id) values (uid) on conflict (user_id) do nothing;
  select to_jsonb(p) - 'user_id' - 'updated_at' into result
  from user_preferences p where p.user_id = uid;
  return result;
end $$;

create or replace function public.save_privacy_settings(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if coalesce(p ->> 'who_can_request', 'everyone') not in ('everyone', 'friends_of_friends', 'nobody') then perform private.fail('invalid', 'who_can_request'); end if;
  if coalesce(p ->> 'distance_visibility', 'everyone') not in ('everyone', 'friends', 'hidden') then perform private.fail('invalid', 'distance_visibility'); end if;
  if coalesce(p ->> 'profile_visibility', 'everyone') not in ('everyone', 'friends', 'tribes') then perform private.fail('invalid', 'profile_visibility'); end if;
  if coalesce(p ->> 'who_can_message', 'friends') not in ('everyone', 'friends', 'nobody') then perform private.fail('invalid', 'who_can_message'); end if;
  if coalesce(p ->> 'who_can_follow', 'everyone') not in ('everyone', 'approval', 'nobody') then perform private.fail('invalid', 'who_can_follow'); end if;
  if coalesce(p ->> 'availability_visibility', 'friends') not in ('private', 'friends', 'everyone') then perform private.fail('invalid', 'availability_visibility'); end if;
  insert into user_preferences (user_id) values (uid) on conflict (user_id) do nothing;
  update user_preferences set
    who_can_request = coalesce(p ->> 'who_can_request', who_can_request),
    discoverable = coalesce((p ->> 'discoverable')::boolean, discoverable),
    distance_visibility = coalesce(p ->> 'distance_visibility', distance_visibility),
    profile_visibility = coalesce(p ->> 'profile_visibility', profile_visibility),
    who_can_message = coalesce(p ->> 'who_can_message', who_can_message),
    who_can_follow = coalesce(p ->> 'who_can_follow', who_can_follow),
    show_online = coalesce((p ->> 'show_online')::boolean, show_online),
    show_last_seen = coalesce((p ->> 'show_last_seen')::boolean, show_last_seen),
    show_read_receipts = coalesce((p ->> 'show_read_receipts')::boolean, show_read_receipts),
    show_typing = coalesce((p ->> 'show_typing')::boolean, show_typing),
    contact_discovery = coalesce((p ->> 'contact_discovery')::boolean, contact_discovery),
    availability_visibility = coalesce(p ->> 'availability_visibility', availability_visibility)
  where user_id = uid;
  return public.get_privacy_settings();
end $$;

create or replace function private.planner_activity(kind text, id uuid, title text, starts_at timestamptz, venue text, extra jsonb default '{}')
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'kind', kind, 'id', id, 'title', title, 'starts_at', starts_at, 'venue', venue
  ) || coalesce(extra, '{}'::jsonb)
$$;

create or replace function public.planner_home() returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); result jsonb;
begin
  select jsonb_build_object(
    'upcoming_plans', coalesce((
      select jsonb_agg(to_jsonb(pl) order by pl.starts_at) from personal_plans pl
      where pl.user_id = uid and pl.starts_at >= now() - interval '1 day'
    ), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(to_jsonb(pl) order by pl.starts_at desc) from (
        select * from personal_plans where user_id = uid and starts_at < now() - interval '1 day'
        order by starts_at desc limit 30
      ) pl
    ), '[]'::jsonb),
    'saved', coalesce((
      select jsonb_agg(item order by starts_at) from (
        select private.planner_activity('event', e.id, e.title, e.starts_at, e.venue_name) as item, e.starts_at
        from saved_activities sa join events e on e.id = sa.event_id
        where sa.user_id = uid and e.starts_at >= now()
        union all
        select private.planner_activity('table_talk', tt.id, tt.message, tt.starts_at, tt.venue_name), tt.starts_at
        from saved_activities sa join table_talks tt on tt.id = sa.table_talk_id
        where sa.user_id = uid and tt.starts_at >= now()
      ) saved_items
    ), '[]'::jsonb),
    'confirmed', coalesce((
      select jsonb_agg(item order by starts_at) from (
        select private.planner_activity('event', e.id, e.title, e.starts_at, e.venue_name,
          jsonb_build_object('friends_attending', (
            select count(*)::int from event_attendees ea
            join friendships f on (f.user_a = uid and f.user_b = ea.user_id) or (f.user_b = uid and f.user_a = ea.user_id)
            where ea.event_id = e.id and ea.status = 'confirmed'
          ))) as item, e.starts_at
        from event_attendees mine join events e on e.id = mine.event_id
        where mine.user_id = uid and mine.status = 'confirmed' and e.starts_at >= now()
        union all
        select private.planner_activity('table_talk', tt.id, tt.message, tt.starts_at, tt.venue_name,
          jsonb_build_object('friends_attending', (
            select count(*)::int from table_talk_participants tp
            join friendships f on (f.user_a = uid and f.user_b = tp.user_id) or (f.user_b = uid and f.user_a = tp.user_id)
            where tp.table_talk_id = tt.id and tp.status = 'joined'
          ))), tt.starts_at
        from table_talk_participants mine join table_talks tt on tt.id = mine.table_talk_id
        where mine.user_id = uid and mine.status = 'joined' and tt.starts_at >= now()
      ) confirmed_items
    ), '[]'::jsonb),
    'friends_plans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pl.id, 'title', pl.title, 'starts_at', pl.starts_at, 'place', pl.place,
        'owner', private.person(pl.user_id)
      ) order by pl.starts_at)
      from personal_plans pl
      join friendships f on (f.user_a = uid and f.user_b = pl.user_id) or (f.user_b = uid and f.user_a = pl.user_id)
      where pl.visibility = 'friends' and pl.starts_at >= now()
        and not private.is_blocked(uid, pl.user_id)
    ), '[]'::jsonb),
    'suggestions', coalesce((
      select jsonb_agg(item order by score desc, starts_at) from (
        select private.planner_activity('event', e.id, e.title, e.starts_at, e.venue_name,
          jsonb_build_object('score', score)) as item, e.starts_at, score
        from events e
        cross join lateral (
          select (
            case when exists (
              select 1 from user_interests ui join interests i on i.id = ui.interest_id
              join categories c on c.id = e.category_id
              where ui.user_id = uid and lower(i.category) = lower(c.slug)
            ) then 2 else 0 end
            + case when exists (
              select 1 from user_activities ua
              where ua.user_id = uid and ua.availability ? lower(to_char(e.starts_at, 'Dy'))
            ) then 1 else 0 end
          ) as score
        ) scored
        where e.status in ('active', 'full') and e.starts_at >= now() and e.creator_id <> uid
          and not exists (select 1 from event_attendees ea where ea.event_id = e.id and ea.user_id = uid and ea.status = 'confirmed')
          and not exists (select 1 from saved_activities sa where sa.user_id = uid and sa.event_id = e.id)
          and not private.is_blocked(uid, e.creator_id)
        order by score desc, e.starts_at limit 10
      ) suggested
    ), '[]'::jsonb),
    'reminders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'plan_id', r.plan_id, 'event_id', r.event_id,
        'remind_at', r.remind_at, 'title', coalesce(pl.title, e.title)
      ) order by r.remind_at)
      from activity_reminders r
      left join personal_plans pl on pl.id = r.plan_id
      left join events e on e.id = r.event_id
      where r.user_id = uid and r.sent_at is null and r.remind_at <= now() + interval '7 days'
    ), '[]'::jsonb),
    'availability', coalesce((select availability from user_activities where user_id = uid), '{}'::jsonb),
    'availability_visibility', coalesce((select availability_visibility from user_preferences where user_id = uid), 'friends')
  ) into result;
  return result;
end $$;

create or replace function public.save_plan(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  v_plan_id uuid := case when (p ->> 'id') ~ '^[0-9a-fA-F-]{36}$' then (p ->> 'id')::uuid end;
  starts timestamptz := (p ->> 'starts_at')::timestamptz;
  reminder int := coalesce((p ->> 'reminder_minutes')::int, 0);
  result jsonb;
begin
  if length(trim(coalesce(p ->> 'title', ''))) not between 1 and 80 then perform private.fail('invalid', 'title'); end if;
  if starts is null then perform private.fail('invalid', 'starts_at'); end if;
  if coalesce(p ->> 'visibility', 'private') not in ('private', 'friends') then perform private.fail('invalid', 'visibility'); end if;
  if reminder not in (0, 15, 60, 1440) then perform private.fail('invalid', 'reminder_minutes'); end if;
  if v_plan_id is null then
    insert into personal_plans (user_id, title, starts_at, place, notes, visibility)
    values (uid, trim(p ->> 'title'), starts, nullif(trim(coalesce(p ->> 'place', '')), ''),
      nullif(trim(coalesce(p ->> 'notes', '')), ''), coalesce(p ->> 'visibility', 'private'))
    returning id into v_plan_id;
  else
    update personal_plans set
      title = trim(p ->> 'title'), starts_at = starts,
      place = nullif(trim(coalesce(p ->> 'place', '')), ''),
      notes = nullif(trim(coalesce(p ->> 'notes', '')), ''),
      visibility = coalesce(p ->> 'visibility', visibility)
    where id = v_plan_id and user_id = uid;
    if not found then perform private.fail('not_found', 'id'); end if;
  end if;
  delete from activity_reminders r where r.user_id = uid and r.plan_id = v_plan_id and r.sent_at is null;
  if reminder > 0 then
    insert into activity_reminders (user_id, plan_id, remind_at)
    values (uid, v_plan_id, starts - make_interval(mins => reminder));
  end if;
  select to_jsonb(pl) into result from personal_plans pl where pl.id = v_plan_id;
  return result;
end $$;

create or replace function public.delete_plan(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from personal_plans where id = p_id and user_id = uid;
  if not found then perform private.fail('not_found', 'id'); end if;
end $$;

create or replace function public.save_activity(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_kind = 'event' then
    if not exists (select 1 from events where id = p_id) then perform private.fail('not_found', 'id'); end if;
    insert into saved_activities (user_id, event_id) values (uid, p_id) on conflict do nothing;
  elsif p_kind = 'table_talk' then
    if not exists (select 1 from table_talks where id = p_id) then perform private.fail('not_found', 'id'); end if;
    insert into saved_activities (user_id, table_talk_id) values (uid, p_id) on conflict do nothing;
  else
    perform private.fail('invalid', 'kind');
  end if;
end $$;

create or replace function public.unsave_activity(p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_kind = 'event' then
    delete from saved_activities where user_id = uid and event_id = p_id;
  elsif p_kind = 'table_talk' then
    delete from saved_activities where user_id = uid and table_talk_id = p_id;
  else
    perform private.fail('invalid', 'kind');
  end if;
end $$;

create or replace function public.dismiss_reminder(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update activity_reminders set sent_at = now() where id = p_id and user_id = uid and sent_at is null;
end $$;

create or replace function public.save_availability(p jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); availability jsonb := coalesce(p -> 'availability', '{}'::jsonb);
begin
  if jsonb_typeof(availability) <> 'object' or pg_column_size(availability) > 2000 then
    perform private.fail('invalid', 'availability');
  end if;
  if coalesce(p ->> 'availability_visibility', 'friends') not in ('private', 'friends', 'everyone') then
    perform private.fail('invalid', 'availability_visibility');
  end if;
  insert into user_activities (user_id, availability) values (uid, availability)
  on conflict (user_id) do update set availability = excluded.availability, updated_at = now();
  insert into user_preferences (user_id, availability_visibility)
  values (uid, coalesce(p ->> 'availability_visibility', 'friends'))
  on conflict (user_id) do update set availability_visibility = excluded.availability_visibility;
end $$;

create or replace function public.safety_home() returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); result jsonb;
begin
  select jsonb_build_object(
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'target_type', r.target_type, 'reason', r.reason, 'status', r.status,
        'resolution', r.resolution, 'created_at', r.created_at, 'resolved_at', r.resolved_at
      ) order by r.created_at desc)
      from (select * from safety_reports where reporter_id = uid order by created_at desc limit 30) r
    ), '[]'::jsonb),
    'appeals', coalesce((
      select jsonb_agg(to_jsonb(a) order by a.created_at desc)
      from (select id, message, status, resolution, created_at, reviewed_at from appeals
        where user_id = uid order by created_at desc limit 30) a
    ), '[]'::jsonb),
    'support', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'category', s.category, 'message', s.message, 'status', s.status, 'created_at', s.created_at
      ) order by s.created_at desc)
      from (select * from support_tickets where user_id = uid order by created_at desc limit 30) s
    ), '[]'::jsonb),
    'restrictions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'action', m.action, 'reason', m.reason, 'expires_at', m.expires_at, 'created_at', m.created_at
      ) order by m.created_at desc)
      from moderation_actions m
      where m.target_user_id = uid and m.action in ('warn', 'restrict', 'suspend', 'ban')
        and (m.expires_at is null or m.expires_at > now())
    ), '[]'::jsonb),
    'verification', coalesce((
      select jsonb_build_object('status', v.status, 'reason', v.reason, 'created_at', v.created_at)
      from user_verifications v where v.user_id = uid order by v.created_at desc limit 1
    ), jsonb_build_object('status', 'none')),
    'blocked_count', (select count(*)::int from blocked_users where blocker_id = uid)
  ) into result;
  return result;
end $$;

create or replace function public.submit_appeal(p jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); appeal_id uuid;
begin
  if length(trim(coalesce(p ->> 'message', ''))) not between 1 and 2000 then perform private.fail('invalid', 'message'); end if;
  insert into appeals (user_id, message, screenshot_path)
  values (uid, trim(p ->> 'message'), nullif(trim(coalesce(p ->> 'screenshot_path', '')), ''))
  returning id into appeal_id;
  return appeal_id;
end $$;

create or replace function public.submit_support(p jsonb) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); ticket_id uuid;
begin
  if coalesce(p ->> 'category', 'other') not in ('account', 'safety', 'bug', 'idea', 'other') then perform private.fail('invalid', 'category'); end if;
  if length(trim(coalesce(p ->> 'message', ''))) not between 1 and 2000 then perform private.fail('invalid', 'message'); end if;
  insert into support_tickets (user_id, category, message, screenshot_path, app_version, device)
  values (uid, coalesce(p ->> 'category', 'other'), trim(p ->> 'message'),
    nullif(trim(coalesce(p ->> 'screenshot_path', '')), ''),
    nullif(trim(coalesce(p ->> 'app_version', '')), ''),
    nullif(trim(coalesce(p ->> 'device', '')), ''))
  returning id into ticket_id;
  return ticket_id;
end $$;

create or replace function public.export_my_data() returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); result jsonb;
begin
  select jsonb_build_object(
    'exported_at', now(),
    'profile', coalesce((select to_jsonb(up) from user_profiles up where up.user_id = uid), '{}'::jsonb),
    'privacy', public.get_privacy_settings(),
    'interests', coalesce((select jsonb_agg(i.slug) from user_interests ui join interests i on i.id = ui.interest_id where ui.user_id = uid), '[]'::jsonb),
    'plans', coalesce((select jsonb_agg(to_jsonb(pl) order by pl.starts_at) from personal_plans pl where pl.user_id = uid), '[]'::jsonb),
    'saved_activities', coalesce((select jsonb_agg(to_jsonb(sa)) from saved_activities sa where sa.user_id = uid), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at)) from safety_reports r where r.reporter_id = uid), '[]'::jsonb),
    'appeals', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'message', a.message, 'status', a.status, 'created_at', a.created_at)) from appeals a where a.user_id = uid), '[]'::jsonb),
    'support', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'category', s.category, 'message', s.message, 'status', s.status, 'created_at', s.created_at)) from support_tickets s where s.user_id = uid), '[]'::jsonb),
    'notification_settings', coalesce((select to_jsonb(ns) - 'user_id' from notification_settings ns where ns.user_id = uid), '{}'::jsonb)
  ) into result;
  return result;
end $$;

revoke all on function public.get_privacy_settings() from public, anon;
revoke all on function public.save_privacy_settings(jsonb) from public, anon;
revoke all on function public.planner_home() from public, anon;
revoke all on function public.save_plan(jsonb) from public, anon;
revoke all on function public.delete_plan(uuid) from public, anon;
revoke all on function public.save_activity(text, uuid) from public, anon;
revoke all on function public.unsave_activity(text, uuid) from public, anon;
revoke all on function public.dismiss_reminder(uuid) from public, anon;
revoke all on function public.save_availability(jsonb) from public, anon;
revoke all on function public.safety_home() from public, anon;
revoke all on function public.submit_appeal(jsonb) from public, anon;
revoke all on function public.submit_support(jsonb) from public, anon;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.get_privacy_settings() to authenticated;
grant execute on function public.save_privacy_settings(jsonb) to authenticated;
grant execute on function public.planner_home() to authenticated;
grant execute on function public.save_plan(jsonb) to authenticated;
grant execute on function public.delete_plan(uuid) to authenticated;
grant execute on function public.save_activity(text, uuid) to authenticated;
grant execute on function public.unsave_activity(text, uuid) to authenticated;
grant execute on function public.dismiss_reminder(uuid) to authenticated;
grant execute on function public.save_availability(jsonb) to authenticated;
grant execute on function public.safety_home() to authenticated;
grant execute on function public.submit_appeal(jsonb) to authenticated;
grant execute on function public.submit_support(jsonb) to authenticated;
grant execute on function public.export_my_data() to authenticated;
