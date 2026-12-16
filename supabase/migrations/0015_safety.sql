-- 0015: safety & moderation — membership-checked reporting, auto-queue for held content, admin queue with strike system.

create or replace function report_content(p_target_user uuid, p_target_type text, p_target_id uuid, p_reason text, p_details text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_id uuid; v_circle uuid;
begin
  if p_reason is null or char_length(p_reason) < 2 or char_length(p_reason) > 60 then raise exception 'invalid_reason'; end if;
  if p_target_type not in ('user','response','message') then raise exception 'invalid_target'; end if;
  if p_target_user = u then raise exception 'invalid_target'; end if;
  if p_target_type = 'response' then select circle_id into v_circle from responses where id = p_target_id and user_id = p_target_user;
  elsif p_target_type = 'message' then select circle_id into v_circle from circle_messages where id = p_target_id and user_id = p_target_user;
  end if;
  if p_target_type <> 'user' and (v_circle is null or not is_circle_member(v_circle)) then raise exception 'invalid_target'; end if;
  if p_target_type = 'user' and not exists (select 1 from circle_members a join circle_members b on b.circle_id = a.circle_id
      where a.user_id = u and b.user_id = p_target_user) then raise exception 'invalid_target'; end if;

  select id into v_id from reports where reporter = u and target_id = p_target_id and status = 'open' limit 1;
  if found then return v_id; end if;
  insert into reports (reporter, target_user, target_type, target_id, reason, details)
  values (u, p_target_user, p_target_type, p_target_id, p_reason, left(p_details, 1000)) returning id into v_id;
  if p_target_type = 'response' then update responses set moderation = 'flagged' where id = p_target_id and moderation = 'approved'; end if;
  if p_target_type = 'message' then update circle_messages set moderation = 'flagged' where id = p_target_id and moderation = 'approved'; end if;
  return v_id;
end $$;

-- Content held by automated screening lands in the same queue as user reports.
create or replace function queue_held_content() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.action in ('hold','escalate') then
    insert into reports (reporter, target_user, target_type, target_id, reason, details)
    values (null, new.user_id, new.content_type, new.content_id,
            case when new.action = 'escalate' then 'auto_escalation' else 'auto_moderation' end, new.categories::text);
  end if;
  return new;
end $$;
drop trigger if exists moderation_events_queue on moderation_events;
create trigger moderation_events_queue after insert on moderation_events for each row execute function queue_held_content();

create or replace function admin_list_reports(p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(x.j order by x.priority desc, x.created_at) from (
    select r.created_at, (r.reason = 'auto_escalation')::int as priority, jsonb_build_object(
      'id', r.id, 'target_type', r.target_type, 'target_id', r.target_id, 'target_user', r.target_user,
      'target_name', p.first_name, 'target_status', p.status, 'strikes', p.strikes,
      'reporter_name', rp.first_name, 'reason', r.reason, 'details', r.details, 'status', r.status, 'resolution', r.resolution,
      'created_at', r.created_at,
      'content', case r.target_type
        when 'response' then (select coalesce(body, '[' || kind || ']') from responses where id = r.target_id)
        when 'message' then (select coalesce(body, '[' || kind || ']') from circle_messages where id = r.target_id) end) as j
    from reports r left join profiles p on p.id = r.target_user left join profiles rp on rp.id = r.reporter
    where r.status::text = p_status) x), '[]'::jsonb);
end $$;

