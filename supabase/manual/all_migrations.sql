-- ===== 0001_extensions_config.sql =====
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


-- ===== 0002_schema.sql =====
-- 0002: core schema (Section 11.1) + the small additions the build needs (documented in DECISIONS.md D-030..)

create table if not exists cities (
  id uuid primary key default gen_random_uuid(),
  name text not null, country text not null, timezone text not null,
  is_open boolean default false, pool_target int default 60,
  unique (name, country)
);

create table if not exists interests_catalog (
  slug text primary key, label text not null, category text not null, sort int default 0
);

create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  role user_role default 'user',
  first_name text not null default '',
  date_of_birth date,                       -- nullable until the age gate step
  gender text check (gender in ('woman','man','non_binary','prefer_not')),
  phone text,
  city_id uuid references cities,
  languages text[] default '{en}',
  language text default 'en',
  pronouns text,
  avatar_key text,
  photo_path text,                           -- real photo, locked until the reveal day
  circle_pref circle_type default 'mixed',
  age_pref_range int default 8,
  interests text[] default '{}',
  interest_text text,
  goals text[] default '{}',
  personality jsonb,
  values_vec jsonb,
  availability jsonb,
  budget_band text,
  notify_time time default '19:00',
  timezone text default 'UTC',
  quiet_start time default '22:00',
  quiet_end time default '08:00',
  notif_prefs jsonb default '{"prompt":true,"answered":true,"appreciation":true,"nudge":true,"meetup":true,"circle":true}',
  interest_embedding extensions.vector(1024),
  verified boolean default false,
  verified_at timestamptz,
  onboarding_done boolean default false,
  onboarding_step int default 0,
  onboarding_draft jsonb default '{}',
  consented_at timestamptz,
  terms_version text,
  status text default 'active' check (status in ('active','paused','banned','suspended','deleted')),
  strikes int default 0,
  suspended_until timestamptz,
  is_demo boolean default false,
  created_at timestamptz default now()
);
create index if not exists profiles_city_idx on profiles (city_id);
create index if not exists profiles_demo_idx on profiles (is_demo) where is_demo;
create index if not exists profiles_embedding_idx on profiles using ivfflat (interest_embedding extensions.vector_cosine_ops) with (lists = 100);

create table if not exists verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles on delete cascade,
  selfie_path text not null, status text default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid, reviewed_at timestamptz, note text,
  created_at timestamptz default now()
);

create table if not exists match_pool (
  user_id uuid primary key references profiles on delete cascade,
  city_id uuid references cities, joined_at timestamptz default now(), declines int default 0, priority int default 0
);

create table if not exists circles (
  id uuid primary key default gen_random_uuid(),
  name text, city_id uuid references cities, type circle_type default 'mixed',
  status circle_status default 'forming',
  started_at timestamptz, video_unlocks_at timestamptz,
  invite_deadline timestamptz,
  backfill_until timestamptz,
  season_starts_on date, vibe jsonb,
  permanent_votes jsonb default '{}',
  graduated_at timestamptz,
  is_demo boolean default false,
  created_at timestamptz default now()
);

create table if not exists circle_members (
  circle_id uuid references circles on delete cascade,
  user_id uuid references profiles on delete cascade,
  status member_status default 'invited',
  joined_at timestamptz, accepted_at timestamptz, declined_at timestamptz, paused_until timestamptz,
  why_fit text, shared_interests text[] default '{}',
  last_active_at timestamptz,
  primary key (circle_id, user_id)
);
create index if not exists circle_members_user_idx on circle_members (user_id);

create table if not exists prompts_bank (
  id uuid primary key default gen_random_uuid(), text text not null unique, theme text, week int,
  allowed_kinds response_kind[] default '{text,voice,photo}', intensity int default 1, active boolean default true
);

create table if not exists daily_prompts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles on delete cascade,
  day_number int not null, host_id uuid references profiles on delete set null,
  text text not null, source text default 'ai' check (source in ('ai','bank','host')),
  theme text,
  allowed_kinds response_kind[] default '{text,voice,photo}',
  drops_at timestamptz not null, expires_at timestamptz not null,
  unique (circle_id, day_number)
);

create table if not exists responses (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid references daily_prompts on delete cascade,
  circle_id uuid references circles on delete cascade,
  user_id uuid references profiles on delete cascade,
  kind response_kind not null,
  body text, media_path text, duration_sec int, transcript text,
  is_late boolean default false,
  moderation moderation_status default 'pending',
  created_at timestamptz default effective_now(),
  unique (prompt_id, user_id)
);
create index if not exists responses_prompt_idx on responses (prompt_id);

create table if not exists appreciation_notes (
  id uuid primary key default gen_random_uuid(),
  response_id uuid references responses on delete cascade,
  from_user uuid references profiles on delete cascade, to_user uuid references profiles on delete cascade,
  note text check (char_length(note) <= 140), created_at timestamptz default effective_now(),
  read_at timestamptz,
  unique (response_id, from_user)
);

create table if not exists circle_messages (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles on delete cascade,
  user_id uuid references profiles on delete set null, kind text default 'text' check (kind in ('text','voice','system')),
  body text, media_path text, reply_to uuid references circle_messages,
  moderation moderation_status default 'pending',
  deleted_at timestamptz,
  created_at timestamptz default effective_now()
);
create index if not exists circle_messages_idx on circle_messages (circle_id, created_at desc);

create table if not exists video_sessions (
  id uuid primary key default gen_random_uuid(), circle_id uuid references circles,
  room_name text, started_at timestamptz, ended_at timestamptz, participants jsonb
);

create table if not exists seasons (
  id uuid primary key default gen_random_uuid(), circle_id uuid references circles on delete cascade,
  status text default 'voting', starts_on date, week_count int default 8,
  votes jsonb default '{}', created_at timestamptz default now()
);

create table if not exists cafes (
  id uuid primary key default gen_random_uuid(), city_id uuid references cities,
  name text not null, address text, lat double precision, lng double precision,
  price_band text, tags text[], is_partner boolean default false, offer text,
  opening_hours jsonb, capacity int default 8, qr_secret text, active boolean default true,
  unique (city_id, name)
);

create table if not exists meetups (
  id uuid primary key default gen_random_uuid(), season_id uuid references seasons on delete cascade,
  circle_id uuid references circles, week_no int not null, theme text,
  cafe_id uuid references cafes, options jsonb,
  scheduled_at timestamptz, status meetup_status default 'proposed',
  activity_deck jsonb, unique (season_id, week_no)
);

create table if not exists meetup_rsvps (
  meetup_id uuid references meetups on delete cascade, user_id uuid references profiles on delete cascade,
  response text check (response in ('going','maybe','no')), checked_in_at timestamptz,
  safety_pulse smallint, mood smallint, note text, primary key (meetup_id, user_id)
);

create table if not exists trusted_contacts (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade,
  name text, phone text
);

create table if not exists blocks (
  blocker uuid references profiles on delete cascade, blocked uuid references profiles on delete cascade,
  created_at timestamptz default now(), primary key (blocker, blocked)
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(), reporter uuid references profiles on delete set null, target_user uuid references profiles on delete set null,
  target_type text, target_id uuid, reason text, details text,
  status report_status default 'open', handled_by uuid, resolution text, created_at timestamptz default now()
);

create table if not exists moderation_events (
  id uuid primary key default gen_random_uuid(), user_id uuid, content_type text, content_id uuid,
  provider text, categories jsonb, severity smallint, action text, created_at timestamptz default now()
);

create table if not exists feedback (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade, circle_id uuid references circles on delete cascade,
  moment text, closeness smallint, would_meet_again jsonb, note text, created_at timestamptz default now()
);

create table if not exists circle_health (
  circle_id uuid references circles on delete cascade, day date, score smallint, signals jsonb, primary key (circle_id, day)
);

create table if not exists subscriptions (
  user_id uuid primary key references profiles on delete cascade,
  plan text, status text, provider text, current_period_end timestamptz, entitlements jsonb, updated_at timestamptz default now()
);

create table if not exists season_passes (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete set null, season_id uuid references seasons,
  amount_cents int, currency text, provider text, provider_ref text, status text, created_at timestamptz default now()
);

create table if not exists device_tokens (
  user_id uuid references profiles on delete cascade, token text primary key, platform text, updated_at timestamptz default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade,
  type text, category text default 'circle', title text, body text, data jsonb default '{}',
  dedupe_key text,
  send_at timestamptz default effective_now(), sent_at timestamptz, read_at timestamptz,
  unique (user_id, dedupe_key)
);
create index if not exists notifications_user_idx on notifications (user_id, send_at desc);

create table if not exists ai_jobs (
  id uuid primary key default gen_random_uuid(), job_type text, model text, input_tokens int, output_tokens int,
  latency_ms int, cost_usd numeric(10,4), status text, error text, created_at timestamptz default now()
);

create table if not exists memory_items (
  id uuid primary key default gen_random_uuid(), circle_id uuid references circles on delete cascade,
  kind text, ref_id uuid, caption text, created_at timestamptz default now()
);

create table if not exists matching_runs (
  id uuid primary key default gen_random_uuid(), city_id uuid references cities,
  status text default 'requested', requested_by uuid, result jsonb, created_at timestamptz default now(), finished_at timestamptz
);

create table if not exists pricing (
  id uuid primary key default gen_random_uuid(), country text not null, product text not null,
  currency text not null, amount_cents int not null, unique (country, product)
);


-- ===== 0003_functions.sql =====
-- 0003: helper functions used by RLS policies and RPCs. All SECURITY DEFINER helpers pin search_path.

create or replace function is_staff() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('moderator','admin') and status <> 'banned');
$$;

create or replace function is_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and status <> 'banned');
$$;

create or replace function is_circle_member(c uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from circle_members m where m.circle_id = c and m.user_id = auth.uid() and m.status in ('invited','active','paused'));
$$;

create or replace function is_active_member(c uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from circle_members m where m.circle_id = c and m.user_id = auth.uid() and m.status in ('active','paused'));
$$;

create or replace function has_answered(p uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from responses r where r.prompt_id = p and r.user_id = auth.uid());
$$;

