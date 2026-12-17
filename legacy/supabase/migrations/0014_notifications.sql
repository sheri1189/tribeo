-- 0014: notification pipeline in SQL. Prompt-drop scheduling honours each member's preferred time; the dispatcher honours
-- per-category preferences + quiet hours, batches "someone answered", and posts to the Expo push API through pg_net.
-- (An Edge Function can replace dispatch later; nothing in the app depends on how delivery happens.)

create or replace function schedule_prompt_notifications() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_local timestamp; v_target timestamp; v_send timestamptz; n int := 0;
begin
  for r in
    select dp.id as prompt_id, dp.circle_id, dp.day_number, dp.drops_at, cm.user_id, p.notify_time, coalesce(nullif(p.timezone, ''), 'UTC') as tz
    from daily_prompts dp
    join circle_members cm on cm.circle_id = dp.circle_id and cm.status = 'active'
    join profiles p on p.id = cm.user_id
    where dp.drops_at <= effective_now() and dp.drops_at > effective_now() - interval '2 days'
      and not exists (select 1 from notifications x where x.user_id = cm.user_id and x.dedupe_key = 'prompt:' || dp.id)
  loop
    begin
      v_local := r.drops_at at time zone r.tz;
      v_target := date_trunc('day', v_local) + r.notify_time;
      if v_target < v_local then v_target := v_target + interval '1 day'; end if;
      v_send := v_target at time zone r.tz;
    exception when others then v_send := r.drops_at; end;
    if v_send - r.drops_at > interval '12 hours' then v_send := r.drops_at; end if;
    perform notify_user(r.user_id, 'prompt', 'prompt', 'Today''s question is here', 'Day ' || r.day_number || ' — answer to unlock your Circle.',
      jsonb_build_object('circle_id', r.circle_id, 'prompt_id', r.prompt_id), 'prompt:' || r.prompt_id, v_send);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function in_quiet_hours(p_user uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p profiles%rowtype; v_local time;
begin
  select * into p from profiles where id = p_user;
  if not found then return false; end if;
  begin v_local := (effective_now() at time zone coalesce(nullif(p.timezone, ''), 'UTC'))::time; exception when others then v_local := (effective_now() at time zone 'UTC')::time; end;
  if p.quiet_start is null or p.quiet_end is null or p.quiet_start = p.quiet_end then return false; end if;
  if p.quiet_start < p.quiet_end then return v_local >= p.quiet_start and v_local < p.quiet_end; end if;
  return v_local >= p.quiet_start or v_local < p.quiet_end; -- window spans midnight
end $$;

create or replace function dispatch_notifications() returns int
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare r record; v_msgs jsonb; v_sent int := 0; v_has_net boolean := exists (select 1 from pg_extension where extname = 'pg_net'); v_cnt int; v_last uuid; v_token text := null;
begin
  -- Batch "someone answered": keep the newest unsent one per user, fold the rest into it.
  for r in select user_id, count(*) c, (array_agg(id order by send_at desc))[1] keep from notifications
           where type = 'answered' and sent_at is null and send_at <= effective_now() group by user_id having count(*) > 1 loop
    update notifications set title = r.c || ' people answered', body = 'Answer to unlock theirs' where id = r.keep;
    update notifications set sent_at = effective_now(), read_at = coalesce(read_at, effective_now()) where user_id = r.user_id and type = 'answered' and sent_at is null and id <> r.keep and send_at <= effective_now();
  end loop;

  for r in
    select n.* from notifications n join profiles p on p.id = n.user_id
    where n.sent_at is null and n.send_at <= effective_now() and p.status = 'active'
    order by n.send_at limit 500
  loop
    -- preference off => mark handled (stays in the in-app inbox, no push)
    if coalesce((select (notif_prefs ->> r.category) from profiles where id = r.user_id), 'true') = 'false' then
      update notifications set sent_at = effective_now() where id = r.id; continue;
    end if;
    -- quiet hours defer (safety is never deferred)
    if r.category <> 'safety' and in_quiet_hours(r.user_id) then continue; end if;
    select jsonb_agg(jsonb_build_object('to', d.token, 'title', r.title, 'body', r.body, 'data', coalesce(r.data, '{}'::jsonb) || jsonb_build_object('type', r.type, 'notification_id', r.id),
                                        'sound', 'default', 'channelId', 'default')) into v_msgs
      from device_tokens d where d.user_id = r.user_id and d.token like 'ExponentPushToken%';
    if v_msgs is not null and v_has_net then
      begin
        perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json'), body := v_msgs);
      exception when others then raise notice 'push send failed: %', sqlerrm; end;
    end if;
    update notifications set sent_at = effective_now() where id = r.id;
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end $$;

create or replace function unread_notification_count() returns int language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from notifications where user_id = auth.uid() and read_at is null and send_at <= effective_now();
$$;

-- Folded into the 5-minute maintenance job; dispatch also runs every minute where pg_cron exists.
create or replace function run_maintenance() returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
begin
  return jsonb_build_object('invites', process_circle_invites(), 'prompts', generate_due_prompts(), 'milestones', process_milestones(),
    'resumed', process_paused_members(), 'prompt_notifications', schedule_prompt_notifications(), 'sent', dispatch_notifications());
end $$;

revoke all on function schedule_prompt_notifications(), dispatch_notifications(), in_quiet_hours(uuid) from public, anon, authenticated;
grant execute on function unread_notification_count() to authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('cs-dispatch', '* * * * *', $job$ select public.dispatch_notifications(); $job$);
  end if;
exception when others then raise notice 'cron.schedule skipped: %', sqlerrm;
end $$;
