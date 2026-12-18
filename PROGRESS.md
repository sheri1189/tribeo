# Tribeo progress (branch v2-social; old app: tag circlesync-final)

Done: 1 docs/rebrand · 2 database · 3 auth/onboarding · 4 discover · 5 friends/invites
Done: 6 tribes and messaging · 7 events · 8 table talk
Phase 1 (Audit & Rebrand): verified core docs, created FOUNDER_TODO.md, removed legacy tab-icon/sms-otp leftovers, and aligned APP_NAME and schema/architecture docs.
Phase 2 (Database): added user_consents_log (0018), full Phase 2 audit fixes (0020: 36 FK/query indexes, check constraints, touch triggers, per-user notification_preferences defaults, row locks in invitation/event/referral/tribe RPCs), notification_defaults seeder, US demo seed, and DATABASE_SCHEMA.md.
Phase 3 (Auth & Onboarding): added active session management (0019 + account.tsx), drag-to-reorder photos, MapPicker (OSM tiles) on location step, live username check badge, searchable languages, slider helpers, and Urdu i18n.
Phase 4 (Profiles & Discover): fixed recommender fallback weight & recommendation caching (0022), rebuilt filters 6.14 (sliders, hobbies, searchable interests, 24h/7d switch), added Discover friend-request & not-interested actions, profile edit shortcut, and Urdu i18n.
Phase 5 (Social, Contacts & Invitations): added Meta/contact consent & OAuth adapters (0023, meta-oauth, contacts.tsx), invite-page Edge Function & signup attribution, mutual friends sheet, real-time friends updates, menu wiring, and Urdu i18n.
Phase 6 (Tribes & Messaging): added group-add & messaging privacy controls, full-history message search, cursor pagination, Tribe sharing (events & Table Talks), group editing, file/voice UX, real-time updates (0024), and Urdu i18n.
Phase 8 (Table Talk): audited and completed form 6.21, chunked broadcast queue/worker, realtime & push queuing, lifecycle notifications, recipient/host actions, analytics dashboard, Urdu i18n, and US demo seed (tests/migrations not yet run).
Phases 6+ app/server code is written without running typecheck, lint or tests (testing comes later, see TESTING_CHECKLIST.md).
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
