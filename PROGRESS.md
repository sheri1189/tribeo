# Tribeo progress (branch v2-social; old app: tag circlesync-final)

Done: 1 docs/rebrand · 2 database · 3 auth/onboarding · 4 discover · 5 friends/invites
Done: 6 tribes and messaging · 7 events · 8 table talk · 9 notifications and calls · 10 settings/planner/safety (phase9-wip)
Phase 1 (Audit & Rebrand): verified core docs, created FOUNDER_TODO.md, removed legacy tab-icon/sms-otp leftovers, and aligned APP_NAME and schema/architecture docs.
Phase 2 (Database): added user_consents_log (0018), full Phase 2 audit fixes (0020: 36 FK/query indexes, check constraints, touch triggers, per-user notification_preferences defaults, row locks in invitation/event/referral/tribe RPCs), notification_defaults seeder, US demo seed, and DATABASE_SCHEMA.md.
Phase 3 (Auth & Onboarding): added active session management (0019 + account.tsx), drag-to-reorder photos, MapPicker (OSM tiles) on location step, live username check badge, searchable languages, slider helpers, and Urdu i18n.
Phase 4 (Profiles & Discover): fixed recommender fallback weight & recommendation caching (0022), rebuilt filters 6.14 (sliders, hobbies, searchable interests, 24h/7d switch), added Discover friend-request & not-interested actions, profile edit shortcut, and Urdu i18n.
Phase 5 (Social, Contacts & Invitations): added Meta/contact consent & OAuth adapters (0023, meta-oauth, contacts.tsx), invite-page Edge Function & signup attribution, mutual friends sheet, real-time friends updates, menu wiring, and Urdu i18n.
Phase 6 (Tribes & Messaging): added group-add & messaging privacy controls, full-history message search, cursor pagination, Tribe sharing (events & Table Talks), group editing, file/voice UX, real-time updates (0024), and Urdu i18n.
Phase 7 (Events): integrated OSM MapPicker with fuzzed coordinates in PlaceField, completed form 6.19/6.20, community/friend sharing, referral decision notes, host roster & cancellation reasons, auto-expiry/realtime (0025), and Urdu i18n.
Phase 8 (Table Talk): completed OSM MapPicker integration via PlaceField, enforced server-side fuzzed coordinates (0026), updated PHASE8_AUDIT.md and AUDIT_PHASES_1_TO_8.md (all Phases 1–8 audited and implemented).
Phase 9 (Notifications and Calls): completed inbox/bell/realtime, form 6.24 settings, server preferences/quiet-hours deferral/dedupe, Expo push claiming/retry/receipts, Resend deferral without a key, private WebRTC signaling, participant-only call RPCs with blocked/busy/timeout/missed/history/group cap 8, ICE/TURN function, English + Urdu strings, US demo notification/call data, and Phase 9 DB/Jest tests in migrations 0027–0028. Follow-up completion added recipient-locale English/Urdu push/email copy, generated bundled custom sounds with Android per-sound channels, iOS CallKit/PushKit VoIP with APNs sender and Expo fallback, and Android CallKeep/Telecom system call UI (migration 0029). Final completion added direct FCM data-message wake with Notifee full-screen call notification for killed Android apps, pg_cron/pg_net delivery scheduling in migration 0030, adaptive mesh video profiles for group scaling, and `npm run check:phase9` founder-setup verification. Code is 100% complete for Phase 9; only founder accounts/credentials, cloud enablement, coturn hosting, and real-device QA remain, plus optional beyond-spec SFU hosting. Verified locally: typecheck clean, lint clean, Jest 81/81, DB tests 47/47, 30 migrations applied with 77 public tables and 0 without RLS. See PHASE9_AUDIT.md and FOUNDER_TODO.md.
Phase 10 (Settings, Themes, Safety, Smart Social Planner): added settings hub with Light/Dark/System theme picker, language row, full privacy form (profile/distance visibility, requests/messages/follows, online/last-seen/read-receipts/typing, contact discovery, availability visibility), JSON data export, Smart Social Planner (personal plans form 6.25 with reminders and Private/Friends visibility, saved events/Table Talks with save buttons on detail screens, confirmed meetups with friends-attending counts, friends' plans, interest+availability suggestions, weekly availability grid, history), and safety center (my reports, restrictions, verification status, appeals with screenshot, support form 6.27 with auto app version/device) in migration 0031 with English + Urdu strings and DB/Jest tests. See PHASE10_AUDIT.md.
Cloud database: not touched; see PRODUCTION_MIGRATION_RUNBOOK.md.

## Founder TODO
- Google OAuth client, enable in Supabase
- Email template with {{ .Token }}, redirect tribeo://auth/callback
- Invitation web domain (EXPO_PUBLIC_INVITE_BASE_URL)
- Meta developer app
- FCM and APNs keys
- Gemini and OpenRouter keys
- TURN server
- Google Play and Apple developer accounts
- Lawyer review of legal pages
