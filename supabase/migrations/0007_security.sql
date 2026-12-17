-- 0007: who can see what. Every table has RLS; clients get SELECT only where a policy allows it and never
-- INSERT/UPDATE/DELETE. All writes go through the functions in later migrations.

-- Helpers (security definer so policies don't recurse into the tables they protect).
create function private.is_blocked(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocked_users where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

create function private.are_friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where user_a = least(a, b) and user_b = greatest(a, b));
$$;

create function private.share_tribe(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from tribe_members x join tribe_members y using (tribe_id) where x.user_id = a and y.user_id = b);
$$;

/** May `viewer` see `owner`'s profile and public photos? Blocking and visibility settings apply. */
create function private.can_view_profile(viewer uuid, owner uuid) returns boolean language sql stable security definer set search_path = public as $$
  select viewer = owner or exists (
    select 1 from user_profiles p join user_preferences pr on pr.user_id = p.user_id
    where p.user_id = owner and p.status = 'active' and p.onboarding_completed_at is not null
      and not private.is_blocked(viewer, owner)
      and (pr.profile_visibility = 'everyone'
        or (pr.profile_visibility = 'friends' and private.are_friends(viewer, owner))
        or (pr.profile_visibility = 'tribes' and private.share_tribe(viewer, owner)))
  );
$$;

create function private.is_tribe_member(t uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from tribe_members where tribe_id = t and user_id = auth.uid());
$$;

create function private.is_conversation_member(c uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = c and user_id = auth.uid() and left_at is null);
$$;

create function private.has_role(roles text[]) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_roles where user_id = auth.uid() and role = any (roles));
$$;

grant usage on schema private to authenticated;
grant execute on function
  private.is_blocked(uuid, uuid), private.are_friends(uuid, uuid), private.share_tribe(uuid, uuid),
  private.can_view_profile(uuid, uuid), private.is_tribe_member(uuid), private.is_conversation_member(uuid), private.has_role(text[])
to authenticated;

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
    execute format('grant all on public.%I to service_role', t.tablename);
  end loop;
end $$;

-- Reference data: readable by signed-in users.
do $$
declare t text;
begin
  foreach t in array array['app_settings', 'countries', 'cities', 'interest_categories', 'interests', 'categories', 'tribe_roles'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy read_all on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;

-- Own rows only.
do $$
declare t text;
begin
  foreach t in array array[
    'user_profiles', 'user_private', 'user_locations', 'user_photos', 'user_verifications', 'user_preferences', 'user_interests',
    'user_custom_interests', 'user_activities', 'user_languages', 'consents', 'user_roles', 'social_accounts', 'imported_contacts',
    'social_import_logs', 'user_recommendations', 'recommendation_interactions', 'notifications', 'notification_preferences',
    'notification_settings', 'notification_devices', 'ai_settings', 'ai_conversation_settings', 'ai_autoreply_logs',
    'saved_activities', 'personal_plans', 'activity_reminders', 'support_tickets'
  ] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy own_rows on public.%I for select to authenticated using (user_id = auth.uid())', t);
  end loop;
end $$;

grant select on public.user_follows, public.friend_requests, public.friendships, public.blocked_users, public.invitations, public.safety_reports to authenticated;
create policy involved on public.user_follows for select to authenticated using (auth.uid() in (follower_id, followee_id));
create policy involved on public.friend_requests for select to authenticated using (auth.uid() in (sender_id, recipient_id));
create policy involved on public.friendships for select to authenticated using (auth.uid() in (user_a, user_b));
create policy mine on public.blocked_users for select to authenticated using (blocker_id = auth.uid());
create policy mine on public.invitations for select to authenticated using (sender_id = auth.uid());
create policy mine on public.safety_reports for select to authenticated using (reporter_id = auth.uid());

grant select on public.tribes, public.tribe_members, public.tribe_invitations, public.communities, public.community_members, public.community_posts to authenticated;
create policy visible on public.tribes for select to authenticated using (deleted_at is null and (privacy = 'public' or private.is_tribe_member(id)));
create policy members on public.tribe_members for select to authenticated using (private.is_tribe_member(tribe_id));
create policy involved on public.tribe_invitations for select to authenticated using (user_id = auth.uid() or invited_by = auth.uid());
create policy read_all on public.communities for select to authenticated using (true);
create policy mine on public.community_members for select to authenticated using (user_id = auth.uid());
create policy members on public.community_posts for select to authenticated using (
  deleted_at is null and not private.is_blocked(auth.uid(), user_id)
  and exists (select 1 from public.community_members m where m.community_id = community_posts.community_id and m.user_id = auth.uid())
);

grant select on public.conversations, public.conversation_members, public.messages, public.message_attachments, public.message_reactions, public.call_sessions, public.call_participants to authenticated;
create policy members on public.conversations for select to authenticated using (private.is_conversation_member(id));
create policy members on public.conversation_members for select to authenticated using (private.is_conversation_member(conversation_id));
create policy members on public.messages for select to authenticated using (private.is_conversation_member(conversation_id));
create policy members on public.message_attachments for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id and private.is_conversation_member(m.conversation_id)));
create policy members on public.message_reactions for select to authenticated using (
  exists (select 1 from public.messages m where m.id = message_id and private.is_conversation_member(m.conversation_id)));
create policy members on public.call_sessions for select to authenticated using (private.is_conversation_member(conversation_id));
create policy members on public.call_participants for select to authenticated using (
  exists (select 1 from public.call_sessions c where c.id = call_id and private.is_conversation_member(c.conversation_id)));

-- Events and Table Talk: direct reads are limited to your own; feeds come from functions that apply audiences.
grant select on public.events, public.event_invitations, public.event_attendees, public.event_referrals, public.event_waitlist,
  public.table_talks, public.table_talk_participants, public.table_talk_analytics to authenticated;
create policy creator on public.events for select to authenticated using (creator_id = auth.uid());
create policy involved on public.event_invitations for select to authenticated using (auth.uid() in (inviter_id, invitee_id));
create policy mine on public.event_attendees for select to authenticated using (user_id = auth.uid());
create policy involved on public.event_referrals for select to authenticated using (auth.uid() in (referrer_id, friend_id));
create policy mine on public.event_waitlist for select to authenticated using (user_id = auth.uid());
create policy creator on public.table_talks for select to authenticated using (creator_id = auth.uid());
create policy mine on public.table_talk_participants for select to authenticated using (user_id = auth.uid());
create policy creator on public.table_talk_analytics for select to authenticated using (
  exists (select 1 from public.table_talks t where t.id = table_talk_id and t.creator_id = auth.uid()));

-- Tables with no policy (audit logs, moderation actions, AI usage, delivery logs, ...) are server-only.
