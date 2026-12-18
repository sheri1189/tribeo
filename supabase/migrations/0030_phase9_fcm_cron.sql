create table if not exists public.call_fcm_tokens (
  user_id uuid not null references auth.users on delete cascade,
  token text not null unique,
  platform text not null default 'android' check (platform in ('android')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);
create index if not exists call_fcm_tokens_user_idx on public.call_fcm_tokens (user_id);
alter table public.call_fcm_tokens enable row level security;

create or replace function public.register_fcm_token(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_token is null or length(trim(p_token)) < 32 or length(p_token) > 512 then
    perform private.fail('invalid_token', 'token');
  end if;
  insert into call_fcm_tokens (user_id, token) values (uid, trim(p_token))
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;

create or replace function public.unregister_fcm_token(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from call_fcm_tokens where user_id = uid and token = trim(coalesce(p_token, ''));
end $$;

create or replace function public.pending_push_deliveries(p_limit int default 100) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare claimed uuid[];
begin
  select coalesce(array_agg(id), '{}') into claimed from (
    select l.id
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    where l.channel = 'push'
      and ((l.status in ('queued', 'failed') and l.attempts < 3
            and (l.next_retry_at is null or l.next_retry_at <= now()))
           or (l.status = 'sending' and l.claimed_at < now() - interval '5 minutes'))
      and (n.type = 'call_incoming' or not private.in_quiet_hours(n.user_id, now()))
      and (n.type <> 'call_incoming' or n.created_at > now() - interval '2 minutes')
    order by l.updated_at
    limit least(100, greatest(1, coalesce(p_limit, 100)))
    for update of l skip locked
  ) s;
  update notification_delivery_logs
    set status = 'sending', claimed_at = now(), updated_at = now()
    where id = any (claimed);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'log_id', l.id,
      'notification_id', n.id,
      'user_id', n.user_id,
      'category', n.category,
      'type', n.type,
      'data', n.data,
      'attempts', l.attempts,
      'sound_enabled', coalesce(ns.sound_enabled, true),
      'sound', coalesce(ns.sound, 'default'),
      'locale', coalesce(ns.locale, 'en'),
      'voip_tokens', coalesce((select jsonb_agg(v.token) from call_voip_tokens v where v.user_id = n.user_id), '[]'::jsonb),
      'fcm_tokens', coalesce((select jsonb_agg(f.token) from call_fcm_tokens f where f.user_id = n.user_id), '[]'::jsonb),
      'actor_name', nullif(trim(coalesce(ap.first_name, '') || ' ' || coalesce(ap.last_name, '')), ''),
      'unread_count', (select count(*)::int from notifications u
        where u.user_id = n.user_id and u.in_app_visible and u.read_at is null),
      'tokens', coalesce((select jsonb_agg(d.token) from notification_devices d where d.user_id = n.user_id), '[]'::jsonb)
    ) order by n.created_at)
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    left join notification_settings ns on ns.user_id = n.user_id
    left join user_profiles ap on ap.user_id = case when (n.data ->> 'actor_id') ~ '^[0-9a-fA-F-]{36}$' then (n.data ->> 'actor_id')::uuid end
    where l.id = any (claimed)
  ), '[]'::jsonb);
end $$;

do $$
declare
  project_url text;
  cron_secret text;
  job_name text;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net')
     and to_regclass('vault.decrypted_secrets') is not null then
    select decrypted_secret into project_url from vault.decrypted_secrets where name = 'tribeo_project_url' limit 1;
    select decrypted_secret into cron_secret from vault.decrypted_secrets where name = 'tribeo_cron_secret' limit 1;
    if project_url is not null and cron_secret is not null then
      foreach job_name in array array['tribeo-deliver-notifications', 'tribeo-table-talk-broadcast'] loop
        if exists (select 1 from cron.job where jobname = job_name) then
          perform cron.unschedule(job_name);
        end if;
      end loop;
      perform cron.schedule(
        'tribeo-deliver-notifications',
        '* * * * *',
        format(
          'select net.http_post(url := %L, headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', %L), body := ''{}''::jsonb);',
          rtrim(project_url, '/') || '/functions/v1/deliver-notifications',
          cron_secret
        )
      );
      perform cron.schedule(
        'tribeo-table-talk-broadcast',
        '* * * * *',
        format(
          'select net.http_post(url := %L, headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', %L), body := ''{}''::jsonb);',
          rtrim(project_url, '/') || '/functions/v1/table-talk-broadcast',
          cron_secret
        )
      );
    end if;
  end if;
end $$;

revoke all on function public.register_fcm_token(text) from public, anon;
revoke all on function public.unregister_fcm_token(text) from public, anon;
grant execute on function public.register_fcm_token(text) to authenticated;
grant execute on function public.unregister_fcm_token(text) to authenticated;
