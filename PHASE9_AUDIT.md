# Phase 9 Audit — Notifications and Calls

Audited against `MASTER_PROJECT_PROMPT.md` (Section 6.24, Section 17, Section 18, Section 24), `DECISIONS.md`, and `AUDIT_PHASES_1_TO_8.md`.

| Item | Status | Files checked |
|---|---|---|
| Notification inbox screen & header bell icon with unread count badge | missing | `app/(main)/(tabs)/index.tsx`, `app/(main)/menu.tsx`, `src/features/social/` |
| Realtime delivery of notifications (`supabase_realtime`) | partial | `supabase/migrations/0014_messaging.sql`, `supabase/migrations/0007_security.sql` |
| Section 17 notification types across earlier phases & `private.notify` | partial | `supabase/migrations/0011_discovery.sql`, `supabase/migrations/0012_friends.sql`, `supabase/migrations/0013_tribes.sql`, `supabase/migrations/0014_messaging.sql`, `supabase/migrations/0015_events.sql`, `supabase/migrations/0017_table_talk_complete.sql`, `supabase/migrations/0024_phase6_tribes_messaging.sql`, `supabase/migrations/0025_phase7_events.sql` |
| Notification settings screen (form 6.24) & server quiet hours / category prefs / sound / muted lists / deduplication | partial | `supabase/migrations/0006_notifications_ai_safety.sql`, `supabase/migrations/0017_table_talk_complete.sql`, `app/(main)/menu.tsx` |
| Push registration, `notification_delivery_logs` worker (Expo Push/FCM/APNs, retries, invalid token removal), killed/background/foreground handlers & deep links | partial | `src/features/tabletalk/push.ts`, `supabase/functions/table-talk-broadcast/index.ts`, `app/(main)/(tabs)/table-talk.tsx` |
| Email delivery adapter (Resend) via queued jobs in `notification_delivery_logs` | missing | `supabase/migrations/0006_notifications_ai_safety.sql`, `supabase/migrations/0017_table_talk_complete.sql` |
| Real WebRTC voice & video calling (`react-native-webrtc`, Expo config plugin), 1:1 & group calls (up to 8), Supabase Realtime signaling, `call_sessions` / `call_participants` transactional RPCs | missing | `package.json`, `app.config.js`, `supabase/migrations/0004_tribes_messaging.sql`, `supabase/migrations/0007_security.sql`, `app/(main)/chat/[id].tsx` |
| Incoming / active call screens, permissions, mute/camera/switch/speaker/duration, reconnection & stream cleanup, incoming call push wake, call history screen, STUN/TURN config | missing | `app/(main)/chat/[id].tsx`, `app/(main)/(tabs)/messages.tsx`, `.env.example`, `FOUNDER_TODO.md` |
| English + Urdu i18n, indigo light/dark theme tokens, loading/empty/error/offline states, DB tests | partial | `src/i18n/en.json`, `src/i18n/ur.json`, `scripts/db/` |
