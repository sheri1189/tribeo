# CircleSync — PROGRESS

> Resume with: **"Continue from PROGRESS.md"**. Source of truth: `CIRCLESYNC_PRD_AND_BUILD_BLUEPRINT.md`. Decisions: `DECISIONS.md`.
> Rule: each phase ends with `npm run typecheck && npm run lint && npm test`, the Section 8.12 polish checklist, a tick here, and a commit `phase-N: <summary>`.

## Status

| Phase | State |
|-------|-------|
| 0 Foundation & design system | in progress |
| 1 Database & backend baseline | not started |
| 2 Auth, verification, onboarding, profile | not started |
| 3 Matching & Circle formation | not started |
| 4 Daily ritual & reveal engine | not started |
| 5 Thread, appreciation, notifications | not started |
| 6 Safety & moderation | not started |
| 7 Health, video, Season & meetups | not started |
| 8 Payments & monetization | not started |
| 9 Memory Book, permanent circle, analytics, polish | not started |
| 10 Beta release | not started |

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
- [ ] Migrations 0001+ per Section 11 (tables, enums, `effective_now()` with time machine, RLS, helper functions, storage buckets + policies, pgvector, pg_cron where available)
- [ ] `circle_member_public` view (photo only after reveal day)
- [ ] Apply to cloud DB, generate TS types
- [ ] `supabase/seed.sql` (cities, 150 prompts, 12 cafés, interests catalog)
- [ ] `scripts/seed-demo.ts` (40 `demo_` users, 6 circles, 10 days of answers, flagged `is_demo`) and `scripts/remove-demo-data.ts`
- [ ] RLS test suite proving: no read of others' answers before answering, blocks invisible, non-members blocked, photo hidden before Day 10
- [ ] Admin RPCs: `admin_set_time_multiplier`, `admin_run_matching`
- [ ] `scripts/set-secrets.sh`

## Phase 2 — Auth, verification, onboarding, profile
- [ ] Welcome, sign-up (checklist, strength, confirm), log-in, forgot/reset, phone OTP, age gate, terms consent
- [ ] Apple / Google sign-in (behind provider; needs Founder TODO)
- [ ] Selfie capture + private upload + "under review" + dev auto-approve
- [ ] Onboarding wizard (8 steps, autosave, resume)
- [ ] Profile screen (12 avatars, reveal preview, settings)
- [ ] `submit_onboarding` RPC + `embed-profile` function (mock embedding fallback)

## Phase 3 — Matching & Circle formation
- [ ] Pure TS `matching/` module + tests (deterministic, seeded)
- [ ] `matching-run` Edge Function; `scripts/simulate-matching.ts`
- [ ] Circle reveal animation, accept/decline (48h), backfill <5
- [ ] Circle Home (six seats, day counter, Day-30 ring)
- [ ] "Why you fit" (LLM client with template fallback)
- [ ] Founding waitlist progress UI

## Phase 4 — Daily ritual & reveal engine
- [ ] `prompt-drop` + `generate-prompt` (bank + AI personalisation + host rotation)
- [ ] Today screen + composer (text / voice / photo), draft autosave
- [ ] Submit → RLS unlock → reveal carousel
- [ ] Locked cards leak nothing (verified by test)
- [ ] Slow-reveal rules, late answers, 48h expiry, Host UI

## Phase 5 — Thread, appreciation, notifications
- [ ] Thread (realtime, FlashList, optimistic send, replies, system messages)
- [ ] Appreciation notes + inbox
- [ ] Push pipeline (tokens, `notifications`, dispatcher, quiet hours, batching)
- [ ] Per-category toggles

## Phase 6 — Safety & moderation
- [ ] Report / Block / Leave / Pause flows
- [ ] `moderate-content` (rules + LLM triage fallback)
- [ ] Contact-info blocker (client + server) until Day 10
- [ ] Safety Center (trusted contacts, tips, emergency numbers)
- [ ] Minimal admin (verifications, reports, matching, time machine, ban)

