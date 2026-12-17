-- 0010: onboarding and profile editing. Each function validates on the server and reports the offending field.

/** Trimmed text or null. */
create function private.clean(v text) returns text language sql immutable as $$ select nullif(trim(coalesce(v, '')), '') $$;

create function private.check_len(v text, field text, lo int, hi int) returns text language plpgsql immutable as $$
begin
  if v is not null and (char_length(v) < lo or char_length(v) > hi) then perform private.fail('invalid', field); end if;
  return v;
end $$;

create function private.text_array(v jsonb, field text, max_items int) returns text[] language plpgsql immutable as $$
declare out text[];
begin
  if v is null or jsonb_typeof(v) = 'null' then return '{}'; end if;
  if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > max_items then perform private.fail('invalid', field); end if;
  select coalesce(array_agg(distinct x), '{}') into out from jsonb_array_elements_text(v) x where x ~ '^[a-z_]{1,30}$';
  return out;
end $$;

create function private.advance(uid uuid, step int) returns void language sql security definer set search_path = public as $$
  update user_profiles set onboarding_step = greatest(onboarding_step, step) where user_id = uid;
$$;

create function public.check_username(p_username text) returns boolean language sql stable security definer set search_path = public, extensions as $$
  select lower(trim(p_username)) ~ '^[a-z0-9._]{3,20}$'
    and not exists (select 1 from user_profiles where username = lower(trim(p_username))::citext and user_id <> auth.uid());
$$;

create function public.save_basics(p jsonb) returns void language plpgsql security definer set search_path = public, private, extensions as $$
declare
  uid uuid := private.require_user();
  forbidden constant text := '[0-9_!@#$%^&*()+=\[\]{};:"\\|,<>/?~`]';
  v_first text := private.clean(p ->> 'first_name');
  v_last text := private.clean(p ->> 'last_name');
  v_username text := lower(private.clean(p ->> 'username'));
  v_gender text := private.clean(p ->> 'gender');
  v_relationship text := private.clean(p ->> 'relationship_status');
  v_dob date;
begin
  if v_first is null or char_length(v_first) < 2 or char_length(v_first) > 30 or v_first ~ forbidden then perform private.fail('invalid', 'first_name'); end if;
  if v_last is null or char_length(v_last) > 30 or v_last ~ forbidden then perform private.fail('invalid', 'last_name'); end if;
  if v_username is null or v_username !~ '^[a-z0-9._]{3,20}$' then perform private.fail('invalid', 'username'); end if;
  if v_gender is null or v_gender not in ('man', 'woman', 'non_binary', 'undisclosed') then perform private.fail('invalid', 'gender'); end if;
  if v_relationship is not null and v_relationship not in ('single', 'in_relationship', 'married', 'undisclosed') then perform private.fail('invalid', 'relationship_status'); end if;
  begin
    v_dob := (p ->> 'date_of_birth')::date;
  exception when others then
    perform private.fail('invalid', 'date_of_birth');
  end;
  if v_dob is null or v_dob < date '1900-01-01' then perform private.fail('invalid', 'date_of_birth'); end if;
  if v_dob > current_date - interval '18 years' then perform private.fail('under_18', 'date_of_birth'); end if;

  begin
    update user_profiles set
      first_name = v_first, last_name = v_last, username = v_username, gender = v_gender,
      pronouns = private.check_len(private.clean(p ->> 'pronouns'), 'pronouns', 1, 20),
      bio = private.check_len(private.clean(p ->> 'bio'), 'bio', 1, 280),
      occupation = private.check_len(private.clean(p ->> 'occupation'), 'occupation', 1, 60),
      education = private.check_len(private.clean(p ->> 'education'), 'education', 1, 80),
      relationship_status = v_relationship,
      show_relationship = coalesce((p ->> 'show_relationship')::boolean, false),
      hometown = private.check_len(private.clean(p ->> 'hometown'), 'hometown', 1, 60)
    where user_id = uid;
  exception when unique_violation then
    perform private.fail('taken', 'username');
  end;
  update user_private set date_of_birth = v_dob where user_id = uid;
  perform private.advance(uid, 1);
end $$;

