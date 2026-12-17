-- 0005: Events (seats, waiting list, referrals) and Table Talk.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  category_id uuid not null references public.categories,
  description text not null check (char_length(description) between 1 and 1000),
  cover_path text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  registration_closes_at timestamptz not null,
  venue_name text not null check (char_length(venue_name) between 1 and 120),
  address text check (char_length(address) <= 200),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  total_seats int not null check (total_seats between 1 and 500),
  confirmed_count int not null default 0,
  waitlist_enabled boolean not null default false,
  visibility text not null default 'public' check (visibility in ('public', 'friends', 'tribes', 'invite')),
  cost_amount numeric(10, 2) check (cost_amount >= 0),
  cost_currency char(3),
  instructions text check (char_length(instructions) <= 500),
  allow_referrals boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'active', 'full', 'completed', 'cancelled', 'expired')),
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- The database itself refuses to overbook.
  constraint events_seats check (confirmed_count between 0 and total_seats)
);
create index on public.events (status, starts_at);
create index on public.events (creator_id);
create trigger touch before update on public.events for each row execute function private.touch_updated_at();

create table public.event_shares (
  event_id uuid not null references public.events on delete cascade,
  tribe_id uuid references public.tribes on delete cascade,
  community_id uuid references public.communities on delete cascade,
  check (num_nonnulls(tribe_id, community_id) = 1),
  unique nulls not distinct (event_id, tribe_id, community_id)
);

create table public.event_invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  inviter_id uuid not null references auth.users on delete cascade,
  invitee_id uuid not null references auth.users on delete cascade,
  source text not null default 'direct' check (source in ('direct', 'referral')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (event_id, invitee_id)
);
create index on public.event_invitations (invitee_id, status);

create table public.event_attendees (
  event_id uuid not null references public.events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index on public.event_attendees (user_id, status);

create table public.event_cancellations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  reason text not null check (reason in ('schedule_conflict', 'emergency', 'not_well', 'other')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  check (reason <> 'other' or char_length(coalesce(note, '')) > 0)
);
create index on public.event_cancellations (event_id);

create table public.event_referrals (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  referrer_id uuid not null references auth.users on delete cascade,
  friend_id uuid not null references auth.users on delete cascade,
  message text not null check (char_length(message) between 1 and 200),
  status text not null default 'pending_creator' check (status in ('pending_creator', 'creator_declined', 'invited', 'accepted', 'friend_declined', 'cancelled')),
  created_at timestamptz not null default now(),
  check (referrer_id <> friend_id)
);
create unique index event_referrals_one_open on public.event_referrals (event_id, friend_id) where status in ('pending_creator', 'invited');

create table public.event_referral_responses (
  referral_id uuid not null references public.event_referrals on delete cascade,
  responder_id uuid not null references auth.users on delete cascade,
  accepted boolean not null,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  primary key (referral_id, responder_id)
);

create table public.event_waitlist (
  event_id uuid not null references public.events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.table_talks (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users on delete cascade,
  category_id uuid not null references public.categories,
  venue_name text not null check (char_length(venue_name) between 1 and 120),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  expires_at timestamptz not null,
  message text not null check (char_length(message) between 1 and 160),
  capacity int check (capacity between 1 and 100),
  joined_count int not null default 0,
  approval_required boolean not null default false,
  status text not null default 'active' check (status in ('active', 'ended', 'expired', 'cancelled')),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  constraint table_talks_capacity check (joined_count >= 0 and (capacity is null or joined_count <= capacity))
);
create index on public.table_talks (status, expires_at);
create index on public.table_talks (creator_id, created_at desc);

create table public.table_talk_audiences (
  id uuid primary key default gen_random_uuid(),
  table_talk_id uuid not null references public.table_talks on delete cascade,
  kind text not null check (kind in ('all', 'nearby', 'friends', 'tribe', 'community', 'interest')),
  ref_id uuid,
  radius_km int check (radius_km between 1 and 100),
  unique nulls not distinct (table_talk_id, kind, ref_id)
);

create table public.table_talk_participants (
  table_talk_id uuid not null references public.table_talks on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  status text not null check (status in ('interested', 'requested', 'joined', 'declined', 'removed')),
  updated_at timestamptz not null default now(),
  primary key (table_talk_id, user_id)
);
create index on public.table_talk_participants (user_id);

create table public.table_talk_interactions (
  table_talk_id uuid not null references public.table_talks on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  action text not null check (action in ('delivered', 'viewed', 'hidden', 'directions', 'contacted')),
  created_at timestamptz not null default now(),
  -- One row per person and action: recipients reached through several audiences count once.
  primary key (table_talk_id, user_id, action)
);

create table public.table_talk_analytics (
  table_talk_id uuid primary key references public.table_talks on delete cascade,
  reached int not null default 0,
  views int not null default 0,
  interested int not null default 0,
  joined int not null default 0,
  updated_at timestamptz not null default now()
);
