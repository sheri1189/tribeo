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
| Every Section 24 table exists (with `DECISIONS.md` #9/#12 mappings for auth sessions/connected accounts and unified `safety_reports`) | complete | `supabase/migrations/0001_foundation.sql`–`0006_notifications_ai_safety.sql`, `0017_table_talk_complete.sql`, `0018_phase2_database_hardening.sql`, `DATABASE_SCHEMA.md`, `DECISIONS.md` |
| Foreign keys, indexes, unique and check constraints, and soft deletes (`deleted_at` on `tribes`, `community_posts`, `messages`; lifecycle/deletion states on `user_profiles`, `events`, `table_talks`) | complete | `supabase/migrations/0001_foundation.sql`–`0006_notifications_ai_safety.sql`, `0018_phase2_database_hardening.sql` |
| RLS enabled on every table with real policies (client `SELECT`-only policies, server-only tables locked down, all writes via `security definer` RPCs) | complete | `supabase/migrations/0007_security.sql`, `0008_storage.sql`, `0017_table_talk_complete.sql`, `0018_phase2_database_hardening.sql`, `scripts/db/db.test.ts` |
| Transactions & row-locking RPCs for friend accept, event seats, cancellation, referral approval, Table Talk capacity, and Tribe membership | complete | `supabase/migrations/0012_friends.sql`, `0013_tribes.sql`, `0015_events.sql`, `0016_table_talk.sql`, `0017_table_talk_complete.sql`, `0018_phase2_database_hardening.sql` |
| Seeders (interests catalog, countries/cities, categories, Tribe roles, app settings, and US-style demo data) | complete | `supabase/seed.sql`, `scripts/db/seed.py`, `scripts/db/demo.ts` |

### Phase 2 Notes
- Added migration `supabase/migrations/0018_phase2_database_hardening.sql`:
  - Created `public.user_consents_log` (with RLS `own_rows` policy and trigger on `public.consents` to log consent accept/revoke history).
  - Added missing FK/query indexes on `social_import_logs`, `user_verifications`, `safety_reports`, `invitations`, `support_tickets`, `saved_activities`, and partial pending index on `notification_delivery_logs`.
  - Added missing check constraints on `social_import_logs.source`, `notification_preferences.category`, `events.cost_currency`, `table_talks` expiry window, and `user_recommendations.score`.
  - Hardened row locks in `respond_friend_request` (`private.pair_lock`) and `leave_tribe` / `remove_tribe_member` / `set_tribe_role` (`for update` on `tribes`).
- Expanded `scripts/db/demo.ts` with US-style friendships, Tribe (`Austin Hikers`), Community (`Austin Coffee & Outdoors`), Event (`Barton Creek Morning Hike`, `$10 USD`), and Table Talk (`Blue Door Coffee`, Austin) plus clean `removeDemo` teardown.
- Updated `DATABASE_SCHEMA.md` with `user_consents_log` and `18 files`.
- Local DB migrations and `npm run test:db` were not run yet per instructions (run only when asked).