create or replace function is_blocked_between(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from blocks x where (x.blocker = a and x.blocked = b) or (x.blocker = b and x.blocked = a));
$$;

-- Day 1 is the day the circle started (effective time). 0 before start.
create or replace function circle_day(c uuid) returns int language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case when ci.started_at is null or effective_now() < ci.started_at then 0
                      else floor(extract(epoch from (effective_now() - ci.started_at)) / 86400)::int + 1 end
                   from circles ci where ci.id = c), 0);
$$;

-- Can the current user see `owner`'s real photo? Only circle-mates once the circle has reached the reveal day.
create or replace function photo_visible_to_me(owner uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select owner = auth.uid() or exists (
    select 1
    from circle_members a
    join circle_members b on b.circle_id = a.circle_id
    join circles c on c.id = a.circle_id
    where a.user_id = auth.uid() and b.user_id = owner
      and a.status in ('active','paused') and b.status in ('active','paused')
      and circle_day(c.id) >= reveal_day('photo')
      and not is_blocked_between(auth.uid(), owner));
$$;

-- Can the current user read media object `obj_name` that belongs to a response or a thread message?
create or replace function media_readable(obj_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from responses r
    where r.media_path = obj_name
      and (r.user_id = auth.uid()
           or (is_active_member(r.circle_id) and has_answered(r.prompt_id) and r.moderation = 'approved'
               and not is_blocked_between(auth.uid(), r.user_id))))
  or exists (
    select 1 from circle_messages m
    where m.media_path = obj_name and m.deleted_at is null
      and (m.user_id = auth.uid()
           or (is_active_member(m.circle_id) and m.moderation = 'approved' and not is_blocked_between(auth.uid(), m.user_id))));
$$;

-- Text moderation fast path (rules). Severity: 0 clean, 1 log only, 2 hold for review, 3 hold + escalate.
-- `contact_info` is true when a phone/email/URL/social handle is present; it is only *blocking* before the photo-reveal day.
create or replace function moderation_screen(p_text text, p_day int, out severity int, out categories text[], out contact_info boolean)
language plpgsql immutable as $$
declare t text := lower(coalesce(p_text, ''));
begin
  severity := 0; categories := '{}'; contact_info := false;
  if t ~ '(\+?\d[\d\s\-\(\)\.]{7,}\d)' or t ~ '[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}'
     or t ~ '(https?://|www\.)\S+' or t ~ '\m[a-z0-9\-]+\.(com|net|org|io|me|co|pk|app|ly)\M'
     or t ~ '(^|\s)@[a-z0-9_.]{3,}'
     or t ~ '\m(whatsapp|whats app|insta|instagram|snap|snapchat|telegram|facebook|tiktok|signal|dm me|text me|call me)\M' then
    contact_info := true; categories := array_append(categories, 'contact_info');
    severity := greatest(severity, 1);
  end if;
  if t ~ '\m(bitcoin|crypto|forex|western union|easypaisa|jazzcash|bank account|paypal|cashapp|gift ?card|send me money|invest with)\M' then
    categories := array_append(categories, 'scam'); severity := greatest(severity, 2);
  end if;
  if t ~ '\m(slut|whore|bitch|faggot|nigger|retard|kys|kill yourself)\M' then
    categories := array_append(categories, 'harassment'); severity := greatest(severity, 2);
  end if;
  if t ~ '\m(nude|nudes|horny|dick|pussy|sexting)\M' then
    categories := array_append(categories, 'sexual'); severity := greatest(severity, 2);
  end if;
  if t ~ '(i''?ll kill you|i will kill you|rape you|i know where you live)' then
    categories := array_append(categories, 'threat'); severity := 3;
  end if;
  if t ~ '\m(kill myself|suicide|end my life|want to die|self[- ]harm)\M' then
    categories := array_append(categories, 'self_harm'); severity := greatest(severity, 3);
  end if;
end $$;

-- ---- Triggers ----------------------------------------------------------------------------------------------------

-- New auth user -> profile row. first name comes from sign-up metadata when present.
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into profiles (id, first_name, phone, language, is_demo)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'first_name'), ''), ''), 30),
    new.phone,
    case when new.raw_user_meta_data->>'language' = 'ur' then 'ur' else 'en' end,
    coalesce((new.raw_user_meta_data->>'is_demo')::boolean, false)
  ) on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Direct client updates (role = authenticated) may never touch trust/identity columns. Security-definer RPCs run as
-- the owner (current_user = postgres) and are therefore allowed to.
create or replace function protect_profile_columns() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.role := old.role;
    new.verified := old.verified;
    new.verified_at := old.verified_at;
    new.status := old.status;
    new.strikes := old.strikes;
    new.suspended_until := old.suspended_until;
    new.is_demo := old.is_demo;
    new.created_at := old.created_at;
    new.interest_embedding := old.interest_embedding;
    new.onboarding_done := old.onboarding_done;
    new.consented_at := old.consented_at;
    new.terms_version := old.terms_version;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect on profiles;
create trigger profiles_protect before update on profiles for each row execute function protect_profile_columns();


-- ===== 0004_rls.sql =====
-- 0004: Row Level Security on EVERY table (Section 11.2). Default deny; policies are explicit.

alter table app_config enable row level security;
alter table cities enable row level security;
alter table interests_catalog enable row level security;
alter table profiles enable row level security;
alter table verifications enable row level security;
alter table match_pool enable row level security;
alter table circles enable row level security;
alter table circle_members enable row level security;
alter table prompts_bank enable row level security;
alter table daily_prompts enable row level security;
alter table responses enable row level security;
alter table appreciation_notes enable row level security;
alter table circle_messages enable row level security;
alter table video_sessions enable row level security;
alter table seasons enable row level security;
alter table cafes enable row level security;
alter table meetups enable row level security;
alter table meetup_rsvps enable row level security;
alter table trusted_contacts enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table moderation_events enable row level security;
alter table feedback enable row level security;
alter table circle_health enable row level security;
alter table subscriptions enable row level security;
alter table season_passes enable row level security;
alter table device_tokens enable row level security;
alter table notifications enable row level security;
alter table ai_jobs enable row level security;
alter table memory_items enable row level security;
alter table matching_runs enable row level security;
alter table pricing enable row level security;

-- Clean slate so the migration is re-runnable.
do $$ declare r record; begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- Reference data
create policy app_config_read on app_config for select to authenticated using (key not like 'secret\_%');
create policy cities_read on cities for select to authenticated using (true);
create policy interests_read on interests_catalog for select to authenticated using (true);
create policy cafes_read on cafes for select to authenticated using (active);
create policy pricing_read on pricing for select to authenticated using (true);

-- profiles: own full row; staff read all. Circle-mates only via circle_member_public.
create policy profiles_select_own on profiles for select to authenticated using (id = auth.uid() or is_staff());
create policy profiles_update_own on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- match_pool / circles / members
create policy match_pool_own on match_pool for select to authenticated using (user_id = auth.uid() or is_staff());
create policy circles_select on circles for select to authenticated using (is_circle_member(id) or is_staff());
create policy circle_members_select on circle_members for select to authenticated
  using (user_id = auth.uid() or is_circle_member(circle_id) or is_staff());

