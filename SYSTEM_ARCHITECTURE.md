# System architecture

```
Expo app (React Native, Expo Router)
  |  supabase-js, publishable key only
  v
Supabase
  Auth ......... email/password, Google; sessions in Keychain/Keystore
  Postgres ..... tables with Row Level Security; business rules in SQL functions (RPC)
  Storage ...... private buckets, signed URLs
  Realtime ..... chat, notifications, Table Talk, call signalling
  pg_cron ...... expiry of events and Table Talks, purges, reminders
  Edge Functions AI providers, broadcast fan-out, push, invitation pages
```

## How the master prompt's server terms map
| Master prompt | Here |
|---|---|
| REST `/api/v1/*` | Postgres RPC functions (and Edge Functions for anything calling the outside world). The contract is listed in `docs/API.md`. |
| Response envelope | supabase-js `{ data, error }`; RPC errors carry a stable code in `message` and the field name in `details`. |
| Authorization policies | RLS policies plus checks inside `security definer` functions. |
| Transactions and row locks | Inside SQL functions (`select ... for update`). |
| Laravel Reverb | Supabase Realtime. |
| Queue workers | Job tables drained by Edge Functions, triggered by pg_cron / pg_net. |
| Scheduler | pg_cron. |

## Rules
- Clients never write business tables directly: writes go through functions that validate and authorize.
- Another person's data is only returned by functions that apply blocking and privacy settings.
- Exact coordinates, addresses, dates of birth and selfies never leave their owner (selfies: admins only).
- `APP_NAME` comes from `src/config/brand.json` (env `APP_NAME` overrides).

## Layout
```
app/                 screens (auth, onboarding, main, invite, legal, dev)
src/components/ui/   design system
src/features/<name>/ api, schemas, components, tests
src/theme/           the only place colours exist
src/i18n/            generated from scripts/i18n/strings.tsv
supabase/migrations/ schema, functions, policies
supabase/functions/  Edge Functions (workers, push, AI, invite landing)
supabase/seed.sql    reference data
scripts/             backup, local database, tests, tooling
```
