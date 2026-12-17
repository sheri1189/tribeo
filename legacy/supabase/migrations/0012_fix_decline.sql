-- 0012: declining must not try to return the circle home (the decliner is no longer a member → not_a_member rolled the decline back).
create or replace function respond_to_circle_invite(p_circle uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); cm circle_members%rowtype; ci circles%rowtype; v_active int; v_decl int;
begin
  select * into cm from circle_members where circle_id = p_circle and user_id = u for update;
  if not found then raise exception 'not_invited'; end if;
  select * into ci from circles where id = p_circle for update;
  if cm.status <> 'invited' then raise exception 'already_responded'; end if;
  if ci.invite_deadline is not null and effective_now() > ci.invite_deadline and ci.status in ('forming','accepting') then
    raise exception 'invite_expired';
  end if;

  if p_accept then
    update circle_members set status = 'active', accepted_at = effective_now(), joined_at = effective_now(), last_active_at = effective_now()
      where circle_id = p_circle and user_id = u;
    delete from match_pool where user_id = u;
    select count(*) into v_active from circle_members where circle_id = p_circle and status = 'active';
    if ci.status in ('forming','accepting') and v_active >= 5 then perform activate_circle(p_circle);
    elsif ci.status in ('online_phase') then
      -- late joiner / backfill: catch-up message
      perform system_message(p_circle, 'A new member joined your Circle.');
    end if;
  else
    select coalesce(declines, 0) into v_decl from match_pool where user_id = u;
    if coalesce(v_decl, (select count(*) from circle_members where user_id = u and declined_at is not null)) >= 2 then
      raise exception 'decline_limit';
    end if;
    update circle_members set status = 'left', declined_at = effective_now() where circle_id = p_circle and user_id = u;
    insert into match_pool (user_id, city_id, declines, priority)
      select u, p.city_id, coalesce(v_decl, 0) + 1, 1 from profiles p where p.id = u
      on conflict (user_id) do update set declines = match_pool.declines + 1, priority = match_pool.priority + 1;
    select count(*) into v_active from circle_members where circle_id = p_circle and status in ('active','invited');
    if v_active < 4 and ci.status in ('forming','accepting') then perform dissolve_circle(p_circle); end if;
  end if;
  if not p_accept then return jsonb_build_object('declined', true); end if;
  return get_circle_home(p_circle);
end $$;