-- prompts: members only, and only once dropped (no peeking at tomorrow's question)
create policy daily_prompts_select on daily_prompts for select to authenticated
  using ((is_active_member(circle_id) and drops_at <= effective_now()) or is_staff());

-- THE core rule: hidden until you answer. Own rows always; others' only if you are an active member, you answered
-- that prompt, the content is approved, and there is no block between you.
create policy responses_select on responses for select to authenticated using (
  user_id = auth.uid()
  or ( is_active_member(circle_id) and has_answered(prompt_id) and moderation = 'approved'
       and not exists (select 1 from blocks b where (b.blocker = auth.uid() and b.blocked = user_id) or (b.blocker = user_id and b.blocked = auth.uid())) )
);
-- NOTE: no INSERT/UPDATE/DELETE policy on responses. Writes go through submit_response() (late flag, moderation,
-- contact-info blocking). Granting a raw insert policy would let clients self-approve content.

create policy appreciation_select on appreciation_notes for select to authenticated using (to_user = auth.uid() or from_user = auth.uid());

create policy circle_messages_select on circle_messages for select to authenticated using (
  is_active_member(circle_id)
  and (user_id = auth.uid() or (moderation = 'approved' and not is_blocked_between(auth.uid(), user_id)) or user_id is null)
);

create policy video_sessions_select on video_sessions for select to authenticated using (is_active_member(circle_id));
create policy seasons_select on seasons for select to authenticated using (is_active_member(circle_id) or is_staff());
create policy meetups_select on meetups for select to authenticated using (is_active_member(circle_id) or is_staff());
create policy meetup_rsvps_own on meetup_rsvps for select to authenticated using (user_id = auth.uid());
create policy memory_items_select on memory_items for select to authenticated using (is_active_member(circle_id));

create policy trusted_contacts_all on trusted_contacts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy blocks_select on blocks for select to authenticated using (blocker = auth.uid());
create policy blocks_delete on blocks for delete to authenticated using (blocker = auth.uid());
create policy feedback_own_insert on feedback for insert to authenticated with check (user_id = auth.uid());
create policy feedback_own_select on feedback for select to authenticated using (user_id = auth.uid());
create policy subscriptions_own on subscriptions for select to authenticated using (user_id = auth.uid());
create policy season_passes_own on season_passes for select to authenticated using (user_id = auth.uid());
create policy device_tokens_all on device_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own on notifications for select to authenticated using (user_id = auth.uid());

-- No client policies at all (deny): verifications, reports, moderation_events, ai_jobs, circle_health,
-- prompts_bank, matching_runs. Staff reach them only through admin_* RPCs.

-- Circle-mate directory: first name, avatar, interests; real photo only after the reveal day. SECURITY DEFINER view
-- (owner bypasses RLS) with the visibility rule baked into the WHERE clause.
create or replace view circle_member_public with (security_invoker = false) as
select
  cm.circle_id,
  p.id as user_id,
  p.first_name,
  p.avatar_key,
  p.interests,
  cm.shared_interests,
  cm.why_fit,
  cm.status,
  cm.joined_at,
  (p.id = auth.uid()) as is_me,
  case when photo_visible_to_me(p.id) then p.photo_path else null end as photo_path,
  (p.photo_path is not null) as has_photo
from circle_members cm
join profiles p on p.id = cm.user_id
where cm.status in ('invited','active','paused')
  and exists (select 1 from circle_members me where me.circle_id = cm.circle_id and me.user_id = auth.uid() and me.status in ('invited','active','paused'))
  and (p.id = auth.uid() or not is_blocked_between(auth.uid(), p.id));

-- ---- Realtime (RLS applies per subscriber) --------------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table circle_messages; exception when others then null; end;
  begin alter publication supabase_realtime add table responses; exception when others then null; end;
  begin alter publication supabase_realtime add table notifications; exception when others then null; end;
  begin alter publication supabase_realtime add table daily_prompts; exception when others then null; end;
  begin alter publication supabase_realtime add table circle_members; exception when others then null; end;
  begin alter publication supabase_realtime add table appreciation_notes; exception when others then null; end;
end $$;

-- ---- Privileges ---------------------------------------------------------------------------------------------------
-- anon gets nothing. authenticated is constrained by RLS above.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon, public;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, public;
grant select on circle_member_public to authenticated;

-- Clients may only INSERT/UPDATE/DELETE where a policy exists; tighten the grants to match intent.
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant update on profiles to authenticated;
grant insert on feedback to authenticated;
grant delete on blocks to authenticated;
grant insert, update, delete on trusted_contacts to authenticated;
grant insert, update, delete on device_tokens to authenticated;
grant execute on function effective_now(), reveal_day(text), config_int(text,int), is_staff(), is_admin(), is_circle_member(uuid),
  is_active_member(uuid), has_answered(uuid), is_blocked_between(uuid,uuid), circle_day(uuid), photo_visible_to_me(uuid),
  media_readable(text) to authenticated;


-- ===== 0005_storage.sql =====
-- 0005: private media buckets + policies. Signed URLs only (no public buckets).
-- Path conventions:
--   selfies   {user_id}/{uuid}.jpg                 (owner can upload; ONLY staff can read)
--   photos    {user_id}/{uuid}.jpg                 (real profile photo; circle-mates can read after the reveal day)
--   responses {circle_id}/{user_id}/{uuid}.ext     (photo/video answers; hidden until the reader has answered)
--   voice     {circle_id}/{user_id}/{uuid}.m4a     (voice answers & thread voice notes; same rule as responses)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('selfies',   'selfies',   false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('photos',    'photos',    false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('responses', 'responses', false, 31457280, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']),
  ('voice',     'voice',     false, 10485760, array['audio/mp4','audio/m4a','audio/x-m4a','audio/mpeg','audio/aac','audio/webm','audio/wav','audio/3gpp','audio/ogg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'cs\_%' loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end $$;

-- selfies: owner uploads/replaces/deletes; staff (admin/moderator) read. Nobody else — not even the owner — reads.
create policy cs_selfies_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_selfies_update on storage.objects for update to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_selfies_delete on storage.objects for delete to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_selfies_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'selfies' and public.is_staff());

-- photos: owner manages; circle-mates read only once the circle reached the photo-reveal day.
create policy cs_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy cs_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.photo_visible_to_me(((storage.foldername(name))[1])::uuid));

-- responses + voice: write into your own circle/user folder; read = own, or "answered + approved" via media_readable().
create policy cs_media_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('responses','voice')
              and (storage.foldername(name))[2] = auth.uid()::text
              and public.is_active_member(((storage.foldername(name))[1])::uuid));
create policy cs_media_delete on storage.objects for delete to authenticated
  using (bucket_id in ('responses','voice') and (storage.foldername(name))[2] = auth.uid()::text);
create policy cs_media_read on storage.objects for select to authenticated
  using (bucket_id in ('responses','voice')
         and ((storage.foldername(name))[2] = auth.uid()::text or public.media_readable(name)));


-- ===== 0006_rpc_core.sql =====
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


-- ===== 0007_prompts_cron.sql =====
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


-- ===== 0008_fix_block_visibility.sql =====
-- 0008: responses_select must use the security-definer helper; a direct subquery on `blocks` runs under the caller's RLS
-- and cannot see rows where the caller is the *blocked* party, so blocks were not honoured for them (found by test:rls).
drop policy if exists responses_select on responses;
create policy responses_select on responses for select to authenticated using (
  user_id = auth.uid()
  or ( is_active_member(circle_id) and has_answered(prompt_id) and moderation = 'approved'
       and not is_blocked_between(auth.uid(), user_id) )
);


-- ===== 0009_admin_verification.sql =====
-- 0009: dev auto-approve flag (seeded ON for the closed dev phase) + staff verification review RPCs.
insert into app_config (key, value) values ('dev_auto_approve_verification', 'true') on conflict (key) do nothing;

create or replace function admin_list_verifications(p_status text default 'pending') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'user_id', v.user_id, 'first_name', p.first_name, 'selfie_path', v.selfie_path,
    'status', v.status, 'created_at', v.created_at) order by v.created_at) from verifications v join profiles p on p.id = v.user_id
    where v.status = p_status), '[]'::jsonb);
end $$;

create or replace function admin_review_verification(p_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v verifications%rowtype;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  select * into v from verifications where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  update verifications set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now(), reviewed_by = auth.uid(), note = p_note where id = p_id;
  if p_approve then update profiles set verified = true, verified_at = now() where id = v.user_id; end if;
  perform notify_user(v.user_id, 'verification', 'circle', case when p_approve then 'You''re verified' else 'Verification needs a retry' end,
    case when p_approve then 'Thanks — let''s finish setting up your profile.' else 'Please retake your selfie in good light.' end, '{}', 'verif:' || p_id);
end $$;
grant execute on function admin_list_verifications(text), admin_review_verification(uuid, boolean, text) to authenticated;


-- ===== 0010_matching.sql =====
-- 0010: matching glue. The algorithm itself is the pure TS module src/features/matching (shared by the admin screen,
-- scripts/run-matching.ts and — when deployed — the matching-run Edge Function). SQL only reads candidates and writes invites.

create or replace function match_pool_candidates(p_city uuid) returns jsonb
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'first_name', p.first_name, 'gender', p.gender,
    'age', extract(year from age(p.date_of_birth))::int, 'circle_pref', p.circle_pref, 'age_pref_range', p.age_pref_range,
    'languages', p.languages, 'interests', p.interests, 'goals', p.goals, 'personality', p.personality, 'values', p.values_vec,
    'availability', p.availability, 'embedding', p.interest_embedding::text,
    'waiting_days', extract(epoch from (now() - mp.joined_at)) / 86400.0, 'priority', mp.priority, 'declines', mp.declines,
    'past_mates', coalesce((select jsonb_agg(distinct o.user_id) from circle_members me join circle_members o on o.circle_id = me.circle_id
                            where me.user_id = p.id and o.user_id <> p.id and me.joined_at is not null and o.joined_at is not null), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(x) from (select blocked as x from blocks where blocker = p.id union select blocker from blocks where blocked = p.id) b), '[]'::jsonb)
  ) order by mp.priority desc, mp.joined_at), '[]'::jsonb)
  from match_pool mp join profiles p on p.id = mp.user_id
  where mp.city_id = p_city and p.onboarding_done and p.verified and p.status = 'active' and p.date_of_birth is not null
    and not exists (select 1 from circle_members cm join circles c on c.id = cm.circle_id
                    where cm.user_id = p.id and cm.status in ('invited','active','paused') and c.status in ('forming','accepting','online_phase','season','permanent','paused'));
$$;

create or replace function create_circles_from_groups(p_city uuid, p_groups jsonb, p_run uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare g jsonb; m jsonb; v_circle uuid; v_n int := 0; v_deadline timestamptz := effective_now() + make_interval(hours => config_int('invite_hours', 48)); v_name text;
begin
  for g in select * from jsonb_array_elements(coalesce(p_groups, '[]'::jsonb)) loop
    v_name := (array['Lantern','Saffron','Monsoon','Jasmine','Cedar','Mulberry','Willow','Ember','Harbor','Orchard'])[1 + floor(random() * 10)::int] || ' Circle';
    insert into circles (name, city_id, type, status, invite_deadline, vibe)
      values (v_name, p_city, coalesce(g->>'type', 'mixed')::circle_type, 'accepting', v_deadline, jsonb_build_object('score', g->'score', 'min_pair', g->'minPair'))
      returning id into v_circle;
    for m in select * from jsonb_array_elements(g->'members') loop
      insert into circle_members (circle_id, user_id, status, why_fit, shared_interests)
        values (v_circle, (m->>'user_id')::uuid, 'invited', m->>'why_fit', coalesce(array(select jsonb_array_elements_text(m->'shared_interests')), '{}'));
      perform notify_user((m->>'user_id')::uuid, 'circle_invite', 'circle', 'Meet your Circle',
        'Five people who fit you are waiting. You have 48 hours to say yes.', jsonb_build_object('circle_id', v_circle), 'circle_invite:' || v_circle);
    end loop;
    v_n := v_n + 1;
  end loop;
  if p_run is not null then
    update matching_runs set status = 'completed', result = jsonb_build_object('groups', v_n), finished_at = now() where id = p_run;
  end if;
  return v_n;
end $$;

-- Add one pool member to a running Circle (backfill window). The member accepts through respond_to_circle_invite().
create or replace function invite_to_circle(p_circle uuid, p_user uuid, p_why text default null, p_shared text[] default '{}') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from circles where id = p_circle and status in ('online_phase','season') and (backfill_until is null or effective_now() <= backfill_until)) then
    raise exception 'backfill_closed';
  end if;
  insert into circle_members (circle_id, user_id, status, why_fit, shared_interests) values (p_circle, p_user, 'invited', p_why, coalesce(p_shared, '{}'))
    on conflict (circle_id, user_id) do update set status = 'invited', why_fit = excluded.why_fit, shared_interests = excluded.shared_interests, declined_at = null;
  perform notify_user(p_user, 'circle_invite', 'circle', 'A Circle has a seat for you', 'A Circle that fits you has an open seat. Tap to meet them.',
    jsonb_build_object('circle_id', p_circle), 'circle_invite:' || p_circle);
