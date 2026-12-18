# Phase 9 Audit — Notifications and Calls

Audited against `MASTER_PROJECT_PROMPT.md` Sections 17 and 18 and form 6.24, then implemented on `phase9-wip`. Cloud Supabase was not touched; database verification used the local embedded Postgres harness.

| Item | Status | Files |
|---|---|---|
| Notification bell with unread count and app badge | complete | `src/features/notifications/NotificationBell.tsx`, tab headers in `app/(main)/(tabs)/`, `app/(main)/menu.tsx` |
| Grouped inbox, mark read, mark all read, delete confirmation, offset pagination, deep links | complete | `app/(main)/notifications.tsx`, `src/features/notifications/model.ts`, `src/lib/rpc.ts`, `supabase/migrations/0027_phase9_notifications_calls.sql`, `supabase/migrations/0028_phase9_completion.sql` |
| Realtime notification delivery | complete | `src/lib/useLive.ts`, notification bell/inbox, migrations `0014`, `0027`, `0028` |
| Section 17 types created through `private.notify`: friend, follower, message/group, Tribe, event, referral, Table Talk, system, call incoming/missed | complete | migrations `0011`–`0017`, `0020`, `0024`–`0028`; copy in `src/i18n/en.json`, `src/i18n/ur.json`, `supabase/functions/deliver-notifications/index.ts` |
| Settings form 6.24: 9 categories × push/in-app/email, sound toggle/picker, quiet hours/timezone, muted chats/Tribes | partial | `app/(main)/notification-settings.tsx`, `src/features/notifications/model.ts`, migrations `0006`, `0027`, `0028`. Custom sound names are saved, but no custom sound files are bundled yet, so the worker sends the default sound until the founder adds and registers the files. |
| Server preferences, quiet-hours deferral, muted/blocked suppression, de-duplication | complete | `private.notify`, delivery claim/mark RPCs in migration `0028`; tests in `scripts/db/phase9.test.ts` |
| Expo push registration, foreground/background/killed tap routing, retries/backoff, claiming, receipts, invalid-token cleanup | complete | `src/features/notifications/push.ts`, `app/(main)/_layout.tsx`, `supabase/functions/deliver-notifications/index.ts`, migration `0028` |
| Scheduled push/email delivery | partial | Client mutations trigger `deliver-notifications`; the function accepts an authenticated user, service-role bearer, or `x-cron-secret`. A one-minute pg_cron/pg_net or external cron job still has to be enabled by the founder on cloud Supabase. See `FOUNDER_TODO.md`. |
| Resend email adapter, graceful without key/from address | complete | `supabase/functions/deliver-notifications/index.ts`, migration `0028`. Missing Resend configuration defers email without consuming attempts. |
| Push/email copy localization | partial | In-app copy is English + Urdu. Server push/email copy is English only because recipient locale is not stored for the worker. |
| WebRTC voice/video dependency and Expo plugin | complete | `package.json`, `app.config.js`, `src/features/calls/webrtc.ts`, `expo-dev-client` |
| Server-validated call state: participants only, blocked users, caller/callee busy, ring timeout, missed/cancelled, heartbeat/stale-active expiry | complete | migration `0028`; tests in `scripts/db/phase9.test.ts` |
| Private realtime signaling authorization and payload validation | complete | `src/features/calls/useCallEngine.ts`, Realtime Authorization policies in migration `0028` |
| Incoming/in-call screens, mute, camera, switch camera, speaker, duration, end, vibration, joined state | complete | `app/(main)/call.tsx`, `src/features/calls/IncomingCallWatcher.tsx`, `src/features/calls/useCallEngine.ts` |
| Reconnection, peer cleanup, group calls up to 8 | partial | Mesh WebRTC supports up to 8 with ICE restart and peer pruning. There is no SFU, so large video calls use more device CPU/bandwidth and need real-device QA. |
| Call history with pagination and explicit callback | complete | `app/(main)/calls.tsx`, `call_history` in migration `0028` |
| STUN/TURN from environment and `ice-servers` function | complete | `supabase/functions/ice-servers/index.ts`, `src/features/calls/model.ts`, `src/lib/env.ts`, `.env.example` |
| Push-wake incoming calls | partial | High-priority Expo push, Android `calls` channel, deep link, and in-app watcher are implemented. Native iOS CallKit/PushKit VoIP and Android full-screen-intent presentation are not implemented; a killed app receives a high-priority notification rather than the system call UI. |
| English + Urdu i18n | complete | `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/i18n/strings.tsv`, notification model tests |
| Indigo light/dark theme, loading/empty/error/offline states | complete | `src/theme/colors.ts`, Phase 9 screens, shared `List`, `StateView`, `Screen`, `OfflineBanner` |
| US-style sample data | complete | `scripts/db/demo.ts`: Austin/Seattle/Chicago/Denver/New York people, message notification, completed and missed calls, muted chat, America/Chicago quiet hours, system announcement |
| DB and unit tests | complete | `scripts/db/phase9.test.ts`, `src/features/notifications/__tests__/model.test.ts` |
| External Expo/FCM/APNs/Resend/TURN/development-build setup | partial | Code and `FOUNDER_TODO.md` are ready; real credentials, coturn hosting, EAS project creation, and real-device QA remain founder actions. |
