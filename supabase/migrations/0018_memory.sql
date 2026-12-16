-- 0018: Memory Book (consent based), graduation to a permanent circle, monthly Ritual Pack. Idempotent.
create table if not exists memory_consents (
  circle_id uuid references circles on delete cascade, user_id uuid references profiles on delete cascade,
  include_answers boolean not null default false, primary key (circle_id, user_id)
);
-- memory_items exists since 0002 (kind, ref_id, caption); add what jokes and photos need. Access is via RPC only.
alter table memory_items add column if not exists user_id uuid references profiles on delete cascade;
alter table memory_items add column if not exists media_path text;
drop policy if exists memory_items_select on memory_items;
create table if not exists ritual_packs (
  circle_id uuid references circles on delete cascade, month date not null, ideas jsonb not null, primary key (circle_id, month)
);
alter table memory_consents enable row level security;
alter table memory_items enable row level security;
alter table ritual_packs enable row level security;
revoke all on memory_consents, memory_items, ritual_packs from anon, authenticated;

-- Memory photos live in the private `responses` bucket and follow the same circle and block rules.
create or replace function media_readable(obj_name text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from responses r where r.media_path = obj_name
      and (r.user_id = auth.uid() or (is_active_member(r.circle_id) and has_answered(r.prompt_id) and r.moderation = 'approved'
           and not is_blocked_between(auth.uid(), r.user_id))))
  or exists (
    select 1 from circle_messages m where m.media_path = obj_name and m.deleted_at is null
      and (m.user_id = auth.uid() or (is_active_member(m.circle_id) and m.moderation = 'approved' and not is_blocked_between(auth.uid(), m.user_id))))
  or exists (
    select 1 from memory_items i where i.media_path = obj_name
      and (i.user_id = auth.uid() or (is_active_member(i.circle_id) and not is_blocked_between(auth.uid(), i.user_id))));
$$;

create or replace function set_memory_consent(p_circle uuid, p_include boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user();
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  insert into memory_consents (circle_id, user_id, include_answers) values (p_circle, u, p_include)
    on conflict (circle_id, user_id) do update set include_answers = excluded.include_answers;
end $$;

create or replace function add_memory_item(p_circle uuid, p_kind text, p_body text default null, p_media_path text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); v_body text := nullif(trim(coalesce(p_body, '')), ''); v_id uuid; s record;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  if p_kind = 'joke' and v_body is null then raise exception 'invalid_text'; end if;
  if p_kind = 'photo' and (p_media_path is null or p_media_path not like p_circle::text || '/' || u::text || '/%') then raise exception 'invalid_media'; end if;
  select * into s from moderation_screen(v_body, circle_day(p_circle));
  if s.severity >= 2 then raise exception 'content_not_allowed'; end if;
  insert into memory_items (circle_id, user_id, kind, caption, media_path) values (p_circle, u, p_kind, left(v_body, 200), p_media_path) returning id into v_id;
  return v_id;
end $$;

create or replace function remove_memory_item(p_id uuid) returns void language sql security definer set search_path = public, pg_temp as $$
  delete from memory_items where id = p_id and user_id = auth.uid();
$$;

-- "Best of": answers someone appreciated, only from authors who opted in.
create or replace function get_memory_book(p_circle uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); ci circles%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle;
  return jsonb_build_object(
    'name', ci.name, 'day', circle_day(p_circle), 'status', ci.status,
    'my_consent', coalesce((select include_answers from memory_consents where circle_id = p_circle and user_id = u), false),
    'answers', coalesce((select jsonb_agg(x.j order by x.day_number) from (
        select d.day_number, jsonb_build_object('id', r.id, 'day', d.day_number, 'prompt', d.text, 'name', p.first_name, 'body', r.body) as j
        from responses r join daily_prompts d on d.id = r.prompt_id join profiles p on p.id = r.user_id
        join memory_consents mc on mc.circle_id = r.circle_id and mc.user_id = r.user_id and mc.include_answers
        where r.circle_id = p_circle and r.moderation = 'approved' and r.body is not null and not is_blocked_between(u, r.user_id)
          and exists (select 1 from appreciation_notes a where a.response_id = r.id)
        order by d.day_number desc limit 40) x), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'body', i.caption, 'media_path', i.media_path,
        'name', p.first_name, 'mine', i.user_id = u) order by i.created_at)
        from memory_items i join profiles p on p.id = i.user_id where i.circle_id = p_circle and not is_blocked_between(u, i.user_id)), '[]'::jsonb),
    'meetups', coalesce((select jsonb_agg(jsonb_build_object('week', m.week_no, 'theme', m.theme, 'cafe', f.name) order by m.week_no)
        from meetups m left join cafes f on f.id = m.cafe_id where m.circle_id = p_circle and m.status = 'completed'), '[]'::jsonb));