## Phase 7 — Health, video, Season & meetups
- [ ] `health-check` (nudges, ghosts, backfill, min-4)
- [ ] LiveKit token function + Video Room (mock room when keys absent) + Day-25 countdown
- [ ] Season vote
- [ ] Café directory + `season-concierge` + voting + reminders
- [ ] QR + geofence check-in, reflection, safety pulse
- [ ] `generate-activity-deck` + deck UI
- [ ] SOS to trusted contacts

## Phase 8 — Payments
- [ ] `PaymentProvider` interface + mock + RevenueCat + Stripe adapters
- [ ] Paywalls, restore, regional pricing table
- [ ] Entitlement gates; webhooks
- [ ] Café `offer` on meetup cards

## Phase 9 — Memory Book, permanent circle, analytics, polish
- [ ] Memory Book + export
- [ ] Graduation + permanent vote + Ritual Pack
- [ ] Analytics (PostHog interface) + Sentry interface, `docs/analytics.md`
- [ ] Perf / a11y / offline pass, `docs/QA.md`
- [ ] en + ur complete

## Phase 10 — Beta release
- [ ] EAS profiles, OTA channel, store metadata
- [ ] Security checklist, k6 load script, backup/restore doc
- [ ] `docs/RUNBOOK.md`, `docs/LAUNCH_CHECKLIST.md`, `docs/API.md`

---

## Founder TODO

Numbered, each with the exact action. Nothing here blocks the app from running today (everything is mocked behind interfaces).

1. **Log the Supabase CLI in (optional but recommended).** In your own terminal: `npx supabase login`. Then `npx supabase link --project-ref <SUPABASE_PROJECT_REF>` and from then on `npx supabase db push` / `npx supabase functions deploy <name>` work. Until then: `npm run db:apply` applies migrations over the direct DB connection, and **Edge Functions cannot be deployed** (they are written and unit-tested, but deploying needs the CLI token — or paste them in Dashboard → Edge Functions).
2. **Authentication → Providers → Email**: enable **Email**; for development turn **off** "Confirm email" so sign-up logs in immediately.
3. **Authentication → URL Configuration**: Site URL `circlesync://`; add redirect URLs `circlesync://reset-password`, `circlesync://auth/callback`, and the Expo dev URL printed by `npx expo start` (e.g. `exp://192.168.x.x:8081/--/reset-password`).
4. **Phone OTP**: Authentication → Providers → Phone needs an SMS provider (Twilio / MessageBird / Vonage). Until then email + password works fully; the phone flow shows the OTP UI and uses the dev code path documented in `docs/RUNBOOK.md`.
5. **Apple / Google sign-in**: configure providers in Supabase (Apple Services ID + key; Google OAuth client IDs) and set `EXPO_PUBLIC_GOOGLE_*` / Apple capability in `app.json`. The buttons are wired and show a clear "not configured" toast until then.
6. **Extensions** (Dashboard → Database → Extensions): ensure `vector`, `pg_cron`, `pg_net` are enabled. Migrations attempt this and degrade gracefully (see DECISIONS).
7. **Secrets for Edge Functions**: put values in `.env.secrets` (never paste in chat) then run `bash scripts/set-secrets.sh`. Names: `ANTHROPIC_API_KEY`, `EMBEDDING_API_KEY`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `REVENUECAT_WEBHOOK_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `EXPO_ACCESS_TOKEN`. Client-safe keys go in `.env.local`: `EXPO_PUBLIC_LIVEKIT_URL`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
8. **Rotate nothing now, but note:** the `.env.secrets` file is open in your editor; it is git-ignored and was never printed or committed.

(Items for later phases — LiveKit project, RevenueCat/Stripe products, Apple/Google developer accounts, EAS project — are appended as those phases land.)

## Destructive-operation log (live cloud database)

_No destructive operations have been run. Any `drop`, `truncate`, storage-bucket deletion, or `demo:remove` execution is recorded here before it runs._
