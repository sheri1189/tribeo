# Phase 8 Audit — Table Talk

Audited and updated against `MASTER_PROJECT_PROMPT.md` (Sections 4, 5, 6.21, 16, 17), `DECISIONS.md`, and `DATABASE_SCHEMA.md`.

| Item | Status | Files checked |
|---|---|---|
| Create form 6.21 (category, venue name, location with map pin and current-location shortcut, start time, end time, expiry, message max 160 + counter, audience, capacity, manual approval, "Broadcast now" button) | partial | `app/(main)/table-talk/new.tsx`, `src/components/form/PlaceField.tsx`, `src/components/form/WhenField.tsx`, `src/components/ui/TextArea.tsx`, `src/components/ui/ChipGroup.tsx`, `supabase/migrations/0017_table_talk_complete.sql`, `DECISIONS.md` |
| Audience types (all eligible, nearby radius, friends, selected Tribes, selected communities, selected interests; de-duplicated; opt-outs and blocks excluded) | complete | `supabase/migrations/0017_table_talk_complete.sql`, `app/(main)/table-talk/new.tsx` |
| Publish pipeline (row saved, broadcast job queued and processed in chunks outside request, realtime event, notification rows, push) | complete | `supabase/migrations/0017_table_talk_complete.sql`, `supabase/functions/table-talk-broadcast/index.ts`, `src/features/tabletalk/push.ts`, `src/lib/useLive.ts` |
| Table Talk feed screen with remaining time and active status | complete | `app/(main)/(tabs)/table-talk.tsx`, `src/features/tabletalk/TableTalkCard.tsx`, `src/features/tabletalk/model.ts`, `src/components/List.tsx`, `supabase/migrations/0017_table_talk_complete.sql` |
| Recipient actions (view details, interested, join, decline/hide, directions, contact creator if permitted) | complete | `app/(main)/table-talk/[id].tsx`, `supabase/migrations/0017_table_talk_complete.sql` |
| Capacity and manual approval enforced in a transaction/locking RPC (no overbooking, no duplicate joins) | complete | `supabase/migrations/0017_table_talk_complete.sql`, `supabase/migrations/0005_events_tabletalk.sql` |
| Auto-end at end/expiry time (pg_cron or equivalent) and manual "End now"; statuses Active, Ended, Expired, Cancelled; stops notifications; notifies joined and interested users; history kept | complete | `supabase/migrations/0017_table_talk_complete.sql`, `app/(main)/table-talk/[id].tsx` |
| Dashboard/analytics screen with aggregated counts only (total, active, completed, expired, reached, views, interests, confirmed) | complete | `app/(main)/table-talk/dashboard.tsx`, `app/(main)/(tabs)/table-talk.tsx`, `supabase/migrations/0017_table_talk_complete.sql`, `src/components/ui/StatTile.tsx` |
| RLS policies on all `table_talk` tables | complete | `supabase/migrations/0007_security.sql`, `supabase/migrations/0017_table_talk_complete.sql`, `scripts/db/db.test.ts` |
| Loading, empty, error and offline states; light and dark theme; all strings in i18n files (English + Urdu); US-style sample data | complete | `app/(main)/(tabs)/table-talk.tsx`, `app/(main)/table-talk/new.tsx`, `app/(main)/table-talk/[id].tsx`, `app/(main)/table-talk/dashboard.tsx`, `src/features/tabletalk/TableTalkCard.tsx`, `src/theme/colors.ts`, `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/i18n/strings.tsv`, `scripts/db/demo.ts` |

## Notes

- **Form 6.21 (`partial`)**: All form fields, category chips, `expires_at` auto-end field, 160-character counter, searchable interest picker, live estimated reach preview, capacity placeholder, and manual approval switch are implemented. Interactive map pin selection remains deferred until a maps key and development build exist per `DECISIONS.md` #15 (`PlaceField` provides the current-location GPS shortcut and city fallback).
- **Publish pipeline (`complete`)**: `broadcast_table_talk` queues `table_talk_broadcast_jobs` without fan-out inside the request; `private.process_table_talk_broadcasts` (via `pg_cron` and `supabase/functions/table-talk-broadcast/index.ts`) processes recipients in chunks, inserts `notifications` and `notification_delivery_logs` push jobs, and dispatches Expo Push notifications; `table_talks`, `table_talk_participants`, and `table_talk_analytics` are published to `supabase_realtime`. Device push token delivery requires FCM/APNs credentials and a development build as noted in `PROGRESS.md`.
- **Verification**: Code and migrations were written without running typecheck, lint, tests, or local migrations (pending explicit request).
