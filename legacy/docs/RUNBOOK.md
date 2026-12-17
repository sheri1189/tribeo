# Runbook

## Run the app

```bash
npm install
cp .env.example .env.local     # fill in EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npx expo start
```

`.env.local` (also holds `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`) and `.env.secrets` (`SUPABASE_SECRET_KEY` and third-party secrets) are git-ignored. Never put a secret behind `EXPO_PUBLIC_`.

In Supabase: enable Email sign-in and, for development, turn off "Confirm email".

## Demo flow

1. `npm run seed:demo` creates `demo_1@circlesync.test` … `demo_40@circlesync.test` (password `Demo-Pass-123!`) in six Circles.
2. Log in as a demo user to see Today, chat and Circle Home.
3. To see the whole path with a new account: sign up, onboard, then as staff run Admin → Matching.
4. **Become staff (development only):** Me → Developer tools → "Promote me to admin". Works while `app_config.dev_mode` is true.
5. **Time Machine:** Developer tools → Time Machine. Jump days to reach reveals, Day 30 video and the Season.

Remove all demo data with `npm run demo:remove`.

## Database

| Command | What it does |
|---|---|
| `npm run db:apply` | applies new files in `supabase/migrations` over the direct connection |
| `npm run db:apply -- --seed` | the same, then loads cities, prompts, cafés, interests and prices (needed once on a new project) |
| `npm run db:types` | regenerates `src/types/database.ts` |
| `npm run db:drift` | checks live SQL functions match the migration files |
| `npm run audit:security` | checks RLS, function grants and delete rules |
| `npm run media:purge` | lists media past the 90-day retention; `-- --apply` deletes it |

If a direct connection is not possible, paste `supabase/manual/all_migrations.sql` into Dashboard → SQL Editor.

Rules for new migrations:
- Never edit a migration that has been applied; add a new file.
- A new function is **not** callable from the app until you `grant execute … to authenticated` and add it to `scripts/security-allowlist.json`.

`db:drift` compares functions only. It does not compare tables, columns, policies or triggers.

## Scheduled jobs (pg_cron)

| Job | When | Purpose |
|---|---|---|
| `cs-maintenance` | every 5 min | invites, prompts, milestones, paused members, notification scheduling |
| `cs-dispatch` | every minute | sends due push notifications |
| `cs-safety` | every 5 min | lifts expired suspensions |
| `cs-health` | hourly | Circle health and nudges |
| `cs-season` | every 5 min | Season scheduling |
| `cs-rituals` | daily | monthly Ritual Packs |

Check them: `select jobname, schedule, active from cron.job;` and `select * from cron.job_run_details order by start_time desc limit 20;`

## Edge Functions

Written, **not deployed**. After `npx supabase login` and filling `.env.secrets`:

```bash
bash scripts/set-secrets.sh
npx supabase functions deploy moderate-content --no-verify-jwt
npx supabase functions deploy generate-activity-deck --no-verify-jwt
npx supabase functions deploy livekit-token
npx supabase functions deploy revenuecat-webhook --no-verify-jwt
npx supabase functions deploy stripe-webhook --no-verify-jwt
```

`moderate-content` and `generate-activity-deck` expect the secret key in the `apikey` header; schedule or call them from a trusted server only.

## Phone sign-in during development

Without an SMS provider no code is sent. Supabase can accept fixed test numbers: Authentication → Providers → Phone → test phone numbers and codes. Email sign-in needs none of this.

## Staff tasks

- **Reports:** Admin → Reports (dismiss, remove, warn, suspend 7 days, ban).
- **Verifications:** Admin → Verifications.
- **Matching:** Admin → Matching, or `npm run match:run -- "New York" --dry`.
- **Cafés:** Admin → Café check-in codes.

## Builds and updates

```bash
npx eas init                  # once
npx eas update:configure      # once, adds the update URL
npx eas env:create            # add each EXPO_PUBLIC_* value per environment; .env.local is not uploaded
npx eas build --profile preview --platform android
npx eas update --channel preview --message "fix"
```

Over-the-air updates only reach builds with the same native fingerprint. Source-map upload to Sentry is off (`SENTRY_DISABLE_AUTO_UPLOAD`); to turn it on, set the Sentry organisation, project and auth token and remove that variable.

## When something breaks

| Symptom | Check |
|---|---|
| "permission denied for function" | the function is missing from the grants and allowlist |
| Account deletion fails | `npm run audit:security` (foreign keys), then storage errors in the Supabase logs |
| No push | EAS `projectId`, a physical device, `cs-dispatch` run history |
| No daily question | `cs-maintenance` run history; `app_config.time_machine` not left accelerated |
| Chat not live | Database → Publications includes `circle_messages` |
