# CircleSync — PROGRESS

> Resume with: **"Continue from PROGRESS.md"**. Source of truth: `CIRCLESYNC_PRD_AND_BUILD_BLUEPRINT.md`. Decisions: `DECISIONS.md`.
> Rule: each phase ends with `npm run typecheck && npm run lint && npm test`, the Section 8.12 polish checklist, a tick here, and a commit `phase-N: <summary>`.

## Status

| Phase | State |
|-------|-------|
| 0 Foundation & design system | done |
| 1 Database & backend baseline | done |
| 2 Auth, verification, onboarding, profile | done |
| 3 Matching & Circle formation | done |
| 4 Daily ritual & reveal engine | done |
| 5 Thread, appreciation, notifications | done |
| 6 Safety & moderation | done |
| 7 Health, video, Season & meetups | done (live calls mocked) |
| 8 Payments & monetization | done (sandbox only) |
| 9 Memory Book, permanent circle, analytics, polish | done (device QA not run) |
| 10 Beta release | prepared; store builds need founder accounts |

## Environment facts (verified)

- Expo SDK 58 / React Native 0.88 / React 19.3 / Reanimated 4.7 / Expo Router 58. Node 22, npm 10.
- Supabase **cloud** project ref in `.env.local`. Supabase CLI is installed as a dev dependency (`npx supabase`) but is **not logged in** on this machine (see Founder TODO #1).
- **Direct Postgres connection with the DB password works** (verified). Because the CLI is not logged in, migrations are applied with `npm run db:apply` (`scripts/apply-migrations.ts`, which records them in `supabase_migrations.schema_migrations` so `supabase db push` stays consistent later) and types are generated with `npm run db:types`.
- Cloud DB at start: PostgreSQL 17, **empty** public schema (no data could be harmed by the initial migration).

## Phase 0 — Foundation & design system
- [x] Expo (TypeScript strict, Expo Router) project, all Section 17 dependencies (see DECISIONS D-002 for substitutions)
- [x] `.gitignore` (secrets ignored **before** first commit), `.env.example`, pre-commit secret scanner (`scripts/check-secrets.js` + Husky), GitHub Actions CI
- [x] Theme tokens exactly per Section 8.1 (`src/theme/colors.ts`), typography (Sora / Inter / Noto Nastaliq Urdu), spacing/radius/motion
- [x] i18n `en` + `ur` with RTL (layout `direction` on root + mirrored directional icons)
- [x] `lib/time.ts` effective-now / Time Machine core + reveal rules, unit-tested
- [x] Full component library (Section 8.10): Icon wrapper, Button, IconButton, FormField, TextField, PasswordInput (Eye/EyeOff), PasswordStrength, PhoneInput, OTPInput, DatePickerField, SelectField, SearchField, TextArea, Chip/ChipGroup, Checkbox, Switch, Slider, Card, ListItem, SectionHeader, Avatar (12 SVG), CircleRing, MemberSeat, LockedAnswerCard, AnswerCard, VoiceRecorder, VoicePlayer, PhotoPicker, PromptCard, ProgressArc/Bar, TimelineItem, BottomSheet, Dialog, Toast, Banner, EmptyState, Skeleton, SegmentedControl, Badge, Divider, ScreenContainer, StateView, ErrorScreen
- [x] `/dev/ui-kit` screen (every component, every state)
- [x] Supabase client (publishable key only), secure-store chunked session storage
- [x] ESLint (blocks direct lucide imports, `Alert.alert`, `any`), Prettier, Jest (39 tests: forms, OTP, password toggle, theme/no-blue/no-hardcoded-colour guards, phone, time, reveal)
- [x] PROGRESS.md, DECISIONS.md
- [x] Metro bundle check passes (`expo export`); bundle verified free of secret values
- [ ] Phase commit

## Phase 1 — Database & backend baseline
- [x] Migrations 0001–0008 (tables, enums, `effective_now()` time machine, RLS, helpers, storage buckets + policies, pgvector, pg_cron job `cs-maintenance`) — **applied to the cloud DB** via `npm run db:apply`
- [x] `circle_member_public` view (photo only after reveal day)
- [x] TS types generated (`npm run db:types` → `src/types/database.ts`)
- [x] `supabase/seed.sql` (6 cities, 120 prompts, 12 cafés, 35 interests, pricing) built by `scripts/build-seed.ts`
- [x] `scripts/seed-demo.ts` (40 `demo_` users, 6 circles, 10 days of answers) and `scripts/remove-demo-data.ts`
- [x] `npm run test:rls` — 27 integration checks pass against the cloud project (hidden-until-answered, non-members, blocks, photo gate, no client insert on responses, no role escalation, time-machine admin only)
- [x] Admin RPCs: `admin_set_time_multiplier`, `admin_reset_time`, `admin_run_matching` (request); matching execution lands in Phase 3
- [x] `scripts/set-secrets.sh`
- Demo logins: `demo_1@circlesync.test` … `demo_40@circlesync.test`, password `Demo-Pass-123!` (demo only; `npm run demo:remove` deletes them).

## Phase 2 — Auth, verification, onboarding, profile
- [x] Auth screens: welcome (hero ring + value copy), sign up (checklist, strength meter, confirm, 3 consents), log in (eye toggle, forgot link), forgot/reset password (deep link), phone → OTP, age gate, terms consent (timestamp stored), Apple/Google buttons (Supabase OAuth; friendly message until configured)
- [x] Selfie capture → private `selfies` bucket → `verifications` row; "under review" state; dev auto-approve flag (`app_config.dev_auto_approve_verification`, seeded ON); staff RPCs `admin_list_verifications` / `admin_review_verification`
- [x] Onboarding wizard (7 steps, progress bar, autosave per step via `save_onboarding_draft`, resume at saved step), `submit_onboarding` RPC with mock embedding (EmbeddingProvider interface)
- [x] "You're in the pool" screen (live count/position), `(main)` tabs shell
- [x] Profile: avatar picker (12 SVG), real photo upload (private until Day 10), reveal-stage preview, language (en/ur + RTL), notifications + quiet hours, security (change password, sign out everywhere, delete account with type-to-confirm), export data
- [x] Root `AuthGate` routing (pure `nextRoute`/`guardRedirect`, unit-tested)
- [x] Verified live against the cloud DB: `npm run test:flow` (17 checks) and `npm run test:rls` (27 checks)
- Not verifiable here (no device/emulator): on-screen visuals/screenshots; phone OTP needs an SMS provider; Apple/Google need provider setup (Founder TODO 4–5).

## Phase 3 — Matching & Circle formation
- [x] Matching engine as a pure, seeded TS module `src/features/matching` (hard filters, pairwise score, group score, greedy + 200-swap search, waiting-time relaxation, backfill, "Why you fit" template) — 15 unit tests
- [x] `scripts/simulate-matching.ts` (`npm run sim:matching`), `scripts/run-matching.ts` (`npm run match:run -- Lahore [--dry]`)
- [x] SQL glue: `match_pool_candidates`, `create_circles_from_groups`, `invite_to_circle`, staff wrappers `admin_get_match_pool` / `admin_apply_matching` / `admin_backfill` / `admin_open_circles` / `admin_get_candidates`
- [x] Admin screens: matching (run → review proposed Circles → create + invite, fill open seats) and verification queue (`/admin`, staff only; promote yourself in `/dev` while `dev_mode` is on)
- [x] Invite flow: animated "Meet your Circle" reveal, seat sheet (shared interests / why you fit), accept / decline with 48h countdown, waiting state, backfill window; activation at ≥5 acceptances (≥4 at the deadline) sets `started_at`, `video_unlocks_at = +30d`, Day-1/2 prompts
- [x] Circle Home: six-seat ring with answered-today segments, Day-N progress arc to the Day-30 unlock, entry to Today
- [x] Founding-waitlist progress UI (pool screen)
- [x] `npm run test:circle` (20 live checks: invites, activation, decline → priority, dissolve)
- Mocked: Claude-written "why you fit" (template fallback until an LLM Edge Function is deployed + `ANTHROPIC_API_KEY`).

## Phase 4 — Daily ritual & reveal engine
- [x] Prompt engine in SQL (`generate_due_prompts`, bank + host rotation + week themes, kinds filtered by day), run lazily via `tick_circle()` on every app open and by pg_cron `run_maintenance()` every 5 min
- [x] Today screen: prompt card, day history chips, text composer (1–1000, counter, draft autosave per prompt), voice (≤60s recorder + waveform + playback), photo (compress ≤1600px + caption), late banner / closed state
- [x] Submit through `submit_response` (server-side moderation + contact-info block) → reveal list with 600ms card reveal + haptics; locked cards carry no content (RLS returns zero rows before you answer)
- [x] Slow reveal: voice from Day 4, photos (answers + profile photos) from Day 10, video answers from Day 20 — enforced in SQL
- [x] Late answers (>24h) tagged quietly, prompts close at 48h
- [x] Rotating Host: see tomorrow's question, swap for a bank option or write your own (`host_prompt_options`, `host_set_prompt`; locked once dropped)
- [x] Dev Time Machine screen (`/dev/time-machine`, admin only): speeds 1×…1 day = 2 min, +1/3/7/30 day jumps, reset
- [x] `npm run test:days` — 243 checks over a 10-day, 6-user simulation (locking/unlocking each day, kinds by day, host rotation, late/closed, photo reveal)

## Phase 5 — Thread, appreciation, notifications
- [x] Circle Thread (FlashList, realtime, optimistic send + retry, reply-to, delete own within 5 min, system messages, voice notes from Day 4)
- [x] Appreciation notes (1 per answer, ≤140, 1 per person per day) from Today; "Notes for you" inbox
- [x] Notification pipeline in SQL (`schedule_prompt_notifications`, `dispatch_notifications` via pg_net → Expo push; preferences, quiet hours, batching; cron `cs-dispatch` every minute), in-app inbox, contextual permission primer, token registration, tap routing
- [x] Per-category toggles (Settings → Notifications)
- [x] `npm run test:thread` — 20 live checks (realtime between two clients, appreciation rules, scheduling, quiet hours)
- Not verifiable here: real push delivery needs an EAS `projectId` and a physical device (Founder TODO).

## Phase 6 — Safety & moderation
- [x] Report sheet (messages, answers, members), block/unblock, pause, step away
- [x] Contact-info blocker on client and server until Day 10
- [x] Held content and reports share one admin queue (dismiss / remove / warn / suspend 7 days / ban); restricted-account screen
- [x] Safety Center: emergency numbers, up to 3 trusted contacts, tips, block list, report history
- [x] `moderate-content` Edge Function for photo answers (written, NOT deployed or run: needs `supabase login` + `ANTHROPIC_API_KEY`)
- [x] `npm run test:safety` — 29 live checks
- Voice answers/notes are not auto-screened (no transcription service); they can be reported.
- `test:thread` realtime check failed once, then passed 3 times in a row.

## Phase 7 — Health, video, Season & meetups
- [x] Circle health (hourly): 48h/72h nudges, quiet-member notice, seat released inside Day 10, health score
- [x] Server Day-25 audio / Day-30 video gate; call room with mic/camera/switch/icebreakers
- [ ] Live calls: the room is a **practice (mock) room**. `livekit-token` is written but not deployed, and the LiveKit native SDK is not installed (needs a dev build)
- [x] Season vote (4 yes), 8-week concierge with 3 slot options, majority vote, confirmation and reminders
- [x] Café directory (list + open in maps), QR or code check-in with 200 m check, reflection, safety pulse
- [x] Activity deck with intensity dial (curated SQL deck; `generate-activity-deck` AI function written, not deployed)
- [x] SOS: flags staff and opens an SMS to trusted contacts with location
- [x] `npm run test:season` — 26 live checks (all 8 weeks)

## Phase 8 — Payments
- [x] `PaymentProvider` with sandbox provider, entitlements, localised pricing, paywall, restore
- [x] Season Pass gate on meetups (SOS and safety never gated); Circle Plus priority matching and extra Seasons
- [x] RevenueCat and Stripe webhook functions (written, not deployed)
- [ ] Real store / card purchases: **not integrated** (no SDK or accounts). Sandbox only.

## Phase 9 — Memory Book, permanent circle, analytics, polish
- [x] Memory Book (consent off by default, appreciated answers, inside jokes, meetup photos, meetups, share as PDF)
- [x] Graduation + permanent vote (4 yes) + monthly Ritual Pack
- [x] PostHog + Sentry wiring (off without keys), `docs/analytics.md`
- [x] Brand icon and splash (`scripts/make-icons.mjs`); en + ur complete (parity test); Android bundle exports
- [x] Static checks: pressables labelled, offline states via StateView, RTL-safe borders
- [ ] On-device performance, screen-reader, RTL and visual pass: **not run** (`docs/QA.md`)
- [x] Thread refetches when the realtime listener is ready (fix for the intermittent `test:thread` failure; 8/8 runs passed afterwards)
- [x] `npm run test:season` — 41 live checks; `npm run db:drift` compares live SQL functions with the migrations

## Phase 10 — Beta release
- [x] EAS profiles (`eas.json`), update channels, store listing draft, privacy / data-safety answers, UGC notes, legal drafts
- [x] Security review (`docs/SECURITY.md`): four problems found and fixed (function grants, delete rules, file erasure, identity columns), rate limits, 90-day media purge
- [x] k6 script and matching benchmark (`load/`), backup/restore doc
- [x] `docs/RUNBOOK.md`, `docs/LAUNCH_CHECKLIST.md`, `docs/API.md`
- [ ] TestFlight / Play builds: **not made** (needs Apple, Google and Expo accounts)
- [ ] k6 load test and restore rehearsal: **not run**

---

## Founder TODO

Numbered, each with the exact action. Nothing here blocks the app from running today (everything is mocked behind interfaces).

1. **Log the Supabase CLI in (optional but recommended).** In your own terminal: `npx supabase login`. Then `npx supabase link --project-ref <SUPABASE_PROJECT_REF>` and from then on `npx supabase db push` / `npx supabase functions deploy <name>` work. Until then: `npm run db:apply` applies migrations over the direct DB connection, and **Edge Functions cannot be deployed** (they are written and unit-tested, but deploying needs the CLI token — or paste them in Dashboard → Edge Functions).
2. **Authentication → Providers → Email**: enable **Email**; for development turn **off** "Confirm email" so sign-up logs in immediately.
3. **Authentication → URL Configuration**: Site URL `circlesync://`; add redirect URLs `circlesync://reset-password`, `circlesync://auth/callback`, and the Expo dev URL printed by `npx expo start` (e.g. `exp://192.168.x.x:8081/--/reset-password`).
4. **Phone OTP**: Authentication → Providers → Phone needs an SMS provider (Twilio / MessageBird / Vonage). Until then email + password works fully; for development add test numbers and codes in that screen (`docs/RUNBOOK.md`).
5. **Apple / Google sign-in**: configure providers in Supabase (Apple Services ID + key; Google OAuth client IDs) and set `EXPO_PUBLIC_GOOGLE_*` / Apple capability in `app.json`. The buttons are wired and show a clear "not configured" toast until then.
6. **Extensions** (Dashboard → Database → Extensions): ensure `vector`, `pg_cron`, `pg_net` are enabled. Migrations attempt this and degrade gracefully (see DECISIONS).
7. **Secrets for Edge Functions**: put values in `.env.secrets` (never paste in chat) then run `bash scripts/set-secrets.sh`. Names: `ANTHROPIC_API_KEY`, `EMBEDDING_API_KEY`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `REVENUECAT_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `EXPO_ACCESS_TOKEN`. Client-safe keys go in `.env.local`: `EXPO_PUBLIC_LIVEKIT_URL`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
8. **Rotate nothing now, but note:** the `.env.secrets` file is open in your editor; it is git-ignored and was never printed or committed.

9. **Before launch:** set `app_config.dev_mode` to `false` (disables `dev_promote_self()`), and `dev_auto_approve_verification` to `false`. Schedule `select public.run_maintenance();` externally if `pg_cron` is not enabled.

10. **Push delivery:** run `npx eas init` (creates `extra.eas.projectId` in `app.json`) and test on a physical device; add FCM credentials for Android (`npx eas credentials`).

11. **Photo moderation:** `npx supabase login`, add `ANTHROPIC_API_KEY` to `.env.secrets`, run `scripts/set-secrets.sh`, then `npx supabase functions deploy moderate-content --no-verify-jwt` and schedule it (it requires the secret key in the `apikey` header).
12. **Helplines:** verify the emergency numbers in `src/features/safety/emergency.ts` for your launch country and add a local crisis line.

13. **Live calls:** create a LiveKit project, add `LIVEKIT_URL/API_KEY/API_SECRET` to `.env.secrets`, run `scripts/set-secrets.sh`, deploy `livekit-token`, add `@livekit/react-native` in an EAS dev build and return a `livekit` session from `src/features/video/provider.ts`.
14. **Cafés:** verify the seeded cafés exist and agree to take part, add their `lat`/`lng` (turns on the geofence), and print each QR from Admin → Café check-in codes.

15. **Real payments:** create RevenueCat + Stripe (or local gateway) accounts, implement them behind `src/features/payments/provider.ts`, add the webhook secrets, deploy `revenuecat-webhook` and `stripe-webhook`, then set `app_config.payments_mock` to `false`. Verify current Apple/Google policy for paying a Season Pass outside IAP.

16. **Analytics / crash reports:** add `EXPO_PUBLIC_POSTHOG_KEY` and `EXPO_PUBLIC_SENTRY_DSN` to `.env.local`; create the funnels in `docs/analytics.md`.

17. **Urdu review:** have a native speaker read `src/i18n/ur.json` (written by the AI).

18. **Beta builds:** create Apple Developer, Google Play and Expo accounts, then follow "Builds and updates" in `docs/RUNBOOK.md`.

19. **Legal and stores:** have `docs/legal/*` reviewed, publish them, set a support email, and add a web account-deletion page.

20. **Retention:** run `npm run media:purge -- --apply` on a weekly schedule.

21. **Before production:** prefer a fresh Supabase project built from the migrations; see the open risks in `docs/SECURITY.md`.


## Destructive-operation log (live cloud database)

- 2026-12-16: removed four leftover test accounts created by the test scripts; `0020` re-created ten foreign keys (no rows changed).

_No destructive operations have been run on schema/data except `demo:remove` (deletes only `is_demo` rows; ran once to verify, then re-seeded). Any `drop`, `truncate`, storage-bucket deletion, or `demo:remove` execution is recorded here before it runs._

## Destructive operations on the cloud DB

- 2026-12-16 (switch to US data, user request): removing all demo users/circles (`npm run demo:remove`), then deleting the non-US cities (Lahore, Karachi, Islamabad, London, Dubai, Toronto), their cafés and matching-run rows, the PKR pricing rows and the `cricket` interest. Checked first: no non-demo profile or circle referenced any of them.