end $$;

-- ---- graduation and rituals ------------------------------------------------------------------------------------------------
create or replace function build_ritual_pack(p_circle uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare bank text[] := array['Cook one dish together, each bringing an ingredient.','Take a morning walk somewhere none of you have been.',
  'Swap a book, film or song and talk about it next time.','Hold a monthly call where everyone shares one win and one worry.',
  'Volunteer together for an afternoon.','Revisit your first prompt and answer it again.','Plan a picnic where phones stay away.',
  'Teach each other one small skill.','Write a note to the Circle to open in a year.'];
  v_month date := date_trunc('month', effective_now())::date; v_start int;
begin
  v_start := extract(month from v_month)::int;
  insert into ritual_packs (circle_id, month, ideas)
  values (p_circle, v_month, to_jsonb(array[bank[1 + (v_start * 3) % 9], bank[1 + (v_start * 3 + 1) % 9], bank[1 + (v_start * 3 + 2) % 9]]))
  on conflict (circle_id, month) do nothing;
end $$;

create or replace function get_graduation(p_circle uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); ci circles%rowtype;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle;
  return jsonb_build_object(
    'eligible', exists (select 1 from seasons where circle_id = p_circle and status = 'completed'),
    'permanent', ci.status = 'permanent', 'graduated_at', ci.graduated_at, 'needed', 4,
    'yes', (select count(*) from jsonb_each(ci.permanent_votes) v join circle_members m on m.circle_id = p_circle and m.user_id::text = v.key
            and m.status in ('active','paused') where v.value = 'true'::jsonb),
    'my_vote', ci.permanent_votes -> u::text,
    'ritual', (select ideas from ritual_packs where circle_id = p_circle order by month desc limit 1));
end $$;

create or replace function vote_permanent(p_circle uuid, p_yes boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := require_user(); ci circles%rowtype; r record;
begin
  if not is_active_member(p_circle) then raise exception 'not_a_member'; end if;
  select * into ci from circles where id = p_circle for update;
  if not exists (select 1 from seasons where circle_id = p_circle and status = 'completed') then raise exception 'too_early'; end if;
  if ci.status = 'permanent' then return; end if;
  update circles set permanent_votes = coalesce(permanent_votes, '{}') || jsonb_build_object(u::text, p_yes) where id = p_circle returning * into ci;
  if (select count(*) from jsonb_each(ci.permanent_votes) v join circle_members m on m.circle_id = p_circle and m.user_id::text = v.key
      and m.status in ('active','paused') where v.value = 'true'::jsonb) >= 4 then
    update circles set status = 'permanent', graduated_at = effective_now() where id = p_circle;
    perform build_ritual_pack(p_circle);
    perform system_message(p_circle, 'You graduated. This is now a permanent Circle.');
    for r in select user_id from circle_members where circle_id = p_circle and status in ('active','paused') loop
      perform notify_user(r.user_id, 'graduation', 'circle', 'Your Circle is permanent', 'Your Memory Book and first Ritual Pack are ready.',
        jsonb_build_object('circle_id', p_circle), 'graduation:' || p_circle);
    end loop;
  end if;
end $$;

create or replace function monthly_ritual_packs() returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare c record;
begin
  for c in select id from circles where status = 'permanent' loop perform build_ritual_pack(c.id); end loop;
end $$;

revoke all on function build_ritual_pack(uuid), monthly_ritual_packs() from public, anon, authenticated;
revoke all on function set_memory_consent(uuid, boolean), add_memory_item(uuid, text, text, text), remove_memory_item(uuid),
  get_memory_book(uuid), get_graduation(uuid), vote_permanent(uuid, boolean) from public, anon;
grant execute on function set_memory_consent(uuid, boolean), add_memory_item(uuid, text, text, text), remove_memory_item(uuid),
  get_memory_book(uuid), get_graduation(uuid), vote_permanent(uuid, boolean) to authenticated;
select cron.schedule('cs-rituals', '10 6 * * *', 'select public.monthly_ritual_packs()');
