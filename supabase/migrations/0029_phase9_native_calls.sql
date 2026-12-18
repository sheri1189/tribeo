alter table public.notification_settings
  add column if not exists locale text not null default 'en' check (locale in ('en', 'ur'));

create table if not exists public.call_voip_tokens (
  user_id uuid not null references auth.users on delete cascade,
  token text not null unique,
  platform text not null default 'ios' check (platform in ('ios')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);
create index if not exists call_voip_tokens_user_idx on public.call_voip_tokens (user_id);
alter table public.call_voip_tokens enable row level security;

create or replace function public.set_notification_locale(p_locale text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_locale not in ('en', 'ur') then perform private.fail('invalid_locale', 'locale'); end if;
  insert into notification_settings (user_id, locale) values (uid, p_locale)
  on conflict (user_id) do update set locale = excluded.locale;
end $$;

create or replace function public.register_voip_token(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_token is null or length(trim(p_token)) < 32 or length(p_token) > 512 then
    perform private.fail('invalid_token', 'token');
  end if;
  insert into call_voip_tokens (user_id, token) values (uid, trim(p_token))
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end $$;

create or replace function public.unregister_voip_token(p_token text) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from call_voip_tokens where user_id = uid and token = trim(coalesce(p_token, ''));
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

create or replace function public.pending_email_deliveries(p_limit int default 100) returns jsonb
language plpgsql security definer set search_path = public, private, auth as $$
declare claimed uuid[];
begin
  select coalesce(array_agg(id), '{}') into claimed from (
    select l.id
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    join auth.users u on u.id = n.user_id and u.email is not null
    where l.channel = 'email' and n.type <> 'call_incoming'
      and ((l.status in ('queued', 'failed') and l.attempts < 3
            and (l.next_retry_at is null or l.next_retry_at <= now()))
           or (l.status = 'sending' and l.claimed_at < now() - interval '5 minutes'))
      and not private.in_quiet_hours(n.user_id, now())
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
      'email', u.email,
      'first_name', up.first_name,
      'category', n.category,
      'type', n.type,
      'data', n.data,
      'attempts', l.attempts,
      'locale', coalesce(ns.locale, 'en')
    ) order by n.created_at)
    from notification_delivery_logs l
    join notifications n on n.id = l.notification_id
    join auth.users u on u.id = n.user_id
    left join user_profiles up on up.user_id = n.user_id
    left join notification_settings ns on ns.user_id = n.user_id
    where l.id = any (claimed)
  ), '[]'::jsonb);
end $$;

revoke all on function public.set_notification_locale(text) from public, anon;
revoke all on function public.register_voip_token(text) from public, anon;
revoke all on function public.unregister_voip_token(text) from public, anon;
grant execute on function public.set_notification_locale(text) to authenticated;
grant execute on function public.register_voip_token(text) to authenticated;
grant execute on function public.unregister_voip_token(text) to authenticated;
