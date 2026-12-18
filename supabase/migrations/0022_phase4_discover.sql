create or replace function public.discover(p_filters jsonb default '{}', p_limit int default 10, p_exclude uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare
  uid uuid := private.require_user();
  me user_preferences;
  w jsonb := coalesce((select value from app_settings where key = 'recommender_weights'), '{}');
  section text := coalesce(p_filters ->> 'section', 'recommended');
  v_min int; v_max int; v_km int; v_gender text; v_hours int;
  v_hobby text := lower(nullif(trim(p_filters ->> 'hobby'), ''));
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
      and not exists (select 1 from recommendation_interactions x where x.user_id = uid and x.target_id = p.user_id
        and (x.action in ('saved', 'not_interested') or (x.action = 'skipped' and x.created_at > now() - interval '30 days')))
      and (p_filters ->> 'country_code' is null or l.country_code = p_filters ->> 'country_code')
      and (p_filters ->> 'city_id' is null or l.city_id = (p_filters ->> 'city_id')::uuid)
      and (not coalesce((p_filters ->> 'verified_only')::boolean, false) or p.verified_at is not null)
      and (v_hours is null or p.last_active_at > now() - make_interval(hours => v_hours))
      and (v_interests is null or exists (select 1 from user_interests i where i.user_id = p.user_id and i.interest_id = any (v_interests)))
      and (v_hobby is null
        or exists (select 1 from user_custom_interests ci where ci.user_id = p.user_id and strpos(lower(ci.label::text), v_hobby) > 0)
        or exists (select 1 from user_interests ui join interests i on i.id = ui.interest_id where ui.user_id = p.user_id and strpos(lower(i.name), v_hobby) > 0))
      and (v_activities is null or exists (select 1 from user_activities a where a.user_id = p.user_id and a.activities && v_activities))
      and (v_languages is null or exists (select 1 from user_languages ul where ul.user_id = p.user_id and ul.code = any (v_languages)))
      and (v_days is null or exists (select 1 from user_activities a where a.user_id = p.user_id and a.availability ?| v_days))
  ), scored as (
    select b.*,
      (coalesce((w ->> 'interests')::numeric, 30) * least(1, b.shared / 5.0)
      + coalesce((w ->> 'proximity')::numeric, 20) * greatest(0, 1 - b.km / greatest(v_km, 1))
      + coalesce((w ->> 'mutual_friends')::numeric, 15) * least(1, b.mutual / 5.0)
      + coalesce((w ->> 'activities')::numeric, 10) * least(1, b.acts / 3.0)
      + coalesce((w ->> 'completeness')::numeric, 5) * b.complete
      + coalesce((w ->> 'preferences')::numeric, 15) * (case when coalesce(array_length(me.preferred_interest_ids, 1), 0) = 0 or b.preferred > 0 then 1 else 0.5 end)
      + coalesce((w ->> 'recency')::numeric, 5) * (case when b.last_active_at > now() - interval '7 days' then 1 else 0 end)) score
    from base b
    where b.age between v_min and v_max and b.km <= v_km
      and (v_gender = 'everyone' or b.gender = v_gender)
      and (section <> 'interests' or b.shared > 0)
      and (section <> 'mutual' or b.mutual > 0)
      and (section <> 'new' or b.created_at > now() - interval '14 days')
      and (section <> 'active' or b.last_active_at > now() - interval '24 hours')
      and (section <> 'community' or b.community)
  ), page as (
    select id, score, shared, acts, mutual, km, complete, row_number() over (
      order by case when section = 'nearby' then km end asc nulls last,
               case when section = 'interests' then shared when section = 'mutual' then mutual end desc nulls last,
               case when section = 'new' then created_at when section = 'active' then last_active_at end desc nulls last,
               score desc, id
    ) n
    from scored
    order by n
    limit least(greatest(p_limit, 1), 20)
  ), cached as (
    insert into user_recommendations (user_id, candidate_id, score, reasons, computed_at)
    select uid, id, round(score::numeric, 2),
      jsonb_build_object('shared_interests', shared, 'shared_activities', acts, 'mutual_friends', mutual, 'distance_km', round(km::numeric, 1)),
      now()
    from page
    on conflict (user_id, candidate_id) do update
      set score = excluded.score, reasons = excluded.reasons, computed_at = excluded.computed_at
  )
  select coalesce(jsonb_agg(private.card(uid, id) || jsonb_build_object('score', round(score::numeric, 1)) order by n), '[]') into out
  from page;
  return out;
end $$;
