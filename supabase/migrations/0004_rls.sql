-- 0004: Row Level Security on EVERY table (Section 11.2). Default deny; policies are explicit.

alter table app_config enable row level security;
alter table cities enable row level security;
alter table interests_catalog enable row level security;
alter table profiles enable row level security;
alter table verifications enable row level security;
alter table match_pool enable row level security;
alter table circles enable row level security;
alter table circle_members enable row level security;
alter table prompts_bank enable row level security;
alter table daily_prompts enable row level security;
alter table responses enable row level security;
alter table appreciation_notes enable row level security;
alter table circle_messages enable row level security;
alter table video_sessions enable row level security;
alter table seasons enable row level security;
alter table cafes enable row level security;
alter table meetups enable row level security;
alter table meetup_rsvps enable row level security;
alter table trusted_contacts enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table moderation_events enable row level security;
alter table feedback enable row level security;
alter table circle_health enable row level security;
alter table subscriptions enable row level security;
alter table season_passes enable row level security;
alter table device_tokens enable row level security;
alter table notifications enable row level security;
alter table ai_jobs enable row level security;
alter table memory_items enable row level security;
alter table matching_runs enable row level security;
alter table pricing enable row level security;

-- Clean slate so the migration is re-runnable.
do $$ declare r record; begin
  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- Reference data
create policy app_config_read on app_config for select to authenticated using (key not like 'secret\_%');
create policy cities_read on cities for select to authenticated using (true);
create policy interests_read on interests_catalog for select to authenticated using (true);
create policy cafes_read on cafes for select to authenticated using (active);
create policy pricing_read on pricing for select to authenticated using (true);

-- profiles: own full row; staff read all. Circle-mates only via circle_member_public.
create policy profiles_select_own on profiles for select to authenticated using (id = auth.uid() or is_staff());
create policy profiles_update_own on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- match_pool / circles / members
create policy match_pool_own on match_pool for select to authenticated using (user_id = auth.uid() or is_staff());
create policy circles_select on circles for select to authenticated using (is_circle_member(id) or is_staff());
create policy circle_members_select on circle_members for select to authenticated
  using (user_id = auth.uid() or is_circle_member(circle_id) or is_staff());

-- prompts: members only, and only once dropped (no peeking at tomorrow's question)
create policy daily_prompts_select on daily_prompts for select to authenticated
  using ((is_active_member(circle_id) and drops_at <= effective_now()) or is_staff());

-- THE core rule: hidden until you answer. Own rows always; others' only if you are an active member, you answered
-- that prompt, the content is approved, and there is no block between you.
create policy responses_select on responses for select to authenticated using (
  user_id = auth.uid()
  or ( is_active_member(circle_id) and has_answered(prompt_id) and moderation = 'approved'
       and not exists (select 1 from blocks b where (b.blocker = auth.uid() and b.blocked = user_id) or (b.blocker = user_id and b.blocked = auth.uid())) )
);
-- NOTE: no INSERT/UPDATE/DELETE policy on responses. Writes go through submit_response() (late flag, moderation,
-- contact-info blocking). Granting a raw insert policy would let clients self-approve content.

create policy appreciation_select on appreciation_notes for select to authenticated using (to_user = auth.uid() or from_user = auth.uid());

create policy circle_messages_select on circle_messages for select to authenticated using (
  is_active_member(circle_id)
  and (user_id = auth.uid() or (moderation = 'approved' and not is_blocked_between(auth.uid(), user_id)) or user_id is null)
);

create policy video_sessions_select on video_sessions for select to authenticated using (is_active_member(circle_id));
create policy seasons_select on seasons for select to authenticated using (is_active_member(circle_id) or is_staff());
create policy meetups_select on meetups for select to authenticated using (is_active_member(circle_id) or is_staff());
create policy meetup_rsvps_own on meetup_rsvps for select to authenticated using (user_id = auth.uid());
create policy memory_items_select on memory_items for select to authenticated using (is_active_member(circle_id));

create policy trusted_contacts_all on trusted_contacts for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy blocks_select on blocks for select to authenticated using (blocker = auth.uid());
create policy blocks_delete on blocks for delete to authenticated using (blocker = auth.uid());
create policy feedback_own_insert on feedback for insert to authenticated with check (user_id = auth.uid());
create policy feedback_own_select on feedback for select to authenticated using (user_id = auth.uid());
create policy subscriptions_own on subscriptions for select to authenticated using (user_id = auth.uid());
create policy season_passes_own on season_passes for select to authenticated using (user_id = auth.uid());
create policy device_tokens_all on device_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_own on notifications for select to authenticated using (user_id = auth.uid());

-- No client policies at all (deny): verifications, reports, moderation_events, ai_jobs, circle_health,
-- prompts_bank, matching_runs. Staff reach them only through admin_* RPCs.

-- Circle-mate directory: first name, avatar, interests; real photo only after the reveal day. SECURITY DEFINER view
-- (owner bypasses RLS) with the visibility rule baked into the WHERE clause.
create or replace view circle_member_public with (security_invoker = false) as
select
  cm.circle_id,
  p.id as user_id,
  p.first_name,
  p.avatar_key,
  p.interests,
  cm.shared_interests,
  cm.why_fit,
  cm.status,
  cm.joined_at,
  (p.id = auth.uid()) as is_me,
  case when photo_visible_to_me(p.id) then p.photo_path else null end as photo_path,
  (p.photo_path is not null) as has_photo
from circle_members cm
join profiles p on p.id = cm.user_id
where cm.status in ('invited','active','paused')
  and exists (select 1 from circle_members me where me.circle_id = cm.circle_id and me.user_id = auth.uid() and me.status in ('invited','active','paused'))
  and (p.id = auth.uid() or not is_blocked_between(auth.uid(), p.id));

-- ---- Realtime (RLS applies per subscriber) --------------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table circle_messages; exception when others then null; end;
  begin alter publication supabase_realtime add table responses; exception when others then null; end;
  begin alter publication supabase_realtime add table notifications; exception when others then null; end;
  begin alter publication supabase_realtime add table daily_prompts; exception when others then null; end;
  begin alter publication supabase_realtime add table circle_members; exception when others then null; end;
  begin alter publication supabase_realtime add table appreciation_notes; exception when others then null; end;
end $$;

-- ---- Privileges ---------------------------------------------------------------------------------------------------
-- anon gets nothing. authenticated is constrained by RLS above.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon, public;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, public;
grant select on circle_member_public to authenticated;

-- Clients may only INSERT/UPDATE/DELETE where a policy exists; tighten the grants to match intent.
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant update on profiles to authenticated;
grant insert on feedback to authenticated;
grant delete on blocks to authenticated;
grant insert, update, delete on trusted_contacts to authenticated;
grant insert, update, delete on device_tokens to authenticated;
grant execute on function effective_now(), reveal_day(text), config_int(text,int), is_staff(), is_admin(), is_circle_member(uuid),
  is_active_member(uuid), has_answered(uuid), is_blocked_between(uuid,uuid), circle_day(uuid), photo_visible_to_me(uuid),
  media_readable(text) to authenticated;