end $$;

-- Staff wrappers (the app's admin screen). Internal functions above are not callable by clients.
create or replace function admin_get_match_pool(p_city uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return match_pool_candidates(p_city);
end $$;

create or replace function admin_apply_matching(p_city uuid, p_groups jsonb, p_run uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return create_circles_from_groups(p_city, p_groups, p_run);
end $$;

create or replace function admin_backfill(p_circle uuid, p_user uuid, p_why text default null, p_shared text[] default '{}') returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  perform invite_to_circle(p_circle, p_user, p_why, p_shared);
end $$;

-- Circles that are running with open seats inside the backfill window (staff).
create or replace function admin_open_circles(p_city uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'active', n.active, 'members', n.ids) order by c.created_at)
    from circles c cross join lateral (select count(*) filter (where status in ('active','invited')) active, jsonb_agg(user_id) filter (where status in ('active','paused','invited')) ids
                                       from circle_members where circle_id = c.id) n
    where c.city_id = p_city and c.status = 'online_phase' and (c.backfill_until is null or effective_now() <= c.backfill_until) and n.active < 6), '[]'::jsonb);
end $$;

revoke all on function match_pool_candidates(uuid), create_circles_from_groups(uuid, jsonb, uuid), invite_to_circle(uuid, uuid, text, text[]) from public, anon, authenticated;
grant execute on function admin_get_match_pool(uuid), admin_apply_matching(uuid, jsonb, uuid), admin_backfill(uuid, uuid, text, text[]), admin_open_circles(uuid) to authenticated;


-- ===== 0011_admin_candidates.sql =====
-- 0011: candidate JSON for arbitrary users (used to score backfills against an existing Circle's members). Staff only.
create or replace function admin_get_candidates(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id', p.id, 'first_name', p.first_name, 'gender', p.gender, 'age', extract(year from age(p.date_of_birth))::int,
    'circle_pref', p.circle_pref, 'age_pref_range', p.age_pref_range, 'languages', p.languages, 'interests', p.interests, 'goals', p.goals,
    'personality', p.personality, 'values', p.values_vec, 'availability', p.availability, 'embedding', p.interest_embedding::text,
    'waiting_days', 0, 'priority', 0,
    'past_mates', coalesce((select jsonb_agg(distinct o.user_id) from circle_members me join circle_members o on o.circle_id = me.circle_id
                            where me.user_id = p.id and o.user_id <> p.id and me.joined_at is not null and o.joined_at is not null), '[]'::jsonb),
    'blocked', coalesce((select jsonb_agg(x) from (select blocked as x from blocks where blocker = p.id union select blocker from blocks where blocked = p.id) b), '[]'::jsonb)
  )) from profiles p where p.id = any (p_ids)), '[]'::jsonb);
end $$;
grant execute on function admin_get_candidates(uuid[]) to authenticated;

-- The staff wrapper records the matching run itself (matching_runs has no client write policy).
create or replace function admin_apply_matching(p_city uuid, p_groups jsonb, p_run uuid default null) returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_run uuid := p_run;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  if v_run is null then insert into matching_runs (city_id, status, requested_by) values (p_city, 'requested', auth.uid()) returning id into v_run; end if;
  return create_circles_from_groups(p_city, p_groups, v_run);
end $$;


-- ===== 0012_fix_decline.sql =====
-- 0012: declining must not try to return the circle home (the decliner is no longer a member → not_a_member rolled the decline back).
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
  if not p_accept then return jsonb_build_object('declined', true); end if;
  return get_circle_home(p_circle);
end $$;


-- ===== 0013_host_duty.sql =====
-- 0013: what the member hosts next (the first not-yet-dropped prompt whose host is the caller), plus a day list for history.
create or replace function get_my_host_duty(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); dp daily_prompts%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into dp from daily_prompts where circle_id = p_circle and host_id = u and drops_at > effective_now() order by day_number limit 1;
  if not found then return jsonb_build_object('duty', null); end if;
  return jsonb_build_object('duty', jsonb_build_object('day_number', dp.day_number, 'text', dp.text, 'source', dp.source, 'drops_at', dp.drops_at));
end $$;

create or replace function get_prompt_days(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('day_number', d.day_number, 'answered', exists (select 1 from responses r where r.prompt_id = d.id and r.user_id = auth.uid()))
                   order by d.day_number desc) from daily_prompts d where d.circle_id = p_circle and d.drops_at <= effective_now()), '[]'::jsonb);
end $$;
grant execute on function get_my_host_duty(uuid), get_prompt_days(uuid) to authenticated;


-- ===== 0014_notifications.sql =====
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


-- ===== 0015_safety.sql =====
-- 0015: safety & moderation — membership-checked reporting, auto-queue for held content, admin queue with strike system.

create or replace function report_content(p_target_user uuid, p_target_type text, p_target_id uuid, p_reason text, p_details text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_id uuid; v_circle uuid;
begin
  if p_reason is null or char_length(p_reason) < 2 or char_length(p_reason) > 60 then raise exception 'invalid_reason'; end if;
  if p_target_type not in ('user','response','message') then raise exception 'invalid_target'; end if;
  if p_target_user = u then raise exception 'invalid_target'; end if;
  if p_target_type = 'response' then select circle_id into v_circle from responses where id = p_target_id and user_id = p_target_user;
  elsif p_target_type = 'message' then select circle_id into v_circle from circle_messages where id = p_target_id and user_id = p_target_user;
  end if;
  if p_target_type <> 'user' and (v_circle is null or not is_circle_member(v_circle)) then raise exception 'invalid_target'; end if;
  if p_target_type = 'user' and not exists (select 1 from circle_members a join circle_members b on b.circle_id = a.circle_id
      where a.user_id = u and b.user_id = p_target_user) then raise exception 'invalid_target'; end if;

  select id into v_id from reports where reporter = u and target_id = p_target_id and status = 'open' limit 1;
  if found then return v_id; end if;
  insert into reports (reporter, target_user, target_type, target_id, reason, details)
  values (u, p_target_user, p_target_type, p_target_id, p_reason, left(p_details, 1000)) returning id into v_id;
  if p_target_type = 'response' then update responses set moderation = 'flagged' where id = p_target_id and moderation = 'approved'; end if;
  if p_target_type = 'message' then update circle_messages set moderation = 'flagged' where id = p_target_id and moderation = 'approved'; end if;
  return v_id;
end $$;

-- Content held by automated screening lands in the same queue as user reports.
create or replace function queue_held_content() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.action in ('hold','escalate') then
    insert into reports (reporter, target_user, target_type, target_id, reason, details)
    values (null, new.user_id, new.content_type, new.content_id,
            case when new.action = 'escalate' then 'auto_escalation' else 'auto_moderation' end, new.categories::text);
  end if;
  return new;
end $$;
drop trigger if exists moderation_events_queue on moderation_events;
create trigger moderation_events_queue after insert on moderation_events for each row execute function queue_held_content();

create or replace function admin_list_reports(p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(x.j order by x.priority desc, x.created_at) from (
    select r.created_at, (r.reason = 'auto_escalation')::int as priority, jsonb_build_object(
      'id', r.id, 'target_type', r.target_type, 'target_id', r.target_id, 'target_user', r.target_user,
      'target_name', p.first_name, 'target_status', p.status, 'strikes', p.strikes,
      'reporter_name', rp.first_name, 'reason', r.reason, 'details', r.details, 'status', r.status, 'resolution', r.resolution,
      'created_at', r.created_at,
      'content', case r.target_type
        when 'response' then (select coalesce(body, '[' || kind || ']') from responses where id = r.target_id)
        when 'message' then (select coalesce(body, '[' || kind || ']') from circle_messages where id = r.target_id) end) as j
    from reports r left join profiles p on p.id = r.target_user left join profiles rp on rp.id = r.reporter
    where r.status::text = p_status) x), '[]'::jsonb);
end $$;

