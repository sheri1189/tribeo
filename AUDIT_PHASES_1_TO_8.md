# Audit of Phases 1 to 8

Comprehensive audit against `MASTER_PROJECT_PROMPT.md`, `DECISIONS.md`, and `DATABASE_SCHEMA.md`.

---

## Phase 1 — Audit Documents and Rebrand

| Item | Status | Files checked |
|---|---|---|
| Core audit & architecture documents (`PROJECT_AUDIT.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`) exist and match the codebase | complete | `PROJECT_AUDIT.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, `scripts/db/describe.ts` |
| Remove old product leftovers (`CircleSync`, `Circle`, `Season`, `Time Machine`, `tabCircle`/`tabToday`/`tabThread`/`tabJourney`/`tabMe`, `sms-otp`) | complete | `src/components/ui/Icon.tsx`, `src/components/ui/__tests__/icons.test.tsx`, `src/components/ui/OTPInput.tsx`, `src/components/ui/__tests__/forms.test.tsx`, `app/(main)/(tabs)/_layout.tsx`, `app/(main)/(tabs)/messages.tsx`, `app/(main)/chat/[id].tsx`, `app/(main)/profile/[id].tsx`, `app/(main)/tribes/[id].tsx` |
| Remove phone OTP and Apple login (only email+password and Google Sign-In remain) | complete | `app/(auth)/sign-in.tsx`, `app/(auth)/sign-up.tsx`, `app/(auth)/verify-email.tsx`, `src/features/auth/SocialButtons.tsx`, `src/features/auth/api.ts`, `app.config.js`, `package.json` |
| Remove "Midnight Rose" pink theme; enforce indigo light & dark color tokens (`src/theme/colors.ts` single source) | complete | `src/theme/colors.ts`, `src/theme/mode.ts`, `src/theme/__tests__/theme.test.ts` |
| Remove Pakistani examples (`Ayesha`, `Faisalabad`, `Gaddafi`, `Gulberg`, `Peoples Colony`, `PKR`) from forms/examples/UI | complete | `scripts/i18n/strings.tsv`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/db/demo.ts`, `app/`, `src/` |
| `APP_NAME` defined once and used everywhere | complete | `src/config/brand.json`, `src/lib/constants.ts`, `app.config.js`, `src/i18n/index.ts`, `supabase/functions/table-talk-broadcast/index.ts`, `package.json` |
| External credentials & manual setup documented | complete | `FOUNDER_TODO.md`, `.env.example` |

### Phase 1 Notes
- Replaced legacy CircleSync tab icon identifiers (`tabCircle`, `tabToday`, `tabThread`, `tabJourney`, `tabMe`) with `chat` across `Icon.tsx`, `icons.test.tsx`, and all messaging/profile/tribe screens.
- Changed `OTPInput.tsx` `autoComplete` from `"sms-otp"` to `"one-time-code"` (matching email verification codes) and updated `forms.test.tsx`.
- Updated `supabase/functions/table-talk-broadcast/index.ts` fallback title to read `APP_NAME` from environment instead of a hardcoded literal.
- Updated `SYSTEM_ARCHITECTURE.md` (added `supabase/functions/` and `app/invite`) and `DATABASE_SCHEMA.md` (added `table_talk_broadcast_jobs` and updated migration count to 17 files).
- Created `FOUNDER_TODO.md` to document all external keys and manual setup items.
- Note: `legacy/`, `backups/`, and historical git-tag notes in `DECISIONS.md` / `PROJECT_AUDIT.md` / `PRODUCTION_MIGRATION_RUNBOOK.md` intentionally preserve the archived `circlesync-final` reference per `DECISIONS.md` #2; `PK` remains in `supabase/seed.sql` only as part of the 30-country reference list alongside the US default.

---

## Phase 2 — Database

