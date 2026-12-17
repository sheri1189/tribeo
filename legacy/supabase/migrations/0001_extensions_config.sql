-- 0001: extensions, enums, app_config and the Time Machine (effective_now)
-- Safe on an empty database. Idempotent where practical.

create extension if not exists pgcrypto;
create extension if not exists vector with schema extensions;

-- pg_cron / pg_net are optional (plan-dependent); jobs are skipped gracefully if unavailable.
do $$ begin
  begin create extension if not exists pg_cron; exception when others then raise notice 'pg_cron unavailable: %', sqlerrm; end;
  begin create extension if not exists pg_net with schema extensions; exception when others then raise notice 'pg_net unavailable: %', sqlerrm; end;
end $$;

do $$ begin
  create type user_role as enum ('user','moderator','admin');
exception when duplicate_object then null; end $$;
do $$ begin create type circle_type as enum ('mixed','women_only','men_only'); exception when duplicate_object then null; end $$;
do $$ begin create type circle_status as enum ('forming','accepting','online_phase','season','permanent','paused','closed'); exception when duplicate_object then null; end $$;
do $$ begin create type member_status as enum ('invited','active','paused','left','removed'); exception when duplicate_object then null; end $$;
do $$ begin create type response_kind as enum ('text','voice','photo','video'); exception when duplicate_object then null; end $$;
do $$ begin create type moderation_status as enum ('pending','approved','flagged','removed'); exception when duplicate_object then null; end $$;
do $$ begin create type meetup_status as enum ('proposed','voting','confirmed','completed','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type report_status as enum ('open','reviewing','actioned','dismissed'); exception when duplicate_object then null; end $$;

create table if not exists app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz default now()
);

insert into app_config(key, value) values
  ('time_multiplier', '1'),
  ('ai_monthly_budget_usd', '200'),
  ('ai_spend_month_usd', '0'),
  ('ai_enabled', 'true'),
  ('reveal_days', '{"voice":4,"photo":10,"video":30,"video_answers":20}'),
  ('time_machine', '{"multiplier":1,"real_start":null,"base":null}'),
  ('dev_mode', 'true'),
  ('circle_size', '6'),
  ('invite_hours', '48'),
  ('prompt_window_hours', '24'),
  ('prompt_expire_hours', '48')
on conflict (key) do nothing;

-- Single source of truth for "now" in SQL (mirrors src/lib/time.ts):
--   effective = base + (real_now - real_start) * multiplier   |   real now() when the machine is unset.
create or replace function effective_now() returns timestamptz
language sql stable as $$
  select coalesce(
    (select case
        when nullif(value->>'real_start','') is null or nullif(value->>'base','') is null then now()
        else (value->>'base')::timestamptz
             + (now() - (value->>'real_start')::timestamptz) * ((value->>'multiplier')::float8)
      end
     from app_config where key = 'time_machine'),
    now());
$$;

create or replace function reveal_day(p_key text) returns int
language sql stable as $$
  select coalesce((select (value->>p_key)::int from app_config where key = 'reveal_days'),
    case p_key when 'voice' then 4 when 'photo' then 10 when 'video' then 30 when 'video_answers' then 20 end);
$$;

create or replace function config_int(p_key text, p_default int) returns int
language sql stable as $$
  select coalesce((select (value #>> '{}')::int from app_config where key = p_key), p_default);
$$;