create function public.add_photo(p_path text, p_thumb_path text) returns uuid language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); n int; new_id uuid;
begin
  if p_path not like uid::text || '/%' or p_thumb_path not like uid::text || '/%' then perform private.fail('invalid', 'photo'); end if;
  if (select count(*) from storage.objects where bucket_id = 'photos' and name in (p_path, p_thumb_path)) <> 2 then perform private.fail('invalid', 'photo'); end if;
  -- Serialise per user so two uploads cannot both take the last free position.
  perform 1 from user_profiles where user_id = uid for update;
  select count(*) into n from user_photos where user_id = uid;
  if n >= 6 then perform private.fail('max_photos', 'photos'); end if;
  insert into user_photos (user_id, path, thumb_path, position) values (uid, p_path, p_thumb_path, n) returning id into new_id;
  return new_id;
end $$;

/** Returns the storage paths so the client can delete the files. */
create function public.delete_photo(p_id uuid) returns text[] language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); gone user_photos;
begin
  perform 1 from user_profiles where user_id = uid for update;
  if (select onboarding_completed_at from user_profiles where user_id = uid) is not null
     and (select count(*) from user_photos where user_id = uid) <= 2 then
    perform private.fail('min_photos', 'photos');
  end if;
  delete from user_photos where id = p_id and user_id = uid returning * into gone;
  if gone.id is null then perform private.fail('not_found', 'photos'); end if;
  set constraints user_photos_position deferred;
  update user_photos set position = position - 1 where user_id = uid and position > gone.position;
  return array[gone.path, gone.thumb_path];
end $$;

create function public.reorder_photos(p_ids uuid[]) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  perform 1 from user_profiles where user_id = uid for update;
  if (select count(*) from user_photos where user_id = uid) <> cardinality(p_ids)
     or (select count(distinct ph.id) from user_photos ph where ph.user_id = uid and ph.id = any (p_ids)) <> cardinality(p_ids) then
    perform private.fail('invalid', 'photos');
  end if;
  set constraints user_photos_position deferred;
  update user_photos ph set position = o.ord - 1 from unnest(p_ids) with ordinality o(id, ord) where ph.id = o.id and ph.user_id = uid;
end $$;

create function public.finish_photos() returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if (select count(*) from user_photos where user_id = uid) < 2 then perform private.fail('min_photos', 'photos'); end if;
  perform private.advance(uid, 2);
end $$;

create function public.submit_verification(p_path text) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_path not like uid::text || '/%' or not exists (select 1 from storage.objects where bucket_id = 'selfies' and name = p_path) then
    perform private.fail('invalid', 'selfie');
  end if;
  insert into user_verifications (user_id, selfie_path) values (uid, p_path)
  on conflict (user_id) where status = 'pending' do update set selfie_path = excluded.selfie_path, created_at = now();
end $$;