create or replace function apply_user_sanction(p_user uuid, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_action = 'warn' then
    update profiles set strikes = coalesce(strikes, 0) + 1 where id = p_user;
    perform notify_user(p_user, 'safety', 'circle', 'A note from our safety team',
      'Something you shared broke our community guidelines. Please keep your Circle kind.', '{}');
  elsif p_action = 'suspend' then
    update profiles set strikes = coalesce(strikes, 0) + 1, status = 'suspended', suspended_until = effective_now() + interval '7 days' where id = p_user;
  elsif p_action = 'ban' then
    update profiles set status = 'banned', suspended_until = null where id = p_user;
    update circle_members set status = 'removed' where user_id = p_user and status in ('invited','active','paused');
    delete from match_pool where user_id = p_user;
  elsif p_action = 'restore' then
    update profiles set status = 'active', suspended_until = null where id = p_user;
  else
    raise exception 'invalid_action';
  end if;
end $$;
revoke all on function apply_user_sanction(uuid, text) from public, anon, authenticated;

create or replace function admin_resolve_report(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r reports%rowtype;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  if p_action not in ('dismiss','remove','warn','suspend','ban') then raise exception 'invalid_action'; end if;
  select * into r from reports where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.status <> 'open' then raise exception 'already_resolved'; end if;
  update reports set status = (case when p_action = 'dismiss' then 'dismissed' else 'actioned' end)::report_status,
    resolution = p_action, handled_by = auth.uid() where id = p_id;
  if p_action = 'dismiss' then
    if not exists (select 1 from reports where target_id = r.target_id and id <> p_id and status = 'open') then
      update responses set moderation = 'approved' where id = r.target_id and moderation = 'flagged';
      update circle_messages set moderation = 'approved' where id = r.target_id and moderation = 'flagged';
    end if;
    return;
  end if;
  update responses set moderation = 'removed' where id = r.target_id;
  update circle_messages set moderation = 'removed' where id = r.target_id;
  if p_action <> 'remove' then perform apply_user_sanction(r.target_user, p_action); end if;
end $$;

create or replace function admin_set_user_status(p_user uuid, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  if p_user = auth.uid() then raise exception 'invalid_target'; end if;
  perform apply_user_sanction(p_user, p_action);
end $$;

create or replace function lift_suspensions() returns int language sql security definer set search_path = public, pg_temp as $$
  with x as (update profiles set status = 'active', suspended_until = null
             where status = 'suspended' and suspended_until <= effective_now() returning 1)
  select count(*)::int from x;
$$;
revoke all on function lift_suspensions() from public, anon, authenticated;
select cron.schedule('cs-safety', '*/5 * * * *', 'select public.lift_suspensions()');

-- Restricted accounts cannot send appreciation notes either (responses and messages are checked in their RPCs).
create or replace function block_restricted_note() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select status from profiles where id = new.from_user) in ('banned','suspended','deleted') then raise exception 'account_restricted'; end if;
  return new;
end $$;
drop trigger if exists appreciation_restricted on appreciation_notes;
create trigger appreciation_restricted before insert on appreciation_notes for each row execute function block_restricted_note();

create or replace function get_my_blocks() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', b.blocked, 'first_name', p.first_name, 'avatar_key', p.avatar_key) order by b.created_at desc), '[]'::jsonb)
  from blocks b join profiles p on p.id = b.blocked where b.blocker = auth.uid();
$$;

create or replace function get_my_reports() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from reports r where r.reporter = auth.uid();
$$;

create or replace function limit_trusted_contacts() returns trigger language plpgsql as $$
begin
  if char_length(trim(coalesce(new.name, ''))) not between 1 and 60 or coalesce(new.phone, '') !~ '^\+[0-9]{7,15}$' then raise exception 'invalid_contact'; end if;
  if tg_op = 'INSERT' and (select count(*) from trusted_contacts where user_id = new.user_id) >= 3 then raise exception 'contact_limit'; end if;
  return new;
end $$;
drop trigger if exists trusted_contacts_limit on trusted_contacts;
create trigger trusted_contacts_limit before insert or update on trusted_contacts for each row execute function limit_trusted_contacts();

revoke all on function admin_list_reports(text), admin_resolve_report(uuid, text), admin_set_user_status(uuid, text), get_my_blocks(), get_my_reports() from public, anon;
grant execute on function admin_list_reports(text), admin_resolve_report(uuid, text), admin_set_user_status(uuid, text), get_my_blocks(), get_my_reports() to authenticated;


-- ===== 0016_season.sql =====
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


-- ===== 0017_payments.sql =====
-- 0017: entitlements, mock purchases, Season Pass gate, Circle Plus perks. Idempotent.
insert into app_config (key, value) values ('payments_mock', 'true'), ('season_pass_required', 'true') on conflict (key) do nothing;
create unique index if not exists season_passes_ref_idx on season_passes (provider, provider_ref);

create or replace function config_flag(p_key text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select value #>> '{}' from app_config where key = p_key), 'false') = 'true';
$$;

create or replace function is_plus(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from subscriptions where user_id = p_user and plan = 'plus' and status = 'active'
                 and (current_period_end is null or current_period_end > effective_now()));
$$;

create or replace function has_season_pass(p_user uuid, p_season uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from season_passes where user_id = p_user and season_id = p_season and status = 'paid');
$$;

-- Written only by provider webhooks (service role) and, while payments_mock is on, by mock_purchase.
create or replace function apply_entitlement(p_user uuid, p_product text, p_season uuid, p_provider text, p_ref text, p_active boolean,
  p_period_end timestamptz default null, p_amount int default null, p_currency text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_product = 'plus_monthly' then
    insert into subscriptions (user_id, plan, status, provider, current_period_end, updated_at)
    values (p_user, 'plus', case when p_active then 'active' else 'expired' end, p_provider, p_period_end, now())
    on conflict (user_id) do update set plan = 'plus', status = excluded.status, provider = excluded.provider,
      current_period_end = excluded.current_period_end, updated_at = now();
    if p_active then update match_pool set priority = greatest(priority, 3) where user_id = p_user; end if;
  elsif p_product = 'season_pass' then
    if p_season is null then raise exception 'season_required'; end if;
    insert into season_passes (user_id, season_id, amount_cents, currency, provider, provider_ref, status)
    values (p_user, p_season, p_amount, p_currency, p_provider, p_ref, case when p_active then 'paid' else 'refunded' end)
    on conflict (provider, provider_ref) do update set status = excluded.status;
  else
    raise exception 'invalid_product';
  end if;
end $$;

create or replace function pricing_for_me() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with country as (select c.country from profiles p join cities c on c.id = p.city_id where p.id = auth.uid())
  select coalesce(jsonb_agg(jsonb_build_object('product', product, 'currency', currency, 'amount_cents', amount_cents)), '[]'::jsonb) from (
    select distinct on (product) product, currency, amount_cents from pricing
    where country in ((select country from country), 'DEFAULT') order by product, (country = 'DEFAULT')) x;
$$;

create or replace function my_entitlements(p_circle uuid default null) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_season uuid;
begin
  if p_circle is not null and is_active_member(p_circle) then
    select id into v_season from seasons where circle_id = p_circle order by created_at desc limit 1;
  end if;
  return jsonb_build_object('plus', is_plus(u), 'season_id', v_season, 'season_pass', v_season is not null and has_season_pass(u, v_season),
    'pass_required', config_flag('season_pass_required'), 'mock', config_flag('payments_mock'));
end $$;

create or replace function mock_purchase(p_product text, p_season uuid default null) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); pr record;
begin
  if not config_flag('payments_mock') then raise exception 'purchases_unavailable'; end if;
  if p_product = 'season_pass' and not exists (select 1 from seasons s where s.id = p_season and is_active_member(s.circle_id)) then
    raise exception 'season_required';
  end if;
  select (e->>'amount_cents')::int as amount, e->>'currency' as currency into pr from jsonb_array_elements(pricing_for_me()) e where e->>'product' = p_product;
  perform apply_entitlement(u, p_product, p_season, 'mock', p_product || ':' || u || ':' || coalesce(p_season::text, ''), true,
    case when p_product = 'plus_monthly' then effective_now() + interval '30 days' end, pr.amount, pr.currency);
end $$;

-- Meetup access needs a Season Pass. Safety features (SOS, trusted contacts) are never gated.
create or replace function my_meetup(p_id uuid) returns meetups language plpgsql stable security definer set search_path = public, pg_temp as $$
declare mt meetups%rowtype;
begin
  select * into mt from meetups where id = p_id;
  if not found then raise exception 'not_found'; end if;
  if not is_active_member(mt.circle_id) then raise exception 'not_a_member'; end if;
  if config_flag('season_pass_required') and not has_season_pass(auth.uid(), mt.season_id) then raise exception 'pass_required'; end if;
  return mt;
end $$;

create or replace function sos(p_meetup uuid default null) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if p_meetup is not null and not exists (select 1 from meetups where id = p_meetup and is_active_member(circle_id)) then p_meetup := null; end if;
  if not exists (select 1 from reports where reporter = u and details = 'sos' and created_at > now() - interval '10 minutes') then
    insert into reports (reporter, target_type, target_id, reason, details) values (u, 'meetup', p_meetup, 'auto_escalation', 'sos');
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('name', name, 'phone', phone)) from trusted_contacts where user_id = u), '[]'::jsonb);
end $$;

