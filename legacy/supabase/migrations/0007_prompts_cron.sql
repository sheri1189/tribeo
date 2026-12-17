-- 0007: daily prompt engine (bank + host rotation), milestones, lazy ticking and pg_cron schedule.
-- Everything here is plain SQL so it works without Edge Functions; an Edge Function can later *personalise* prompts
-- (source = 'ai') by updating rows before they drop.

alter table prompts_bank add column if not exists min_day int not null default 1;

create or replace function week_theme(p_day int) returns text language sql immutable as $$
  select case least(((p_day - 1) / 7) + 1, 4)
    when 1 then 'Light & Lovely' when 2 then 'Stories & Moments' when 3 then 'Values & Dreams' else 'Real Talk & Anticipation' end;
$$;

-- Ensure prompts exist for every day up to (today + 1) so the host of tomorrow can accept / edit / swap in advance.
create or replace function generate_due_prompts(p_circle uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; d int; n int; v_hosts uuid[]; v_host uuid; b record; made int := 0; v_drop timestamptz; v_wk int;
begin
  for c in select * from circles where status in ('online_phase','season','permanent') and started_at is not null and (p_circle is null or id = p_circle) loop
    d := circle_day(c.id);
    v_hosts := array(select user_id from circle_members where circle_id = c.id and status in ('active','paused') order by accepted_at nulls last, user_id);
    continue when coalesce(array_length(v_hosts, 1), 0) = 0;
    for n in 1 .. least(d + 1, 30) loop
      continue when exists (select 1 from daily_prompts where circle_id = c.id and day_number = n);
      v_host := v_hosts[((n - 1) % array_length(v_hosts, 1)) + 1];
      v_wk := least(((n - 1) / 7) + 1, 4);
      select pb.* into b from prompts_bank pb
        where pb.active and pb.min_day <= n and pb.week = v_wk
          and not exists (select 1 from daily_prompts x where x.circle_id = c.id and x.text = pb.text)
        order by md5(c.id::text || n::text || pb.id::text) limit 1;
      if not found then
        select pb.* into b from prompts_bank pb
          where pb.active and pb.min_day <= n and not exists (select 1 from daily_prompts x where x.circle_id = c.id and x.text = pb.text)
          order by md5(c.id::text || n::text || pb.id::text) limit 1;
      end if;
      continue when not found;
      v_drop := c.started_at + make_interval(days => n - 1);
      insert into daily_prompts (circle_id, day_number, host_id, text, source, theme, allowed_kinds, drops_at, expires_at)
      values (c.id, n, v_host, b.text, 'bank', week_theme(n), allowed_kinds_for_day(b.allowed_kinds, n),
              v_drop, v_drop + make_interval(hours => config_int('prompt_expire_hours', 48)))
      on conflict (circle_id, day_number) do nothing;
      made := made + 1;
    end loop;
  end loop;
  return made;
end $$;

-- Host UX: see swap options for an upcoming prompt, and set a custom one before it drops.
create or replace function host_prompt_options(p_circle uuid, p_day int) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); dp daily_prompts%rowtype;
begin
  select * into dp from daily_prompts where circle_id = p_circle and day_number = p_day;
  if not found or dp.host_id <> u then raise exception 'not_host'; end if;
  return jsonb_build_object('current', jsonb_build_object('text', dp.text, 'drops_at', dp.drops_at, 'source', dp.source, 'can_edit', dp.drops_at > effective_now()),
    'options', coalesce((select jsonb_agg(jsonb_build_object('text', o.text, 'theme', o.theme)) from (
      select pb.text, pb.theme from prompts_bank pb
      where pb.active and pb.min_day <= p_day and pb.week = least(((p_day - 1) / 7) + 1, 4) and pb.text <> dp.text
        and not exists (select 1 from daily_prompts x where x.circle_id = p_circle and x.text = pb.text)
      order by md5(dp.id::text || pb.id::text) limit 5) o), '[]'::jsonb));
end $$;

create or replace function host_set_prompt(p_circle uuid, p_day int, p_text text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); dp daily_prompts%rowtype; v_text text := trim(coalesce(p_text, '')); v_sev int; v_contact boolean; v_cats text[];
begin
  select * into dp from daily_prompts where circle_id = p_circle and day_number = p_day for update;
  if not found or dp.host_id <> u then raise exception 'not_host'; end if;
  if dp.drops_at <= effective_now() then raise exception 'prompt_already_dropped'; end if;
  if char_length(v_text) < 8 or char_length(v_text) > 200 then raise exception 'invalid_text'; end if;
  select s.severity, s.categories, s.contact_info into v_sev, v_cats, v_contact from moderation_screen(v_text, p_day) s;
  if v_sev >= 2 or v_contact then raise exception 'content_not_allowed'; end if;
  update daily_prompts set text = v_text, source = 'host' where id = dp.id;
end $$;

-- Milestones: Day-25 "meet soon" countdown, Day-30 video unlock (notification + thread message), once each.
create or replace function process_milestones(p_circle uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare c record; r record; n int := 0; v_first boolean;
begin
  for c in select * from circles where status in ('online_phase','season','permanent') and started_at is not null and (p_circle is null or id = p_circle) loop
    if circle_day(c.id) >= 25 then
      for r in select user_id from circle_members where circle_id = c.id and status in ('active','paused') loop
        perform notify_user(r.user_id, 'day25', 'circle', 'Meet your Circle soon', 'Group video unlocks in a few days. Say hello before then.',
          jsonb_build_object('circle_id', c.id), 'day25:' || c.id);
      end loop;
    end if;
    if c.video_unlocks_at is not null and effective_now() >= c.video_unlocks_at then
      v_first := not exists (select 1 from circle_messages where circle_id = c.id and kind = 'system' and body like 'Group video is unlocked%');
      if v_first then
        perform system_message(c.id, 'Group video is unlocked. You''ve earned it — your first call is waiting.');
        n := n + 1;
      end if;
      for r in select user_id from circle_members where circle_id = c.id and status in ('active','paused') loop
        perform notify_user(r.user_id, 'video_unlocked', 'circle', 'Group video unlocked', 'Thirty days in. Your Circle can meet face to face now.',
          jsonb_build_object('circle_id', c.id), 'video_unlocked:' || c.id);
      end loop;
    end if;
  end loop;
  return n;
end $$;

-- Lazy ticking: members call this when opening the app so the Time Machine works at any speed, independent of cron.
create or replace function tick_circle(p_circle uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_circle_member(p_circle) then raise exception 'not_a_member'; end if;
  perform process_circle_invites();
  perform generate_due_prompts(p_circle);
  perform process_milestones(p_circle);
  perform process_paused_members();
end $$;

create or replace function run_maintenance() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return jsonb_build_object('invites', process_circle_invites(), 'prompts', generate_due_prompts(), 'milestones', process_milestones(), 'resumed', process_paused_members());
end $$;

grant execute on function host_prompt_options(uuid, int), host_set_prompt(uuid, int, text), tick_circle(uuid) to authenticated;

-- ---- pg_cron (skipped silently if the extension isn't available on this plan) -------------------------------------------
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('cs-maintenance', '*/5 * * * *', $job$ select public.run_maintenance(); $job$);
  else
    raise notice 'pg_cron not installed: schedule public.run_maintenance() externally (Founder TODO).';
  end if;
exception when others then raise notice 'cron.schedule skipped: %', sqlerrm;
end $$;