create function public.save_location(p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  city cities;
  v_lat double precision := (p ->> 'latitude')::double precision;
  v_lng double precision := (p ->> 'longitude')::double precision;
  v_distance int := (p ->> 'max_distance_km')::int;
begin
  select * into city from cities where id = (p ->> 'city_id')::uuid and country_code = p ->> 'country_code';
  if city.id is null then perform private.fail('invalid', 'city_id'); end if;
  if (v_lat is null) <> (v_lng is null) or v_lat not between -90 and 90 or v_lng not between -180 and 180 then perform private.fail('invalid', 'location'); end if;
  if v_distance is null or v_distance not between 1 and 100 then perform private.fail('invalid', 'max_distance_km'); end if;

  insert into user_locations (user_id, country_code, city_id, area, address, latitude, longitude, approx_latitude, approx_longitude, updated_at)
  values (uid, city.country_code, city.id,
    private.check_len(private.clean(p ->> 'area'), 'area', 1, 80),
    private.check_len(private.clean(p ->> 'address'), 'address', 1, 200),
    v_lat, v_lng,
    round(coalesce(v_lat, city.latitude)::numeric, 2), round(coalesce(v_lng, city.longitude)::numeric, 2), now())
  on conflict (user_id) do update set country_code = excluded.country_code, city_id = excluded.city_id, area = excluded.area,
    address = excluded.address, latitude = excluded.latitude, longitude = excluded.longitude,
    approx_latitude = excluded.approx_latitude, approx_longitude = excluded.approx_longitude, updated_at = now();
  update user_preferences set max_distance_km = v_distance where user_id = uid;
  perform private.advance(uid, 3);
end $$;

create function public.save_interests(p_ids uuid[], p_custom text[] default '{}') returns void language plpgsql security definer set search_path = public, private, extensions as $$
declare
  uid uuid := private.require_user();
  ids uuid[];
  custom text[];
begin
  select coalesce(array_agg(id), '{}') into ids from interests where id = any (coalesce(p_ids, '{}')) and is_active;
  select coalesce(array_agg(distinct trim(x)), '{}') into custom from unnest(coalesce(p_custom, '{}')) x where trim(x) <> '';
  if exists (select 1 from unnest(custom) x where char_length(x) > 40) then perform private.fail('invalid', 'custom'); end if;
  if cardinality(ids) + cardinality(custom) < 3 then perform private.fail('min_interests', 'interests'); end if;
  if cardinality(ids) + cardinality(custom) > 20 then perform private.fail('invalid', 'interests'); end if;
  delete from user_interests where user_id = uid;
  delete from user_custom_interests where user_id = uid;
  insert into user_interests (user_id, interest_id) select uid, unnest(ids);
  insert into user_custom_interests (user_id, label) select uid, x::citext from unnest(custom) x on conflict do nothing;
  perform private.advance(uid, 4);
end $$;

create function public.save_lifestyle(p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  langs jsonb := coalesce(p -> 'languages', '[]');
  availability jsonb := coalesce(p -> 'availability', '{}');
begin
  if jsonb_typeof(langs) <> 'array' or jsonb_array_length(langs) not between 1 and 8 then perform private.fail('required', 'languages'); end if;
  if exists (select 1 from jsonb_array_elements(langs) l
             where coalesce(l ->> 'code', '') !~ '^[a-z]{2}$' or coalesce(l ->> 'proficiency', '') not in ('native', 'fluent', 'conversational')) then
    perform private.fail('invalid', 'languages');
  end if;
  if jsonb_typeof(availability) <> 'object' or pg_column_size(availability) > 2000 then perform private.fail('invalid', 'availability'); end if;

  insert into user_activities (user_id, activities, indoor_outdoor, weekend, weekend_text, meetup_types, availability, professional, professional_text, social_energy, smoking, drinking, updated_at)
  values (uid,
    private.text_array(p -> 'activities', 'activities', 30), private.clean(p ->> 'indoor_outdoor'),
    private.text_array(p -> 'weekend', 'weekend', 20), private.check_len(private.clean(p ->> 'weekend_text'), 'weekend_text', 1, 120),
    private.text_array(p -> 'meetup_types', 'meetup_types', 10), availability,
    private.text_array(p -> 'professional', 'professional', 20), private.check_len(private.clean(p ->> 'professional_text'), 'professional_text', 1, 120),
    (p ->> 'social_energy')::int, private.clean(p ->> 'smoking'), private.clean(p ->> 'drinking'), now())
  on conflict (user_id) do update set activities = excluded.activities, indoor_outdoor = excluded.indoor_outdoor, weekend = excluded.weekend,
    weekend_text = excluded.weekend_text, meetup_types = excluded.meetup_types, availability = excluded.availability,
    professional = excluded.professional, professional_text = excluded.professional_text, social_energy = excluded.social_energy,
    smoking = excluded.smoking, drinking = excluded.drinking, updated_at = now();

  delete from user_languages where user_id = uid;
  insert into user_languages (user_id, code, proficiency)
  select distinct on (l ->> 'code') uid, l ->> 'code', l ->> 'proficiency' from jsonb_array_elements(langs) l;
  perform private.advance(uid, 5);
end $$;

create function public.save_preferences(p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  begin
    update user_preferences set
      age_min = (p ->> 'age_min')::int, age_max = (p ->> 'age_max')::int,
      max_distance_km = (p ->> 'max_distance_km')::int,
      show_me = p ->> 'show_me',
      preferred_interest_ids = coalesce((select array_agg(i.id) from interests i where i.id::text in (select jsonb_array_elements_text(coalesce(p -> 'preferred_interest_ids', '[]')))), '{}'),
      who_can_request = p ->> 'who_can_request',
      discoverable = (p ->> 'discoverable')::boolean,
      distance_visibility = p ->> 'distance_visibility',
      profile_visibility = p ->> 'profile_visibility',
      who_can_message = p ->> 'who_can_message',
      who_can_follow = p ->> 'who_can_follow',
      show_online = (p ->> 'show_online')::boolean,
      show_last_seen = (p ->> 'show_last_seen')::boolean
    where user_id = uid;
  exception when check_violation or not_null_violation or invalid_text_representation then
    perform private.fail('invalid', 'preferences');
  end;
  perform private.advance(uid, 6);
end $$;

create function public.complete_onboarding() returns void language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  missing text[] := '{}';
begin
  if not exists (select 1 from user_profiles p join user_private s using (user_id)
                 where p.user_id = uid and p.first_name is not null and p.last_name is not null and p.username is not null
                   and p.gender is not null and s.date_of_birth is not null) then missing := array_append(missing, 'basics'); end if;
  if (select count(*) from user_photos where user_id = uid) < 2 then missing := array_append(missing, 'photos'); end if;
  if not exists (select 1 from user_locations where user_id = uid) then missing := array_append(missing, 'location'); end if;
  if (select count(*) from user_interests where user_id = uid) + (select count(*) from user_custom_interests where user_id = uid) < 3 then missing := array_append(missing, 'interests'); end if;
  if not exists (select 1 from user_languages where user_id = uid) then missing := array_append(missing, 'lifestyle'); end if;
  if cardinality(missing) > 0 then perform private.fail('incomplete', array_to_string(missing, ',')); end if;
  update user_profiles set onboarding_completed_at = coalesce(onboarding_completed_at, now()), onboarding_step = 6 where user_id = uid;
end $$;

/** Everything the signed-in user has entered, to resume onboarding and prefill edit forms. */
create function public.get_my_onboarding() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile', to_jsonb(p) - 'user_id' - 'status' - 'deletion_requested_at',
    'date_of_birth', s.date_of_birth,
    'age', extract(year from age(current_date, s.date_of_birth))::int,
    'location', (select jsonb_build_object('country_code', l.country_code, 'country', co.name, 'city_id', l.city_id, 'city', c.name,
                    'area', l.area, 'address', l.address, 'latitude', l.latitude, 'longitude', l.longitude)
                 from user_locations l join cities c on c.id = l.city_id join countries co on co.code = l.country_code where l.user_id = p.user_id),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.path, 'thumb_path', ph.thumb_path) order by ph.position)
                        from user_photos ph where ph.user_id = p.user_id), '[]'),
    'interest_ids', coalesce((select jsonb_agg(i.interest_id) from user_interests i where i.user_id = p.user_id), '[]'),
    'custom_interests', coalesce((select jsonb_agg(ci.label order by ci.label) from user_custom_interests ci where ci.user_id = p.user_id), '[]'),
    'lifestyle', (select to_jsonb(a) - 'user_id' - 'updated_at' from user_activities a where a.user_id = p.user_id),
    'languages', coalesce((select jsonb_agg(jsonb_build_object('code', ul.code, 'proficiency', ul.proficiency) order by ul.code) from user_languages ul where ul.user_id = p.user_id), '[]'),
    'preferences', (select to_jsonb(pr) - 'user_id' - 'updated_at' from user_preferences pr where pr.user_id = p.user_id),
    'verification', coalesce((select v.status from user_verifications v where v.user_id = p.user_id order by v.created_at desc limit 1), 'none')
  )
  from user_profiles p join user_private s using (user_id)
  where p.user_id = auth.uid();
$$;

grant execute on function
  public.check_username(text), public.save_basics(jsonb), public.add_photo(text, text), public.delete_photo(uuid),
  public.reorder_photos(uuid[]), public.finish_photos(), public.submit_verification(text), public.save_location(jsonb),
  public.save_interests(uuid[], text[]), public.save_lifestyle(jsonb), public.save_preferences(jsonb),
  public.complete_onboarding(), public.get_my_onboarding()
to authenticated;