-- Circle Plus: extra seasons after the first one completes.
create or replace function start_extra_season(p_circle uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  if not is_plus(u) then raise exception 'plus_required'; end if;
  perform 1 from circles where id = p_circle for update;
  if (select status from seasons where circle_id = p_circle order by created_at desc limit 1) is distinct from 'completed' then raise exception 'season_not_finished'; end if;
  insert into seasons (circle_id, votes) values (p_circle, jsonb_build_object(u::text, true));
  perform system_message(p_circle, (select first_name from profiles where id = u) || ' suggested another Season. Vote in the Season tab.');
end $$;

-- Circle Plus: a head start in the matching pool.
create or replace function plus_priority() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if is_plus(new.user_id) then new.priority := greatest(new.priority, 3); end if;
  return new;
end $$;
drop trigger if exists match_pool_plus on match_pool;
create trigger match_pool_plus before insert on match_pool for each row execute function plus_priority();

revoke all on function config_flag(text), is_plus(uuid), has_season_pass(uuid, uuid),
  apply_entitlement(uuid, text, uuid, text, text, boolean, timestamptz, int, text) from public, anon, authenticated;
grant execute on function apply_entitlement(uuid, text, uuid, text, text, boolean, timestamptz, int, text) to service_role;
revoke all on function pricing_for_me(), my_entitlements(uuid), mock_purchase(text, uuid), start_extra_season(uuid) from public, anon;
grant execute on function pricing_for_me(), my_entitlements(uuid), mock_purchase(text, uuid), start_extra_season(uuid) to authenticated;

-- Payment records outlive the season (accounting), so deleting a season only unlinks them.
alter table season_passes drop constraint if exists season_passes_season_id_fkey;
alter table season_passes add constraint season_passes_season_id_fkey foreign key (season_id) references seasons (id) on delete set null;


-- ===== 0018_memory.sql =====
-- 0018: Memory Book (consent based), graduation to a permanent circle, monthly Ritual Pack. Idempotent.
create table if not exists memory_consents (
  circle_id uuid references circles on delete cascade, user_id uuid references profiles on delete cascade,
  include_answers boolean not null default false, primary key (circle_id, user_id)
);
-- memory_items exists since 0002 (kind, ref_id, caption); add what jokes and photos need. Access is via RPC only.
alter table memory_items add column if not exists user_id uuid references profiles on delete cascade;
alter table memory_items add column if not exists media_path text;
drop policy if exists memory_items_select on memory_items;
create table if not exists ritual_packs (
  circle_id uuid references circles on delete cascade, month date not null, ideas jsonb not null, primary key (circle_id, month)
);
alter table memory_consents enable row level security;
alter table memory_items enable row level security;
alter table ritual_packs enable row level security;
revoke all on memory_consents, memory_items, ritual_packs from anon, authenticated;

-- Memory photos live in the private `responses` bucket and follow the same circle and block rules.
create or replace function media_readable(obj_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from responses r where r.media_path = obj_name
      and (r.user_id = auth.uid() or (is_active_member(r.circle_id) and has_answered(r.prompt_id) and r.moderation = 'approved'
           and not is_blocked_between(auth.uid(), r.user_id))))
  or exists (
    select 1 from circle_messages m where m.media_path = obj_name and m.deleted_at is null
      and (m.user_id = auth.uid() or (is_active_member(m.circle_id) and m.moderation = 'approved' and not is_blocked_between(auth.uid(), m.user_id))))
  or exists (
    select 1 from memory_items i where i.media_path = obj_name
      and (i.user_id = auth.uid() or (is_active_member(i.circle_id) and not is_blocked_between(auth.uid(), i.user_id))));
$$;

create or replace function set_memory_consent(p_circle uuid, p_include boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  insert into memory_consents (circle_id, user_id, include_answers) values (p_circle, u, p_include)
    on conflict (circle_id, user_id) do update set include_answers = excluded.include_answers;
end $$;

create or replace function add_memory_item(p_circle uuid, p_kind text, p_body text default null, p_media_path text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_body text := nullif(trim(coalesce(p_body, '')), ''); v_id uuid; s record;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  if p_kind = 'joke' and v_body is null then raise exception 'invalid_text'; end if;
  if p_kind = 'photo' and (p_media_path is null or p_media_path not like p_circle::text || '/' || u::text || '/%') then raise exception 'invalid_media'; end if;
  select * into s from moderation_screen(v_body, circle_day(p_circle));
  if s.severity >= 2 then raise exception 'content_not_allowed'; end if;
  insert into memory_items (circle_id, user_id, kind, caption, media_path) values (p_circle, u, p_kind, left(v_body, 200), p_media_path) returning id into v_id;
  return v_id;
end $$;

create or replace function remove_memory_item(p_id uuid) returns void language sql security definer set search_path = public, pg_temp as $$
  delete from memory_items where id = p_id and user_id = auth.uid();
$$;

-- "Best of": answers someone appreciated, only from authors who opted in.
create or replace function get_memory_book(p_circle uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); ci circles%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle;
  return jsonb_build_object(
    'name', ci.name, 'day', circle_day(p_circle), 'status', ci.status,
    'my_consent', coalesce((select include_answers from memory_consents where circle_id = p_circle and user_id = u), false),
    'answers', coalesce((select jsonb_agg(x.j order by x.day_number) from (
        select d.day_number, jsonb_build_object('id', r.id, 'day', d.day_number, 'prompt', d.text, 'name', p.first_name, 'body', r.body) as j
        from responses r join daily_prompts d on d.id = r.prompt_id join profiles p on p.id = r.user_id
        join memory_consents mc on mc.circle_id = r.circle_id and mc.user_id = r.user_id and mc.include_answers
        where r.circle_id = p_circle and r.moderation = 'approved' and r.body is not null and not is_blocked_between(u, r.user_id)
          and exists (select 1 from appreciation_notes a where a.response_id = r.id)
        order by d.day_number desc limit 40) x), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'body', i.caption, 'media_path', i.media_path,
        'name', p.first_name, 'mine', i.user_id = u) order by i.created_at)
        from memory_items i join profiles p on p.id = i.user_id where i.circle_id = p_circle and not is_blocked_between(u, i.user_id)), '[]'::jsonb),
    'meetups', coalesce((select jsonb_agg(jsonb_build_object('week', m.week_no, 'theme', m.theme, 'cafe', f.name) order by m.week_no)
        from meetups m left join cafes f on f.id = m.cafe_id where m.circle_id = p_circle and m.status = 'completed'), '[]'::jsonb));
end $$;

-- ---- graduation and rituals ------------------------------------------------------------------------------------------------
create or replace function build_ritual_pack(p_circle uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare bank text[] := array['Cook one dish together, each bringing an ingredient.','Take a morning walk somewhere none of you have been.',
  'Swap a book, film or song and talk about it next time.','Hold a monthly call where everyone shares one win and one worry.',
  'Volunteer together for an afternoon.','Revisit your first prompt and answer it again.','Plan a picnic where phones stay away.',
  'Teach each other one small skill.','Write a note to the Circle to open in a year.'];
  v_month date := date_trunc('month', effective_now())::date; v_start int;
begin
  v_start := extract(month from v_month)::int;
  insert into ritual_packs (circle_id, month, ideas)
  values (p_circle, v_month, to_jsonb(array[bank[1 + (v_start * 3) % 9], bank[1 + (v_start * 3 + 1) % 9], bank[1 + (v_start * 3 + 2) % 9]]))
  on conflict (circle_id, month) do nothing;
end $$;

create or replace function get_graduation(p_circle uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); ci circles%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle;
  return jsonb_build_object(
    'eligible', exists (select 1 from seasons where circle_id = p_circle and status = 'completed'),
    'permanent', ci.status = 'permanent', 'graduated_at', ci.graduated_at, 'needed', 4,
    'yes', (select count(*) from jsonb_each(ci.permanent_votes) v join circle_members m on m.circle_id = p_circle and m.user_id::text = v.key
            and m.status in ('active','paused') where v.value = 'true'::jsonb),
    'my_vote', ci.permanent_votes -> u::text,
    'ritual', (select ideas from ritual_packs where circle_id = p_circle order by month desc limit 1));
end $$;

create or replace function vote_permanent(p_circle uuid, p_yes boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); ci circles%rowtype; r record;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle for update;
  if not exists (select 1 from seasons where circle_id = p_circle and status = 'completed') then raise exception 'too_early'; end if;
  if ci.status = 'permanent' then return; end if;
  update circles set permanent_votes = coalesce(permanent_votes, '{}') || jsonb_build_object(u::text, p_yes) where id = p_circle returning * into ci;
  if (select count(*) from jsonb_each(ci.permanent_votes) v join circle_members m on m.circle_id = p_circle and m.user_id::text = v.key
      and m.status in ('active','paused') where v.value = 'true'::jsonb) >= 4 then
    update circles set status = 'permanent', graduated_at = effective_now() where id = p_circle;
    perform build_ritual_pack(p_circle);
    perform system_message(p_circle, 'You graduated. This is now a permanent Circle.');
    for r in select user_id from circle_members where circle_id = p_circle and status in ('active','paused') loop
      perform notify_user(r.user_id, 'graduation', 'circle', 'Your Circle is permanent', 'Your Memory Book and first Ritual Pack are ready.',
        jsonb_build_object('circle_id', p_circle), 'graduation:' || p_circle);
    end loop;
  end if;
end $$;

create or replace function monthly_ritual_packs() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c record;
begin
  for c in select id from circles where status = 'permanent' loop perform build_ritual_pack(c.id); end loop;
end $$;

revoke all on function build_ritual_pack(uuid), monthly_ritual_packs() from public, anon, authenticated;
revoke all on function set_memory_consent(uuid, boolean), add_memory_item(uuid, text, text, text), remove_memory_item(uuid),
  get_memory_book(uuid), get_graduation(uuid), vote_permanent(uuid, boolean) from public, anon;
grant execute on function set_memory_consent(uuid, boolean), add_memory_item(uuid, text, text, text), remove_memory_item(uuid),
  get_memory_book(uuid), get_graduation(uuid), vote_permanent(uuid, boolean) to authenticated;
select cron.schedule('cs-rituals', '10 6 * * *', 'select public.monthly_ritual_packs()');


-- ===== 0019_release_hardening.sql =====
-- Release hardening: erasure covers uploaded files, fuller data export, rate limits. Idempotent.

-- A file can only be removed through the Storage API by someone who may also see it: owners may see their own selfie.
drop policy if exists cs_selfies_own_read on storage.objects;
create policy cs_selfies_own_read on storage.objects for select to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text);

-- Every file the caller uploaded, so the app can remove them before deleting the account.
create or replace function my_files() returns table (bucket text, path text)
language sql stable security definer set search_path = public, storage, pg_temp as $$
  select o.bucket_id::text, o.name::text from storage.objects o
  where auth.uid() is not null and (
    (o.bucket_id in ('selfies','photos') and (storage.foldername(o.name))[1] = auth.uid()::text)
    or (o.bucket_id in ('responses','voice') and (storage.foldername(o.name))[2] = auth.uid()::text))
$$;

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
    'memory_items', coalesce((select jsonb_agg(to_jsonb(i)) from memory_items i where i.user_id = u), '[]'),
    'memory_consents', coalesce((select jsonb_agg(to_jsonb(k)) from memory_consents k where k.user_id = u), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object('reason', r.reason, 'details', r.details, 'created_at', r.created_at)) from reports r where r.reporter = u), '[]'),
    'files', coalesce((select jsonb_agg(to_jsonb(f)) from my_files() f), '[]'),
    'exported_at', now());
end $$;

-- ---- rate limits (server side, so a modified client cannot skip them) -----------------------------------------------
create or replace function limit_messages() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.user_id is not null and new.kind <> 'system'
     and (select count(*) from circle_messages m where m.circle_id = new.circle_id and m.user_id = new.user_id and m.created_at > effective_now() - interval '1 minute') >= 30 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
drop trigger if exists cs_limit_messages on circle_messages;
create trigger cs_limit_messages before insert on circle_messages for each row execute function limit_messages();