| Item | Status | Files checked |
|---|---|---|
| **Auth / users tables** (`auth.users`, `user_profiles`, `user_private`, `user_photos`, `user_verifications`, `user_preferences`, `user_locations`, `interests`, `interest_categories`, `user_interests`, `user_custom_interests`, `user_activities`, `user_languages`, `user_roles`; `auth.identities` & `auth.sessions` mapped per `DECISIONS.md` #9) | complete | `supabase/migrations/0001_foundation.sql`, `0002_users.sql`, `0011_discovery.sql`, `0019_phase3_sessions.sql`, `0020_phase2_audit_fixes.sql`, `scripts/db/supabase-stubs.sql`, `DECISIONS.md` |
| **Discovery / social tables** (`social_accounts`, `imported_contacts`, `social_import_logs`, `user_recommendations`, `recommendation_interactions`, `user_follows`, `friend_requests`, `friendships`, `blocked_users`, `invitations`, `invitation_events`; `user_reports` unified in `safety_reports` per `DECISIONS.md` #12) | complete | `supabase/migrations/0003_social.sql`, `0006_notifications_ai_safety.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql`, `DECISIONS.md` |
| **Tribes / communities tables** (`tribes`, `tribe_members`, `tribe_invitations`, `tribe_roles`, `communities`, `community_members`, `community_posts`) | complete | `supabase/migrations/0004_tribes_messaging.sql`, `0020_phase2_audit_fixes.sql` |
| **Messaging / calls tables** (`conversations`, `conversation_members`, `messages`, `message_attachments`, `message_reactions`, `message_reads`, `call_sessions`, `call_participants`; `message_reports` unified in `safety_reports` per `DECISIONS.md` #12) | complete | `supabase/migrations/0004_tribes_messaging.sql`, `0006_notifications_ai_safety.sql`, `0020_phase2_audit_fixes.sql`, `DECISIONS.md` |
| **Events tables** (`events`, `event_shares`, `event_invitations`, `event_attendees`, `event_cancellations`, `event_referrals`, `event_referral_responses`, `event_waitlist`) | complete | `supabase/migrations/0005_events_tabletalk.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **Table Talk tables** (`table_talks`, `table_talk_audiences`, `table_talk_participants`, `table_talk_interactions`, `table_talk_analytics`, `table_talk_broadcast_jobs`) | complete | `supabase/migrations/0005_events_tabletalk.sql`, `0017_table_talk_complete.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **Notifications tables** (`notifications`, `notification_preferences`, `notification_settings`, `notification_devices`, `notification_delivery_logs`) | complete | `supabase/migrations/0006_notifications_ai_safety.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **AI tables** (`ai_settings`, `ai_usage_logs`, `ai_conversation_settings`, `ai_autoreply_logs`) | complete | `supabase/migrations/0006_notifications_ai_safety.sql`, `0020_phase2_audit_fixes.sql` |
| **Planner / safety / extras tables** (`saved_activities`, `personal_plans`, `activity_reminders`, `safety_reports`, `moderation_actions`, `audit_logs`, `consents`, `user_consents_log`, `support_tickets`, `app_settings`, `countries`, `cities`, `categories`) | complete | `supabase/migrations/0001_foundation.sql`, `0002_users.sql`, `0006_notifications_ai_safety.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **Foreign keys & cascades** (all relational FKs with `ON DELETE CASCADE` / `SET NULL` / `RESTRICT` as appropriate) | complete | `supabase/migrations/0001_foundation.sql`–`0006_notifications_ai_safety.sql`, `0017_table_talk_complete.sql`, `0018_phase2_database_hardening.sql` |
| **Indexes** (composite, partial, and FK indexes across all tables; `touch_updated_at` triggers on all `updated_at` tables) | complete | `supabase/migrations/0001_foundation.sql`–`0006_notifications_ai_safety.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **Unique & check constraints** (bounded ranges, enum checks, seat/capacity checks, ordered pairs, `one_open` partial unique indexes, coordinate bounds) | complete | `supabase/migrations/0001_foundation.sql`–`0006_notifications_ai_safety.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **Soft deletes** (`deleted_at` on `tribes`, `community_posts`, `messages`; `pending_deletion` + 30-day purge on `user_profiles`; `cancelled`/`ended`/`expired` lifecycles on `events` and `table_talks`) | complete | `supabase/migrations/0002_users.sql`, `0004_tribes_messaging.sql`, `0005_events_tabletalk.sql`, `0009_account.sql`, `0013_tribes.sql`, `0014_messaging.sql` |
| **RLS enabled & real policies** (RLS on every `public` table, `authenticated` `SELECT`-only policies, zero direct client writes, server-only tables locked to `service_role`, private `photos`/`selfies`/`media`/`chat`/`reports` storage policies) | complete | `supabase/migrations/0007_security.sql`, `0008_storage.sql`, `0013_tribes.sql`, `0014_messaging.sql`, `0012_friends.sql`, `0017_table_talk_complete.sql`, `0018_phase2_database_hardening.sql`, `scripts/db/db.test.ts` |
| **Transaction RPCs with row locks**: friend request acceptance & friendship creation (`respond_friend_request`, `respond_invitation`, `private.befriend` + `pair_lock`) | complete | `supabase/migrations/0012_friends.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **Transaction RPCs with row locks**: event seat allocation, cancellation & referral approval (`take_seat`, `fill_from_waitlist`, `cancel_attendance`, `cancel_event`, `decide_referral`) | complete | `supabase/migrations/0015_events.sql`, `0020_phase2_audit_fixes.sql` |
| **Transaction RPCs with row locks**: Table Talk capacity & lifecycle (`table_talk_action`, `decide_table_talk`, `end_table_talk`, `cancel_table_talk`) | complete | `supabase/migrations/0016_table_talk.sql`, `0017_table_talk_complete.sql` |
| **Transaction RPCs with row locks**: Tribe membership changes (`create_tribe`, `join_tribe`, `respond_tribe_invitation`, `leave_tribe`, `remove_tribe_member`, `set_tribe_role`, `delete_tribe`) | complete | `supabase/migrations/0013_tribes.sql`, `0018_phase2_database_hardening.sql`, `0020_phase2_audit_fixes.sql` |
| **Seeders**: interests catalog (113 interests across 16 categories), countries (30) & cities (83), categories (33), Tribe role permissions (26), notification defaults (`app_settings` + per-user `notification_preferences`), and US-style dev demo data (`Emily Carter`, Austin, `Blue Door Coffee`, USD) | complete | `supabase/seed.sql`, `scripts/db/seed.py`, `scripts/db/demo.ts`, `supabase/migrations/0020_phase2_audit_fixes.sql` |

### Phase 2 Notes
- **Audit findings fixed in `0018_phase2_database_hardening.sql` & `0020_phase2_audit_fixes.sql`**:
  - Added `public.user_consents_log` + trigger on `consents` with owner-only `SELECT` RLS.
  - Added 36 missing FK, cascade, and query indexes across `user_profiles`, `user_locations`, `user_verifications`, `social_import_logs`, `recommendation_interactions`, `invitations`, `tribes`, `tribe_invitations`, `communities`, `community_posts`, `conversations`, `messages`, `message_reactions`, `message_reads`, `call_sessions`, `call_participants`, `events`, `event_shares`, `event_invitations`, `event_cancellations`, `event_referrals`, `event_referral_responses`, `event_waitlist`, `table_talks`, `table_talk_interactions`, `ai_conversation_settings`, `ai_autoreply_logs`, `activity_reminders`, `saved_activities`, `safety_reports`, `moderation_actions`, `audit_logs`, `support_tickets`, and `notification_delivery_logs`.
  - Added `touch_updated_at()` triggers on `app_settings`, `user_locations`, `user_activities`, `notification_devices`, `notification_delivery_logs`, `table_talk_participants`, and `table_talk_analytics`.
  - Added missing check constraints (`user_locations` `approx_latitude`/`approx_longitude` bounds, `user_photos.thumb_path` non-empty, `message_attachments.duration_seconds >= 0`, `social_import_logs.source`, `notification_preferences.category`, `events.cost_currency`, `table_talks` expiry window, `user_recommendations.score`).
  - Added per-user `notification_preferences` default seeding inside `private.handle_new_user()` (plus backfill for existing users) and `'notification_defaults'` in `supabase/seed.sql` + `scripts/db/seed.py`.
  - Added missing row locks (`for update` / `pair_lock`) in `respond_friend_request`, `respond_invitation`, `cancel_event`, `decide_referral`, `join_tribe`, `respond_tribe_invitation`, `leave_tribe`, `remove_tribe_member`, `set_tribe_role`, and `delete_tribe`.
- Local DB migrations (`0001`–`0020`) and `npm run test:db` were not run yet per instructions (run only when asked).

---

## Phase 3 — Auth and Onboarding

| Item | Status | Files checked |
|---|---|---|
| Email sign up & login (6.1, 6.2), Google Sign-In, email verification (6.3), forgot & reset password (6.4), consent screen, restricted/reactivate gate | complete | `app/(auth)/welcome.tsx`, `app/(auth)/sign-up.tsx`, `app/(auth)/sign-in.tsx`, `app/(auth)/verify-email.tsx`, `app/(auth)/forgot-password.tsx`, `app/(auth)/reset-password.tsx`, `app/(auth)/consent.tsx`, `app/auth/callback.tsx`, `app/restricted.tsx`, `src/features/auth/api.ts`, `src/features/auth/schemas.ts`, `src/features/auth/SocialButtons.tsx`, `src/features/auth/useAuth.ts`, `src/components/ui/PasswordInput.tsx`, `src/components/ui/PasswordStrength.tsx` |
| Logout, logout all devices, change password & email (6.13), deactivate, delete, and active session/device management list | complete | `app/(main)/account.tsx`, `src/features/auth/account.ts`, `supabase/migrations/0009_account.sql`, `supabase/migrations/0019_phase3_sessions.sql`, `scripts/db/supabase-stubs.sql` |
| Onboarding stepper, autosave & resume (`useDraft`), jump to completed step, server validation & field error mapping | complete | `src/features/onboarding/OnboardingLayout.tsx`, `src/features/onboarding/useDraft.ts`, `src/features/onboarding/useStepSubmit.ts`, `src/features/onboarding/api.ts`, `src/features/auth/routing.ts`, `supabase/migrations/0010_onboarding.sql` |
| Step 1 Basics (6.5): all fields, US DOB format (`MM / DD / YYYY`), 18+ validation, live username availability check (spinner + check/error) | complete | `app/(onboarding)/basics.tsx`, `src/components/ui/FormField.tsx`, `src/components/ui/DatePickerField.tsx`, `src/features/onboarding/model.ts` |
| Step 2 Photos & Selfies (6.6): 2 required up to 6, drag-to-reorder & accessible menu, compression, upload progress/retry, separate private verification selfie | complete | `app/(onboarding)/photos.tsx`, `src/features/onboarding/photos.ts`, `src/features/onboarding/SelfieCapture.tsx`, `supabase/migrations/0008_storage.sql` |
| Step 3 Location (6.7): country/city/area/private address, GPS current-location shortcut, OpenStreetMap `MapPicker` pin adjustment, fuzzed public coords, distance slider with helper | complete | `app/(onboarding)/location.tsx`, `src/components/ui/MapPicker.tsx`, `src/components/DistanceSlider.tsx`, `src/components/ui/Slider.tsx` |
| Step 4 Interests (6.8): search, category tabs, min 3 / max 20 counter, custom interest input | complete | `app/(onboarding)/interests.tsx`, `src/features/onboarding/api.ts` |
| Step 5 Lifestyle & Languages (6.9): searchable languages + proficiency, activities, indoor/outdoor, weekend + free text, meetups, availability grid, work + free text, Quiet–Lively slider, habits | complete | `app/(onboarding)/lifestyle.tsx`, `src/features/onboarding/AvailabilityGrid.tsx`, `src/components/ui/ChipGroup.tsx` |
| Step 6 Preferences & Privacy (6.10) & Step 7 Review (6.11): all privacy/discovery settings, full preview with per-section Edit buttons, gated Finish -> Discover | complete | `app/(onboarding)/preferences.tsx`, `app/(onboarding)/review.tsx` |

### Phase 3 Notes
- Added `supabase/migrations/0019_phase3_sessions.sql` (`my_sessions` and `revoke_session`) and `auth.sessions` to `scripts/db/supabase-stubs.sql`, wired into `src/features/auth/account.ts` and `SessionsCard` in `app/(main)/account.tsx`.
- Built reusable `src/components/ui/MapPicker.tsx` using OpenStreetMap tiles + Nominatim search + GPS shortcut (no API key required), and wired it into `app/(onboarding)/location.tsx`.
- Added drag-to-reorder (`PanResponder`) on photo tiles in `app/(onboarding)/photos.tsx` while keeping the accessible reorder bottom-sheet menu.
- Enabled live green success checkmark on username availability in `app/(onboarding)/basics.tsx` via `FormField.tsx`.
- Added `helper`, `minLabel`, and `maxLabel` to `Slider.tsx` / `DistanceSlider.tsx` (removing the leftover `"Pink"` comment), updated `lifestyle.tsx` to use searchable `ChipGroup` for languages and Quiet/Lively end labels, and added resend confirmation toast in `verify-email.tsx`.
- Added English + Urdu i18n strings in `scripts/i18n/strings.tsv`, `src/i18n/en.json`, and `src/i18n/ur.json`.
- Google OAuth sign-in adapter and email template `{{ .Token }}` are complete in code and depend on Founder console setup (`FOUNDER_TODO.md`).

---

## Phase 4 — Profiles and Discover

| Item | Status | Files checked |
|---|---|---|
| Profile screens & edit links (public profile card, own profile Edit shortcut, menu routes to edit steps, Tribes, Saved, Blocked, Account) | complete | `app/(main)/profile/[id].tsx`, `app/(main)/menu.tsx`, `app/(main)/saved.tsx`, `src/features/discover/ProfileCard.tsx`, `src/features/discover/model.ts` |
| Interests & shared interests/activities highlighting on cards and profile view | complete | `src/features/discover/ProfileCard.tsx`, `app/(main)/profile/[id].tsx`, `supabase/migrations/0011_discovery.sql` |
| Discovery filters (form 6.14): age range slider, distance slider, country, city, gender, searchable interests, hobbies, languages, activities, availability, verified-only switch, recently active switch (24h/7d), Apply / Save as default / Clear all, loading/error/offline states | complete | `app/(main)/filters.tsx`, `src/features/discover/model.ts`, `src/features/discover/useDeck.ts`, `src/components/ui/Slider.tsx`, `src/components/DistanceSlider.tsx` |
| Rule-based recommender with Section 10 weights (`interests 30, proximity 20, mutual_friends 15, activities 10, completeness 5, preferences 15, recency 5`), reason logging in `user_recommendations`, and exclusions (blocked both ways, friends, pending requests, opted out, inactive/deactivated/banned, skipped within 30d cooldown) | complete | `supabase/migrations/0011_discovery.sql`, `supabase/migrations/0022_phase4_discover.sql`, `supabase/seed.sql`, `scripts/db/discovery.test.ts` |
| Swipe deck & interactions: swipe left skip, swipe right save (never auto-sends friend request), separate "Send Friend Request" button, "Not interested" reason feedback, `'shown'` tracking, tap card for full profile, undo last skip, verified badge, no duplicates, infinite loading | complete | `app/(main)/(tabs)/index.tsx`, `src/features/discover/SwipeDeck.tsx`, `src/features/discover/ProfileCard.tsx`, `src/features/discover/useDeck.ts`, `src/features/discover/__tests__/discover.test.tsx` |
| Seven discovery sections (`recommended`, `nearby`, `interests`, `mutual`, `new`, `active`, `community`) | complete | `app/(main)/(tabs)/index.tsx`, `src/features/discover/model.ts`, `supabase/migrations/0022_phase4_discover.sql` |
| States, themes, i18n (English + Urdu), US sample data | complete | `app/(main)/(tabs)/index.tsx`, `app/(main)/filters.tsx`, `app/(main)/profile/[id].tsx`, `app/(main)/saved.tsx`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/i18n/strings.tsv` |

### Phase 4 Notes
- Added `supabase/migrations/0022_phase4_discover.sql`: fixed `mutual_friends` fallback weight from `20` to `15` (matching Section 10), added `hobby` text filter matching `user_custom_interests` and `interests`, treated unset `preferred_interest_ids` neutrally, and persisted computed scores + reasons into `user_recommendations`.
- Rebuilt `app/(main)/filters.tsx` to match Form 6.14: `Slider` (18–65 age range), `DistanceSlider` with helper, searchable `ChipGroup` for interests & languages, Hobbies input, `Switch` + `24h / 7d` `SegmentedControl` for recently active, and `StateView` loading/error/offline handling.
- Enhanced `app/(main)/(tabs)/index.tsx`: added separate **Send Friend Request** button (`FriendRequestSheet`), **Not interested** reason feedback sheet (`record_interaction(..., 'not_interested', reason)`), and once-per-card `'shown'` tracking.
- Enhanced `app/(main)/profile/[id].tsx`: added empty/`not_found` fallback in `StateView` and an Edit shortcut button for the user's own profile.
- Updated `scripts/i18n/strings.tsv`, `src/i18n/en.json`, and `src/i18n/ur.json` (including translating `discover.directions` in Urdu).

---

## Phase 5 — Friends, Follows, Contacts, and Invitations

| Item | Status | Files checked |
|---|---|---|
| Friend requests (form 6.15), transactional accept/decline/cancel/remove, mutual friends list, real-time updates & notifications | complete | `app/(main)/(tabs)/friends.tsx`, `src/features/social/RelationActions.tsx`, `app/(main)/profile/[id].tsx`, `supabase/migrations/0012_friends.sql`, `supabase/migrations/0018_phase2_database_hardening.sql`, `supabase/migrations/0023_phase5_social_import.sql` |
| Follows (follow/unfollow, followers/following/requests lists, approval-required mode, privacy settings) | complete | `app/(main)/follows/[id].tsx`, `src/features/social/RelationActions.tsx`, `supabase/migrations/0012_friends.sql` |
| Block / unblock & Report form (6.22): reason, optional details, screenshot upload, "Also block this person" switch | complete | `app/(main)/blocked.tsx`, `app/(main)/report.tsx`, `src/components/form/ImageField.tsx`, `supabase/migrations/0012_friends.sql` |
| Contact discovery (form 6.26): explicit consent per source, device-side SHA-256 hashing, `social_import_logs` + `consents` tracking, delete imported data | complete | `app/(main)/contacts.tsx`, `supabase/migrations/0012_friends.sql`, `supabase/migrations/0023_phase5_social_import.sql` |
| Facebook & Instagram official OAuth adapters (form 6.26): consent screen, `meta-oauth` Edge Function, honest API limitation messages, disconnect + delete imported data | complete | `app/(main)/contacts.tsx`, `supabase/functions/meta-oauth/index.ts`, `supabase/migrations/0023_phase5_social_import.sql`, `FOUNDER_TODO.md` |
| External invitations (form 6.16), `/invite/{token}` landing page & in-app route, post-signup attribution (`registered` -> accept/decline), revoke, `invitation_events` | complete | `app/(main)/invite-friends.tsx`, `app/invite/[token].tsx`, `app/(main)/(tabs)/_layout.tsx`, `src/features/social/invite.ts`, `supabase/functions/invite-page/index.ts`, `supabase/migrations/0012_friends.sql`, `supabase/migrations/0023_phase5_social_import.sql` |
| Profile menu links, loading/empty/error/offline states, themes, English + Urdu i18n | complete | `app/(main)/menu.tsx`, `app/(main)/contacts.tsx`, `app/(main)/invite-friends.tsx`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/i18n/strings.tsv`, `src/features/social/__tests__/social.test.tsx`, `scripts/db/friends.test.ts` |

### Phase 5 Notes
- Added `supabase/migrations/0023_phase5_social_import.sql`: `record_social_consent`, `social_connections`, `disconnect_social_account`, `save_social_connection` (service-role), `mark_invitation_registered`, updated `match_contacts` / `delete_contacts` to log imports and manage consents, and added `friend_requests`, `friendships`, `user_follows` to `supabase_realtime`.
- Added `supabase/functions/meta-oauth/index.ts` (official Facebook/Instagram OAuth adapter with honest limitation messages and zero fabricated data) and `supabase/functions/invite-page/index.ts` (dynamic `/invite/{token}` landing page).
- Upgraded `app/(main)/contacts.tsx` with separate consent cards for Phone Contacts, Facebook, and Instagram (Allow / Not now, limitation banners, OAuth connect/disconnect, matched people with FriendRequestSheet).
- Wired `mark_invitation_registered` on post-signup deep-link attribution in `app/(main)/(tabs)/_layout.tsx`, phone validation in `app/(main)/invite-friends.tsx`, mutual friends sheet in `app/(main)/profile/[id].tsx`, real-time `useLive` in `app/(main)/(tabs)/friends.tsx`, and menu links in `app/(main)/menu.tsx`.
- Fixed `ImageField.tsx` error i18n key (`photo.${bad}` instead of `forms.photos.${bad}`).
- Meta OAuth runtime requires `META_APP_ID` / `META_APP_SECRET` in Edge Function secrets (`FOUNDER_TODO.md`).

---

## Phase 6 — Tribes and Messaging

| Item | Status | Files checked |
|---|---|---|
| Tribe create and edit (form 6.17): picture (`1:1`), name, description, rules, privacy (`public` / `private`), category, invite friends on create (member only after acceptance), join approval, `who_can_post`, `who_can_invite` | complete | `app/(main)/tribes/form.tsx`, `app/(main)/tribes/index.tsx`, `supabase/migrations/0013_tribes.sql`, `supabase/migrations/0004_tribes_messaging.sql` |
| Tribe roles (`owner`, `admin`, `moderator`, `member`) & permission matrix, role-rank guards, add/remove members, join requests approval, leave/delete Tribe, mute notifications, shared Events & Table Talk invitations | complete | `app/(main)/tribes/[id].tsx`, `supabase/migrations/0013_tribes.sql`, `supabase/migrations/0018_phase2_database_hardening.sql`, `supabase/migrations/0024_phase6_tribes_messaging.sql` |
| Communities list, create, join/leave, posts board & deletion, real-time updates | complete | `app/(main)/communities/index.tsx`, `app/(main)/communities/[id].tsx`, `supabase/migrations/0013_tribes.sql`, `supabase/migrations/0024_phase6_tribes_messaging.sql` |
| Group chat creation (form 6.18) & editing (`title`, `description`, `picture_path`), add/remove members, promote/demote admins, leave group, mute, 1:1 block & report | complete | `app/(main)/chat/new-group.tsx`, `app/(main)/chat/info/[id].tsx`, `app/(main)/(tabs)/messages.tsx`, `supabase/migrations/0014_messaging.sql`, `supabase/migrations/0021_group_admin_order.sql`, `supabase/migrations/0024_phase6_tribes_messaging.sql` |
| 1:1 & group/Tribe chat messaging: text, images, video, voice (`VoicePlayer`), documents (web picker; native `expo-document-picker` documented in `FOUNDER_TODO.md`), emoji, `@mentions`, replies, reactions, edit (15m), delete for me / for everyone (1h + Tribe mod), read receipts, delivered status, typing indicator, online/last seen, server-side search, cursor pagination (`p_before`), real-time delivery | complete | `app/(main)/chat/[id].tsx`, `src/features/chat/Composer.tsx`, `src/features/chat/MessageBubble.tsx`, `src/features/chat/types.ts`, `src/components/ui/VoicePlayer.tsx`, `supabase/migrations/0014_messaging.sql`, `supabase/migrations/0024_phase6_tribes_messaging.sql` |
| Messaging privacy controls (`who_can_message`, `who_can_add_groups`, `show_online`, `show_last_seen`, `show_read_receipts`, `show_typing`), RLS & server-side authorization | complete | `app/(onboarding)/preferences.tsx`, `src/features/onboarding/api.ts`, `supabase/migrations/0002_users.sql`, `supabase/migrations/0007_security.sql`, `supabase/migrations/0014_messaging.sql`, `supabase/migrations/0024_phase6_tribes_messaging.sql`, `DATABASE_SCHEMA.md` |
| States (`SkeletonList`, empty, error, offline), light/dark theme tokens, English + Urdu i18n translations, US sample data | complete | `app/(main)/(tabs)/messages.tsx`, `app/(main)/tribes/*`, `app/(main)/communities/*`, `app/(main)/chat/*`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/i18n/strings.tsv`, `supabase/seed.sql` |

### Phase 6 Notes
- Added `supabase/migrations/0024_phase6_tribes_messaging.sql`: added `user_preferences.who_can_add_groups`, updated `save_preferences`, `create_group` (preserving `0021` `with ordinality` monotonic `joined_at`), and `add_group_members` to enforce `who_can_add_groups`, added `can_remove_messages` & `can_edit_group` to `get_conversation`, added `search_messages`, added `shared_events` / `shared_table_talks` to `get_tribe`, added `my_shareable_to_tribe` & `share_to_tribe`, and added Tribes/Communities/Group tables to `supabase_realtime`.
- Updated `app/(onboarding)/preferences.tsx` & `src/features/onboarding/api.ts` (+ `screens.test.tsx` fixture) to expose `who_can_add_groups`, `show_read_receipts`, and `show_typing`.
- Upgraded `src/features/chat/Composer.tsx` (`@mentions` suggestions, web file/document attachment picker, permission/upload error handling) and `src/features/chat/MessageBubble.tsx` (`VoicePlayer`, file metadata sizing, RTL-safe `borderStartWidth`/`paddingStart`).
- Upgraded `app/(main)/chat/[id].tsx` (cursor-based `p_before` pagination, server `search_messages`, accurate 15m edit & 1h/Tribe-mod delete-for-everyone guards, named group typing indicator), `app/(main)/chat/info/[id].tsx` (group editing sheet via `update_group`, group avatar display, 1:1 block & report buttons, `SkeletonList`, `useLive`), and `app/(main)/chat/new-group.tsx` (minimum 2 friends check, `1:1` avatar crop).
- Upgraded `app/(main)/tribes/[id].tsx`, `app/(main)/tribes/index.tsx`, `app/(main)/tribes/form.tsx`, `app/(main)/communities/index.tsx`, and `app/(main)/communities/[id].tsx` with Tribe avatars, shared Events / Table Talk lists & `Share to Tribe` flow, role-rank guards on member actions, `SkeletonList`, empty/not-found states, and `useLive` subscriptions.
- Translated all `options.privacy`, `options.role`, `options.memberRole`, `chat.*`, `calls.*`, `tribes.*`, and `communities.*` strings plus new keys into Urdu in `src/i18n/ur.json` & `scripts/i18n/strings.tsv`.
- **External / Later-Phase Dependencies**: Voice & video call screens (`/(main)/call`) are Phase 9 (tapping call buttons displays `calls.unavailable` toast instead of navigating to a missing route). Native PDF/document picking outside web awaits adding `expo-document-picker` to a development build (`FOUNDER_TODO.md`).

---

## Phase 7 — Events

| Item | Status | Files checked |
|---|---|---|
| Event create & edit (form 6.19): cover (`16:9`), title (3–80), category, description, date, start/end time, closing date/time, venue, address, OpenStreetMap `MapPicker` + GPS/city (`PlaceField`, fuzzed coordinates), total seats (1–500), waitlist switch, visibility, share with Friends / Tribes / Communities, cost & currency (USD default), instructions, allow Bring-a-Friend, drafts & publish | complete | `app/(main)/events/form.tsx`, `src/components/form/PlaceField.tsx`, `src/components/ui/MapPicker.tsx`, `src/features/events/model.ts`, `supabase/migrations/0015_events.sql`, `supabase/migrations/0025_phase7_events.sql` |
| Seat transactions with row locking (`take_seat`, `cancel_attendance`, `remove_event_attendee`, `respond_event_invitation`), unique `(event_id, user_id)`, zero overbooking, automatic waitlist promotion (`fill_from_waitlist`), update notifications | complete | `supabase/migrations/0005_events_tabletalk.sql`, `supabase/migrations/0015_events.sql`, `supabase/migrations/0020_phase2_audit_fixes.sql`, `supabase/migrations/0025_phase7_events.sql` |
| Event actions (form 6.20): cancel attendance with required reason & required note for `other`, cancel event with reason & notifications, Bring-a-Friend referral with live available seats check, creator referral decision with Accept/Decline + optional note, seat reserved only when invitee confirms | complete | `app/(main)/events/[id].tsx`, `supabase/migrations/0015_events.sql`, `supabase/migrations/0020_phase2_audit_fixes.sql`, `supabase/migrations/0025_phase7_events.sql` |
| Event details screen & host roster: status badges, available seats, shared Tribes/Communities, fuzzed map coordinates + Directions, confirmed attendees (with host removal), pending invitations, waiting list queue, cancellations with reasons/notes (creator view), referral history | complete | `app/(main)/events/[id].tsx`, `app/(main)/(tabs)/events.tsx`, `supabase/migrations/0025_phase7_events.sql` |
| Lifecycle statuses (`draft`, `active`, `full`, `completed`, `cancelled`, `expired`), auto-completion & auto-expiry (`private.advance_events` in `pg_cron` and query guards), real-time updates, loading/empty/error/offline states, themes, English + Urdu i18n, US sample data | complete | `app/(main)/(tabs)/events.tsx`, `app/(main)/events/[id].tsx`, `app/(main)/events/form.tsx`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/i18n/strings.tsv`, `supabase/seed.sql` |

### Phase 7 Notes
- Upgraded `src/components/form/PlaceField.tsx` to embed the OpenStreetMap `MapPicker` modal (tap/drag pin, Nominatim search, GPS, city fallback) and fuzz coordinates (`fuzzCoords`) for Event and Table Talk forms.
- Added `supabase/migrations/0025_phase7_events.sql`: fuzzed coordinates (`round(..., 2)`), `community_ids` sharing in `event_shares`, `friend_ids` inviting on publish, `cost_currency` support, `event_updated` notifications, `advance_events()` auto-expiry/completion invoked inside `events_list` & `event_detail` as well as `pg_cron`, creator host roster data (`pending_invitations`, `waitlist`, `cancellations`, `available_seats`, `my_referrals`), `remove_event_attendee`, and `supabase_realtime` publication for event tables.
- Upgraded `app/(main)/events/form.tsx` (Form 6.19 placeholders, `community_ids` & `friend_ids` pickers, `cost_currency`, cross-field date/time validation, `StateView` on edit), `app/(main)/events/[id].tsx` (status & available seat badges, referral approval/decline note modal, required-when-other cancel note validation, host roster & cancellation reasons view, attendee removal, `useLive`, `SkeletonList`), and `app/(main)/(tabs)/events.tsx` (`useLive`, status badges).
- Translated all `options.eventVisibility`, `options.cancelReason`, `events.*`, and new `map.*` strings into Urdu in `src/i18n/ur.json` & `scripts/i18n/strings.tsv`.

---

## Phase 8 — Table Talk

| Item | Status | Files checked |
|---|---|---|
| Create form 6.21 (category chips, venue name, OSM `MapPicker` pin + search + GPS + fuzzed coords via `PlaceField`, start/end/expiry times, message max 160 + counter, audience multi-select + estimated reach, capacity, manual approval switch, "Broadcast now") | complete | `app/(main)/table-talk/new.tsx`, `src/components/form/PlaceField.tsx`, `src/components/ui/MapPicker.tsx`, `src/components/form/WhenField.tsx`, `supabase/migrations/0017_table_talk_complete.sql`, `supabase/migrations/0026_phase8_table_talk.sql`, `PHASE8_AUDIT.md` |
| Audience targeting (all eligible within cap, nearby radius in mi/km, friends, selected Tribes, selected communities, selected interests; deduplicated; blocks & opt-outs excluded) | complete | `supabase/migrations/0017_table_talk_complete.sql`, `app/(main)/table-talk/new.tsx` |
| Publish pipeline (fuzzed coordinates stored, broadcast job queued, chunked processing outside request via `pg_cron` and `table-talk-broadcast` Edge Function, `supabase_realtime`, `notifications`, `notification_delivery_logs`, Expo Push adapter) | complete | `supabase/migrations/0017_table_talk_complete.sql`, `supabase/migrations/0026_phase8_table_talk.sql`, `supabase/functions/table-talk-broadcast/index.ts`, `src/features/tabletalk/push.ts`, `src/lib/useLive.ts` |
| Feed & detail screens with remaining time countdown, active/ended/expired/cancelled badges, recipient actions (view, interested, join/request, leave, decline, hide, directions, contact creator if permitted), and transactional locking RPCs (`table_talk_action`, `decide_table_talk`) | complete | `app/(main)/(tabs)/table-talk.tsx`, `app/(main)/table-talk/[id].tsx`, `src/features/tabletalk/TableTalkCard.tsx`, `src/features/tabletalk/model.ts`, `supabase/migrations/0017_table_talk_complete.sql` |
| Auto-expiry scheduler (`advance_table_talks` via `pg_cron` & feed/detail/dashboard queries), manual "End now" / "Cancel", stops broadcast queue, notifies joined/interested/requested users, history retained | complete | `supabase/migrations/0016_table_talk.sql`, `supabase/migrations/0017_table_talk_complete.sql`, `app/(main)/table-talk/[id].tsx` |
| Dashboard/analytics screen (aggregated totals only: total, active, completed, expired, cancelled, reached, views, interested, confirmed, engagement rate; live updates) | complete | `app/(main)/table-talk/dashboard.tsx`, `app/(main)/(tabs)/table-talk.tsx`, `supabase/migrations/0017_table_talk_complete.sql`, `src/components/ui/StatTile.tsx` |
| RLS policies, loading/empty/error/offline states, indigo light/dark theme tokens, English + Urdu i18n, US demo seed | complete | `supabase/migrations/0007_security.sql`, `supabase/migrations/0017_table_talk_complete.sql`, `src/theme/colors.ts`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/i18n/strings.tsv`, `scripts/db/demo.ts` |

### Phase 8 Notes
- Integrated OpenStreetMap tile `MapPicker` + `fuzzCoords` inside shared `PlaceField` (used by both Table Talk 6.21 and Event 6.19 forms) and enforced server-side coordinate rounding (`0026_phase8_table_talk.sql`) so public coordinates are always fuzzed.
- Updated `app/(main)/table-talk/[id].tsx` to display the approximate pinned area and aligned `PHASE8_AUDIT.md` status to `complete`.

---

## Summary of Remaining External & Later-Phase Dependencies (Phases 1–8)

1. **External Credentials & Native Builds (`FOUNDER_TODO.md`)**:
   - Google OAuth client IDs/secrets & Supabase Auth email template (`{{ .Token }}`, `tribeo://auth/callback`) for social/email verification flows.
   - Provisioned invitation domain (`EXPO_PUBLIC_INVITE_BASE_URL` / `INVITE_BASE_URL`) + Universal Links / App Links files for `/invite/{token}`.
   - Meta Developer app (`META_APP_ID` / `META_APP_SECRET`) for Facebook & Instagram OAuth in `meta-oauth` Edge Function (honest API limitations shown; Instagram follower/following lists are not exposed by Meta API).
   - FCM & APNs credentials + EAS development build (`eas build --profile development`) for remote push notifications and native PDF/document picker (`expo-document-picker` if desired outside web).
   - Legal review of Terms of Service, Privacy Policy, and Community Guidelines before launch.
2. **Phase 9+ Features Deferred per Scope**:
   - Voice and video calls screen (`/(main)/call`) and WebRTC signaling belong to Phase 9; call buttons in chat currently show an informational toast (`calls.unavailable`) rather than linking to a missing route.
3. **Verification Commands Not Executed Yet for Phases 4–8**:
   - `npm run test:db`, `npm run lint`, and full Jest runs for Phases 4–8 have not been executed here (only user-requested `npm run typecheck` checks were run after earlier fixes).
