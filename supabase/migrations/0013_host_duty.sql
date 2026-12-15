-- 0013: what the member hosts next (the first not-yet-dropped prompt whose host is the caller), plus a day list for history.
create or replace function get_my_host_duty(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); dp daily_prompts%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into dp from daily_prompts where circle_id = p_circle and host_id = u and drops_at > effective_now() order by day_number limit 1;
  if not found then return jsonb_build_object('duty', null); end if;
  return jsonb_build_object('duty', jsonb_build_object('day_number', dp.day_number, 'text', dp.text, 'source', dp.source, 'drops_at', dp.drops_at));
end $$;

create or replace function get_prompt_days(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('day_number', d.day_number, 'answered', exists (select 1 from responses r where r.prompt_id = d.id and r.user_id = auth.uid()))
                   order by d.day_number desc) from daily_prompts d where d.circle_id = p_circle and d.drops_at <= effective_now()), '[]'::jsonb);
end $$;
grant execute on function get_my_host_duty(uuid), get_prompt_days(uuid) to authenticated;
