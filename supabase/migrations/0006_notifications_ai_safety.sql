-- 0006: notifications, AI Autopilot, planner, safety and administration.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  category text not null check (category in ('friend_requests', 'followers', 'messages', 'group_messages', 'tribes', 'events', 'referrals', 'table_talk', 'system')),
  type text not null,
  data jsonb not null default '{}',
  -- Sending the same thing twice is a no-op.
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (user_id) where read_at is null;

create table public.notification_preferences (
  user_id uuid not null references auth.users on delete cascade,
  category text not null,
  push boolean not null default true,
  in_app boolean not null default true,
  email boolean not null default false,
  primary key (user_id, category)
);

create table public.notification_settings (
  user_id uuid primary key references auth.users on delete cascade,
  sound_enabled boolean not null default true,
  sound text not null default 'default',
  quiet_from time,
  quiet_to time,
  timezone text not null default 'UTC'
);

create table public.notification_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('android', 'ios', 'web')),
  updated_at timestamptz not null default now()
);
create index on public.notification_devices (user_id);

create table public.notification_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications on delete cascade,
  channel text not null check (channel in ('push', 'email')),
  status text not null check (status in ('queued', 'sent', 'failed', 'dead')),
  attempts int not null default 0,
  error text,
  updated_at timestamptz not null default now(),
  unique (notification_id, channel)
);

create table public.ai_settings (
  user_id uuid primary key references auth.users on delete cascade,
  enabled boolean not null default false,
  busy_status text not null default 'busy' check (busy_status in ('busy', 'meeting', 'driving', 'sleeping', 'custom')),
  custom_status text check (char_length(custom_status) <= 60),
  reply_message text check (char_length(reply_message) <= 200),
  days int[] not null default '{0,1,2,3,4,5,6}',
  active_from time,
  active_to time,
  language text not null default 'en',
  tone text not null default 'friendly' check (tone in ('friendly', 'professional', 'casual', 'short')),
  direct_chats boolean not null default true,
  group_chats boolean not null default false,
  daily_limit int not null default 20 check (daily_limit between 1 and 200),
  cooldown_minutes int not null default 30 check (cooldown_minutes between 1 and 1440)
);

create table public.ai_conversation_settings (
  user_id uuid not null references auth.users on delete cascade,
  conversation_id uuid not null references public.conversations on delete cascade,
  enabled boolean not null,
  primary key (user_id, conversation_id)
);

create table public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  use_case text not null,
  provider text not null,
  model text,
  input_tokens int,
  output_tokens int,
  latency_ms int,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);
create index on public.ai_usage_logs (created_at desc);

create table public.ai_autoreply_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  conversation_id uuid not null references public.conversations on delete cascade,
  trigger_message_id uuid not null references public.messages on delete cascade,
  reply_message_id uuid references public.messages on delete set null,
  provider text not null,
  created_at timestamptz not null default now(),
  unique (user_id, trigger_message_id)
);
create index on public.ai_autoreply_logs (user_id, created_at desc);

create table public.saved_activities (
  user_id uuid not null references auth.users on delete cascade,
  event_id uuid references public.events on delete cascade,
  table_talk_id uuid references public.table_talks on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(event_id, table_talk_id) = 1),
  unique nulls not distinct (user_id, event_id, table_talk_id)
);

create table public.personal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  starts_at timestamptz not null,
  place text check (char_length(place) <= 120),
  notes text check (char_length(notes) <= 500),
  visibility text not null default 'private' check (visibility in ('private', 'friends')),
  created_at timestamptz not null default now()
);
create index on public.personal_plans (user_id, starts_at);

create table public.activity_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  plan_id uuid references public.personal_plans on delete cascade,
  event_id uuid references public.events on delete cascade,
  remind_at timestamptz not null,
  sent_at timestamptz,
  check (num_nonnulls(plan_id, event_id) = 1)
);
create index on public.activity_reminders (remind_at) where sent_at is null;

create table public.safety_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users on delete cascade,
  target_user_id uuid references auth.users on delete set null,
  target_type text not null check (target_type in ('user', 'message', 'event', 'table_talk', 'tribe', 'post')),
  target_id uuid,
  reason text not null check (reason in ('fake_profile', 'harassment', 'inappropriate', 'spam', 'unsafe_event', 'underage', 'other')),
  details text check (char_length(details) <= 1000),
  screenshot_path text,
  status text not null default 'open' check (status in ('open', 'reviewing', 'actioned', 'dismissed')),
  resolution text,
  handled_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index on public.safety_reports (status, created_at);

create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.safety_reports on delete set null,
  target_user_id uuid references auth.users on delete cascade,
  actor_id uuid references auth.users on delete set null,
  action text not null check (action in ('warn', 'restrict', 'suspend', 'ban', 'restore', 'remove_content', 'appeal')),
  reason text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.moderation_actions (target_user_id);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  category_id uuid references public.categories on delete set null,
  message text not null check (char_length(message) between 1 and 2000),
  screenshot_path text,
  app_version text,
  device text,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