-- Only reports a person files by hand are limited; automated holds always go through.
create or replace function limit_reports() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.reporter is not null and new.reporter = auth.uid()
     and (select count(*) from reports r where r.reporter = new.reporter and r.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
drop trigger if exists cs_limit_reports on reports;
create trigger cs_limit_reports before insert on reports for each row execute function limit_reports();

revoke all on function my_files(), export_my_data(), limit_messages(), limit_reports() from public, anon;
grant execute on function my_files(), export_my_data() to authenticated;


-- ===== 0020_delete_rules.sql =====
-- The live database was missing the delete rules that 0002 declares, so deleting an account failed for anyone who had
-- posted, been appreciated, reported, etc. Re-creates those foreign keys. Changes constraints only, no rows.
do $$
declare r record;
begin
  for r in select * from (values
    ('daily_prompts','host_id','profiles','set null'),
    ('appreciation_notes','from_user','profiles','cascade'),
    ('appreciation_notes','to_user','profiles','cascade'),
    ('circle_messages','user_id','profiles','set null'),
    ('meetup_rsvps','user_id','profiles','cascade'),
    ('reports','reporter','profiles','set null'),
    ('reports','target_user','profiles','set null'),
    ('feedback','user_id','profiles','cascade'),
    ('feedback','circle_id','circles','cascade'),
    ('season_passes','user_id','profiles','set null')
  ) as v(tbl, col, ref, rule) loop
    execute format('alter table public.%I drop constraint if exists %I', r.tbl, r.tbl || '_' || r.col || '_fkey');
    execute format('alter table public.%I add constraint %I foreign key (%I) references public.%I(id) on delete %s',
                   r.tbl, r.tbl || '_' || r.col || '_fkey', r.col, r.ref, r.rule);
  end loop;
end $$;


-- ===== 0021_erasure_window.sql =====
-- Selfies stay unreadable to their owner except for a few minutes while the owner is deleting the account.
create table if not exists erasure_requests (user_id uuid primary key references profiles on delete cascade, at timestamptz not null default now());
alter table erasure_requests enable row level security;
revoke all on erasure_requests from anon, authenticated;

create or replace function begin_erasure() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  insert into erasure_requests (user_id) values (u) on conflict (user_id) do update set at = now();
end $$;

create or replace function erasing_now() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from erasure_requests where user_id = auth.uid() and at > now() - interval '5 minutes')
$$;

drop policy if exists cs_selfies_own_read on storage.objects;
create policy cs_selfies_own_read on storage.objects for select to authenticated
  using (bucket_id = 'selfies' and (storage.foldername(name))[1] = auth.uid()::text and public.erasing_now());

revoke all on function begin_erasure(), erasing_now() from public, anon;
grant execute on function begin_erasure(), erasing_now() to authenticated;


-- ===== 0022_lock_down_functions.sql =====
-- SECURITY: signed-in users could execute internal functions (notify anyone, dissolve any Circle, post system messages),
-- because new functions are executable by default and only signed-out access had been revoked. From here on a function is
-- callable by the app only if it is granted by name. Keep scripts/security-allowlist.json in step (npm run audit:security).
do $$
declare
  allowed constant text[] := array[
    'add_memory_item', 'admin_apply_matching', 'admin_backfill', 'admin_get_candidates', 'admin_get_match_pool', 'admin_list_cafes',
    'admin_list_reports', 'admin_list_verifications', 'admin_open_circles', 'admin_reset_time', 'admin_resolve_report', 'admin_review_verification',
    'admin_run_matching', 'admin_set_time_multiplier', 'admin_set_user_status', 'begin_erasure', 'block_user', 'check_in',
    'circle_day', 'delete_account', 'delete_message', 'dev_promote_self', 'erasing_now', 'export_my_data',
    'get_circle_home', 'get_graduation', 'get_meetup', 'get_memory_book', 'get_my_appreciation_notes', 'get_my_blocks',
    'get_my_circles', 'get_my_host_duty', 'get_my_reports', 'get_pool_status', 'get_prompt_days', 'get_season',
    'get_time_state', 'get_today_prompt', 'get_verification_status', 'has_answered', 'host_prompt_options', 'host_set_prompt',
    'is_active_member', 'is_admin', 'is_blocked_between', 'is_circle_member', 'is_staff', 'leave_circle',
    'mark_notes_read', 'mark_notifications_read', 'media_readable', 'mock_purchase', 'my_entitlements', 'my_files',
    'pause_membership', 'photo_visible_to_me', 'post_message', 'pricing_for_me', 'record_consent', 'register_device_token',
    'remove_memory_item', 'report_content', 'respond_to_circle_invite', 'resume_membership', 'rsvp_meetup', 'save_onboarding_draft',
    'send_appreciation', 'set_date_of_birth', 'set_memory_consent', 'sos', 'start_extra_season', 'submit_onboarding',
    'submit_reflection', 'submit_response', 'submit_verification', 'tick_circle', 'tick_season', 'unblock_user',
    'video_access', 'vote_meetup', 'vote_permanent', 'vote_season'];
  r record;
begin
  for r in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    if r.proname = any (allowed) then execute format('grant execute on function %s to authenticated', r.sig); end if;
  end loop;
end $$;

alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- Block relationships are only answerable about yourself (server jobs have no auth.uid()).
do $$
declare src text := pg_get_functiondef('public.is_blocked_between(uuid,uuid)'::regprocedure);
begin
  if src not like '%auth.uid() is null%' then
    create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
    language sql stable security definer set search_path = public, pg_temp as $f$
      select (auth.uid() is null or auth.uid() in (a, b))
         and exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
    $f$;
  end if;
end $$;

-- Age and gender decide who you can be matched with: set once through the RPCs, never by a direct update.
create or replace function protect_identity_columns() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.date_of_birth := old.date_of_birth;
    new.gender := old.gender;
  end if;
  return new;
end $$;
drop trigger if exists cs_protect_identity on profiles;
create trigger cs_protect_identity before update on profiles for each row execute function protect_identity_columns();


-- ===== 0023_media_retention.sql =====
-- Retention: photo and voice files are removed 90 days after a Circle closes, unless saved to the Memory Book.
alter table circles add column if not exists closed_at timestamptz;

create or replace function stamp_circle_closed() returns trigger language plpgsql as $$
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then new.closed_at := now(); end if;
  return new;
end $$;
drop trigger if exists cs_circle_closed on circles;
create trigger cs_circle_closed before update on circles for each row execute function stamp_circle_closed();
-- Circles closed before this column existed start their 90 days now.
update circles set closed_at = now() where status = 'closed' and closed_at is null;

create or replace function expired_media(p_days integer default 90) returns table (bucket text, path text)
language sql stable security definer set search_path = public, storage, pg_temp as $$
  select o.bucket_id::text, o.name::text from storage.objects o
  join circles c on c.id::text = (storage.foldername(o.name))[1]
  where o.bucket_id in ('responses','voice') and c.status = 'closed' and c.closed_at < now() - make_interval(days => p_days)
    and not exists (select 1 from memory_items i where i.media_path = o.name)
$$;
revoke all on function expired_media(integer) from public, anon, authenticated;


-- ===== 0024_circle_insights.sql =====
-- Participation numbers for the Circle Home charts. Counts only: no answer content, so "hidden until answered" holds.
create or replace function get_circle_insights(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_week jsonb; v_members jsonb; v_streak int := 0; r record; v_mine int; v_all int; v_slots int; v_notes int;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;

  select coalesce(jsonb_agg(x order by (x->>'day')::int), '[]') into v_week from (
    select jsonb_build_object('day', d.day_number,
             'count', (select count(*) from responses s where s.prompt_id = d.id),
             'mine', exists (select 1 from responses s where s.prompt_id = d.id and s.user_id = u)) as x
    from daily_prompts d where d.circle_id = p_circle and d.drops_at <= effective_now()
    order by d.day_number desc limit 7) w;

  -- Days answered in a row. Today's question does not break the streak while it is still unanswered.
  for r in select d.day_number, d.expires_at, exists (select 1 from responses s where s.prompt_id = d.id and s.user_id = u) as mine
           from daily_prompts d where d.circle_id = p_circle and d.drops_at <= effective_now() order by d.day_number desc loop
    if r.mine then v_streak := v_streak + 1;
    elsif v_streak > 0 or effective_now() > r.expires_at then exit;
    end if;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', m.first_name, 'is_me', m.is_me,
           'count', (select count(*) from responses s join daily_prompts d on d.id = s.prompt_id where d.circle_id = p_circle and s.user_id = m.user_id))
           order by m.user_id), '[]') into v_members
  from circle_member_public m where m.circle_id = p_circle and m.status in ('active','paused');

  select count(*) filter (where s.user_id = u), count(*) into v_mine, v_all
  from responses s join daily_prompts d on d.id = s.prompt_id where d.circle_id = p_circle;
  select count(*) * greatest(1, (select count(*) from circle_members where circle_id = p_circle and status in ('active','paused')))
  into v_slots from daily_prompts where circle_id = p_circle and drops_at <= effective_now();
  select count(*) into v_notes from appreciation_notes n join responses s on s.id = n.response_id
  where s.circle_id = p_circle and n.to_user = u;

  return jsonb_build_object('week', v_week, 'members', v_members, 'streak', v_streak, 'mine', v_mine, 'notes', v_notes,
    'rate', case when v_slots > 0 then least(100, round(v_all * 100.0 / v_slots)) else 0 end);
end $$;
revoke all on function get_circle_insights(uuid) from public, anon;
grant execute on function get_circle_insights(uuid) to authenticated;


-- ===== 0025_app_languages.sql =====
-- App languages are en, es, fr, de, ar (Urdu removed at the user's request).
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into profiles (id, first_name, phone, language, is_demo)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'first_name'), ''), ''), 30),
    new.phone,
    case when new.raw_user_meta_data->>'language' in ('en','es','fr','de','ar') then new.raw_user_meta_data->>'language' else 'en' end,
    coalesce((new.raw_user_meta_data->>'is_demo')::boolean, false)
  ) on conflict (id) do nothing;
  return new;
end $$;



update profiles set language = 'en' where language = 'ur';


-- ===== seed.sql =====
-- generated by scripts/build-seed.ts — idempotent

insert into cities (name,country,timezone,is_open) values ('New York','US','America/New_York',true),('Los Angeles','US','America/Los_Angeles',true),('Chicago','US','America/Chicago',true),('Austin','US','America/Chicago',false),('Seattle','US','America/Los_Angeles',false),('Boston','US','America/New_York',false) on conflict (name,country) do update set timezone = excluded.timezone, is_open = excluded.is_open;

