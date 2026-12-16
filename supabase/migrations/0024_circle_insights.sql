-- Participation numbers for the Circle Home charts. Counts only: no answer content, so "hidden until answered" holds.
create or replace function get_circle_insights(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_week jsonb; v_members jsonb; v_streak int := 0; r record; v_mine int; v_all int; v_slots int; v_notes int;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;

  select coalesce(jsonb_agg(x order by (x->>'day')::int), '[]') into v_week from (
    select jsonb_build_object('day', d.day_number,
             'count', (select count(*) from responses s where s.prompt_id = d.id),
             'mine', exists (select 1 from responses s where s.prompt_id = d.id and s.user_id = u)) as x
    from daily_prompts d where d.circle_id = p_circle and d.drops_at <= effective_now()
    order by d.day_number desc limit 7) w;

  -- Days answered in a row. Today's question does not break the streak while it is still unanswered.
  for r in select d.day_number, d.expires_at, exists (select 1 from responses s where s.prompt_id = d.id and s.user_id = u) as mine
           from daily_prompts d where d.circle_id = p_circle and d.drops_at <= effective_now() order by d.day_number desc loop
    if r.mine then v_streak := v_streak + 1;
    elsif v_streak > 0 or effective_now() > r.expires_at then exit;
    end if;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', m.first_name, 'is_me', m.is_me,
           'count', (select count(*) from responses s join daily_prompts d on d.id = s.prompt_id where d.circle_id = p_circle and s.user_id = m.user_id))
           order by m.user_id), '[]') into v_members
  from circle_member_public m where m.circle_id = p_circle and m.status in ('active','paused');

  select count(*) filter (where s.user_id = u), count(*) into v_mine, v_all
  from responses s join daily_prompts d on d.id = s.prompt_id where d.circle_id = p_circle;
  select count(*) * greatest(1, (select count(*) from circle_members where circle_id = p_circle and status in ('active','paused')))
  into v_slots from daily_prompts where circle_id = p_circle and drops_at <= effective_now();
  select count(*) into v_notes from appreciation_notes n join responses s on s.id = n.response_id
  where s.circle_id = p_circle and n.to_user = u;

  return jsonb_build_object('week', v_week, 'members', v_members, 'streak', v_streak, 'mine', v_mine, 'notes', v_notes,
    'rate', case when v_slots > 0 then least(100, round(v_all * 100.0 / v_slots)) else 0 end);
end $$;
revoke all on function get_circle_insights(uuid) from public, anon;
grant execute on function get_circle_insights(uuid) to authenticated;
