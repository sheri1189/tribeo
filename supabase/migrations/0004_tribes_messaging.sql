-- 0004: Tribes, communities, conversations and calls.

create table public.tribes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 3 and 40),
  description text check (char_length(description) <= 500),
  rules text check (char_length(rules) <= 800),
  privacy text not null default 'private' check (privacy in ('public', 'private')),
  category_id uuid references public.categories on delete set null,
  picture_path text,
  join_approval boolean not null default true,
  who_can_post text not null default 'members' check (who_can_post in ('members', 'moderators', 'admins')),
  who_can_invite text not null default 'admins' check (who_can_invite in ('members', 'moderators', 'admins')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create trigger touch before update on public.tribes for each row execute function private.touch_updated_at();

create table public.tribe_members (
  tribe_id uuid not null references public.tribes on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'moderator', 'member')),
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (tribe_id, user_id)
);
create index on public.tribe_members (user_id);
create unique index tribe_members_one_owner on public.tribe_members (tribe_id) where role = 'owner';

-- The permission matrix.
create table public.tribe_roles (
  role text not null check (role in ('owner', 'admin', 'moderator', 'member')),
  permission text not null,
  primary key (role, permission)
);

create table public.tribe_invitations (
  id uuid primary key default gen_random_uuid(),
  tribe_id uuid not null references public.tribes on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  invited_by uuid references auth.users on delete cascade,
  kind text not null check (kind in ('invite', 'join_request')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index tribe_invitations_one_open on public.tribe_invitations (tribe_id, user_id) where status = 'pending';
create index on public.tribe_invitations (user_id, status);

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 3 and 60),
  description text check (char_length(description) <= 500),
  city_id uuid references public.cities on delete set null,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table public.community_members (
  community_id uuid not null references public.communities on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index on public.community_members (user_id);

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.community_posts (community_id, created_at desc);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'group', 'tribe')),
  title text check (char_length(title) <= 60),
  description text check (char_length(description) <= 300),
  picture_path text,
  tribe_id uuid unique references public.tribes on delete cascade,
  -- "smallerUuid:largerUuid" so there is only ever one direct chat per pair.
  direct_key text unique,
  created_by uuid references auth.users on delete set null,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'direct') = (direct_key is not null)),
  check ((kind = 'tribe') = (tribe_id is not null))
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  muted_until timestamptz,
  last_read_at timestamptz,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (conversation_id, user_id)
);
create index on public.conversation_members (user_id) where left_at is null;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid references auth.users on delete set null,
  kind text not null default 'text' check (kind in ('text', 'image', 'video', 'voice', 'file', 'system')),
  body text check (char_length(body) <= 2000),
  reply_to uuid references public.messages on delete set null,
  is_automated boolean not null default false,
  client_id uuid,
  edited_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (sender_id, client_id)
);
create index on public.messages (conversation_id, created_at desc);

create table public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages on delete cascade,
  path text not null,
  mime_type text not null,
  size_bytes int not null check (size_bytes > 0),
  duration_seconds int,
  file_name text
);
create index on public.message_attachments (message_id);

create table public.message_reactions (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  emoji text not null check (char_length(emoji) <= 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table public.message_reads (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  hidden_at timestamptz,
  primary key (message_id, user_id)
);

create table public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  started_by uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('voice', 'video')),
  status text not null default 'ringing' check (status in ('ringing', 'active', 'ended', 'missed', 'rejected')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz
);
create index on public.call_sessions (conversation_id, created_at desc);

create table public.call_participants (
  call_id uuid not null references public.call_sessions on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz,
  left_at timestamptz,
  primary key (call_id, user_id)
);
