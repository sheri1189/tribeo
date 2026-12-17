-- 0011: notifications helper, public profile cards, Discover and swipe history.

alter table public.user_preferences add column discovery_filters jsonb not null default '{}';

/** Records an in-app notification unless the person switched that category off. Same dedupe key = no-op. */
create function private.notify(p_user uuid, p_category text, p_type text, p_data jsonb default '{}', p_dedupe text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = auth.uid() then return; end if;
  if exists (select 1 from notification_preferences where user_id = p_user and category = p_category and not in_app) then return; end if;
  insert into notifications (user_id, category, type, data, dedupe_key)
  values (p_user, p_category, p_type, p_data || jsonb_build_object('actor_id', auth.uid()), p_dedupe)
  on conflict (user_id, dedupe_key) do nothing;
end $$;

create function private.distance_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 6371 * 2 * asin(least(1, sqrt(power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))));
$$;

/** Distance between two people from their rounded coordinates. */
create function private.km_between(a uuid, b uuid) returns double precision language sql stable security definer set search_path = public, private as $$
  select private.distance_km(x.approx_latitude, x.approx_longitude, y.approx_latitude, y.approx_longitude)
  from user_locations x, user_locations y where x.user_id = a and y.user_id = b;
$$;

create function private.mutual_friends(a uuid, b uuid) returns int language sql stable security definer set search_path = public as $$
  with f as (
    select case when user_a = a then user_b else user_a end id, 1 side from friendships where a in (user_a, user_b)
    union all
    select case when user_a = b then user_b else user_a end, 2 from friendships where b in (user_a, user_b)
  )
  select count(*)::int from (select id from f group by id having count(distinct side) = 2) m;
$$;

/** Short name block used in lists. */
create function private.person(uid uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('user_id', p.user_id, 'first_name', p.first_name, 'username', p.username,
    'photo', (select thumb_path from user_photos where user_id = p.user_id order by position limit 1),
    'verified', p.verified_at is not null)
  from user_profiles p where p.user_id = uid;
$$;

/** What `viewer` may know about `target`. Never includes birthday, address or coordinates. */
create function private.card(viewer uuid, target uuid) returns jsonb language sql stable security definer set search_path = public, private as $$
  select private.person(target) || jsonb_build_object(
    'age', extract(year from age(current_date, s.date_of_birth))::int,
    'city', c.name,
    'distance_km', case when pr.distance_visibility = 'everyone' or (pr.distance_visibility = 'friends' and private.are_friends(viewer, target))
                        then greatest(1, round(private.km_between(viewer, target)))::int end,
    'bio', p.bio,
    'photos', coalesce((select jsonb_agg(path order by position) from user_photos where user_id = target), '[]'),
    'interests', coalesce((select jsonb_agg(i.name order by i.name) from user_interests ui join interests i on i.id = ui.interest_id where ui.user_id = target), '[]')
                 || coalesce((select jsonb_agg(label::text) from user_custom_interests where user_id = target), '[]'),
    'shared_interests', coalesce((select jsonb_agg(i.name order by i.name) from user_interests a join user_interests b using (interest_id)
                 join interests i on i.id = a.interest_id where a.user_id = viewer and b.user_id = target), '[]'),
    'shared_activities', coalesce((select jsonb_agg(x) from (select unnest(a.activities) x from user_activities a where a.user_id = viewer
                 intersect select unnest(b.activities) from user_activities b where b.user_id = target) q), '[]'),
    'mutual_friends', private.mutual_friends(viewer, target),
    'relation', jsonb_build_object(
      'friend', private.are_friends(viewer, target),
      'request', (select case when sender_id = viewer then 'sent' else 'received' end from friend_requests
                  where status = 'pending' and least(sender_id, recipient_id) = least(viewer, target) and greatest(sender_id, recipient_id) = greatest(viewer, target)),
      'request_id', (select id from friend_requests where status = 'pending' and least(sender_id, recipient_id) = least(viewer, target) and greatest(sender_id, recipient_id) = greatest(viewer, target)),
      'following', (select status from user_follows where follower_id = viewer and followee_id = target))
  )
  from user_profiles p
  join user_private s on s.user_id = p.user_id
  join user_preferences pr on pr.user_id = p.user_id
  left join user_locations l on l.user_id = p.user_id
  left join cities c on c.id = l.city_id
  where p.user_id = target;
$$;

create function public.get_profile(p_user uuid) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); out jsonb;
begin
  if not private.can_view_profile(uid, p_user) then perform private.fail('not_found'); end if;
  select private.card(uid, p_user) || jsonb_build_object(
    'last_name', case when uid = p_user or private.are_friends(uid, p_user) then p.last_name end,
    'gender', p.gender, 'pronouns', p.pronouns, 'occupation', p.occupation, 'education', p.education, 'hometown', p.hometown,
    'relationship_status', case when p.show_relationship then p.relationship_status end,
    'languages', coalesce((select jsonb_agg(code order by code) from user_languages where user_id = p_user), '[]'),
    'activities', coalesce((select to_jsonb(activities) from user_activities where user_id = p_user), '[]'),
    'followers', (select count(*) from user_follows where followee_id = p_user and status = 'active'),
    'friends', (select count(*) from friendships where p_user in (user_a, user_b)))
  into out from user_profiles p where p.user_id = p_user;
  return out;
