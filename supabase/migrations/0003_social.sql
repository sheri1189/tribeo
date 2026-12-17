-- 0003: discovery, friends, follows, blocks and invitations.

create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  provider text not null check (provider in ('facebook', 'instagram')),
  provider_user_id text not null,
  token_encrypted bytea,
  token_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  unique (user_id, provider),
  unique (provider, provider_user_id)
);

create table public.imported_contacts (
  user_id uuid not null references auth.users on delete cascade,
  -- SHA-256 of a normalised email or phone number; the address book itself is never stored.
  contact_hash text not null,
  source text not null check (source in ('phone', 'facebook', 'instagram')),
  created_at timestamptz not null default now(),
  primary key (user_id, source, contact_hash)
);
create index on public.imported_contacts (contact_hash);

create table public.social_import_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  source text not null,
  imported int not null default 0,
  matched int not null default 0,
  error text,
  created_at timestamptz not null default now()
);

create table public.user_recommendations (
  user_id uuid not null references auth.users on delete cascade,
  candidate_id uuid not null references auth.users on delete cascade,
  score numeric(6, 2) not null,
  reasons jsonb not null default '{}',
  computed_at timestamptz not null default now(),
  primary key (user_id, candidate_id),
  check (user_id <> candidate_id)
);
create index on public.user_recommendations (user_id, score desc);

create table public.recommendation_interactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  target_id uuid not null references auth.users on delete cascade,
  action text not null check (action in ('shown', 'skipped', 'saved', 'requested', 'not_interested')),
  reason text,
  created_at timestamptz not null default now()
);
create index on public.recommendation_interactions (user_id, target_id, created_at desc);

create table public.user_follows (
  follower_id uuid not null references auth.users on delete cascade,
  followee_id uuid not null references auth.users on delete cascade,
  status text not null default 'active' check (status in ('active', 'pending')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index on public.user_follows (followee_id, status);

create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users on delete cascade,
  recipient_id uuid not null references auth.users on delete cascade,
  message text check (char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (sender_id <> recipient_id)
);
-- At most one open request between two people, whichever direction.
create unique index friend_requests_one_open on public.friend_requests (least(sender_id, recipient_id), greatest(sender_id, recipient_id)) where status = 'pending';
create index on public.friend_requests (recipient_id, status);
create index on public.friend_requests (sender_id, status);

create table public.friendships (
  user_a uuid not null references auth.users on delete cascade,
  user_b uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);
create index on public.friendships (user_b);

create table public.blocked_users (
  blocker_id uuid not null references auth.users on delete cascade,
  blocked_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index on public.blocked_users (blocked_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users on delete cascade,
  -- Only a hash of the link token is stored.
  token_hash text not null unique,
  channel text not null check (channel in ('whatsapp', 'sms', 'email', 'link', 'share')),
  recipient_name text check (char_length(recipient_name) <= 60),
  recipient_hint text check (char_length(recipient_hint) <= 120),
  message text check (char_length(message) <= 200),
  status text not null default 'created' check (status in ('created', 'opened', 'registered', 'accepted', 'declined', 'revoked')),
  accepted_by uuid references auth.users on delete set null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index on public.invitations (sender_id, created_at desc);

create table public.invitation_events (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null references public.invitations on delete cascade,
  event text not null check (event in ('created', 'opened', 'installed', 'registered', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);
create index on public.invitation_events (invitation_id);
