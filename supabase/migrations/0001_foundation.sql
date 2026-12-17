-- Tribeo schema. 0001: extensions, helper schema, privilege defaults and reference data.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Helpers live here; the schema is not exposed through the API.
create schema if not exists private;

-- Nothing is executable or writable unless a migration grants it explicitly.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

create or replace function private.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

/** Raises a validation error the client can map to a field: message = stable code, detail = field. */
create or replace function private.fail(code text, field text default '') returns void language plpgsql as $$
begin
  raise exception '%', code using errcode = 'P0001', detail = field;
end $$;

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.countries (
  code char(2) primary key,
  name text not null unique
);

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null references public.countries on delete cascade,
  name text not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  unique (country_code, name)
);

create table public.interest_categories (
  slug text primary key,
  name text not null,
  position int not null default 0
);

create table public.interests (
  id uuid primary key default gen_random_uuid(),
  category text not null references public.interest_categories on delete restrict,
  slug text not null unique,
  name text not null,
  is_active boolean not null default true
);
create index on public.interests (category);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('event', 'table_talk', 'tribe', 'support')),
  slug text not null,
  name text not null,
  position int not null default 0,
  unique (kind, slug)
);