end $$;

/** Rule-based recommendations. Filters override the saved preferences; `exclude` holds ids already on screen. */
create function public.discover(p_filters jsonb default '{}', p_limit int default 10, p_exclude uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  me user_preferences;
  w jsonb := coalesce((select value from app_settings where key = 'recommender_weights'), '{}');
  section text := coalesce(p_filters ->> 'section', 'recommended');
  v_min int; v_max int; v_km int; v_gender text; v_hours int;
  v_interests uuid[]; v_activities text[]; v_languages text[]; v_days text[];
  out jsonb;
begin
  select * into me from user_preferences where user_id = uid;
  v_min := coalesce((p_filters ->> 'age_min')::int, me.age_min);
  v_max := coalesce((p_filters ->> 'age_max')::int, me.age_max);
  v_km := coalesce((p_filters ->> 'max_distance_km')::int, me.max_distance_km);
  v_gender := coalesce(p_filters ->> 'gender', me.show_me);
  v_hours := (p_filters ->> 'active_within_hours')::int;
  select array_agg(x::uuid) into v_interests from jsonb_array_elements_text(coalesce(p_filters -> 'interest_ids', '[]')) x;
  select array_agg(x) into v_activities from jsonb_array_elements_text(coalesce(p_filters -> 'activities', '[]')) x;
  select array_agg(x) into v_languages from jsonb_array_elements_text(coalesce(p_filters -> 'languages', '[]')) x;
  select array_agg(x) into v_days from jsonb_array_elements_text(coalesce(p_filters -> 'days', '[]')) x;

  with base as (
    select p.user_id id, p.created_at, p.last_active_at, p.gender,
      extract(year from age(current_date, s.date_of_birth))::int age,
      coalesce(private.km_between(uid, p.user_id), 100000) km,
      (select count(*) from user_interests a join user_interests b using (interest_id) where a.user_id = uid and b.user_id = p.user_id)::int shared,
      (select count(*) from (select unnest(a.activities) from user_activities a where a.user_id = uid
        intersect select unnest(b.activities) from user_activities b where b.user_id = p.user_id) q)::int acts,
      private.mutual_friends(uid, p.user_id) mutual,
      (select count(*) from user_interests i where i.user_id = p.user_id and i.interest_id = any (me.preferred_interest_ids))::int preferred,
      (case when p.bio is not null then 0.4 else 0 end + case when p.occupation is not null then 0.3 else 0 end
        + case when (select count(*) from user_photos where user_id = p.user_id) > 2 then 0.3 else 0 end) complete,
      exists (select 1 from community_members a join community_members b using (community_id) where a.user_id = uid and b.user_id = p.user_id)
        or private.share_tribe(uid, p.user_id) community
    from user_profiles p
    join user_private s on s.user_id = p.user_id
    join user_preferences pr on pr.user_id = p.user_id
    left join user_locations l on l.user_id = p.user_id
    where p.user_id <> uid and p.status = 'active' and p.onboarding_completed_at is not null and pr.discoverable
      and not (p.user_id = any (coalesce(p_exclude, '{}')))
      and private.can_view_profile(uid, p.user_id)
      and not private.are_friends(uid, p.user_id)
      and not exists (select 1 from friend_requests r where r.status = 'pending'
        and least(r.sender_id, r.recipient_id) = least(uid, p.user_id) and greatest(r.sender_id, r.recipient_id) = greatest(uid, p.user_id))
      -- Skips come back after 30 days; saved and "not interested" don't.
      and not exists (select 1 from recommendation_interactions x where x.user_id = uid and x.target_id = p.user_id
        and (x.action in ('saved', 'not_interested') or (x.action = 'skipped' and x.created_at > now() - interval '30 days')))
      and (p_filters ->> 'country_code' is null or l.country_code = p_filters ->> 'country_code')
      and (p_filters ->> 'city_id' is null or l.city_id = (p_filters ->> 'city_id')::uuid)
      and (not coalesce((p_filters ->> 'verified_only')::boolean, false) or p.verified_at is not null)
      and (v_hours is null or p.last_active_at > now() - make_interval(hours => v_hours))
      and (v_interests is null or exists (select 1 from user_interests i where i.user_id = p.user_id and i.interest_id = any (v_interests)))
      and (v_activities is null or exists (select 1 from user_activities a where a.user_id = p.user_id and a.activities && v_activities))
      and (v_languages is null or exists (select 1 from user_languages ul where ul.user_id = p.user_id and ul.code = any (v_languages)))
      and (v_days is null or exists (select 1 from user_activities a where a.user_id = p.user_id and a.availability ?| v_days))
  ), scored as (
    select b.*,
      coalesce((w ->> 'interests')::numeric, 30) * least(1, b.shared / 5.0)
      + coalesce((w ->> 'proximity')::numeric, 20) * greatest(0, 1 - b.km / greatest(v_km, 1))
      + coalesce((w ->> 'mutual_friends')::numeric, 20) * least(1, b.mutual / 5.0)
      + coalesce((w ->> 'activities')::numeric, 10) * least(1, b.acts / 3.0)
      + coalesce((w ->> 'completeness')::numeric, 5) * b.complete
      + coalesce((w ->> 'preferences')::numeric, 15) * (case when b.preferred > 0 then 1 else 0.5 end)
      + coalesce((w ->> 'recency')::numeric, 5) * (case when b.last_active_at > now() - interval '7 days' then 1 else 0 end) score
    from base b
    where b.age between v_min and v_max and b.km <= v_km
      and (v_gender = 'everyone' or b.gender = v_gender)
      and (section <> 'interests' or b.shared > 0)
      and (section <> 'mutual' or b.mutual > 0)
      and (section <> 'new' or b.created_at > now() - interval '14 days')
      and (section <> 'active' or b.last_active_at > now() - interval '24 hours')
      and (section <> 'community' or b.community)
  ), page as (
    select id, score from scored
    order by case when section = 'nearby' then km end asc nulls last,
             case when section = 'interests' then shared when section = 'mutual' then mutual end desc nulls last,
             case when section = 'new' then created_at when section = 'active' then last_active_at end desc nulls last,
             score desc, id
    limit least(greatest(p_limit, 1), 20)
  )
  select coalesce(jsonb_agg(private.card(uid, id) || jsonb_build_object('score', round(score::numeric, 1)) order by n), '[]') into out
  from (select page.*, row_number() over () n from page) x;
  return out;
end $$;

create function public.record_interaction(p_target uuid, p_action text, p_reason text default null) returns void
language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if p_action not in ('shown', 'skipped', 'saved', 'not_interested') then perform private.fail('invalid', 'action'); end if;
  if not private.can_view_profile(uid, p_target) or p_target = uid then perform private.fail('not_found'); end if;
  insert into recommendation_interactions (user_id, target_id, action, reason) values (uid, p_target, p_action, left(p_reason, 200));
end $$;

/** Takes back the most recent skip and returns that card. */
create function public.undo_skip() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user(); target uuid;
begin
  delete from recommendation_interactions where id = (
    select id from recommendation_interactions where user_id = uid and action = 'skipped' order by created_at desc limit 1)
  returning target_id into target;
  if target is null or not private.can_view_profile(uid, target) then return null; end if;
  return private.card(uid, target);
end $$;

create function public.saved_people() returns jsonb language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  return coalesce((select jsonb_agg(private.person(target_id) order by at desc) from (
    select target_id, max(created_at) at from recommendation_interactions where user_id = uid and action = 'saved' group by target_id) x
    where private.can_view_profile(uid, target_id)), '[]');
end $$;

create function public.remove_saved(p_target uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  delete from recommendation_interactions where user_id = uid and target_id = p_target and action = 'saved';
end $$;

create function public.save_discovery_filters(p jsonb) returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  if jsonb_typeof(p) <> 'object' or pg_column_size(p) > 4000 then perform private.fail('invalid', 'filters'); end if;
  update user_preferences set discovery_filters = p where user_id = uid;
end $$;

create function public.touch_activity() returns void language plpgsql security definer set search_path = public, private as $$
declare uid uuid := private.require_user();
begin
  update user_profiles set last_active_at = now() where user_id = uid;
end $$;

grant execute on function
  public.get_profile(uuid), public.discover(jsonb, int, uuid[]), public.record_interaction(uuid, text, text), public.undo_skip(),
  public.saved_people(), public.remove_saved(uuid), public.save_discovery_filters(jsonb), public.touch_activity()
to authenticated;
