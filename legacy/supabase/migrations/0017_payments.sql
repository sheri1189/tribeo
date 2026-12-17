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
