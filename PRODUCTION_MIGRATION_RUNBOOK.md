# Production migration runbook

**Status: do not run yet. The new cloud project is created; migrations run after the whole project is complete. Nothing on the cloud has been changed.**

The current cloud project still holds the old CircleSync schema. The Tribeo app cannot work against it. There are two ways forward.

| | A. New Supabase project (recommended) | B. Reuse the current project |
|---|---|---|
| Old data | Stays where it is, untouched | Permanently removed |
| Rollback | Point `.env.local` back | Restore from backup |
| Work | Create project, run 11 files | Backup, wipe, run 11 files |

The migrations have been tested from an empty database on local PostgreSQL 17 with stand-ins for Supabase's `auth` and `storage`. They have **not** yet run on real Supabase, so run them on an empty or staging project first.

## A. New project
1. Create a project on supabase.com.
2. SQL Editor: run these one at a time, in order, stopping at the first error:
   every file in `supabase/migrations/` in name order (`0001_foundation.sql` first), then `supabase/seed.sql`.
3. Put the new URL, publishable key, project ref and database password in `.env.local`, and the secret key in `.env.secrets`.
4. Configure authentication (below) and run the checks.

## B. Reuse the current project (destructive)
1. **Approval.** Reply in writing that the old data may be deleted, and record that in `PROGRESS.md`.
2. **Maintenance.** Turn off new sign-ups and stop giving out old builds.
3. **Backup.** `npm run db:backup`, then check that `backups/<time>/manifest.json` shows non-zero row counts. It saves public tables, auth accounts and storage files. It does not save functions or policies; those are in git at tag `circlesync-final` (`legacy/supabase/`). The folder holds personal data and password hashes: keep it private.
4. **Wipe.** The wipe script is deliberately not written yet. After approval it will be written, shown to you, and run once. It removes the old `public` and `private` schemas, old scheduled jobs, old Edge Functions and, only if you also agree, old accounts and files.
5. **Migrate.** As in A.2.
6. **Rollback.** Restore the Supabase dashboard backup if your plan has one; otherwise create a new project, apply `legacy/supabase/` and reload the JSON files from step 3.

## Authentication settings (both options)
- Email provider on, "Confirm email" on.
- The "Confirm signup" email template must include `{{ .Token }}` so the 6-digit code reaches the user.
- Redirect URL: `tribeo://auth/callback`.
- Google provider with your OAuth client ID and secret (entered in the dashboard only).

## Checks
1. Database > Tables: every `public` table shows RLS enabled.
2. Database > Extensions: `pg_cron` is on and the job `tribeo-purge-accounts` exists.
3. Storage: private buckets `photos` and `selfies`.
4. In the app: sign up, enter the code, finish onboarding.
