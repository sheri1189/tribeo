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
