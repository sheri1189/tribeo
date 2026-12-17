-- 0002: people. `auth.users` is the account; everything here hangs off it and is deleted with it.

create table public.user_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  username extensions.citext unique check (username::text ~ '^[a-z0-9._]{3,20}$'),
  first_name text check (char_length(first_name) between 1 and 30),
  last_name text check (char_length(last_name) between 1 and 30),
  gender text check (gender in ('man', 'woman', 'non_binary', 'undisclosed')),
  pronouns text check (char_length(pronouns) <= 20),
  bio text check (char_length(bio) <= 280),
  occupation text check (char_length(occupation) <= 60),
  education text check (char_length(education) <= 80),
  relationship_status text check (relationship_status in ('single', 'in_relationship', 'married', 'undisclosed')),
  show_relationship boolean not null default false,
  hometown text check (char_length(hometown) <= 60),
  status text not null default 'active' check (status in ('active', 'deactivated', 'suspended', 'banned', 'pending_deletion')),
  onboarding_step int not null default 0 check (onboarding_step between 0 and 6),
  onboarding_completed_at timestamptz,
  verified_at timestamptz,
  last_active_at timestamptz not null default now(),
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.user_profiles (status, onboarding_completed_at);
create index on public.user_profiles (last_active_at desc);
create trigger touch before update on public.user_profiles for each row execute function private.touch_updated_at();

create table public.user_private (
  user_id uuid primary key references auth.users on delete cascade,
  date_of_birth date
);

create table public.user_locations (
  user_id uuid primary key references auth.users on delete cascade,
  country_code char(2) not null references public.countries,
  city_id uuid not null references public.cities,
  area text check (char_length(area) <= 80),
  address text check (char_length(address) <= 200),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  -- Rounded to about 1 km. Distances shown to others are computed from these only.
  approx_latitude double precision not null,
  approx_longitude double precision not null,
  updated_at timestamptz not null default now()
);
create index on public.user_locations (city_id);
create index on public.user_locations (approx_latitude, approx_longitude);

create table public.user_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  path text not null unique,
  thumb_path text not null,
  position int not null check (position between 0 and 5),
  created_at timestamptz not null default now(),
  constraint user_photos_position unique (user_id, position) deferrable initially immediate
);

create table public.user_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  selfie_path text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text,
  reviewed_by uuid references auth.users on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index user_verifications_one_pending on public.user_verifications (user_id) where status = 'pending';

create table public.user_preferences (
  user_id uuid primary key references auth.users on delete cascade,
  age_min int not null default 21 check (age_min between 18 and 65),
  age_max int not null default 40 check (age_max between 18 and 65),
  max_distance_km int not null default 40 check (max_distance_km between 1 and 100),
  show_me text not null default 'everyone' check (show_me in ('everyone', 'man', 'woman', 'non_binary')),
  preferred_interest_ids uuid[] not null default '{}',
  who_can_request text not null default 'everyone' check (who_can_request in ('everyone', 'friends_of_friends', 'nobody')),
  discoverable boolean not null default true,
  distance_visibility text not null default 'everyone' check (distance_visibility in ('everyone', 'friends', 'hidden')),
  profile_visibility text not null default 'everyone' check (profile_visibility in ('everyone', 'friends', 'tribes')),
  who_can_message text not null default 'friends' check (who_can_message in ('everyone', 'friends', 'nobody')),
  who_can_follow text not null default 'everyone' check (who_can_follow in ('everyone', 'approval', 'nobody')),
  show_online boolean not null default true,
  show_last_seen boolean not null default false,
  show_read_receipts boolean not null default true,
  show_typing boolean not null default true,
  contact_discovery boolean not null default false,
  updated_at timestamptz not null default now(),
  check (age_min <= age_max)
);
create trigger touch before update on public.user_preferences for each row execute function private.touch_updated_at();

create table public.user_interests (
  user_id uuid not null references auth.users on delete cascade,
  interest_id uuid not null references public.interests on delete cascade,
  primary key (user_id, interest_id)
);
create index on public.user_interests (interest_id);

create table public.user_custom_interests (
  user_id uuid not null references auth.users on delete cascade,
  label extensions.citext not null check (char_length(label::text) between 1 and 40),
  primary key (user_id, label)
);

-- Lifestyle answers, one row per person.
create table public.user_activities (
  user_id uuid primary key references auth.users on delete cascade,
  activities text[] not null default '{}',
  indoor_outdoor text check (indoor_outdoor in ('indoor', 'outdoor', 'both')),
  weekend text[] not null default '{}',
  weekend_text text check (char_length(weekend_text) <= 120),
  meetup_types text[] not null default '{}',
  availability jsonb not null default '{}',
  professional text[] not null default '{}',
  professional_text text check (char_length(professional_text) <= 120),
  social_energy int check (social_energy between 0 and 100),
  smoking text check (smoking in ('no', 'sometimes', 'yes', 'undisclosed')),
  drinking text check (drinking in ('no', 'sometimes', 'yes', 'undisclosed')),
  updated_at timestamptz not null default now()
);

create table public.user_languages (
  user_id uuid not null references auth.users on delete cascade,
  code text not null check (code ~ '^[a-z]{2}$'),
  proficiency text not null check (proficiency in ('native', 'fluent', 'conversational')),
  primary key (user_id, code)
);

create table public.consents (
  user_id uuid not null references auth.users on delete cascade,
  document text not null check (document in ('terms', 'privacy', 'guidelines', 'contacts', 'facebook', 'instagram')),
  version text not null,
  accepted_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, document, version)
);

create table public.user_roles (
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('super_admin', 'admin', 'moderator', 'support')),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