insert into interests_catalog (slug,label,category,sort) values ('coffee','Coffee & cafés','food',0),('cooking','Cooking','food',1),('baking','Baking','food',2),('street-food','Street food','food',3),('books','Books','mind',4),('poetry','Poetry','mind',5),('podcasts','Podcasts','mind',6),('history','History','mind',7),('philosophy','Philosophy','mind',8),('movies','Movies','fun',9),('tv','TV series','fun',10),('music','Music','fun',11),('gaming','Gaming','fun',12),('board-games','Board games','fun',13),('basketball','Basketball','active',14),('fitness','Fitness','active',15),('hiking','Hiking','active',16),('yoga','Yoga','active',17),('cycling','Cycling','active',18),('football','Football','active',19),('travel','Travel','outdoors',20),('photography','Photography','creative',21),('art','Art','creative',22),('writing','Writing','creative',23),('fashion','Fashion','creative',24),('tech','Tech','work',25),('startups','Startups','work',26),('design','Design','work',27),('volunteering','Volunteering','values',28),('faith','Faith & spirituality','values',29),('gardening','Gardening','outdoors',30),('pets','Pets','outdoors',31),('nature','Nature','outdoors',32),('languages','Languages','mind',33),('family','Family time','values',34) on conflict (slug) do update set label = excluded.label, category = excluded.category, sort = excluded.sort;

insert into prompts_bank (text, theme, week, min_day, allowed_kinds) values
('What is one small thing that made you smile this week?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is your go-to comfort food, and who first made it for you?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Describe your perfect lazy Sunday in three sentences.', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What song is stuck in your head lately?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Which fictional place would you most like to live in?', 'Light & Lovely', 1, 4, '{text,voice}'::response_kind[]),
('What is the best thing you ate recently?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Tea or coffee — and how do you take it?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is a tiny luxury you never skip?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What was your favourite cartoon or show as a kid?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Name one thing you are looking forward to this month.', 'Light & Lovely', 1, 4, '{text,voice}'::response_kind[]),
('What is the first thing you do when you wake up?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Which season feels most like you, and why?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is something you are weirdly good at?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is your favourite way to spend an hour alone?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('If you could instantly learn any skill, what would it be?', 'Light & Lovely', 1, 4, '{text,voice}'::response_kind[]),
('What is the last thing that made you laugh out loud?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Which smell takes you straight back to childhood?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is your simplest happy place?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Share the best compliment you have ever received.', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What are you reading, watching or playing right now?', 'Light & Lovely', 1, 4, '{text,voice}'::response_kind[]),
('What is a harmless opinion you will defend forever?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What does your ideal breakfast look like?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Which city would you move to for a year, no strings attached?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is a small habit that improved your life?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Describe your morning in three words.', 'Light & Lovely', 1, 4, '{text,voice}'::response_kind[]),
('What is your favourite thing about where you live?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is the nicest thing a stranger has done for you?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What is one thing in your bag or pocket you always carry?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('Which holiday or festival do you love most, and why?', 'Light & Lovely', 1, 1, '{text,voice}'::response_kind[]),
('What would your ideal rainy day include?', 'Light & Lovely', 1, 4, '{text,voice}'::response_kind[]),
('Tell us about a moment you felt really proud of yourself.', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('Describe a place from your childhood that you can still picture clearly.', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is a memory with a friend that still makes you smile?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('Share a time you were brave when you did not feel brave.', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('What is the best trip you have ever taken, and what made it special?', 'Stories & Moments', 2, 11, '{text,voice,photo}'::response_kind[]),
('Who taught you something important without meaning to?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is a story your family always retells?', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('Describe a day you wish you could relive.', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is the most spontaneous thing you have ever done?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('Tell us about a teacher who changed how you see things.', 'Stories & Moments', 2, 11, '{text,voice}'::response_kind[]),
('What was the hardest goodbye you have had, and what did it teach you?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('Share a moment where a small kindness meant a lot.', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is a risk you took that paid off?', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('Describe the first time you felt truly independent.', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What was your first job, and what did it teach you?', 'Stories & Moments', 2, 11, '{text,voice,photo}'::response_kind[]),
('Tell us about a time you got really lost — literally or not.', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('What is the best advice you ignored, and how did it turn out?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('Describe a perfect evening with people you love.', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is a mistake you are glad you made?', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('Share a photo-worthy moment from this week and what made it good.', 'Stories & Moments', 2, 11, '{text,voice,photo}'::response_kind[]),
('What tradition would you like to keep alive?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('Tell us about someone you admire and one thing they do differently.', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('What is a time you changed your mind about something big?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is a moment you felt completely at home?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is the funniest thing that ever went wrong for you?', 'Stories & Moments', 2, 11, '{text,voice}'::response_kind[]),
('Describe a time you felt out of place and what you did.', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('Which friendship are you most grateful for, and why?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is something you learned the hard way?', 'Stories & Moments', 2, 8, '{text,voice}'::response_kind[]),
('What was a turning point in your life?', 'Stories & Moments', 2, 8, '{text,voice,photo}'::response_kind[]),
('What is a moment you wish you had recorded?', 'Stories & Moments', 2, 11, '{text,voice,photo}'::response_kind[]),
('What does a good life look like to you in five years?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('What value would you never compromise on?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What are you quietly working toward right now?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What does friendship mean to you, in practice?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('What is something you wish people asked you more often?', 'Values & Dreams', 3, 18, '{text,voice,photo}'::response_kind[]),
('What do you need more of in your life right now?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What do you think makes a relationship last?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('How do you recharge when you are drained?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What is a belief you hold today that you did not hold ten years ago?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What would you do with a year off and no money worries?', 'Values & Dreams', 3, 18, '{text,voice}'::response_kind[]),
('What does home mean to you?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('Which dream have you quietly set aside, and do you miss it?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('How do you want to be remembered by the people closest to you?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('What is the kindest thing you could do for yourself this week?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What makes you feel most like yourself?', 'Values & Dreams', 3, 18, '{text,voice,photo}'::response_kind[]),
('What are you afraid to want?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('What does success mean to you, apart from money?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('How do you handle disagreement with someone you love?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What is something you are still learning to forgive?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('What do you hope this Circle becomes for you?', 'Values & Dreams', 3, 18, '{text,voice,photo}'::response_kind[]),
('What do you want to be better at listening to?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What is one thing you would tell your younger self?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('How has your idea of family changed over time?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What is a cause or community you care about?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What do you value most in the people around you?', 'Values & Dreams', 3, 18, '{text,voice}'::response_kind[]),
('What is a boundary you are proud of setting?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What does rest look like for you?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('What gives your week meaning?', 'Values & Dreams', 3, 15, '{text,voice}'::response_kind[]),
('What do you need to hear today?', 'Values & Dreams', 3, 15, '{text,voice,photo}'::response_kind[]),
('Where do you feel most hopeful?', 'Values & Dreams', 3, 18, '{text,voice,photo}'::response_kind[]),
('What is something you appreciate about each person here that you have not said yet?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What is one thing you would love to do together when you meet?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What has surprised you most about this Circle so far?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('Which answer from someone here stayed with you, and why?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What would make your first meet-up feel easy and warm?', 'Real Talk & Anticipation', 4, 25, '{text,voice,photo}'::response_kind[]),
('What is a place in your city you would love to show everyone?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What are you nervous about, and what would help?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What is one thing you hope to give to this group?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What did you learn about yourself from these weeks?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What are you most excited to ask each person face to face?', 'Real Talk & Anticipation', 4, 25, '{text,voice}'::response_kind[]),
('What is a small tradition this Circle could start?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('How have these conversations changed your week?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What is a moment from this month you are grateful for?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What is a goal you would like the Circle to cheer you on with?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What is the best part of being known slowly?', 'Real Talk & Anticipation', 4, 25, '{text,voice,photo}'::response_kind[]),
('What do you hope never changes about this group?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What would you like to thank this Circle for?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What is something you are ready to share that you have been holding back?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What do you want your first video call to feel like?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What is one thing you would like each person to know about you before we meet?', 'Real Talk & Anticipation', 4, 25, '{text,voice,photo}'::response_kind[]),
('What is a memory you would like us to make together?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What was your favourite day so far, and why?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What question do you wish someone would ask you?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What has been the gentlest part of this journey?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What is one promise you would make to this Circle?', 'Real Talk & Anticipation', 4, 25, '{text,voice}'::response_kind[]),
('What do you want to remember about this month?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What is something you are proud of this Circle for?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What are you looking forward to most about meeting?', 'Real Talk & Anticipation', 4, 22, '{text,voice}'::response_kind[]),
('What would you say to someone who is about to join a Circle like this?', 'Real Talk & Anticipation', 4, 22, '{text,voice,photo}'::response_kind[]),
('What are you taking with you from these thirty days?', 'Real Talk & Anticipation', 4, 25, '{text,voice,photo}'::response_kind[])
on conflict (text) do update set theme = excluded.theme, week = excluded.week, min_day = excluded.min_day, allowed_kinds = excluded.allowed_kinds;

insert into cafes (city_id, name, address, price_band, tags, capacity) select c.id, v.name, v.addr, v.band, string_to_array(v.tags, ','), 8 from (values
('New York', 'Maple & Main Coffee', 'West Village', '$$', 'coffee,quiet'),
('New York', 'The Reading Room Café', 'Park Slope', '$$', 'quiet,work-friendly'),
('New York', 'Hudson Bagel House', 'Upper West Side', '$', 'casual,local'),
('New York', 'Juniper Garden Café', 'Astoria', '$$', 'garden,dessert'),
('Los Angeles', 'Sunset Grounds', 'Silver Lake', '$$', 'coffee,garden'),
('Los Angeles', 'Palm Court Café', 'Santa Monica', '$$', 'view,family'),
('Los Angeles', 'Echo Park Tea Room', 'Echo Park', '$', 'quiet,casual'),
('Los Angeles', 'Canyon Toast Co.', 'Los Feliz', '$$', 'work-friendly,local'),
('Chicago', 'Lakeview Roasters', 'Lakeview', '$$', 'coffee,work-friendly'),
('Chicago', 'Brick & Bean', 'Wicker Park', '$', 'casual,local'),
('Chicago', 'North Pier Coffee', 'Streeterville', '$$', 'view,quiet'),
('Chicago', 'Honeycomb Bakery Café', 'Logan Square', '$$', 'dessert,family')
) as v(city, name, addr, band, tags) join cities c on c.name = v.city and c.country = 'US' on conflict (city_id, name) do nothing;

insert into pricing (country, product, currency, amount_cents) values ('DEFAULT','season_pass','USD',1499),('DEFAULT','plus_monthly','USD',499) on conflict (country, product) do nothing;