create or replace function apply_user_sanction(p_user uuid, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_action = 'warn' then
    update profiles set strikes = coalesce(strikes, 0) + 1 where id = p_user;
    perform notify_user(p_user, 'safety', 'circle', 'A note from our safety team',
      'Something you shared broke our community guidelines. Please keep your Circle kind.', '{}');
  elsif p_action = 'suspend' then
    update profiles set strikes = coalesce(strikes, 0) + 1, status = 'suspended', suspended_until = effective_now() + interval '7 days' where id = p_user;
  elsif p_action = 'ban' then
    update profiles set status = 'banned', suspended_until = null where id = p_user;
    update circle_members set status = 'removed' where user_id = p_user and status in ('invited','active','paused');
    delete from match_pool where user_id = p_user;
  elsif p_action = 'restore' then
    update profiles set status = 'active', suspended_until = null where id = p_user;
  else
    raise exception 'invalid_action';
  end if;
end $$;
revoke all on function apply_user_sanction(uuid, text) from public, anon, authenticated;

create or replace function admin_resolve_report(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r reports%rowtype;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  if p_action not in ('dismiss','remove','warn','suspend','ban') then raise exception 'invalid_action'; end if;
  select * into r from reports where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.status <> 'open' then raise exception 'already_resolved'; end if;
  update reports set status = (case when p_action = 'dismiss' then 'dismissed' else 'actioned' end)::report_status,
    resolution = p_action, handled_by = auth.uid() where id = p_id;
  if p_action = 'dismiss' then
    if not exists (select 1 from reports where target_id = r.target_id and id <> p_id and status = 'open') then
      update responses set moderation = 'approved' where id = r.target_id and moderation = 'flagged';
      update circle_messages set moderation = 'approved' where id = r.target_id and moderation = 'flagged';
    end if;
    return;
  end if;
  update responses set moderation = 'removed' where id = r.target_id;
  update circle_messages set moderation = 'removed' where id = r.target_id;
  if p_action <> 'remove' then perform apply_user_sanction(r.target_user, p_action); end if;
end $$;

create or replace function admin_set_user_status(p_user uuid, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  if p_user = auth.uid() then raise exception 'invalid_target'; end if;
  perform apply_user_sanction(p_user, p_action);
end $$;

create or replace function lift_suspensions() returns int language sql security definer set search_path = public, pg_temp as $$
  with x as (update profiles set status = 'active', suspended_until = null
             where status = 'suspended' and suspended_until <= effective_now() returning 1)
  select count(*)::int from x;
$$;
revoke all on function lift_suspensions() from public, anon, authenticated;
select cron.schedule('cs-safety', '*/5 * * * *', 'select public.lift_suspensions()');

-- Restricted accounts cannot send appreciation notes either (responses and messages are checked in their RPCs).
create or replace function block_restricted_note() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select status from profiles where id = new.from_user) in ('banned','suspended','deleted') then raise exception 'account_restricted'; end if;
  return new;
end $$;
drop trigger if exists appreciation_restricted on appreciation_notes;
create trigger appreciation_restricted before insert on appreciation_notes for each row execute function block_restricted_note();

create or replace function get_my_blocks() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', b.blocked, 'first_name', p.first_name, 'avatar_key', p.avatar_key) order by b.created_at desc), '[]'::jsonb)
  from blocks b join profiles p on p.id = b.blocked where b.blocker = auth.uid();
$$;

create or replace function get_my_reports() returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
  from reports r where r.reporter = auth.uid();
$$;

create or replace function limit_trusted_contacts() returns trigger language plpgsql as $$
begin
  if char_length(trim(coalesce(new.name, ''))) not between 1 and 60 or coalesce(new.phone, '') !~ '^\+[0-9]{7,15}$' then raise exception 'invalid_contact'; end if;
  if tg_op = 'INSERT' and (select count(*) from trusted_contacts where user_id = new.user_id) >= 3 then raise exception 'contact_limit'; end if;
  return new;
end $$;
drop trigger if exists trusted_contacts_limit on trusted_contacts;
create trigger trusted_contacts_limit before insert or update on trusted_contacts for each row execute function limit_trusted_contacts();

revoke all on function admin_list_reports(text), admin_resolve_report(uuid, text), admin_set_user_status(uuid, text), get_my_blocks(), get_my_reports() from public, anon;
grant execute on function admin_list_reports(text), admin_resolve_report(uuid, text), admin_set_user_status(uuid, text), get_my_blocks(), get_my_reports() to authenticated;
