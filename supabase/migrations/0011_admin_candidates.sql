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
