# Project audit (17 Dec 2026)

## What was here
A different product, "CircleSync": fixed six-person circles with a daily prompt, built with Expo and Supabase.
It is preserved at git tag `circlesync-final` (commit `477b82f`). Nothing of it is required by Tribeo.

| Area | Found |
|------|-------|
| Mobile | Expo SDK 58, React Native 0.88, React 19, TypeScript strict, Expo Router. No `android/` or `ios/` folders (managed; EAS builds). |
| Backend | Supabase cloud: Postgres, Auth, Storage, Realtime, 5 Edge Functions, pg_cron, pg_net, vector. No Laravel, no other server. |
| Database | 35 public tables, 25 migrations; 42 auth users (40 demo, 2 others), 982 rows, 1 stored file. |
| Auth | Email/password, phone OTP, Apple, Google. |
| Build config | `eas.json` with development, preview (APK) and production profiles. No signing keys in the repo and no EAS project id. |
| CI | GitHub Actions: secret scan, typecheck, lint, tests. Husky secret scan before commit. |
| Push | `expo-notifications` configured; no FCM/APNs credentials. |

## Reused
EAS profiles, CI, lint/test setup, secret scanning, UI components (re-themed), form wiring
(`FormField`, `useAppForm`), theme switching, i18n setup, secure session storage, image compression.

## Replaced or removed
All screens and features of the old product, its migrations, seeds, Edge Functions, database scripts and legal
drafts (kept under `legacy/` or in git history), phone OTP and Apple sign-in, the pink theme, five-language
translations (now English and Urdu), and unused packages (libphonenumber, local authentication, print, PostHog, Supabase CLI).

## Database safety
The Supabase project in `.env.local` is treated as **production**. It has not been modified.
A data backup was written to `backups/` (git-ignored; contains personal data and password hashes).
All schema work runs on a local Postgres. See `PRODUCTION_MIGRATION_RUNBOOK.md`.

## Constraints of this machine
No Docker, `psql` or Supabase CLI, so `supabase db reset` cannot run. A real PostgreSQL 17 is started from
npm (`embedded-postgres`) with minimal stand-ins for Supabase's `auth` and `storage` schemas.
