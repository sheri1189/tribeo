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
